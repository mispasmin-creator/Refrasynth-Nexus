import { renderHomePage } from "../features/home/HomePage.js";
import {
	sidebar,
	sidebarTip,
	mobileSidebar,
	syncSidebarToggle,
} from "../layout/Sidebar.js";
import { installValidation } from "../shared/validation.js";
installValidation(document);
import { state, request } from "../shared/account.js";
import { allowed, session, visiblePages } from "../shared/access.js";
import { canAct, installActionPermissions } from "../shared/action-permissions.js";
import {
	renderAdmin,
	setupUserViewToolbar,
} from "../features/settings/Settings.js";
import icons from "../shared/icons.js";
import { renderAvatar } from "../shared/avatar.js";
import {notify} from '../shared/notifications.js';
import {closeUserViewTab,userViewReturnLabel} from '../shared/session-monitor.js';
import {describeConnectionIndicators} from '../shared/data-status.js';
const catalog = await fetch("/catalog.json").then((r) => r.json());
const names = {
	purchase: "Purchase",
	orders: "Order to Collection",
	store: "Store & Inventory",
};
const symbols = {
	purchase: "ShoppingBag",
	orders: "Truck",
	store: "Warehouse",
};
const pageSymbols = {
	purchase: {
		"/": "LayoutDashboard",
		"/indents": "FileText",
		"/approvals": "ShieldCheck",
		"/pos": "ShoppingBag",
		"/po-history": "History",
		"/deliveries": "Truck",
		"/material-receipt": "Boxes",
		"/lab-testing": "SlidersHorizontal",
		"/bilty": "FolderOpen",
		"/mismatch": "Search",
		"/purchase-return": "RefreshCw",
		"/purchase-return-approval": "CheckCheck",
		"/debit-note": "ClipboardList",
		"/accounts-tally": "ChartNoAxesColumn",
		"/fullkitting": "Package",
	},
	orders: {
		"/dashboard": "LayoutDashboard",
		"/orders": "ShoppingBag",
		"/check-po": "CheckCheck",
		"/received-accounts": "Building2",
		"/check-for-delivery": "CalendarDays",
		"/dispatch-planning": "Layers",
		"/arrange-logistics": "Truck",
		"/load-material": "Boxes",
		"/weighment-entry": "SlidersHorizontal",
		"/make-invoice": "FileText",
		"/sales-form-3": "ClipboardList",
		"/make-send-test-certificate": "ShieldCheck",
		"/entry-in-bilty": "Pencil",
		"/party-get-report": "UsersRound",
		"/full-kitting": "Package",
		"/order-cancel": "X",
		"/material-return": "RefreshCw",
		"/mis-reporting": "ChartNoAxesColumn",
		"/master-data": "Database",
	},
	store: {
		"/": "LayoutDashboard",
		"/procurement-tracker": "ChartNoAxesColumn",
		"/store-issue": "ArrowRight",
		"/Issue-data": "FolderOpen",
		"/inventory": "Warehouse",
		"/master": "Database",
		"/create-indent": "Plus",
		"/approve-indent": "CheckCheck",
		"/vendor-rate-update": "Pencil",
		"/technical-approval": "SlidersHorizontal",
		"/management-approval": "ShieldCheck",
		"/pending-poss": "Timer",
		"/create-po": "ShoppingBag",
		"/po-history": "History",
		"/get-lift": "Truck",
		"/store-in": "Boxes",
		"/hod-store-check": "UserRound",
		"/Full-Kiting": "Package",
		"/Payment-Status": "CalendarDays",
		"/Make-Payment": "Building2",
		"/Quality-Check-In-Received-Item": "X",
		"/Send-Debit-Note": "FileText",
		"/audit-data": "Search",
		"/Bill-Not-Received": "ClipboardList",
	},
};
const $ = (s) => document.querySelector(s);
const root = $("main"),
	select = $("#identity"),
	admin = $("#admin"),
	search = $("#query"),
	results = $("#results");
const accounts = state.users;
async function exitUserView() {
	await request("end-impersonation", {});
	closeUserViewTab();
}
setupUserViewToolbar();
let active = accounts.find((a) => a.id === state.id),
	groups,
	all;
