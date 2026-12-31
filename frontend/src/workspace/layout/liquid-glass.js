// Refrasynth Unified — Clear Liquid Glass Engine

const SVG = "http://www.w3.org/2000/svg";

const TAB_GROUP = [
	'[role="tablist"]',
	'[data-slot="tabs-list"]',
	".receipt-tab-pills",
	".receipt-filter-pills",
	".segmented-control",
	".tab-pills",
	".segment-tabs",
	'[class*="tab-pills"]',
	'[class*="tabs-list"]',
].join(",");

const TAB = '[role="tab"],[data-slot="tabs-trigger"]';

const SHELL_TARGET = [
	"#sidebar button",
	"#sidebar summary",
	"#workspace-toolbar .search-result",
	"#workspace-toolbar #toggle",
	"#workspace-toolbar #logout",
	"#workspace-toolbar .search",
	'[data-rfs-session-mount] button',
	'.rfs-session-clock',
	'[data-rfs-admin-root] button',
	'[data-rfs-admin-root] .rfs-card',
	'[data-rfs-admin-root] .rfs-field',
	'[data-rfs-admin-root] .rfs-search',
	'[data-rfs-admin-root] .rfs-input-group',
	'[data-rfs-admin-root] select',
	'[data-rfs-admin-root] option',
	'dialog[data-rfs-admin-modal]',
	'dialog[data-rfs-admin-modal] button',
	'dialog[data-rfs-admin-modal] .rfs-field',
	'dialog[data-rfs-admin-modal] select',
	'dialog[data-rfs-admin-modal] option',
	'dialog[data-rfs-admin-modal] summary',
	'[data-rfs-actions] button',
	".dashboard #stats article",
	".dashboard .tile",
	".dashboard .line",
	".dashboard .welcome-actions button",
].join(",");

const MODULE_TARGET = [
	"button",
	'select',
	'select option',
	'[data-rfs-glass-menu]',
	'[class*="-filter-panel"]',
	'[class*="-columns-panel"]',
	'[class$="-filter"]',
	'[data-rfs-glass-option]',
	'[data-slot="card"]',
	'.bg-white.rounded-xl',
	'.bg-white.rounded-2xl',
	'.bg-white.rounded-lg',
	'.bg-white.rounded-md',
	'header',
	'[data-slot="select-content"]',
	'[data-slot="dropdown-menu-content"]',
	'[data-slot="dropdown-menu-sub-content"]',
	'[data-slot="popover-content"]',
	'[role="listbox"]',
	'[role="menu"]',
	'[role="option"]',
	'[role="menuitem"]',
	'[role="menuitemcheckbox"]',
	'[role="menuitemradio"]',
	TAB,
	'[role="combobox"]',
	'[data-slot="select-trigger"]',
].join(",");

const SELECTED = [
	'[aria-selected="true"]',
	'[aria-pressed="true"]',
	'[data-state="active"]',
	".chosen",
	".active",
	".bg-white",
];

let hoverOwner = null;

// ==================================================
// SVG REFRACTION ENGINE
// ==================================================

function makeSvg(doc, name, attributes = {}) {
	const node = doc.createElementNS(SVG, name);

	for (const [key, value] of Object.entries(attributes)) {
		node.setAttribute(key, String(value));
	}

	return node;
}

function makeRefraction(doc) {
	const svg = makeSvg(doc, "svg", {
		class: "rfs-lg-defs",
		"aria-hidden": "true",
		focusable: "false",
		width: 0,
		height: 0,
	});

	const defs = makeSvg(doc, "defs");

	const filter = makeSvg(doc, "filter", {
		id: "rfs-lg-refraction",
		x: "0%",
		y: "0%",
		width: "100%",
		height: "100%",
		"color-interpolation-filters": "sRGB",
	});

	const noise = makeSvg(doc, "feTurbulence", {
		type: "fractalNoise",
		baseFrequency: "0.024 0.055",
		numOctaves: 1,
		seed: 7,
		result: "water",
	});

	const displacement = makeSvg(doc, "feDisplacementMap", {
		in: "SourceGraphic",
		in2: "water",
		scale: 7,
		xChannelSelector: "R",
		yChannelSelector: "G",
	});

	// Continuous water ripple only during hover.

	const ripple = makeSvg(doc, "animate", {
		attributeName: "scale",
		values: "5;9;6;8;5",
		dur: "1.75s",
		begin: "indefinite",
		repeatCount: "indefinite",
	});

	displacement.append(ripple);
	filter.append(noise, displacement);
	defs.append(filter);
	svg.append(defs);

	return { svg, ripple };
}

