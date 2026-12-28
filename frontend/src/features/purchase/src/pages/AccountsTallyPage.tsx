import { closeOnBackdropClick } from "../utils/modal";
import { toast } from "react-toastify";
import React, {
	useMemo,
	useState,
	useEffect,
	useRef,
	useLayoutEffect,
} from "react";
import { createPortal } from "react-dom";
import {
	BookOpenCheck,
	CheckCircle2,
	ChevronRight,
	ClipboardCheck,
	Eye,
	EyeOff,
	X,
	Check,
	Filter,
	Download,
	History,
	RefreshCw,
	RotateCcw,
	Search,
	Wrench,
} from "lucide-react";
import { AccountsRecord } from "../types";
import type { AccountsWorkflowAction } from "../services/api";
import { MismatchRemark } from "../components/MismatchRemark";
import {
	formatDateStr,
	formatIndianCurrency,
	formatQuantity,
} from "../utils/slaCalculator";
import {
	DataTable,
	type DataTableAlign,
	DataTableCell,
	DataTableHeader,
	DataTableHeaderCell,
	DataTableScrollArea,
} from "../components/DataTable";

interface AccountsTallyPageProps {
	accounts: AccountsRecord[];
	searchTerm?: string;
	onRefresh?: () => void | Promise<void>;
	onWorkflowAction: (
		liftNumber: string,
		action: AccountsWorkflowAction,
		remark?: string,
	) => Promise<void>;
}

type WorkflowTab =
	| "audit"
	| "rectify"
	| "reaudit"
	| "tally"
	| "finalAudit"
	| "history";
type OptionalColumn =
	| "date"
	| "indent"
	| "firm"
	| "rate"
	| "lift"
	| "bill"
	| "receiving"
	| "party"
	| "material"
	| "quantity";

interface DisplayRecord {
	key: string;
	stage: WorkflowTab;
	date: string;
	indentNumber: string;
	firmName: string;
	poRate: number;
	liftNumber: string;
	billNumber: string;
	billReceivingDate: string;
	partyName: string;
	materialName: string;
	quantity: number;
	status: string;
	actual1: string;
	remark1: string;
	auditRemark: string;
	rectifyRemark: string;
	reAuditRemark: string;
	finalAuditRemark: string;
	mismatchRemark: string;
	account: AccountsRecord;
}

const tabs: Array<{
	id: WorkflowTab;
	label: string;
	description: string;
	icon: React.ComponentType<{ className?: string }>;
}> = [
	{
		id: "audit",
		label: "Audit",
		description: "Initial audit verification",
		icon: CheckCircle2,
	},
	{
		id: "rectify",
		label: "Rectify",
		description: "Correction of rejected entries",
		icon: Wrench,
	},
	{
		id: "reaudit",
		label: "Re-Audit",
		description: "Verification after rectification",
		icon: RotateCcw,
	},
	{
		id: "tally",
		label: "Tally Entry",
		description: "Ledger posting",
		icon: BookOpenCheck,
	},
	{
		id: "finalAudit",
		label: "Final Audit",
		description: "Audit again after Tally Entry",
		icon: CheckCircle2,
	},
	{
		id: "history",
		label: "History",
		description: "Entries completed after Final Audit",
		icon: History,
	},
];

const columnLabels: Record<OptionalColumn, string> = {
	date: "Date",
	indent: "Indent No.",
	firm: "Firm Name",
	rate: "PO Rate",
	lift: "Lift Number",
	bill: "Bill No.",
	receiving: "Bill Receiving Date",
	party: "Party Name",
	material: "Material",
	quantity: "Quantity",
};

const initialColumns: Record<OptionalColumn, boolean> = {
	date: true,
	indent: true,
	firm: true,
	rate: true,
	lift: true,
	bill: true,
	receiving: true,
	party: true,
	material: true,
	quantity: true,
};

type AccountTableColumnKey =
	| "actions"
	| "stage"
	| "date"
	| "indent"
	| "firm"
	| "rate"
	| "lift"
	| "bill"
	| "receiving"
	| "party"
	| "material"
	| "quantity"
	| "mismatchRemark"
	| "auditRemark"
	| "rectifyRemark"
	| "reAuditRemark"
	| "finalAuditRemark";

interface AccountTableColumnConfig {
	label: string;
	align: DataTableAlign;
	sizeClass: string;
}

const accountTableColumns: Record<
	AccountTableColumnKey,
	AccountTableColumnConfig
> = {
	actions: {
		label: "Actions",
		align: "center",
		sizeClass: "w-[170px] min-w-[170px] max-w-[170px]",
	},
	stage: {
		label: "Stage",
		align: "center",
		sizeClass: "w-[170px] min-w-[170px] max-w-[170px]",
	},
	date: {
		label: "Date",
		align: "center",
		sizeClass: "w-[170px] min-w-[170px] max-w-[170px]",
	},
	indent: {
		label: "Indent No.",
		align: "right",
		sizeClass: "w-[140px] min-w-[140px] max-w-[140px]",
	},
	firm: {
		label: "Firm Name",
		align: "left",
		sizeClass: "w-[190px] min-w-[190px] max-w-[190px]",
	},
	rate: {
		label: "PO Rate",
		align: "right",
		sizeClass: "w-[120px] min-w-[120px] max-w-[120px]",
	},
	lift: {
		label: "Lift Number",
		align: "right",
		sizeClass: "w-[130px] min-w-[130px] max-w-[130px]",
	},
	bill: {
		label: "Bill No.",
		align: "right",
		sizeClass: "w-[110px] min-w-[110px] max-w-[110px]",
	},
	receiving: {
		label: "Bill Receiving Date",
		align: "center",
		sizeClass: "w-[190px] min-w-[190px] max-w-[190px]",
	},
	party: {
		label: "Party Name",
		align: "left",
		sizeClass: "w-[210px] min-w-[210px] max-w-[210px]",
	},
	material: {
		label: "Material",
		align: "left",
		sizeClass: "w-[190px] min-w-[190px] max-w-[190px]",
	},
	quantity: {
		label: "Qty",
		align: "right",
		sizeClass: "w-[100px] min-w-[100px] max-w-[100px]",
	},
	mismatchRemark: {
		label: "Mismatch Remark",
		align: "left",
		sizeClass: "w-[260px] min-w-[260px] max-w-[360px]",
	},
	auditRemark: {
		label: "Audit Remark",
		align: "left",
		sizeClass: "w-[220px] min-w-[220px] max-w-[220px]",
	},
	rectifyRemark: {
		label: "Rectify Remark",
		align: "left",
		sizeClass: "w-[220px] min-w-[220px] max-w-[220px]",
	},
	reAuditRemark: {
		label: "Re-Audit Remark",
		align: "left",
		sizeClass: "w-[220px] min-w-[220px] max-w-[220px]",
	},
	finalAuditRemark: {
		label: "Final Audit Remark",
		align: "left",
		sizeClass: "w-[220px] min-w-[220px] max-w-[220px]",
	},
};