const recent = new Map();
const dataStatuses = new Map();
function updateDataStatus() {
 const result = describeConnectionIndicators(dataStatuses);
 for (const system of result.systems) {
  const dot = document.querySelector(`[data-connection-system="${system.module}"]`);
  if (!dot) continue;
  dot.dataset.state = system.state;
  dot.title = result.fullyConnected ? result.tooltip : system.label;
 }
 $('#home').title = result.tooltip;
 $('#home-connection-description').textContent = result.tooltip;
 if (!sidebarTip.hidden && (document.activeElement === $('#home') || $('#home').matches(':hover'))) sidebarTip.textContent = result.tooltip;
}
window.addEventListener('workspace:data-status', ({detail}) => {
 if (!detail || !Object.hasOwn(names, detail.module) || typeof detail.ok !== 'boolean') return;
 if (dataStatuses.get(detail.module)?.ok === detail.ok) return;
 dataStatuses.set(detail.module, {ok: detail.ok});
 updateDataStatus();
});
// In-memory session activity only; no invented historical counts or backend writes.
const usage = new Map();
const localDay = (d = new Date()) =>
	`${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
document
	.querySelectorAll("[data-icon]")
	.forEach((el) => (el.innerHTML = icons[el.dataset.icon]));
function button(label, handler) {
	const b = document.createElement("button");
	b.textContent = label;
	b.onclick = handler;
	return b;
}
function refresh() {
	select.textContent = active.name;
	admin.hidden = false;
	renderAvatar($("#avatar"), active);
}
let searchIndex = -1;
const expandedSearchSystems = new Set();
search.setAttribute("role", "combobox");
search.setAttribute("aria-autocomplete", "list");
search.setAttribute("aria-controls", "workspace-search-list");
search.setAttribute("aria-haspopup", "tree");
search.setAttribute("aria-expanded", "false");
function closeSearch() {
	expandedSearchSystems.clear();
	searchIndex = -1;
	search.setAttribute("aria-expanded", "false");
	search.removeAttribute("aria-activedescendant");
	results.hidden = true;
	results.replaceChildren();
	search.value = "";
}
function navigate(key, keepModule = false) {
	closeSearch();
	root.querySelector('[data-workspace-access-notice]')?.remove();
	const onDashboard = key === "home";
	$("#workspace-toolbar").hidden = !onDashboard && !state.impersonation;
	$("#page-menu").hidden = onDashboard;
	document.body.classList.toggle("context-page", !onDashboard);
	updateDataStatus();
	document.body.classList.remove("open");
	sidebarTip.hidden = true;
	syncSidebarToggle();
	if (!keepModule) {
		window.workspace = null;
		root.replaceChildren();
		root.className = "";
		delete root.dataset.system;
	}
	selectNavigation(key);
	window.scrollTo(0, 0);
}
function selectNavigation(key) {
	const page = all?.find((item) => item.key === key);

	const title =
		key === "home"
			? "Home"
			: key === "admin"
				? "Settings"
				: page?.label === "Dashboard"
					? `${names[page.m]} Dashboard`
					: page?.label || "Unified";

	document.title = `Refrasynth | ${title}`;

	$("#home").classList.toggle("chosen", key === "home");
	admin.classList.toggle("chosen", key === "admin");
	sidebar.querySelectorAll("[data-page]").forEach((b) => {
		const current = b.dataset.page === key;
		b.classList.toggle("chosen", current);
		if (current) {
			b.setAttribute("aria-current", "page");
			b.closest("details").open = true;
		} else {
			b.removeAttribute("aria-current");
		}
	});
}
function createPageMarker(page) {
	const marker = document.createElement("div");
	marker.className = "page-marker";
	marker.setAttribute("role", "group");
	marker.setAttribute("aria-label", "Current system and page");
	marker.innerHTML =
		'<span class="page-system">' +
		icons[symbols[page.m]] +
		"<strong></strong></span>" +
		'<span class="page-separator" aria-hidden="true">' +
		icons.ChevronRight +
		'</span><span class="page-route" aria-current="page"></span>';
	marker.querySelector("strong").textContent = names[page.m];
	const route = marker.querySelector(".page-route");
	route.dataset.path = page.path;
	route.textContent = page.label;
	return marker;
}
window.updateWorkspacePage = (system, path) => {
	if (window.workspace?.module !== system) return;
	const page = groups[system]?.find((item) => item.path === path);
	const route = root.querySelector(".page-marker:not([hidden]) .page-route");
	if (!page || !route || route.dataset.path === path) return;
	route.dataset.path = path;
	route.textContent = page.label;
	root.querySelector("iframe:not([hidden])").title =
		names[system] + " / " + page.label;
	selectNavigation(page.key);
};
window.updateWorkspacePageAccess = (system, permitted) => {
	if (window.workspace?.module !== system) return;
	const frame = root.querySelector(`iframe[data-module-frame="${system}"]`);
	if (!frame) return;
	const paused = frame.inert;
	frame.inert = !permitted;
	frame.hidden = !permitted;
	const notice = root.querySelector('[data-workspace-access-notice]');
	if (permitted) {
		notice?.remove();
		if (paused) notify('Page access restored. You can continue your work.', 'info');
		return;
	}
	if (notice) return;
	const panel = document.createElement('section');
	panel.dataset.workspaceAccessNotice = '';
	panel.setAttribute('role', 'status');
	const title = document.createElement('h2');
	title.textContent = 'Page access removed';
	const description = document.createElement('p');
	description.textContent = 'This page is paused. Your unsaved work is kept in this tab. Ask your administrator to restore access before continuing. Leaving or refreshing this page will discard unsaved work.';
	panel.append(title, description);
	root.append(panel);
	notify('Your access to this page was removed. Your open work has been paused.', 'warning');
};
function visit(key) {
	const p = all.find((p) => p.key === key);
	if (!p) return home();
	const currentFrame = root.querySelector(
		'iframe[data-module-frame="' + p.m + '"]',
	);
	navigate(key, root.classList.contains("full"));
	const activity = usage.get(active.id) || new Map();
	const day = localDay();
	activity.set(day, (activity.get(day) || 0) + 1);
	usage.set(active.id, activity);
	recent.set(
		active.id,
		[key, ...(recent.get(active.id) || []).filter((k) => k !== key)].slice(
			0,
			5,
		),
	);
	const livePages =
		active.businessDataAllowed === false &&
		!(active.uiPreview && active.systemAdmin)
			? []
			: allowed(catalog[p.m], p.m, active).map((page) => page.path);
	const context = {
		...session(groups[p.m], active, p.m),
		actionPermissions: { canAct, installActionPermissions },
		module: p.m,
		liveStore: state.liveStore,
		liveBusiness: Boolean(
			state.liveBusiness && active.unified && !active.uiPreview,
		),
		directUploads: state.directUploads,
		storageOrigin: state.storageOrigins?.[p.m],
		livePages,
		uiPreview: active.uiPreview,
		unified: state.unifiedLogin,
	};
	window.workspace = context;
	root.className = "full";
	root.dataset.system = p.m;
	for (const element of root.querySelectorAll("[data-module-frame]")) {
		element.hidden = element.dataset.moduleFrame !== p.m;
		if (!element.hidden) element.inert = false;
	}
	if (currentFrame) {
		window.updateWorkspacePage(p.m, p.path);
		const target = "/" + p.m + "/#" + p.path;
		const pageWindow = currentFrame.contentWindow;
		if (currentFrame.dataset.ready !== "true") {
			if (currentFrame.getAttribute("src") !== target)
				currentFrame.src = target;
		} else if (pageWindow.location.hash.slice(1).split("?")[0] !== p.path) {
			pageWindow.location.hash = p.path;
			pageWindow.scrollTo(0, 0);
		}
		currentFrame.contentDocument.documentElement.toggleAttribute(
			"data-night",
			document.body.classList.contains("dark"),
		);
		return;
	}
	const frame = document.createElement("iframe");
	const loading = document.createElement("div");
	const marker = createPageMarker(p);
	for (const element of [marker, frame, loading])
		element.dataset.moduleFrame = p.m;
	frame.workspaceContext = context;
	loading.className = "workspace-loading loading-layout";
	loading.setAttribute("role", "status");
	loading.setAttribute("aria-label", "Loading page");
	frame.title = names[p.m] + " / " + p.label;
	frame.src = "/" + p.m + "/#" + p.path;
	frame.onload = () => {
		frame.dataset.ready = "true";
		frame.contentDocument.documentElement.toggleAttribute(
			"data-night",
			document.body.classList.contains("dark"),
		);
		loading.remove();
	};
	root.append(marker, frame, loading);
}
function link(p, kind = "") {
	const b = button("", () => visit(p.key));
	b.className = kind + " " + p.m;
	b.dataset.page = p.key;
	b.dataset.system = p.m;
	const preload = () => {
		const frame = root.querySelector(`iframe[data-module-frame="${p.m}"]`);
		if (frame?.dataset.ready === 'true') frame.contentWindow?.preloadWorkspaceRoute?.(p.path);
	};
	let preloadTimer;
	b.addEventListener('pointerenter', () => { preloadTimer = setTimeout(preload, 75); });
	b.addEventListener('pointerleave', () => clearTimeout(preloadTimer));
	b.addEventListener('focus', preload);
	b.addEventListener('pointerdown', preload);
	if (!kind) {
		const icon = pageSymbols[p.m][p.path] || symbols[p.m];
		const label = document.createElement("span");
		label.className = "nav-text";
		label.textContent = p.label;
		b.setAttribute(
			"aria-label",
			p.label === "Dashboard" ? names[p.m] + " dashboard" : p.label,
		);
		b.innerHTML =
			'<span class="nav-icon" aria-hidden="true">' + icons[icon] + "</span>";
		b.append(label);
		return b;
	}
	const title = p.label === "Dashboard" ? names[p.m] : p.label;
	b.innerHTML =
		"<i>" +
		icons[symbols[p.m]] +
		"</i><div>" +
		title +
		(kind === "tile" ? "" : "<small>" + names[p.m] + "</small>") +
		"</div>" +
		(kind === "tile" ? "" : icons.ChevronRight);
	return b;
}
function menu() {
	refresh();
	groups = {};
	all = [];
	const systems = $("#systems");
	const openModules = new Set(
		Array.from(
			systems.querySelectorAll("details[open]"),
			(section) => section.dataset.module,
		),
	);
	systems.replaceChildren();
	let restoredOpen = false;
	for (const m of Object.keys(names)) {
		const pages = visiblePages(catalog[m], m, active).map((p) => ({
			...p,
			m,
			key: m + p.path,
		}));
		if (!pages.length) continue;
		groups[m] = pages;
		all.push(...pages);
		const section = document.createElement("details");
		section.dataset.module = m;
		section.dataset.system = m;
		section.innerHTML =
			'<summary aria-label="' +
			names[m] +
			", " +
			pages.length +
			' pages"><span class="nav-icon" aria-hidden="true">' +
			icons[symbols[m]] +
			'</span><span class="nav-text">' +
			names[m] +
			'</span><span class="nav-count" aria-hidden="true">' +
			pages.length +
			'</span><span class="nav-arrow" aria-hidden="true">' +
			icons.ChevronDown +
			"</span></summary>";
		section.name = "rs-sidebar-systems";
		section.open = !restoredOpen && openModules.has(m);
		if (section.open) restoredOpen = true;
		const children = document.createElement("div");
		children.className = "nav-children";
		children.append(...pages.map((p) => link(p)));
		section.append(children);
		section.querySelector("summary").addEventListener("click", (event) => {
			if (
				!mobileSidebar.matches &&
				document.body.classList.contains("collapsed")
			) {
				event.preventDefault();
				document.body.classList.remove("collapsed");
				section.open = true;
				syncSidebarToggle();
			}
		});
		section.addEventListener("toggle", () => {
			if (section.open)
				systems.querySelectorAll("details[open]").forEach((other) => {
					if (other !== section) other.open = false;
				});
		});
		systems.append(section);
	}
	systems.hidden = !all.length;
}
function manage(account) {
	navigate("admin");
	renderAdmin({
		names,
		catalog,
		account,
		active,
		accounts,
		root,
		button,
		manage,
		refresh,
		unified: state.unifiedLogin,
		exitImpersonation: state.impersonation ? exitUserView : undefined,
		openUserSession:
			state.unifiedLogin && (active.admin || active.systemAdmin) && !active.uiPreview && !state.impersonation
				? async ({ userId, tab }) => {
						const result = await request("impersonate", { userId });
						tab.sessionStorage.setItem("rs_impersonation", result.token);
						return { url: "/" };
					}
				: undefined,
	});
}
function home() {
	navigate("home");
	menu();
	renderHomePage({
		root,
		active,
		all,
		groups,
		names,
		button,
		visit,
		link,
		recent,
		usage,
		localDay,
	});
}
$("#logout").onclick = $("#rail-logout").onclick = async () => {
	const logoutButton = $("#logout");
	const railLogout = $("#rail-logout");
	const label = logoutButton.textContent;
	const railLabel = railLogout.getAttribute("aria-label");
	logoutButton.textContent = "Logging out…";
	railLogout.setAttribute("aria-label", "Logging out…");
	logoutButton.setAttribute("aria-busy", "true");
	railLogout.setAttribute("aria-busy", "true");
	try {
		await request("logout", {});
		sessionStorage.removeItem("rs_impersonation");
		location.reload();
	} finally {
		logoutButton.textContent = label;
		railLogout.setAttribute("aria-label", railLabel);
		logoutButton.removeAttribute("aria-busy");
		railLogout.removeAttribute("aria-busy");
	}
};
$("#home").onclick = window.closePage = home;
admin.onclick = () => manage();
const themeModeEnabled = state.themeModeEnabled === true;
document.documentElement.dataset.themeMode = String(themeModeEnabled);
$("#theme").hidden = !themeModeEnabled;
function syncWorkspaceTheme(night) {
	night = themeModeEnabled && night;
	if (document.body.classList.contains('dark') !== night) document.body.classList.toggle('dark', night);
	if (!night) {
		if (document.documentElement.classList.contains('dark')) document.documentElement.classList.remove('dark');
		if (document.documentElement.hasAttribute('data-night')) document.documentElement.removeAttribute('data-night');
	}
	$("#theme [data-theme-icon]").innerHTML = icons[night ? "Sun" : "Moon"];
	$("#theme .nav-text").textContent = night ? 'Light' : 'Dark';
	$("#theme").setAttribute('aria-label', night ? 'Switch to Light mode' : 'Switch to Dark mode');
	$("#theme").setAttribute("aria-pressed", String(night));
	for (const frame of document.querySelectorAll('iframe[data-module-frame]')) {
		const html = frame.contentDocument?.documentElement;
		html?.toggleAttribute('data-night', night);
		html?.classList.toggle('dark', night);
	}
}
syncWorkspaceTheme(document.body.classList.contains('dark'));
$("#theme").onclick = () => syncWorkspaceTheme(!document.body.classList.contains('dark'));
if (!themeModeEnabled) {
	const enforceLight = () => {
		if (document.body.classList.contains('dark') || document.documentElement.classList.contains('dark') || document.documentElement.hasAttribute('data-night')) syncWorkspaceTheme(false);
	};
	const observer = new MutationObserver(enforceLight);
	observer.observe(document.body, {attributes:true, attributeFilter:['class']});
	observer.observe(document.documentElement, {attributes:true, attributeFilter:['class','data-night']});
	window.addEventListener('pagehide', () => observer.disconnect(), {once:true});
}
window.addEventListener('workspace:account-updated', () => {
	active = accounts.find(account => account.id === state.id);
	if (!active) return;
	const chosen = sidebar.querySelector('[data-page][aria-current="page"]')?.dataset.page;
	const sidebarMenu = sidebar.querySelector('.menu');
	const sidebarScroll = sidebarMenu?.scrollTop;
	updateDataStatus();
	menu();
	if (chosen && all.some(page => page.key === chosen)) selectNavigation(chosen);
	if (sidebarMenu) sidebarMenu.scrollTop = sidebarScroll;
	for (const frame of root.querySelectorAll('iframe[data-module-frame]')) {
		const module = frame.dataset.moduleFrame, context = frame.workspaceContext;
		if (!context) continue;
		const next = session(visiblePages(catalog[module], module, active), active, module);
		context.pages.splice(0, context.pages.length, ...next.pages);
		if (context.livePages) context.livePages.splice(0, context.livePages.length, ...allowed(catalog[module], module, active).map(page => page.path));
		if (context.moduleAccess) {
			for (const key of Object.keys(context.moduleAccess)) delete context.moduleAccess[key];
			Object.assign(context.moduleAccess, next.moduleAccess);
		}
		Object.assign(context.user, next.user);
		frame.contentWindow?.dispatchEvent(new Event('workspace:permissions-updated'));
	}
	if (state.impersonation) window.dispatchEvent(new CustomEvent('workspace:session-updated', {detail: state.impersonation}));
});
let sessionExpired = false;
window.addEventListener('workspace:session-expired', () => {
	if (sessionExpired) return;
	sessionExpired = true;
	window.stopWorkspaceSessionMonitor?.();
	root.inert = true;
	$("#sidebar").inert = true;
	const viewing = Boolean(state.impersonation);
	notify(viewing ? 'This user-view session has ended.' : 'Your session has ended. Please sign in again.', 'warning', {
		autoClose: false,
		action: {label: viewing ? userViewReturnLabel(state.impersonation) : 'Sign in', onClick() {
			if (viewing) {closeUserViewTab(); return;}
			sessionStorage.removeItem('rs_impersonation');
			location.assign('/');
		}},
	});
});
// Compact command palette; only pages already authorized by menu() are included.
function searchRows() {
	return Array.from(results.querySelectorAll(".search-result"));
}
function selectSearchRow(index, scroll = false) {
	const rows = searchRows();
	searchIndex = rows.length ? (index + rows.length) % rows.length : -1;
	rows.forEach((row, i) =>
		row.setAttribute("aria-selected", String(i === searchIndex)),
	);
	const selected = rows[searchIndex];
	if (selected) {
		search.setAttribute("aria-activedescendant", selected.id);
		if (scroll) selected.scrollIntoView({ block: "nearest" });
	} else search.removeAttribute("aria-activedescendant");
}
function renderSearch(focusSystem = null) {
	const q = search.value.trim().toLowerCase();
	const matches = (all || []).filter((p) =>
		(p.label + " " + names[p.m]).toLowerCase().includes(q),
	);
	const list = document.createElement("div");
	list.id = "workspace-search-list";
	list.className = "search-result-list";
	list.setAttribute("role", "tree");
	list.setAttribute("aria-label", "Accessible pages");
	let index = 0;
	for (const m of Object.keys(names)) {
		const pages = matches.filter((p) => p.m === m);
		if (!pages.length) continue;
		const group = document.createElement("div");
		group.className = "search-result-group";
		group.setAttribute("role", "group");
		group.setAttribute("aria-label", names[m]);
		const expanded = expandedSearchSystems.has(m);
		const heading = button("", () => {
			if (expandedSearchSystems.has(m)) expandedSearchSystems.delete(m);
			else expandedSearchSystems.add(m);
			renderSearch(m);
		});
		heading.type = "button";
		heading.className = "search-result search-system-toggle";
		heading.dataset.system = m;
		heading.id = "workspace-search-option-" + index++;
		heading.tabIndex = -1;
		heading.setAttribute("role", "treeitem");
		heading.setAttribute("aria-expanded", String(expanded));
		heading.innerHTML = `<span class="search-result-icon" aria-hidden="true">${icons[symbols[m]] || ""}</span><span class="search-result-title">${names[m]}</span><span class="search-system-count">${pages.length}</span><span class="search-result-arrow" aria-hidden="true">${expanded ? icons.ChevronDown : icons.ChevronRight}</span>`;
		heading.addEventListener("pointermove", () =>
			selectSearchRow(searchRows().indexOf(heading)),
		);
		heading.addEventListener("mousedown", (e) => e.preventDefault());
		group.append(heading);
		const children = document.createElement("div");
		children.className = "search-system-pages";
		children.setAttribute("role", "group");
		if (expanded) group.append(children);
		for (const p of expanded ? pages : []) {
			const row = button("", () => visit(p.key));
			row.type = "button";
			row.className = "search-result";
			row.dataset.system = m;
			row.id = "workspace-search-option-" + index++;
			row.tabIndex = -1;
			row.setAttribute("role", "treeitem");
			const icon = document.createElement("span");
			icon.className = "search-result-icon";
			icon.setAttribute("aria-hidden", "true");
			icon.innerHTML = icons[pageSymbols[m]?.[p.path] || symbols[m]] || "";
			const title = document.createElement("span");
			title.className = "search-result-title";
			title.textContent =
				p.label === "Dashboard" ? names[m] + " dashboard" : p.label;
			const arrow = document.createElement("span");
			arrow.className = "search-result-arrow";
			arrow.setAttribute("aria-hidden", "true");
			arrow.innerHTML = icons.ChevronRight;
			row.append(icon, title, arrow);
			row.addEventListener("pointermove", () =>
				selectSearchRow(searchRows().indexOf(row)),
			);
			row.addEventListener("mousedown", (e) => e.preventDefault());
			children.append(row);
		}
		list.append(group);
	}
	if (!matches.length) {
		const empty = document.createElement("p");
		empty.className = "search-empty";
		empty.textContent = "No accessible pages found.";
		list.append(empty);
	}
	const hints = document.createElement("div");
	hints.className = "search-hints";
	hints.innerHTML =
		"<span><kbd>↑</kbd> <kbd>↓</kbd> Navigate</span><span><kbd>↵</kbd> Expand / Open</span><span><kbd>Esc</kbd> Close</span>";
	results.replaceChildren(list, hints);
	results.hidden = false;
	search.setAttribute("aria-expanded", "true");
	const target = focusSystem
		? searchRows().findIndex(
				(row) =>
					row.classList.contains("search-system-toggle") &&
					row.dataset.system === focusSystem,
			)
		: 0;
	selectSearchRow(target < 0 ? 0 : target, Boolean(focusSystem));
}
search.onfocus = () => renderSearch();
search.oninput = () => {
	expandedSearchSystems.clear();
	const q = search.value.trim().toLowerCase();
	if (q)
		for (const p of all || []) {
			if ((p.label + " " + names[p.m]).toLowerCase().includes(q))
				expandedSearchSystems.add(p.m);
		}
	renderSearch();
};
search.addEventListener("blur", (e) => {
	if (!results.contains(e.relatedTarget)) closeSearch();
});
// Use the original event path: expanding a group replaces the clicked DOM node.
// closest() on that detached node would incorrectly classify it as an outside click.
const searchContainer = search.closest(".search");
document.addEventListener("click", (e) => {
	if (!e.composedPath().includes(searchContainer)) closeSearch();
});
// Reopen after clicking outside while the search input still holds focus.
search.addEventListener("click", () => {
	if (results.hidden) renderSearch();
});
document.addEventListener("keydown", (e) => {
	if (e.key === "Escape") {
		closeSearch();
		search.blur();
		document.body.classList.remove("open");
		sidebarTip.hidden = true;
		syncSidebarToggle();
	}
	if (
		(e.ctrlKey || e.metaKey) &&
		e.key.toLowerCase() === "k" &&
		!$("#workspace-toolbar").hidden
	) {
		e.preventDefault();
		search.focus();
		if (results.hidden) renderSearch();
	}
	if (e.target !== search || e.isComposing) return;
	if (e.key === "ArrowDown" || e.key === "ArrowUp") {
		e.preventDefault();
		if (results.hidden) renderSearch();
		else selectSearchRow(searchIndex + (e.key === "ArrowDown" ? 1 : -1), true);
	}
	if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && !results.hidden) {
		const row = searchRows()[searchIndex];
		if (row?.classList.contains("search-system-toggle")) {
			e.preventDefault();
			if (e.key === "ArrowRight") expandedSearchSystems.add(row.dataset.system);
			else expandedSearchSystems.delete(row.dataset.system);
			renderSearch(row.dataset.system);
		} else if (row && e.key === "ArrowLeft") {
			e.preventDefault();
			expandedSearchSystems.delete(row.dataset.system);
			renderSearch(row.dataset.system);
		}
	}
	if (e.key === "Enter" && !results.hidden) {
		e.preventDefault();
		searchRows()[searchIndex]?.click();
	}
});
home();
