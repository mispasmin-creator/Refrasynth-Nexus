import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import {
	UserRound,
	UsersRound,
	UserCheck,
	UserX,
	KeyRound,
	ShieldCheck,
	ClipboardCheck,
	ShoppingCart,
	Warehouse,
	Eye,
	EyeOff,
	X,
	Check,
	ChevronRight,
	ChevronLeft,
	Ellipsis,
	LogIn,
	LockKeyhole,
	Info,
	Pencil,
	Trash2,
	Camera,
	Save,
	UserRoundPlus,
	Search,
	Timer,
	Plus,
	LogOut,
} from "lucide-react";
import { save, state, request } from "../../shared/account.js";
import { allowed, permissionGrants, canOpenUserSession } from "../../shared/access.js";
import { renderAvatar } from "../../shared/avatar.js";
import { toast, ToastContainer } from "react-toastify";
import {
	notify,
	installNotifications,
	sessionExtensionNotice,
} from "../../shared/notifications.js";
import {
	closeUserViewTab,
	createViewExpiryWarnings,
	userViewReturnLabel,
} from "../../shared/session-monitor.js";

function WorkspaceToasts() {
	const [dark, setDark] = useState(() =>
		document.body.classList.contains("dark"),
	);
	useEffect(() => {
		const observer = new MutationObserver(() =>
			setDark(document.body.classList.contains("dark")),
		);
		observer.observe(document.body, {
			attributes: true,
			attributeFilter: ["class"],
		});
		return () => observer.disconnect();
	}, []);
	return (
		<ToastContainer
			position="top-right"
			limit={4}
			autoClose={4000}
			theme={dark ? "dark" : "light"}
			closeOnClick
			pauseOnHover
		/>
	);
}
let toastRoot, toastHost;
function raiseWorkspaceToasts(closingDialog) {
	if (!toastHost) return;
	const dialog = [...document.querySelectorAll("dialog[open]")]
		.filter((item) => item !== closingDialog)
		.at(-1);
	const parent = dialog || document.body;
	// Native modal dialogs sit above every z-index. A manual popover inside the
	// active dialog keeps notifications visible and interactive in the top layer.
	if (
		typeof toastHost.showPopover === "function" &&
		toastHost.matches(":popover-open")
	)
		toastHost.hidePopover();
	if (toastHost.parentElement !== parent) parent.append(toastHost);
	if (typeof toastHost.showPopover === "function") toastHost.showPopover();
}
installNotifications(
	({ message, type, title, action, bullets, ...options }) => {
		if (!toastRoot) {
			const host = document.createElement("div");
			host.setAttribute("data-workspace-toasts", "");
			if (typeof host.showPopover === "function")
				host.setAttribute("popover", "manual");
			document.body.append(host);
			toastHost = host;
			toastRoot = createRoot(host);
			toastRoot.render(<WorkspaceToasts />);
		}
		const toastId = options.toastId || type + ":" + message;
		if (toast.isActive(toastId)) return;
		raiseWorkspaceToasts();
		const content =
			title || action || bullets?.length ? (
				<div
					className={
						bullets?.length ? "fms-toast-requirements-content" : undefined
					}
				>
					{title && <div className="fms-toast-title">{title}</div>}
					<div className={title ? "fms-toast-description" : undefined}>
						{message}
						{bullets?.length > 0 && (
							<ul className="fms-toast-bullets">
								{bullets.map((point) => (
									<li key={point}>{point}</li>
								))}
							</ul>
						)}
					</div>
					{action && (
						<button className="fms-toast-action" onClick={action.onClick}>
							{action.label}
						</button>
					)}
				</div>
			) : (
				message
			);
		(toast[type === "warning" ? "warn" : type] || toast.info)(content, {
			...options,
			...(bullets?.length ? { className: "fms-toast-requirements" } : {}),
			toastId,
		});
	},
);

