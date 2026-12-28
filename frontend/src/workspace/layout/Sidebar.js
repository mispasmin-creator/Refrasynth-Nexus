import "./liquid-glass.js";
import icons from "../shared/icons.js";
const $ = (selector) => document.querySelector(selector);
export const sidebar = $("#sidebar");
export const sidebarTip = $("#sidebar-tip");
export const mobileSidebar = matchMedia("(max-width:900px)");

export function syncSidebarToggle() {
	const open = document.body.classList.contains("open");
	const collapsed = document.body.classList.contains("collapsed");
	const control = $("#collapse");
	const label = mobileSidebar.matches ? "Close sidebar" : collapsed ? "Expand sidebar" : "Collapse sidebar";
	control.setAttribute("aria-expanded", String(mobileSidebar.matches ? open : !collapsed));
	control.setAttribute("aria-label", label);
	control.title = label;
	control.innerHTML = icons[mobileSidebar.matches ? "X" : collapsed ? "ChevronRight" : "ChevronLeft"];
	$("#toggle").setAttribute("aria-expanded", String(open));
	$("#page-menu").setAttribute("aria-expanded", String(open));
}

$("#collapse").onclick = $("#toggle").onclick = $("#page-menu").onclick = () => {
	const mode = mobileSidebar.matches ? "open" : "collapsed";
	document.body.classList.toggle(mode);
	sidebarTip.hidden = true;

	syncSidebarToggle();
};
$("#shade").onclick = () => {
	document.body.classList.remove("open");
	syncSidebarToggle();
};
mobileSidebar.addEventListener("change", (event) => {
	if (!event.matches) document.body.classList.remove("open");
	sidebarTip.hidden = true;
	syncSidebarToggle();
});
syncSidebarToggle();
function showSidebarTip(event) {
	const item = event.target.closest("[aria-label]:is(button,summary)");
	if (!item || item.id === "collapse" || mobileSidebar.matches || (item.id !== 'home' && !document.body.classList.contains("collapsed"))) return;
	const bounds = item.getBoundingClientRect();
	sidebarTip.textContent = item.id === 'home' ? item.title : item.getAttribute("aria-label");
	sidebarTip.style.top = (bounds.top + bounds.height / 2) + "px";
	sidebarTip.style.left = (sidebar.getBoundingClientRect().right + 8) + "px";
	sidebarTip.hidden = false;
}
sidebar.addEventListener("pointerover", showSidebarTip);
sidebar.addEventListener("focusin", showSidebarTip);
sidebar.addEventListener("pointerout", event => {
	const item = event.target.closest("[aria-label]:is(button,summary)");
	if (!item?.contains(event.relatedTarget)) sidebarTip.hidden = true;
});
sidebar.addEventListener("focusout", () => { sidebarTip.hidden = true; });
sidebar.querySelector(".menu").addEventListener("scroll", () => { sidebarTip.hidden = true; });
