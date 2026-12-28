import { closeOnBackdropClick } from "../utils/modal";
import { purchaseLogoUrl } from "../utils/branding";
import React, { useState } from "react";
import { createPortal } from "react-dom";
import { NavLink } from "react-router-dom";
import {
	LayoutDashboard,
	FileText,
	CheckSquare,
	ShoppingBag,
	Truck,
	FlaskConical,
	FileCheck2,
	PackageCheck,
	ReceiptText,
	Users,
	ChevronLeft,
	ChevronRight,
	History,
	ScanSearch,
	PackageX,
	BadgeCheck,
	ReceiptIndianRupee,
	LogOut,
	UserRound,
} from "lucide-react";

/** Renders only the nav links whose `to` route the user is allowed to open. */
const NavGate: React.FC<{
	canAccess: (path: string) => boolean;
	children: React.ReactNode;
}> = ({ canAccess, children }) => (
	<>
		{React.Children.toArray(children).filter(
			(child) =>
				!React.isValidElement(child) ||
				typeof (child.props as any).to !== "string" ||
				canAccess((child.props as any).to),
		)}
	</>
);

interface SidebarProps {
	userName?: string;
	userRole?: string;
	/** Returns true when the signed-in user may open this route. */
	canAccess?: (path: string) => boolean;
	onLogout?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
	userName = "User",
	userRole = "",
	canAccess = () => true,
	onLogout,
}) => {
	const [isCollapsed, setIsCollapsed] = useState(false);
	const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

	const handleConfirmLogout = () => {
		setShowLogoutConfirm(false);
		if (onLogout) {
			onLogout();
		} else {
			localStorage.clear();
			sessionStorage.clear();
			window.location.href = "/";
		}
	};

	const navLinkClasses = ({ isActive }: { isActive: boolean }) =>
		`group flex items-center gap-3 px-3.5 py-2.5 text-[13px] font-medium transition-all select-none ${
			isActive
				? "bg-[linear-gradient(90deg,var(--sidebar-active-start),var(--sidebar-active-end))] text-[var(--sidebar-active-text)] rounded-xl shadow-2xs font-semibold"
				: "text-[var(--sidebar-text)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-active-text)] rounded-xl"
		} ${isCollapsed ? "justify-center px-2 py-2.5" : ""}`;

	return (
		<aside
			id="app-sidebar"
			className={`shrink-0 bg-[var(--sidebar-bg)] border-r border-[var(--border)] flex flex-col justify-between h-screen sticky top-0 select-none z-30 transition-all duration-200 ${
				isCollapsed ? "w-[72px]" : "w-[260px]"
			}`}
		>
			{/* Brand Header */}
			<div
				className={`relative h-16 border-b border-slate-200/80 flex items-center shrink-0 ${
					isCollapsed ? "justify-center px-2" : "justify-between px-4"
				}`}
			>
				{!isCollapsed ? (
					<div className="flex items-center gap-3 min-w-0">
						<div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0 shadow-2xs">
							<img
								src={purchaseLogoUrl}
								alt="RefraSynth Logo"
								className="w-5 h-5"
							/>
						</div>
						<h1 className="text-sm font-bold text-slate-800 truncate leading-tight tracking-tight">
							REFRASYNTH
						</h1>
					</div>
				) : (
					<div className="w-9 h-9 shrink-0 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center shadow-2xs">
						<img
							src={purchaseLogoUrl}
							alt="RefraSynth Logo"
							className="w-5 h-5"
						/>
					</div>
				)}

				<button
					onClick={() => setIsCollapsed(!isCollapsed)}
					title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
					aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
					className={`p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer transition-colors ${
						isCollapsed
							? "absolute -right-3 top-1/2 z-10 -translate-y-1/2 border border-slate-200 bg-white shadow-sm"
							: ""
					}`}
				>
					{isCollapsed ? (
						<ChevronRight className="w-4 h-4" />
					) : (
						<ChevronLeft className="w-4 h-4" />
					)}
				</button>
			</div>

			{/* Navigation Links Area */}
			<nav className="flex-1 px-3 py-3 overflow-y-auto space-y-1.5">
				<NavGate canAccess={canAccess}>
					<NavLink to="/" end className={navLinkClasses} title="Dashboard">
						<LayoutDashboard className="w-4.5 h-4.5 shrink-0" />
						{!isCollapsed && <span className="flex-1 truncate">Dashboard</span>}
					</NavLink>

					<NavLink
						to="/indents"
						className={navLinkClasses}
						title="Purchase Indents"
					>
						<FileText className="w-4.5 h-4.5 shrink-0" />
						{!isCollapsed && <span className="flex-1 truncate">Indents</span>}
					</NavLink>

					<NavLink
						to="/approvals"
						className={navLinkClasses}
						title="Management Approval"
					>
						<CheckSquare className="w-4.5 h-4.5 shrink-0" />
						{!isCollapsed && (
							<span className="flex-1 truncate">Management Approval</span>
						)}
					</NavLink>

					<NavLink to="/pos" className={navLinkClasses} title="Make PO">
						<ShoppingBag className="w-4.5 h-4.5 shrink-0" />
						{!isCollapsed && <span className="flex-1 truncate">Make PO</span>}
					</NavLink>

					<NavLink
						to="/po-history"
						className={navLinkClasses}
						title="PO History"
					>
						<History className="w-4.5 h-4.5 shrink-0" />
						{!isCollapsed && (
							<span className="flex-1 truncate">PO History</span>
						)}
					</NavLink>

					<NavLink
						to="/deliveries"
						className={navLinkClasses}
						title="Material Lifts"
					>
						<Truck className="w-4.5 h-4.5 shrink-0" />
						{!isCollapsed && (
							<span className="flex-1 truncate">Material Lifts</span>
						)}
					</NavLink>

					<NavLink
						to="/material-receipt"
						className={navLinkClasses}
						title="Material Receipt"
					>
						<PackageCheck className="w-4.5 h-4.5 shrink-0" />
						{!isCollapsed && (
							<span className="flex-1 truncate">Material Receipt</span>
						)}
					</NavLink>

					<NavLink
						to="/lab-testing"
						className={navLinkClasses}
						title="Lab Testing"
					>
						<FlaskConical className="w-4.5 h-4.5 shrink-0" />
						{!isCollapsed && (
							<span className="flex-1 truncate">Lab Testing</span>
						)}
					</NavLink>

					<NavLink
						to="/bilty"
						className={navLinkClasses}
						title="Bilty Received"
					>
						<FileCheck2 className="w-4.5 h-4.5 shrink-0" />
						{!isCollapsed && (
							<span className="flex-1 truncate">Bilty Received</span>
						)}
					</NavLink>

					<NavLink to="/mismatch" className={navLinkClasses} title="Mismatch">
						<ScanSearch className="w-4.5 h-4.5 shrink-0" />
						{!isCollapsed && <span className="flex-1 truncate">Mismatch</span>}
					</NavLink>

					<NavLink
						to="/purchase-return"
						className={navLinkClasses}
						title="Purchase Return"
					>
						<PackageX className="w-4.5 h-4.5 shrink-0" />
						{!isCollapsed && (
							<span className="flex-1 truncate">Purchase Return</span>
						)}
					</NavLink>

					<NavLink
						to="/purchase-return-approval"
						className={navLinkClasses}
						title="Purchase Return Approval"
					>
						<BadgeCheck className="w-4.5 h-4.5 shrink-0" />
						{!isCollapsed && (
							<span className="flex-1 truncate">Purchase Return Approval</span>
						)}
					</NavLink>

					<NavLink
						to="/debit-note"
						className={navLinkClasses}
						title="Debit Note"
					>
						<ReceiptIndianRupee className="w-4.5 h-4.5 shrink-0" />
						{!isCollapsed && (
							<span className="flex-1 truncate">Debit Note</span>
						)}
					</NavLink>

					<NavLink
						to="/accounts-tally"
						className={navLinkClasses}
						title="Accounts & Tally"
					>
						<ReceiptText className="w-4.5 h-4.5 shrink-0" />
						{!isCollapsed && (
							<span className="flex-1 truncate">Accounts & Tally</span>
						)}
					</NavLink>

					<NavLink
						to="/fullkitting"
						className={navLinkClasses}
						title="Fullkitting"
					>
						<PackageCheck className="w-4.5 h-4.5 shrink-0" />
						{!isCollapsed && (
							<span className="flex-1 truncate">Fullkitting</span>
						)}
					</NavLink>

					<NavLink
						to="/users"
						className={navLinkClasses}
						title="User Management"
					>
						<Users className="w-4.5 h-4.5 shrink-0" />
						{!isCollapsed && (
							<span className="flex-1 truncate">User Management</span>
						)}
					</NavLink>
				</NavGate>
			</nav>

			<div className="shrink-0 border-t border-slate-200 p-3 bg-white space-y-2">
				<div
					className={`flex items-center gap-3 px-2 py-1.5 ${isCollapsed ? "justify-center" : ""}`}
				>
					<div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
						<UserRound className="w-4 h-4" />
					</div>
					{!isCollapsed && (
						<div className="min-w-0 flex-1">
							<p
								className="text-xs font-semibold text-slate-800 truncate"
								title={userRole}
							>
								{userName}
							</p>
						</div>
					)}
				</div>
				<button
					type="button"
					onClick={() => setShowLogoutConfirm(true)}
					className={`w-full inline-flex items-center gap-3 px-3.5 py-2.5 text-[13px] font-semibold text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer group ${
						isCollapsed ? "justify-center px-2" : ""
					}`}
					title="Logout from system"
				>
					<LogOut className="w-4.5 h-4.5 shrink-0 transition-transform group-hover:-translate-x-0.5" />
					{!isCollapsed && <span>Logout</span>}
				</button>
			</div>

			{showLogoutConfirm &&
				createPortal(
					<div
						onClick={(event) =>
							closeOnBackdropClick(event, () => setShowLogoutConfirm(false))
						}
						className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
						role="dialog"
						aria-modal="true"
						aria-labelledby="logout-dialog-title"
					>
						<div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-sm w-full p-5 space-y-4">
							<div className="flex items-center gap-3 text-rose-600">
								<div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center border border-rose-100 shrink-0">
									<LogOut className="w-5 h-5" />
								</div>
								<div>
									<h3
										id="logout-dialog-title"
										className="text-sm font-bold text-slate-900"
									>
										Sign Out / Logout
									</h3>
									<p className="text-xs text-slate-500">
										Are you sure you want to log out?
									</p>
								</div>
							</div>

							<p className="text-xs text-slate-600">
								You will be signed out of Refrasynth.
							</p>

							<div className="flex items-center justify-end gap-2.5 pt-2">
								<button
									type="button"
									onClick={() => setShowLogoutConfirm(false)}
									className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg border border-slate-200 cursor-pointer"
								>
									Cancel
								</button>
								<button
									type="button"
									onClick={handleConfirmLogout}
									className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm shadow-rose-200 cursor-pointer"
								>
									Yes, Logout
								</button>
							</div>
						</div>
					</div>,
					document.body,
				)}
		</aside>
	);
};