// Settings retains the original API and permission model. Scoped layout rules
// protect this feature against global application styles, including portalled dialogs.
const ADMIN_LAYOUT_CSS = `/* Scoped layout: prevents shared application form, table and dialog rules
   from changing the dimensions of Settings. Theme tokens stay inherited. */
:is([data-rfs-admin-root],dialog[data-rfs-admin-modal],[data-rfs-actions]) {
  --rfs-border:var(--theme-border,#dce3eb);
  --rfs-surface:var(--theme-surface,#fff);
  --rfs-text:var(--theme-text,#17283d);
  --rfs-muted:var(--theme-muted,#627286);
  --rfs-wash:var(--theme-wash,#f3f7fb);
  --rfs-highlight:var(--theme-highlight,#edf5ff);
  --rfs-link:var(--theme-link,#2563eb);
  color:var(--rfs-text); font-family:Calibri,Arial,sans-serif;
  font-size:13px; line-height:1.4;
}
:is([data-rfs-admin-root],dialog[data-rfs-admin-modal],[data-rfs-actions]) * {box-sizing:border-box}
[data-rfs-admin-root] {width:100%;min-width:0;display:flex!important;flex-direction:column;gap:14px}
[data-rfs-admin-root] > * {margin:0!important;min-width:0}
:is([data-rfs-admin-root],dialog[data-rfs-admin-modal]) :is(form,[data-rfs-form]) {
  position:static!important; display:flex!important; flex-direction:column!important;
  width:100%!important;max-width:none!important;min-width:0!important;
  align-items:stretch!important;justify-content:flex-start!important;
  margin:0!important;padding:0!important;gap:14px!important;border:0!important;
  background:transparent!important;box-shadow:none!important;
}
:is([data-rfs-admin-root],dialog[data-rfs-admin-modal]) form > * {margin:0!important;min-width:0}
.rfs-card {min-width:0; border:1px solid var(--rfs-border)!important; border-radius:8px!important; padding:16px!important; background:var(--lg-surface)!important; box-shadow:none!important}
.rfs-heading {display:flex!important;align-items:center!important;justify-content:flex-start!important;gap:9px!important; margin:0!important; text-align:left!important;font-size:16px!important;font-weight:700!important;line-height:1.3!important;min-width:0}
.rfs-icon {display:inline-flex!important;align-items:center!important;justify-content:center!important;flex:none!important;width:34px!important;height:34px!important;border-radius:7px!important;background:var(--rfs-highlight);color:var(--rfs-link);border:1px solid color-mix(in srgb,var(--rfs-link) 15%,var(--rfs-border))}
.rfs-head {display:flex!important;align-items:center!important;justify-content:space-between!important;gap:12px!important;min-width:0; width:100%!important;flex-wrap:wrap}
.rfs-person {display:flex!important;flex:1 1 auto;align-items:center!important;justify-content:flex-start!important;gap:10px!important;min-width:0;text-align:left!important}
.rfs-person-copy {display:flex!important;flex-direction:column!important;align-items:flex-start!important;gap:2px;min-width:0}
.rfs-person-copy strong,.rfs-person-copy small {max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rfs-avatar {display:inline-flex!important;align-items:center!important;justify-content:center!important;flex:none!important;width:46px!important;height:46px!important;overflow:hidden;border-radius:50%;background:var(--rfs-highlight);color:var(--rfs-link);border:1px solid var(--rfs-border);font-weight:700;font-size:19px}
.rfs-avatar[data-small="true"] {width:24px!important;height:24px!important;font-size:11px}
.rfs-avatar img {width:100%!important;height:100%!important;object-fit:cover}
.rfs-person-line {display:flex!important;align-items:center!important;justify-content:space-between!important;gap:12px!important;padding:12px!important;border:1px solid var(--rfs-border);border-radius:7px;background:var(--rfs-wash);width:100%!important;min-width:0}
.rfs-photo-row {display:flex!important;align-items:center!important;justify-content:space-between!important;gap:10px;flex-wrap:wrap;padding:3px 0 14px;border-bottom:1px solid var(--rfs-border);width:100%!important}
.rfs-photo-actions {display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.rfs-profile-grid {display:grid!important;grid-template-columns:minmax(0,1fr) minmax(250px,300px);align-items:stretch!important;gap:14px;width:100%!important}
.rfs-profile-grid > .rfs-card {display:flex!important;flex-direction:column!important;gap:14px}
.rfs-profile-grid .rfs-password-form {flex:1}
.rfs-password-submit {margin-top:auto!important;width:100%!important}
.rfs-fields {display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 14px!important;align-items:start!important;width:100%!important;min-width:0!important;max-width:none!important}
.rfs-fields[data-cols="4"] {grid-template-columns:repeat(4,minmax(0,1fr))}
.rfs-fields[data-cols="3"] {grid-template-columns:repeat(3,minmax(0,1fr))}
.rfs-fields[data-cols="1"] {grid-template-columns:minmax(0,1fr)}
:is([data-rfs-admin-root],dialog[data-rfs-admin-modal]) label.rfs-field {
 display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-start!important;
 width:100%!important;min-width:0!important;max-width:none!important;margin:0!important;padding:0!important;gap:5px!important;
 border:0!important;background:transparent!important;text-align:left!important;line-height:1.35!important;
}
.rfs-field-label {display:block!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px;font-weight:500;color:var(--rfs-text)}
.rfs-required {color:#dc2626!important;margin-left:4px!important;font-weight:700}
.rfs-control,.rfs-input-group,.rfs-search {height:34px!important;min-height:34px!important;max-height:34px!important;box-sizing:border-box!important;border:1px solid var(--rfs-border)!important;border-radius:10px!important;background:var(--lg-surface)!important;color:var(--rfs-text)!important;font:inherit!important;box-shadow:none!important;min-width:0!important;margin:0!important;text-align:left!important}
:is([data-rfs-admin-root],dialog[data-rfs-admin-modal]) input.rfs-control {width:100%!important;max-width:none!important;padding:0 10px!important}
:is([data-rfs-admin-root],dialog[data-rfs-admin-modal]) select.rfs-control {padding:0 26px 0 10px!important;max-width:none!important}
.rfs-input-group,.rfs-search {display:flex!important;align-items:center!important;gap:0!important;padding:0!important;width:100%!important;min-width:0!important;overflow:hidden}
.rfs-input-group > input,.rfs-search > input {display:block!important;flex:1 1 0%!important;width:0!important;min-width:0!important;max-width:none!important;height:100%!important;min-height:0!important;max-height:none!important;padding:0 10px!important;margin:0!important;border:0!important;border-radius:0!important;box-shadow:none!important;background:transparent!important;color:inherit!important;font:inherit!important;text-align:left!important;outline:none!important}
.rfs-prefix {height:100%;width:32px;flex:none;display:grid;place-items:center;color:var(--rfs-muted);background:var(--rfs-wash);border-right:1px solid var(--rfs-border)}
.rfs-eye {height:100%!important;width:32px!important;min-width:32px!important;flex:none!important;display:grid!important;place-items:center!important;border:0!important;background:transparent!important;color:var(--rfs-muted)!important;padding:0!important;margin:0!important;box-shadow:none!important;position:static!important;cursor:pointer}
.rfs-search > svg {margin-left:10px;flex:none;color:var(--rfs-muted)}
.rfs-search > input {padding-left:8px!important}
.rfs-control:focus-visible,.rfs-input-group:focus-within,.rfs-search:focus-within {outline:2px solid color-mix(in srgb,var(--rfs-link) 48%,transparent)!important;outline-offset:1px}
.rfs-control:disabled,.rfs-input-group:has(input:disabled),.rfs-input-group:has(input:read-only) {background:var(--rfs-wash)!important;color:var(--rfs-muted)!important}
.rfs-input-group input::placeholder,.rfs-search input::placeholder,.rfs-control::placeholder {color:var(--rfs-muted);opacity:.85}
.rfs-button {display:inline-flex!important;align-items:center!important;justify-content:center!important;flex:none;gap:6px!important;min-height:34px!important;height:34px!important;max-height:34px!important;width:auto;min-width:0!important;padding:0 12px!important;border-radius:6px!important;border:1px solid var(--rfs-border)!important;background:var(--lg-surface)!important;color:var(--rfs-text)!important;white-space:nowrap!important;font:inherit!important;font-weight:600!important;box-shadow:none!important;margin:0!important;cursor:pointer}
.rfs-button:hover:not(:disabled) {background:var(--lg-pill)!important}
.rfs-button[data-primary="true"] {background:var(--lg-surface)!important;color:var(--rfs-text)!important;border-color:var(--lg-edge)!important}
.rfs-button[data-primary="true"]:hover:not(:disabled) {background:var(--lg-pill)!important}
.rfs-button:disabled {opacity:.48;cursor:not-allowed}
.rfs-button.rfs-danger {color:#dc2626!important}
.rfs-button.rfs-password-submit {width:100%!important}
.rfs-button.rfs-icon-button {width:32px!important;padding:0!important}
.rfs-button.rfs-row-button {height:26px!important;min-height:26px!important;max-height:26px!important;padding:0 7px!important;font-size:12px!important}
.rfs-tabsbar {display:flex!important;justify-content:space-between!important;align-items:center!important;gap:10px;flex-wrap:wrap}
.rfs-tabsbar .rfs-search {width:252px!important;max-width:100%}
.rfs-tabs {display:inline-flex!important;align-items:center!important;gap:3px!important;padding:3px!important;border:1px solid var(--rfs-border);background:var(--lg-surface);border-radius:8px}
.rfs-tabs .rfs-button {background:transparent!important;color:var(--rfs-muted)!important;border:1px solid transparent!important;box-shadow:none!important;outline:none!important}
.rfs-tabs .rfs-button[aria-selected="true"] {background:var(--lg-surface)!important;border-color:var(--rfs-border)!important;color:var(--rfs-text)!important;box-shadow:0 1px 3px #0000000e!important}
.rfs-tabs .rfs-button:hover:not(:disabled) {background:var(--lg-pill)!important;border-color:var(--lg-edge)!important;color:var(--rfs-text)!important;box-shadow:var(--lg-rim)!important}
.rfs-tabs .rfs-button:focus-visible {outline:1px dashed var(--rfs-muted)!important;outline-offset:1px}
.rfs-kpis {display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:12px!important;margin-bottom:14px}
.rfs-kpi {display:flex!important;align-items:center!important;gap:11px!important;min-height:74px!important;height:74px!important;padding:12px!important}
.rfs-kpi[data-tone="blue"] {--rfs-kpi-accent:#2563eb}
.rfs-kpi[data-tone="green"] {--rfs-kpi-accent:#15803d}
.rfs-kpi[data-tone="red"] {--rfs-kpi-accent:#dc2626}
.rfs-kpi[data-tone="purple"] {--rfs-kpi-accent:#7c3aed}
.rfs-card.rfs-kpi {background:color-mix(in srgb,var(--rfs-surface) 94%,var(--rfs-kpi-accent))!important;border-color:color-mix(in srgb,var(--rfs-border) 65%,var(--rfs-kpi-accent))!important;color:var(--rfs-kpi-accent)!important}
.rfs-kpi .rfs-icon {background:color-mix(in srgb,var(--rfs-surface) 88%,var(--rfs-kpi-accent))!important;border-color:color-mix(in srgb,var(--rfs-border) 65%,var(--rfs-kpi-accent))!important}
.rfs-kpi :is(small,strong,.rfs-icon),.rfs-kpi .rfs-icon svg {color:inherit!important}
.rfs-kpi .rfs-icon svg {width:18px!important;height:18px!important;stroke:currentColor!important}
body.dark .rfs-card.rfs-kpi,[data-night] .rfs-card.rfs-kpi {color:color-mix(in srgb,var(--rfs-kpi-accent) 65%,white)!important}
.rfs-kpi strong {display:block;font-size:23px;line-height:1.15;font-weight:700;margin-top:3px}
.rfs-directory {display:flex!important;flex-direction:column!important;gap:12px}
.rfs-directory-shell {min-width:0}
.rfs-filters {display:flex!important;align-items:center!important;gap:8px!important;flex-wrap:nowrap;width:100%!important}
.rfs-filters .rfs-search {flex:1 1 0%!important;width:0!important}
.rfs-filters select.rfs-control {width:132px!important;flex:none!important}
.rfs-table-wrap {width:100%;min-width:0;overflow:auto;border:1px solid var(--rfs-border);border-radius:7px}
.rfs-table {width:100%!important;min-width:0!important;table-layout:fixed!important;border-collapse:separate!important;border-spacing:0!important;margin:0!important;border:0!important;font-size:12px!important;color:var(--rfs-text)!important}
.rfs-table :is(td,th) {padding:0 9px!important;height:32px!important;vertical-align:middle!important;white-space:nowrap!important;text-overflow:ellipsis!important;overflow:hidden!important;border:0!important;border-bottom:1px solid var(--rfs-border)!important;border-right:1px solid var(--rfs-border)!important;text-align:left!important;font-size:12px!important;line-height:1.25!important;background:var(--rfs-surface)}
.rfs-table th {height:34px!important;background:var(--rfs-wash)!important;font-weight:700!important;position:sticky;top:0;z-index:1}
.rfs-table :is(th,td):last-child {border-right:0!important}
.rfs-table tbody tr:last-child td {border-bottom:0!important}
.rfs-table tbody tr:hover td {background:var(--rfs-wash)}
.rfs-directory-table {min-width:1050px!important}
.rfs-directory-table :is(th,td):is(:nth-child(1),:nth-child(n+7)) {text-align:center!important;padding-inline:5px!important}
.rfs-table td[colspan] {height:65px!important;text-align:center!important}
.rfs-table-name {display:flex!important;align-items:center!important;justify-content:flex-start!important;gap:8px!important;min-width:0;width:100%;text-align:left}
.rfs-table-name > span:last-child {flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left}
.rfs-role,.rfs-status {display:inline-flex!important;align-items:center!important;justify-content:center!important;height:24px!important;min-height:24px!important;max-height:24px!important;width:100px!important;min-width:100px!important;max-width:100px!important;box-sizing:border-box!important;padding:0 5px!important;border:1px solid var(--rfs-border)!important;border-radius:5px!important;background:var(--rfs-wash)!important;color:var(--rfs-text)!important;font-size:11.5px!important;font-weight:600!important;white-space:nowrap!important;line-height:1!important;flex:none!important}
.rfs-role[data-role="super"],.rfs-role[data-role="admin"] {background:color-mix(in srgb,var(--rfs-surface) 88%,#8b5cf6)!important;border-color:color-mix(in srgb,var(--rfs-border) 74%,#8b5cf6)!important;color:color-mix(in srgb,var(--rfs-text) 57%,#8b5cf6)!important}
.rfs-status {width:76px!important;min-width:76px!important;max-width:76px!important;gap:5px;background:color-mix(in srgb,var(--rfs-surface) 88%,#10b981)!important;border-color:color-mix(in srgb,var(--rfs-border) 72%,#10b981)!important;color:color-mix(in srgb,var(--rfs-text) 55%,#10b981)!important}
.rfs-status[data-inactive="true"] {background:color-mix(in srgb,var(--rfs-surface) 88%,#ef4444)!important;border-color:color-mix(in srgb,var(--rfs-border) 72%,#ef4444)!important;color:color-mix(in srgb,var(--rfs-text) 55%,#ef4444)!important}
.rfs-status::before {content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.rfs-link {display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:3px!important;padding:0!important;margin:0!important;border:0!important;background:none!important;box-shadow:none!important;color:var(--rfs-link)!important;font:inherit!important;cursor:pointer;white-space:nowrap}
.rfs-pagination {display:flex!important;justify-content:flex-end!important;align-items:center!important;gap:6px!important;flex-wrap:wrap}
.rfs-pagination > small {margin-right:auto}
[data-rfs-actions] {position:fixed!important;width:208px!important;min-width:208px!important;max-width:208px!important;display:flex!important;flex-direction:column!important;gap:2px!important;padding:5px!important;z-index:2147483000!important;border:1px solid var(--rfs-border);background:var(--lg-surface);border-radius:7px;box-shadow:0 9px 28px #0002}
[data-rfs-actions] .rfs-button {justify-content:flex-start!important;border-color:transparent!important;height:30px!important;min-height:30px!important;max-height:30px!important;width:100%!important}
dialog[data-rfs-admin-modal] {position:fixed!important;inset:0!important;margin:auto!important;width:min(600px,calc(100vw - 24px))!important;min-width:0!important;max-width:none!important;height:auto!important;min-height:0!important;max-height:86dvh!important;overflow:hidden!important;border:1px solid var(--rfs-border,#dce3eb)!important;border-radius:10px!important;background:var(--lg-surface)!important;padding:0!important;box-shadow:0 18px 60px #0f172a35!important;font-size:13px!important}
dialog[data-rfs-admin-modal][open] {display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-start!important}
dialog[data-rfs-admin-modal]::backdrop {background:rgba(15,23,42,.44)!important;backdrop-filter:none}
dialog[data-rfs-admin-modal="access"] {width:min(960px,calc(100vw - 24px))!important}
dialog[data-rfs-admin-modal="compact"] {inset:auto!important;top:50%!important;left:50%!important;transform:translate(-50%,-50%);margin:0!important;width:min(440px,calc(100vw - 24px))!important;height:fit-content!important}
dialog[data-rfs-admin-modal="compact"] .rfs-modal-body {flex:0 1 auto!important;display:flex;flex-direction:column;gap:8px}
dialog[data-rfs-admin-modal="compact"] .rfs-modal-body p {margin:0!important}
dialog[data-rfs-admin-modal="wizard"] {inset:12px 12px 12px auto!important;margin:auto 0!important;width:min(1000px,calc(100vw - 24px))!important;height:min(680px,calc(100dvh - 24px))!important;max-height:calc(100dvh - 24px)!important}
.rfs-modal-head,.rfs-modal-footer {display:flex!important;align-items:center!important;justify-content:space-between!important;gap:10px!important;flex:none!important;min-width:0;position:static!important;width:100%!important;padding:13px 16px!important;margin:0!important;background:var(--lg-surface)!important}
.rfs-modal-head {border-bottom:1px solid var(--rfs-border)}
.rfs-modal-footer {border-top:1px solid var(--rfs-border);justify-content:flex-end!important;flex-wrap:wrap}
.rfs-modal-footer > span:first-child:not(.rfs-button) {margin-right:auto}
.rfs-modal-body {flex:1 1 auto!important;min-height:0!important;min-width:0!important;overflow:auto!important;overscroll-behavior:contain;padding:16px!important;margin:0!important;max-height:none!important}
[data-rfs-admin-modal="wizard"] .rfs-modal-body {padding:0!important;overflow:hidden!important;display:flex!important}
.rfs-modal-title {display:flex!important;align-items:center!important;gap:10px;min-width:0}
.rfs-modal-title p {margin:3px 0 0!important}
.rfs-wizard {display:grid!important;grid-template-columns:190px minmax(0,1fr);width:100%!important;min-width:0!important;min-height:0!important;flex:1!important}
.rfs-wizard-sidebar {position:static!important;inset:auto!important;width:auto!important;min-width:0!important;max-width:none!important;min-height:0!important;max-height:none!important;height:auto!important;overflow:auto!important;display:flex!important;flex-direction:column!important;gap:12px!important;background:var(--lg-surface)!important;border-right:1px solid var(--rfs-border);padding:14px 12px!important;margin:0!important}
.rfs-progress-head {display:flex;align-items:center;justify-content:space-between;gap:5px;font-size:11px;color:var(--rfs-muted)}
.rfs-progress {height:5px;background:var(--rfs-border);border-radius:5px;overflow:hidden}
.rfs-progress > span {display:block;height:100%;background:#2563eb;border-radius:5px;transition:width .18s}
.rfs-step-list {list-style:none!important;padding:0!important;margin:3px 0 0!important;display:flex!important;flex-direction:column!important;gap:8px!important;min-width:0!important}
.rfs-step {display:flex!important;align-items:center!important;gap:8px!important;padding:9px 7px!important;border:1px solid transparent!important;border-radius:7px!important;color:var(--rfs-muted)!important;min-width:0;white-space:nowrap}
.rfs-step[aria-current="step"] {background:var(--lg-pill)!important;border-color:var(--rfs-border)!important;color:var(--rfs-link)!important}
.rfs-step[data-done="true"] .rfs-icon {color:#14966b;background:color-mix(in srgb,var(--rfs-surface) 90%,#10b981)}
.rfs-step .rfs-icon {width:30px!important;height:30px!important}
.rfs-wizard-content {padding:18px!important;overflow:auto!important;min-width:0!important;min-height:0!important;max-width:none!important;width:100%!important;display:block!important}
.rfs-step-subtitle {color:var(--rfs-muted);font-size:12px;margin:5px 0 16px!important}
.rfs-stack {display:flex!important;flex-direction:column!important;gap:12px!important;min-width:0!important;width:100%!important}
.rfs-stack > * {margin:0!important;min-width:0}
.rfs-notice {display:flex!important;align-items:flex-start!important;gap:8px!important;padding:11px 12px!important;border-radius:6px!important;border:1px solid var(--rfs-border);background:var(--rfs-highlight)!important;color:var(--rfs-link)!important;margin:0!important;text-align:left!important;font-size:12px!important;line-height:1.5}
.rfs-notice svg {flex:none;margin-top:1px}
.rfs-access-toolbar {display:flex!important;align-items:center!important;gap:6px!important;flex-wrap:wrap;min-width:0}
.rfs-access-toolbar .rfs-search {flex:1 1 180px!important;width:auto!important}
.rfs-access-toolbar .rfs-button {padding:0 8px!important;font-size:12px!important}
.rfs-system {border:1px solid var(--rfs-border)!important;border-radius:7px!important;overflow:hidden!important;background:var(--lg-surface)!important;min-width:0}
.rfs-system summary {display:flex!important;align-items:center!important;gap:8px!important;min-height:44px;padding:8px 10px!important;cursor:pointer;list-style:none!important;color:var(--rfs-text)!important;background:var(--lg-surface)!important;font-weight:600!important;margin:0!important}
.rfs-system summary::-webkit-details-marker {display:none}
.rfs-system summary .rfs-summary-arrow {margin-left:auto;flex:none}
.rfs-system[open] > summary .rfs-summary-arrow {transform:rotate(90deg)}
.rfs-system .rfs-icon {height:28px!important;width:28px!important}
.rfs-permissions-table {min-width:590px!important}
.rfs-permissions-table :is(th,td):not(:first-child) {text-align:center!important}
.rfs-permissions-table th:first-child {width:37%}
.rfs-permissions-table th label {width:100%!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;padding:4px 0!important;margin:0!important;gap:4px!important;border:0!important;background:none!important}
.rfs-permissions-table input[type=checkbox],.rfs-system input[type=checkbox] {display:inline-block!important;width:14px!important;height:14px!important;min-width:14px!important;min-height:14px!important;max-width:14px!important;padding:0!important;margin:0!important;vertical-align:middle;accent-color:#2563eb}
.rfs-permissions-table th {height:auto!important;min-height:34px!important}
.rfs-permissions-table td[data-depth="1"] {padding-left:24px!important}
.rfs-permissions-table td[data-depth="2"] {padding-left:38px!important}
.rfs-access-cards {display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px!important}
.rfs-access-card {display:flex!important;flex-direction:column!important;align-items:flex-start!important;justify-content:flex-start!important;gap:7px!important;width:100%!important;min-width:0!important;min-height:144px!important;padding:12px!important;text-align:left!important;cursor:pointer}
.rfs-access-card[aria-pressed="true"] {background:var(--rfs-highlight)!important;border-color:var(--rfs-link)!important}
.rfs-access-card .rfs-count {font-size:23px;line-height:1.2;font-weight:700}
.rfs-access-card .rfs-count small {font-size:12px;font-weight:400;color:var(--rfs-muted)}
.rfs-access-card .rfs-card-link {display:flex;align-items:center;gap:4px;font-size:12px;color:var(--rfs-link);margin-top:auto}
.rfs-detail-header {display:flex!important;align-items:center!important;justify-content:space-between!important;gap:10px;flex-wrap:wrap}
.rfs-detail-header .rfs-search {width:220px!important;max-width:100%}
.rfs-review-details {display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px!important;margin:0!important}
.rfs-review-details dd {margin:4px 0 0!important;color:var(--rfs-text);font-weight:600;overflow-wrap:anywhere}
.rfs-review-counts {display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px!important}
.rfs-review-counts > div {padding:10px!important;display:flex!important;align-items:center!important;justify-content:space-between!important;gap:5px;font-size:12px}
.rfs-review-counts strong {font-size:20px;color:var(--rfs-link)}
.rfs-review-row {display:flex!important;align-items:center!important;justify-content:space-between!important;gap:10px;padding:7px 10px!important;border-top:1px solid var(--rfs-border);font-size:12px}
.rfs-review-row > span {min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rfs-review-row[data-depth="1"] {padding-left:24px!important}.rfs-review-row[data-depth="2"] {padding-left:38px!important}
@media (max-width:1200px) {.rfs-profile-grid {grid-template-columns:minmax(0,1fr) 260px}.rfs-profile-grid .rfs-fields[data-cols="4"] {grid-template-columns:repeat(2,minmax(0,1fr))}.rfs-filters select.rfs-control {width:114px!important}}
@media (max-width:900px) {.rfs-profile-grid {grid-template-columns:minmax(0,1fr)}.rfs-profile-grid .rfs-fields[data-cols="4"] {grid-template-columns:repeat(4,minmax(0,1fr))}.rfs-filters {flex-wrap:wrap}.rfs-filters .rfs-search {flex-basis:220px!important}.rfs-kpis {grid-template-columns:repeat(2,minmax(0,1fr))}.rfs-wizard {grid-template-columns:168px minmax(0,1fr)}.rfs-wizard-sidebar {padding:12px 8px!important}}
@media (max-width:640px) {.rfs-profile-grid .rfs-fields[data-cols="4"],.rfs-fields[data-cols="3"],.rfs-review-details {grid-template-columns:repeat(2,minmax(0,1fr))}.rfs-wizard {display:flex!important;flex-direction:column!important}.rfs-wizard-sidebar {border-right:0;border-bottom:1px solid var(--rfs-border);flex:none!important;gap:7px!important}.rfs-step-list {display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px!important}.rfs-step {flex-direction:column;gap:3px!important;padding:5px 2px!important;font-size:10px!important}.rfs-step small {display:none}.rfs-step .rfs-icon {width:25px!important;height:25px!important}.rfs-wizard-content {flex:1!important;padding:14px!important}.rfs-access-cards {grid-template-columns:1fr}.rfs-access-card {min-height:105px!important}.rfs-filters select.rfs-control {flex:1 1 105px!important}.rfs-modal-footer {padding:10px!important}.rfs-review-counts {grid-template-columns:1fr}.rfs-tabsbar .rfs-search {width:100%!important}.rfs-person-line {flex-wrap:wrap}}
@media (max-width:420px) {.rfs-fields,.rfs-fields[data-cols="3"],.rfs-profile-grid .rfs-fields[data-cols="4"] {grid-template-columns:1fr}.rfs-kpis {gap:8px}.rfs-kpi {padding:8px!important}.rfs-kpi .rfs-icon {width:28px!important;height:28px!important}}
@media (max-width:900px) {
 .rfs-kpis {grid-template-columns:repeat(2,minmax(0,1fr))!important}
 .rfs-kpi > div {min-width:0}
 .rfs-kpi small {overflow-wrap:anywhere}
 .rfs-filters {flex-wrap:wrap!important}
 .rfs-filters .rfs-search {flex:1 1 100%!important;width:100%!important}
}
@media (max-width:640px) {
 .rfs-photo-row,.rfs-head {flex-wrap:wrap!important}
 .rfs-photo-actions {flex-wrap:wrap!important}
 .rfs-kpi {gap:8px!important}
 .rfs-tabsbar > .rfs-search {width:100%!important;flex-basis:100%}
 .rfs-pagination {flex-wrap:wrap!important;gap:6px!important}
 .rfs-pagination > small {flex-basis:100%}
 .rfs-modal-title {overflow-wrap:anywhere}
 .rfs-modal-title > div {min-width:0}
 dialog[data-rfs-admin-modal="wizard"] {inset:8px!important;width:calc(100vw - 16px)!important;height:calc(100dvh - 16px)!important;max-height:calc(100dvh - 16px)!important}
 .rfs-step-list {display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important}
 .rfs-step {white-space:normal;text-align:center}
 .rfs-modal-footer > span:first-child:not(.rfs-button) {flex-basis:100%;margin-right:0}
 .rfs-button {min-height:40px!important}
 .rfs-photo-actions .rfs-button {height:auto!important}
}

/* Permission matrices: fixed columns for both editable and read-only states. */
dialog[data-rfs-admin-modal] .rfs-matrix-scroll {
 width:100%!important; min-width:0!important; max-width:none!important;
 max-height: min(360px, 44dvh)!important; overflow:auto!important;
 position:relative!important; margin:0!important; padding:0!important;
 overscroll-behavior:contain; scrollbar-gutter:stable;
}
dialog[data-rfs-admin-modal] .rfs-matrix-scroll.rfs-table-wrap {
 border:1px solid var(--rfs-border)!important; border-radius:7px!important;
}
dialog[data-rfs-admin-modal] table.rfs-permissions-table {
 display:table!important; table-layout:fixed!important; width:100%!important;
 min-width:580px!important; max-width:none!important; border-collapse:separate!important;
 border-spacing:0!important; padding:0!important; margin:0!important;
}
dialog[data-rfs-admin-modal] table.rfs-permissions-table colgroup {display:table-column-group!important}
dialog[data-rfs-admin-modal] table.rfs-permissions-table col {display:table-column!important}
dialog[data-rfs-admin-modal] table.rfs-permissions-table col.rfs-page-column {width:36%!important}
dialog[data-rfs-admin-modal] table.rfs-permissions-table col.rfs-action-column {width:10.6666667%!important}
dialog[data-rfs-admin-modal] table.rfs-permissions-table thead {
 display:table-header-group!important; position:static!important; width:auto!important;
}
dialog[data-rfs-admin-modal] table.rfs-permissions-table tbody {
 display:table-row-group!important; width:auto!important;
 max-height:none!important; height:auto!important; overflow:visible!important;
 position:static!important; transform:none!important;
}
dialog[data-rfs-admin-modal] table.rfs-permissions-table tr {
 display:table-row!important; width:auto!important; position:static!important;
 transform:none!important; padding:0!important; margin:0!important;
}
dialog[data-rfs-admin-modal] table.rfs-permissions-table :is(th,td) {
 display:table-cell!important; width:auto!important; min-width:0!important; max-width:none!important;
 box-sizing:border-box!important; vertical-align:middle!important;
 text-align:center!important; padding:0 5px!important; border-right:0!important;
 height:32px!important; line-height:1.25!important;
}
dialog[data-rfs-admin-modal] table.rfs-permissions-table :is(th,td):first-child {
 text-align:left!important; padding-inline:12px!important;
}
dialog[data-rfs-admin-modal] table.rfs-permissions-table td[data-depth="1"] {padding-left:26px!important}
dialog[data-rfs-admin-modal] table.rfs-permissions-table td[data-depth="2"] {padding-left:40px!important}
dialog[data-rfs-admin-modal] table.rfs-permissions-table th {
 height:34px!important; position:sticky!important; top:0!important; z-index:3!important;
}
dialog[data-rfs-admin-modal] table.rfs-editable-matrix th {height:52px!important}
dialog[data-rfs-admin-modal] table.rfs-permissions-table .rfs-permission-head {
 display:flex!important; align-items:center!important; justify-content:center!important;
 flex-direction:column!important; gap:4px!important; width:100%!important;
 max-width:none!important; min-width:0!important; padding:3px 0!important;
 margin:0!important; white-space:nowrap!important; font-size:11px!important;
 line-height:1.1!important; text-align:center!important;
}
dialog[data-rfs-admin-modal] table.rfs-permissions-table .rfs-permission-cell {
 display:flex!important; align-items:center!important; justify-content:center!important;
 width:100%!important; min-width:0!important; margin:0!important; padding:0!important;
}
dialog[data-rfs-admin-modal] .rfs-permissions-table input[type="checkbox"],
dialog[data-rfs-admin-modal] .rfs-system > summary input[type="checkbox"] {
 display:block!important; width:14px!important; height:14px!important;
 min-width:14px!important; max-width:14px!important; min-height:14px!important; max-height:14px!important;
 padding:0!important; margin:0!important; position:static!important; inset:auto!important;
 float:none!important; transform:none!important; flex:none!important;
 accent-color:#2563eb!important;
 box-shadow:none!important;
}

 /* Settings checkbox - Light Mode */
:root:not([data-night]) body:not(.dark)
dialog[data-rfs-admin-modal] input[type="checkbox"] {
    color-scheme: light !important;
    accent-color: #2563eb !important;
    appearance: auto !important;
}

dialog[data-rfs-admin-modal] .rfs-permissions-table .rfs-grant {
 color:#15966b!important; font-size:16px!important; font-weight:700!important; line-height:1!important;
}
dialog[data-rfs-admin-modal] .rfs-permissions-table .rfs-no-grant {color:var(--rfs-muted)!important}
dialog[data-rfs-admin-modal] .rfs-system > summary .rfs-system-count {
 margin-left:auto!important; flex:none!important; white-space:nowrap!important;
}
dialog[data-rfs-admin-modal] .rfs-system > summary .rfs-summary-arrow {margin-left:0!important}
dialog[data-rfs-admin-modal] .rfs-review-system-body {padding:10px!important; display:flex!important; flex-direction:column!important; gap:10px!important}
dialog[data-rfs-admin-modal] .rfs-wizard-content {overflow-anchor:none!important}
/* Shared theme icon coloring must not override contrast on solid buttons. */
:is([data-rfs-admin-root],dialog[data-rfs-admin-modal],[data-rfs-actions]) .rfs-button[data-primary="true"] :is(svg,svg *) {
 color:currentColor!important; stroke:currentColor!important; fill:none!important;
}
:is([data-rfs-admin-root],dialog[data-rfs-admin-modal],[data-rfs-actions]) .rfs-button[data-primary="true"] svg {
 flex:none!important; opacity:1!important; width:15px!important; height:15px!important;
}

/* Only the real admin-as-user workspace controls use these styles. */
#workspace-toolbar[data-rfs-session-toolbar] {
 display:flex!important;align-items:center!important;gap:8px!important;
 flex-wrap:nowrap!important;min-width:0!important;padding:8px 12px!important;
}
#workspace-toolbar[data-rfs-session-toolbar] > .search {
 flex:1 1 220px!important;min-width:40px!important;max-width:none!important;width:auto!important;margin:0!important;
}
#workspace-toolbar[data-rfs-session-toolbar] > .search input {width:100%!important;min-width:0!important}
#workspace-toolbar[data-rfs-session-toolbar] > label {display:none!important}
#workspace-toolbar[data-rfs-session-toolbar] > #toggle {height:34px!important;min-height:34px!important;width:34px!important;border-radius:11px!important;flex:none!important;align-items:center;justify-content:center}
#workspace-toolbar[data-rfs-session-toolbar] > .search {height:34px!important;box-sizing:border-box}
#workspace-toolbar[data-rfs-session-toolbar] #identity {min-width:0;max-width:none;white-space:nowrap}
#workspace-toolbar[data-rfs-session-toolbar] > #logout[hidden] {display:none!important}
[data-rfs-session-mount] {font-family:Calibri,Arial,sans-serif;color:var(--theme-text,var(--text,#17283d));min-width:0!important}
[data-rfs-session-mount][data-placement="toolbar"] {flex:none!important;margin:0!important;padding:0!important}
[data-rfs-session-mount][data-placement="fallback"] {
 display:flex!important;align-items:center!important;justify-content:flex-end!important;
 border:1px solid var(--theme-border,var(--edge,#dbe3ed));border-radius:8px!important;
 padding:8px 12px!important;margin:0 0 9px!important;background:var(--theme-surface,var(--card,#fff))!important;
}
[data-rfs-session-mount] * {box-sizing:border-box}
[data-rfs-session-mount] .rfs-session-strip {
 display:flex!important;align-items:center!important;justify-content:flex-start!important;
 gap:10px!important;min-width:0!important;white-space:nowrap!important;line-height:1.3!important;
}
[data-rfs-session-mount] .rfs-session-person {display:flex!important;align-items:center!important;gap:7px!important;min-width:0!important}
[data-rfs-session-mount] .rfs-session-person-icon {
 width:34px!important;height:34px!important;display:inline-flex!important;align-items:center!important;
 justify-content:center!important;flex:none!important;border-radius:11px!important;color:var(--theme-link,#2563eb)!important;
 border:1px solid var(--theme-border,var(--edge,#d7e1ee));background:var(--theme-highlight,#edf4ff);
}
[data-rfs-session-mount] svg {width:15px!important;height:15px!important;flex:none!important;color:inherit!important;stroke:currentColor!important;fill:none!important}
[data-rfs-session-mount] svg * {stroke:currentColor!important}
[data-rfs-session-mount] .rfs-session-meta {display:flex!important;flex-direction:column!important;align-items:flex-start!important;gap:2px!important;min-width:0!important}
[data-rfs-session-mount] .rfs-session-meta small {font-size:10.5px!important;line-height:1.15!important;font-weight:400!important;color:var(--theme-muted,var(--muted,#64748b))!important;margin:0!important}
[data-rfs-session-mount] .rfs-session-meta strong {font-size:12px!important;line-height:1.25!important;font-weight:700!important;white-space:nowrap!important}
[data-rfs-session-mount] .rfs-session-divider {width:1px!important;height:28px!important;background:var(--theme-border,var(--edge,#dbe3ed));flex:none!important}
[data-rfs-session-mount] .rfs-session-clock {
 display:flex!important;align-items:center!important;justify-content:center!important;gap:5px!important;
 height:34px!important;min-width:88px!important;padding:0 8px!important;border-radius:11px!important;
 background:var(--rfs-clock-surface,var(--lg-surface))!important;border:1px solid var(--rfs-clock-border,var(--lg-edge))!important;color:var(--rfs-clock-ink,var(--theme-text))!important;box-shadow:var(--lg-rim)!important;
 font-size:13px!important;font-weight:700!important;font-variant-numeric:tabular-nums;
}
[data-rfs-session-mount] .rfs-session-clock:is([data-level="warning"],[data-level="critical"],[data-level="expired"]) {
 --rfs-clock-surface:var(--lg-ruby);--rfs-clock-border:var(--theme-danger);--rfs-clock-ink:var(--theme-danger);
}
[data-rfs-session-mount] button {
 display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:5px!important;
 width:auto!important;min-width:0!important;height:34px!important;min-height:34px!important;max-height:34px!important;
 margin:0!important;padding:0 9px!important;border:1px solid var(--theme-border,var(--edge,#dbe3ed))!important;
 border-radius:11px!important;background:var(--lg-surface)!important;box-shadow:var(--lg-rim)!important;
 font:600 12px Calibri,Arial,sans-serif!important;white-space:nowrap!important;cursor:pointer!important;
}
[data-rfs-session-mount] button:hover:not(:disabled) {background:var(--lg-pill)!important}
[data-rfs-session-mount] button:disabled {opacity:.5!important;cursor:not-allowed!important}
[data-rfs-session-mount] :is(.rfs-session-extend,.rfs-session-exit) {color:var(--theme-text)!important;border-color:var(--lg-edge)!important}
[data-rfs-session-mount] .rfs-session-announcement {
 position:absolute!important;width:1px!important;height:1px!important;overflow:hidden!important;
 clip:rect(0,0,0,0)!important;white-space:nowrap!important;padding:0!important;
}
#workspace-toolbar[data-rfs-session-toolbar][data-rfs-session-compact] {gap:6px!important}
#workspace-toolbar[data-rfs-session-compact] .rfs-session-strip {gap:6px!important}
#workspace-toolbar[data-rfs-session-compact] > .search kbd {display:none!important}
#workspace-toolbar[data-rfs-session-toolbar][data-rfs-session-narrow] {gap:4px!important}
#workspace-toolbar[data-rfs-session-narrow] .rfs-session-strip {gap:4px!important}
#workspace-toolbar[data-rfs-session-toolbar][data-rfs-session-narrow] {flex-wrap:wrap!important}
#workspace-toolbar[data-rfs-session-narrow] .rfs-session-strip {flex-wrap:wrap!important}
[data-rfs-session-mount][data-placement="fallback"] .rfs-session-strip {justify-content:flex-end!important;flex-wrap:wrap!important}
@media(max-width:450px) {
 [data-rfs-session-mount][data-placement="fallback"] .rfs-session-strip {justify-content:flex-start!important;gap:6px!important}
}
@media(max-width:900px) {
 #workspace-toolbar[data-rfs-session-toolbar] {flex-wrap:wrap!important;gap:8px!important}
 #workspace-toolbar[data-rfs-session-toolbar] > .search {order:1;flex:1 1 calc(100% - 56px)!important;min-width:0!important}
 #workspace-toolbar[data-rfs-session-toolbar] > #toggle {order:0}
 #workspace-toolbar[data-rfs-session-toolbar] > [data-rfs-session-mount] {order:3;flex:1 1 100%!important}
 #workspace-toolbar[data-rfs-session-toolbar] .rfs-session-strip {flex-wrap:wrap!important;gap:8px!important}
 #workspace-toolbar[data-rfs-session-toolbar] .rfs-session-person {flex:1 1 120px!important}
 #workspace-toolbar[data-rfs-session-toolbar] .rfs-session-person .rfs-session-meta strong {max-width:none!important}
 #workspace-toolbar[data-rfs-session-toolbar] .rfs-session-meta:not(.rfs-session-person .rfs-session-meta) strong {max-width:none!important}
 #workspace-toolbar[data-rfs-session-toolbar] > [data-rfs-session-exit-mount] {order:4;flex:1 1 0!important}
}

/* Permission search context and full serial-number column. */
.rfs-directory-table col.rfs-serial-column {width:64px!important;min-width:64px!important}
.rfs-directory-table :is(th,td):first-child {
 width:64px!important;min-width:64px!important;max-width:64px!important;
 white-space:nowrap!important;text-overflow:clip!important;overflow:visible!important;
 text-align:center!important;padding-inline:4px!important;
}
.rfs-directory-table th:first-child {font-size:12px!important;letter-spacing:normal!important}
.rfs-search[data-clearable="true"] input::-webkit-search-cancel-button {appearance:none!important;display:none!important}
.rfs-search .rfs-search-clear {
 display:inline-flex!important;align-items:center!important;justify-content:center!important;
 flex:none!important;width:26px!important;min-width:26px!important;height:26px!important;min-height:26px!important;
 margin:0 3px 0 0!important;padding:0!important;border:0!important;border-radius:4px!important;
 background:transparent!important;color:var(--rfs-muted)!important;box-shadow:none!important;cursor:pointer!important;
}
.rfs-search .rfs-search-clear:hover {background:var(--rfs-wash)!important}
.rfs-search .rfs-search-clear svg {width:14px!important;height:14px!important;flex:none!important;color:inherit!important;stroke:currentColor!important}
dialog[data-rfs-admin-modal] .rfs-permission-label {
 display:block!important;max-width:100%!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important;
}
dialog[data-rfs-admin-modal] .rfs-permission-breadcrumb {
 display:flex!important;align-items:center!important;justify-content:flex-start!important;
 width:100%!important;min-width:0!important;gap:4px!important;white-space:nowrap!important;line-height:1.3!important;
}
dialog[data-rfs-admin-modal] .rfs-permission-parent {
 flex:0 1 auto!important;min-width:0!important;max-width:78%!important;
 overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important;font-weight:600!important;color:var(--rfs-text)!important;
}
dialog[data-rfs-admin-modal] .rfs-permission-separator {flex:none!important;color:var(--rfs-muted)!important}
dialog[data-rfs-admin-modal] .rfs-permission-leaf {
 flex:0 1 auto!important;min-width:0!important;white-space:nowrap!important;
 overflow:hidden!important;text-overflow:ellipsis!important;color:var(--rfs-link)!important;font-weight:500!important;
}

`;
function installAdminStyles() {
	const existing = document.querySelector("style[data-rfs-admin-styles]");
	if (existing) {
		if (existing.textContent !== ADMIN_LAYOUT_CSS)
			existing.textContent = ADMIN_LAYOUT_CSS;
		return;
	}
	const style = document.createElement("style");
	style.dataset.rfsAdminStyles = "";
	style.textContent = ADMIN_LAYOUT_CSS;
	document.head.appendChild(style);
}