function accountColumnProps(key: AccountTableColumnKey, extraClass = "") {
	const column = accountTableColumns[key];
	return {
		align: column.align,
		className: `${column.sizeClass} whitespace-nowrap ${extraClass}`.trim(),
	};
}

function mapAccounts(rows: AccountsRecord[]): DisplayRecord[] {
	return rows.map((row, index) => ({
		key: `accounts-${row.liftNumber}-${row.billNo}-${index}`,
		stage: getWorkflowStage(row.status),
		date: row.timestamp,
		indentNumber: row.poNumber,
		firmName: row.firmName,
		poRate: row.rate,
		liftNumber: row.liftNumber,
		billNumber: row.billNo,
		billReceivingDate: row.dateOfReceiving,
		partyName: row.partyName,
		materialName: row.productName,
		quantity: row.qty,
		status: row.status || "Pending Audit",
		actual1: row.actual1,
		remark1: row.remark1,
		mismatchRemark: row.mismatchRemark || "",
		auditRemark: row.auditRemark,
		rectifyRemark: row.rectifyRemark,
		reAuditRemark: row.reAuditRemark,
		finalAuditRemark: row.finalAuditRemark || "",
		account: row,
	}));
}

function getWorkflowStage(status: string): WorkflowTab {
	const value = String(status || "")
		.trim()
		.toLowerCase();
	if (
		value === "pending rectification" ||
		value === "audit not done" ||
		value === "reaudit not done"
	)
		return "rectify";
	if (value === "pending re-audit" || value === "rectified") return "reaudit";
	if (
		value === "pending tally" ||
		value === "audit done" ||
		value === "reaudit done"
	)
		return "tally";
	if (value === "pending final audit" || value === "tally done")
		return "finalAudit";
	if (value === "completed") return "history";
	return "audit";
}

