import {
	LayoutDashboard,
	ClipboardList,
	Truck,
	PackageCheck,
	Warehouse,
	CreditCard,
	TrendingUp,
	TrendingDown,
	AlertTriangle,
	CheckCircle2,
	Clock,
	Users,
	Building2,
	FileText,
	IndianRupee,
	BarChart3,
	Download,
	Bell,
	ArrowUpRight,
	ArrowDownRight,
	Calendar,
	Filter,
	RefreshCw,
	ChevronRight,
	Package,
	ShoppingCart,
	Activity,
	DollarSign,
	PieChart as PieChartIcon,
	Layers,
	AlertCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { useEffect, useState, useMemo } from "react";
import { Button } from "../ui/button";
import {
	format,
	subDays,
	startOfMonth,
	endOfMonth,
	startOfQuarter,
	endOfQuarter,
	startOfYear,
	isWithinInterval,
	differenceInDays,
	parseISO,
} from "date-fns";
import {
	fetchIndentRecords,
	type IndentRecord,
} from "@/services/indentService";
import {
	fetchStoreInRecords,
	type StoreInRecord,
} from "@/services/storeInService";
import { fetchIssueRecords, type IssueRecord } from "@/services/issueService";
import { fetchMasterOptions } from "@/services/masterService";
import { fetchPoMaster } from "@/services/poService";
import { fetchInventoryRecords } from "@/services/inventoryService";
import { fetchPayments } from "@/services/paymentService";
import {
	Area,
	AreaChart,
	Bar,
	BarChart,
	CartesianGrid,
	Cell,
	Pie,
	PieChart,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts-store";
import { useSheets } from "@/context/SheetsContext";
import { cn } from "@/lib/utils";

type QuickFilter = "today" | "week" | "month" | "quarter" | "year";

const GREEN_PALETTE = [
	"#16a34a",
	"#059669",
	"#0d9488",
	"#0891b2",
	"#4f46e5",
	"#7c3aed",
	"#db2777",
	"#ea580c",
	"#ca8a04",
	"#65a30d",
];

function fmt(n: number): string {
	if (n >= 10000000) return `₹${(n / 10000000).toFixed(1)}Cr`;
	if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
	if (n >= 1000) return `₹${(n / 1000).toFixed(1)}K`;
	return `₹${n.toFixed(0)}`;
}

function exportCSV(data: any[], filename: string) {
	if (!data.length) return;
	const headers = Object.keys(data[0]).join(",");
	const rows = data
		.map((r) =>
			Object.values(r)
				.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
				.join(","),
		)
		.join("\n");
	const blob = new Blob([headers + "\n" + rows], { type: "text/csv" });
	const a = document.createElement("a");
	a.href = URL.createObjectURL(blob);
	a.download = `${filename}-${format(new Date(), "yyyy-MM-dd")}.csv`;
	a.click();
}

interface KpiCardProps {
	label: string;
	value: string | number;
	sub?: string;
	subValue?: string | number;
	icon: React.ReactNode;
	color: string;
	trend?: "up" | "down" | "neutral";
	alert?: boolean;
}
function KpiCard({
	label,
	value,
	sub,
	subValue,
	icon,
	color,
	trend,
	alert,
}: KpiCardProps) {
	return (
		<Card
			className={cn(
				"relative overflow-hidden border transition-all hover:shadow-md hover:-translate-y-0.5",
				alert && "border-red-200 bg-red-50/40",
			)}
		>
			<CardContent className="p-4">
				<div className="flex items-start justify-between">
					<div className="flex-1 min-w-0">
						<p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider truncate">
							{label}
						</p>
						<p className={cn("text-2xl font-black mt-1 truncate", color)}>
							{value}
						</p>
						{sub && (
							<div className="flex items-center gap-1 mt-1 border-t border-border/50 pt-1">
								<p className="text-[10px] text-muted-foreground uppercase tracking-wide">
									{sub}
								</p>
								{subValue !== undefined && (
									<p className="text-[10px] font-bold ml-auto">{subValue}</p>
								)}
							</div>
						)}
					</div>
					<div
						className={cn(
							"p-2 rounded-lg ml-2 flex-shrink-0",
							color
								.replace("text-", "bg-")
								.replace("-600", "-100")
								.replace("-900", "-100"),
						)}
					>
						{icon}
					</div>
				</div>
				{trend && (
					<div
						className={cn(
							"absolute top-2 right-2 text-[9px] font-bold",
							trend === "up"
								? "text-green-600"
								: trend === "down"
									? "text-red-500"
									: "text-gray-400",
						)}
					>
						{trend === "up" ? (
							<ArrowUpRight size={12} />
						) : trend === "down" ? (
							<ArrowDownRight size={12} />
						) : null}
					</div>
				)}
			</CardContent>
		</Card>
	);
}

interface SectionHeaderProps {
	title: string;
	subtitle?: string;
	action?: React.ReactNode;
}
function SectionHeader({ title, subtitle, action }: SectionHeaderProps) {
	return (
		<div className="flex items-center justify-between mb-3">
			<div>
				<h2 className="text-base font-black text-foreground tracking-tight">
					{title}
				</h2>
				{subtitle && (
					<p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
				)}
			</div>
			{action}
		</div>
	);
}

function ReportEmptySkeleton({
	variant,
}: {
	variant: "trend" | "department" | "activities" | "pc";
}) {
	const Icon =
		variant === "trend"
			? TrendingUp
			: variant === "department"
				? PieChartIcon
				: variant === "activities"
					? Activity
					: Layers;
	return (
		<div
			className="flex min-h-[160px] flex-col items-center justify-center gap-2 text-slate-500"
			role="status"
		>
			<Icon size={28} strokeWidth={1.5} />
			<p className="text-sm">No data available</p>
		</div>
	);
}

export default function Dashboard() {
	const { pcReportSheet } = useSheets();

	const [indents, setIndents] = useState<IndentRecord[]>([]);
	const [storeIns, setStoreIns] = useState<StoreInRecord[]>([]);
	const [issues, setIssues] = useState<IssueRecord[]>([]);
	const [poMasterData, setPoMasterData] = useState<any[]>([]);
	const [payments, setPayments] = useState<any[]>([]);
	const [isLoading, setIsLoading] = useState(true);
	const [quickFilter, setQuickFilter] = useState<QuickFilter>("month");
	const [activeSection, setActiveSection] = useState<
		"overview" | "financial" | "lifting" | "pending" | "analytics"
	>("overview");
	const [alerts, setAlerts] = useState({ lowStock: 0, outOfStock: 0 });
	const [reportTab, setReportTab] = useState<
		"trend" | "department" | "activities" | "pc"
	>("trend");

	useEffect(() => {
		const loadData = async () => {
			try {
				setIsLoading(true);
				const [iData, sData, issueData, poData, invData, payData] =
					await Promise.all([
						fetchIndentRecords(),
						fetchStoreInRecords(),
						fetchIssueRecords(),
						fetchPoMaster(),
						fetchInventoryRecords(),
						fetchPayments().catch(() => []),
					]);
				setIndents(iData);
				setStoreIns(sData);
				setIssues(issueData);
				setPoMasterData(poData);
				setPayments(payData);
				const low = invData.filter(
					(i) => (i.current || 0) < 5 && (i.current || 0) > 0,
				).length;
				const outOf = invData.filter((i) => (i.current || 0) <= 0).length;
				setAlerts({ lowStock: low, outOfStock: outOf });
			} catch (err) {
				console.error("Dashboard load error:", err);
			} finally {
				setIsLoading(false);
			}
		};
		loadData();
	}, []);

	// Date range from quick filter
	const dateRange = useMemo(() => {
		const now = new Date();
		switch (quickFilter) {
			case "today":
				return { start: new Date(now.setHours(0, 0, 0, 0)), end: new Date() };
			case "week":
				return { start: subDays(new Date(), 7), end: new Date() };
			case "month":
				return { start: startOfMonth(new Date()), end: endOfMonth(new Date()) };
			case "quarter":
				return {
					start: startOfQuarter(new Date()),
					end: endOfQuarter(new Date()),
				};
			case "year":
				return { start: startOfYear(new Date()), end: new Date() };
		}
	}, [quickFilter]);

	const inRange = (dateStr: string | undefined | null) => {
		if (!dateStr) return false;
		try {
			return isWithinInterval(new Date(dateStr), dateRange);
		} catch {
			return false;
		}
	};

	// ─── Computed KPIs ───────────────────────────────────────────────────────
	const kpis = useMemo(() => {
		const uniquePOs = new Set(poMasterData.map((p) => p.poNumber)).size;
		const uniqueVendors = new Set(
			poMasterData.map((p) => p.partyName).filter(Boolean),
		).size;

		// PO value (unique PO — sum once per PO number)
		const poValueMap: Record<string, number> = {};
		poMasterData.forEach((p) => {
			if (p.poNumber && !poValueMap[p.poNumber])
				poValueMap[p.poNumber] = Number(p.totalPoAmount) || 0;
		});
		const totalPoValue = Object.values(poValueMap).reduce((a, b) => a + b, 0);

		// Monthly PO value
		const monthlyPOValue = poMasterData
			.filter((p) => inRange(p.timestamp))
			.reduce((s, p) => s + (Number(p.totalPoAmount) || 0), 0);

		// Payments KPIs — latest payment per PO
		const latestPayPerPO: Record<string, any> = {};
		payments.forEach((p) => {
			if (!latestPayPerPO[p.poNumber] || p.id > latestPayPerPO[p.poNumber].id)
				latestPayPerPO[p.poNumber] = p;
		});
		const latestPays = Object.values(latestPayPerPO);
		const totalPaid = latestPays.reduce(
			(s, p) => s + (Number(p.totalPaidAmount) || 0),
			0,
		);
		const totalOutstanding = latestPays.reduce(
			(s, p) => s + (Number(p.outstandingAmount) || 0),
			0,
		);
		const pendingPayCount = latestPays.filter(
			(p) =>
				(p.status || "").toLowerCase() !== "complete" &&
				Number(p.outstandingAmount) > 0,
		).length;
		const overdueCount = latestPays.filter((p) => {
			if ((p.status || "").toLowerCase() === "complete") return false;
			if (!p.deliveryDate) return false;
			try {
				return differenceInDays(new Date(), new Date(p.deliveryDate)) > 0;
			} catch {
				return false;
			}
		}).length;
		const monthlyPayValue = payments
			.filter((p) => inRange(p.timestamp))
			.reduce((s, p) => s + (Number(p.payAmount) || 0), 0);

		// Liftings
		const liftCompleted = storeIns.filter((s) => s.actual6).length;
		const liftPending = storeIns.filter(
			(s) => s.plannedHod && !s.actual6,
		).length;
		const liftToday = storeIns.filter(
			(s) => s.actual6 && inRange(s.actual6),
		).length;
		const delayedLifts = storeIns.filter((s) => {
			if (s.actual6) return false;
			if (!s.timestamp) return false;
			try {
				return differenceInDays(new Date(), new Date(s.timestamp)) > 7;
			} catch {
				return false;
			}
		}).length;

		// Pending approvals breakdown
		const pendingDeptApproval = indents.filter((i) => !i.actual1).length;
		const pendingVendorAssign = indents.filter(
			(i) => i.actual1 && !i.actual2,
		).length;
		const pendingTechApproval = indents.filter(
			(i) => i.actual2 && !i.actual3,
		).length;
		const pendingPOCreation = indents.filter(
			(i) => i.actual4 === "" || !i.actual4,
		).length;
		const totalPendingApprovals =
			pendingDeptApproval + pendingVendorAssign + pendingTechApproval;

		return {
			uniquePOs,
			uniqueVendors,
			totalPoValue,
			monthlyPOValue,
			totalPaid,
			totalOutstanding,
			pendingPayCount,
			overdueCount,
			monthlyPayValue,
			liftCompleted,
			liftPending,
			liftToday,
			delayedLifts,
			pendingDeptApproval,
			pendingVendorAssign,
			pendingTechApproval,
			pendingPOCreation,
			totalPendingApprovals,
			stockAlerts: alerts.lowStock + alerts.outOfStock,
			totalIssued: issues.length,
		};
	}, [indents, storeIns, poMasterData, payments, issues, alerts, quickFilter]);

	// ─── Vendor Payment Table ─────────────────────────────────────────────────
	const vendorPayments = useMemo(() => {
		const map: Record<
			string,
			{ totalBill: number; paid: number; outstanding: number; dates: string[] }
		> = {};
		const latest: Record<string, any> = {};
		payments.forEach((p) => {
			if (!latest[p.poNumber] || p.id > latest[p.poNumber].id)
				latest[p.poNumber] = p;
		});
		Object.values(latest).forEach((p: any) => {
			const v = p.partyName || "Unknown";
			if (!map[v])
				map[v] = { totalBill: 0, paid: 0, outstanding: 0, dates: [] };
			map[v].totalBill += Number(p.totalPoAmount) || 0;
			map[v].paid += Number(p.totalPaidAmount) || 0;
			map[v].outstanding += Number(p.outstandingAmount) || 0;
			if (p.deliveryDate) map[v].dates.push(p.deliveryDate);
		});
		return Object.entries(map)
			.map(([name, d]) => ({
				name,
				totalBill: d.totalBill,
				paid: d.paid,
				outstanding: d.outstanding,
				status: d.outstanding <= 0 ? "Paid" : "Pending",
				dueDate: d.dates.sort().pop() || "-",
			}))
			.sort((a, b) => b.outstanding - a.outstanding);
	}, [payments]);

	// ─── Aging Analysis ───────────────────────────────────────────────────────
	const agingData = useMemo(() => {
		const buckets = { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0 };
		const now = new Date();
		payments.forEach((p) => {
			if (Number(p.outstandingAmount) <= 0) return;
			if (!p.timestamp) return;
			const age = differenceInDays(now, new Date(p.timestamp));
			if (age <= 30) buckets["0-30"] += Number(p.outstandingAmount);
			else if (age <= 60) buckets["31-60"] += Number(p.outstandingAmount);
			else if (age <= 90) buckets["61-90"] += Number(p.outstandingAmount);
			else buckets["90+"] += Number(p.outstandingAmount);
		});
		return Object.entries(buckets).map(([range, amount]) => ({
			range,
			amount,
		}));
	}, [payments]);

	// ─── Monthly Trend ────────────────────────────────────────────────────────
	const trendData = useMemo(() => {
		const months: Record<
			string,
			{ month: string; poValue: number; payments: number; liftings: number }
		> = {};
		const addMonth = (dateStr: string) => {
			if (!dateStr) return;
			try {
				const k = format(new Date(dateStr), "MMM yy");
				if (!months[k])
					months[k] = { month: k, poValue: 0, payments: 0, liftings: 0 };
			} catch {}
			return format(new Date(dateStr), "MMM yy");
		};
		poMasterData.forEach((p) => {
			const k = addMonth(p.timestamp);
			if (k) months[k].poValue += Number(p.totalPoAmount) || 0;
		});
		payments.forEach((p) => {
			const k = addMonth(p.timestamp);
			if (k) months[k].payments += Number(p.payAmount) || 0;
		});
		storeIns.forEach((s) => {
			if (s.actual6) {
				const k = addMonth(s.actual6);
				if (k) months[k].liftings += 1;
			}
		});
		return Object.values(months).slice(-6);
	}, [poMasterData, payments, storeIns]);

	// ─── Dept Breakdown ───────────────────────────────────────────────────────
	const deptData = useMemo(() => {
		const map: Record<string, number> = {};
		indents.forEach((i) => {
			const d = i.department || "Unknown";
			map[d] = (map[d] || 0) + 1;
		});
		return Object.entries(map)
			.map(([name, value]) => ({ name, value }))
			.sort((a, b) => b.value - a.value)
			.slice(0, 6);
	}, [indents]);

	// ─── Top Vendors ─────────────────────────────────────────────────────────
	const topVendors = useMemo(() => {
		const map: Record<string, { orders: number; value: number }> = {};
		const seen = new Set<string>();
		poMasterData.forEach((p) => {
			const v = p.partyName || "Unknown";
			if (!map[v]) map[v] = { orders: 0, value: 0 };
			map[v].orders += 1;
			if (!seen.has(p.poNumber)) {
				seen.add(p.poNumber);
				map[v].value += Number(p.totalPoAmount) || 0;
			}
		});
		return Object.entries(map)
			.map(([name, d]) => ({ name, ...d }))
			.sort((a, b) => b.value - a.value);
	}, [poMasterData]);

	// ─── Pending Payments List ────────────────────────────────────────────────
	const pendingPaymentsList = useMemo(() => {
		const latest: Record<string, any> = {};
		payments.forEach((p) => {
			if (!latest[p.poNumber] || p.id > latest[p.poNumber].id)
				latest[p.poNumber] = p;
		});
		return Object.values(latest)
			.filter(
				(p) =>
					Number(p.outstandingAmount) > 0 &&
					(p.status || "").toLowerCase() !== "complete",
			)
			.map((p) => ({
				vendor: p.partyName,
				poNo: p.poNumber,
				amount: Number(p.outstandingAmount),
				due: p.deliveryDate || "-",
				days: p.deliveryDate
					? differenceInDays(new Date(), new Date(p.deliveryDate))
					: 0,
			}))
			.sort((a, b) => b.days - a.days);
	}, [payments]);

	// ─── Pending Liftings List ────────────────────────────────────────────────
	const pendingLiftingsList = useMemo(() => {
		return indents
			.filter((i) => i.actual4 && !i.actual5)
			.map((i) => ({
				indentNo: i.indent_number,
				vendor: i.vendor_name || "-",
				product: i.product_name,
				qty: i.approved_quantity || i.quantity,
				planned: i.planned5 || "-",
			}));
	}, [indents]);

	// ─── Recent Activities ────────────────────────────────────────────────────
	const recentActivities = useMemo(() => {
		const acts: { time: string; type: string; text: string; color: string }[] =
			[];
		storeIns.slice(0, 5).forEach((s) => {
			if (s.timestamp)
				acts.push({
					time: s.timestamp,
					type: "Lifting",
					text: `${s.vendorName} — ${s.productName} (${s.qty} units)`,
					color: "text-green-600",
				});
		});
		poMasterData.slice(0, 5).forEach((p) => {
			if (p.timestamp)
				acts.push({
					time: p.timestamp,
					type: "PO Created",
					text: `PO ${p.poNumber} — ${p.partyName}`,
					color: "text-emerald-600",
				});
		});
		payments.slice(0, 5).forEach((p) => {
			if (p.timestamp)
				acts.push({
					time: p.timestamp,
					type: "Payment",
					text: `₹${Number(p.payAmount).toLocaleString()} — ${p.partyName}`,
					color: "text-blue-600",
				});
		});
		indents
			.filter((i) => i.actual1)
			.slice(0, 3)
			.forEach((i) => {
				if (i.timestamp)
					acts.push({
						time: i.timestamp,
						type: "Indent",
						text: `${i.indent_number} — ${i.product_name}`,
						color: "text-amber-600",
					});
			});
		return acts
			.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
			.slice(0, 8);
	}, [storeIns, poMasterData, payments, indents]);

	const QUICK_FILTERS: { key: QuickFilter; label: string }[] = [
		{ key: "today", label: "Today" },
		{ key: "week", label: "This Week" },
		{ key: "month", label: "This Month" },
		{ key: "quarter", label: "This Quarter" },
		{ key: "year", label: "This Year" },
	];
	const NAV = [
		{ key: "overview", label: "Overview", icon: <LayoutDashboard size={14} /> },
		{ key: "financial", label: "Financial", icon: <IndianRupee size={14} /> },
		{ key: "lifting", label: "Lifting", icon: <Truck size={14} /> },
		{ key: "pending", label: "Pending Work", icon: <Clock size={14} /> },
		{ key: "analytics", label: "Analytics", icon: <BarChart3 size={14} /> },
	] as const;

	if (isLoading)
		return (
			<div
				className="loading-layout"
				role="status"
				aria-label="Loading Store dashboard"
			/>
		);

	return (
		<div className="bg-gray-50/60 min-h-screen">
			<header className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
				<div className="flex min-w-0 items-center gap-3">
					<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
						<LayoutDashboard size={23} strokeWidth={1.8} />
					</div>
					<div className="min-w-0">
						<h1 className="text-xl font-bold tracking-tight text-slate-900">
							Dashboard
						</h1>
						<p className="text-sm text-slate-500">
							Financial &amp; Operational Overview
						</p>
					</div>
				</div>
				<div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600">
					<Warehouse size={15} className="text-blue-600" /> Store Management
				</div>
			</header>

			<div className="p-4 space-y-4">
				{/* ── Alert Banners ──────────────────────────────────────── */}
				{(kpis.overdueCount > 0 ||
					kpis.delayedLifts > 0 ||
					kpis.stockAlerts > 0 ||
					kpis.totalPendingApprovals > 0) && (
					<div className="flex flex-wrap gap-2">
						{kpis.overdueCount > 0 && (
							<div className="flex flex-1 basis-[220px] items-center gap-3 !bg-red-50 !bg-none border border-red-200 !rounded-lg px-3 py-2">
								<div className="bg-red-100 rounded-lg p-1.5 shrink-0">
									<AlertTriangle size={14} className="!text-red-600" />
								</div>
								<div>
									<p className="!text-red-700 font-bold text-xs">
										{kpis.overdueCount} Overdue Payments
									</p>
									<p className=" !text-slate-600 text-[10px]">
										Needs immediate action
									</p>
								</div>
							</div>
						)}
						{kpis.delayedLifts > 0 && (
							<div className="flex flex-1 basis-[220px] items-center gap-3 !bg-orange-50 !bg-none border border-orange-200 !rounded-lg px-3 py-2">
								<div className="bg-orange-100 rounded-lg p-1.5 shrink-0">
									<AlertCircle size={14} className="!text-orange-600" />
								</div>
								<div>
									<p className="!text-orange-700 font-bold text-xs">
										{kpis.delayedLifts} Delayed Liftings
									</p>
									<p className=" !text-slate-600 text-[10px]">
										Past scheduled date
									</p>
								</div>
							</div>
						)}
						{kpis.stockAlerts > 0 && (
							<div className="flex flex-1 basis-[220px] items-center gap-3 !bg-amber-50 !bg-none border border-amber-200 !rounded-lg px-3 py-2">
								<div className="bg-amber-100 rounded-lg p-1.5 shrink-0">
									<Bell size={14} className="!text-amber-600" />
								</div>
								<div>
									<p className="!text-amber-700 font-bold text-xs">
										{kpis.stockAlerts} Stock Alerts
									</p>
									<p className=" !text-slate-600 text-[10px]">
										{alerts.lowStock} low · {alerts.outOfStock} out
									</p>
								</div>
							</div>
						)}
						{kpis.totalPendingApprovals > 0 && (
							<div className="flex flex-1 basis-[220px] items-center gap-3 !bg-blue-50 !bg-none border border-blue-200 !rounded-lg px-3 py-2">
								<div className="bg-blue-100 rounded-lg p-1.5 shrink-0">
									<Clock size={14} className="!text-blue-600" />
								</div>
								<div>
									<p className="!text-[var(--theme-link)] font-bold text-xs">
										{kpis.totalPendingApprovals} Pending Approvals
									</p>
									<p className=" !text-slate-600 text-[10px]">
										Awaiting sign-off
									</p>
								</div>
							</div>
						)}
					</div>
				)}

				{/* ── Controls Bar ───────────────────────────────────────── */}
				<div className="bg-white rounded-xl border shadow-sm p-2 flex flex-col md:flex-row gap-2 items-start md:items-center justify-between">
					<div className="flex gap-0.5 bg-gray-100 rounded-lg p-1 flex-wrap">
						{NAV.map((n) => (
							<button
								key={n.key}
								onClick={() => setActiveSection(n.key as any)}
								className={cn(
									"flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all",
									activeSection === n.key
										? "bg-green-600 text-white shadow-sm"
										: "text-gray-500 hover:text-gray-800 hover:bg-white",
								)}
							>
								{n.icon}
								{n.label}
							</button>
						))}
					</div>
					<div className="flex items-center gap-1.5 flex-wrap">
						<div className="flex gap-0.5 bg-gray-100 rounded-lg p-1">
							{QUICK_FILTERS.map((f) => (
								<button
									key={f.key}
									onClick={() => setQuickFilter(f.key)}
									className={cn(
										"px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all",
										quickFilter === f.key
											? "bg-white text-green-700 shadow-sm font-bold"
											: "text-gray-500 hover:text-gray-700",
									)}
								>
									{f.label}
								</button>
							))}
						</div>
						<Button
							size="sm"
							variant="outline"
							className="h-8 px-3 text-xs font-semibold gap-1.5 !bg-[var(--theme-surface)] !border-blue-200 !text-[var(--theme-link)] hover:!bg-blue-50 hover:!border-blue-400 hover:!text-[var(--theme-link)] focus-visible:ring-blue-400 transition-colors"
							onClick={() => exportCSV(vendorPayments, "vendor-payments")}
						>
							<Download size={14} /> Export
						</Button>
					</div>
				</div>

				{/* ═══════════════════════════════════════════════════════
                    OVERVIEW
                ═══════════════════════════════════════════════════════ */}
				{activeSection === "overview" && (
					<div className="space-y-4">
						{/* Financial KPIs */}
						<div>
							<p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1.5 pl-1">
								<IndianRupee size={10} /> Financial Summary
							</p>
							<div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
								<KpiCard
									label="Total PO Value"
									value={fmt(kpis.totalPoValue)}
									icon={<CreditCard size={16} />}
									color="text-emerald-700"
									sub="Monthly"
									subValue={fmt(kpis.monthlyPOValue)}
								/>
								<KpiCard
									label="Total Paid"
									value={fmt(kpis.totalPaid)}
									icon={<CheckCircle2 size={16} />}
									color="text-green-700"
									sub="This Period"
									subValue={fmt(kpis.monthlyPayValue)}
								/>
								<KpiCard
									label="Outstanding"
									value={fmt(kpis.totalOutstanding)}
									icon={<TrendingUp size={16} />}
									color="text-red-600"
									alert={kpis.totalOutstanding > 0}
								/>
								<KpiCard
									label="Pending Payments"
									value={kpis.pendingPayCount}
									icon={<Clock size={16} />}
									color="text-orange-600"
									sub="Overdue"
									subValue={kpis.overdueCount}
									alert={kpis.overdueCount > 0}
								/>
								<KpiCard
									label="Total POs"
									value={kpis.uniquePOs}
									icon={<FileText size={16} />}
									color="text-emerald-700"
								/>
								<KpiCard
									label="Total Vendors"
									value={kpis.uniqueVendors}
									icon={<Building2 size={16} />}
									color="text-teal-700"
								/>
							</div>
						</div>

						{/* Operational KPIs */}
						<div>
							<p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1.5 pl-1">
								<Activity size={10} /> Operational Summary
							</p>
							<div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
								<KpiCard
									label="Liftings Done"
									value={kpis.liftCompleted}
									icon={<Truck size={16} />}
									color="text-green-700"
									sub="Today"
									subValue={kpis.liftToday}
								/>
								<KpiCard
									label="Liftings Pending"
									value={kpis.liftPending}
									icon={<Package size={16} />}
									color="text-amber-600"
									sub="Delayed"
									subValue={kpis.delayedLifts}
									alert={kpis.delayedLifts > 0}
								/>
								<KpiCard
									label="Dept Approvals"
									value={kpis.pendingDeptApproval}
									icon={<ClipboardList size={16} />}
									color="text-violet-600"
								/>
								<KpiCard
									label="Vendor Assign"
									value={kpis.pendingVendorAssign}
									icon={<Users size={16} />}
									color="text-indigo-600"
								/>
								<KpiCard
									label="Tech Approvals"
									value={kpis.pendingTechApproval}
									icon={<Layers size={16} />}
									color="text-cyan-700"
								/>
								<KpiCard
									label="Stock Alerts"
									value={kpis.stockAlerts}
									icon={<Warehouse size={16} />}
									color="text-red-600"
									sub="Low Stock"
									subValue={alerts.lowStock}
									alert={kpis.stockAlerts > 0}
								/>
							</div>
						</div>

						{/* Business Insights — independent overview report tabs */}
						<Card className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
							<div className="flex items-center gap-3 px-4 py-4">
								<div className="rounded-lg bg-blue-50 p-2 text-blue-600">
									<BarChart3 size={20} />
								</div>
								<div>
									<h2 className="text-base font-semibold text-slate-900">
										Business Insights
									</h2>
									<p className="text-xs text-slate-500">
										Performance, activities &amp; workflow reports
									</p>
								</div>
							</div>
							<div
								role="tablist"
								aria-label="Business insights"
								className="mx-4 grid grid-cols-2 lg:grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1"
							>
								{(
									[
										{
											key: "trend",
											label: "Monthly Business Trend",
											icon: TrendingUp,
										},
										{
											key: "department",
											label: "Department Indenting",
											icon: PieChartIcon,
										},
										{
											key: "activities",
											label: "Recent Activities",
											icon: Activity,
										},
										{ key: "pc", label: "PC Report Summary", icon: Layers },
									] as const
								).map((tab) => (
									<button
										key={tab.key}
										type="button"
										role="tab"
										id={`report-tab-${tab.key}`}
										aria-selected={reportTab === tab.key}
										aria-controls={`report-panel-${tab.key}`}
										onClick={() => setReportTab(tab.key)}
										style={{
											color: reportTab === tab.key ? "var(--theme-text,#0f172a)" : "var(--theme-muted,#334155)",
											WebkitTextFillColor:
												reportTab === tab.key ? "var(--theme-text,#0f172a)" : "var(--theme-muted,#334155)",
											backgroundColor:
												reportTab === tab.key ? "var(--theme-surface,#ffffff)" : "transparent",
										}}
										className={cn(
											"!flex !items-center !justify-center gap-2 !rounded-lg !border px-3 py-2 min-h-9 text-sm font-medium text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500",
											reportTab === tab.key
												? "!bg-[var(--theme-surface)] !border-slate-200 !text-[var(--theme-text)] !shadow-sm"
												: "!bg-transparent !border-transparent !text-[var(--theme-text)] !shadow-none hover:!bg-[var(--theme-surface)]/60 hover:!text-[var(--theme-text)]",
										)}
									>
										<tab.icon size={16} className="shrink-0" />{" "}
										<span className="leading-tight">{tab.label}</span>
									</button>
								))}
							</div>
							<div
								id="report-panel-trend"
								role="tabpanel"
								aria-labelledby="report-tab-trend"
								hidden={reportTab !== "trend"}
							>
								{reportTab === "trend" &&
									(trendData.length === 0 ? (
										<ReportEmptySkeleton variant="trend" />
									) : (
										<>
											<div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
												<div>
													<h3 className="text-sm font-semibold text-slate-900">
														Monthly Business Trend
													</h3>
													<p className="text-xs text-slate-500">
														PO value and payments
													</p>
												</div>
												<div className="flex items-center gap-4 text-xs text-slate-600">
													<span className="flex items-center gap-1.5">
														<span className="h-2 w-2 rounded-full bg-blue-600" />
														PO Value
													</span>
													<span className="flex items-center gap-1.5">
														<span className="h-2 w-2 rounded-full bg-emerald-500" />
														Payments
													</span>
												</div>
											</div>
											<CardContent className="h-[280px] pt-4">
												<ResponsiveContainer width="100%" height="100%">
													<AreaChart data={trendData}>
														<defs>
															<linearGradient
																id="gPO"
																x1="0"
																y1="0"
																x2="0"
																y2="1"
															>
																<stop
																	offset="5%"
																	stopColor="#2563eb"
																	stopOpacity={0.2}
																/>
																<stop
																	offset="95%"
																	stopColor="#2563eb"
																	stopOpacity={0}
																/>
															</linearGradient>
															<linearGradient
																id="gPay"
																x1="0"
																y1="0"
																x2="0"
																y2="1"
															>
																<stop
																	offset="5%"
																	stopColor="#10b981"
																	stopOpacity={0.15}
																/>
																<stop
																	offset="95%"
																	stopColor="#10b981"
																	stopOpacity={0}
																/>
															</linearGradient>
														</defs>
														<CartesianGrid
															strokeDasharray="3 3"
															vertical={false}
															stroke="#f1f5f9"
														/>
														<XAxis
															dataKey="month"
															axisLine={false}
															tickLine={false}
															tick={{ fontSize: 10, fill: "#94a3b8" }}
														/>
														<YAxis
															axisLine={false}
															tickLine={false}
															tick={{ fontSize: 10, fill: "#94a3b8" }}
															tickFormatter={(v) =>
																v >= 100000
																	? `${(v / 100000).toFixed(0)}L`
																	: `${v}`
															}
														/>
														<Tooltip
															formatter={(v: any) => fmt(Number(v))}
															contentStyle={{
																borderRadius: 8,
																border: "none",
																boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
															}}
														/>
														<Area
															type="monotone"
															dataKey="poValue"
															stroke="#2563eb"
															fill="url(#gPO)"
															strokeWidth={2.5}
															name="PO Value"
														/>
														<Area
															type="monotone"
															dataKey="payments"
															stroke="#10b981"
															fill="url(#gPay)"
															strokeWidth={2.5}
															name="Payments"
														/>
													</AreaChart>
												</ResponsiveContainer>
											</CardContent>
										</>
									))}
							</div>
							<div
								id="report-panel-department"
								role="tabpanel"
								aria-labelledby="report-tab-department"
								hidden={reportTab !== "department"}
							>
								{reportTab === "department" &&
									(deptData.length === 0 ? (
										<ReportEmptySkeleton variant="department" />
									) : (
										<>
											<CardContent className="grid grid-cols-1 items-center gap-6 pt-4 md:grid-cols-2">
												<div className="h-[240px]">
													<ResponsiveContainer width="100%" height="100%">
														<PieChart>
															<Pie
																data={deptData}
																cx="50%"
																cy="50%"
																innerRadius={62}
																outerRadius={88}
																paddingAngle={3}
																dataKey="value"
															>
																{deptData.map((_, i) => (
																	<Cell
																		key={i}
																		fill={
																			GREEN_PALETTE[i % GREEN_PALETTE.length]
																		}
																	/>
																))}
															</Pie>
															<Tooltip
																contentStyle={{
																	borderRadius: 8,
																	border: "none",
																	boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
																}}
															/>
														</PieChart>
													</ResponsiveContainer>
												</div>
												<div className="space-y-3 min-w-0">
													{deptData.map((d, i) => {
														const total = deptData.reduce(
															(sum, item) => sum + item.value,
															0,
														);
														const percent =
															total > 0 ? (d.value / total) * 100 : 0;
														const color =
															GREEN_PALETTE[i % GREEN_PALETTE.length];
														return (
															<div key={i} className="space-y-1">
																<div className="flex items-center gap-2 text-xs">
																	<span
																		className="h-2 w-2 rounded-full shrink-0"
																		style={{ background: color }}
																	/>
																	<span
																		className="flex-1 truncate text-slate-600"
																		title={d.name}
																	>
																		{d.name}
																	</span>
																	<span className="text-slate-500 tabular-nums">
																		{percent.toFixed(1)}%
																	</span>
																	<span className="w-10 text-right font-semibold tabular-nums">
																		{d.value}
																	</span>
																</div>
																<div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
																	<div
																		className="h-full rounded-full"
																		style={{
																			width: `${percent}%`,
																			background: color,
																		}}
																	/>
																</div>
															</div>
														);
													})}
												</div>
											</CardContent>
										</>
									))}
							</div>
							<div
								id="report-panel-activities"
								role="tabpanel"
								aria-labelledby="report-tab-activities"
								hidden={reportTab !== "activities"}
							>
								{reportTab === "activities" &&
									(recentActivities.length === 0 ? (
										<ReportEmptySkeleton variant="activities" />
									) : (
										<>
											<CardContent className="max-h-[380px] overflow-y-auto !px-4 !py-1">
												{recentActivities.map((a, i) => (
													<div
														key={i}
														className="flex !h-7 !min-h-7 items-center gap-2 px-2 !py-0 border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors whitespace-nowrap"
													>
														<div
															className={cn(
																"w-[85px] h-[18px] flex items-center !justify-start shrink-0 !text-left text-[11px] leading-none font-semibold px-1.5 py-0 rounded-md bg-gray-100 whitespace-nowrap",
																a.color,
															)}
														>
															{a.type}
														</div>
														<div className="flex flex-1 min-w-0 items-center gap-3">
															<p
																className="flex-1 min-w-0 truncate text-xs font-medium text-gray-700"
																title={a.text}
															>
																{a.text}
															</p>
															<p className="shrink-0 whitespace-nowrap text-xs text-slate-500 tabular-nums text-right">
																{(() => {
																	try {
																		return format(
																			new Date(a.time),
																			"dd MMM, HH:mm",
																		);
																	} catch {
																		return "-";
																	}
																})()}
															</p>
														</div>
													</div>
												))}
											</CardContent>
										</>
									))}
							</div>
							<div
								id="report-panel-pc"
								role="tabpanel"
								aria-labelledby="report-tab-pc"
								hidden={reportTab !== "pc"}
							>
								{reportTab === "pc" &&
									(pcReportSheet.length === 0 ? (
										<ReportEmptySkeleton variant="pc" />
									) : (
										<>
											<CardContent className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 max-h-[380px] overflow-y-auto pt-3">
												{pcReportSheet.map((pc, i) => {
													const total =
														(Number(pc.totalPending) || 0) +
														(Number(pc.totalComplete) || 0);
													const pct =
														total > 0
															? Math.round(
																	(Number(pc.totalComplete) / total) * 100,
																)
															: 0;
													return (
														<div
															key={i}
															className="p-3 bg-white rounded-lg border border-slate-200 hover:border-slate-300 transition-colors"
														>
															<p
																className="text-xs font-semibold text-slate-700 truncate mb-3"
																title={pc.stage}
															>
																{pc.stage}
															</p>
															<div className="flex justify-between items-end">
																<div>
																	<p className="text-xl font-bold text-red-600 leading-none">
																		{pc.totalPending}
																	</p>
																	<p className="text-xs text-slate-500 mt-1">
																		Pending
																	</p>
																</div>
																<div className="text-right">
																	<p className="text-xl font-bold text-emerald-600 leading-none">
																		{pc.totalComplete}
																	</p>
																	<p className="text-xs text-slate-500 mt-1">
																		Done
																	</p>
																</div>
															</div>
															<div className="mt-2 bg-gray-200 rounded-full h-1.5 overflow-hidden">
																<div
																	className="h-1.5 bg-green-500 rounded-full transition-all"
																	style={{ width: `${pct}%` }}
																/>
															</div>
															<p className="mt-2 text-xs text-slate-500">
																{pct}% completed
															</p>
														</div>
													);
												})}
											</CardContent>
										</>
									))}
							</div>
						</Card>
					</div>
				)}

				{/* ═══════════════════════════════════════════════════════
                    FINANCIAL
                ═══════════════════════════════════════════════════════ */}
				{activeSection === "financial" && (
					<div className="space-y-4">
						<div className="grid grid-cols-2 md:grid-cols-4 gap-3">
							{[
								{
									label: "Total PO Value",
									value: fmt(kpis.totalPoValue),
									sub: `${kpis.uniquePOs} Purchase Orders`,
									grad: "from-green-600 to-emerald-500",
									icon: <CreditCard size={18} />,
								},
								{
									label: "Total Paid",
									value: fmt(kpis.totalPaid),
									sub: `Period: ${fmt(kpis.monthlyPayValue)}`,
									grad: "from-teal-500 to-cyan-500",
									icon: <CheckCircle2 size={18} />,
								},
								{
									label: "Outstanding",
									value: fmt(kpis.totalOutstanding),
									sub: `${kpis.pendingPayCount} vendors pending`,
									grad: "from-red-500 to-rose-500",
									icon: <TrendingDown size={18} />,
								},
								{
									label: "Overdue",
									value: kpis.overdueCount,
									sub: "Payments past due",
									grad: "from-orange-500 to-amber-500",
									icon: <AlertTriangle size={18} />,
								},
							].map((s, i) => (
								<div
									key={i}
									className={`bg-gradient-to-br ${s.grad} rounded-xl p-4 text-white shadow-sm`}
								>
									<div className="flex items-start justify-between">
										<div>
											<p className="text-[10px] font-black uppercase tracking-wider text-white/70">
												{s.label}
											</p>
											<p className="text-2xl font-black mt-1">{s.value}</p>
											<p className="text-[10px] text-white/60 mt-1">{s.sub}</p>
										</div>
										<div className="bg-white/15 rounded-lg p-2">{s.icon}</div>
									</div>
								</div>
							))}
						</div>

						<div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
							<Card className="shadow-sm">
								<CardHeader className="pb-2 border-b">
									<CardTitle className="text-sm font-bold">
										Outstanding Aging
									</CardTitle>
								</CardHeader>
								<CardContent className="h-[210px] pt-3">
									<ResponsiveContainer width="100%" height="100%">
										<BarChart data={agingData}>
											<CartesianGrid
												strokeDasharray="3 3"
												vertical={false}
												stroke="#f1f5f9"
											/>
											<XAxis
												dataKey="range"
												tick={{ fontSize: 10, fill: "#94a3b8" }}
												axisLine={false}
												tickLine={false}
											/>
											<YAxis
												tick={{ fontSize: 10, fill: "#94a3b8" }}
												axisLine={false}
												tickLine={false}
												tickFormatter={(v) => fmt(Number(v)).replace("₹", "")}
											/>
											<Tooltip
												formatter={(v: any) => fmt(Number(v))}
												contentStyle={{
													borderRadius: 8,
													border: "none",
													boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
												}}
											/>
											<Bar
												dataKey="amount"
												radius={[5, 5, 0, 0]}
												name="Outstanding"
											>
												{agingData.map((_, i) => (
													<Cell
														key={i}
														fill={
															["#16a34a", "#ca8a04", "#ea580c", "#dc2626"][i]
														}
													/>
												))}
											</Bar>
										</BarChart>
									</ResponsiveContainer>
								</CardContent>
							</Card>

							<Card className="lg:col-span-2 shadow-sm">
								<CardHeader className="pb-2 border-b flex flex-row items-center justify-between">
									<CardTitle className="text-sm font-bold">
										Top Vendors by PO Value
									</CardTitle>
									<Button
										size="sm"
										variant="outline"
										className="h-8 px-3 text-xs font-semibold gap-1.5 !bg-[var(--theme-surface)] !border-blue-200 !text-[var(--theme-link)] hover:!bg-blue-50 hover:!border-blue-400 hover:!text-[var(--theme-link)] focus-visible:ring-blue-400 transition-colors"
										onClick={() => exportCSV(vendorPayments, "vendor-payments")}
									>
										<Download size={14} /> CSV
									</Button>
								</CardHeader>
								<CardContent className="h-[210px] pt-3">
									<ResponsiveContainer width="100%" height="100%">
										<BarChart
											data={topVendors.slice(0, 5)}
											layout="vertical"
											margin={{ right: 16 }}
										>
											<XAxis type="number" hide />
											<YAxis
												dataKey="name"
												type="category"
												width={100}
												tick={{ fontSize: 9, fill: "#64748b" }}
												axisLine={false}
												tickLine={false}
											/>
											<Tooltip
												formatter={(v: any) => fmt(Number(v))}
												contentStyle={{
													borderRadius: 8,
													border: "none",
													boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
												}}
											/>
											<Bar
												dataKey="value"
												fill="#16a34a"
												radius={[0, 5, 5, 0]}
												name="PO Value"
											/>
										</BarChart>
									</ResponsiveContainer>
								</CardContent>
							</Card>
						</div>

						<Card className="shadow-sm">
							<CardHeader className="pb-2 border-b flex flex-row items-center justify-between">
								<CardTitle className="text-sm font-bold">
									Vendor-wise Payment Analysis
								</CardTitle>
								<Button
									size="sm"
									variant="outline"
									className="h-8 px-3 text-xs font-semibold gap-1.5 !bg-[var(--theme-surface)] !border-blue-200 !text-[var(--theme-link)] hover:!bg-blue-50 hover:!border-blue-400 hover:!text-[var(--theme-link)] focus-visible:ring-blue-400 transition-colors"
									onClick={() => exportCSV(vendorPayments, "vendor-payments")}
								>
									<Download size={14} /> Export CSV
								</Button>
							</CardHeader>
							<CardContent className="p-0">
								<div className="max-h-[416px] overflow-auto">
									<table className="w-full min-w-[650px] text-xs border-separate border-spacing-0">
										<thead className="sticky top-0 z-10">
											<tr className="h-8 bg-green-50">
												{[
													"#",
													"Vendor",
													"Total Bill",
													"Paid",
													"Balance",
													"Status",
												].map((h) => (
													<th
														key={h}
														className="text-left px-3 py-1 font-black text-green-800 uppercase tracking-wide whitespace-nowrap"
													>
														{h}
													</th>
												))}
											</tr>
										</thead>
										<tbody>
											{vendorPayments.length === 0 && (
												<tr>
													<td
														colSpan={6}
														className="text-center p-10 text-gray-400"
													>
														No payment data available
													</td>
												</tr>
											)}
											{vendorPayments.map((v, i) => (
												<tr
													key={i}
													className={cn(
														"h-9 hover:bg-blue-50/60 transition-colors [&>td]:border-b [&>td]:whitespace-nowrap",
														i % 2 === 0 ? "bg-white" : "bg-slate-50",
													)}
												>
													<td className="px-3 py-1 text-gray-400 font-mono text-[10px]">
														{i + 1}
													</td>
													<td className="px-3 py-1 font-semibold max-w-[200px] truncate text-gray-800">
														{v.name}
													</td>
													<td className="px-3 py-1 text-right font-medium text-gray-600">
														{fmt(v.totalBill)}
													</td>
													<td className="px-3 py-1 text-right font-semibold text-green-600">
														{fmt(v.paid)}
													</td>
													<td
														className={cn(
															"px-3 py-1 text-right font-black",
															v.outstanding > 0
																? "text-red-600"
																: "text-green-600",
														)}
													>
														{fmt(v.outstanding)}
													</td>
													<td className="px-3 py-1 text-center">
														<span
															className={cn(
																"px-2 py-0.5 rounded-full text-[9px] font-black uppercase",
																v.status === "Paid"
																	? "bg-green-100 text-green-700"
																	: "bg-red-100 text-red-700",
															)}
														>
															{v.status}
														</span>
													</td>
												</tr>
											))}
										</tbody>
										{vendorPayments.length > 0 && (
											<tfoot>
												<tr className="bg-green-50 border-t-2 border-green-200">
													<td
														colSpan={2}
														className="px-3 py-1 font-black text-green-800 text-xs uppercase tracking-wide"
													>
														Total
													</td>
													<td className="px-3 py-1 text-right font-black text-green-800">
														{fmt(
															vendorPayments.reduce(
																(s, v) => s + v.totalBill,
																0,
															),
														)}
													</td>
													<td className="px-3 py-1 text-right font-black text-green-700">
														{fmt(
															vendorPayments.reduce((s, v) => s + v.paid, 0),
														)}
													</td>
													<td className="px-3 py-1 text-right font-black text-red-700">
														{fmt(
															vendorPayments.reduce(
																(s, v) => s + v.outstanding,
																0,
															),
														)}
													</td>
													<td />
												</tr>
											</tfoot>
										)}
									</table>
								</div>
							</CardContent>
						</Card>
					</div>
				)}

				{/* ═══════════════════════════════════════════════════════
                    LIFTING
                ═══════════════════════════════════════════════════════ */}
				{activeSection === "lifting" && (
					<div className="space-y-4">
						<div className="grid grid-cols-2 md:grid-cols-4 gap-3">
							{[
								{
									label: "Total Liftings",
									value: storeIns.length,
									sub: "All time",
									grad: "from-green-600 to-emerald-500",
									icon: <Truck size={18} />,
								},
								{
									label: "Completed",
									value: kpis.liftCompleted,
									sub: `Today: ${kpis.liftToday}`,
									grad: "from-teal-500 to-cyan-500",
									icon: <CheckCircle2 size={18} />,
								},
								{
									label: "Pending",
									value: kpis.liftPending,
									sub: "Awaiting action",
									grad: "from-amber-500 to-orange-500",
									icon: <Clock size={18} />,
								},
								{
									label: "Delayed",
									value: kpis.delayedLifts,
									sub: "Past schedule",
									grad: "from-red-500 to-rose-500",
									icon: <AlertTriangle size={18} />,
								},
							].map((s, i) => (
								<div
									key={i}
									className={`bg-gradient-to-br ${s.grad} rounded-xl p-4 text-white shadow-sm`}
								>
									<div className="flex items-start justify-between">
										<div>
											<p className="text-[10px] font-black uppercase tracking-wider text-white/70">
												{s.label}
											</p>
											<p className="text-3xl font-black mt-1">{s.value}</p>
											<p className="text-[10px] text-white/60 mt-1">{s.sub}</p>
										</div>
										<div className="bg-white/15 rounded-lg p-2">{s.icon}</div>
									</div>
								</div>
							))}
						</div>

						<Card className="shadow-sm">
							<CardHeader className="pb-2 border-b flex flex-row items-center justify-between">
								<CardTitle className="text-sm font-bold flex items-center gap-2">
									<Package size={14} className="text-amber-500" /> Pending
									Liftings — PO Wise
								</CardTitle>
								<Button
									size="sm"
									variant="outline"
									className="h-8 px-3 text-xs font-semibold gap-1.5 !bg-[var(--theme-surface)] !border-blue-200 !text-[var(--theme-link)] hover:!bg-blue-50 hover:!border-blue-400 hover:!text-[var(--theme-link)] focus-visible:ring-blue-400 transition-colors"
									onClick={() =>
										exportCSV(pendingLiftingsList, "pending-liftings")
									}
								>
									<Download size={14} /> CSV
								</Button>
							</CardHeader>
							<CardContent className="p-0">
								<div className="max-h-[416px] overflow-auto">
									<table className="w-full min-w-[650px] text-xs border-separate border-spacing-0">
										<thead className="sticky top-0 z-10">
											<tr className="h-8 bg-amber-50">
												{[
													"#",
													"Indent No.",
													"Vendor",
													"Product",
													"Qty",
													"Planned Date",
												].map((h) => (
													<th
														key={h}
														className="text-left px-3 py-1 font-black text-amber-800 uppercase tracking-wide whitespace-nowrap"
													>
														{h}
													</th>
												))}
											</tr>
										</thead>
										<tbody>
											{pendingLiftingsList.length === 0 && (
												<tr>
													<td
														colSpan={6}
														className="text-center p-10 text-gray-400"
													>
														<CheckCircle2
															size={28}
															className="mx-auto mb-2 text-green-300"
														/>
														No pending liftings
													</td>
												</tr>
											)}
											{pendingLiftingsList.map((l, i) => (
												<tr
													key={i}
													className={cn(
														"h-9 hover:bg-blue-50/60 transition-colors [&>td]:border-b [&>td]:whitespace-nowrap",
														i % 2 === 0 ? "bg-white" : "bg-slate-50",
													)}
												>
													<td className="px-3 py-1 text-gray-400 font-mono text-[10px]">
														{i + 1}
													</td>
													<td className="px-3 py-1 font-bold text-green-700">
														{l.indentNo}
													</td>
													<td className="px-3 py-1 max-w-[160px] truncate text-gray-700">
														{l.vendor}
													</td>
													<td className="px-3 py-1 max-w-[160px] truncate text-gray-600">
														{l.product}
													</td>
													<td className="px-3 py-1 font-semibold text-gray-800">
														{l.qty}
													</td>
													<td className="px-3 py-1 text-gray-600">
														{(() => {
															try {
																return l.planned && l.planned !== "-"
																	? format(new Date(l.planned), "dd MMM yy")
																	: "-";
															} catch {
																return l.planned;
															}
														})()}
													</td>
												</tr>
											))}
										</tbody>
									</table>
								</div>
							</CardContent>
						</Card>

						<Card className="shadow-sm">
							<CardHeader className="pb-2 border-b">
								<CardTitle className="text-sm font-bold flex items-center gap-2">
									<BarChart3 size={14} className="text-green-600" /> Monthly
									Lifting Performance
								</CardTitle>
							</CardHeader>
							<CardContent className="h-[220px] pt-3">
								<ResponsiveContainer width="100%" height="100%">
									<BarChart data={trendData}>
										<CartesianGrid
											strokeDasharray="3 3"
											vertical={false}
											stroke="#f1f5f9"
										/>
										<XAxis
											dataKey="month"
											tick={{ fontSize: 10, fill: "#94a3b8" }}
											axisLine={false}
											tickLine={false}
										/>
										<YAxis
											tick={{ fontSize: 10, fill: "#94a3b8" }}
											axisLine={false}
											tickLine={false}
										/>
										<Tooltip
											contentStyle={{
												borderRadius: 8,
												border: "none",
												boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
											}}
										/>
										<Bar
											dataKey="liftings"
											fill="#16a34a"
											radius={[5, 5, 0, 0]}
											name="Liftings Completed"
										/>
									</BarChart>
								</ResponsiveContainer>
							</CardContent>
						</Card>
					</div>
				)}

				{/* ═══════════════════════════════════════════════════════
                    PENDING WORK
                ═══════════════════════════════════════════════════════ */}
				{activeSection === "pending" && (
					<div className="space-y-4">
						<div className="grid grid-cols-2 md:grid-cols-4 gap-3">
							{[
								{
									label: "Pending Payments",
									value: kpis.pendingPayCount,
									bg: "bg-red-50    border-red-200",
									text: "text-red-700",
									icon: <IndianRupee size={18} />,
								},
								{
									label: "Pending Liftings",
									value: kpis.liftPending,
									bg: "bg-amber-50  border-amber-200",
									text: "text-amber-700",
									icon: <Truck size={18} />,
								},
								{
									label: "Dept Approvals",
									value: kpis.pendingDeptApproval,
									bg: "bg-violet-50 border-violet-200",
									text: "text-violet-700",
									icon: <ClipboardList size={18} />,
								},
								{
									label: "PO Creations",
									value: kpis.pendingPOCreation,
									bg: "bg-blue-50   border-blue-200",
									text: "text-blue-700",
									icon: <FileText size={18} />,
								},
							].map((s, i) => (
								<div
									key={i}
									className={cn("rounded-xl p-4 border shadow-sm", s.bg)}
								>
									<div className="flex items-start justify-between">
										<div>
											<p
												className={cn(
													"text-[10px] font-black uppercase tracking-wider opacity-70",
													s.text,
												)}
											>
												{s.label}
											</p>
											<p className={cn("text-3xl font-black mt-1", s.text)}>
												{s.value}
											</p>
										</div>
										<div className={cn("opacity-30", s.text)}>{s.icon}</div>
									</div>
								</div>
							))}
						</div>

						<Card className="shadow-sm">
							<CardHeader className="pb-2 border-b flex flex-row items-center justify-between">
								<CardTitle className="text-sm font-bold text-red-700 flex items-center gap-2">
									<IndianRupee size={14} /> Pending Payments
								</CardTitle>
								<Button
									size="sm"
									variant="outline"
									className="h-8 px-3 text-xs font-semibold gap-1.5 !bg-[var(--theme-surface)] !border-blue-200 !text-[var(--theme-link)] hover:!bg-blue-50 hover:!border-blue-400 hover:!text-[var(--theme-link)] focus-visible:ring-blue-400 transition-colors"
									onClick={() =>
										exportCSV(pendingPaymentsList, "pending-payments")
									}
								>
									<Download size={14} /> CSV
								</Button>
							</CardHeader>
							<CardContent className="p-0">
								<div className="max-h-[416px] overflow-auto">
									<table className="w-full min-w-[650px] text-xs border-separate border-spacing-0">
										<thead className="sticky top-0 z-10">
											<tr className="h-8 bg-red-50">
												{[
													"#",
													"Vendor",
													"PO No.",
													"Outstanding",
													"Due Date",
													"Status",
												].map((h) => (
													<th
														key={h}
														className="text-left px-3 py-1 font-black text-red-800 uppercase tracking-wide whitespace-nowrap"
													>
														{h}
													</th>
												))}
											</tr>
										</thead>
										<tbody>
											{pendingPaymentsList.length === 0 && (
												<tr>
													<td colSpan={6} className="text-center p-10">
														<CheckCircle2
															size={28}
															className="mx-auto mb-2 text-green-300"
														/>
														<span className="text-gray-400">
															No pending payments — all clear!
														</span>
													</td>
												</tr>
											)}
											{pendingPaymentsList.map((p, i) => (
												<tr
													key={i}
													className={cn(
														"h-9 hover:bg-gray-50 transition-colors [&>td]:border-b [&>td]:whitespace-nowrap",
														i % 2 === 0 ? "bg-white" : "bg-slate-50",
													)}
												>
													<td className="px-3 py-1 text-gray-400 font-mono text-[10px]">
														{i + 1}
													</td>
													<td className="px-3 py-1 font-semibold max-w-[160px] truncate text-gray-800">
														{p.vendor}
													</td>
													<td className="px-3 py-1 text-gray-500 font-mono">
														{p.poNo}
													</td>
													<td className="px-3 py-1 font-black text-red-600">
														{fmt(p.amount)}
													</td>
													<td className="px-3 py-1 text-gray-600">
														{(() => {
															try {
																return p.due !== "-"
																	? format(new Date(p.due), "dd MMM yy")
																	: "-";
															} catch {
																return p.due;
															}
														})()}
													</td>
													<td className="px-3 py-1">
														<span
															className={cn(
																"px-2 py-0.5 rounded-full text-[9px] font-black uppercase",
																p.days > 0
																	? "bg-red-100 text-red-700"
																	: "bg-amber-100 text-amber-700",
															)}
														>
															{p.days > 0
																? `${p.days}d overdue`
																: p.days < 0
																	? `${Math.abs(p.days)}d left`
																	: "Due today"}
														</span>
													</td>
												</tr>
											))}
										</tbody>
									</table>
								</div>
							</CardContent>
						</Card>

						<Card className="shadow-sm">
							<CardHeader className="pb-2 border-b">
								<CardTitle className="text-sm font-bold flex items-center gap-2">
									<Clock size={14} className="text-blue-500" /> Pending Approval
									Stages
								</CardTitle>
							</CardHeader>
							<CardContent className="pt-3">
								<div className="grid grid-cols-2 md:grid-cols-4 gap-3">
									{[
										{
											stage: "Dept. Approval",
											desc: "Awaiting dept head",
											count: kpis.pendingDeptApproval,
											color: "border-violet-200 bg-violet-50 text-violet-700",
										},
										{
											stage: "Vendor Assignment",
											desc: "Rate comparison pending",
											count: kpis.pendingVendorAssign,
											color: "border-indigo-200 bg-indigo-50 text-indigo-700",
										},
										{
											stage: "Tech. Approval",
											desc: "Technical review needed",
											count: kpis.pendingTechApproval,
											color: "border-cyan-200 bg-cyan-50 text-cyan-700",
										},
										{
											stage: "PO Creation",
											desc: "Approved, PO pending",
											count: kpis.pendingPOCreation,
											color: "border-green-200 bg-green-50 text-green-700",
										},
									].map((s, i) => (
										<div
											key={i}
											className={cn("rounded-xl p-4 border shadow-sm", s.color)}
										>
											<p className="text-2xl font-black">{s.count}</p>
											<p className="text-xs font-black mt-1.5">{s.stage}</p>
											<p className="text-[10px] opacity-60 mt-0.5">{s.desc}</p>
										</div>
									))}
								</div>
							</CardContent>
						</Card>
					</div>
				)}

				{/* ═══════════════════════════════════════════════════════
                    ANALYTICS
                ═══════════════════════════════════════════════════════ */}
				{activeSection === "analytics" && (
					<div className="space-y-4">
						<div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
							<Card className="shadow-sm !gap-0 !py-0">
								<CardHeader className="!px-3 !py-2 border-b">
									<CardTitle className="text-sm font-bold">
										Top Vendors by PO Value
									</CardTitle>
								</CardHeader>
								<CardContent className="p-0">
									<div className="max-h-[240px] overflow-y-auto">
										{topVendors.length === 0 && (
											<p className="text-xs text-center text-gray-400 py-6">
												No vendor data
											</p>
										)}
										{topVendors.map((v, i) => (
											<div
												key={i}
												className={cn(
													"flex items-center gap-2 h-10 px-3 border-b border-slate-100 hover:bg-blue-50/60",
													i % 2 === 0 ? "bg-white" : "bg-slate-50",
												)}
											>
												<div className="w-5 h-5 rounded-full bg-green-100 text-green-700 text-[10px] font-black flex items-center justify-center flex-shrink-0 shadow-sm">
													{i + 1}
												</div>
												<div className="flex-1 min-w-0">
													<div className="flex justify-between items-baseline mb-0.5">
														<p className="text-xs font-semibold truncate text-gray-700">
															{v.name}
														</p>
														<p className="text-xs font-black text-emerald-700 ml-2 flex-shrink-0">
															<span className="text-[10px] font-normal text-gray-400 mr-2">
																{v.orders} orders
															</span>
															{fmt(v.value)}
														</p>
													</div>
													<div className="h-1 bg-gray-100 rounded-full overflow-hidden">
														<div
															className="h-full bg-gradient-to-r from-green-500 to-emerald-400 rounded-full transition-all"
															style={{
																width: `${topVendors[0].value > 0 ? (v.value / topVendors[0].value) * 100 : 0}%`,
															}}
														/>
													</div>
												</div>
											</div>
										))}
									</div>
								</CardContent>
							</Card>

							<Card className="shadow-sm !gap-0 !py-0">
								<CardHeader className="!px-3 !py-2 border-b">
									<CardTitle className="text-sm font-bold">
										Monthly Trend — PO vs Payments
									</CardTitle>
								</CardHeader>
								<CardContent className="!h-[240px] !px-3 !py-2">
									<ResponsiveContainer width="100%" height="100%">
										<BarChart data={trendData}>
											<CartesianGrid
												strokeDasharray="3 3"
												vertical={false}
												stroke="#f1f5f9"
											/>
											<XAxis
												dataKey="month"
												tick={{ fontSize: 9, fill: "#94a3b8" }}
												axisLine={false}
												tickLine={false}
											/>
											<YAxis
												tick={{ fontSize: 9, fill: "#94a3b8" }}
												axisLine={false}
												tickLine={false}
												tickFormatter={(v) =>
													v >= 100000 ? `${(v / 100000).toFixed(0)}L` : `${v}`
												}
											/>
											<Tooltip
												formatter={(v: any) => fmt(Number(v))}
												contentStyle={{
													borderRadius: 8,
													border: "none",
													boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
												}}
											/>
											<Bar
												dataKey="poValue"
												fill="#16a34a"
												radius={[4, 4, 0, 0]}
												name="PO Value"
											/>
											<Bar
												dataKey="payments"
												fill="#3b82f6"
												radius={[4, 4, 0, 0]}
												name="Payments"
											/>
										</BarChart>
									</ResponsiveContainer>
								</CardContent>
							</Card>
						</div>

						<div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
							<Card className="shadow-sm">
								<CardHeader className="pb-2 border-b">
									<CardTitle className="text-sm font-bold">
										Department Distribution
									</CardTitle>
								</CardHeader>
								<CardContent className="h-[220px] pt-3">
									<ResponsiveContainer width="100%" height="100%">
										<BarChart data={deptData}>
											<CartesianGrid
												strokeDasharray="3 3"
												vertical={false}
												stroke="#f1f5f9"
											/>
											<XAxis
												dataKey="name"
												tick={{ fontSize: 9, fill: "#94a3b8" }}
												axisLine={false}
												tickLine={false}
											/>
											<YAxis
												tick={{ fontSize: 9, fill: "#94a3b8" }}
												axisLine={false}
												tickLine={false}
											/>
											<Tooltip
												contentStyle={{
													borderRadius: 8,
													border: "none",
													boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
												}}
											/>
											<Bar dataKey="value" radius={[5, 5, 0, 0]} name="Indents">
												{deptData.map((_, i) => (
													<Cell
														key={i}
														fill={GREEN_PALETTE[i % GREEN_PALETTE.length]}
													/>
												))}
											</Bar>
										</BarChart>
									</ResponsiveContainer>
								</CardContent>
							</Card>

							<Card className="shadow-sm">
								<CardHeader className="pb-2 border-b">
									<CardTitle className="text-sm font-bold">
										Payment Status Overview
									</CardTitle>
								</CardHeader>
								<CardContent className="flex items-center gap-4 p-3 h-[220px]">
									<div className="relative w-[42%] min-w-0 h-full">
										<ResponsiveContainer width="100%" height="100%">
											<PieChart>
												<Pie
													data={[
														{
															name: "Paid",
															value: vendorPayments.filter(
																(v) => v.status === "Paid",
															).length,
														},
														{
															name: "Pending",
															value: vendorPayments.filter(
																(v) => v.status !== "Paid",
															).length,
														},
													]}
													cx="50%"
													cy="50%"
													innerRadius={52}
													outerRadius={74}
													paddingAngle={4}
													dataKey="value"
												>
													<Cell fill="#16a34a" />
													<Cell fill="#ef4444" />
												</Pie>
												<Tooltip
													contentStyle={{
														borderRadius: 8,
														border: "none",
														boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
													}}
												/>
											</PieChart>
										</ResponsiveContainer>
										<div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
											<span className="text-xl font-bold text-slate-800">
												{vendorPayments.length}
											</span>
											<span className="text-[10px] text-slate-500">
												Total Payments
											</span>
										</div>
									</div>
									<div className="flex-1 min-w-0 space-y-4">
										{[
											{
												name: "Paid",
												count: vendorPayments.filter((v) => v.status === "Paid")
													.length,
												color: "var(--theme-success, #16a34a)",
											},
											{
												name: "Pending",
												count: vendorPayments.filter((v) => v.status !== "Paid")
													.length,
												color: "var(--theme-danger, #ef4444)",
											},
										].map((item) => {
											const percent = vendorPayments.length
												? (item.count / vendorPayments.length) * 100
												: 0;
											return (
												<div key={item.name} className="space-y-1.5">
													<div className="flex items-center gap-2 text-xs text-slate-700">
														<span
															className="h-2 w-2 rounded-full shrink-0"
															style={{ backgroundColor: item.color }}
														/>
														<span className="font-medium">{item.name}</span>
														<span className="ml-auto text-slate-500">
															{percent.toFixed(1)}%
														</span>
														<span className="font-bold tabular-nums">
															{item.count}
														</span>
													</div>
													<div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
														<div
															className="h-full rounded-full"
															style={{
																width: `${percent}%`,
																backgroundColor: item.color,
															}}
														/>
													</div>
												</div>
											);
										})}
									</div>
								</CardContent>
							</Card>
						</div>
					</div>
				)}
			</div>
			<footer className="h-10 shrink-0 select-none border-t border-slate-200 bg-white text-xs text-slate-500 [font-family:Calibri,sans-serif] flex items-center justify-center">
				<span><a href="https://github.com/G1thub-05" target="_blank" rel="noopener noreferrer" className="cursor-pointer hover:underline transition-colors" data-rfs-copyright="">© 2026 Mr. Digeshwar. All Rights Reserved.</a></span>
			</footer>
		</div>
	);
}
