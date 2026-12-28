import icons from "../../shared/icons.js";
import { renderAvatar } from '../../shared/avatar.js';

const $ = (selector) => document.querySelector(selector);
let month = new Date();

function calendar() {
	const box = $("#calendar"),
		now = new Date();
	const y = month.getFullYear(),
		m = month.getMonth();
	box.innerHTML =
		'<h2>' + icons.CalendarDays + ' Calendar</h2><div><button aria-label="Previous month">' +
		icons.ChevronLeft +
		"</button><b>" +
		month.toLocaleString("en", { month: "long", year: "numeric" }) +
		'</b><button aria-label="Next month">' +
		icons.ChevronRight +
		"</button></div><section></section>";
	box.querySelectorAll("button").forEach(
		(b, i) =>
			(b.onclick = () => {
				month = new Date(y, m + (i ? 1 : -1), 1);
				calendar();
			}),
	);
	const grid = box.querySelector("section");
	grid.innerHTML =
		["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
			.map((d) => "<small>" + d + "</small>")
			.join("") + "<span></span>".repeat(new Date(y, m, 1).getDay());
	for (let i = 1; i <= new Date(y, m + 1, 0).getDate(); i++)
		grid.innerHTML +=
			'<span class="' +
			(new Date(y, m, i).toDateString() === now.toDateString() ? "today" : "") +
			'">' +
			i +
			"</span>";
}
function renderInsights({ modules, usage, active, localDay, all, groups, names }) {
	const activity = usage.get(active.id) || new Map();
	const days = Array.from({ length: 7 }, (_, i) => {
		const date = new Date();
		date.setDate(date.getDate() - 6 + i);
		return { label: date.toLocaleDateString("en", { weekday: "short" }), count: activity.get(localDay(date)) || 0 };
	});
	const max = Math.max(1, ...days.map(d => d.count));
	const total = days.reduce((n, d) => n + d.count, 0);
	const colors = { purchase: "#2563eb", orders: "#7c3aed", store: "#f59e0b" };
	const circumference = 2 * Math.PI * 43;
	let offset = 0;
	const rings = modules.map(m => {
		const length = all.length ? groups[m].length / all.length * circumference : 0;
		const ring = `<circle cx="60" cy="60" r="43" fill="none" stroke="${colors[m]}" stroke-width="15" stroke-dasharray="${length} ${circumference-length}" stroke-dashoffset="${-offset}" transform="rotate(-90 60 60)"/>`;
		offset += length;
		return ring;
	}).join("");
	$("#workspace-insights").innerHTML = `<section class="usage-panel"><h2>Page usage <small>· This session</small></h2><p>${total ? total + " page opens in this session" : "Open a page to start tracking activity."}</p><div class="usage-bars" aria-label="Page opens by day in this session">${days.map(d => `<div class="usage-day"><b>${d.count}</b><div class="usage-track"><svg viewBox="0 0 32 80" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="${80-80*d.count/max}" width="32" height="${80*d.count/max}" rx="4" fill="#3184ef"/></svg></div><small>${d.label}</small></div>`).join("")}</div></section><section class="distribution-panel"><h2>System-wise pages</h2><div class="distribution-body"><div class="donut"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="43" fill="none" stroke="var(--edge)" stroke-width="15"/>${rings}</svg><div class="donut-total"><b>${all.length}</b><small>Pages</small></div></div><div class="distribution-legend">${modules.map(m => `<div class="distribution-item ${m}"><span class="distribution-dot"></span><span>${names[m]} (${groups[m].length})</span><b>${(groups[m].length/Math.max(1,all.length)*100).toFixed(1)}%</b></div>`).join("") || "<p>No accessible systems.</p>"}</div></div></section>`;
}
export function renderHomePage({ root, active, all, groups, names, button, visit, link, recent, usage, localDay }) {
	const role = active.admin || active.systemAdmin ? "Administrator" : "User";
	const tabs = all.flatMap((p) => p.tabs || []).length;
	const modules = Object.keys(groups);
	const greeting = ["morning", "afternoon", "evening"][
		new Date().getHours() < 12 ? 0 : new Date().getHours() < 17 ? 1 : 2
	];
	root.innerHTML =
		'<div class="dashboard"><div class="primary"><div class="heading"><h1>User Dashboard</h1><small>Personal view</small></div>' +
		'<article class="welcome"><i></i><div><h1>Good ' +
		greeting +
		", <span></span>!</h1><p></p></div></article>" +
		'<section id="stats"></section><article class="workspace-insights" id="workspace-insights"></article><article><h2>Quick links</h2><section id="quick"></section></article>' +
		'<article><h2>My systems</h2><section id="cards"></section></article></div>' +
		'<div class="rail"><article id="calendar"></article><article><h2>Profile summary</h2><div class="who"><i class="profile-initial"></i><div><strong></strong><small>' +
		role +
		'</small></div></div><div class="line">Account source <b id="account-source"></b></div></article><article><h2>Recently opened</h2><div id="recent"></div></article></div></div><footer class="dashboard-footer"><a href="https://github.com/G1thub-05" target="_blank" rel="noopener noreferrer" class="cursor-pointer hover:underline transition-colors" data-rfs-copyright="">© ' + new Date().getFullYear() + ' Mr. Digeshwar. All Rights Reserved.</a></footer>';
	$("#account-source").textContent = active.unified ? "Unified account" : names[active.accountSource] || "Local account";
	$(".welcome span").textContent = $(".who strong").textContent = active.name;
	renderAvatar($(".welcome i"), active);
	renderAvatar($(".profile-initial"), active);
	$(".welcome p").textContent = active.uiPreview
		? "Admin UI preview is active. Pages outside your existing data access use empty records."
		: active.businessDataAllowed === false
		? "This account has firm or department restrictions. Scoped business data is available in the original system."
		: all.length
		? "Your workspace shows the pages assigned to you."
		: "No pages assigned. Contact your administrator.";
	if (all.length) {
		const first = all.find((p) => p.key === "orders/mis-reporting") || all[0];
		const go = button(
			"Open " + (first.label === "Dashboard" ? names[first.m] : first.label),
			() => visit(first.key),
		);
		go.append(document.createElement("span"));
		go.lastChild.innerHTML = icons.ArrowRight;
		const actions = document.createElement("div");
		actions.className = "welcome-actions";
		actions.append(go);
		const view = button("View all systems", () => {
			$("#cards").scrollIntoView({ block: "nearest" });
			$("#cards button")?.focus({ preventScroll: true });
		});
		view.className = "welcome-secondary";
		actions.append(view);
		$(".welcome > div").append(actions);
	}
	for (const [label, value, icon] of [
		["Systems", modules.length, "Layers"],
		["Available pages", all.length, "FileText"],
		["Available tabs", tabs, "FolderOpen"],
		["Profile role", role, "ShieldCheck"],
	]) {
		$("#stats").innerHTML +=
			"<article><i>" +
			icons[icon] +
			"</i><small>" +
			label +
			"</small><b>" +
			value +
			"</b></article>";
	}
	const quick = [
		"purchase/approvals",
		"orders/orders",
		"store/inventory",
		"purchase/pos",
		"orders/mis-reporting",
		"store/store-issue",
	]
		.map((k) => all.find((p) => p.key === k))
		.filter(Boolean);
	for (const p of [...new Set([...quick, ...all])].slice(0, 6))
		$("#quick").append(link(p, "tile"));
	for (const m of modules) {
		const pages = groups[m],
			item = link(pages[0], "line");
		item.querySelector("div").innerHTML =
			names[m] +
			"<small>" +
			pages.length +
			(pages.length === 1 ? " page" : " pages") +
			"</small>";
		$("#cards").append(item);
	}
	if (!all.length)
		$("#quick").parentElement.hidden = $("#cards").parentElement.hidden = true;
	for (const key of recent.get(active.id) || []) {
		const p = all.find((p) => p.key === key);
		if (p) $("#recent").append(link(p, "line"));
	}
	if (!$("#recent").children.length)
		$("#recent").innerHTML = "<p>Pages you open will appear here.</p>";
	renderInsights({ modules, usage, active, localDay, all, groups, names });
	calendar();
}