function csvCell(value: string | number) {
	return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function isDocumentUrl(value: string) {
	return /^https?:\/\//i.test(String(value || "").trim());
}

export const AccountsTallyPage: React.FC<AccountsTallyPageProps> = ({
	accounts,
	searchTerm = "",
	onRefresh,
	onWorkflowAction,
}) => {
	const [activeTab, setActiveTab] = useState<WorkflowTab>(
		tabs.find((t) => (window as any).allowedTab(t.id))!.id,
	);
	const [localSearch, setLocalSearch] = useState("");
	const [firmFilter, setFirmFilter] = useState("All Firms");
	const [showColumns, setShowColumns] = useState(false);
	const columnsRef = useRef<HTMLDivElement>(null);
	const columnsButtonRef = useRef<HTMLButtonElement>(null);
	const columnsPanelRef = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		if (!showColumns) return;
		const panel = columnsPanelRef.current;
		const trigger = columnsButtonRef.current;
		if (!panel || !trigger) return;
		// Native top layer avoids every table/header/footer stacking context.
		const topLayer = panel as HTMLDivElement & {
			showPopover?: () => void;
			hidePopover?: () => void;
		};
		if (typeof topLayer.showPopover === "function") {
			panel.setAttribute("popover", "manual");
			topLayer.showPopover();
		}
		const position = () => {
			const rect = trigger.getBoundingClientRect();
			const viewportWidth = document.documentElement.clientWidth;
			const viewportHeight = document.documentElement.clientHeight;
			const width = Math.min(540, Math.max(0, viewportWidth - 24));
			panel.style.width = `${width}px`;
			panel.style.maxHeight = `${Math.max(0, viewportHeight - 24)}px`;
			const height = panel.getBoundingClientRect().height;
			const below = rect.bottom + 8;
			const above = rect.top - 8 - height;
			const top =
				below + height <= viewportHeight - 12
					? below
					: above >= 12
						? above
						: Math.max(12, viewportHeight - height - 12);
			panel.style.setProperty("--aa-panel-top", `${top}px`);
			panel.style.setProperty(
				"--aa-panel-left",
				`${Math.max(12, Math.min(rect.right - width, viewportWidth - width - 12))}px`,
			);
		};
		position();
		window.addEventListener("resize", position);
		window.addEventListener("scroll", position, true);
		return () => {
			window.removeEventListener("resize", position);
			window.removeEventListener("scroll", position, true);
			if (
				typeof topLayer.hidePopover === "function" &&
				panel.hasAttribute("popover")
			)
				topLayer.hidePopover();
		};
	}, [showColumns]);
	useEffect(() => {
		if (!showColumns) return;
		const outside = (event: PointerEvent) => {
			if (
				!columnsRef.current?.contains(event.target as Node) &&
				!columnsPanelRef.current?.contains(event.target as Node)
			)
				setShowColumns(false);
		};
		const escape = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setShowColumns(false);
				columnsButtonRef.current?.focus();
			}
		};
		document.addEventListener("pointerdown", outside);
		document.addEventListener("keydown", escape);
		return () => {
			document.removeEventListener("pointerdown", outside);
			document.removeEventListener("keydown", escape);
		};
	}, [showColumns]);
	const setAllColumns = (visible: boolean) =>
		setVisibleColumns(
			Object.fromEntries(
				Object.keys(columnLabels).map((key) => [key, visible]),
			) as Record<OptionalColumn, boolean>,
		);
	const [visibleColumns, setVisibleColumns] = useState(initialColumns);
	const [isRefreshing, setIsRefreshing] = useState(false);
	const [selectedRecord, setSelectedRecord] = useState<DisplayRecord | null>(
		null,
	);
	const [remark, setRemark] = useState("");
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [actionError, setActionError] = useState("");
	const [decision, setDecision] = useState<"" | "done" | "not-done">("");

	const auditRecords = useMemo(() => mapAccounts(accounts), [accounts]);
	const recordsByTab = useMemo<Record<WorkflowTab, DisplayRecord[]>>(
		() => ({
			audit: auditRecords.filter((row) => row.stage === "audit"),
			rectify: auditRecords.filter((row) => row.stage === "rectify"),
			reaudit: auditRecords.filter((row) => row.stage === "reaudit"),
			tally: auditRecords.filter((row) => row.stage === "tally"),
			finalAudit: auditRecords.filter((row) => row.stage === "finalAudit"),
			history: auditRecords.filter((row) => row.stage === "history"),
		}),
		[auditRecords],
	);

	const firms = useMemo(
		() =>
			Array.from(
				new Set(auditRecords.map((row) => row.firmName).filter(Boolean)),
			).sort(),
		[auditRecords],
	);

	const filtered = useMemo(() => {
		const query = (localSearch || searchTerm).trim().toLowerCase();
		return recordsByTab[activeTab].filter((row) => {
			if (firmFilter !== "All Firms" && row.firmName !== firmFilter)
				return false;
			if (!query) return true;
			return [
				row.indentNumber,
				row.firmName,
				row.liftNumber,
				row.billNumber,
				row.partyName,
				row.materialName,
				row.mismatchRemark,
			].some((value) =>
				String(value || "")
					.toLowerCase()
					.includes(query),
			);
		});
	}, [activeTab, firmFilter, localSearch, recordsByTab, searchTerm]);

	const activeMeta = tabs.find((tab) => tab.id === activeTab)!;
	const ActiveIcon = activeMeta.icon;
	const isHistory = activeTab === "history";
	const showsAllRemarks =
		activeTab === "tally" || activeTab === "finalAudit" || isHistory;
	const isFinished = (status: string) =>
		["tally done", "completed"].includes(status.toLowerCase());
	const remarkColumnCount = isHistory
		? 4
		: showsAllRemarks
			? 3
			: activeTab === "reaudit"
				? 2
				: activeTab === "rectify"
					? 1
					: 0;
	const tableColumnCount =
		3 +
		Object.values(visibleColumns).filter(Boolean).length +
		remarkColumnCount;

	const handleRefresh = async () => {
		if (!onRefresh) return;
		setIsRefreshing(true);
		try {
			await onRefresh();
		} finally {
			setIsRefreshing(false);
		}
	};

	const handleExport = () => {
		if (!filtered.length) {
			toast.info("No rows to export.");
			return;
		}
		const remarkHeaders =
			activeTab === "rectify"
				? ["Audit Remark"]
				: activeTab === "reaudit"
					? ["Audit Remark", "Rectify Remark"]
					: isHistory
						? [
								"Audit Remark",
								"Rectify Remark",
								"Re-Audit Remark",
								"Final Audit Remark",
							]
						: showsAllRemarks
							? ["Audit Remark", "Rectify Remark", "Re-Audit Remark"]
							: [];
		const headers = [
			"Stage",
			"Date",
			"Indent No.",
			"Firm Name",
			"PO Rate",
			"Lift Number",
			"Bill No.",
			"Bill Receiving Date",
			"Party Name",
			"Material",
			"Quantity",
			"Mismatch Remark",
			...remarkHeaders,
		];
		const rows = filtered.map((row) => [
			activeMeta.label,
			row.date,
			row.indentNumber,
			row.firmName,
			row.poRate,
			row.liftNumber,
			row.billNumber,
			row.billReceivingDate,
			row.partyName,
			row.materialName,
			row.quantity,
			row.mismatchRemark,
			...(activeTab === "rectify"
				? [row.auditRemark]
				: activeTab === "reaudit"
					? [row.auditRemark, row.rectifyRemark]
					: isHistory
						? [
								row.auditRemark,
								row.rectifyRemark,
								row.reAuditRemark,
								row.finalAuditRemark,
							]
						: showsAllRemarks
							? [row.auditRemark, row.rectifyRemark, row.reAuditRemark]
							: []),
		]);
		const csv = [headers, ...rows]
			.map((row) => row.map(csvCell).join(","))
			.join("\n");
		const url = URL.createObjectURL(
			new Blob([csv], { type: "text/csv;charset=utf-8;" }),
		);
		const link = document.createElement("a");
		link.href = url;
		link.download = `accounts-${activeTab}-${new Date().toISOString().slice(0, 10)}.csv`;
		document.body.append(link);
		link.click();
		link.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		toast.success("CSV downloaded.");
	};

	const submitWorkflow = async (action: AccountsWorkflowAction) => {
		if (!selectedRecord) return;
		if (
			(action === "audit-not-done" ||
				action === "reaudit-not-done" ||
				action === "final-audit-not-done") &&
			!remark.trim()
		) {
			setActionError("Not Done ke liye remark required hai.");
			return;
		}
		setIsSubmitting(true);
		setActionError("");
		try {
			await onWorkflowAction(selectedRecord.liftNumber, action, remark.trim());
			setSelectedRecord(null);
			setRemark("");
		} catch (error: any) {
			setActionError(error.message || "Workflow update failed.");
		} finally {
			setIsSubmitting(false);
		}
	};

	const submitSelectedStage = () => {
		if (activeTab === "audit") {
			if (!decision) {
				setActionError("Done ya Not Done select karein.");
				return;
			}
			submitWorkflow(decision === "done" ? "audit-done" : "audit-not-done");
			return;
		}
		if (activeTab === "reaudit") {
			if (!decision) {
				setActionError("Done ya Not Done select karein.");
				return;
			}
			submitWorkflow(decision === "done" ? "reaudit-done" : "reaudit-not-done");
			return;
		}
		if (activeTab === "finalAudit") {
			if (!decision) {
				setActionError("Done ya Not Done select karein.");
				return;
			}
			submitWorkflow(
				decision === "done" ? "final-audit-done" : "final-audit-not-done",
			);
			return;
		}
		if (activeTab === "rectify") submitWorkflow("rectify-done");
		if (activeTab === "tally") submitWorkflow("tally-done");
	};

	return (
		<div data-workspace-tab={activeTab} className="accounts-audit-page h-full overflow-auto">
			<style>{`
        .accounts-audit-page { background:var(--theme-canvas); padding:12px; color:var(--theme-text); }
        .accounts-audit-page *, .accounts-audit-page *::before, .accounts-audit-page *::after { box-sizing:border-box; }
        .accounts-audit-page .aa-top { position:relative; z-index:20; overflow:visible !important; display:flex; flex-direction:column; gap:12px; }
        .accounts-audit-page .aa-heading { display:flex; align-items:center; gap:12px; min-height:76px; padding:12px 16px; border:1px solid var(--theme-border); border-radius:10px; background:var(--theme-surface); }
        .accounts-audit-page .aa-heading-icon { display:grid; place-items:center; width:42px; height:42px; flex:none; border-radius:9px; background:var(--theme-tint); color:var(--theme-link); }
        .accounts-audit-page .aa-title { margin:0 !important; font-size:20px; font-weight:650; line-height:1.3; color:var(--theme-text); }
        .accounts-audit-page .aa-subtitle { margin:3px 0 0 !important; font-size:12px; color:var(--theme-muted); }
        .accounts-audit-page .aa-toolbar { display:flex; align-items:center; flex-wrap:wrap; gap:8px; position:relative; z-index:30; }
        .accounts-audit-page .aa-search { display:flex; align-items:center; gap:8px; background:var(--theme-surface); border:1px solid var(--theme-border); border-radius:7px; height:34px; padding:0 9px; width:240px; max-width:100%; }
        .accounts-audit-page .aa-search:focus-within { border-color:var(--theme-link); }
        .accounts-audit-page .aa-search input { appearance:none !important; border:0 !important; outline:0 !important; box-shadow:none !important; border-radius:0 !important; background:transparent !important; padding:0 !important; margin:0 !important; width:100% !important; min-width:0 !important; height:100% !important; font-size:12px !important; }
        :is(.accounts-audit-page,.aa-column-overlay) .aa-spacer { flex:1 1 0; }
        .accounts-audit-page .aa-control, :is(.accounts-audit-page,.aa-column-overlay) .aa-columns-panel button { appearance:none !important; display:inline-flex !important; align-items:center !important; justify-content:center !important; gap:7px !important; height:34px !important; min-height:34px !important; padding:0 10px !important; margin:0 !important; border:1px solid var(--theme-border) !important; border-radius:7px !important; background:var(--theme-surface) !important; color:var(--theme-text) !important; font-size:12px !important; font-weight:550 !important; line-height:1 !important; white-space:nowrap !important; cursor:pointer !important; box-shadow:none !important; text-decoration:none !important; transform:none !important; }
        .accounts-audit-page .aa-control::before, .accounts-audit-page .aa-control::after, :is(.accounts-audit-page,.aa-column-overlay) .aa-columns-panel button::before, :is(.accounts-audit-page,.aa-column-overlay) .aa-columns-panel button::after { content:none !important; display:none !important; }
        .accounts-audit-page .aa-control:hover, :is(.accounts-audit-page,.aa-column-overlay) .aa-columns-panel button:hover { background:var(--theme-canvas) !important; border-color:var(--theme-link) !important; }
        .accounts-audit-page .aa-control:disabled { opacity:.5; cursor:not-allowed !important; }
        .accounts-audit-page .aa-control svg, :is(.accounts-audit-page,.aa-column-overlay) .aa-columns-panel button svg { color:var(--theme-link) !important; width:15px; height:15px; flex:none; }
        .accounts-audit-page .aa-control:focus-visible, :is(.accounts-audit-page,.aa-column-overlay) .aa-columns-panel button:focus-visible { outline:2px solid var(--theme-link) !important; outline-offset:1px; }
        .accounts-audit-page .aa-firm { appearance:auto !important; height:34px !important; border:1px solid var(--theme-border) !important; border-radius:7px !important; background:var(--theme-surface) !important; color:var(--theme-text) !important; padding:0 9px !important; font-size:12px !important; box-shadow:none !important; max-width:180px; }
        .accounts-audit-page .aa-columns-anchor { position:relative; }
        :is(.accounts-audit-page,.aa-column-overlay) .aa-columns-panel { position:fixed !important; inset:auto !important; top:var(--aa-panel-top,12px) !important; left:var(--aa-panel-left,12px) !important; right:auto !important; bottom:auto !important; margin:0 !important; z-index:2147483647 !important; width:540px; max-width:calc(100vw - 24px); overflow:auto !important; box-sizing:border-box !important; color:var(--theme-text) !important; background:var(--theme-surface) !important; border:1px solid var(--theme-border) !important; border-radius:11px !important; padding:12px !important; box-shadow:0 12px 32px #0f172a20 !important; }
        :is(.accounts-audit-page,.aa-column-overlay) .aa-panel-head, :is(.accounts-audit-page,.aa-column-overlay) .aa-panel-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
        :is(.accounts-audit-page,.aa-column-overlay) .aa-panel-head strong { font-size:14px; color:var(--theme-text); }
        :is(.accounts-audit-page,.aa-column-overlay) .aa-panel-count { font-size:12px; color:var(--theme-muted); margin:8px 0; }
        :is(.accounts-audit-page,.aa-column-overlay) .aa-column-grid { display:grid !important; grid-template-columns:repeat(3,minmax(0,1fr)); gap:7px; padding:10px 0; border-top:1px solid var(--theme-border); border-bottom:1px solid var(--theme-border); }
        :is(.accounts-audit-page,.aa-column-overlay) .aa-column-option { display:flex !important; align-items:center; gap:7px; min-width:0; min-height:36px; padding:7px 8px !important; margin:0 !important; border:1px solid var(--theme-border); border-radius:6px; background:var(--theme-wash); cursor:pointer; font-size:12px; font-weight:500; line-height:1.3; color:var(--theme-text); }
        :is(.accounts-audit-page,.aa-column-overlay) .aa-column-option input { appearance:auto !important; width:15px !important; height:15px !important; min-width:15px !important; padding:0 !important; margin:0 !important; accent-color:var(--theme-link); box-shadow:none !important; cursor:pointer; }
        :is(.accounts-audit-page,.aa-column-overlay) .aa-column-option[data-checked="true"] { background:var(--theme-canvas); border-color:var(--theme-link); }
        :is(.accounts-audit-page,.aa-column-overlay) .aa-panel-footer { display:flex; justify-content:flex-end; margin-top:10px; }
        :is(.accounts-audit-page,.aa-column-overlay) .aa-columns-panel button.aa-done { background:var(--theme-primary) !important; color:var(--theme-on-primary) !important; border-color:var(--theme-primary) !important; }
        :is(.accounts-audit-page,.aa-column-overlay) .aa-columns-panel button.aa-done svg { color:var(--theme-on-primary) !important; }
        .accounts-audit-page .accounts-stage-scroll { overflow-x:auto !important; padding:0 0 2px !important; border:0 !important; background:transparent !important; }
        .accounts-audit-page .accounts-stage-strip { display:inline-flex !important; align-items:center !important; gap:4px !important; width:max-content !important; max-width:none !important; padding:4px !important; margin:0 !important; background:var(--theme-wash) !important; border:1px solid var(--theme-border) !important; border-radius:14px !important; box-shadow:none !important; outline:none !important; }
        .accounts-audit-page .accounts-stage-strip > button.accounts-stage-tab { appearance:none !important; display:inline-flex !important; align-items:center !important; justify-content:center !important; flex:0 0 auto !important; gap:7px !important; height:34px !important; min-height:34px !important; max-height:34px !important; width:auto !important; padding:0 14px !important; margin:0 !important; border:1px solid transparent !important; border-radius:10px !important; background:transparent !important; color:var(--theme-muted) !important; box-shadow:none !important; outline:none !important; text-decoration:none !important; white-space:nowrap !important; font-size:13px !important; font-weight:500 !important; line-height:1 !important; cursor:pointer !important; position:relative !important; transform:none !important; }
        .accounts-audit-page .accounts-stage-strip > button.accounts-stage-tab::before, .accounts-audit-page .accounts-stage-strip > button.accounts-stage-tab::after { content:none !important; display:none !important; }
        .accounts-audit-page .accounts-stage-strip > button.accounts-stage-tab:hover { background:var(--theme-highlight) !important; color:var(--theme-text) !important; }
        .accounts-audit-page .accounts-stage-strip > button.accounts-stage-tab[aria-pressed="true"] { background:var(--theme-surface) !important; color:var(--theme-text) !important; border:1px solid var(--theme-border) !important; box-shadow:0 1px 3px #0f172a14 !important; font-weight:600 !important; }
        .accounts-audit-page .accounts-stage-strip > button.accounts-stage-tab:focus-visible { outline:2px solid var(--theme-link) !important; outline-offset:-2px !important; }
        .accounts-audit-page .accounts-stage-icon { width:15px !important; height:15px !important; flex:0 0 15px !important; color:currentColor !important; }
        .accounts-audit-page .accounts-stage-tab[aria-pressed="true"] .accounts-stage-icon { color:var(--theme-link) !important; }
        .aa-column-overlay .aa-columns-panel *, .aa-column-overlay .aa-columns-panel *::before, .aa-column-overlay .aa-columns-panel *::after { box-sizing:border-box; }
        .aa-column-overlay .aa-columns-panel::backdrop { background:transparent; pointer-events:none; }
        .accounts-audit-page .aa-stage-meta { display:flex; align-items:center; gap:10px; padding:8px 12px; background:var(--theme-surface); border:1px solid var(--theme-border); border-radius:8px; }
        @media(max-width:700px) { .accounts-audit-page .aa-toolbar { position:relative; } .accounts-audit-page .aa-columns-anchor { position:static; }  :is(.accounts-audit-page,.aa-column-overlay) .aa-column-grid { gap:4px; } :is(.accounts-audit-page,.aa-column-overlay) .aa-column-option { padding:5px !important; font-size:11px; } }
      `}</style>
			<div className="aa-top">
				<div className="aa-heading">
					<div className="aa-heading-icon">
						<ClipboardCheck className="w-6 h-6" />
					</div>
					<div>
						<h1 className="aa-title">Accounts Audit</h1>
						<p className="aa-subtitle">
							Manage audit, rectification, tally entry and final verification.
						</p>
					</div>
				</div>
				<div className="aa-toolbar">
					<div className="aa-search">
						<Search className="w-4 h-4 shrink-0 text-slate-400" />
						<input
							aria-label="Search records"
							value={localSearch}
							onChange={(event) => setLocalSearch(event.target.value)}
							placeholder="Search records..."
						/>
					</div>
					<div className="aa-spacer" />
					<div className="flex items-center gap-1">
						<Filter className="w-4 h-4 text-blue-600" />
						<select
							className="aa-firm"
							value={firmFilter}
							onChange={(event) => setFirmFilter(event.target.value)}
							aria-label="Filter by firm"
						>
							<option>All Firms</option>
							{firms.map((firm) => (
								<option key={firm}>{firm}</option>
							))}
						</select>
					</div>
					<div className="aa-columns-anchor" ref={columnsRef}>
						<button
							ref={columnsButtonRef}
							type="button"
							className="aa-control"
							onClick={() => setShowColumns((v) => !v)}
							aria-expanded={showColumns}
							aria-controls="accounts-column-panel"
						>
							<Eye />
							Column Visibility
						</button>
						{showColumns &&
							createPortal(
								<div className="aa-column-overlay">
									<div
										ref={columnsPanelRef}
										className="aa-columns-panel"
										id="accounts-column-panel"
										role="group"
										aria-label="Column Visibility"
									>
										<div className="aa-panel-head">
											<Eye className="w-4 h-4 text-blue-600" />
											<strong>Column Visibility</strong>
											<div className="aa-spacer" />
											<button
												type="button"
												aria-label="Close column visibility"
												onClick={() => setShowColumns(false)}
											>
												<X />
											</button>
										</div>
										<div className="aa-panel-actions">
											<button type="button" onClick={() => setAllColumns(true)}>
												<Eye />
												Show All
											</button>
											<button
												type="button"
												onClick={() => setAllColumns(false)}
											>
												<EyeOff />
												Hide All
											</button>
										</div>
										<p className="aa-panel-count">
											{Object.values(visibleColumns).filter(Boolean).length} of{" "}
											{Object.keys(columnLabels).length} optional columns
											visible
										</p>
										<div className="aa-column-grid">
											{(Object.keys(columnLabels) as OptionalColumn[]).map(
												(column) => (
													<label
														key={column}
														className="aa-column-option"
														data-checked={visibleColumns[column]}
													>
														<input
															type="checkbox"
															checked={visibleColumns[column]}
															onChange={() =>
																setVisibleColumns((current) => ({
																	...current,
																	[column]: !current[column],
																}))
															}
														/>
														<span>{columnLabels[column]}</span>
													</label>
												),
											)}
										</div>
										<div className="aa-panel-footer">
											<button
												type="button"
												className="aa-done"
												onClick={() => {
													setShowColumns(false);
													columnsButtonRef.current?.focus();
												}}
											>
												<Check />
												Done
											</button>
										</div>
									</div>
								</div>,
								document.body,
							)}
					</div>
					<button type="button" className="aa-control" onClick={handleExport}>
						<Download />
						Export CSV
					</button>
					<button
						type="button"
						className="aa-control"
						data-workspace-refresh onClick={handleRefresh}
						disabled={!onRefresh || isRefreshing}
					>
						<RefreshCw className={isRefreshing ? "animate-spin" : ""} />
						Refresh
					</button>
				</div>
				<div className="accounts-stage-scroll">
					<div
						className="accounts-stage-strip"
						role="group"
						aria-label="Accounts workflow stages"
					>
						{tabs
							.filter((t) => (window as any).allowedTab(t.id))
							.map((tab) => {
								const Icon = tab.icon;
								const selected = activeTab === tab.id;
								return (
									<button
										key={tab.id}
										type="button"
										aria-pressed={selected}
										onClick={() => {
											setActiveTab(tab.id);
											setShowColumns(false);
										}}
										className="accounts-stage-tab"
									>
										<Icon className="accounts-stage-icon" />
										<span>
											{tab.label} ({recordsByTab[tab.id].length})
										</span>
									</button>
								);
							})}
					</div>
				</div>

				<div className="aa-stage-meta">
					<div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
						<ActiveIcon className="w-4 h-4" />
					</div>
					<div>
						<h2 className="text-sm font-bold text-slate-800">
							{activeMeta.label}
						</h2>
						<p className="text-xs text-slate-500 mt-0.5">
							{activeMeta.description}
						</p>
					</div>
					<span className="ml-auto text-xs text-slate-500">
						Showing {filtered.length} records
					</span>
				</div>
			</div>

			<section className="mt-3 rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
				<DataTableScrollArea>
					<DataTable
						paginationKey={JSON.stringify([
							activeTab,
							localSearch,
							searchTerm,
							firmFilter,
						])}
						aria-label={`${activeMeta.label} accounts records`}
					>
						<DataTableHeader>
							<tr>
								<DataTableHeaderCell {...accountColumnProps("actions")}>
									{accountTableColumns.actions.label}
								</DataTableHeaderCell>
								<DataTableHeaderCell {...accountColumnProps("stage")}>
									{accountTableColumns.stage.label}
								</DataTableHeaderCell>
								{visibleColumns.date && (
									<DataTableHeaderCell {...accountColumnProps("date")}>
										{accountTableColumns.date.label}
									</DataTableHeaderCell>
								)}
								{visibleColumns.indent && (
									<DataTableHeaderCell {...accountColumnProps("indent")}>
										{accountTableColumns.indent.label}
									</DataTableHeaderCell>
								)}
								{visibleColumns.firm && (
									<DataTableHeaderCell {...accountColumnProps("firm")}>
										{accountTableColumns.firm.label}
									</DataTableHeaderCell>
								)}
								{visibleColumns.rate && (
									<DataTableHeaderCell {...accountColumnProps("rate")}>
										{accountTableColumns.rate.label}
									</DataTableHeaderCell>
								)}
								{visibleColumns.lift && (
									<DataTableHeaderCell {...accountColumnProps("lift")}>
										{accountTableColumns.lift.label}
									</DataTableHeaderCell>
								)}
								{visibleColumns.bill && (
									<DataTableHeaderCell {...accountColumnProps("bill")}>
										{accountTableColumns.bill.label}
									</DataTableHeaderCell>
								)}
								{visibleColumns.receiving && (
									<DataTableHeaderCell {...accountColumnProps("receiving")}>
										{accountTableColumns.receiving.label}
									</DataTableHeaderCell>
								)}
								{visibleColumns.party && (
									<DataTableHeaderCell {...accountColumnProps("party")}>
										{accountTableColumns.party.label}
									</DataTableHeaderCell>
								)}
								{visibleColumns.material && (
									<DataTableHeaderCell {...accountColumnProps("material")}>
										{accountTableColumns.material.label}
									</DataTableHeaderCell>
								)}
								{visibleColumns.quantity && (
									<DataTableHeaderCell {...accountColumnProps("quantity")}>
										{accountTableColumns.quantity.label}
									</DataTableHeaderCell>
								)}
								<DataTableHeaderCell {...accountColumnProps("mismatchRemark")}>
									Mismatch Remark
								</DataTableHeaderCell>
								{(activeTab === "rectify" ||
									activeTab === "reaudit" ||
									showsAllRemarks) && (
									<DataTableHeaderCell {...accountColumnProps("auditRemark")}>
										{accountTableColumns.auditRemark.label}
									</DataTableHeaderCell>
								)}
								{(activeTab === "reaudit" || showsAllRemarks) && (
									<DataTableHeaderCell {...accountColumnProps("rectifyRemark")}>
										{accountTableColumns.rectifyRemark.label}
									</DataTableHeaderCell>
								)}
								{showsAllRemarks && (
									<DataTableHeaderCell {...accountColumnProps("reAuditRemark")}>
										{accountTableColumns.reAuditRemark.label}
									</DataTableHeaderCell>
								)}
								{isHistory && (
									<DataTableHeaderCell
										{...accountColumnProps("finalAuditRemark")}
									>
										{accountTableColumns.finalAuditRemark.label}
									</DataTableHeaderCell>
								)}
							</tr>
						</DataTableHeader>
						<tbody className="divide-y divide-slate-100">
							{filtered.length === 0 ? (
								<tr>
									<DataTableCell
										colSpan={tableColumnCount}
										align="center"
										className="py-16"
									>
										<ActiveIcon className="w-8 h-8 text-slate-300 mx-auto" />
										<p className="mt-3 text-sm font-semibold text-slate-600">
											No {activeMeta.label} records
										</p>
										<p className="mt-1 text-xs text-slate-400">
											Records will appear when account workflow entries are
											created.
										</p>
									</DataTableCell>
								</tr>
							) : (
								filtered.map((record) => (
									<tr
										key={record.key}
										className="border-l-2 border-l-lime-500 hover:bg-slate-50/80"
									>
										<DataTableCell {...accountColumnProps("actions")}>
											<div className="flex items-center justify-center gap-2">
												<button
													type="button"
													disabled={isFinished(record.status)}
													onClick={() => {
														setSelectedRecord(record);
														setRemark("");
														setActionError("");
														setDecision("");
													}}
													className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md bg-emerald-600 text-white text-[11px] font-bold disabled:bg-slate-400 disabled:cursor-not-allowed"
												>
													<ClipboardCheck className="w-3.5 h-3.5" />
													{isFinished(record.status)
														? "Completed"
														: "Add Entry"}
												</button>
												<span className="h-8 min-w-9 px-2 inline-flex items-center justify-center gap-1 rounded-full border border-lime-200 bg-lime-50 text-lime-700 font-bold">
													<ChevronRight className="w-3 h-3" /> 1
												</span>
											</div>
										</DataTableCell>
										<DataTableCell {...accountColumnProps("stage")}>
											<span
												className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-amber-100 text-amber-700 text-[10px] font-bold uppercase"
												title={record.remark1 || record.status}
											>
												<ActiveIcon className="w-3 h-3" /> {record.status}
											</span>
										</DataTableCell>
										{visibleColumns.date && (
											<DataTableCell
												{...accountColumnProps(
													"date",
													"font-mono text-[11px] text-slate-600",
												)}
											>
												{formatDateStr(record.date) || "-"}
											</DataTableCell>
										)}
										{visibleColumns.indent && (
											<DataTableCell
												{...accountColumnProps(
													"indent",
													"font-mono font-semibold",
												)}
											>
												{record.indentNumber || "-"}
											</DataTableCell>
										)}
										{visibleColumns.firm && (
											<DataTableCell
												{...accountColumnProps(
													"firm",
													"font-bold text-slate-800",
												)}
											>
												<span
													className="block truncate"
													title={record.firmName}
												>
													{record.firmName || "-"}
												</span>
											</DataTableCell>
										)}
										{visibleColumns.rate && (
											<DataTableCell
												{...accountColumnProps("rate", "font-mono")}
											>
												{record.poRate
													? formatIndianCurrency(record.poRate)
													: "-"}
											</DataTableCell>
										)}
										{visibleColumns.lift && (
											<DataTableCell
												{...accountColumnProps(
													"lift",
													"font-mono font-bold text-indigo-600",
												)}
											>
												{record.liftNumber || "-"}
											</DataTableCell>
										)}
										{visibleColumns.bill && (
											<DataTableCell
												{...accountColumnProps(
													"bill",
													"font-mono font-bold text-slate-800",
												)}
											>
												{record.billNumber || "-"}
											</DataTableCell>
										)}
										{visibleColumns.receiving && (
											<DataTableCell
												{...accountColumnProps(
													"receiving",
													"font-mono text-[11px] text-slate-600",
												)}
											>
												{formatDateStr(record.billReceivingDate) || "-"}
											</DataTableCell>
										)}
										{visibleColumns.party && (
											<DataTableCell
												{...accountColumnProps("party", "font-semibold")}
											>
												<span
													className="block truncate"
													title={record.partyName}
												>
													{record.partyName || "-"}
												</span>
											</DataTableCell>
										)}
										{visibleColumns.material && (
											<DataTableCell
												{...accountColumnProps("material", "text-slate-600")}
											>
												<span
													className="block truncate"
													title={record.materialName}
												>
													{record.materialName || "-"}
												</span>
											</DataTableCell>
										)}
										{visibleColumns.quantity && (
											<DataTableCell
												{...accountColumnProps(
													"quantity",
													"font-mono font-bold text-slate-800",
												)}
											>
												{formatQuantity(record.quantity || 0)}
											</DataTableCell>
										)}
										<DataTableCell {...accountColumnProps("mismatchRemark")}>
											<MismatchRemark value={record.mismatchRemark} />
										</DataTableCell>
										{(activeTab === "rectify" ||
											activeTab === "reaudit" ||
											showsAllRemarks) && (
											<DataTableCell {...accountColumnProps("auditRemark")}>
												<span
													className="block truncate"
													title={record.auditRemark}
												>
													{record.auditRemark || "-"}
												</span>
											</DataTableCell>
										)}
										{(activeTab === "reaudit" || showsAllRemarks) && (
											<DataTableCell {...accountColumnProps("rectifyRemark")}>
												<span
													className="block truncate"
													title={record.rectifyRemark}
												>
													{record.rectifyRemark || "-"}
												</span>
											</DataTableCell>
										)}
										{showsAllRemarks && (
											<DataTableCell {...accountColumnProps("reAuditRemark")}>
												<span
													className="block truncate"
													title={record.reAuditRemark}
												>
													{record.reAuditRemark || "-"}
												</span>
											</DataTableCell>
										)}
										{isHistory && (
											<DataTableCell
												{...accountColumnProps("finalAuditRemark")}
											>
												<span
													className="block truncate"
													title={record.finalAuditRemark}
												>
													{record.finalAuditRemark || "-"}
												</span>
											</DataTableCell>
										)}
									</tr>
								))
							)}
						</tbody>
					</DataTable>
				</DataTableScrollArea>
			</section>

			{selectedRecord && (
				<div
					onClick={(event) =>
						closeOnBackdropClick(
							event,
							() => {
								setSelectedRecord(null);
								setDecision("");
							},
							isSubmitting,
						)
					}
					className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
					role="dialog"
					aria-modal="true"
					aria-labelledby="accounts-action-title"
				>
					<div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
						<div className="border-b border-slate-200 px-5 py-4">
							<h3
								id="accounts-action-title"
								className="text-base font-bold text-slate-900"
							>
								{activeMeta.label} Entry
							</h3>
							<p className="mt-1 text-xs text-slate-500">
								Lift {selectedRecord.liftNumber} · Bill{" "}
								{selectedRecord.billNumber || "-"}
							</p>
						</div>
						<div className="px-5 py-4">
							<h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
								Entry Details
							</h4>
							<div className="mt-3 rounded-lg border border-indigo-100 bg-indigo-50/40 p-3">
								<h4 className="mb-1 text-[10px] font-bold uppercase text-indigo-700">
									Mismatch Remark
								</h4>
								<MismatchRemark value={selectedRecord.mismatchRemark} />
							</div>
							<dl className="mt-3 grid grid-cols-1 overflow-hidden rounded-xl border border-slate-200 sm:grid-cols-2 lg:grid-cols-4">
								{[
									[
										"Date Of Receiving",
										formatDateStr(selectedRecord.account.dateOfReceiving) ||
											"-",
									],
									["Lift Number", selectedRecord.account.liftNumber || "-"],
									["Type", selectedRecord.account.type || "-"],
									["PO Number", selectedRecord.account.poNumber || "-"],
									["Bill No.", selectedRecord.account.billNo || "-"],
									["Party Name", selectedRecord.account.partyName || "-"],
									["Product Name", selectedRecord.account.productName || "-"],
									["Qty", formatQuantity(selectedRecord.account.qty || 0)],
									["Area Lifting", selectedRecord.account.areaLifting || "-"],
									[
										"Lead Time",
										selectedRecord.account.leadTimeToReachFactory
											? `${selectedRecord.account.leadTimeToReachFactory} days`
											: "-",
									],
									["Truck No.", selectedRecord.account.truckNo || "-"],
									["Driver No.", selectedRecord.account.driverNo || "-"],
									[
										"Transporter",
										selectedRecord.account.transporterName || "-",
									],
									["Bilty No.", selectedRecord.account.biltyNo || "-"],
									["Rate Type", selectedRecord.account.typeOfRate || "-"],
									[
										"Rate",
										selectedRecord.account.rate
											? formatIndianCurrency(selectedRecord.account.rate)
											: "-",
									],
									[
										"Truck Qty",
										formatQuantity(selectedRecord.account.truckQty || 0),
									],
									[
										"Qty Difference Status",
										selectedRecord.account.qtyDifferenceStatus || "-",
									],
									[
										"Difference Qty",
										formatQuantity(selectedRecord.account.differenceQty || 0),
									],
									["Weight Slip No.", selectedRecord.account.weightSlip || "-"],
									[
										"Total Freight",
										selectedRecord.account.totalFreight
											? formatIndianCurrency(
													selectedRecord.account.totalFreight,
												)
											: "-",
									],
									["Current Status", selectedRecord.status],
								].map(([label, value]) => (
									<div
										key={label}
										className="border-b border-slate-100 px-3 py-2.5 sm:border-r"
									>
										<dt className="text-[10px] font-extrabold uppercase tracking-wide text-slate-800">
											{label}
										</dt>
										<dd className="mt-1 break-words text-xs font-semibold text-slate-700">
											{value}
										</dd>
									</div>
								))}
							</dl>

							<div className="mt-3 flex flex-wrap gap-2">
								{[
									["Bill Image", selectedRecord.account.billImage],
									["Bilty Image", selectedRecord.account.biltyImage],
									["Weight Slip", selectedRecord.account.weightSlipCopy],
								].map(([label, href]) => {
									if (!href) return null;
									if (!isDocumentUrl(href)) {
										return (
											<span
												key={label}
												className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700"
											>
												{label}: {href}
											</span>
										);
									}
									return (
										<a
											key={label}
											href={href}
											target="_blank"
											rel="noreferrer"
											className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
										>
											View {label}
										</a>
									);
								})}
							</div>

							{(activeTab === "audit" ||
								activeTab === "reaudit" ||
								activeTab === "finalAudit") && (
								<div className="mt-5">
									<label
										className="text-xs font-bold text-slate-700"
										htmlFor="accounts-decision"
									>
										Status
									</label>
									<select
										id="accounts-decision"
										value={decision}
										onChange={(event) => {
											setDecision(
												event.target.value as "" | "done" | "not-done",
											);
											setActionError("");
										}}
										className="mt-2 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
									>
										<option value="">Select status</option>
										<option value="done">Done</option>
										<option value="not-done">Not Done</option>
									</select>
								</div>
							)}

							{activeTab === "rectify" && (
								<div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
									This entry will be marked Rectification Done.
								</div>
							)}
							{activeTab === "tally" && (
								<div className="mt-5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700">
									This entry will be marked Tally Done and sent to Final Audit.
								</div>
							)}

							{selectedRecord.remark1 && (
								<div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
									<p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
										Previous History
									</p>
									<p className="mt-1 whitespace-pre-line text-xs text-slate-600">
										{selectedRecord.remark1}
									</p>
								</div>
							)}

							<label
								className="mt-5 block text-xs font-bold text-slate-700"
								htmlFor="accounts-remark"
							>
								Remark
							</label>
							<textarea
								id="accounts-remark"
								value={remark}
								onChange={(event) => setRemark(event.target.value)}
								rows={4}
								placeholder="Remark enter karein (Not Done ke liye required)"
								className="mt-2 w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
							/>
							{actionError && (
								<p className="mt-2 text-xs font-semibold text-rose-600">
									{actionError}
								</p>
							)}
						</div>
						<div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-5 py-4">
							<button
								type="button"
								disabled={isSubmitting}
								onClick={() => {
									setSelectedRecord(null);
									setDecision("");
								}}
								className="h-9 rounded-lg px-4 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
							>
								Cancel
							</button>
							<button
								type="button"
								disabled={isSubmitting || isFinished(selectedRecord.status)}
								onClick={submitSelectedStage}
								className="h-9 rounded-lg bg-emerald-600 px-5 text-xs font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
							>
								{isSubmitting
									? "Saving..."
									: activeTab === "rectify"
										? "Rectification Done"
										: activeTab === "tally"
											? "Tally Done"
											: "Submit"}
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
};