// ==================================================
// LIQUID GLASS CONTROLLER
// ==================================================

function attachGlass(doc, shell = false) {
	const win = doc.defaultView;

	if (!win || !doc.body) return () => {};

	const reduced = win.matchMedia("(prefers-reduced-motion: reduce)");

	const fine = win.matchMedia("(hover: hover) and (pointer: fine)");

	const abort = new win.AbortController();
	const signal = abort.signal;

	const { svg, ripple } = makeRefraction(doc);

	const ring = doc.createElement("div");

	ring.className = "rfs-lg-switch";
	ring.setAttribute("aria-hidden", "true");
	ring.hidden = true;

	doc.body.append(svg, ring);

	let frame = 0;
	let pending = null;
	let target = null;
	let pseudo = "";
	let addedRelative = false;

	let switchFrame = 0;
	let switchAnimation = null;
	let ripplePlaying = false;

	const enabled = () =>
		!reduced.matches &&
		fine.matches &&
		!doc.hidden &&
		!document.body?.classList.contains("locked") &&
		!doc.body?.classList.contains("locked");

	// ==================================================
	// STOP RIPPLE
	// ==================================================

	function stopRipple() {
		if (!ripplePlaying) return;

		ripplePlaying = false;

		try {
			ripple.endElement?.();
		} catch {
			// Unsupported SMIL animation.
		}
	}

	function releaseTarget() {
		if (target) {
			target.classList.remove("rfs-lg-hover", pseudo);

			if (addedRelative) {
				target.classList.remove("rfs-lg-relative");
			}

			target.style.removeProperty("--rfs-lg-x");
			target.style.removeProperty("--rfs-lg-y");
		}

		target = null;
		pseudo = "";
		addedRelative = false;

		stopRipple();
	}

	function clearHover() {
		if (frame) {
			win.cancelAnimationFrame(frame);
		}

		frame = 0;
		pending = null;

		releaseTarget();

		if (hoverOwner === clearHover) {
			hoverOwner = null;
		}
	}

	function stopSwitch() {
		if (switchFrame) {
			win.cancelAnimationFrame(switchFrame);
		}

		switchFrame = 0;

		if (switchAnimation) {
			switchAnimation.onfinish = null;
			switchAnimation.cancel();
			switchAnimation = null;
		}

		ring.hidden = true;
	}

	function clearAll() {
		clearHover();
		stopSwitch();
	}

	// ==================================================
	// FIND HOVER TARGET
	// ==================================================

	function findTarget(node) {
		if (!(node instanceof win.Element)) {
			return null;
		}

		const el = node.closest(shell ? SHELL_TARGET : MODULE_TARGET);

		if (
			!el ||
			el.matches(
				':disabled,[aria-disabled="true"],[data-disabled],[role="checkbox"],[role="switch"],[role="radio"]',
			)
		) {
			return null;
		}

		// Protect table actions, login and existing forms.

		if (el.closest("#login, [data-no-liquid-glass]") || (el.closest('table') && !el.matches('option') && !el.closest('[data-rfs-admin-root],dialog[data-rfs-admin-modal],[role="listbox"],[role="menu"],[data-rfs-glass-menu],[data-slot="popover-content"],[data-slot="select-content"]'))) {
			return null;
		}
		if (!shell && el.matches('button')) getTab(el);

		// Prevent interference with the search dropdown.

		if (shell && el.matches("#workspace-toolbar .search")) {
			if (el.querySelector("#results:not([hidden])")) {
				return null;
			}
		}

		return el;
	}

	// ==================================================
	// ACTIVATE GLASS TARGET
	// ==================================================

	function useTarget(el) {
		releaseTarget();

		const available = (name) => {
			const value = win.getComputedStyle(el, name).content;

			return value === "none" || value === "normal";
		};

		// Preserve existing decorative pseudo-elements.

		pseudo = available("::before")
			? "rfs-lg-before"
			: available("::after")
				? "rfs-lg-after"
				: "";

		if (!pseudo) return false;

		target = el;

		addedRelative = win.getComputedStyle(el).position === "static";

		if (addedRelative) {
			el.classList.add("rfs-lg-relative");
		}

		el.classList.add("rfs-lg-hover", pseudo);

		try {
			ripple.beginElement?.();
			ripplePlaying = true;
		} catch {
			// CSS ripple fallback.
		}

		return true;
	}

	// ==================================================
	// CURSOR TRACKING
	// ==================================================

	function update() {
		frame = 0;

		if (!pending || !enabled()) {
			return clearHover();
		}

		const { el, x, y } = pending;

		if (!el.isConnected || !findTarget(el)) {
			return clearHover();
		}

		if (target !== el && !useTarget(el)) {
			return clearHover();
		}

		const r = el.getBoundingClientRect();

		if (
			!r.width ||
			!r.height ||
			x < r.left ||
			x > r.right ||
			y < r.top ||
			y > r.bottom
		) {
			return clearHover();
		}

		el.style.setProperty(
			"--rfs-lg-x",
			(((x - r.left) / r.width) * 100).toFixed(2) + "%",
		);

		el.style.setProperty(
			"--rfs-lg-y",
			(((y - r.top) / r.height) * 100).toFixed(2) + "%",
		);
	}

	function pointerMove(e) {
		if (!enabled() || e.pointerType === "touch") {
			return clearHover();
		}

		const el = findTarget(e.target);

		if (!el) return clearHover();

		if (hoverOwner && hoverOwner !== clearHover) {
			hoverOwner();
		}

		hoverOwner = clearHover;

		pending = {
			el,
			x: e.clientX,
			y: e.clientY,
		};

		if (!frame) {
			frame = win.requestAnimationFrame(update);
		}
	}

	// ==================================================
	// SEGMENTED TAB DETECTION
	// ==================================================

	function getTab(node) {
		if (!(node instanceof win.Element)) {
			return null;
		}

		const el = node.closest("button," + TAB + ",summary");

		if (!el || el.matches(':disabled,[aria-disabled="true"]')) {
			return null;
		}

		if (shell && !el.closest('[data-rfs-admin-root],dialog[data-rfs-admin-modal]')) {
			return el.matches(
				"#sidebar #home,#sidebar #admin,#sidebar #systems button",
			)
				? {
						el,
						group: doc.querySelector("#sidebar"),
					}
				: null;
		}

		const group = el.closest(TAB_GROUP);

		if (group || el.matches(TAB)) {
			(group || el.parentElement)?.classList.add('rfs-lg-tab-group');
			return {
				el,
				group: group || el.parentElement,
			};
		}

		// Detect older Tailwind segmented tab groups.

		const parent = el.parentElement;

		const children = parent ? [...parent.children] : [];

		const classes = parent?.getAttribute("class") || "";

		if (
			children.length >= 2 &&
			children.length <= 8 &&
			children.every((child) => child.matches("button")) &&
			(children.every((child) => child.hasAttribute('aria-pressed')) || (
			/(?:^|\s)(?:inline-flex|flex)(?:\s|$)/.test(classes) &&
			/(?:^|\s)rounded(?:-[^\s]+)?(?:\s|$)/.test(classes) &&
			/(?:^|\s)bg-(?:slate|gray|neutral|zinc|indigo|blue)-(?:50|100|200)(?:\s|$)/.test(
				classes,
			) &&
			activeTab(parent)))
		) {
			parent.classList.add('rfs-lg-tab-group');
			return {
				el,
				group: parent,
			};
		}

		return null;
	}

	function activeTab(group) {
		if (!group) return null;

		if (shell && group.matches('#sidebar')) {
			return group.querySelector(
				"#home.chosen,#admin.chosen,#systems button.chosen",
			);
		}

		for (const state of SELECTED) {
			const found = [...group.querySelectorAll("button," + TAB)].find((el) =>
				el.matches(state),
			);

			if (found) return found;
		}

		return null;
	}

	// ==================================================
	// WATER DROP TAB SWITCH ANIMATION
	// ==================================================

	function playSwitch(source, destination, sidebarSwitch = false) {
		if (
			!enabled() ||
			!destination ||
			!destination.width ||
			!destination.height
		) {
			return;
		}

		if (typeof ring.animate !== "function") {
			return;
		}

		stopSwitch();
		ring.classList.toggle("rfs-lg-sidebar-switch", sidebarSwitch);

		const w = destination.width;
		const h = destination.height;

		let dx = source
			? source.left + source.width / 2 - destination.left - w / 2
			: 0;

		let dy = source
			? source.top + source.height / 2 - destination.top - h / 2
			: 0;

		// Keep the whole journey visible, including distant sidebar items.
		const sx = source ? source.width / w : 1;
		const sy = source ? source.height / h : 1;

		ring.hidden = false;

		Object.assign(ring.style, {
			left: destination.left + "px",
			top: destination.top + "px",
			width: w + "px",
			height: h + "px",
		});

		switchAnimation = ring.animate(
			[
				{
					offset: 0,
					opacity: sidebarSwitch ? 1 : 0.65,
					transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})`,
					borderRadius: "10px",
				},
				{
					offset: 0.9,
					opacity: sidebarSwitch ? 1 : 0.72,
					transform: "translate(0,0) scale(1)",
					borderRadius: "10px",
				},
				{
					offset: 1,
					opacity: 0,
					transform: "translate(0,0) scale(1)",
					borderRadius: "10px",
				},
			],
			{
				duration: sidebarSwitch ? 240 : 200,
				// A gentler start makes the travel readable over long sidebar jumps.
				easing: sidebarSwitch ? "cubic-bezier(.25,.55,.3,1)" :
					win.getComputedStyle(doc.documentElement)
						.getPropertyValue("--rfs-motion-spring").trim() || "cubic-bezier(.16,.8,.3,1)",
				fill: "both",
			},
		);

		switchAnimation.onfinish = () => {
			ring.hidden = true;

			switchAnimation?.cancel();
			switchAnimation = null;
		};
	}

	// ==================================================
	// CLICK HANDLER
	// ==================================================

	function click(e) {
		if (!enabled() || e.pointerType === "touch") {
			return;
		}

		const tab = getTab(e.target);

		if (!tab) return;

		const old = activeTab(tab.group);

		if (old === tab.el) return;

		const source = old?.getBoundingClientRect();

		const before = tab.el.getBoundingClientRect();

		stopSwitch();

		switchFrame = win.requestAnimationFrame(() => {
			switchFrame = 0;

			const selected = activeTab(tab.group);

			const dest = selected && selected !== old ? selected : tab.el;

			playSwitch(
				source,
				dest.isConnected ? dest.getBoundingClientRect() : before,
				shell && tab.group.id === "sidebar",
			);
		});
	}

	// ==================================================
	// KEYBOARD TAB SWITCHING
	// ==================================================

	function keydown(e) {
		if (
			!enabled() ||
			![
				"ArrowLeft",
				"ArrowRight",
				"ArrowUp",
				"ArrowDown",
				"Home",
				"End",
			].includes(e.key)
		) {
			return;
		}

		const tab = getTab(e.target);

		if (!tab) return;

		const old = activeTab(tab.group);

		if (!old) return;

		const source = old.getBoundingClientRect();

		stopSwitch();

		switchFrame = win.requestAnimationFrame(() => {
			switchFrame = 0;

			const next = activeTab(tab.group);

			if (next && next !== old) {
				playSwitch(source, next.getBoundingClientRect(), shell && tab.group.id === "sidebar");
			}
		});
	}

	// ==================================================
	// OPTIMIZED EVENT LISTENERS
	// ==================================================

	const on = (object, event, callback, options = {}) =>
		object.addEventListener(event, callback, {
			...options,
			signal,
		});

	on(doc, "pointermove", pointerMove, {
		passive: true,
	});

	on(doc, "pointerover", pointerMove, {
		passive: true,
	});

	on(
		doc,
		"pointerout",
		(e) => {
			if (!e.relatedTarget || !findTarget(e.relatedTarget)) {
				clearHover();
			}
		},
		{
			passive: true,
		},
	);

	on(doc, "pointerleave", clearHover, {
		passive: true,
	});

	on(doc, "scroll", clearAll, {
		capture: true,
		passive: true,
	});

	on(doc, "visibilitychange", clearAll);

	on(win, "resize", clearAll);
	on(win, "blur", clearAll);

	on(doc, "click", click, {
		capture: true,
	});

	on(doc, "keydown", keydown, {
		capture: true,
	});

	on(reduced, "change", clearAll);
	on(fine, "change", clearAll);

	// ==================================================
	// DOM CHANGES AND CLEANUP
	// ==================================================

	const observer = new win.MutationObserver(() => {
		if (
			target &&
			(!target.isConnected ||
				!enabled() ||
				(shell &&
					target.matches("#workspace-toolbar .search") &&
					target.querySelector("#results:not([hidden])")))
		) {
			clearHover();
		}
	});

	observer.observe(doc.body, {
		childList: true,
		subtree: true,
	});

	const stateObserver = new win.MutationObserver(() => {
		if (
			!enabled() ||
			(shell &&
				target?.matches("#workspace-toolbar .search") &&
				target.querySelector("#results:not([hidden])"))
		) {
			clearAll();
		}
	});

	stateObserver.observe(doc.body, {
		attributes: true,
		attributeFilter: ["class"],
	});

	if (shell) {
		const results = doc.querySelector("#workspace-toolbar #results");

		if (results) {
			stateObserver.observe(results, {
				attributes: true,
				attributeFilter: ["hidden"],
			});
		}
	}

	return () => {
		clearAll();

		observer.disconnect();
		stateObserver.disconnect();

		abort.abort();

		svg.remove();
		ring.remove();
	};
}

// ==================================================
// PURCHASE / STORE / ORDER MODULE INTEGRATION
// ==================================================

function start() {
	if (
		!document.body ||
		document.documentElement.hasAttribute("data-rfs-lg-engine")
	) {
		return;
	}

	document.documentElement.setAttribute("data-rfs-lg-engine", "ready");

	attachGlass(document, true);

	const frames = new Map();

	function connect(frame) {
		let current = frames.get(frame);

		if (!current) {
			const load = () => connect(frame);

			frame.addEventListener("load", load);

			current = {
				load,
				doc: null,
				dispose: null,
			};

			frames.set(frame, current);
		}

		try {
			const child = frame.contentDocument;

			if (child && child === current.doc) {
				return;
			}

			if (!child?.body || child.URL === "about:blank") {
				current.dispose?.();

				current.doc = null;
				current.dispose = null;

				return;
			}

			current.dispose?.();

			current.doc = child;
			current.dispose = attachGlass(child);
		} catch {
			current.dispose?.();

			current.doc = null;
			current.dispose = null;

			// Leave cross-origin content untouched.
		}
	}

	function scan() {
		for (const [frame, state] of frames) {
			if (!frame.isConnected) {
				state.dispose?.();

				frame.removeEventListener("load", state.load);

				frames.delete(frame);
			}
		}

		document.querySelectorAll("iframe").forEach(connect);
	}

	scan();

	const frameObserver = new MutationObserver((records) => {
		const isFrame = (node) =>
			node.nodeType === 1 &&
			(node.matches("iframe") || node.querySelector("iframe"));

		if (
			records.some((record) =>
				[...record.addedNodes, ...record.removedNodes].some(isFrame),
			)
		) {
			scan();
		}
	});

	frameObserver.observe(document.body, {
		childList: true,
		subtree: true,
	});
}

// ==================================================
// INITIALIZE ENGINE
// ==================================================

if (document.readyState === "loading") {
	document.addEventListener("DOMContentLoaded", start, {
		once: true,
	});
} else {
	start();
}