const ui = {
	control:
		"h-8 min-h-8 w-full min-w-0 rounded-md border border-solid border-[var(--theme-border)] bg-[var(--theme-surface)] px-2.5 py-0 text-xs text-[var(--theme-text)] shadow-none outline-none focus:border-blue-500 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:bg-[var(--theme-wash)] disabled:text-[var(--theme-muted)] read-only:bg-[var(--theme-wash)]",
	button:
		"inline-flex min-h-8 shrink-0 items-center justify-center gap-1.5 rounded-md border border-solid border-[var(--theme-border)] bg-[var(--theme-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--theme-text)] shadow-none hover:bg-[var(--theme-wash)] focus-visible:outline-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-50",
	primary: "border-transparent bg-blue-600 text-white hover:bg-blue-700",
	card: "m-0 min-w-0 rounded-md border border-solid border-[var(--theme-border)] bg-[var(--theme-surface)] p-4 shadow-none",
	heading:
		"m-0 flex items-center gap-2 text-[15px] font-semibold text-[var(--theme-text)]",
	muted: "text-[11px] text-[var(--theme-muted)]",
	row: "flex flex-wrap items-center gap-2",
	cell: "border-0 border-b border-solid border-[var(--theme-border)] px-3 py-2 text-left text-xs",
	checkbox:
		"m-0 h-3.5 w-3.5 shrink-0 cursor-pointer accent-blue-600 disabled:cursor-not-allowed",
};
const actions = ["read", "write", "mis", "approve", "delete", "export"];
const role = (a) =>
	a.admin ? "Super Admin" : a.systemAdmin ? "Admin" : "User";
