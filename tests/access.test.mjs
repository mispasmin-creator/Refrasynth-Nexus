import test from "node:test";
import assert from "node:assert/strict";
import catalog from "../backend/navigation/catalog.mjs";
import { allowed, session, permissionGrants } from "../frontend/src/workspace/shared/access.js";
import { validPhone } from "../frontend/src/workspace/shared/validation.js";

test("Purchase dashboard actions follow the destination write grants", () => {
	const account = {
		rights: {
			"purchase/": ["read"],
			"purchase/indents": ["read", "write"],
			"purchase/deliveries": ["read"],
			"purchase/deliveries#orders": ["read"],
		},
	};
	const user = session(
		allowed(catalog.purchase, "purchase", account),
		account,
		"purchase",
	).user;
	assert.ok(user.actionPermissions.includes("Raise Indents"));
	assert.ok(!user.actionPermissions.includes("Material Lifts"));
	assert.ok(user.permissions.includes("Material Lifts"));
});

test("phone input accepts supported formats and rejects text and incomplete values", () => {
	for (const value of ["", "9876543210", "+919876543210"])
		assert.equal(validPhone(value), true);
	for (const value of ["abc", "98765", "+009876543210", "9876543210123456"])
		assert.equal(validPhone(value), false);
});
test("all business routes present, no legacy admin pages", () => {
	assert.deepEqual(
		Object.values(catalog).map((p) => p.length),
		[19, 15, 24],
	);
	for (const pages of Object.values(catalog)) {
		assert.equal(new Set(pages.map((p) => p.path)).size, pages.length);
		for (const p of pages) {
			assert.ok(p.label);
			assert.doesNotMatch(p.path, /users|administration|settings/);
			assert.ok(
				!p.tabs || new Set(p.tabs.map((t) => t.id)).size === p.tabs.length,
			);
		}
	}
});
test("deny missing parent, action alone and missing child", () => {
	const key = "purchase/accounts-tally";
	const a = { rights: { [key + "#audit"]: ["read"], [key]: ["write"] } };
	const get = () => allowed(catalog.purchase, "purchase", a);
	assert.equal(get().length, 0);
	a.rights[key] = ["read"];
	assert.deepEqual(
		get()[0].tabs.map((t) => t.id),
		["audit"],
	);
	delete a.rights[key + "#audit"];
	assert.equal(get().length, 0);
});
test("isolate grants across modules", () => {
	const a = { rights: { "store/store-issue": ["read"] } };
	const pages = allowed(catalog.store, "store", a);
	assert.equal(pages.length, 1);
	assert.equal(allowed(catalog.orders, "orders", a).length, 0);
	assert.equal(session(pages, a).user[pages[0].gate], true);
});
test("admin can preview every tab", () => {
	assert.equal(
		Object.entries(catalog)
			.flatMap(([m, p]) => allowed(p, m, { admin: true }))
			.flatMap((p) => p.tabs || []).length,
		119,
	);
});

test("new tab catalog preserves legacy page grants and honors explicit tab grants", () => {
	const page = catalog.purchase.find(p => p.path === "/indents");
	const key = "purchase/indents";
	const a = { rights: { [key]: ["read", "write"] } };
	assert.deepEqual(allowed([page], "purchase", a)[0].tabs.map(t => t.id), ["form", "history"]);
	assert.deepEqual(permissionGrants(a, key + "#form", page.tabs[0]), ["read", "write"]);
	a.rights[key + "#history"] = ["read"];
	assert.deepEqual(allowed([page], "purchase", a)[0].tabs.map(t => t.id), ["history"]);
	assert.deepEqual(permissionGrants(a, key + "#form", page.tabs[0]), []);
});

test("new nested tabs inherit their existing parent and require parent access", () => {
	const page = catalog.store.find(p => p.path === "/get-lift");
	const key = "store/get-lift";
	const a = { rights: { [key]: ["read"], [key + "#history"]: ["read"] } };
	assert.deepEqual(allowed([page], "store", a)[0].tabs.map(t => t.id), ["history", "history:lifting", "history:receipt"]);
	a.rights[key + "#history:lifting"] = ["read", "write"];
	assert.deepEqual(allowed([page], "store", a)[0].tabs.map(t => t.id), ["history", "history:lifting"]);
	delete a.rights[key + "#history"];
	assert.equal(allowed([page], "store", a).length, 0);
});

test("all formerly missing tabs are included in the shared permission catalog", () => {
	assert.deepEqual(catalog.orders.find(p => p.path === "/orders").tabs.find(t => t.id === "Complete"), { id: "Complete", label: "History" });
	const expected = {
		"orders/dashboard": ["Pending", "Recent"], "orders/master-data": ["parties", "lists"],
		"orders/mis-reporting": ["mis", "tat", "mis:Pending", "mis:History"],
		"purchase/indents": ["form", "history"], "purchase/pos": ["create", "revise"],
		"purchase/mismatch": ["active", "history"], "purchase/purchase-return": ["pending", "history"],
		"purchase/purchase-return-approval": ["pending", "history"], "purchase/fullkitting": ["pending", "history"],
		"store/create-po": ["create", "revise"], "store/Make-Payment": ["pending", "history"],
		"store/audit-data": ["ALL", "AUDIT", "RECTIFY", "REAUDIT", "TALLY_ENTRY", "AGAIN_AUDIT", "COMPLETED"],
		"store/procurement-tracker": ["overview", "pipeline", "report", "pending"],
	};
	for (const [scope, ids] of Object.entries(expected)) {
		const [module, ...path] = scope.split('/');
		assert.deepEqual(catalog[module].find(p => p.path === '/' + path.join('/')).tabs.map(t => t.id), ids, scope);
	}
});

test("development system admins can read every system while ordinary logins stay isolated", () => {
	for (const accountSource of Object.keys(catalog)) {
		const account = { accountSource, systemAdmin: true, uiPreview: true, firm: "PMPL", rights: {} };
		for (const [module, pages] of Object.entries(catalog)) {
			assert.deepEqual(allowed(pages, module, account), pages);
			assert.equal(allowed(pages, module, { ...account, uiPreview: false }).length, 0);
			assert.equal(allowed(pages, module, { ...account, systemAdmin: false }).length, 0);
		}
		assert.equal(session(catalog.orders, account, "orders").user.firmAccess, "ALL");
	}
});

test("Store session keeps action grants scoped to authorized pages and tabs", () => {
	const scope = "store/approve-indent";
	const account = {
		rights: {
			[scope]: ["read", "approve"],
			[scope + "#pending"]: ["read", "approve"],
			[scope + "#history"]: ["write"],
			"store/technical-approval": ["write"],
		},
	};
	const pages = allowed(catalog.store, "store", account);
	assert.deepEqual(session(pages, account, "store").storeAccess, {
		[scope]: ["read", "approve"],
		[scope + "#pending"]: ["read", "approve"],
	});
});

test("inventory has a gate after its label", () =>
	assert.equal(
		catalog.store.find((p) => p.path === "/inventory").gate,
		"inventory",
	));
