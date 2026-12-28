import { useState, useEffect, useMemo, useRef } from "react";
import Heading from "../element/Heading";
import { toast } from "react-toastify";
import {
	Package,
	CheckCircle2,
	Clock,
	AlertTriangle,
	TrendingUp,
	Download,
	RefreshCw,
	Search,
	Activity,
	Users,
	ShieldCheck,
	FileText,
	Truck,
	UserCheck,
	CreditCard,
	FileWarning,
	Send as SendIcon,
	BarChart3,
	Layers,
	XCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { differenceInDays, parseISO, format, isValid, isPast } from "date-fns";
import {
	fetchIndentRecords,
	type IndentRecord,
} from "@/services/indentService";
import { useSheets } from "@/context/SheetsContext";
import {
	BarChart,
	Bar,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	ResponsiveContainer,
	Cell,
	PieChart,
	Pie,
	LabelList,
} from "recharts-store";
import { cn } from "@/lib/utils";
import "./procurement-report.css";

// ─────────────────────────── TYPES ────────────────────────────

interface LifecycleRow {
	indentNumber: string;
	productName: string;
	indenterName: string;
	department: string;
	expectedReqDate: string;
	indentCreationDate: string;
	approvalDate: string;
	rfqDate: string;
	quotationDate: string;
	poDate: string;
	materialReceiptDate: string;
	currentStatus: string;
	isOverdue: boolean;
	lt_creation_to_approval: number | null;
	lt_approval_to_rfq: number | null;
	lt_rfq_to_quotation: number | null;
	lt_quotation_to_po: number | null;
	lt_po_to_receipt: number | null;
	lt_total: number | null;
}

interface PendingItem {
	indentNumber: string;
	productName: string;
	indenterName: string;
	department: string;
	vendor: string;
	pendingStage: string;
	stageColor: string;
	daysPending: number | null;
	plannedDate: string;
	indentDate: string;
	source: "indent" | "store";
}

// ─────────────────────────── HELPERS ──────────────────────────

function safeParseDate(dateStr: string): Date | null {
	if (!dateStr || dateStr.trim() === "") return null;
	try {
		const d = parseISO(dateStr);
		if (isValid(d)) return d;
		const d2 = new Date(dateStr);
		if (isValid(d2)) return d2;
		return null;
	} catch {
		return null;
	}
}

function daysBetween(from: string, to: string): number | null {
	const d1 = safeParseDate(from);
	const d2 = safeParseDate(to);
	if (!d1 || !d2) return null;
	const diff = differenceInDays(d2, d1);
	return diff < 0 ? null : diff;
}

function daysSince(dateStr: string): number | null {
	if (!dateStr || dateStr.trim() === "") return null;
	const d = safeParseDate(dateStr);
	if (!d) return null;
	return Math.max(0, differenceInDays(new Date(), d));
}

function fmtDate(dateStr: string): string {
	if (!dateStr) return "—";
	const d = safeParseDate(dateStr);
	if (!d) return "—";
	try {
		return format(d, "dd MMM yy");
	} catch {
		return "—";
	}
}

function resolveStatus(row: {
	approvalDate: string;
	rfqDate: string;
	quotationDate: string;
	poDate: string;
	materialReceiptDate: string;
}): string {
	if (row.materialReceiptDate) return "Material Received";
	if (row.poDate) return "PO Released";
	if (row.quotationDate) return "Quotation Reviewed";
	if (row.rfqDate) return "RFQ Sent";
	if (row.approvalDate) return "Approved";
	return "Pending Approval";
}

function exportCSV(data: LifecycleRow[], filename: string) {
	if (!data.length) return;
	const headers = [
		"Indent No",
		"Material",
		"Requester",
		"Department",
		"Expected Req Date",
		"Indent Creation Date",
		"Approval Date",
		"Days (Creation→Approval)",
		"RFQ Date",
		"Days (Approval→RFQ)",
		"Quotation Date",
		"Days (RFQ→Quotation)",
		"PO Date",
		"Days (Quotation→PO)",
		"Material Receipt Date",
		"Days (PO→Receipt)",
		"Total Lead Time (Days)",
		"Status",
		"Overdue",
	];
	const rows = data.map((r) =>
		[
			r.indentNumber,
			r.productName,
			r.indenterName,
			r.department,
			fmtDate(r.expectedReqDate),
			fmtDate(r.indentCreationDate),
			fmtDate(r.approvalDate),
			r.lt_creation_to_approval ?? "",
			fmtDate(r.rfqDate),
			r.lt_approval_to_rfq ?? "",
			fmtDate(r.quotationDate),
			r.lt_rfq_to_quotation ?? "",
			fmtDate(r.poDate),
			r.lt_quotation_to_po ?? "",
			fmtDate(r.materialReceiptDate),
			r.lt_po_to_receipt ?? "",
			r.lt_total ?? "",
			r.currentStatus,
			r.isOverdue ? "Yes" : "No",
		]
			.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
			.join(","),
	);
	const csv = [headers.join(","), ...rows].join("\n");
	const blob = new Blob([csv], { type: "text/csv" });
	const a = document.createElement("a");
	a.href = URL.createObjectURL(blob);
	a.download = `${filename}-${format(new Date(), "yyyy-MM-dd")}.csv`;
	a.click();
}

function exportPendingCSV(data: PendingItem[], filename: string) {
	if (!data.length) return;
	const headers = [
		"Indent No",
		"Material",
		"Requester",
		"Department",
		"Vendor",
		"Pending Stage",
		"Days Pending",
		"Planned Date",
		"Indent Date",
	];
	const rows = data.map((r) =>
		[
			r.indentNumber,
			r.productName,
			r.indenterName,
			r.department,
			r.vendor,
			r.pendingStage,
			r.daysPending ?? "",
			fmtDate(r.plannedDate),
			fmtDate(r.indentDate),
		]
			.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
			.join(","),
	);
	const csv = [headers.join(","), ...rows].join("\n");
	const blob = new Blob([csv], { type: "text/csv" });
	const a = document.createElement("a");
	a.href = URL.createObjectURL(blob);
	a.download = `${filename}-${format(new Date(), "yyyy-MM-dd")}.csv`;
	a.click();
}

// ─────────────────────────── KPI CARD ─────────────────────────

function KpiCard({
	label,
	value,
	icon,
	colorClass,
	alert,
	sub,
}: {
	label: string;
	value: number | string;
	icon: React.ReactNode;
	colorClass: string;
	alert?: boolean;
	sub?: string;
}) {
	return (
		<Card
			className={cn(
				"border rounded-lg transition-all hover:shadow-sm min-w-0 overflow-hidden",
				alert && "border-red-200 bg-red-50/40",
			)}
		>
			<CardContent className="p-3">
				<div className="flex items-start justify-between gap-2">
					<div className="min-w-0 flex-1">
						<p title={label} className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider leading-tight truncate">
							{label}
						</p>
						<p className={cn("text-2xl font-black mt-1 truncate", colorClass)}>
							{value}
						</p>
						{sub && (
							<p className="text-[10px] text-muted-foreground mt-0.5 truncate">
								{sub}
							</p>
						)}
					</div>
					<div
						className={cn(
							"p-2 rounded-lg flex-shrink-0",
							colorClass
								.replace("text-", "bg-")
								.replace("-600", "-100")
								.replace("-700", "-100")
								.replace("-800", "-100"),
						)}
					>
						{icon}
					</div>
				</div>
			</CardContent>
		</Card>
	);
}

// ─────────────────────── LEAD TIME BADGE ──────────────────────

function LtBadge({ days }: { days: number | null }) {
	if (days === null)
		return <span className="text-xs text-muted-foreground">—</span>;
	const cls =
		days <= 3
			? "bg-green-100 text-green-800"
			: days <= 7
				? "bg-yellow-100 text-yellow-800"
				: days <= 14
					? "bg-orange-100 text-orange-800"
					: "bg-red-100 text-red-800";
	return (
		<span
			className={cn(
				"inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold",
				cls,
			)}
		>
			{days}d
		</span>
	);
}

// ─────────────────────── PIPELINE STAGE CARD ──────────────────

function PipelineStageCard({
	num,
	name,
	pending,
	completed,
	icon,
	firmData,
}: {
	num: number;
	name: string;
	pending: number;
	completed: number;
	icon: React.ReactNode;
	firmData?: { pmpl: number; purab: number; pmmpl: number; refrasynth: number };
}) {
	const total = pending + completed;
	const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
	const urgency =
		pending === 0
			? "none"
			: pending <= 3
				? "low"
				: pending <= 8
					? "med"
					: "high";
	const urgencyStyle = {
		none: {
			bar: "bg-green-500",
			badge: "bg-green-100 text-green-800 border-green-200",
			border: "border-green-200",
		},
		low: {
			bar: "bg-yellow-400",
			badge: "bg-yellow-100 text-yellow-800 border-yellow-200",
			border: "border-yellow-200",
		},
		med: {
			bar: "bg-orange-400",
			badge: "bg-orange-100 text-orange-800 border-orange-200",
			border: "border-orange-200",
		},
		high: {
			bar: "bg-red-500",
			badge: "bg-red-100 text-red-800 border-red-200",
			border: "border-red-200",
		},
	}[urgency];

	return (
		<div
			className={cn(
				"bg-white rounded-lg border p-2 flex flex-col gap-2 min-w-0 w-full transition-all hover:shadow-sm",
				urgencyStyle.border,
			)}
		>
			<div className="flex items-center gap-2">
				<span className="w-5 h-5 rounded-full bg-slate-100 text-slate-600 text-[9px] font-black flex items-center justify-center flex-shrink-0">
					{num}
				</span>
				<div className="flex items-center gap-1.5 min-w-0 flex-1">
					<span className="text-muted-foreground flex-shrink-0">{icon}</span>
					<p title={name} className="text-xs font-semibold text-slate-700 leading-tight truncate">
						{name}
					</p>
				</div>
			</div>
			<div className="flex items-end justify-between gap-2">
				<div>
					<span
						className={cn(
							"text-2xl font-black",
							urgency === "none"
								? "text-green-600"
								: urgency === "low"
									? "text-yellow-600"
									: urgency === "med"
										? "text-orange-500"
										: "text-red-600",
						)}
					>
						{pending}
					</span>
					<p className="text-[9px] text-muted-foreground uppercase tracking-wide leading-none mt-0.5">
						pending
					</p>
				</div>
				<div className="text-right">
					<span className="text-sm font-bold text-slate-500">{completed}</span>
					<p className="text-[9px] text-muted-foreground uppercase tracking-wide leading-none mt-0.5">
						done
					</p>
				</div>
			</div>
			{/* Progress bar */}
			<div className="w-full bg-slate-100 rounded-full h-1.5">
				<div
					className={cn("h-1.5 rounded-full transition-all", "bg-green-500")}
					style={{ width: `${pct}%` }}
				/>
			</div>
			<p className="text-[9px] text-muted-foreground text-right">
				{pct}% complete
			</p>
			{/* Firm breakdown */}
			{firmData && total > 0 && (
				<div className="flex flex-wrap gap-1 border-t pt-1.5">
					{[
						{ key: "pmpl", label: "PMPL", v: firmData.pmpl },
						{ key: "purab", label: "PURAB", v: firmData.purab },
						{ key: "pmmpl", label: "PMMPL", v: firmData.pmmpl },
						{ key: "ref", label: "REF", v: firmData.refrasynth },
					]
						.filter((f) => f.v > 0)
						.map((f) => (
							<span
								key={f.key}
								className="text-[9px] px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded font-medium"
							>
								{f.label}: {f.v}
							</span>
						))}
				</div>
			)}
		</div>
	);
}

// ─────────────────────── STATUS / CONSTANTS ───────────────────

const STATUS_STYLE: Record<string, string> = {
	"Pending Approval": "bg-yellow-100 text-yellow-800",
	Approved: "bg-cyan-100 text-cyan-800",
	"RFQ Sent": "bg-indigo-100 text-indigo-800",
	"Quotation Reviewed": "bg-purple-100 text-purple-800",
	"PO Released": "bg-blue-100 text-blue-800",
	"Material Received": "bg-green-100 text-green-800",
};

const STATUS_COLORS: Record<string, string> = {
	"Pending Approval": "#f59e0b",
	Approved: "#06b6d4",
	"RFQ Sent": "#6366f1",
	"Quotation Reviewed": "#8b5cf6",
	"PO Released": "#3b82f6",
	"Material Received": "#10b981",
};

const STATUS_OPTIONS = [
	"All",
	"Pending Approval",
	"Approved",
	"RFQ Sent",
	"Quotation Reviewed",
	"PO Released",
	"Material Received",
];

const STAGE_KEYS: Array<{
	key: keyof LifecycleRow;
	label: string;
	shortLabel: string;
}> = [
	{
		key: "lt_creation_to_approval",
		label: "Indent Creation → Approval",
		shortLabel: "Creation→Approval",
	},
	{
		key: "lt_approval_to_rfq",
		label: "Approval → RFQ / Vendor Enquiry",
		shortLabel: "Approval→RFQ",
	},
	{
		key: "lt_rfq_to_quotation",
		label: "RFQ → Quotation Review",
		shortLabel: "RFQ→Quotation",
	},
	{
		key: "lt_quotation_to_po",
		label: "Quotation → PO Release",
		shortLabel: "Quotation→PO",
	},
	{
		key: "lt_po_to_receipt",
		label: "PO Release → Material Receipt",
		shortLabel: "PO→Receipt",
	},
];

const CHART_COLORS = ["#4f46e5", "#7c3aed", "#db2777", "#ea580c", "#059669"];

// Stage metadata for pipeline
const PROCUREMENT_STAGES = [
	{
		name: "Dept Indent Approval",
		icon: <CheckCircle2 size={13} />,
		pcKey: "Department Indent Approval",
	},
	{
		name: "Vendor Rate Update",
		icon: <Users size={13} />,
		pcKey: "Vendor Rate Update",
	},
	{
		name: "Technical Approval",
		icon: <ShieldCheck size={13} />,
		pcKey: "Department Approval",
	},
	{
		name: "Rate / Mgmt Approval",
		icon: <ShieldCheck size={13} />,
		pcKey: "Department Approval",
	},
	{ name: "Pending PO", icon: <FileText size={13} />, pcKey: "Pending PO" },
	{ name: "Material Lifting", icon: <Truck size={13} />, pcKey: "Lifting" },
	{
		name: "Store Check (Receive)",
		icon: <Package size={13} />,
		pcKey: "Store Check",
	},
	{
		name: "HOD Store Approval",
		icon: <UserCheck size={13} />,
		pcKey: "HOD Check",
	},
];

const POST_RECEIPT_STAGES = [
	{
		name: "Freight Payment",
		icon: <CreditCard size={13} />,
		pcKey: "Freight Payment",
	},
	{
		name: "Process for Payment",
		icon: <RefreshCw size={13} />,
		pcKey: "Process for Payment / Debit Note",
	},
	{
		name: "Make Payment",
		icon: <CreditCard size={13} />,
		pcKey: "Make Payment",
	},
	{
		name: "Reject For GRN",
		icon: <XCircle size={13} />,
		pcKey: "Reject For GRN",
	},
	{
		name: "Send Debit Note",
		icon: <SendIcon size={13} />,
		pcKey: "Send Debit Note",
	},
	{ name: "Audit Data", icon: <BarChart3 size={13} />, pcKey: "Audit Data" },
	{
		name: "Bill Not Received",
		icon: <FileWarning size={13} />,
		pcKey: "Bill Not Received",
	},
];

const PENDING_STAGE_COLORS: Record<string, string> = {
	"Dept Indent Approval": "bg-yellow-100 text-yellow-800",
	"Vendor Rate Update": "bg-indigo-100 text-indigo-800",
	"Technical Approval": "bg-purple-100 text-purple-800",
	"Rate / Mgmt Approval": "bg-blue-100 text-blue-800",
	"PO Creation Pending": "bg-orange-100 text-orange-800",
	"Material Lifting": "bg-teal-100 text-teal-800",
	"Store Check (Receiving)": "bg-emerald-100 text-emerald-800",
	"HOD Store Approval": "bg-cyan-100 text-cyan-800",
};

// ─────────────────────── MAIN COMPONENT ───────────────────────

export default function IndentTrackerDashboard() {
	const { storeInSheet, pcReportSheet } = useSheets();
	const [indents, setIndents] = useState<IndentRecord[]>([]);
	const [isLoading, setIsLoading] = useState(true);
	const [isRefreshing, setIsRefreshing] = useState(false);
	const [activeTab, setActiveTab] = useState<
		"overview" | "pipeline" | "report" | "pending"
	>("overview");

	const trackerRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		let parent = trackerRef.current?.parentElement;
		while (parent) {
			if (/auto|scroll/.test(getComputedStyle(parent).overflowY)) {
				parent.scrollTop = 0;
				return;
			}
			parent = parent.parentElement;
		}
		trackerRef.current?.scrollIntoView({ block: "start" });
	}, [activeTab]);

	useEffect(() => {
		const root = trackerRef.current;
		if (!root) return;
		const frames = Array.from(
			root.querySelectorAll<HTMLElement>(".procurement-report__table-frame"),
		);
		const update = () =>
			frames.forEach((frame) => {
				const table = frame.querySelector("table");
				const rows = Array.from(table?.tBodies[0]?.rows ?? []);
				const visibleRows = activeTab === "pending" ? 8 : 6;
				if (rows.length > visibleRows) {
					const height =
						(table?.tHead?.getBoundingClientRect().height ?? 0) +
						rows
							.slice(0, visibleRows)
							.reduce(
								(sum, row) => sum + row.getBoundingClientRect().height,
								0,
							);
					frame.style.setProperty("max-height", `${Math.ceil(height + 2 + Math.max(0, frame.offsetHeight - frame.clientHeight - 2))}px`, "important");
				} else frame.style.setProperty("max-height", "none", "important");
			});
		update();
		const observer = new ResizeObserver(update);
		frames.forEach((frame) => {
			const table = frame.querySelector("table");
			if (table) observer.observe(table);
		});
		const mutations = new MutationObserver(update);
		frames.forEach((frame) =>
			mutations.observe(frame, {
				childList: true,
				subtree: true,
				characterData: true,
			}),
		);
		return () => {
			observer.disconnect();
			mutations.disconnect();
		};
	}, [activeTab, isLoading]);

	// Lifecycle Report filters
	const [search, setSearch] = useState("");
	const [statusFilter, setStatusFilter] = useState("All");
	const [deptFilter, setDeptFilter] = useState("All");

	// Pending Report filters
	const [pendingSearch, setPendingSearch] = useState("");
	const [pendingStageFilter, setPendingStageFilter] = useState("All");

	async function loadIndents(showToast = false) {
		if (showToast) setIsRefreshing(true);
		else setIsLoading(true);

		try {
			const data = await fetchIndentRecords();
			setIndents(data);

			if (showToast) {
				toast.success("Data refreshed successfully!");
			}
		} catch {
			if (showToast) {
				toast.error("Failed to refresh data!");
			}
		} finally {
			setIsLoading(false);
			setIsRefreshing(false);
		}
	}

	useEffect(() => {
		loadIndents();
	}, []);

	// ── Receipt Map ──
	const receiptMap = useMemo(() => {
		const map = new Map<string, string>();
		(storeInSheet as any[]).forEach((s) => {
			const indNo: string = s.indentNo || s.indent_no || s.indentNumber || "";
			const receipt: string = s.actual6 || "";
			if (indNo && receipt.trim() !== "") {
				const existing = map.get(indNo);
				if (!existing || receipt > existing) map.set(indNo, receipt);
			}
		});
		return map;
	}, [storeInSheet]);

	// ── Lifecycle Rows ──
	const lifecycleRows = useMemo((): LifecycleRow[] => {
		return indents.map((r) => {
			const receiptDate = receiptMap.get(r.indent_number) || "";
			const approvalDate = r.actual1 || "";
			const rfqDate = r.actual2 || "";
			const quotationDate = r.actual3 || "";
			const poDate = r.actual4 || r.po_date || "";

			const lt_creation_to_approval = daysBetween(r.timestamp, approvalDate);
			const lt_approval_to_rfq = daysBetween(approvalDate, rfqDate);
			const lt_rfq_to_quotation = daysBetween(rfqDate, quotationDate);
			const lt_quotation_to_po = daysBetween(quotationDate, poDate);
			const lt_po_to_receipt = daysBetween(poDate, receiptDate);
			const lastKnownDate =
				receiptDate || poDate || quotationDate || rfqDate || approvalDate;
			const lt_total = lastKnownDate
				? daysBetween(r.timestamp, lastKnownDate)
				: null;

			const currentStatus = resolveStatus({
				approvalDate,
				rfqDate,
				quotationDate,
				poDate,
				materialReceiptDate: receiptDate,
			});

			const expReqDate = r.expected_req_date || "";
			const isOverdue = (() => {
				if (!expReqDate || currentStatus === "Material Received") return false;
				const d = safeParseDate(expReqDate);
				return d ? isPast(d) : false;
			})();

			return {
				indentNumber: r.indent_number,
				productName: r.product_name,
				indenterName: r.indenter_name,
				department: r.department,
				expectedReqDate: expReqDate,
				indentCreationDate: r.timestamp,
				approvalDate,
				rfqDate,
				quotationDate,
				poDate,
				materialReceiptDate: receiptDate,
				currentStatus,
				isOverdue,
				lt_creation_to_approval,
				lt_approval_to_rfq,
				lt_rfq_to_quotation,
				lt_quotation_to_po,
				lt_po_to_receipt,
				lt_total,
			};
		});
	}, [indents, receiptMap]);

	// ── KPIs ──
	const kpis = useMemo(() => {
		const total = lifecycleRows.length;
		const pending = lifecycleRows.filter(
			(r) => r.currentStatus === "Pending Approval",
		).length;
		const inProgress = lifecycleRows.filter((r) =>
			["Approved", "RFQ Sent", "Quotation Reviewed"].includes(r.currentStatus),
		).length;
		const poReleased = lifecycleRows.filter(
			(r) => r.currentStatus === "PO Released",
		).length;
		const received = lifecycleRows.filter(
			(r) => r.currentStatus === "Material Received",
		).length;
		const overdue = lifecycleRows.filter((r) => r.isOverdue).length;
		const withTotal = lifecycleRows.filter((r) => r.lt_total !== null);
		const avgLeadTime =
			withTotal.length > 0
				? Math.round(
						withTotal.reduce((s, r) => s + (r.lt_total ?? 0), 0) /
							withTotal.length,
					)
				: 0;
		return {
			total,
			pending,
			inProgress,
			poReleased,
			received,
			overdue,
			avgLeadTime,
		};
	}, [lifecycleRows]);

	// ── Pipeline Stage Map ──
	const stageMap = useMemo(() => {
		const map: Record<
			string,
			{
				pending: number;
				completed: number;
				pmpl: number;
				purab: number;
				pmmpl: number;
				refrasynth: number;
			}
		> = {};
		pcReportSheet.forEach((s: any) => {
			map[s.stage] = {
				pending: s.totalPending || 0,
				completed: s.totalComplete || 0,
				pmpl: s.pendingPmpl || 0,
				purab: s.pendingPurab || 0,
				pmmpl: s.pendingPmmpl || 0,
				refrasynth: s.pendingRefrasynth || 0,
			};
		});
		return map;
	}, [pcReportSheet]);

	const bottleneck = useMemo(() => {
		if (!pcReportSheet.length) return null;
		const max = pcReportSheet.reduce((a: any, b: any) =>
			Number(a.totalPending) > Number(b.totalPending) ? a : b,
		);
		return Number(max.totalPending) > 0 ? max : null;
	}, [pcReportSheet]);

	const bottleneckCard = (
		<Card className="flex-1 min-w-0 border border-red-200 bg-red-50/30">
			<CardContent className="p-3 flex items-center gap-3">
				<div className="p-2.5 bg-red-100 rounded-xl">
					<AlertTriangle size={22} className="text-red-600" />
				</div>
				<div>
					<p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
						Biggest Bottleneck
					</p>
					<p className="text-base font-black text-red-700">
						{bottleneck?.stage ?? "No bottleneck recorded"}
					</p>
					{bottleneck && (
						<p className="text-xs text-red-600 font-medium">
							{bottleneck.totalPending} items pending
						</p>
					)}
				</div>
			</CardContent>
		</Card>
	);

	const totalPipelinePending = useMemo(
		() =>
			pcReportSheet.reduce(
				(s: number, r: any) => s + (Number(r.totalPending) || 0),
				0,
			),
		[pcReportSheet],
	);

	// ── Pending Items ──
	const pendingItems = useMemo((): PendingItem[] => {
		const items: PendingItem[] = [];

		indents.forEach((r) => {
			let pendingStage = "";
			let plannedDate = "";
			let stageColor = "";

			if (r.planned1 && !r.actual1) {
				pendingStage = "Dept Indent Approval";
				plannedDate = r.planned1;
				stageColor = PENDING_STAGE_COLORS["Dept Indent Approval"];
			} else if (r.planned2 && !r.actual2) {
				pendingStage = "Vendor Rate Update";
				plannedDate = r.planned2;
				stageColor = PENDING_STAGE_COLORS["Vendor Rate Update"];
			} else if (r.planned3 && !r.actual3) {
				pendingStage = "Technical Approval";
				plannedDate = r.planned3;
				stageColor = PENDING_STAGE_COLORS["Technical Approval"];
			} else if (r.planned4 && !r.actual4) {
				pendingStage = "Rate / Mgmt Approval";
				plannedDate = r.planned4;
				stageColor = PENDING_STAGE_COLORS["Rate / Mgmt Approval"];
			} else if (r.vendor_name && !r.po_number && r.actual4) {
				pendingStage = "PO Creation Pending";
				plannedDate = r.actual4;
				stageColor = PENDING_STAGE_COLORS["PO Creation Pending"];
			} else if (r.planned5 && !r.actual5) {
				pendingStage = "Material Lifting";
				plannedDate = r.planned5;
				stageColor = PENDING_STAGE_COLORS["Material Lifting"];
			}

			if (pendingStage) {
				items.push({
					indentNumber: r.indent_number,
					productName: r.product_name,
					indenterName: r.indenter_name,
					department: r.department,
					vendor: r.vendor_name || "—",
					pendingStage,
					stageColor,
					daysPending: daysSince(plannedDate),
					plannedDate,
					indentDate: r.timestamp,
					source: "indent",
				});
			}
		});

		// Store Check pending
		(storeInSheet as any[]).forEach((s) => {
			const indNo = s.indentNo || s.indent_no || "";
			const prodName = s.productName || s.product_name || "";

			if ((s.planned6 || s.planned_6) && !(s.actual6 || s.actual_6)) {
				const planned = s.planned6 || s.planned_6 || "";
				items.push({
					indentNumber: indNo,
					productName: prodName,
					indenterName: "—",
					department: "—",
					vendor: s.vendorName || s.vendor_name || "—",
					pendingStage: "Store Check (Receiving)",
					stageColor: PENDING_STAGE_COLORS["Store Check (Receiving)"],
					daysPending: daysSince(planned),
					plannedDate: planned,
					indentDate: s.timestamp || "",
					source: "store",
				});
			}
			if ((s.plannedHod || s.hod_planned) && !(s.actualHod || s.hod_actual)) {
				const planned = s.plannedHod || s.hod_planned || "";
				items.push({
					indentNumber: indNo,
					productName: prodName,
					indenterName: "—",
					department: "—",
					vendor: s.vendorName || s.vendor_name || "—",
					pendingStage: "HOD Store Approval",
					stageColor: PENDING_STAGE_COLORS["HOD Store Approval"],
					daysPending: daysSince(planned),
					plannedDate: planned,
					indentDate: s.timestamp || "",
					source: "store",
				});
			}
		});

		return items.sort((a, b) => (b.daysPending ?? 0) - (a.daysPending ?? 0));
	}, [indents, storeInSheet]);

	// ── Pending Stages List ──
	const pendingStageOptions = useMemo(() => {
		const stages = new Set(pendingItems.map((i) => i.pendingStage));
		return ["All", ...Array.from(stages)];
	}, [pendingItems]);

	// ── Filtered Pending Items ──
	const filteredPendingItems = useMemo(() => {
		const q = pendingSearch.toLowerCase();
		return pendingItems.filter((item) => {
			const matchSearch =
				!q ||
				item.productName.toLowerCase().includes(q) ||
				item.indentNumber.toLowerCase().includes(q) ||
				item.indenterName.toLowerCase().includes(q) ||
				item.vendor.toLowerCase().includes(q);
			const matchStage =
				pendingStageFilter === "All" ||
				item.pendingStage === pendingStageFilter;
			return matchSearch && matchStage;
		});
	}, [pendingItems, pendingSearch, pendingStageFilter]);

	// ── Lifecycle Report Derived ──
	const departments = useMemo(() => {
		const deps = new Set(
			lifecycleRows.map((r) => r.department).filter(Boolean),
		);
		return ["All", ...Array.from(deps).sort()];
	}, [lifecycleRows]);

	const filteredRows = useMemo(() => {
		const q = search.toLowerCase();
		return lifecycleRows.filter((r) => {
			const matchSearch =
				!q ||
				r.indentNumber.toLowerCase().includes(q) ||
				r.productName.toLowerCase().includes(q) ||
				r.indenterName.toLowerCase().includes(q);
			const matchStatus =
				statusFilter === "All" || r.currentStatus === statusFilter;
			const matchDept = deptFilter === "All" || r.department === deptFilter;
			return matchSearch && matchStatus && matchDept;
		});
	}, [lifecycleRows, search, statusFilter, deptFilter]);

	// ── Charts ──
	const statusChartData = useMemo(() => {
		const counts: Record<string, number> = {};
		lifecycleRows.forEach((r) => {
			counts[r.currentStatus] = (counts[r.currentStatus] || 0) + 1;
		});
		return Object.entries(counts).map(([name, value]) => ({ name, value }));
	}, [lifecycleRows]);

	const leadTimeChartData = useMemo(
		() =>
			STAGE_KEYS.map((s) => {
				const vals = lifecycleRows
					.map((r) => r[s.key] as number | null)
					.filter((v): v is number => v !== null && v >= 0);
				const avg =
					vals.length > 0
						? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)
						: 0;
				return { name: s.shortLabel, avg, count: vals.length };
			}),
		[lifecycleRows],
	);

	const pipelineBarData = useMemo(
		() =>
			[...PROCUREMENT_STAGES, ...POST_RECEIPT_STAGES].map((s) => ({
				name: s.name,
				pending: stageMap[s.pcKey]?.pending ?? 0,
				completed: stageMap[s.pcKey]?.completed ?? 0,
			})),
		[stageMap],
	);

	// ─────────────────── RENDER ───────────────────────────────

	const TABS: Array<{ key: typeof activeTab; label: string }> = [
		{ key: "overview", label: "Overview & Analytics" },
		{ key: "pipeline", label: "Pipeline Dashboard" },
		{ key: "report", label: "Lifecycle Report" },
		{ key: "pending", label: "Pending Report" },
	];

	if (isLoading) {
		return (
			<div className="p-6 space-y-4">
				<Heading
					heading="Procurement Tracker"
					subtext="Track indent lifecycle from creation to material receipt"
				>
					<Activity size={20} />
				</Heading>
				<div
					className="loading-layout"
					role="status"
					aria-label="Loading procurement data"
				/>
			</div>
		);
	}

	return (
		<div
			ref={trackerRef}
			data-indent-tracker="scroll-v4"
			className="p-3 space-y-3 min-w-0"
			style={{
				height: "auto",
				minHeight: "100%",
				overflow: "visible",
				display: "block",
			}}
		>
			<style>{`
                [data-indent-tracker] .tracker-tab-toolbar { display:flex; align-items:center; gap:8px; min-width:0; }
                [data-indent-tracker] .tracker-tab-toolbar > .tracker-tabs { flex:1; min-width:0; }
                [data-indent-tracker] .tracker-refresh-slot { flex:0 0 115px; display:flex; align-items:center; justify-content:center; }
                [data-indent-tracker] .tracker-refresh-slot > button { box-sizing:border-box !important; height:34px !important; min-height:34px !important; max-height:34px !important; display:flex !important; align-items:center !important; justify-content:center !important; padding:0 8px !important; margin:0 !important; white-space:nowrap !important; line-height:1.2 !important; }
                [data-indent-tracker] .tracker-tabs { position:relative !important; display:grid !important; grid-template-columns:repeat(4,minmax(0,1fr)); gap:0 !important; box-sizing:border-box !important; height:34px !important; min-height:34px !important; max-height:34px !important; padding:2px !important; background:var(--theme-wash,#eef2f6) !important; border:1px solid var(--theme-border,#dce3ec) !important; border-radius:999px !important; overflow:hidden; isolation:isolate; }
                [data-indent-tracker] .tracker-tab-slider { position:absolute; top:2px; bottom:2px; left:2px; width:calc((100% - 4px)/4); background:var(--theme-surface,white); border-radius:999px; box-shadow:0 1px 4px #0002; transition:transform 240ms cubic-bezier(.22,.61,.36,1); pointer-events:none; }
                [data-indent-tracker] .tracker-tabs button { position:relative; z-index:1; min-width:0; display:flex !important; align-items:center !important; justify-content:center !important; box-sizing:border-box !important; height:28px !important; min-height:28px !important; max-height:28px !important; margin:0 !important; line-height:1.2 !important; padding:0 8px !important; border:0 !important; border-radius:999px !important; background:transparent !important; color:var(--theme-text,#172536) !important; -webkit-text-fill-color:var(--theme-text,#172536) !important; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; box-shadow:none !important; transition:color 180ms ease; }
                [data-indent-tracker] .tracker-tabs button[aria-pressed="true"] { font-weight:600; background:transparent !important; }
                [data-indent-tracker] .tracker-analytics { display:grid !important; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
                [data-indent-tracker] .tracker-compact-card { border-radius:14px !important; min-width:0; background:var(--theme-surface,#fff) !important; padding:0 !important; gap:0 !important; }
                [data-indent-tracker] .tracker-chart-header { padding:12px 14px !important; margin:0 12px; border-bottom:1px solid var(--theme-border,#e5e7eb); }
                [data-indent-tracker] .tracker-chart-content { padding:12px !important; }
                [data-indent-tracker] .tracker-bar-row { display:grid !important; align-items:center; gap:8px; font-size:12px; white-space:nowrap !important; font-variant-numeric:tabular-nums; }
                [data-indent-tracker] .tracker-status-row { grid-template-columns:minmax(0,2fr) minmax(24px,1fr) 44px 26px; height:29px; }
                [data-indent-tracker] .tracker-lead-row { grid-template-columns:minmax(0,1.5fr) minmax(24px,1fr) 44px 36px; height:30px; }
                [data-indent-tracker] .tracker-bar-track { display:block !important; min-width:0; background:var(--theme-wash,#edf0f2) !important; border-radius:99px; height:6px !important; overflow:hidden; }
                [data-indent-tracker] .tracker-bar-track > div { display:block !important; height:100% !important; border-radius:99px; }
                @media(max-width:1000px) { [data-indent-tracker] .tracker-analytics { grid-template-columns:minmax(0,1fr); } }
                @media(prefers-reduced-motion:reduce) { [data-indent-tracker] .tracker-tab-slider { transition:none; } }

                [data-indent-tracker="scroll-v4"] .procurement-report__table-frame { flex: none !important; height: auto !important; min-height: 0 !important; overflow: auto !important; }
                [data-indent-tracker="scroll-v4"] .procurement-report { max-height:none !important; height:auto !important; overflow:visible !important; flex:none !important; }
                [data-indent-tracker="scroll-v4"] .procurement-report__table thead { position: sticky; top: 0; z-index: 2; background: var(--theme-table-head,#eaf2fc); }
                [data-indent-tracker="scroll-v4"] .procurement-report__table tbody tr:nth-child(odd) > td { background: var(--theme-surface,#fff); }
                [data-indent-tracker="scroll-v4"] .procurement-report__table tbody tr:nth-child(even) > td { background: var(--theme-surface,#f8fafc); }
                [data-indent-tracker="scroll-v4"] .procurement-report__table tbody tr[data-overdue="true"] > td:first-child { box-shadow: inset 3px 0 #ef4444; }
                [data-indent-tracker="scroll-v4"] .procurement-report__table tbody tr[data-delayed="true"] > td:first-child { box-shadow: inset 3px 0 #f59e0b; }
                [data-indent-tracker="scroll-v4"] .procurement-report__table tbody tr:hover > td { background: var(--theme-wash,#eff6ff); }
            `}</style>
			{/* ── Header ── */}
			<Heading
				heading="Indent → Material Receipt Tracker"
				subtext="Complete procurement lifecycle from indent creation to material receipt"
			>
				<Activity size={20} />
			</Heading>


			{/* ── KPI Cards ── */}
			<div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 flex-shrink-0">
				<KpiCard
					label="Total Indents"
					value={kpis.total}
					icon={<Package size={17} />}
					colorClass="text-slate-700"
				/>
				<KpiCard
					label="Pending Approval"
					value={kpis.pending}
					icon={<Clock size={17} />}
					colorClass="text-yellow-600"
				/>
				<KpiCard
					label="In Progress"
					value={kpis.inProgress}
					icon={<Activity size={17} />}
					colorClass="text-blue-600"
					sub="Approved / RFQ / Quote"
				/>
				<KpiCard
					label="PO Released"
					value={kpis.poReleased}
					icon={<CheckCircle2 size={17} />}
					colorClass="text-indigo-600"
				/>
				<KpiCard
					label="Material Received"
					value={kpis.received}
					icon={<CheckCircle2 size={17} />}
					colorClass="text-green-600"
				/>
				<KpiCard
					label="Overdue"
					value={kpis.overdue}
					icon={<AlertTriangle size={17} />}
					colorClass="text-red-600"
					alert={kpis.overdue > 0}
					sub="Expected date passed"
				/>
				<KpiCard
					label="Avg Lead Time"
					value={`${kpis.avgLeadTime}d`}
					icon={<TrendingUp size={17} />}
					colorClass="text-purple-600"
					sub="Creation → Receipt"
				/>
			</div>

			{/* ── Tabs ── */}
			<div className="tracker-tab-toolbar">
			<div
				className="procurement-tabs tracker-tabs"
				role="group"
				aria-label="Procurement views"
			>
				<span aria-hidden="true" className="tracker-tab-slider" style={{ transform: `translateX(${TABS.findIndex(tab => tab.key === activeTab) * 100}%)` }} />
				{TABS.map((tab) => (
					<button
						key={tab.key}
						type="button"
						aria-pressed={activeTab === tab.key}
						onClick={() => setActiveTab(tab.key)}
					>
						{tab.label}
					</button>
				))}
			</div>
			<div className="tracker-refresh-slot">
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={isRefreshing}
					data-workspace-refresh
					onClick={() => loadIndents(true)}
					className="!bg-[var(--theme-surface)] !text-[var(--theme-text)] hover:!bg-[var(--theme-surface)] hover:!text-[var(--theme-text)] hover:!border-slate-300 cursor-pointer !h-[34px] !rounded-full !w-[115px] !min-w-[115px] disabled:!opacity-100"
				>
					<RefreshCw size={13} className={cn("mr-1.5", isRefreshing && "animate-spin")} /> {isRefreshing ? "Refreshing..." : "Refresh"}
				</Button>
			</div>
			</div>

			{/* ════════════════ OVERVIEW TAB ════════════════ */}
			{activeTab === "overview" && (
				<div className="space-y-3 min-w-0">
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-2 tracker-analytics">
                        <Card className="tracker-compact-card">
                            <CardHeader className="tracker-chart-header"><CardTitle className="text-sm font-semibold">Indent Status Distribution</CardTitle></CardHeader>
                            <CardContent className="tracker-chart-content">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="relative w-[30%] min-w-[100px] shrink-0">
                                        <ResponsiveContainer width="100%" height={180}>
                                            <PieChart><Pie data={statusChartData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius="90%" innerRadius="65%" paddingAngle={1}>
                                                {statusChartData.map(entry => <Cell key={entry.name} fill={STATUS_COLORS[entry.name] || "#94a3b8"} />)}
                                            </Pie><Tooltip formatter={(v: any) => [`${v} indents`]} /></PieChart>
                                        </ResponsiveContainer>
                                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none"><strong className="text-xl">{kpis.total}</strong><span className="text-[10px] whitespace-nowrap">Total Indents</span></div>
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        {statusChartData.map(d => {
                                            const pct = kpis.total ? d.value / kpis.total * 100 : 0;
                                            const color = STATUS_COLORS[d.name] || "#94a3b8";
                                            return <div key={d.name} className="tracker-bar-row tracker-status-row" title={`${d.name}: ${d.value} (${pct.toFixed(1)}%)`}>
                                                <span className="truncate flex items-center gap-1"><span className="w-2 h-2 rounded-full shrink-0" style={{background:color}}/><span className="truncate">{d.name}</span></span>
                                                <div className="tracker-bar-track"><div style={{width:`${pct}%`,background:color}}/></div><span className="text-right text-slate-500">{pct.toFixed(1)}%</span><strong className="text-right">{d.value}</strong>
                                            </div>;
                                        })}
                                        {!statusChartData.length && <p className="text-xs text-slate-500">No data available</p>}
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                        <Card className="tracker-compact-card">
                            <CardHeader className="tracker-chart-header"><CardTitle className="text-sm font-semibold flex items-center gap-2 whitespace-nowrap"><Clock size={16} className="shrink-0 text-indigo-600" />Average Lead Time by Stage (Days)</CardTitle></CardHeader>
                            <CardContent className="tracker-chart-content">
                                {leadTimeChartData.map((d,i) => {
                                    const total = leadTimeChartData.reduce((sum,x)=>sum+x.avg,0);
                                    const pct = total ? d.avg/total*100 : 0;
                                    return <div key={d.name} className="tracker-bar-row tracker-lead-row" title={`${d.name}: ${d.avg} days (${d.count} records)`}>
                                        <span className="flex items-center gap-2 min-w-0"><span className="w-2 h-2 rounded-full shrink-0" style={{background:CHART_COLORS[i%CHART_COLORS.length]}}/><span className="truncate">{d.name}</span></span><div className="tracker-bar-track"><div style={{width:`${pct}%`,background:CHART_COLORS[i%CHART_COLORS.length]}}/></div><span className="text-right text-slate-500">{pct.toFixed(1)}%</span><strong className="text-right">{d.avg}d</strong>
                                    </div>;
                                })}
                                <div className="tracker-bar-row tracker-lead-row border-t" title="Sum of stage averages, not overall lead time"><span className="truncate">Total Stage Averages</span><span/><span className="text-right">{leadTimeChartData.some(d=>d.avg>0)?'100%':'0%'}</span><strong className="text-right">{leadTimeChartData.reduce((sum,d)=>sum+d.avg,0)}d</strong></div>
                            </CardContent>
                        </Card>
                    </div>
					<Card>
						<CardHeader className="pb-1">
							<CardTitle className="text-sm font-semibold">
								Stage-wise Lead Time Summary
							</CardTitle>
						</CardHeader>
						<CardContent className="overflow-x-auto">
							<table className="w-full text-sm">
								<thead>
									<tr className="border-b bg-muted/40">
										<th className="text-left py-1.5 px-3 whitespace-nowrap text-xs font-semibold text-muted-foreground">
											Procurement Stage
										</th>
										<th className="text-center py-1.5 px-3 whitespace-nowrap text-xs font-semibold text-muted-foreground">
											Avg Days
										</th>
										<th className="text-center py-1.5 px-3 whitespace-nowrap text-xs font-semibold text-muted-foreground">
											Min
										</th>
										<th className="text-center py-1.5 px-3 whitespace-nowrap text-xs font-semibold text-muted-foreground">
											Max
										</th>
										<th className="text-center py-1.5 px-3 whitespace-nowrap text-xs font-semibold text-muted-foreground">
											Completed
										</th>
									</tr>
								</thead>
								<tbody>
									{STAGE_KEYS.map((s, idx) => {
										const vals = lifecycleRows
											.map((r) => r[s.key] as number | null)
											.filter((v): v is number => v !== null && v >= 0);
										const avg = vals.length
											? Math.round(
													vals.reduce((a, b) => a + b, 0) / vals.length,
												)
											: null;
										const min = vals.length ? Math.min(...vals) : null;
										const max = vals.length ? Math.max(...vals) : null;
										return (
											<tr
												key={s.key}
												className="border-b hover:bg-muted/30 transition-colors"
											>
												<td className="py-1.5 px-3 whitespace-nowrap font-medium">
													<span className="inline-flex items-center gap-2">
														<span
															className="w-2.5 h-2.5 rounded-full flex-shrink-0"
															style={{
																background:
																	CHART_COLORS[idx % CHART_COLORS.length],
															}}
														/>
														{s.label}
													</span>
												</td>
												<td className="py-1.5 px-3 whitespace-nowrap text-center">
													<LtBadge days={avg} />
												</td>
												<td className="py-1.5 px-3 whitespace-nowrap text-center text-xs text-green-700 font-medium">
													{min !== null ? `${min}d` : "—"}
												</td>
												<td className="py-1.5 px-3 whitespace-nowrap text-center text-xs text-red-700 font-medium">
													{max !== null ? `${max}d` : "—"}
												</td>
												<td className="py-1.5 px-3 whitespace-nowrap text-center text-xs text-muted-foreground">
													{vals.length}
												</td>
											</tr>
										);
									})}
									<tr className="bg-muted/20 font-semibold">
										<td className="py-1.5 px-3 whitespace-nowrap text-xs uppercase tracking-wide text-muted-foreground">
											Total: Creation → Material Receipt
										</td>
										<td className="py-1.5 px-3 whitespace-nowrap text-center">
											<LtBadge days={kpis.avgLeadTime} />
										</td>
										<td className="py-1.5 px-3 whitespace-nowrap text-center text-xs text-green-700">
											{(() => {
												const v = lifecycleRows
													.map((r) => r.lt_total)
													.filter((x): x is number => x !== null);
												return v.length ? `${Math.min(...v)}d` : "—";
											})()}
										</td>
										<td className="py-1.5 px-3 whitespace-nowrap text-center text-xs text-red-700">
											{(() => {
												const v = lifecycleRows
													.map((r) => r.lt_total)
													.filter((x): x is number => x !== null);
												return v.length ? `${Math.max(...v)}d` : "—";
											})()}
										</td>
										<td className="py-1.5 px-3 whitespace-nowrap text-center text-xs text-muted-foreground">
											{lifecycleRows.filter((r) => r.lt_total !== null).length}
										</td>
									</tr>
								</tbody>
							</table>
						</CardContent>
					</Card>
				</div>
			)}

			{/* ════════════════ PIPELINE TAB ════════════════ */}
			{activeTab === "pipeline" && (
				<div className="space-y-4 min-w-0">
					{/* Summary banner */}
					<div className="flex flex-wrap gap-3">
						<Card className="flex-1 min-w-0 border border-slate-200">
							<CardContent className="p-3 flex items-center gap-3">
								<div className="p-2.5 bg-slate-100 rounded-xl">
									<Layers size={22} className="text-slate-600" />
								</div>
								<div>
									<p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
										Total Pending (All Stages)
									</p>
									<p className="text-3xl font-black text-slate-800">
										{totalPipelinePending}
									</p>
								</div>
							</CardContent>
						</Card>
						{bottleneckCard}
						<Card className="flex-1 min-w-0 border border-blue-200">
							<CardContent className="p-3 flex items-center gap-3">
								<div className="p-2.5 bg-blue-100 rounded-xl">
									<TrendingUp size={22} className="text-blue-600" />
								</div>
								<div>
									<p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
										Pending Items in Tracker
									</p>
									<p className="text-3xl font-black text-blue-700">
										{pendingItems.length}
									</p>
								</div>
							</CardContent>
						</Card>
					</div>

					{/* Pipeline bar chart */}
                    <Card className="rounded-xl">
                        <CardHeader className="!p-3 flex !flex-row items-center justify-between gap-2 border-b border-slate-100">
                            <CardTitle className="text-sm font-semibold whitespace-nowrap">All Stage Pending vs Completed</CardTitle>
                            <div className="flex items-center gap-3 text-xs whitespace-nowrap">
                                <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-red-500" />Pending</span>
                                <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-green-600" />Completed</span>
                            </div>
                        </CardHeader>
                        <CardContent className="!p-3 space-y-2">
                            {[
                                { title: "Procurement Pipeline", rows: pipelineBarData.slice(0, PROCUREMENT_STAGES.length) },
                                { title: "Post-Receipt Processing", rows: pipelineBarData.slice(PROCUREMENT_STAGES.length) },
                            ].map(({ title, rows }) => {
                                const shortNames: Record<string, string> = {
                                    "Dept Indent Approval": "Dept Approval", "Vendor Rate Update": "Vendor Rate",
                                    "Technical Approval": "Technical App.", "Rate / Mgmt Approval": "Mgmt Approval",
                                    "Material Lifting": "Material Lift", "Store Check (Receive)": "Store Check",
                                    "Store Check (Receiving)": "Store Check", "HOD Store Approval": "HOD Approval",
                                    "Process for Payment": "Process Payment", "Reject For GRN": "Reject GRN",
                                    "Send Debit Note": "Debit Note",
                                };
                                const data = rows.map(row => ({ ...row, label: `${shortNames[row.name] ?? row.name} (${row.pending + row.completed})` }));
                                const maxValue = Math.max(1, ...pipelineBarData.flatMap(row => [row.pending, row.completed]));
                                return (
                                    <div key={title} className="rounded-lg bg-slate-50 p-2 overflow-x-auto">
                                        <h4 className="text-xs font-semibold text-slate-600 whitespace-nowrap mb-1">{title}</h4>
                                        <div style={{ minWidth: data.length * 145 }}>
                                            <ResponsiveContainer width="100%" height={175}>
                                                <BarChart data={data} margin={{ top: 18, right: 8, left: 0, bottom: 4 }} barGap={5}>
                                                    <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#e2e8f0" />
                                                    <XAxis dataKey="label" interval={0} height={24} tickLine={false} tick={{ fontSize: 11 }} />
                                                    <YAxis width={34} allowDecimals={false} domain={[0, Math.ceil(maxValue * 1.15)]} tick={{ fontSize: 10 }} />
                                                    <Tooltip labelFormatter={(_label, payload) => payload?.[0]?.payload?.name ?? _label} />
                                                    <Bar dataKey="pending" name="Pending" fill="#ef4444" radius={[4,4,0,0]} maxBarSize={26}>
                                                        <LabelList dataKey="pending" position="top" fill="#dc2626" fontSize={11} />
                                                    </Bar>
                                                    <Bar dataKey="completed" name="Completed" fill="#16a34a" radius={[4,4,0,0]} maxBarSize={26}>
                                                        <LabelList dataKey="completed" position="top" fill="#15803d" fontSize={11} />
                                                    </Bar>
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>
                                );
                            })}
                        </CardContent>
                    </Card>

					{/* Procurement Pipeline Cards */}
					<div>
						<div className="flex items-center gap-2 mb-3">
							<div className="h-4 w-1 bg-indigo-500 rounded-full" />
							<h3 className="text-sm font-bold text-slate-700">
								Procurement Pipeline
							</h3>
							<span className="text-xs text-muted-foreground">
								(Indent → Material Receipt)
							</span>
						</div>
						<div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-2">
							{PROCUREMENT_STAGES.map((s, i) => {
								const data = stageMap[s.pcKey] ?? {
									pending: 0,
									completed: 0,
									pmpl: 0,
									purab: 0,
									pmmpl: 0,
									refrasynth: 0,
								};
								return (
									<div key={i} className="flex items-stretch gap-0">
										<PipelineStageCard
											num={i + 1}
											name={s.name}
											pending={data.pending}
											completed={data.completed}
											icon={s.icon}
											firmData={{
												pmpl: data.pmpl,
												purab: data.purab,
												pmmpl: data.pmmpl,
												refrasynth: data.refrasynth,
											}}
										/>

									</div>
								);
							})}
						</div>
					</div>

					{/* Post-Receipt Pipeline Cards */}
					<div>
						<div className="flex items-center gap-2 mb-3">
							<div className="h-4 w-1 bg-emerald-500 rounded-full" />
							<h3 className="text-sm font-bold text-slate-700">
								Post-Receipt Processing
							</h3>
							<span className="text-xs text-muted-foreground">
								(Store & Payment stages)
							</span>
						</div>
						<div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-2">
							{POST_RECEIPT_STAGES.map((s, i) => {
								const data = stageMap[s.pcKey] ?? {
									pending: 0,
									completed: 0,
									pmpl: 0,
									purab: 0,
									pmmpl: 0,
									refrasynth: 0,
								};
								return (
									<div key={i} className="flex items-stretch gap-0">
										<PipelineStageCard
											num={PROCUREMENT_STAGES.length + i + 1}
											name={s.name}
											pending={data.pending}
											completed={data.completed}
											icon={s.icon}
											firmData={{
												pmpl: data.pmpl,
												purab: data.purab,
												pmmpl: data.pmmpl,
												refrasynth: data.refrasynth,
											}}
										/>

									</div>
								);
							})}
						</div>
					</div>
				</div>
			)}

			{/* ════════════════ LIFECYCLE REPORT TAB ════════════════ */}
			{activeTab === "report" && (
				<section
					className="procurement-report"
					style={{
						height: "auto",
						maxHeight: "none",
						overflow: "visible",
						flex: "none",
					}}
					aria-label="Lifecycle Report"
				>
					<div className="procurement-report__filters">
						<div className="procurement-report__search">
							<Search aria-hidden="true" size={16} />
							<Input
								type="search"
								aria-label="Search lifecycle records"
								placeholder="Search by indent no, material, requester…"
								value={search}
								onChange={(e) => setSearch(e.target.value)}
							/>
						</div>
						<select
							aria-label="Filter by status"
							value={statusFilter}
							onChange={(e) => setStatusFilter(e.target.value)}
						>
							{STATUS_OPTIONS.map((s) => (
								<option key={s} value={s}>
									{s}
								</option>
							))}
						</select>
						<select
							aria-label="Filter by department"
							value={deptFilter}
							onChange={(e) => setDeptFilter(e.target.value)}
						>
							{departments.map((d) => (
								<option key={d} value={d}>
									{d}
								</option>
							))}
						</select>
					</div>
					<div
						className="procurement-report__table-frame"
						tabIndex={0}
						role="region"
						aria-label="Lifecycle records table"
					>
						<table className="procurement-report__table">
							<thead>
								<tr className="bg-muted/60 border-b">
									<th className="py-2.5 px-3 text-left font-semibold text-muted-foreground whitespace-nowrap">
										Indent No.
									</th>
									<th className="py-2.5 px-3 text-left font-semibold text-muted-foreground min-w-[130px]">
										Material
									</th>
									<th className="py-2.5 px-3 text-left font-semibold text-muted-foreground whitespace-nowrap">
										Requester / Dept
									</th>
									<th className="procurement-report__expected-date py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap">
										Exp Req Date
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap">
										Indent Date
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap border-l border-slate-200">
										Approval Date
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap">
										Days
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap border-l border-slate-200">
										RFQ Date
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap">
										Days
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap border-l border-slate-200">
										Quotation Date
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap">
										Days
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap border-l border-slate-200">
										PO Release Date
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap">
										Days
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap border-l border-slate-200">
										Receipt Date
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap">
										Days
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap border-l border-slate-200">
										Total Days
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap">
										Status
									</th>
								</tr>
								<tr className="bg-muted/30 border-b text-[9px]">
									<th colSpan={5} />
									<th
										className="py-1 px-3 text-center text-muted-foreground border-l border-slate-200 font-normal"
										colSpan={2}
									>
										← Dept Approval
									</th>
									<th
										className="py-1 px-3 text-center text-muted-foreground border-l border-slate-200 font-normal"
										colSpan={2}
									>
										← Vendor Rate Update
									</th>
									<th
										className="py-1 px-3 text-center text-muted-foreground border-l border-slate-200 font-normal"
										colSpan={2}
									>
										← Technical Approval
									</th>
									<th
										className="py-1 px-3 text-center text-muted-foreground border-l border-slate-200 font-normal"
										colSpan={2}
									>
										← PO Creation
									</th>
									<th
										className="py-1 px-3 text-center text-muted-foreground border-l border-slate-200 font-normal"
										colSpan={2}
									>
										← Store In
									</th>
									<th colSpan={2} />
								</tr>
							</thead>
							<tbody>
								{filteredRows.length === 0 ? (
									<tr>
										<td
											colSpan={17}
											className="py-16 text-center text-muted-foreground"
										>
											No records found
										</td>
									</tr>
								) : (
									filteredRows.map((row, i) => (
										<tr
											key={row.indentNumber + i}
											data-overdue={row.isOverdue || undefined}
										>
											<td className="py-2 px-3 font-semibold whitespace-nowrap">
												{row.indentNumber}
												{row.isOverdue && (
													<span title="Overdue" className="inline-flex">
														<AlertTriangle
															size={9}
															className="inline ml-1 text-red-500"
														/>
													</span>
												)}
											</td>
											<td className="py-2 px-3 max-w-[130px]">
												<span
													className="block truncate"
													title={row.productName}
												>
													{row.productName}
												</span>
											</td>
											<td className="py-2 px-3 whitespace-nowrap">
												<div className="font-medium">{row.indenterName}</div>
												<div className="text-[10px] text-muted-foreground">
													{row.department}
												</div>
											</td>
											<td className="py-2 px-3 text-center whitespace-nowrap font-medium text-orange-700">
												{fmtDate(row.expectedReqDate)}
											</td>
											<td className="py-2 px-3 text-center whitespace-nowrap text-muted-foreground">
												{fmtDate(row.indentCreationDate)}
											</td>
											<td className="py-2 px-3 text-center whitespace-nowrap border-l border-slate-100">
												{fmtDate(row.approvalDate)}
											</td>
											<td className="py-2 px-3 text-center">
												<LtBadge days={row.lt_creation_to_approval} />
											</td>
											<td className="py-2 px-3 text-center whitespace-nowrap border-l border-slate-100">
												{fmtDate(row.rfqDate)}
											</td>
											<td className="py-2 px-3 text-center">
												<LtBadge days={row.lt_approval_to_rfq} />
											</td>
											<td className="py-2 px-3 text-center whitespace-nowrap border-l border-slate-100">
												{fmtDate(row.quotationDate)}
											</td>
											<td className="py-2 px-3 text-center">
												<LtBadge days={row.lt_rfq_to_quotation} />
											</td>
											<td className="py-2 px-3 text-center whitespace-nowrap border-l border-slate-100">
												{fmtDate(row.poDate)}
											</td>
											<td className="py-2 px-3 text-center">
												<LtBadge days={row.lt_quotation_to_po} />
											</td>
											<td className="py-2 px-3 text-center whitespace-nowrap border-l border-slate-100">
												{fmtDate(row.materialReceiptDate)}
											</td>
											<td className="py-2 px-3 text-center">
												<LtBadge days={row.lt_po_to_receipt} />
											</td>
											<td className="py-2 px-3 text-center border-l border-slate-100">
												{row.lt_total !== null ? (
													<span
														className={cn(
															"font-bold",
															row.lt_total > 30
																? "text-red-600"
																: row.lt_total > 14
																	? "text-orange-600"
																	: "text-green-600",
														)}
													>
														{row.lt_total}d
													</span>
												) : (
													"—"
												)}
											</td>
											<td className="py-2 px-3 text-center">
												<span
													className={cn(
														"inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap",
														STATUS_STYLE[row.currentStatus] ||
															"bg-gray-100 text-gray-700",
													)}
												>
													{row.currentStatus}
												</span>
											</td>
										</tr>
									))
								)}
							</tbody>
						</table>
					</div>
					<div className="procurement-report__legend">
						<span className="font-semibold">Days color guide:</span>
						<span className="bg-green-100 text-green-800 px-1.5 py-0.5 rounded font-medium">
							≤3d Fast
						</span>
						<span className="bg-yellow-100 text-yellow-800 px-1.5 py-0.5 rounded font-medium">
							4–7d Normal
						</span>
						<span className="bg-orange-100 text-orange-800 px-1.5 py-0.5 rounded font-medium">
							8–14d Slow
						</span>
						<span className="bg-red-100 text-red-800 px-1.5 py-0.5 rounded font-medium">
							&gt; 14d Critical
						</span>
						<span className="procurement-report__warning">
							<AlertTriangle size={13} aria-hidden="true" /> Overdue rows are
							highlighted
						</span>
						<span className="procurement-report__count">
							{filteredRows.length} records
						</span>
						<Button
							variant="outline"
							size="sm"
							onClick={() => exportCSV(filteredRows, "procurement-lifecycle")}
						>
							<Download size={12} /> Export CSV
						</Button>
					</div>
				</section>
			)}

			{/* ════════════════ PENDING REPORT TAB ════════════════ */}
			{activeTab === "pending" && (
				<section
					className="procurement-report procurement-report--pending"
					style={{
						height: "auto",
						maxHeight: "none",
						overflow: "visible",
						flex: "none",
					}}
					aria-label="Pending Report"
				>
					<div className="procurement-report__stages">
						{pendingStageOptions
							.filter((s) => s !== "All")
							.map((stage) => {
								const cnt = pendingItems.filter(
									(i) => i.pendingStage === stage,
								).length;
								const color =
									PENDING_STAGE_COLORS[stage] || "bg-slate-100 text-slate-700";
								return (
									<button
										key={stage}
										type="button"
										aria-pressed={pendingStageFilter === stage}
										onClick={() =>
											setPendingStageFilter(
												pendingStageFilter === stage ? "All" : stage,
											)
										}
										className={cn(
											"procurement-report__stage inline-flex items-center gap-1.5 border-current/20",
											color,
										)}
									>
										{stage}
										<span className="bg-white/60 text-current px-1.5 py-0.5 rounded-md font-black text-[10px]">
											{cnt}
										</span>
									</button>
								);
							})}
						<div className="procurement-report__bottleneck">
							<AlertTriangle size={13} aria-hidden="true" />
							<strong>Biggest Bottleneck</strong>
							<span>
								{bottleneck
									? `${bottleneck.stage} · ${bottleneck.totalPending} pending`
									: "No bottleneck recorded"}
							</span>
						</div>
					</div>

					<div className="procurement-report__filters">
						<div className="procurement-report__search">
							<Search aria-hidden="true" size={16} />
							<Input
								type="search"
								aria-label="Search pending items"
								placeholder="Search by material name, indent no, vendor…"
								value={pendingSearch}
								onChange={(e) => setPendingSearch(e.target.value)}
							/>
						</div>
						<select
							aria-label="Filter by pending stage"
							value={pendingStageFilter}
							onChange={(e) => setPendingStageFilter(e.target.value)}
						>
							{pendingStageOptions.map((s) => (
								<option key={s} value={s}>
									{s}
								</option>
							))}
						</select>
						<Button
							variant="outline"
							size="sm"
							onClick={() =>
								exportPendingCSV(filteredPendingItems, "pending-items")
							}
						>
							<Download size={12} className="mr-1.5" /> Export CSV
						</Button>
						<div className="procurement-report__pending-summary">
							<span className="text-xs text-muted-foreground">
								{filteredPendingItems.length} pending items
							</span>
							{pendingStageFilter !== "All" && (
								<button
									type="button"
									onClick={() => setPendingStageFilter("All")}
									className="text-xs text-primary underline"
								>
									Clear filter
								</button>
							)}
						</div>
					</div>

					<div
						className="procurement-report__table-frame"
						tabIndex={0}
						role="region"
						aria-label="Pending items table"
					>
						<table className="procurement-report__table">
							<thead>
								<tr className="bg-muted/60 border-b">
									<th className="py-2.5 px-3 text-left font-semibold text-muted-foreground whitespace-nowrap">
										#
									</th>
									<th className="py-2.5 px-3 text-left font-semibold text-muted-foreground whitespace-nowrap">
										Indent No.
									</th>
									<th className="py-2.5 px-3 text-left font-semibold text-muted-foreground min-w-[150px]">
										Material Name
									</th>
									<th className="py-2.5 px-3 text-left font-semibold text-muted-foreground whitespace-nowrap">
										Requester
									</th>
									<th className="py-2.5 px-3 text-left font-semibold text-muted-foreground whitespace-nowrap">
										Department
									</th>
									<th className="py-2.5 px-3 text-left font-semibold text-muted-foreground whitespace-nowrap">
										Vendor
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap">
										Current Pending Stage
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap">
										Days Waiting
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap">
										Stage Started
									</th>
									<th className="py-2.5 px-3 text-center font-semibold text-muted-foreground whitespace-nowrap">
										Indent Date
									</th>
								</tr>
							</thead>
							<tbody>
								{filteredPendingItems.length === 0 ? (
									<tr>
										<td
											colSpan={10}
											className="py-16 text-center text-muted-foreground"
										>
											<div className="flex flex-col items-center gap-2">
												<CheckCircle2 size={32} className="text-green-400" />
												<p className="font-medium">
													No pending items
													{pendingStageFilter !== "All"
														? ` in "${pendingStageFilter}"`
														: ""}
												</p>
												{pendingSearch && (
													<p className="text-xs">Try clearing the search</p>
												)}
											</div>
										</td>
									</tr>
								) : (
									filteredPendingItems.map((item, i) => (
										<tr
											key={item.indentNumber + i + item.pendingStage}
											data-overdue={(item.daysPending ?? 0) > 14 || undefined}
											data-delayed={
												((item.daysPending ?? 0) > 7 &&
													(item.daysPending ?? 0) <= 14) ||
												undefined
											}
										>
											<td className="py-2 px-3 text-muted-foreground font-medium">
												{i + 1}
											</td>
											<td className="py-2 px-3 font-semibold whitespace-nowrap text-slate-700">
												{item.indentNumber || "—"}
											</td>
											<td className="py-2 px-3 font-medium max-w-[180px]">
												<span
													className="block truncate"
													title={item.productName}
												>
													{item.productName || "—"}
												</span>
											</td>
											<td className="py-2 px-3 whitespace-nowrap">
												{item.indenterName}
											</td>
											<td className="py-2 px-3 whitespace-nowrap text-muted-foreground">
												{item.department}
											</td>
											<td className="py-2 px-3 whitespace-nowrap">
												<span
													className="block truncate max-w-[120px]"
													title={item.vendor}
												>
													{item.vendor}
												</span>
											</td>
											<td className="py-2 px-3 text-center">
												<span
													className={cn(
														"inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap",
														item.stageColor,
													)}
												>
													{item.pendingStage}
												</span>
											</td>
											<td className="py-2 px-3 text-center">
												{item.daysPending !== null ? (
													<span
														className={cn(
															"inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold",
															(item.daysPending ?? 0) <= 3
																? "bg-green-100 text-green-700"
																: (item.daysPending ?? 0) <= 7
																	? "bg-yellow-100 text-yellow-700"
																	: (item.daysPending ?? 0) <= 14
																		? "bg-orange-100 text-orange-700"
																		: "bg-red-100 text-red-700",
														)}
													>
														{item.daysPending}d
													</span>
												) : (
													"—"
												)}
											</td>
											<td className="py-2 px-3 text-center whitespace-nowrap text-muted-foreground">
												{fmtDate(item.plannedDate)}
											</td>
											<td className="py-2 px-3 text-center whitespace-nowrap text-muted-foreground">
												{fmtDate(item.indentDate)}
											</td>
										</tr>
									))
								)}
							</tbody>
						</table>
					</div>

					<div className="procurement-report__legend">
						<span className="font-semibold">Days waiting:</span>
						<span className="bg-green-100 text-green-700 px-1.5 py-0.5 rounded font-medium">
							≤3d On Track
						</span>
						<span className="bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded font-medium">
							4–7d Watch
						</span>
						<span className="bg-orange-100 text-orange-700 px-1.5 py-0.5 rounded font-medium">
							8–14d Delayed
						</span>
						<span className="bg-red-100 text-red-700 px-1.5 py-0.5 rounded font-medium">
							&gt;14d Critical
						</span>
						<span className="ml-2 text-slate-500">
							• Sorted by most days waiting (critical first)
						</span>
					</div>
				</section>
			)}
		</div>
	);
}