const username = (a) => String(a.username || a.id || "").replace(/^@/, "");
const userIdPattern = /^[a-zA-Z0-9_.-]{2,48}$/;
const emailPattern = /^[a-zA-Z0-9]+(?:\.[a-zA-Z0-9]+)*@[gG][mM][aA][iI][lL]\.[cC][oO][mM]$/;
const indianMobilePattern = /^[6-9][0-9]{9}$/;
const indianMobileError = "Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9.";
function indianPhoneValue(value) {
	return String(value || "").replace(/[\s()-]/g, "").replace(/^\+91(?=[0-9]{10}$)/, "");
}
function duplicateIdentityError(accounts, ownId, key, value) {
	if (!["email", "employee", "phone"].includes(key)) return "";
	const normalize = (text) => key === "phone" ? indianPhoneValue(text) : String(text || "").trim().toLowerCase();
	const normalized = normalize(value);
	if (!normalized || !accounts.some((a) => a.id !== ownId && normalize(a[key]) === normalized)) return "";
	return key === "email" ? "This email already belongs to another user. Choose another."
		: key === "phone" ? "This mobile number already belongs to another user. Choose another."
		: "This Employee ID already exists. Choose another.";
}
function contactError(key, value, requireEmail = false) {
	const text = String(value || "").trim();
	if (key === "email" && ((requireEmail && !text) || (text && !emailPattern.test(text))))
		return "Enter a valid Gmail address ending exactly with @gmail.com, e.g. name@gmail.com.";
	if (key === "phone" && !text) return "Mobile number is required.";
	if (key === "phone" && text && !indianMobilePattern.test(indianPhoneValue(text)))
		return indianMobileError;
	return "";
}
function profileChangeSignature(draft, passwordDraft = {}) {
	const fields = ["name", "email", "employee", "phone", "department", "designation", "photo"]
		.map(key => [key, key === "phone" ? indianPhoneValue(draft[key]) : String(draft[key] ?? "")]);
	// Current password authorizes a change; autofilling it is not an unsaved edit.
	return JSON.stringify({ fields, password: String(passwordDraft.password || ""), confirmation: String(passwordDraft.confirmPassword || "") });
}
function fieldForError(message) {
	return /employee/i.test(message) ? "employee" : /mobile|phone/i.test(message) ? "phone"
		: /email|gmail/i.test(message) ? "email" : /username|user id/i.test(message) ? "username"
		: /current password/i.test(message) ? "current" : /password/i.test(message) ? "password"
		: /name/i.test(message) ? "name" : null;
}
function profileDraftError(draft, accounts, ownId, requireEmail) {
	for (const [key, message] of [["name", "Enter a full name."], ["employee", "Employee ID is required."], ["phone", "Mobile number is required."]])
		if (!String(draft[key] || "").trim()) return [key, message];
	for (const key of ["email", "phone", "employee"]) {
		const error = contactError(key, draft[key], requireEmail) || duplicateIdentityError(accounts, ownId, key, draft[key]);
		if (error) return [key, error];
	}
	return null;
}
function credentialDraftError(draft, confirmation, accounts, ownId, passwordRequired) {
	if (!userIdPattern.test(draft.username)) return ["username", "Enter a valid User ID (2–48 letters, digits, dots, underscores or hyphens)."];
	if (accounts.some(a => a.id !== ownId && username(a).toLowerCase() === draft.username.trim().toLowerCase())) return ["username", "This User ID already exists. Choose another."];
	if (passwordRequired && !draft.password) return ["password", "Password is required."];
	if (draft.password && (draft.password.length < 10 || draft.password.length > 128)) return ["password", "Use 10–128 characters for the password."];
	if ((draft.password || confirmation) && draft.password !== confirmation) return ["confirmPassword", "Passwords do not match."];
	return null;
}
function showFieldError(root, field, message, toast = true, focus = true) {
	const input = root?.querySelector(`[name="${field}"]`);
	input?.dispatchEvent(new CustomEvent("rfs-field-error", { detail: message }));
	if (focus) input?.focus();
	if (toast) notify(message, "warning");
}
function useUnsavedChanges(value) {
	const [saved, setSaved] = useState(value);
	const dirty = saved !== value;
	const live = useRef(dirty);
	useLayoutEffect(() => { live.current = dirty; }, [dirty, value, saved]);
	const confirmDiscard = () => !live.current || window.confirm("You have unsaved changes. Discard them?");
	useEffect(() => {
		if (!dirty) return;
		const unload = (event) => {
			if (!live.current) return;
			event.preventDefault();
			event.returnValue = "";
		};
		const navigate = (event) => {
			const target = event.target.closest?.('#sidebar [data-page], #home, #admin, #rail-logout, #logout, [data-rfs-admin-root] [role="tab"]');
			if (!target || target.matches(':disabled,[aria-disabled="true"],.chosen,[aria-selected="true"]')) return;
			if (!confirmDiscard()) { event.preventDefault(); event.stopImmediatePropagation(); }
			else live.current = false;
		};
		window.addEventListener("beforeunload", unload);
		document.addEventListener("click", navigate, true);
		return () => { window.removeEventListener("beforeunload", unload); document.removeEventListener("click", navigate, true); };
	}, [dirty]);
	return { confirmDiscard, markClean(next = value) { live.current = false; setSaved(next); } };
}
function credentialNotice(field, message) {
	const userId = field === "username";
	notify(
		message || (userId ? "Enter a valid User ID." : "Enter a valid password."),
		"warning",
		{
			title: userId ? "User ID Requirements" : "Password Requirements",
			bullets: userId
				? [
						"User ID Must contain 2–48 characters.",
						"Allowed characters: A–Z, a–z, 0–9, dot (.), underscore (_) and hyphen (-).",
						"Spaces and the @ symbol are not allowed. Example: Digeshwar_05",
						"User ID Must be unique and is not case-sensitive; Digeshwar and digeshwar count as same ID.",
					]
				: [
						"Password Must contain 10–128 characters.",
						"A password is Required when creating a new user.",
						"When editing, leave it blank to keep the existing password.",
					],
			autoClose: 7000,
		},
	);
}
function invalidCredential(event) {
	event.preventDefault();
	const input = event.currentTarget;
	if (input.form?.querySelector(":invalid") === input) input.focus();
	credentialNotice(input.name);
}
const protectedUser = (a) => Boolean(a.admin || a.systemAdmin);
const systemIcon = (m) =>
	m === "store" ? Warehouse : m === "purchase" ? ShoppingCart : ClipboardCheck;
const profileFields = [
	["name", "Full Name"],
	["email", "Email Address", "email"],
	["employee", "Employee ID"],
	["phone", "Phone Number", "tel"],
	["department", "Department"],
	["designation", "Designation"],
];
const steps = [
	["Profile", "Personal information", UserRound],
	["Credentials", "Login information", KeyRound],
	["Access", "System permissions", ShieldCheck],
	["Review", "Review and save", ClipboardCheck],
];

