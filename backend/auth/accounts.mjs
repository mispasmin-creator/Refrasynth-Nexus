import {
	validPhone,
	phoneError,
} from "../../frontend/src/workspace/shared/validation.js";
import {
	randomUUID,
	randomBytes,
	scryptSync,
	timingSafeEqual,
} from "node:crypto";
import {
	readFileSync,
	writeFileSync,
	renameSync,
	mkdirSync,
	existsSync,
} from "node:fs";
import { join } from "node:path";
import {
	allowed,
	visiblePages,
} from "../../frontend/src/workspace/shared/access.js";
import { canReadOrdersDataset } from "../database/orders-master.mjs";
import { canReadStoreTable } from "../database/store-data.mjs";
import { filterPurchaseData } from '../database/purchase-data.mjs';
import {sendJSON} from '../http-json.mjs';
const required = (ok, message = "Not authorized", status = 403) => {
	if (!ok) throw Object.assign(new Error(message), { status });
};
function hash(password) {
	required(
		typeof password === "string" &&
			password.length >= 10 &&
			password.length <= 128,
		"Use 10 to 128 characters for the password.",
		400,
	);
	const salt = randomBytes(16).toString("hex");
	return salt + ":" + scryptSync(password, salt, 64).toString("hex");
}
function matches(password, digest) {
	if (typeof password !== "string" || password.length > 128) return false;
	const [salt, value] = digest.split(":");
	return timingSafeEqual(
		scryptSync(password, salt, 64),
		Buffer.from(value, "hex"),
	);
}
function profile(input) {
	const result = {};
	for (const field of [
		"name",
		"email",
		"phone",
		"employee",
		"department",
		"designation",
	]) {
		result[field] = String(input[field] || "")
			.trim()
			.slice(0, 80);
	}
	required(validPhone(result.phone), phoneError, 400);
	required(
		!result.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email),
		"Enter a valid email address.",
		400,
	);
	required(result.name, "Please enter a name.", 400);
	required(
		!input.photo ||
			/^data:image\/(jpeg|png);base64,[a-zA-Z0-9+/]+=*$/.test(input.photo),
		"Invalid photo.",
		400,
	);
	result.photo = input.photo || "";
	return result;
}
function loginName(input) {
	const username = String(input.username || "")
		.trim()
		.toLowerCase();
	required(
		/^[a-z0-9_.-]{2,48}$/.test(username),
		"Use 2–48 letters, digits, dots, underscores or hyphens for the username.",
		400,
	);
	return username;
}
export function accountsApi(
	directory,
	catalog,
	{
		loadOrdersMaster,
		loadOrdersData,
		loadStoreTable,
		loadPurchaseData,
		externalAuth,
		unifiedAuth,
		executeBusinessAction,
		executeUploadAction,
		sessionStore,
		requestPolicy,
		adminUiPreview = false,
	} = {},
) {
	const file = join(directory, "accounts.json");
	let state =
		!externalAuth && !unifiedAuth && existsSync(file)
			? JSON.parse(readFileSync(file, "utf8"))
			: { version: 0, users: [] };
	const tokens = new Map(),
		failures = new Map();
	const scopes = new Set(
		Object.entries(catalog).flatMap(([m, pages]) =>
			pages.flatMap((p) => [
				m + p.path,
				...(p.tabs || []).map((t) => m + p.path + "#" + t.id),
			]),
		),
	);
	function save(users) {
		mkdirSync(directory, { recursive: true, mode: 0o700 });
		const next = { version: state.version + 1, users };
		writeFileSync(file + ".tmp", JSON.stringify(next), { mode: 0o600 });
		renameSync(file + ".tmp", file);
		state = next;
	}
	function token(req) {
		return req.headers.cookie?.match(/(?:^|; *)rs_session=([a-f0-9]+)/)?.[1];
	}
	const getLogin = key => key ? (sessionStore ? sessionStore.get(key) : tokens.get(key)) : undefined;
	const deleteLogin = key => sessionStore ? sessionStore.delete(key) : tokens.delete(key);
	const setLogin = (key, value) => sessionStore ? sessionStore.set(key, value) : tokens.set(key, value);
	const secureCookie = requestPolicy?.secureCookies ? '; Secure' : '';
	const assetLookups = new Map();
	function currentAssetAccount(id) {
		if (!assetLookups.has(id)) {
			// Share concurrent chunk checks only; never keep a stale permission cache.
			const lookup = unifiedAuth.getAccount(id).finally(() => assetLookups.delete(id));
			assetLookups.set(id, lookup);
		}
		return assetLookups.get(id);
	}
	const assetSessions = new Map();
	function session(req, { assets = false } = {}) {
		if (!assets) return resolveSession(req, false);
		const key = JSON.stringify([token(req), req.headers['x-workspace-impersonation'] || '']);
		if (!assetSessions.has(key)) {
			// Share pending chunk requests only. The next completed-wave request
			// must check the login, revocation and permissions again.
			const pending = resolveSession(req, true).finally(() => assetSessions.delete(key));
			assetSessions.set(key, pending);
		}
		return assetSessions.get(key);
	}
	async function resolveSession(req, assets) {
		const s = await getLogin(token(req));
		if (s && s.until > Date.now()) {
			const account = unifiedAuth ? await (assets ? currentAssetAccount(s.id) : unifiedAuth.getAccount(s.id)) : s.account ?? state.users.find((u) => u.id === s.id && !u.disabled);
			const viewToken = req.headers['x-workspace-impersonation'];
			if (viewToken) return unifiedAuth && (sessionStore ? sessionStore.hasView(s, viewToken) : s.views?.has(viewToken)) ? await unifiedAuth.impersonated(account, viewToken) : undefined;
			return account;
		}
		if (s) await deleteLogin(token(req));
	}
	function revoke(id) {
		if (sessionStore) return sessionStore.revokeUser(id);
		for (const [key, v] of tokens)
			if (v.id === id || v.until < Date.now()) tokens.delete(key);
	}
	function send(res, value, status = 200) {
		return sendJSON(res, value, status);
	}
	async function api(req, res, action) {
		try {
			const get = req.method === "GET";
			required(
				get ||
					(req.method === "POST" &&
						(requestPolicy ? requestPolicy.allowsRequest(req) : req.headers.origin === "http://" + req.headers.host) &&
						req.headers["content-type"]?.split(';')[0].trim().toLowerCase() === "application/json"),
			);
			// Serverless runtimes may supply an already parsed request body.
			let raw = "";
			const limit = action === 'business-action' ? 40000000 : 3500000;
			if (req.body !== undefined) {
				raw = typeof req.body === 'string' || Buffer.isBuffer(req.body)
					? req.body.toString() : JSON.stringify(req.body);
			} else {
				for await (const chunk of req) {
					raw += chunk;
					required(raw.length < limit, "Request too large.", 413);
				}
			}
			required(raw.length < limit, "Request too large.", 413);
			const body = raw ? JSON.parse(raw) : {};
			const actor = await session(req);
			if (action === "state" && get) {
				if (!actor)
					return send(res, {
						setup: !externalAuth && !unifiedAuth && !state.users.length,
						externalLogin: Boolean(externalAuth || unifiedAuth),
						unifiedLogin: Boolean(unifiedAuth),
						themeModeEnabled: requestPolicy?.themeModeEnabled === true,
					});
				if (unifiedAuth) return send(res, { id: actor.id, ...await unifiedAuth.snapshot(actor), themeModeEnabled: requestPolicy?.themeModeEnabled === true, unifiedLogin: true, liveStore: Boolean(loadStoreTable), liveBusiness: Boolean(executeBusinessAction), directUploads: Boolean(executeUploadAction), storageOrigins: executeBusinessAction?.origins?.(), impersonation: actor.impersonation });
				const users = (actor.admin ? state.users : [actor]).map(
					({ digest, ...u }) => u,
				);
				return send(res, {
					id: actor.id,
					users,
					version: state.version,
					liveStore: Boolean(loadStoreTable),
					themeModeEnabled: requestPolicy?.themeModeEnabled === true,
				});
			}
			if (action === "check" && get)
				return send(res, { id: actor?.id, version: unifiedAuth && actor ? (unifiedAuth.version ? await unifiedAuth.version(actor) : (await unifiedAuth.snapshot(actor)).version) : state.version, impersonation: actor?.impersonation });
			if (action === "orders-master") {
				required(get, "Method not allowed.", 405);
				required(actor, "Sign in again.", 401);
				required(
					allowed(catalog.orders || [], "orders", actor).some(
						(page) => page.path === "/master-data",
					),
				);
				required(
					(actor.uiPreview && actor.systemAdmin) ||
						actor.businessDataAllowed !== false,
					"Firm-scoped Orders data is unavailable in this workspace.",
				);
				const result = loadOrdersMaster ? await loadOrdersMaster() : { success: false, code: "NOT_CONFIGURED" };
				return send(res, { ...result, readOnly: !(executeBusinessAction && actor.unified && !actor.uiPreview) });
			}
			if (action === "orders-data") {
				required(get, "Method not allowed.", 405);
				required(actor, "Sign in again.", 401);
				const params = new URL(req.url, "http://localhost").searchParams;
				const page = allowed(catalog.orders || [], "orders", actor).find(
					(item) => item.path === params.get("page"),
				);
				const dataset = params.get("dataset");
				required(canReadOrdersDataset(page, dataset));
				required(
					(actor.uiPreview && actor.systemAdmin) ||
						actor.businessDataAllowed !== false,
					"Firm-scoped Orders data is unavailable in this workspace.",
				);
				if (!loadOrdersData) return send(res, { success: true, data: [] });
				try {
					const result = await loadOrdersData(
						dataset,
						req.headers["x-workspace-refresh"] === "1",
					);
					return send(
						res,
						dataset === "master" ? result : { success: true, data: result },
					);
				} catch {
					return send(
						res,
						{
							success: false,
							error: "Could not load live Orders data. Please retry.",
						},
						502,
					);
				}
			}
			if (action === "store-data" && get) {
				required(actor, "Sign in again.", 401);
				const params = new URL(req.url, "http://localhost").searchParams;
				const page = params.get("page"),
					table = params.get("table"),
					query = params.get("query") || "";
				required(
					allowed(catalog.store || [], "store", actor).some(
						(item) => item.path === page,
					),
					"You do not have access to this Store page.",
				);
				required(canReadStoreTable(page, table, query), "This table or query is not available on this Store page.");
				required(
					(actor.uiPreview && actor.systemAdmin) ||
						actor.businessDataAllowed !== false,
					"Firm or department scoped Store data is unavailable in this workspace.",
				);
				try {
					const result = await loadStoreTable?.(table, query, req.headers);
					if (!result)
						return send(
							res,
							{ message: "Store Supabase is not configured." },
							503,
						);
					if (!result.ok && result.status !== 406)
						return send(
							res,
							{ message: "Store Supabase could not load this table." },
							502,
						);
					const headers = {
						"Cache-Control": "no-store",
						"Content-Type": "application/json",
					};
					const range = result.headers.get("content-range");
					if (range) headers["Content-Range"] = range;
					const body = await result.text();
					res.writeHead(result.status, headers);
					return res.end(body);
				} catch {
					return send(
						res,
						{ message: "Could not connect to Store Supabase." },
						502,
					);
				}
			}
			if (action === "purchase-data" && get) {
				required(actor, "Sign in again.", 401);
				required(actor.admin || (actor.uiPreview && actor.systemAdmin) || (unifiedAuth && actor.unified));
				const page = new URL(req.url, "http://localhost").searchParams.get(
					"page",
				);
				required(
					allowed(catalog.purchase || [], "purchase", actor).some(
						(item) => item.path === page,
					),
				);
				try {
					const result = await loadPurchaseData?.();
					if (!result)
						return send(
							res,
							{ error: "Purchase Supabase is not configured." },
							503,
						);
					return send(res, filterPurchaseData(result, allowed(catalog.purchase || [], 'purchase', actor)));
				} catch {
					return send(
						res,
						{
							error:
								"Could not load live Purchase data. Check the Supabase connection.",
						},
						502,
					);
				}
			}
			if (action === "empty" && get) {
				required(actor, "Sign in again.", 401);
				const params = new URL(req.url, "http://localhost").searchParams;
				const m = params.get("module"),
					path = params.get("page");
				required(
					Object.hasOwn(catalog, m) &&
						visiblePages(catalog[m], m, actor).some((p) => p.path === path),
				);
				return send(
					res,
					params.get("type") === "store"
						? []
						: {
								data: {},
								success: true,
								users: [],
								firms: [],
								vendors: [],
								materials: [],
							},
				);
			}
			required(!get);
			if (action === 'upload-ticket' || action === 'upload-finish') {
				required(actor, 'Sign in again.', 401);
				required(unifiedAuth && actor.unified && executeUploadAction && !actor.uiPreview && actor.businessDataAllowed !== false);
				return send(res, await executeUploadAction(actor, action, body));
			}
			if (action === 'business-action') {
				required(actor, 'Sign in again.', 401);
				required(unifiedAuth && actor.unified && executeBusinessAction && !actor.uiPreview && actor.businessDataAllowed !== false, 'Business actions require a Unified account with assigned permissions.');
				return send(res, await executeBusinessAction(actor, body));
			}
			if (action === "logout") {
				if (unifiedAuth && actor?.impersonation) {
					await unifiedAuth.endImpersonation(actor);
					return send(res, {});
				}
				await deleteLogin(token(req));
				res.setHeader(
					"Set-Cookie",
					"rs_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict" + secureCookie,
				);
				return send(res, {});
			}
			if (unifiedAuth) {
				if (action === 'login') {
					const identifier = typeof body.username === 'string' ? body.username.trim() : '';
					required(identifier.length > 0 && identifier.length <= 254 && typeof body.password === 'string' && body.password.length > 0 && body.password.length <= 128, 'Enter your username or email and password.', 400);
					for (const [key, times] of failures) if (times.at(-1) < Date.now() - 60000) failures.delete(key);
					required(failures.size < 2048, 'Please wait before trying again.', 429);
					const attempt = 'unified:' + identifier.toLowerCase();
					if (sessionStore) required(await sessionStore.allowAttempt(attempt), 'Wait a minute before trying again.', 429);
					const recent = (failures.get(attempt) || []).filter(time => Date.now() - time < 60000);
					required(recent.length < 6, 'Wait a minute before trying again.', 429);
					failures.set(attempt, [...recent, Date.now()]);
					const account = await unifiedAuth.authenticate(identifier, body.password);
					required(account, 'Username, email or password incorrect, or account inactive.', 400);
					failures.delete(attempt);
					if (sessionStore) await sessionStore.clearAttempts(attempt);
					await deleteLogin(token(req));
					const key = randomBytes(32).toString('hex');
					await setLogin(key, { id: account.id, account, until: Date.now() + 28800000 });
					res.setHeader('Set-Cookie', 'rs_session=' + key + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800' + secureCookie);
					return send(res, {});
				}
				required(actor, 'Sign in again.', 401);
				if (action === 'extend-impersonation') {
					return send(res, await unifiedAuth.extendImpersonation(actor, body.minutes, (await getLogin(token(req)))?.until));
				}
				if (action === 'end-impersonation') {
					await unifiedAuth.endImpersonation(actor);
					return send(res, {});
				}
				required(!actor.impersonation || ['profile', 'password'].includes(action), 'Exit the user view before managing other accounts.', 403);
				if (action === 'impersonate') {
					const login = await getLogin(token(req));
					const result = await unifiedAuth.issueImpersonation(actor, body.userId, login.until);
					if (sessionStore) await sessionStore.addView(token(req), result.token, login.until);
					else (login.views ??= new Set()).add(result.token);
					return send(res, result);
				}
				required(['profile', 'password', 'user', 'delete', 'role'].includes(action), 'Unknown account action.', 400);
				const result = await (sessionStore ? sessionStore.exclusive(() => unifiedAuth.mutate(actor, action, body)) : unifiedAuth.mutate(actor, action, body));
				if (result.revoke) await revoke(result.revoke);
				return send(res, { version: result.version, user: result.user });
			}
			if (externalAuth && action === "login") {
				const system = externalAuth.loginSource;
				const username =
					typeof body.username === "string" ? body.username.trim() : "";
				const password = body.password;
				required(
					Object.hasOwn(externalAuth.sources, system),
					"Server login source is not configured.",
					503,
				);
				required(
					username.length > 0 &&
						username.length <= 254 &&
						typeof password === "string" &&
						password.length > 0 &&
						password.length <= 256,
					"Enter your username and password.",
					400,
				);
				for (const [key, times] of failures)
					if (times.at(-1) < Date.now() - 60000) failures.delete(key);
				required(failures.size < 2048, "Please wait before trying again.", 429);
				const attempt = system + ":" + username.toLowerCase();
				const recent = (failures.get(attempt) || []).filter(
					(time) => Date.now() - time < 60000,
				);
				required(recent.length < 6, "Wait a minute before trying again.", 429);
				failures.set(attempt, [...recent, Date.now()]);
				let account;
				try {
					account = await externalAuth.authenticate(system, username, password);
				} catch {
					required(
						false,
						"This account source is unavailable. Try again later.",
						503,
					);
				}
				required(
					account,
					"Username or password incorrect, or account inactive.",
					400,
				);
				failures.delete(attempt);
				tokens.delete(token(req));
				revoke(account.id);
				const key = randomBytes(32).toString("hex");
				const lifetime = 3600;
				tokens.set(key, {
					id: account.id,
					account: {
						...account,
						uiPreview: adminUiPreview && account.systemAdmin === true,
					},
					until: Date.now() + lifetime * 1000,
				});
				res.setHeader(
					"Set-Cookie",
					"rs_session=" +
						key +
						"; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
						lifetime,
				);
				return send(res, {});
			}
			required(!externalAuth, "Manage this account in its original system.");
			if (action === "setup" || action === "login") {
				const username = loginName(body);
				if (action === "setup") {
					required(
						!state.users.length,
						"Administrator already configured.",
						409,
					);
					save([
						{
							...profile(body),
							id: randomUUID(),
							username,
							admin: true,
							rights: {},
							digest: hash(body.password),
						},
					]);
				}
				const user = state.users.find(
					(u) => u.username === username && !u.disabled,
				);
				const recent = (failures.get(username) || []).filter(
					(t) => Date.now() - t < 60000,
				);
				required(recent.length < 6, "Wait a minute before trying again.", 429);
				if (!user || !matches(body.password, user.digest)) {
					failures.set(username, [...recent, Date.now()]);
					required(
						false,
						"Username or password incorrect, or account inactive.",
						400,
					);
				}
				failures.delete(username);
				const key = randomBytes(32).toString("hex");
				tokens.delete(token(req));
				tokens.set(key, { id: user.id, until: Date.now() + 28800000 });
				res.setHeader(
					"Set-Cookie",
					"rs_session=" +
						key +
						"; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800",
				);
				return send(res, {});
			}
			required(actor, "Sign in again.", 401);
			required(
				state.version === body.version,
				"Accounts changed. Reload and try again.",
				409,
			);
			const input = body.user || {};
			let record = { ...actor },
				users = state.users;
			if (action === "profile") Object.assign(record, profile(input));
			else if (action === "password") {
				required(
					matches(body.current, actor.digest),
					"Current password is incorrect.",
					400,
				);
				record.digest = hash(body.password);
			} else {
				required(actor.admin);
				const previous = users.find((u) => u.id === input.id);
				required(!previous?.admin);
				if (action === "delete") {
					required(previous);
					save(users.filter((u) => u.id !== previous.id));
					revoke(previous.id);
					return send(res, { version: state.version });
				}
				required(action === "user");
				const username = loginName(input);
				required(
					!users.some((u) => u.id !== previous?.id && u.username === username),
					"Username already exists.",
					400,
				);
				const rights = {};
				for (const [scope, list] of Object.entries(input.rights || {})) {
					required(
						scopes.has(scope) &&
							Array.isArray(list) &&
							list.includes("read") &&
							list.every((a) =>
								[
									"read",
									"write",
									"mis",
									"approve",
									"export",
									"delete",
								].includes(a),
							),
						"Invalid permission.",
						400,
					);
					rights[scope] = list;
				}
				record = {
					...profile(input),
					username,
					id: previous?.id || randomUUID(),
					admin: false,
					rights,
					disabled: !!input.disabled,
					firm: String(input.firm || "").slice(0, 80),
					digest:
						previous && !input.password
							? previous.digest
							: hash(input.password),
				};
			}
			save([...users.filter((u) => u.id !== record.id), record]);
			if (action === "password" || (action === "user" && (input.password || input.disabled))) revoke(record.id);
			const { digest, ...safe } = record;
			return send(res, { version: state.version, user: safe });
		} catch (error) {
			return send(
				res,
				{ error: error.status ? error.message : "Unable to process request." },
				error.status || 500,
			);
		}
	}
	// Local console only. Never expose this helper through an HTTP route.
	function resetAdmin(password) {
		const admins = state.users.filter((user) => user.admin === true);
		required(admins.length === 1, "Expected exactly one local administrator.");
		const admin = admins[0];
		const digest = hash(password);
		save(state.users.map((u) => (u === admin ? { ...admin, digest } : u)));
		revoke(admin.id);
		failures.delete(admin.username);
		return admin.username;
	}
	return { api, session, resetAdmin };
}