function Button({ primary, className = "", children, ...props }) {
	return (
		<button
			type="button"
			data-primary={Boolean(primary)}
			className={`rfs-button ${className}`}
			{...props}
		>
			{children}
		</button>
	);
}
function Heading({ Icon, children }) {
	return (
		<h2 className="rfs-heading">
			<span className="rfs-icon">
				<Icon size={18} />
			</span>
			{children}
		</h2>
	);
}
function Avatar({ account, small = false }) {
	return (
		<span className="rfs-avatar" data-small={small}>
			{account.photo ? (
				<img src={account.photo} alt="" />
			) : (
				String(account.name || "U")
					.charAt(0)
					.toUpperCase()
			)}
		</span>
	);
}
function Person({ account }) {
	return (
		<div className="rfs-person">
			<Avatar account={account} />
			<div className="rfs-person-copy">
				<strong title={account.name}>{account.name}</strong>
				<small className={ui.muted}>@{username(account)}</small>
			</div>
		</div>
	);
}
function RoleBadge({ account }) {
	return (
		<span
			className="rfs-role"
			data-role={
				account.admin ? "super" : account.systemAdmin ? "admin" : "user"
			}
		>
			{role(account)}
		</span>
	);
}
function StatusBadge({ account }) {
	return (
		<span className="rfs-status" data-inactive={Boolean(account.disabled)}>
			{account.disabled ? "Inactive" : "Active"}
		</span>
	);
}
function SearchBox({ className = "", onClear, ...props }) {
	const input = useRef(null);
	const clearable = typeof onClear === "function";
	return (
		<div className={`rfs-search ${className}`} data-clearable={clearable}>
			<Search size={15} aria-hidden="true" />
			<input ref={input} type="search" {...props} />
			{clearable && String(props.value ?? "").length > 0 && (
				<button
					type="button"
					className="rfs-search-clear"
					aria-label="Clear search"
					title="Clear search"
					onMouseDown={(e) => e.preventDefault()}
					onClick={() => {
						onClear();
						input.current?.focus();
					}}
				>
					<X size={14} />
				</button>
			)}
		</div>
	);
}
function Field({
	label,
	required,
	password,
	prefix,
	className = "",
	...props
}) {
	const [visible, setVisible] = useState(false);
	const id = useId();
	const inputRef = useRef(null);
	const [error, setError] = useState("");
	useEffect(() => {
		const input = inputRef.current;
		const report = (event) => setError(event.detail);
		input.addEventListener("rfs-field-error", report);
		return () => input.removeEventListener("rfs-field-error", report);
	}, []);
	return (
		<label className={`rfs-field ${className}`} htmlFor={id}>
			<span className="rfs-field-label" title={label}>
				{label}
				{required && (
					<span className="rfs-required" aria-hidden="true">
						*
					</span>
				)}
			</span>
			<span className="rfs-input-group">
				{prefix && (
					<span className="rfs-prefix" aria-hidden="true">
						{prefix}
					</span>
				)}
				<input
					ref={inputRef}
					id={id}
					maxLength={props.type === "tel" ? 16 : password ? 128 : 80}
					required={required}
					{...props}
					aria-invalid={error ? "true" : undefined}
					aria-describedby={[props["aria-describedby"], error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined}
					onChange={(event) => { setError(""); props.onChange?.(event); }}
					onInvalid={(event) => {
						event.preventDefault();
						const message = event.currentTarget.validity.valueMissing ? `${label} is required.` : event.currentTarget.validationMessage;
						setError(message);
						if (event.currentTarget.form?.querySelector(":invalid") === event.currentTarget) {
							event.currentTarget.focus();
							if (props.onInvalid) props.onInvalid(event); else notify(message, "warning");
						}
					}}
					type={
						password ? (visible ? "text" : "password") : props.type || "text"
					}
				/>
				{password && (
					<button
						type="button"
						className="rfs-eye"
						disabled={props.disabled}
						aria-label={visible ? "Hide password" : "Show password"}
						aria-pressed={visible}
						onClick={() => setVisible((v) => !v)}
					>
						{visible ? <EyeOff size={15} /> : <Eye size={15} />}
					</button>
				)}
			</span>
			{error && <small id={`${id}-error`} role="status" style={{ color: "var(--theme-danger)", fontSize: 12 }}>{error}</small>}
		</label>
	);
}

function ProfileFields({
	draft,
	setDraft,
	readOnly = false,
	full = false,
	requireEmail = false,
	onFieldBlur,
}) {
	return (
		<div className="rfs-fields" data-cols={full ? "4" : "3"}>
			{(full
				? profileFields
				: [
						profileFields[0],
						profileFields[2],
						profileFields[3],
						profileFields[1],
						profileFields[4],
						profileFields[5],
					]
			).map(([key, label, type]) => (
				<Field
					key={key}
					label={label}
					name={key}
					placeholder={key === "phone" ? "10-digit mobile number" : key === "email" ? "name@gmail.com" : `Enter ${label.toLowerCase()}`}
					prefix={key === "phone" ? "+91" : undefined}
					aria-label={key === "phone" ? "Phone number, India country code +91" : undefined}
					type={type}
					pattern={key === "email" ? emailPattern.source : key === "phone" ? indianMobilePattern.source : undefined}
					maxLength={key === "phone" ? 10 : key === "email" ? 254 : 80}
					inputMode={key === "phone" ? "numeric" : key === "email" ? "email" : undefined}
					required={key === "name" || key === "employee" || key === "phone" || (requireEmail && key === "email")}
					readOnly={readOnly}
					value={key === "phone" ? indianPhoneValue(draft.phone) : draft[key] || ""}
					onBlur={(e) => {
						const error = contactError(key, e.target.value, requireEmail);
						if (error) {
							e.target.dispatchEvent(new CustomEvent("rfs-field-error", { detail: error }));
							notify(error, "warning");
						}
						else onFieldBlur?.(key, e.target.value);
					}}
					onInvalid={key === "email" || key === "phone" ? (e) => {
						e.preventDefault();
						e.currentTarget.focus();
						const error = contactError(key, e.currentTarget.value, requireEmail) || "Enter a valid Gmail address ending exactly with @gmail.com.";
						e.currentTarget.dispatchEvent(new CustomEvent("rfs-field-error", { detail: error }));
						notify(error, "warning");
					} : undefined}
					onPaste={key === "phone" && !readOnly ? (e) => {
						e.preventDefault();
						const pasted = indianPhoneValue(e.clipboardData.getData("text"));
						const input = e.currentTarget;
						const next = input.value.slice(0, input.selectionStart ?? 0) + pasted + input.value.slice(input.selectionEnd ?? input.value.length);
						const error = /^[0-9]{0,10}$/.test(next) ? "" : indianMobileError;
						input.dispatchEvent(new CustomEvent("rfs-field-error", { detail: error }));
						if (!error) setDraft({ ...draft, phone: next });
						else notify(error, "warning");
					} : undefined}
					onChange={(e) => {
						if (key === "phone" && !/^[0-9]{0,10}$/.test(e.target.value)) return;
						setDraft({ ...draft, [key]: e.target.value });
					}}
				/>
			))}
			{full && <Field label="Role" value={role(draft)} disabled />}
			{full && <Field label="Firm Name" value="Refrasynth" disabled />}
		</div>
	);
}
function Notice({ children }) {
	return (
		<div className="rfs-notice">
			<Info size={15} />
			<span>{children}</span>
		</div>
	);
}
function Modal({
	title,
	subtitle,
	Icon = UserRound,
	onClose,
	wide = false,
	drawer = false,
	compact = false,
	children,
	footer,
	locked = false,
}) {
	const ref = useRef(null);
	const id = useId();
	useEffect(() => {
		installAdminStyles();
		const dialog = ref.current;
		if (!dialog.open) dialog.showModal();
		raiseWorkspaceToasts();
		return () => {
			raiseWorkspaceToasts(dialog);
			if (dialog.open) dialog.close();
		};
	}, []);
	const close = () => {
		if (!locked) onClose();
	};
	return createPortal(
		<dialog
			ref={ref}
			aria-labelledby={id}
			data-rfs-admin-modal={
				drawer
					? "wizard"
					: wide
						? "access"
						: compact
							? "compact"
							: "credentials"
			}
			onCancel={(e) => {
				e.preventDefault();
				close();
			}}
		>
			<div className="rfs-modal-head">
				<div className="rfs-modal-title">
					<span className="rfs-icon">
						<Icon size={20} />
					</span>
					<div>
						<h2 id={id} className="rfs-heading">
							{title}
						</h2>
						{subtitle && <p className={ui.muted}>{subtitle}</p>}
					</div>
				</div>
				<Button
					className="rfs-icon-button"
					disabled={locked}
					aria-label="Close"
					onClick={close}
				>
					<X size={16} />
				</Button>
			</div>
			<div className="rfs-modal-body">{children}</div>
			{footer && <div className="rfs-modal-footer">{footer}</div>}
		</dialog>,
		document.body,
	);
}

function Checkbox({ checked, indeterminate, ...props }) {
	const ref = useRef(null);
	useEffect(() => {
		ref.current.indeterminate = Boolean(indeterminate);
	}, [indeterminate]);
	return (
		<input
			ref={ref}
			type="checkbox"
			className={ui.checkbox}
			checked={checked}
			{...props}
		/>
	);
}
function permissionRows(module, page) {
	const key = module + page.path;
	return [
		{ key, label: page.label, page },
		...(page.tabs || []).map((tab) => ({
			key: key + "#" + tab.id,
			label: tab.label,
			page,
			tab,
		})),
	];
}
function permissionPath(row) {
	const pageLabel = String(row.page?.label || row.label || "");
	if (!row.tab) return [pageLabel];
	const tabs = row.page?.tabs || [];
	const path = [String(row.tab.label || row.label || "")];
	const seen = new Set([row.tab.id]);
	let parentId = row.tab.parentTab;
	while (parentId && !seen.has(parentId)) {
		seen.add(parentId);
		const parent = tabs.find((tab) => tab.id === parentId);
		if (!parent) break;
		path.unshift(String(parent.label || parent.id));
		parentId = parent.parentTab;
	}
	return [pageLabel, ...path].filter(Boolean);
}
function permissionMatches(row, query, systemName = "") {
	const normalize = (value) =>
		String(value ?? "")
			.toLowerCase()
			.replace(/[›>]/g, " ")
			.replace(/\s+/g, " ")
			.trim();
	const needle = normalize(query);
	if (!needle) return true;
	return normalize(
		[
			systemName,
			row.page?.label,
			row.label,
			row.key,
			permissionPath(row).join(" "),
		].join(" "),
	).includes(needle);
}
function PermissionLabel({ row, searching = false }) {
	const path = permissionPath(row);
	const title = path.join(" › ");
	if (!searching || !row.tab) {
		return (
			<span className="rfs-permission-label" title={title}>
				{row.tab ? "↳ " : ""}
				{row.label}
			</span>
		);
	}
	return (
		<span
			className="rfs-permission-breadcrumb"
			title={title}
			aria-label={title}
		>
			<span className="rfs-permission-parent">
				{path.slice(0, -1).join(" › ")}
			</span>
			<ChevronRight
				size={12}
				className="rfs-permission-separator"
				aria-hidden="true"
			/>
			<span className="rfs-permission-leaf">{path[path.length - 1]}</span>
		</span>
	);
}
function stats(account, catalog) {
	const systems = Object.entries(catalog).map(([m, pages]) =>
		allowed(pages, m, account),
	);
	return {
		systems: systems.filter((p) => p.length).length,
		pages: systems.reduce((n, p) => n + p.length, 0),
		tabs: systems.flat().reduce((n, p) => n + (p.tabs?.length || 0), 0),
	};
}
function AccessSummary({ account, catalog }) {
	const s = stats(account, catalog);
	return (
		<span className={ui.muted}>
			{s.systems} systems · {s.pages} pages · {s.tabs} tabs
		</span>
	);
}

function PermissionColumns() {
	return (
		<colgroup>
			<col className="rfs-page-column" />
			{actions.map((action) => (
				<col key={action} className="rfs-action-column" />
			))}
		</colgroup>
	);
}
function PermissionMatrix({
	account,
	rows,
	searching = false,
	emptyMessage = "No matching pages or tabs.",
}) {
	return (
		<table className="rfs-table rfs-permissions-table rfs-readonly-matrix">
			<PermissionColumns />
			<thead>
				<tr>
					<th scope="col">Page / Tab</th>
					{actions.map((action) => (
						<th key={action} scope="col" className="uppercase">
							{action.toUpperCase()}
						</th>
					))}
				</tr>
			</thead>
			<tbody>
				{rows.map((row) => {
					const grants = account.admin
						? actions
						: permissionGrants(account, row.key, row.tab);
					return (
						<tr key={row.key} data-permission-key={row.key}>
							<td
								data-depth={
									!searching && row.tab ? (row.tab.parentTab ? 2 : 1) : 0
								}
								title={permissionPath(row).join(" › ")}
								className={row.tab ? "" : "font-semibold"}
							>
								<PermissionLabel row={row} searching={searching} />
							</td>
							{actions.map((action) => {
								const granted = Boolean(
									account.admin || grants.includes(action),
								);
								return (
									<td key={action}>
										<span className="rfs-permission-cell">
											<span
												className={granted ? "rfs-grant" : "rfs-no-grant"}
												title={
													granted
														? `${action}: assigned`
														: `${action}: not assigned`
												}
												aria-label={`${action}: ${granted ? "assigned" : "not assigned"}`}
											>
												{granted ? "✓" : "—"}
											</span>
										</span>
									</td>
								);
							})}
						</tr>
					);
				})}
				{!rows.length && (
					<tr>
						<td colSpan={actions.length + 1}>{emptyMessage}</td>
					</tr>
				)}
			</tbody>
		</table>
	);
}

function AccessEditor({ draft, setDraft, names, catalog }) {
	const [query, setQuery] = useState("");
	const [expanded, setExpanded] = useState({});
	const rights = draft.rights || {};
	const allRows = Object.entries(catalog).flatMap(([m, pages]) =>
		pages.flatMap((p) => permissionRows(m, p)),
	);
	const matches = (row, m) => permissionMatches(row, query, names[m]);
	const has = (row, action) =>
		permissionGrants(draft, row.key, row.tab).includes(action);
	function change(rows, action, value) {
		const next = structuredClone(rights);
		for (const row of allRows) {
			const grants = permissionGrants(draft, row.key, row.tab);
			if (!Object.hasOwn(next, row.key) && grants.includes("read"))
				next[row.key] = [...grants];
		}
		function apply(row) {
			const grants = new Set(
				permissionGrants({ ...draft, rights: next }, row.key, row.tab),
			);
			if (action === "read" && !value) delete next[row.key];
			else {
				if (value) {
					grants.add("read");
					grants.add(action);
				} else grants.delete(action);
				next[row.key] = [...grants];
			}
		}
		for (const row of rows) {
			apply(row);
			if (row.tab && value) {
				const parent = row.key.split("#")[0];
				next[parent] = [...new Set([...(next[parent] || []), "read"])];
				if (row.tab.parentTab)
					next[parent + "#" + row.tab.parentTab] = [
						...new Set([
							...(next[parent + "#" + row.tab.parentTab] || []),
							"read",
						]),
					];
			}
			if (!row.tab && action === "read")
				for (const child of allRows.filter(
					(r) => r.tab && r.key.startsWith(row.key + "#"),
				))
					apply(child);
			if (row.tab && action === "read" && !value)
				for (const child of allRows.filter(
					(r) =>
						r.tab?.parentTab === row.tab.id &&
						r.key.startsWith(row.key.split("#")[0] + "#"),
				))
					delete next[child.key];
			if (row.tab && action === "read" && !value) {
				const parent = row.key.split("#")[0];
				if (
					!row.page.tabs.some((t) =>
						next[parent + "#" + t.id]?.includes("read"),
					)
				)
					delete next[parent];
			}
		}
		setDraft({ ...draft, rights: next });
	}
	return (
		<div className="rfs-stack">
			<Notice>
				Other actions include Read. Clearing a page removes its tab grants.
				Column checkboxes apply to the whole system, including filtered rows.
			</Notice>
			<div className="rfs-access-toolbar">
				<SearchBox
					placeholder="Search systems, pages and tabs"
					aria-label="Search permissions"
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					onClear={() => setQuery("")}
					onKeyDown={(e) => {
						if (e.key === "Enter") e.preventDefault();
					}}
				/>
				<Button
					onClick={() =>
						change(
							allRows.filter((r) => matches(r, r.key.split("/")[0])),
							"read",
							true,
						)
					}
				>
					Select read
				</Button>
				<Button
					onClick={() =>
						change(
							allRows.filter((r) => matches(r, r.key.split("/")[0])),
							"read",
							false,
						)
					}
				>
					Clear
				</Button>
				<Button
					onClick={() =>
						setExpanded(
							Object.fromEntries(Object.keys(catalog).map((m) => [m, true])),
						)
					}
				>
					Expand
				</Button>
				<Button onClick={() => setExpanded({})}>Collapse</Button>
			</div>
			{Object.entries(catalog).map(([m, pages]) => {
				const rows = pages.flatMap((p) => permissionRows(m, p));
				const visible = rows.filter((r) => matches(r, m));
				if (!visible.length) return null;
				const assigned = rows.filter((r) => has(r, "read")).length;
				const Icon = systemIcon(m);
				return (
					<details
						key={m}
						open={Boolean(query) || Boolean(expanded[m])}
						onToggle={(e) => {
							if (!query) {
								const open = e.currentTarget.open;
								setExpanded((old) =>
									old[m] === open ? old : { ...old, [m]: open },
								);
							}
						}}
						className="rfs-system"
					>
						<summary className="flex cursor-pointer list-none items-center gap-2 bg-[var(--theme-wash)] px-3 py-3 font-semibold">
							<span
								onClick={(e) => e.stopPropagation()}
								className="inline-flex"
							>
								<Checkbox
									aria-label={`All ${names[m]} pages`}
									checked={assigned === rows.length}
									indeterminate={assigned > 0 && assigned < rows.length}
									disabled={Boolean(query)}
									onChange={(e) => change(rows, "read", e.target.checked)}
								/>
							</span>
							<span className="rfs-icon">
								<Icon size={16} />
							</span>
							{names[m]}
							<span className="rfs-system-count">
								<AccessSummary account={draft} catalog={{ [m]: pages }} />
							</span>
							<ChevronRight size={14} className="rfs-summary-arrow" />
						</summary>
						<div className="rfs-matrix-scroll">
							<table className="rfs-table rfs-permissions-table rfs-editable-matrix">
								<PermissionColumns />
								<thead className="sticky top-0 z-10 bg-[var(--theme-wash)]">
									<tr>
										<th scope="col">Page / Tab</th>
										{actions.map((action) => {
											const n = rows.filter((r) => has(r, action)).length;
											return (
												<th key={action} scope="col">
													<label className="rfs-permission-head uppercase">
														<span>{action}</span>
														<Checkbox
															aria-label={`${names[m]} all ${action}`}
															checked={n === rows.length}
															indeterminate={n > 0 && n < rows.length}
															onChange={(e) =>
																change(rows, action, e.target.checked)
															}
														/>
													</label>
												</th>
											);
										})}
									</tr>
								</thead>
								<tbody>
									{visible.map((row) => (
										<tr key={row.key} className="hover:bg-[var(--theme-wash)]">
											<td
												data-depth={
													!query.trim() && row.tab
														? row.tab.parentTab
															? 2
															: 1
														: 0
												}
												title={permissionPath(row).join(" › ")}
												className={row.tab ? "" : "font-semibold"}
											>
												<PermissionLabel
													row={row}
													searching={Boolean(query.trim())}
												/>
											</td>
											{actions.map((action) => (
												<td key={action} className={`${ui.cell} text-center`}>
													<span className="rfs-permission-cell">
														<Checkbox
															aria-label={`${row.key} ${action}`}
															checked={has(row, action)}
															disabled={action !== "read" && !has(row, "read")}
															onChange={(e) =>
																change([row], action, e.target.checked)
															}
														/>
													</span>
												</td>
											))}
										</tr>
									))}
								</tbody>
							</table>
						</div>
					</details>
				);
			})}
		</div>
	);
}

function AccessView({ account, catalog, names, onClose }) {
	const [selected, setSelected] = useState(null);
	const [query, setQuery] = useState("");
	return (
		<Modal
			title="Access Details"
			subtitle="View assigned systems, pages and permissions"
			Icon={ShieldCheck}
			onClose={onClose}
			wide
			footer={
				<>
					<AccessSummary account={account} catalog={catalog} />
					<Button onClick={onClose}>Close</Button>
				</>
			}
		>
			<div className="rfs-stack">
				<div className="rfs-person-line">
					<Person account={account} />
					<RoleBadge account={account} />
				</div>
				<div className="rfs-access-cards">
					{Object.entries(catalog).map(([m, pages]) => {
						const Icon = systemIcon(m);
						return (
							<button
								type="button"
								key={m}
								aria-pressed={selected === m}
								onClick={() => {
									setSelected(selected === m ? null : m);
									setQuery("");
								}}
								className="rfs-card rfs-access-card"
							>
								<span className="rfs-icon">
									<Icon size={19} />
								</span>
								<strong>{names[m]}</strong>
								<span className="rfs-count">
									{stats(account, { [m]: pages }).pages}{" "}
									<small>/ {pages.length}</small>
								</span>
								<small className={ui.muted}>
									Pages accessible ·{" "}
									{pages.reduce((n, p) => n + (p.tabs?.length || 0), 0)}{" "}
									available tabs
								</small>
								<span className="rfs-card-link">
									{selected === m ? "Hide Permissions" : "View Permissions"}
									<ChevronRight size={13} />
								</span>
							</button>
						);
					})}
				</div>
				{selected && (
					<>
						<div className="rfs-detail-header">
							<h3 className="m-0 flex-1 text-sm font-semibold">
								{names[selected]} Permissions
							</h3>
							<SearchBox
								aria-label="Search access details"
								placeholder="Search pages or tabs"
								value={query}
								onChange={(e) => setQuery(e.target.value)}
								onClear={() => setQuery("")}
							/>
						</div>
						<Notice>
							All available pages and tabs are listed. A dash means that
							permission is not assigned.
						</Notice>
						<div className="rfs-table-wrap rfs-matrix-scroll">
							<PermissionMatrix
								account={account}
								searching={Boolean(query.trim())}
								rows={catalog[selected]
									.flatMap((p) => permissionRows(selected, p))
									.filter((r) => permissionMatches(r, query, names[selected]))}
							/>
						</div>
					</>
				)}
			</div>
		</Modal>
	);
}

function UserWizard({
	original,
	unified,
	initialStep = 0,
	preview,
	names,
	catalog,
	accounts,
	onClose,
	onSaved,
}) {
	const [draft, setDraft] = useState(() => {
		const a = structuredClone(
			original || {
				id: crypto.randomUUID(),
				name: "",
				username: "",
				rights: {},
			},
		);
		delete a.password;
		return {
			...a,
			username: original ? username(original) : "",
			firm: "Refrasynth",
		};
	});
	const [step, setStep] = useState(initialStep);
	const [saving, setSaving] = useState(false);
	const formId = useId();
	const [confirmation, setConfirmation] = useState("");
	const unsaved = useUnsavedChanges(JSON.stringify({ draft, confirmation }));
	const pendingError = useRef(null);
	const closeWizard = () => { if (!saving && unsaved.confirmDiscard()) onClose(); };
	const savePending = useRef(false);
	const form = useRef(null);
	const content = useRef(null);
	useEffect(() => {
		const node = content.current;
		if (!node) return;
		node.scrollTop = 0;
		const frame = requestAnimationFrame(() => {
			node.scrollTop = 0;
			if (pendingError.current) {
				const [field, message] = pendingError.current;
				pendingError.current = null;
				showFieldError(form.current, field, message, false);
			}
		});
		return () => cancelAnimationFrame(frame);
	}, [step]);
	const currentDraft = useRef(draft);
	useEffect(() => {
		currentDraft.current = draft;
	}, [draft]);
	useEffect(
		() => () => {
			delete currentDraft.current.password;
		},
		[],
	);
	function duplicateProfileField(key, value) {
		const error = duplicateIdentityError(accounts, original?.id, key, value);
		if (error) showFieldError(form.current, key, error, true, false);
		return Boolean(error);
	}
	function reportError(field, message, toast = true, focus = true) {
		if (!field) return;
		if (form.current?.querySelector(`[name="${field}"]`)) showFieldError(form.current, field, message, toast, focus);
		else {
			pendingError.current = [field, message];
			setStep(["username", "password", "confirmPassword"].includes(field) ? 1 : 0);
			if (toast) notify(message, "warning");
		}
	}
	async function submit(event) {
		event.preventDefault();
		if (savePending.current || saving || (step === 3 && preview)) return;
		const error = profileDraftError(draft, accounts, original?.id, unified)
			|| ((step === 1 || step === 3) && credentialDraftError(draft, confirmation, accounts, original?.id, !preview && !original));
		if (error) return reportError(...error);
		if (step < 3) return setStep(step + 1);
		savePending.current = true;
		setSaving(true);
		try {
			const user = { ...draft, name: draft.name.trim() };
			if (!user.password) delete user.password;
			const result = await save("user", { user }, message => reportError(fieldForError(message), message, false));
			if (result?.user) {
				unsaved.markClean();
				onSaved(result.user, original);
				onClose();
			}
		} finally {
			savePending.current = false;
			setSaving(false);
		}
	}
	return (
		<Modal
			title={original ? "Edit User" : "Add New User"}
			subtitle={original ? "Update user account" : "Create a new user account"}
			locked={saving}
			Icon={original ? UserRound : UserRoundPlus}
			onClose={closeWizard}
			drawer
			footer={
				<>
					<span className="mr-auto">
						<AccessSummary account={draft} catalog={catalog} />
					</span>
					<Button onClick={closeWizard} disabled={saving}>
						Cancel
					</Button>
					{step > 0 && (
						<Button disabled={saving} onClick={() => setStep(step - 1)}>
							<ChevronLeft size={14} />
							Back
						</Button>
					)}
					<Button
						primary
						type="submit"
						form={formId}
						disabled={saving || (preview && step === 3)}
					>
						{saving ? (
							"Saving..."
						) : step === 3 ? (
							<>
								<Check size={14} />
								{original ? "Save Changes" : "Create User"}
							</>
						) : (
							<>
								Next
								<ChevronRight size={14} />
							</>
						)}
					</Button>
				</>
			}
		>
			<div className="rfs-wizard">
				<div className="rfs-wizard-sidebar">
					<div className="rfs-progress-head">
						<span>Account Setup</span>
						<strong>{step + 1} of 4</strong>
					</div>
					<div
						className="rfs-progress"
						role="progressbar"
						aria-label="Account setup progress"
						aria-valuemin={0}
						aria-valuemax={4}
						aria-valuenow={step + 1}
					>
						<span style={{ width: `${(step + 1) * 25}%` }} />
					</div>
					<ol className="rfs-step-list">
						{steps.map(([title, description, Icon], i) => (
							<li
								key={title}
								className="rfs-step"
								data-done={i < step}
								aria-current={i === step ? "step" : undefined}
							>
								<span className="rfs-icon">
									{i < step ? <Check size={16} /> : <Icon size={16} />}
								</span>
								<div>
									<strong>{title}</strong>
									<small className={`${ui.muted} block`}>{description}</small>
								</div>
							</li>
						))}
					</ol>
				</div>
				<div className="rfs-wizard-content" ref={content} key={step}>
					<h2 className="rfs-heading">
						{
							[
								"Profile Information",
								"Login Credentials",
								"Access Permissions",
								"Review User Details",
							][step]
						}
					</h2>
					<p className="rfs-step-subtitle">
						{
							[
								"Enter personal and employment details.",
								"Set the unique login ID and password.",
								"Assign access to systems, pages, tabs and actions.",
								"Review the account information before saving.",
							][step]
						}
					</p>
					<form
						ref={form}
						id={formId}
						onSubmit={submit}
						data-rfs-form
						onKeyDown={(e) => {
							if (e.key === "Enter" && step === 2) e.preventDefault();
						}}
					>
						{step === 0 && (
							<>
								<div className="rfs-card">
									<ProfileFields
										draft={draft}
										setDraft={setDraft}
										requireEmail={unified}
										onFieldBlur={duplicateProfileField}
									/>
								</div>
								<p className={`${ui.muted} mt-3`}>
									<span className="text-red-600">*</span> Required fields
								</p>
							</>
						)}
						{step === 1 && (
							<div className="rfs-stack">
								<div className="rfs-card rfs-fields" data-cols="2">
									<Field
										label="User ID"
										prefix="@"
										name="username"
										required
										pattern="[a-zA-Z0-9_.\-]{2,48}"
										maxLength={48}
										autoComplete="off"
										placeholder="Enter username"
										value={draft.username}
										onInvalid={invalidCredential}
										onBlur={(e) => {
											const error = credentialDraftError({ ...draft, password: "" }, "", accounts, original?.id, false);
											if (e.target.value && error) reportError(...error, true, false);
										}}
										onChange={(e) =>
											setDraft({ ...draft, username: e.target.value.trim() })
										}
									/>
									<Field
										password
										label={original ? "New Password (Optional)" : "Password"}
										name="password"
										required={!original && !preview}
										disabled={preview}
										minLength={10}
										autoComplete="new-password"
										placeholder="At least 10 characters"
										value={draft.password || ""}
										onInvalid={invalidCredential}
										onBlur={(e) => {
											if (e.target.value && e.target.value.length < 10)
												reportError("password", "Use 10–128 characters for the password.", true, false);
										}}
										onChange={(e) =>
											setDraft({ ...draft, password: e.target.value })
										}
									/>
								</div>
								<Field password label="Confirm Password" name="confirmPassword"
									required={Boolean(draft.password)} disabled={preview}
									autoComplete="new-password" value={confirmation}
									onChange={e => setConfirmation(e.target.value)}
									onBlur={() => { if (confirmation && confirmation !== draft.password) reportError("confirmPassword", "Passwords do not match.", true, false); }} />
								<Notice>
									{original
										? "Leave the password blank to keep the existing password."
										: "Password must contain at least 10 characters."}
								</Notice>
							</div>
						)}
						{step === 2 && (
							<AccessEditor
								draft={draft}
								setDraft={setDraft}
								names={names}
								catalog={catalog}
							/>
						)}
						{step === 3 && (
							<div className="rfs-stack">
								<div className="rfs-person-line">
									<Person account={draft} />
									<RoleBadge account={draft} />
								</div>
								<dl className="rfs-card rfs-review-details">
									{profileFields.slice(1).map(([key, label]) => (
										<div key={key}>
											<dt className={ui.muted}>{label}</dt>
											<dd>{draft[key] || "—"}</dd>
										</div>
									))}
									<div>
										<dt className={ui.muted}>Firm Name</dt>
										<dd>Refrasynth</dd>
									</div>
								</dl>
								<div className="rfs-review-counts">
									{Object.entries(stats(draft, catalog)).map(([key, value]) => (
										<div className="rfs-card" key={key}>
											<span>
												{
													{ systems: "Systems", pages: "Pages", tabs: "Tabs" }[
														key
													]
												}{" "}
												assigned
											</span>
											<strong>{value}</strong>
										</div>
									))}
								</div>
								{Object.entries(catalog).map(([m, pages]) => {
									const list = allowed(pages, m, draft);
									const Icon = systemIcon(m);
									return (
										<details key={m} className="rfs-system">
											<summary>
												<span className="rfs-icon">
													<Icon size={16} />
												</span>
												<span>{names[m]}</span>
												<small className={`${ui.muted} rfs-system-count`}>
													{list.length} / {pages.length} pages
												</small>
												<ChevronRight size={14} className="rfs-summary-arrow" />
											</summary>
											<div className="rfs-review-system-body">
												<Notice>
													All available pages and tabs are listed. A dash means
													that permission is not assigned.
												</Notice>
												<div className="rfs-table-wrap rfs-matrix-scroll">
													<PermissionMatrix
														account={draft}
														rows={pages.flatMap((p) => permissionRows(m, p))}
													/>
												</div>
											</div>
										</details>
									);
								})}
								{preview && (
									<Notice>
										Preview mode. Account creation and changes are disabled.
									</Notice>
								)}
							</div>
						)}
					</form>
				</div>
			</div>
		</Modal>
	);
}

function Credentials({ account, accounts, preview, onClose, onSaved }) {
	const [draft, setDraft] = useState({
		username: username(account),
		password: "",
	});
	const [saving, setSaving] = useState(false);
	const id = useId();
	const [confirmation, setConfirmation] = useState("");
	const unsaved = useUnsavedChanges(JSON.stringify({ draft, confirmation }));
	const closeCredentials = () => { if (!saving && unsaved.confirmDiscard()) onClose(); };
	const report = (field, message, toast = true) => showFieldError(document.getElementById(id), field, message, toast);
	async function submit(e) {
		e.preventDefault();
		if (preview || saving) return;
		const name = draft.username.trim();
		const error = credentialDraftError({ ...draft, username: name }, confirmation, accounts, account.id, false);
		if (error) return report(...error);
		const user = { ...account, username: name };
		delete user.password;
		if (draft.password) user.password = draft.password;
		setSaving(true);
		try {
			const result = await save("user", { user }, message => report(fieldForError(message), message, false));
			if (result?.user) {
				unsaved.markClean();
				onSaved(result.user, account);
				onClose();
			}
		} finally {
			setSaving(false);
		}
	}
	return (
		<Modal
			title="Manage Credentials"
			subtitle="Update login ID or change password"
			locked={saving}
			Icon={KeyRound}
			onClose={closeCredentials}
			footer={
				<>
					<Button onClick={closeCredentials} disabled={saving}>
						Cancel
					</Button>
					<Button primary type="submit" form={id} disabled={preview || saving}>
						Save Changes
					</Button>
				</>
			}
		>
			<form id={id} onSubmit={submit} data-rfs-form>
				<div className="rfs-person-line">
					<Person account={account} />
					<RoleBadge account={account} />
				</div>
				<div className="rfs-fields" data-cols="2">
					<Field
						label="User ID"
						name="username"
						prefix="@"
						required
						pattern="[a-zA-Z0-9_.\-]{2,48}"
						maxLength={48}
						value={draft.username}
						onChange={(e) => setDraft({ ...draft, username: e.target.value })}
					/>
					<Field
						password
						label="New Password (Optional)"
						name="password"
						placeholder="Enter new password"
						minLength={10}
						autoComplete="new-password"
						value={draft.password}
						onChange={(e) => setDraft({ ...draft, password: e.target.value })}
					/>
				</div>
				<Field password label="Confirm New Password" name="confirmPassword" required={Boolean(draft.password)}
					autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)}
					onBlur={() => { if (confirmation && confirmation !== draft.password) showFieldError(document.getElementById(id), "confirmPassword", "Passwords do not match.", true, false); }} />
				<Notice>Leave the password blank to keep the existing password.</Notice>
			</form>
		</Modal>
	);
}

function Profile({
	active,
	accounts,
	names,
	refresh,
	updateConnectedPassword,
}) {
	const photoInput = useRef(null);
	const [draft, setDraft] = useState({ ...active });
	const profileForm = useRef(null);
	const savedProfile = useRef(draft);
	const [passwordDraft, setPasswordDraft] = useState({});
	const unsaved = useUnsavedChanges(profileChangeSignature(draft, passwordDraft));
	const [message, setMessage] = useState("");
	const [busy, setBusy] = useState(false);
	const connected = Boolean(active.accountSource);
	const adminView = Boolean(state.impersonation && state.id === active.id);
	const canPassword =
		!connected || typeof updateConnectedPassword === "function";
	function checkDuplicate(key, value) {
		const error = duplicateIdentityError(accounts, active.id, key, value);
		if (error) showFieldError(profileForm.current, key, error, true, false);
		return Boolean(error);
	}
	async function submit(e) {
		e.preventDefault();
		if (connected || busy) return;
		const error = profileDraftError(draft, accounts, active.id, true);
		if (error) return showFieldError(profileForm.current, ...error);
		setBusy(true);
		try {
			const result = await save("profile", {
				user: { ...draft, name: draft.name.trim() },
			}, message => showFieldError(profileForm.current, fieldForError(message), message, false));
			if (result?.user) {
				savedProfile.current = draft;
				unsaved.markClean(profileChangeSignature(draft));
				Object.assign(active, result.user);
				setMessage("Profile saved successfully.");
				refresh?.();
			}
		} finally {
			setBusy(false);
		}
	}
	function photo(e) {
		const file = e.target.files[0];
		if (!file) return;
		if (
			!["image/png", "image/jpeg"].includes(file.type) ||
			file.size > 2000000
		) {
			e.target.value = "";
			return notify("Choose a JPG or PNG under 2 MB.", "warning");
		}
		const reader = new FileReader();
		reader.onload = () => setDraft((a) => ({ ...a, photo: reader.result }));
		reader.readAsDataURL(file);
	}
	async function password(e) {
		e.preventDefault();
		if (!canPassword || busy) return;
		const data = Object.fromEntries(new FormData(e.currentTarget));
		const form = e.currentTarget;
		if (data.password !== data.confirmPassword) return showFieldError(form, "confirmPassword", "Passwords do not match.");
		if (!adminView && profileChangeSignature(draft) !== profileChangeSignature(savedProfile.current)
			&& !window.confirm("Updating your password reloads this page. Discard unsaved profile changes?")) return;
		delete data.confirmPassword;
		setBusy(true);
		try {
			const result = connected
				? await updateConnectedPassword(data)
				: await save("password", data, message => showFieldError(form, fieldForError(message), message, false));
			if (result) {
				setPasswordDraft({});
				unsaved.markClean(profileChangeSignature(savedProfile.current));
				if (adminView) {
					form.reset();
					notify(`Password updated for ${active.name}.`, "success");
				} else location.reload();
			}
		} catch (error) {
			showFieldError(form, fieldForError(error.message || "Password update failed."), error.message || "Unable to update password.", false);
			notify(error.message || "Unable to update password.", "error");
		} finally {
			setBusy(false);
		}
	}
	return (
		<div className="rfs-profile-grid">
			<div className="rfs-card">
				<form ref={profileForm} onSubmit={submit} data-rfs-form>
					<div className="rfs-head">
						<Heading Icon={UserRound}>Profile Information</Heading>
						{!connected && (
							<Button primary type="submit" disabled={busy}>
								<Save size={15} />
								Save Changes
							</Button>
						)}
					</div>
					<div className="rfs-photo-row">
						<Person account={draft} />
						{!connected && (
							<div className="rfs-photo-actions">
								<input
									ref={photoInput}
									type="file"
									accept="image/png,image/jpeg"
									hidden
									onChange={photo}
									style={{ display: "none" }}
								/>
								<Button
									disabled={busy}
									onClick={() => photoInput.current?.click()}
								>
									<Camera size={15} />
									Change Photo
								</Button>
								{draft.photo && (
									<Button
										disabled={busy}
										className="rfs-danger"
										onClick={() => {
											setDraft((a) => ({ ...a, photo: "" }));
											if (photoInput.current) photoInput.current.value = "";
										}}
									>
										<Trash2 size={14} />
										Remove Photo
									</Button>
								)}
							</div>
						)}
					</div>
					<ProfileFields
						draft={draft}
						setDraft={setDraft}
						full
						readOnly={connected}
						requireEmail={!connected}
						onFieldBlur={connected ? undefined : checkDuplicate}
					/>
					{message && (
						<output role="status" className="text-xs text-emerald-600">
							{message}
						</output>
					)}
				</form>
			</div>
			<div className="rfs-card">
				<Heading Icon={LockKeyhole}>Update Password</Heading>
				<form onSubmit={password} data-rfs-form className="rfs-password-form"
					onInput={e => setPasswordDraft(Object.fromEntries(new FormData(e.currentTarget)))}>
					{!adminView && (
						<Field
							password
							label="Current Password"
							name="current"
							autoComplete="current-password"
							placeholder="Enter current password"
							required
							disabled={!canPassword}
						/>
					)}
					{adminView && (
						<Notice>
							Set a new password for {active.name}. Their existing password
							cannot be displayed. Their other login sessions will end.
						</Notice>
					)}
					<Field
						password
						label="New Password"
						name="password"
						autoComplete="new-password"
						placeholder="Enter new password"
						required
						minLength={10}
						disabled={!canPassword}
					/>
					<Field password label="Confirm New Password" name="confirmPassword" autoComplete="new-password"
						placeholder="Re-enter new password" required disabled={!canPassword}
						onBlur={e => {
							const password = e.target.form.elements.namedItem("password").value;
							if (e.target.value && password !== e.target.value) showFieldError(e.target.form, "confirmPassword", "Passwords do not match.", true, false);
						}} />
					<small className={ui.muted}>Minimum 10 characters.</small>
					<Button
						primary
						type="submit"
						className="rfs-password-submit"
						disabled={!canPassword || busy}
					>
						<ShieldCheck size={14} />
						Update Password
					</Button>
					{!canPassword && (
						<p className={ui.muted}>
							Manage password in {names[active.accountSource]}.
						</p>
					)}
				</form>
			</div>
		</div>
	);
}
function ChangeRole({ account, onClose, onSaved }) {
	const currentRole = account.admin
		? "super-admin"
		: account.systemAdmin
			? "admin"
			: "user";
	const [nextRole, setNextRole] = useState(currentRole);
	const unsaved = useUnsavedChanges(nextRole);
	const closeRole = () => { if (!saving && unsaved.confirmDiscard()) onClose(); };
	const [saving, setSaving] = useState(false);
	const pending = useRef(false);
	const selectId = useId();
	async function submit() {
		if (pending.current || nextRole === currentRole) return;
		pending.current = true;
		setSaving(true);
		try {
			const result = await save("role", {
				user: { id: account.id },
				role: nextRole,
			});
			if (result?.user) {
				unsaved.markClean();
				onSaved(result.user, account);
				onClose();
			}
		} finally {
			pending.current = false;
			setSaving(false);
		}
	}
	return (
		<Modal
			compact
			title="Change Role"
			subtitle={account.name}
			Icon={ShieldCheck}
			onClose={closeRole}
			locked={saving}
			footer={
				<>
					<Button disabled={saving} onClick={closeRole}>
						Cancel
					</Button>
					<Button
						primary
						disabled={saving || nextRole === currentRole}
						onClick={submit}
					>
						{saving ? "Saving…" : "Save Role"}
					</Button>
				</>
			}
		>
			<label className="rfs-field" htmlFor={selectId}>
				<span className="rfs-field-label">Role</span>
				<select
					id={selectId}
					className="rfs-control"
					value={nextRole}
					onChange={(e) => setNextRole(e.target.value)}
					disabled={saving}
				>
					<option value="user">User</option>
					<option value="admin">Admin</option>
					<option value="super-admin">Super Admin</option>
				</select>
			</label>
			<p className={ui.muted}>
				{nextRole === "super-admin"
					? "Full access to all systems, users and role management."
					: nextRole === "admin"
						? "Can manage regular users. System access follows assigned permissions; cannot change roles or administrator accounts."
						: "Access follows assigned permissions. Cannot manage users or roles."}
			</p>
			<p className={ui.muted}>
				The user's current login sessions will end. They must sign in again
				after this change.
			</p>
		</Modal>
	);
}
function UserDirectory({
	active,
	unified,
	accounts,
	catalog,
	names,
	refresh,
	onProfile,
	openUserSession,
}) {
	const preview = active.uiPreview && !active.admin;
	const [query, setQuery] = useState("");
	const [filters, setFilters] = useState(["", "", ""]);
	const [page, setPage] = useState(1);
	const [modal, setModal] = useState(null);
	const [menu, setMenu] = useState(null);
	const [, redraw] = useState(0);
	const getters = [
		(a) => a.department,
		role,
		(a) => (a.disabled ? "Inactive" : "Active"),
	];
	const people = accounts.filter(
		(a) =>
			[a.name, username(a), a.employee, a.department, a.designation]
				.join(" ")
				.toLowerCase()
				.includes(query.toLowerCase()) &&
			getters.every((get, i) => !filters[i] || get(a) === filters[i]),
	);
	const totalPages = Math.max(1, Math.ceil(people.length / 8));
	const current = Math.min(page, totalPages);
	function saved(user, original) {
		if (original) Object.assign(original, user);
		else accounts.push(user);
		redraw((n) => n + 1);
		refresh?.();
	}
	async function changeStatus(a) {
		if (preview) return;
		const result = await save("user", {
			user: { ...a, disabled: !a.disabled },
		});
		if (result?.user) saved(result.user, a);
	}
	async function remove(a) {
		if (preview || !confirm(`Delete account ${a.name}?`)) return;
		if (await save("delete", { user: { id: a.id } })) {
			accounts.splice(accounts.indexOf(a), 1);
			redraw((n) => n + 1);
			refresh?.();
		}
	}
	async function login(a) {
		if (
			!canOpenUserSession({...active, impersonation: state.impersonation}, a) ||
			preview ||
			a.disabled ||
			!openUserSession
		)
			return;
		const tab = window.open("about:blank", "_blank");
		if (!tab)
			return notify("Allow pop-ups to open the user dashboard.", "warning");
		tab.opener = null;
		try {
			const result = await openUserSession({ userId: a.id, tab });
			if (result === false) throw Error("User session could not be created.");
			if (result?.url) {
				const url = new URL(result.url, location.origin);
				if (url.origin !== location.origin) throw Error("Invalid session URL.");
				tab.location.replace(url.href);
			}
		} catch (error) {
			tab.close();
			notify(error.message, "error");
		}
	}
	useEffect(() => {
		if (!menu) return;
		const close = (e) => {
			if (!e.target.closest("[data-settings-actions]")) setMenu(null);
		};
		const escape = (e) => {
			if (e.key === "Escape") setMenu(null);
		};
		document.addEventListener("click", close);
		document.addEventListener("keydown", escape);
		return () => {
			document.removeEventListener("click", close);
			document.removeEventListener("keydown", escape);
		};
	}, [menu]);
	const totals = [
		["Total Users", accounts.length, UsersRound, "blue"],
		[
			"Active Users",
			accounts.filter((a) => !a.disabled).length,
			UserCheck,
			"green",
		],
		["Inactive Users", accounts.filter((a) => a.disabled).length, UserX, "red"],
		[
			"Administrators",
			accounts.filter(protectedUser).length,
			ShieldCheck,
			"purple",
		],
	];
	return (
		<div className="rfs-directory-shell">
			<div className="rfs-kpis">
				{totals.map(([label, value, Icon, tone]) => (
					<div key={label} className="rfs-card rfs-kpi" data-tone={tone}>
						<span className="rfs-icon">
							<Icon size={18} />
						</span>
						<div>
							<small className={ui.muted}>{label}</small>
							<strong className="block text-xl">{value}</strong>
						</div>
					</div>
				))}
			</div>
			<div className="rfs-card rfs-directory">
				<div className="rfs-head">
					<Heading Icon={UsersRound}>User Management</Heading>
					<small className={ui.muted}>
						{preview
							? "Preview mode · Changes disabled"
							: `${people.length} users`}
					</small>
				</div>
				<div className="rfs-filters">
					<SearchBox
						placeholder="Search name, user ID, department or designation..."
						aria-label="Search users"
						value={query}
						onChange={(e) => {
							setQuery(e.target.value);
							setPage(1);
						}}
					/>
					{["Departments", "Roles", "Statuses"].map((label, i) => (
						<select
							key={label}
							className="rfs-control"
							aria-label={`Filter ${label}`}
							value={filters[i]}
							onChange={(e) => {
								setFilters(
									filters.map((v, n) => (n === i ? e.target.value : v)),
								);
								setPage(1);
							}}
						>
							<option value="">All {label}</option>
							{[...new Set(accounts.map(getters[i]).filter(Boolean))].map(
								(v) => (
									<option key={v}>{v}</option>
								),
							)}
						</select>
					))}
					<Button primary onClick={() => setModal({ type: "wizard" })}>
						<UserRoundPlus size={15} />
						Add User
					</Button>
				</div>
				<div className="rfs-table-wrap">
					<table className="rfs-table rfs-directory-table">
						<colgroup>
							<col className="rfs-serial-column" style={{ width: 64 }} />
							{/* Serial */}
							<col />
							{/* Name */}
							<col />
							{/* User ID */}
							<col style={{ width: 110 }} />
							{/* Employee ID */}
							<col />
							{/* Department */}
							<col />
							{/* Designation */}
							<col style={{ width: 122 }} />
							{/* Role */}
							<col style={{ width: 110 }} />
							{/* Access */}
							<col style={{ width: 96 }} />
							{/* Status */}
							<col style={{ width: 78 }} />
							{/* Login */}
							<col style={{ width: 60 }} />
							{/* Actions */}
						</colgroup>
						<thead className="sticky top-0 z-10 bg-[var(--theme-wash)]">
							<tr>
								{[
									"Sr No",
									"Name",
									"User ID",
									"Employee ID",
									"Department",
									"Designation",
									"Role",
									"Access",
									"Status",
									"Login",
									"Actions",
								].map((h) => (
									<th
										key={h}
										className={`${ui.cell} whitespace-nowrap text-[11px] font-semibold`}
									>
										{h}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{people.slice((current - 1) * 8, current * 8).map((a, i) => (
								<tr key={a.id} className="hover:bg-[var(--theme-wash)]">
									<td className={ui.cell}>{(current - 1) * 8 + i + 1}</td>
									<td className={ui.cell}>
										<span className="rfs-table-name">
											<Avatar account={a} small />
											<span className="truncate" title={a.name}>
												{a.name}
											</span>
										</span>
									</td>
									<td className={ui.cell} title={`@${username(a)}`}>
										@{username(a)}
									</td>
									<td className={ui.cell} title={a.employee || "—"}>
										{a.employee || "—"}
									</td>
									<td className={ui.cell} title={a.department || "—"}>
										{a.department || "—"}
									</td>
									<td className={ui.cell} title={a.designation || "—"}>
										{a.designation || "—"}
									</td>
									<td className={ui.cell}>
										<RoleBadge account={a} />
									</td>
									<td className={ui.cell}>
										<button
											type="button"
											className="rfs-link"
											onClick={() => setModal({ type: "view", account: a })}
										>
											{a.admin ? "Full Access" : "View Access"}
											<ChevronRight size={13} />
										</button>
									</td>
									<td className={ui.cell}>
										<StatusBadge account={a} />
									</td>
									<td className={ui.cell}>
										<Button
											className="rfs-row-button"
											disabled={
												!canOpenUserSession({...active, impersonation: state.impersonation}, a) ||
												preview ||
												a.disabled ||
												!openUserSession
											}
											onClick={() => login(a)}
										>
											<LogIn size={13} />
											Login
										</Button>
									</td>
									<td className={ui.cell}>
										<Button
											data-settings-actions
											aria-label={`Actions for ${a.name}`}
											aria-expanded={menu?.account.id === a.id}
											className="rfs-row-button"
											onClick={(e) => {
												const r = e.currentTarget.getBoundingClientRect();
												setMenu(
													menu?.account.id === a.id
														? null
														: {
																account: a,
																left: Math.max(8, r.right - 210),
																top: Math.max(
																	8,
																	Math.min(r.bottom + 4, innerHeight - 260),
																),
															},
												);
											}}
										>
											<Ellipsis size={16} />
										</Button>
									</td>
								</tr>
							))}
							{!people.length && (
								<tr>
									<td
										colSpan={11}
										className={`${ui.cell} py-8 text-center text-[var(--theme-muted)]`}
									>
										No matching users
									</td>
								</tr>
							)}
						</tbody>
					</table>
				</div>
				<div className="rfs-pagination">
					<small className={`${ui.muted} mr-auto`}>
						Showing {people.length ? (current - 1) * 8 + 1 : 0}–
						{Math.min(current * 8, people.length)} of {people.length}
					</small>
					{[
						["First", 1],
						["Previous", current - 1],
						["Next", current + 1],
						["Last", totalPages],
					].map(([label, n]) => (
						<Button
							key={label}
							disabled={n < 1 || n > totalPages || n === current}
							onClick={() => setPage(n)}
						>
							{label}
						</Button>
					))}
				</div>
				{menu &&
					createPortal(
						<div
							data-settings-actions
							role="group"
							aria-label={`Actions for ${menu.account.name}`}
							style={{ left: menu.left, top: menu.top }}
							data-rfs-actions
						>
							{(() => {
								const a = menu.account;
								const entries =
									a.admin || (a.systemAdmin && !active.admin)
										? [
												...(a.id === active.id
													? [["Edit Profile", UserRound, onProfile]]
													: []),
												[
													"View Access Details",
													Eye,
													() => setModal({ type: "view", account: a }),
												],
											]
										: [
												[
													"Edit User",
													Pencil,
													() => setModal({ type: "wizard", account: a }),
												],
												[
													"Manage Credentials",
													KeyRound,
													() => setModal({ type: "credentials", account: a }),
												],
												[
													"Manage Access",
													ShieldCheck,
													() =>
														setModal({ type: "wizard", account: a, step: 2 }),
												],
												[
													"View Access Details",
													Eye,
													() => setModal({ type: "view", account: a }),
												],
												[
													a.disabled ? "Activate User" : "Deactivate User",
													UserRound,
													() => changeStatus(a),
													preview,
												],
												["Delete User", Trash2, () => remove(a), preview],
											];
								if (
									unified &&
									active.admin &&
									!state.impersonation &&
									a.id !== active.id
								)
									entries.push([
										"Change Role",
										ShieldCheck,
										() => setModal({ type: "role", account: a }),
										preview,
									]);
								return entries.map(([label, Icon, run, disabled]) => (
									<Button
										key={label}
										disabled={disabled}
										className={label === "Delete User" ? "rfs-danger" : ""}
										onClick={() => {
											setMenu(null);
											run();
										}}
									>
										<Icon size={14} />
										{label}
									</Button>
								));
							})()}
						</div>,
						document.body,
					)}
				{modal?.type === "role" && (
					<ChangeRole
						account={modal.account}
						onClose={() => setModal(null)}
						onSaved={saved}
					/>
				)}
				{modal?.type === "view" && (
					<AccessView
						account={modal.account}
						catalog={catalog}
						names={names}
						onClose={() => setModal(null)}
					/>
				)}
				{modal?.type === "wizard" && (
					<UserWizard
						unified={unified}
						original={modal.account}
						initialStep={modal.step}
						preview={preview}
						names={names}
						catalog={catalog}
						accounts={accounts}
						onClose={() => setModal(null)}
						onSaved={saved}
					/>
				)}
				{modal?.type === "credentials" && (
					<Credentials
						account={modal.account}
						accounts={accounts}
						preview={preview}
						onClose={() => setModal(null)}
						onSaved={saved}
					/>
				)}
			</div>
		</div>
	);
}

// UI-only bridge for the existing workspace header. The server remains the
// authority for expiry and authorization. No local extension or token creation.
function parseViewExpiry(value) {
	return typeof value === "number"
		? new Date(value).getTime()
		: Date.parse(value);
}
function UserViewToolbar({ info, account, exitMount }) {
	const accountName = account?.name || "User";
	const avatarRef = useRef(null);
	const actionPending = useRef(false);
	const clockVersion = useRef(Number(info.serverNow) || 0);
	const expiryWarnings = useRef(null);
	if (!expiryWarnings.current)
		expiryWarnings.current = createViewExpiryWarnings(
			sessionStorage,
			info.id || account?.id,
		);
	useEffect(() => {
		renderAvatar(avatarRef.current, account || { name: accountName });
	}, [account, accountName]);
	const [expiresAt, setExpiresAt] = useState(() =>
		parseViewExpiry(info.expiresAt),
	);
	const [clockOffset, setClockOffset] = useState(() =>
		Number.isFinite(Number(info.serverNow)) && info.serverNow != null
			? Number(info.serverNow) - Date.now()
			: 0,
	);
	const [now, setNow] = useState(Date.now);
	const [busy, setBusy] = useState(false);
	const [ending, setEnding] = useState(false);
	const [message, setMessage] = useState("");
	const remaining = Number.isFinite(expiresAt)
		? Math.max(0, Math.ceil((expiresAt - (now + clockOffset)) / 1000))
		: 0;
	const pad = (n) => String(n).padStart(2, "0");
	const formatted =
		remaining > 0
			? pad(Math.floor(remaining / 3600)) +
				":" +
				pad(Math.floor(remaining / 60) % 60) +
				":" +
				pad(remaining % 60)
			: "Expired";
	const expiryLabel = Number.isFinite(expiresAt)
		? new Date(expiresAt)
				.toLocaleString("en-IN", {
					day: "2-digit",
					month: "short",
					year: "numeric",
					hour: "2-digit",
					minute: "2-digit",
					second: "2-digit",
					hour12: true,
				})
				.toUpperCase()
		: "Unavailable";
	const level =
		remaining === 0
			? "expired"
			: remaining <= 120
				? "critical"
				: remaining <= 300
					? "warning"
					: "normal";
	useEffect(() => {
		const warning = expiryWarnings.current(remaining, expiresAt);
		if (warning)
			notify(warning, "warning", {
				toastId: `view-expiry:${info.id || account?.id}:${expiresAt}:${remaining <= 120 ? 2 : 5}`,
			});
	}, [remaining, expiresAt]);

	useEffect(() => {
		const tick = () => setNow(Date.now());
		const timer = window.setInterval(tick, 1000);
		document.addEventListener("visibilitychange", tick);
		return () => {
			window.clearInterval(timer);
			document.removeEventListener("visibilitychange", tick);
		};
	}, []);
	useEffect(() => {
		const sync = ({ detail }) => {
			const next = parseViewExpiry(detail?.expiresAt);
			if (!Number.isFinite(next)) return;
			if (
				Number.isFinite(detail.serverNow) &&
				detail.serverNow < clockVersion.current
			)
				return;
			if (Number.isFinite(detail.serverNow))
				clockVersion.current = detail.serverNow;
			setExpiresAt(next);
			if (Number.isFinite(detail.serverNow))
				setClockOffset(detail.serverNow - Date.now());
			setNow(Date.now());
		};
		window.addEventListener("workspace:session-updated", sync);
		return () => window.removeEventListener("workspace:session-updated", sync);
	}, []);

	async function extendView() {
		if (actionPending.current || busy || ending || remaining <= 0) return;
		actionPending.current = true;
		setBusy(true);
		setMessage("");
		try {
			const result = await request("extend-impersonation", { minutes: 15 });
			if (result?.error) throw Error(result.error);
			const next = parseViewExpiry(result?.expiresAt);
			if (!Number.isFinite(next) || next <= expiresAt)
				throw Error("Session extension is not available yet.");
			const serverOffset =
				result?.serverNow != null && Number.isFinite(Number(result.serverNow))
					? Number(result.serverNow) - Date.now()
					: clockOffset;
			if (next <= Date.now() + serverOffset)
				throw Error("The server returned an expired session.");
			if (state.impersonation) Object.assign(state.impersonation, result);
			if (Number.isFinite(result.serverNow))
				clockVersion.current = result.serverNow;
			setClockOffset(serverOffset);
			setExpiresAt(next);
			setNow(Date.now());
			setMessage("Session updated.");
			notify("User-view session expiry updated.", "success");
		} catch (error) {
			const notice = sessionExtensionNotice(error);
			setMessage(notice.message);
			notify(notice.message, notice.type, { title: notice.title });
		} finally {
			actionPending.current = false;
			setBusy(false);
		}
	}

	async function exitView() {
		if (actionPending.current || ending || busy) return;
		actionPending.current = true;
		setEnding(true);
		try {
			await request("end-impersonation", {});
		} catch (error) {
			// A server-expired view may no longer authorize a revocation call.
			// Exit the local view only when expired; never alter its expiry.
			if (remaining > 0 && error?.status !== 401) {
				actionPending.current = false;
				setEnding(false);
				notify(error?.message || "Unable to exit user view.", "error");
				return;
			}
		}
		closeUserViewTab();
	}

	return (
		<div
			className="rfs-session-strip"
			role="group"
			aria-label="Admin user view session"
		>
			<div className="rfs-session-person">
				<span className="rfs-session-person-icon" ref={avatarRef} />
				<div className="rfs-session-meta">
					<small>Viewing as</small>
					<strong title={accountName}>{accountName}</strong>
				</div>
			</div>
			<span className="rfs-session-divider" aria-hidden="true" />
			<div className="rfs-session-meta">
				<small>Expires at</small>
				<strong
					title={
						Number.isFinite(expiresAt)
							? new Date(expiresAt).toLocaleString()
							: ""
					}
				>
					{expiryLabel}
				</strong>
			</div>
			<div
				className="rfs-session-clock"
				data-level={level}
				aria-label={"Time remaining: " + formatted}
			>
				<Timer size={15} />
				<span>{formatted}</span>
			</div>
			<button
				type="button"
				className="rfs-session-extend"
				aria-label="Add 15 minutes to this session"
				onClick={extendView}
				disabled={busy || ending || remaining === 0}
				title="Add 15 minutes, up to 60 minutes remaining"
			>
				<Plus size={14} />
				<span>{busy ? "Extending…" : "15 Min"}</span>
			</button>
			{createPortal(
				<button
					type="button"
					className="rfs-session-exit"
					onClick={exitView}
					disabled={busy || ending}
				>
					<LogOut size={14} />
					<span>{ending ? "Returning…" : userViewReturnLabel(info)}</span>
				</button>,
				exitMount,
			)}
			<span className="rfs-session-announcement" role="status">
				{message}
			</span>
		</div>
	);
}

// Install only for an actual impersonation session; normal headers stay unchanged.
let userViewUI;
export function setupUserViewToolbar() {
	if (typeof document === "undefined") return;
	if (userViewUI) {
		userViewUI.sync();
		return;
	}
	const info = state?.impersonation;
	if (!info) return;
	const workspace = document.querySelector(".workspace");
	const toolbar = document.querySelector("#workspace-toolbar");
	const searchBox = toolbar?.querySelector(".search");
	const logout = toolbar?.querySelector("#logout");
	if (!workspace || !toolbar || !searchBox || !logout) return;

	installAdminStyles();
	const mount = document.createElement("div");
	mount.setAttribute("data-rfs-session-mount", "");
	const exitMount = document.createElement("div");
	exitMount.setAttribute("data-rfs-session-mount", "");
	exitMount.setAttribute("data-rfs-session-exit-mount", "");
	exitMount.dataset.placement = "toolbar";
	logout.hidden = true;
	const railLogout = document.querySelector("#rail-logout");
	if (railLogout) railLogout.hidden = true;
	logout.insertAdjacentElement("afterend", exitMount);
	const controller = createRoot(mount);
	const account = state.users?.find((a) => a.id === state.id);
	const originalBanners = new Map();
	function hideOriginalBanner() {
		// Target only the original banner's known role, text, and exit button.
		for (const child of workspace.children) {
			if (
				child.getAttribute("role") !== "status" ||
				!child
					.querySelector("span")
					?.textContent?.trim()
					.startsWith("Admin viewing as ") ||
				!Array.from(child.querySelectorAll("button")).some(
					(b) => b.textContent.trim().toLowerCase() === "exit user view",
				)
			)
				continue;
			if (!originalBanners.has(child)) {
				originalBanners.set(child, {
					display: child.style.getPropertyValue("display"),
					priority: child.style.getPropertyPriority("display"),
				});
				child.style.setProperty("display", "none", "important");
			}
		}
	}
	function sync() {
		if (!state?.impersonation || !workspace.isConnected) return;
		const inToolbar =
			!toolbar.hidden && getComputedStyle(toolbar).display !== "none";
		if (inToolbar) {
			toolbar.setAttribute("data-rfs-session-toolbar", "");
			mount.dataset.placement = "toolbar";
			if (
				mount.parentElement !== toolbar ||
				mount.previousElementSibling !== searchBox
			)
				searchBox.insertAdjacentElement("afterend", mount);
		} else {
			toolbar.removeAttribute("data-rfs-session-toolbar");
			mount.dataset.placement = "fallback";
			// No search exists on this route; use the compact replacement in
			// the original banner position, without changing navigation.
			if (
				mount.parentElement !== workspace ||
				mount.nextElementSibling !== toolbar
			)
				workspace.insertBefore(mount, toolbar);
		}
		hideOriginalBanner();
		resize();
	}
	function resize() {
		if (mount.dataset.placement === "toolbar") {
			const width = toolbar.clientWidth;
			toolbar.toggleAttribute(
				"data-rfs-session-compact",
				width > 0 && width < 1080,
			);
			toolbar.toggleAttribute(
				"data-rfs-session-narrow",
				width > 0 && width < 760,
			);
		}
	}
	const workspaceObserver = new MutationObserver(sync);
	workspaceObserver.observe(workspace, { childList: true });
	const toolbarObserver = new MutationObserver(sync);
	toolbarObserver.observe(toolbar, {
		attributes: true,
		attributeFilter: ["hidden", "class", "style"],
	});
	const sizeObserver =
		typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
	sizeObserver?.observe(toolbar);
	userViewUI = { sync };
	sync();
	controller.render(
		<UserViewToolbar info={info} account={account} exitMount={exitMount} />,
	);
	window.addEventListener(
		"pagehide",
		() => {
			workspaceObserver.disconnect();
			toolbarObserver.disconnect();
			sizeObserver?.disconnect();
			controller.unmount();
			mount.remove();
			exitMount.remove();
			logout.hidden = false;
			if (railLogout) railLogout.hidden = false;
			toolbar.removeAttribute("data-rfs-session-toolbar");
			toolbar.removeAttribute("data-rfs-session-compact");
			toolbar.removeAttribute("data-rfs-session-narrow");
			for (const [banner, previous] of originalBanners)
				banner.style.setProperty(
					"display",
					previous.display,
					previous.priority,
				);
			userViewUI = undefined;
		},
		{ once: true },
	);
}

if (typeof document !== "undefined") {
	if (document.readyState === "loading")
		document.addEventListener("DOMContentLoaded", setupUserViewToolbar, {
			once: true,
		});
	else queueMicrotask(setupUserViewToolbar);
}

export default function Settings(props) {
	const { active } = props;
	useEffect(() => {
		installAdminStyles();
	}, []);
	const [tab, setTab] = useState(0);
	const [query, setQuery] = useState("");
	const tabs =
		active.admin || active.systemAdmin || active.uiPreview
			? ["Profile", "User Management"]
			: ["Profile"];
	return (
		<div data-rfs-admin-root>
			<div className="rfs-tabsbar">
				<div role="tablist" aria-label="Settings" className="rfs-tabs">
					{tabs.map((label, i) => {
						const Icon = i ? UsersRound : UserRound;
						return (
							label.toLowerCase().includes(query.toLowerCase()) && (
								<Button
									key={label}
									role="tab"
									aria-selected={tab === i}
									aria-controls={`settings-panel-${i}`}
									primary={false}
									onClick={() => {
										setTab(i);
										setQuery("");
									}}
								>
									<Icon size={14} />
									{label}
								</Button>
							)
						);
					})}
				</div>
				<SearchBox
					placeholder="Search settings..."
					aria-label="Search settings"
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === "Enter") {
							const i = tabs.findIndex((t) =>
								t.toLowerCase().includes(query.toLowerCase()),
							);
							if (i >= 0) {
								setTab(i);
								setQuery("");
							}
						}
					}}
				/>
			</div>
			<div id={`settings-panel-${tab}`} role="tabpanel">
				{tab === 0 ? (
					<Profile {...props} />
				) : (
					<UserDirectory {...props} onProfile={() => setTab(0)} />
				)}
			</div>
		</div>
	);
}

const mounts = new WeakMap();
export function renderAdmin(props) {
	installAdminStyles();
	setupUserViewToolbar();
	mounts.get(props.root)?.();
	const container = document.createElement("div");
	props.root.className = "settings-react";
	props.root.replaceChildren(container);
	const reactRoot = createRoot(container);
	let disposed = false;
	const cleanup = () => {
		if (disposed) return;
		disposed = true;
		observer.disconnect();
		window.removeEventListener("workspace:account-updated", update);
		reactRoot.unmount();
		mounts.delete(props.root);
	};
	const observer = new MutationObserver(() => {
		if (!props.root.contains(container)) cleanup();
	});
	observer.observe(props.root, { childList: true });
	mounts.set(props.root, cleanup);
	const update = () => reactRoot.render(<Settings {...props} />);
	window.addEventListener("workspace:account-updated", update);
	reactRoot.render(<Settings {...props} />);
}
