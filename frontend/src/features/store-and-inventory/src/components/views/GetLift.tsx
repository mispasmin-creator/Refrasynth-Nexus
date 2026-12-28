import { permissionColumns } from "@/components/ui/permission-columns";
import {
	flexRender,
	getCoreRowModel,
	useReactTable,
	type ColumnDef,
	type Row,
} from "@tanstack/react-table";
import { useEffect, useState, useMemo, useRef } from "react";

import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { supabase } from "@/lib/supabase";
import {
	Dialog,
	DialogContent,
	DialogTitle,
	DialogTrigger,
	DialogHeader,
	DialogFooter,
} from "../ui/dialog";
import { z } from "zod";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "../ui/form";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "../ui/select";
import { Input } from "../ui/input";
import { PuffLoader as Loader } from "react-spinners";
// import { toast } from "sonner";
import { toast } from "react-toastify";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import {
	Search,
	ListFilter,
	ChevronDown,
	ChevronUp,
	Pencil,
	ShoppingCart,
	X,
	Truck,
	AlertTriangle,
	CheckCircle2,
	TrendingUp,
	Package,
	Users,
	Download,
	Calendar,
	AlertCircle,
	Activity,
	BarChart2,
	RefreshCw,
	Clock,
	FileText,
	Building,
	IndianRupee,
	Route,
} from "lucide-react";
import { canStoreAct, useAuth } from "@/context/AuthContext";

import { formatDate, formatDateTime, parseCustomDate } from "@/lib/utils";
import {
	BarChart,
	Bar,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	Legend,
	PieChart,
	Pie,
	Cell,
	AreaChart,
	Area,
	ResponsiveContainer,
} from "recharts-store";
import {
	fetchIndentRecords,
	fetchStoreInRecords,
	fetchVendorOptions,
	insertStoreInRecord,
	updateCancelQuantity,
	updateActual5Timestamp,
	updateLiftingStatus,
	type GetLiftIndentRecord,
	type GetLiftStoreInRecord,
} from "@/services/getLiftService";
import {
	fetchStoreInRecords as fetchStoreInServiceRecords,
	updateStoreInReceiving,
	uploadProductPhoto,
	uploadBillCopy,
	type StoreInRecord,
} from "@/services/storeInService";
import { differenceInDays, format, isThisMonth } from "date-fns";

// ── Types ──────────────────────────────────────────────────────────────
type LiftStatus =
	| "completed"
	| "overdue"
	| "today"
	| "this_week"
	| "partial"
	| "pending";

interface ProcessedRecord {
	indentNumber: string;
	firmNameMatch: string;
	vendorName: string;
	poNumber: string;
	poDate: string;
	deliveryDate: string;
	plannedDate: string;
	actualDate: string;
	productName: string;
	orderedQty: number;
	liftedQty: number;
	remainingQty: number;
	uom: string;
	approvedRate: string;
	liftingStatus: string;
	status: LiftStatus;
	daysRemaining: number;
	completionPct: number;
	department: string;
	areaOfUse: string;
	rawIndent: GetLiftIndentRecord;
	storeIns: GetLiftStoreInRecord[];
	createdAt: string;
	lastLiftDate: string;
	expectedDate: string;
}

interface AuthUser {
	firmNameMatch?: string;
	receiveItemAction?: boolean;
	ordersView?: boolean;
	receiveItemView?: boolean;
	storeIn?: boolean;
	administrate?: boolean;
}

// ── Helpers ────────────────────────────────────────────────────────────
function safeParseDate(val: string | null | undefined): Date | null {
	if (!val) return null;
	try {
		const d = new Date(val);
		return isNaN(d.getTime()) ? null : d;
	} catch {
		return null;
	}
}

function getStatus(rec: {
	plannedDate: string;
	liftingStatus: string;
	liftedQty: number;
	remainingQty: number;
}): LiftStatus {
	if (rec.liftingStatus === "Complete") return "completed";
	const d = safeParseDate(rec.plannedDate);
	if (!d) return rec.liftedQty > 0 ? "partial" : "pending";
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	d.setHours(0, 0, 0, 0);
	if (d < today) return "overdue";
	if (d.getTime() === today.getTime()) return "today";
	if (differenceInDays(d, today) <= 7) return "this_week";
	if (rec.liftedQty > 0 && rec.remainingQty > 0) return "partial";
	return "pending";
}

function rowBg(status: LiftStatus) {
	const m: Record<LiftStatus, string> = {
		overdue: "bg-red-50 border-l-4 border-l-red-500",
		today: "bg-orange-50 border-l-4 border-l-orange-500",
		this_week: "bg-yellow-50 border-l-4 border-l-yellow-400",
		completed: "bg-green-50 border-l-4 border-l-green-500",
		partial: "bg-blue-50 border-l-4 border-l-blue-500",
		pending: "",
	};
	return m[status];
}

function StatusBadge({ status }: { status: LiftStatus }) {
	const m: Record<LiftStatus, { label: string; cls: string }> = {
		overdue: {
			label: "Overdue",
			cls: "bg-red-100 text-red-700 border border-red-200",
		},
		today: {
			label: "Due Today",
			cls: "bg-orange-100 text-orange-700 border border-orange-200",
		},
		this_week: {
			label: "This Week",
			cls: "bg-yellow-100 text-yellow-700 border border-yellow-200",
		},
		completed: {
			label: "Completed",
			cls: "bg-green-100 text-green-700 border border-green-200",
		},
		partial: {
			label: "Partial",
			cls: "bg-blue-100 text-blue-700 border border-blue-200",
		},
		pending: {
			label: "Pending",
			cls: "bg-gray-100 text-gray-600 border border-gray-200",
		},
	};
	const s = m[status];
	return (
		<span
			className={`px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${s.cls}`}
		>
			{s.label}
		</span>
	);
}

function exportCSV(data: ProcessedRecord[], name: string) {
	const hdr = [
		"PO Number",
		"Vendor",
		"Product",
		"Ordered Qty",
		"Lifted Qty",
		"Remaining Qty",
		"UOM",
		"Planned Date",
		"Expected Date",
		"Days Remaining",
		"Status",
		"Completion %",
	];
	const rows = data.map((r) => [
		r.poNumber,
		r.vendorName,
		r.productName,
		r.orderedQty,
		r.liftedQty,
		r.remainingQty,
		r.uom,
		r.plannedDate,
		r.expectedDate,
		r.daysRemaining,
		r.status,
		r.completionPct.toFixed(1),
	]);
	const csv = [hdr, ...rows]
		.map((r) => r.map((v) => `"${v}"`).join(","))
		.join("\n");
	const a = document.createElement("a");
	a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
	a.download = `${name}.csv`;
	a.click();
}

const PIE_COLORS = [
	"#16a34a",
	"#ef4444",
	"#f59e0b",
	"#eab308",
	"#3b82f6",
	"#6b7280",
];

// ── KPI Card ───────────────────────────────────────────────────────────
function KpiCard({
	title,
	value,
	icon: Icon,
	color,
	onClick,
	active,
}: {
	title: string;
	value: number | string;
	icon: React.ElementType;
	color: string;
	onClick?: () => void;
	active?: boolean;
}) {
	const content = (
		<>
			<div className="flex items-center justify-between gap-2 text-xs text-slate-500">
				<span>{title}</span>
				<Icon size={16} style={{ color }} />
			</div>
			<div className="text-xl font-semibold tabular-nums" style={{ color }}>
				{value}
			</div>
		</>
	);
	const cls = `flex min-w-0 flex-col gap-1 rounded-lg border bg-white p-2.5 text-left ${active ? "border-[#0866DC]" : "border-[var(--theme-border,#D5E3F5)]"}`;
	return onClick ? (
		<button type="button" className={cls} onClick={onClick}>
			{content}
		</button>
	) : (
		<div className={cls}>{content}</div>
	);
}

const money = (n: number) =>
	Number(n || 0).toLocaleString("en-IN", {
		style: "currency",
		currency: "INR",
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});
const csvCell = (v: unknown) => {
	let t = String(v ?? "");
	if (typeof v === "string" && /^\s*[=+\-@]/.test(t)) t = "'" + t;
	return '"' + t.replace(/"/g, '""') + '"';
};
function ProductList({
	products,
	items,
}: {
	products: string[];
	items?: any[];
}) {
	const [open, setOpen] = useState(false);
	if (!products.length) return <span>—</span>;
	if (products.length === 1) return <span className="block truncate" title={products[0]}>{products[0]}</span>;
	return (
		<div>
			<button
				type="button"
				aria-expanded={open}
				className="lift-small lift-outline"
				onClick={() => setOpen(!open)}
			>
				{products.length} Items{" "}
				{open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
			</button>
			{open && (
				<div className="my-1 grid gap-1">
					{products.map((product, i) => (
						<div
							key={i}
							title={product}
 className="truncate rounded border border-[var(--theme-border,#D5E3F5)] bg-white px-2 py-1 text-xs"
						>
							{items?.[i]?.indentNumber || items?.[i]?.indentNo || ""} {product}{" "}
							{items?.[i]?.pendingPoQty != null
								? ` · ${items[i].pendingPoQty} ${items[i].uom || ""}`
								: ""}
						</div>
					))}
				</div>
			)}
		</div>
	);
}
function CompactTable<T>({
	data,
	columns,
	loading,
	total,
}: {
	data: T[];
	columns: ColumnDef<T>[];
	loading: boolean;
	total: number;
}) {
	const table = useReactTable({
		data,
		columns,
		getCoreRowModel: getCoreRowModel(),
	});
	return (
		<div className="lift-table-wrap rounded-lg border border-[var(--theme-border,#D5E3F5)] bg-white">
			<div
				className="lift-scroll"
				style={{ maxHeight: data.length > 8 ? 32 + 8 * 30 : undefined }}
			>
				<table className="lift-table">
					<thead>
						{table.getHeaderGroups().map((g) => (
							<tr key={g.id}>
								{g.headers.map((h) => (
									<th
										key={h.id}
 data-product-column={h.column.id === "products" ? "true" : undefined}
										className={
											["Action", "Edit"].includes(
												String(h.column.columnDef.header),
											)
												? "lift-sticky"
												: ""
										}
									>
										{flexRender(h.column.columnDef.header, h.getContext())}
									</th>
								))}
							</tr>
						))}
					</thead>
					<tbody>
						{table.getRowModel().rows.map((row) => (
							<tr key={row.id}>
								{row.getVisibleCells().map((c) => (
									<td
										key={c.id}
 data-product-column={c.column.id === "products" ? "true" : undefined}
										className={
											["Action", "Edit"].includes(
												String(c.column.columnDef.header),
											)
												? "lift-sticky"
												: ""
										}
									>
										{c.column.id === "products" ? <div className="lift-product-cell">{flexRender(c.column.columnDef.cell, c.getContext())}</div> : flexRender(c.column.columnDef.cell, c.getContext())}
									</td>
								))}
							</tr>
						))}
						{!data.length && (
							<tr>
								<td
									colSpan={columns.length}
									className="!h-[100px] text-center text-slate-500"
								>
									{loading ? "Loading records…" : "No records found"}
								</td>
							</tr>
						)}
					</tbody>
				</table>
			</div>
			<div className="border-t border-[var(--theme-border,#D5E3F5)] px-3 py-2 text-xs text-slate-500">
				{data.length} out of {total} records{loading ? " · Loading…" : ""}
			</div>
		</div>
	);
}

// ── Main Component ─────────────────────────────────────────────────────
interface GetPurchaseData {
	indentNo: string;
	firmNameMatch: string;
	vendorName: string;
	poNumber: string;
	poDate: string;
	deliveryDate: string;
	product?: string;
	quantity?: number;
	pendingLiftQty?: number;
	receivedQty?: number;
	pendingPoQty?: number;
	plannedDate?: string;
	approvedRate?: string;
	timestamp?: string;
	department?: string;
	areaOfUse?: string;
	approvedVendorName?: string;
	liftingStatus?: string;
	products?: string[];
	indentNumbers?: string[];
	expectedDate?: string;
	originalItems?: any[];
	poCopy?: string;
}

interface HistoryData {
	indentNo: string;
	firmNameMatch: string;
	vendorName: string;
	poNumber: string;
	poDate: string;
	deliveryDate: string;
	product?: string;
	photoOfBill?: string;
	quantity?: number;
	pendingLiftQty?: number;
	receivedQty?: number;
	pendingPoQty?: number;
	timestamp?: string;
	department?: string;
	areaOfUse?: string;
	approvedVendorName?: string;
	liftingStatus?: string;
	products?: string[];
	indentNumbers?: string[];
	originalItems?: any[];
	liftNumber: string;
	qty?: number;
	billNo?: string;
	billStatus?: string;
	typeOfBill?: string;
	billAmount?: number;
	transportationInclude?: string;
	transporterName?: string;
	vehicleNo?: string;
	driverName?: string;
	driverMobileNo?: string;
	amount?: number;
	billRemark?: string;
	approvedRate?: string;
	taxValue?: number;
	withTax?: string;
	poCopy?: string;
}

interface SIPendingData {
	liftNumber: string;
	indentNo: string;
	billNo: string;
	vendorName: string;
	productName: string;
	qty: number;
	typeOfBill: string;
	billAmount: number;
	paymentType: string;
	advanceAmountIfAny: number;
	photoOfBill: string;
	transportationInclude: string;
	transporterName: string;
	amount: number;
	poDate: string;
	poNumber: string;
	vendor: string;
	indentNumber: string;
	product: string;
	uom: string;
	poCopy: string;
	billStatus: string;
	leadTimeToLiftMaterial: number;
	discountAmount: number;
	firmNameMatch: string;
	planned6Date: string;
	timestamp: string;
	priceAsPerPo: number;
	remark: string;
	products: string[];
	indentNumbers: string[];
	originalItems: any[];
}

interface SIHistoryData {
	liftNumber: string;
	indentNo: string;
	billNo: string;
	vendorName: string;
	productName: string;
	qty: number;
	typeOfBill: string;
	billAmount: number;
	paymentType: string;
	advanceAmountIfAny: number;
	photoOfBill: string;
	transportationInclude: string;
	transporterName: string;
	amount: number;
	billStatus: string;
	photoOfProduct: string;
	unitOfMeasurement: string;
	damageOrder: string;
	quantityAsPerBill: string;
	priceAsPerPoCheck: string;
	priceAsPerPo: number;
	remark: string;
	poDate: string;
	poNumber: string;
	receiveStatus: string;
	vendor: string;
	product: string;
	orderQuantity: number;
	receivedDate: string;
	timestamp: string;
	leadTimeToLiftMaterial: number;
	discountAmount: number;
	firmNameMatch: string;
	planned6Date: string;
}

export default function GetPurchase() {
	const { user } = useAuth() as { user: AuthUser };
	// Admin page grants 'Lifting' (ordersView) and 'Store In' (storeIn); receiveItem* are legacy keys.
	const canUpdateReceipt = canStoreAct("pending");
	const canEditHistory = canStoreAct("history");

	// ── Existing state ──────────────────────────────────────────────────
	const [selectedIndent, setSelectedIndent] = useState<GetPurchaseData | null>(
		null,
	);
	const [selectedHistory, setSelectedHistory] = useState<HistoryData | null>(
		null,
	);
	const [historyData, setHistoryData] = useState<HistoryData[]>([]);
	const [tableData, setTableData] = useState<GetPurchaseData[]>([]);
	const [openDialog, setOpenDialog] = useState(false);
	const [vendorOptions, setVendorOptions] = useState<string[]>([]);
	const [showCancelQty, setShowCancelQty] = useState(false);
	const [cancelQtyValue, setCancelQtyValue] = useState("");
	const [loading, setLoading] = useState(false);
	const [indentRecords, setIndentRecords] = useState<GetLiftIndentRecord[]>([]);
	const [storeInRecords, setStoreInRecords] = useState<GetLiftStoreInRecord[]>(
		[],
	);

	// ── StoreIn (Material Receipt) state ───────────────────────────────
	const [siServiceRecords, setSiServiceRecords] = useState<StoreInRecord[]>([]);
	const [siPendingData, setSiPendingData] = useState<SIPendingData[]>([]);
	const [siHistoryData, setSiHistoryData] = useState<SIHistoryData[]>([]);
	const [selectedSI, setSelectedSI] = useState<SIPendingData | null>(null);
	const [openSIDialog, setOpenSIDialog] = useState(false);
	const [siActiveItemIndex, setSiActiveItemIndex] = useState(0);

	// ── Data fetch ──────────────────────────────────────────────────────
	const fetchAllData = async () => {
		setLoading(true);
		try {
			const [vendors, indents, storeIns, siSvc] = await Promise.all([
				fetchVendorOptions(),
				fetchIndentRecords(),
				fetchStoreInRecords(),
				fetchStoreInServiceRecords(),
			]);
			setVendorOptions(vendors);
			setIndentRecords(indents);
			setStoreInRecords(storeIns);
			setSiServiceRecords(siSvc);
		} catch {
			toast.error("Failed to load data");
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		fetchAllData();
	}, []);

	// ── Process ALL records into unified flat list ──────────────────────
	const processedRecords = useMemo<ProcessedRecord[]>(() => {
		const filtered = indentRecords.filter(
			(r) =>
				user?.firmNameMatch?.toLowerCase() === "all" ||
				r.firmNameMatch === user?.firmNameMatch,
		);
		return filtered.map((r) => {
			const relatedStoreIns = storeInRecords.filter(
				(s) =>
					s.indentNo === r.indentNumber?.toString() &&
					s.firmNameMatch === r.firmNameMatch,
			);
			const liftedQty =
				(Number(r.receivedQuantity) || 0) +
				relatedStoreIns.reduce((s, x) => s + (Number(x.qty) || 0), 0);
			const orderedQty = Number(r.approvedQuantity) || Number(r.quantity) || 0;
			const remainingQty = Math.max(0, orderedQty - liftedQty);
			const completionPct =
				orderedQty > 0 ? Math.min(100, (liftedQty / orderedQty) * 100) : 0;
			const plannedDate = r.planned5 || "";
			const d = safeParseDate(plannedDate);
			const today = new Date();
			today.setHours(0, 0, 0, 0);
			const daysRemaining = d ? differenceInDays(d, today) : 0;
			const rec = {
				plannedDate,
				liftingStatus: r.liftingStatus || "",
				liftedQty,
				remainingQty,
			};
			const status = getStatus(rec);
			const lastLiftDate = relatedStoreIns.length
				? relatedStoreIns.sort((a, b) =>
						b.timestamp.localeCompare(a.timestamp),
					)[0].timestamp
				: "";
			return {
				indentNumber: r.indentNumber || "",
				firmNameMatch: r.firmNameMatch || "",
				vendorName: r.approvedVendorName || "",
				poNumber: r.poNumber || "",
				poDate: r.actual4 ? formatDate(parseCustomDate(r.actual4)) : "",
				deliveryDate: r.deliveryDate
					? formatDate(parseCustomDate(r.deliveryDate))
					: "",
				plannedDate,
				actualDate: r.actual5 || "",
				productName: r.productName || "",
				orderedQty,
				liftedQty,
				remainingQty,
				uom: r.uom || "",
				approvedRate: r.approvedRate || "",
				liftingStatus: r.liftingStatus || "",
				status,
				daysRemaining,
				completionPct,
				department: r.department || "",
				areaOfUse: r.areaOfUse || "",
				rawIndent: r,
				storeIns: relatedStoreIns,
				createdAt: r.timestamp || "",
				lastLiftDate,
				expectedDate: r.expectedDate
					? formatDate(parseCustomDate(r.expectedDate))
					: "",
			} as ProcessedRecord;
		});
	}, [indentRecords, storeInRecords, user?.firmNameMatch]);

	// ── KPIs ────────────────────────────────────────────────────────────
	const kpis = useMemo(() => {
		const today = new Date();
		return {
			totalPOs: new Set(processedRecords.map((r) => r.poNumber)).size,
			totalPlanned: processedRecords.filter((r) => r.plannedDate).length,
			totalCompleted: processedRecords.filter((r) => r.status === "completed")
				.length,
			totalPending: processedRecords.filter((r) => r.status !== "completed")
				.length,
			overdue: processedRecords.filter((r) => r.status === "overdue").length,
			todayCount: processedRecords.filter((r) => r.status === "today").length,
			thisWeek: processedRecords.filter((r) => r.status === "this_week").length,
			thisMonth: processedRecords.filter((r) => {
				const d = safeParseDate(r.plannedDate);
				return d && isThisMonth(d) && r.status !== "completed";
			}).length,
			totalQtyOrdered: processedRecords.reduce((s, r) => s + r.orderedQty, 0),
			totalQtyLifted: processedRecords.reduce((s, r) => s + r.liftedQty, 0),
			remainingQty: processedRecords.reduce((s, r) => s + r.remainingQty, 0),
		};
	}, [processedRecords]);

	// ── Unique vendors for KPI ──────────────────────────────────────────
	const uniqueVendors = useMemo(
		() => [
			...new Set(processedRecords.map((r) => r.vendorName).filter(Boolean)),
		],
		[processedRecords],
	);

	// ── Existing pending/history processing (for action modal) ──────────
	useEffect(() => {
		const filteredByFirm = indentRecords.filter(
			(sheet) =>
				user?.firmNameMatch?.toLowerCase() === "all" ||
				sheet.firmNameMatch === user?.firmNameMatch,
		);
		const processedData = filteredByFirm
			.map((sheet) => {
				const receivedQty =
					(Number(sheet.receivedQuantity) || 0) +
					storeInRecords
						.filter(
							(store) =>
								store.indentNo === sheet.indentNumber?.toString() &&
								store.firmNameMatch === sheet.firmNameMatch,
						)
						.reduce((sum, store) => sum + (Number(store.qty) || 0), 0);
				const approvedQtySafe =
					Number(sheet.approvedQuantity) || Number(sheet.quantity) || 0;
				const pendingPoQty = approvedQtySafe - receivedQty;
				return { ...sheet, pendingPoQty, receivedQty };
			})
			.filter((item) => {
				const hasPlanned5 =
					item.planned5 && item.planned5.toString().trim() !== "";
				const hasActual5 =
					item.actual5 && item.actual5.toString().trim() !== "";
				const isPending =
					item.liftingStatus === "Pending" ||
					item.liftingStatus === "" ||
					item.liftingStatus === null;
				return isPending && hasPlanned5 && !hasActual5 && item.pendingPoQty > 0;
			});
		const groupedMap = new Map<string, any>();
		processedData.forEach((item) => {
			const key = item.poNumber || `NO_PO_${item.indentNumber}`;
			if (!groupedMap.has(key)) {
				groupedMap.set(key, {
					indentNo: item.indentNumber?.toString() || "",
					firmNameMatch: item.firmNameMatch || "",
					vendorName: item.approvedVendorName || "",
					poNumber: item.poNumber || "",
					poDate: item.actual4 ? formatDate(parseCustomDate(item.actual4)) : "",
					deliveryDate: item.deliveryDate
						? formatDate(parseCustomDate(item.deliveryDate))
						: "",
					plannedDate: item.planned5
						? formatDate(parseCustomDate(item.planned5))
						: "Not Set",
					product: item.productName || "",
					quantity: 0,
					pendingLiftQty: 0,
					receivedQty: 0,
					pendingPoQty: 0,
					approvedRate: item.approvedRate || "",
					timestamp: item.timestamp || "",
					department: item.department || "",
					areaOfUse: item.areaOfUse || "",
					approvedVendorName: item.approvedVendorName || "",
					liftingStatus: item.liftingStatus || "",
					indentNumbers: [],
					products: [],
					expectedDate: item.expectedDate
						? formatDate(parseCustomDate(item.expectedDate))
						: "",
					rawExpectedDate: item.expectedDate || null,
					originalItems: [],
					poCopy: item.poCopy || "",
				});
			}
			const group = groupedMap.get(key);
			group.quantity += Number(item.approvedQuantity) || 0;
			group.pendingLiftQty += item.pendingPoQty;
			group.receivedQty += item.receivedQty;
			group.pendingPoQty += item.pendingPoQty;
			group.indentNumbers.push(item.indentNumber);
			group.products.push(item.productName);
			group.originalItems.push(item);
		});
		const sorted = Array.from(groupedMap.values()).sort((a, b) => {
			const dA = a.rawExpectedDate
				? parseCustomDate(a.rawExpectedDate).getTime()
				: Infinity;
			const dB = b.rawExpectedDate
				? parseCustomDate(b.rawExpectedDate).getTime()
				: Infinity;
			return dA - dB;
		});
		setTableData(sorted);
	}, [indentRecords, storeInRecords, user?.firmNameMatch]);

	useEffect(() => {
		const filteredByFirm = indentRecords.filter(
			(sheet) =>
				user?.firmNameMatch?.toLowerCase() === "all" ||
				sheet.firmNameMatch === user?.firmNameMatch,
		);
		const completedIndents = filteredByFirm.filter(
			(sheet) => sheet.planned5 && sheet.planned5.toString().trim() !== "",
		);
		const indentDataMap = new Map(
			completedIndents.map((sheet) => [
				`${sheet.indentNumber?.toString() || ""}_${sheet.firmNameMatch || ""}`,
				{
					poNumber: sheet.poNumber || "",
					poDate: sheet.actual4
						? formatDate(parseCustomDate(sheet.actual4))
						: "",
					deliveryDate: sheet.deliveryDate
						? formatDate(parseCustomDate(sheet.deliveryDate))
						: "",
					approvedVendorName: sheet.approvedVendorName || "",
					productName: sheet.productName || "",
					approvedQuantity: sheet.quantity || 0,
					pendingLiftQty: sheet.pendingQty || 0,
					firmNameMatch: sheet.firmNameMatch || "",
				},
			]),
		);
		const filteredStoreIn = storeInRecords.filter(
			(sheet) =>
				user?.firmNameMatch?.toLowerCase() === "all" ||
				sheet.firmNameMatch === user?.firmNameMatch,
		);
		setHistoryData(
			filteredStoreIn
				.filter((sheet) =>
					indentDataMap.has(
						`${sheet.indentNo || ""}_${sheet.firmNameMatch || ""}`,
					),
				)
				.map((sheet) => {
					const indentData = indentDataMap.get(
						`${sheet.indentNo || ""}_${sheet.firmNameMatch || ""}`,
					)!;
					const indentRecord = completedIndents.find(
						(i) =>
							i.indentNumber?.toString() === sheet.indentNo &&
							i.firmNameMatch === sheet.firmNameMatch,
					);
					const approvedQty = Number(indentRecord?.approvedQuantity) || 0;
					const receivedQty =
						(Number(indentRecord?.receivedQuantity) || 0) +
						filteredStoreIn
							.filter(
								(s) =>
									s.indentNo === sheet.indentNo &&
									s.firmNameMatch === sheet.firmNameMatch,
							)
							.reduce((sum, s) => sum + (Number(s.qty) || 0), 0);
					const pendingLift = approvedQty - receivedQty;
					return {
						liftNumber: sheet.liftNumber || "",
						indentNo: sheet.indentNo || "",
						firmNameMatch:
							indentData.firmNameMatch || sheet.firmNameMatch || "",
						vendorName: indentData.approvedVendorName || sheet.vendorName || "",
						poNumber: indentData.poNumber,
						poDate: indentData.poDate,
						deliveryDate: indentData.deliveryDate,
						product: indentData.productName,
						quantity: approvedQty,
						pendingLiftQty: pendingLift,
						receivedQty,
						pendingPoQty: Math.max(0, pendingLift),
						photoOfBill: sheet.photoOfBill || "",
						timestamp: sheet.timestamp || "",
						department: indentRecord?.department || "",
						areaOfUse: indentRecord?.areaOfUse || "",
						approvedVendorName: indentRecord?.approvedVendorName || "",
						liftingStatus: indentRecord?.liftingStatus || "",
						qty: sheet.qty || 0,
						billNo: sheet.billNo || "",
						billStatus: sheet.billStatus || "",
						typeOfBill: sheet.typeOfBill || "",
						billAmount: sheet.billAmount || 0,
						transportationInclude: sheet.transportationInclude || "",
						transporterName: sheet.transporterName || "",
						vehicleNo: sheet.vehicleNo || "",
						driverName: sheet.driverName || "",
						driverMobileNo: sheet.driverMobileNo || "",
						amount: sheet.amount || 0,
						billRemark: sheet.billRemark || "",
						approvedRate: indentRecord?.approvedRate || "",
						taxValue: indentRecord?.taxValue || 0,
						withTax: indentRecord?.withTax || "No",
						poCopy: indentRecord?.poCopy || "",
					};
				})
				.sort((a, b) => b.indentNo.localeCompare(a.indentNo)),
		);
	}, [storeInRecords, indentRecords, user?.firmNameMatch]);

	// ── StoreIn pending processing ──────────────────────────────────────
	useEffect(() => {
		const filteredByFirm = siServiceRecords.filter(
			(item) =>
				user?.firmNameMatch?.toLowerCase() === "all" ||
				item.firmNameMatch === user?.firmNameMatch,
		);
		const latestRecords: StoreInRecord[] = [];
		const seen = new Set<string>();
		for (const item of filteredByFirm) {
			const key = `${item.indentNo}-${item.productName}`;
			if (!seen.has(key)) {
				seen.add(key);
				latestRecords.push(item);
			}
		}
		const pendingItems = latestRecords.filter(
			(i) => i.planned6 !== "" && i.actual6 === "",
		);
		const groupedMap = new Map<string, SIPendingData>();
		pendingItems.forEach((i) => {
			const billNo = String(i.billNo || "");
			const key = `${i.vendorName}-${billNo}`;
			if (!groupedMap.has(key)) {
				groupedMap.set(key, {
					liftNumber: i.liftNumber || "",
					indentNo: i.indentNo || "",
					billNo,
					vendorName: i.vendorName || "",
					productName: i.productName || "",
					qty: 0,
					typeOfBill: i.typeOfBill || "",
					billAmount: i.billAmount || 0,
					amount: i.amount || 0,
					paymentType: i.paymentType || "",
					advanceAmountIfAny: Number(i.advanceAmountIfAny) || 0,
					photoOfBill: i.photoOfBill || "",
					transportationInclude: i.transportationInclude || "",
					transporterName: i.transporterName || "",
					poDate: i.poDate || "",
					poNumber: i.poNumber || "",
					vendor: i.vendor || "",
					indentNumber: i.indentNumber || "",
					product: i.product || "",
					uom: i.uom || "",
					poCopy: i.poCopy || "",
					billStatus: i.billStatus || "",
					leadTimeToLiftMaterial: i.leadTimeToLiftMaterial || 0,
					discountAmount: i.discountAmount || 0,
					firmNameMatch: i.firmNameMatch || "",
					planned6Date: i.planned6 || "",
					timestamp: i.timestamp || "",
					priceAsPerPo: i.priceAsPerPo || 0,
					remark: i.remark || "",
					products: [],
					indentNumbers: [],
					originalItems: [],
				});
			}
			const group = groupedMap.get(key)!;
			group.qty += Number(i.qty) || 0;
			group.products.push(i.productName);
			group.indentNumbers.push(i.indentNo);
			group.originalItems.push(i);
		});
		setSiPendingData(Array.from(groupedMap.values()));
	}, [siServiceRecords, user?.firmNameMatch]);

	// ── StoreIn history processing ──────────────────────────────────────
	useEffect(() => {
		const filteredByFirm = siServiceRecords.filter(
			(item) =>
				user?.firmNameMatch?.toLowerCase() === "all" ||
				item.firmNameMatch === user?.firmNameMatch,
		);
		const latestRecords: StoreInRecord[] = [];
		const seen = new Set<string>();
		for (const item of filteredByFirm) {
			const key = `${item.indentNo}-${item.productName}`;
			if (!seen.has(key)) {
				seen.add(key);
				latestRecords.push(item);
			}
		}
		setSiHistoryData(
			latestRecords
				.filter((i) => i.actual6 !== "")
				.map((i) => ({
					liftNumber: i.liftNumber || "",
					indentNo: i.indentNo || "",
					billNo: String(i.billNo) || "",
					vendorName: i.vendorName || "",
					productName: i.productName || "",
					qty: i.qty || 0,
					typeOfBill: i.typeOfBill || "",
					billAmount: i.billAmount || 0,
					paymentType: i.paymentType || "",
					advanceAmountIfAny: Number(i.advanceAmountIfAny) || 0,
					photoOfBill: i.photoOfBill || "",
					transportationInclude: i.transportationInclude || "",
					transporterName: i.transporterName || "",
					amount: i.amount || 0,
					billStatus: i.billStatus || "",
					photoOfProduct: i.photoOfProduct || "",
					unitOfMeasurement: i.unitOfMeasurement || "",
					damageOrder: i.damageOrder || "",
					quantityAsPerBill: i.quantityAsPerBill || "",
					priceAsPerPoCheck: i.priceAsPerPoCheck || "",
					priceAsPerPo: i.priceAsPerPo || 0,
					remark: i.remark || "",
					poDate: i.poDate || "",
					poNumber: i.poNumber || "",
					receiveStatus: i.receivingStatus || "",
					vendor: i.vendorName || "",
					product: i.productName || "",
					orderQuantity: i.qty || 0,
					receivedDate: i.timestamp
						? formatDateTime(parseCustomDate(i.timestamp))
						: "",
					timestamp: i.timestamp
						? formatDateTime(parseCustomDate(i.timestamp))
						: "",
					leadTimeToLiftMaterial: i.leadTimeToLiftMaterial || 0,
					discountAmount: i.discountAmount || 0,
					firmNameMatch: i.firmNameMatch || "",
					planned6Date: i.planned6 || "",
				})),
		);
	}, [siServiceRecords, user?.firmNameMatch]);

	// ── StoreIn form schema ─────────────────────────────────────────────
	const siSchema = z.object({
		status: z.enum(["Received", "Not Received"], {
			required_error: "Status is required",
		}),
		remark: z.string().optional(),
	});

	type SIFormValues = z.infer<typeof siSchema>;

	const siForm = useForm<SIFormValues>({
		resolver: zodResolver(siSchema) as any,
		defaultValues: { status: undefined, remark: "" },
	});

	useEffect(() => {
		if (selectedSI) {
			siForm.reset({ status: undefined, remark: "" });
		}
	}, [selectedSI, siForm]);

	const wasSIOpen = useRef(false);
	useEffect(() => {
		if (wasSIOpen.current && !openSIDialog) {
			siForm.reset();
			fetchAllData();
		}
		wasSIOpen.current = openSIDialog;
	}, [openSIDialog]);

	async function onSISubmit(values: SIFormValues) {
		if (!selectedSI) return;
		try {
			const currentDateTime = new Date().toISOString();
			for (const item of selectedSI.originalItems) {
				const { error } = await supabase
					.from("store_in")
					.update({
						actual6: currentDateTime,
						receiving_status: values.status,
						remark: values.remark || "",
						hod_planned: currentDateTime,
						hod_status: "Pending",
					})
					.eq("lift_number", item.liftNumber);
				if (error) throw error;
			}
			toast.success(
				`Store In completed for ${selectedSI.originalItems.length} item(s)!`,
			);
			setOpenSIDialog(false);
			setSelectedSI(null);
		} catch (error: any) {
			toast.error("Failed to store in: " + (error?.message || ""));
		}
	}

	// ── Form schema (existing) ──────────────────────────────────────────
	const formSchema = z.object({
		billStatus: z.string().optional(),
		billNo: z.string().min(1, "Bill number is required"),
		qty: z.coerce.number().optional(),
		typeOfBill: z.string().optional(),
		billAmount: z.coerce.number().min(0.01, "Bill amount is required"),
		billRemark: z.string().optional(),
		vendorName: z.string().optional(),
		billCopy: z.instanceof(File, { message: "Bill copy is required" }),
		receivingStatus: z.string().optional(),
		location: z.string().min(1, "Storage location is required"),
		photoOfProduct: z.instanceof(File, {
			message: "Photo of product is required",
		}),
		damageOrder: z.string().min(1, "Physical check is required"),
		quantityAsPerBill: z.string().min(1, "Required"),
		priceAsPerPoCheck: z.string().min(1, "Required"),
		remark: z.string().optional(),
		cancelPendingQty: z.coerce.number().optional(),
		items: z
			.array(
				z.object({
					indentNo: z.string(),
					product: z.string(),
					poNumber: z.string(),
					quantity: z.coerce.number(),
					pendingLiftQty: z.coerce.number(),
					receivedQty: z.coerce.number(),
					pendingPoQty: z.coerce.number(),
					approvedRate: z.union([z.string(), z.number()]),
					taxValue: z.coerce.number(),
					withTax: z.string(),
					uom: z.string().optional(),
					liftQty: z.coerce.number().min(0),
				}),
			)
			.superRefine((items, ctx) => {
				items.forEach((item, index) => {
					if (Number(item.liftQty) > item.pendingLiftQty) {
						ctx.addIssue({
							code: z.ZodIssueCode.custom,
							message: `Lift qty (${item.liftQty}) cannot exceed Pending (${item.pendingLiftQty})`,
							path: [`${index}`, "liftQty"],
						});
					}
				});
			}),
	});

	const form = useForm<z.infer<typeof formSchema>>({
		resolver: zodResolver(formSchema) as any,
		defaultValues: {
			billStatus: "Bill Received",
			billNo: "",
			qty: 0,
			typeOfBill: "independent",
			billAmount: 0,
			billRemark: "",
			vendorName: "",
			billCopy: undefined,
			receivingStatus: "Received",
			location: "",
			photoOfProduct: undefined,
			damageOrder: undefined,
			quantityAsPerBill: undefined,
			priceAsPerPoCheck: undefined,
			remark: "",
			cancelPendingQty: 0,
			items: [],
		},
	});

	const { fields, append, remove } = useFieldArray({
		control: form.control,
		name: "items",
	});
	const itemsWatcher = useWatch({ control: form.control, name: "items" }) || [];

	const calculateTotalAmount = (items: any[]) =>
		(items || []).reduce((sum: number, item: any) => {
			const qty = Number(item.liftQty) || 0;
			const rate =
				parseFloat(String(item.approvedRate).replace(/[^0-9.-]/g, "")) || 0;
			const tax = Number(item.taxValue) || 0;
			const effectiveRate =
				item.withTax === "No" ? rate * (1 + tax / 100) : rate;
			return sum + qty * effectiveRate;
		}, 0);

	const currentCalculatedTotal = calculateTotalAmount(itemsWatcher);

	useEffect(() => {
		form.setValue("billAmount", currentCalculatedTotal);
	}, [currentCalculatedTotal, form]);

	const handleOpenChange = (open: boolean) => {
		setOpenDialog(open);
		if (!open) {
			setSelectedIndent(null);
			setSelectedHistory(null);
			setShowCancelQty(false);
			setCancelQtyValue("");
			form.reset();
		}
	};

	useEffect(() => {
		if (selectedIndent) {
			const allVendorGroups = tableData.filter(
				(g) => g.vendorName === selectedIndent.vendorName,
			);
			const allItems = allVendorGroups.flatMap((g) => g.originalItems || []);
			form.reset({
				billStatus: "Bill Received",
				billNo: "",
				qty: selectedIndent.pendingLiftQty || 0,
				typeOfBill: "independent",
				billAmount: 0,
				billRemark: "",
				vendorName: selectedIndent.vendorName || "",
				billCopy: undefined,
				receivingStatus: "Received",
				location: "",
				photoOfProduct: undefined,
				damageOrder: undefined,
				quantityAsPerBill: undefined,
				priceAsPerPoCheck: undefined,
				remark: "",
				cancelPendingQty: 0,
				items: allItems.map((item) => ({
					indentNo: item.indentNumber?.toString() || "",
					product: item.productName || "",
					poNumber: item.poNumber || "",
					quantity: Number(item.approvedQuantity) || 0,
					pendingLiftQty: item.pendingPoQty || 0,
					receivedQty: item.receivedQty || 0,
					pendingPoQty: item.pendingPoQty || 0,
					approvedRate: item.approvedRate || "0",
					taxValue: item.taxValue || 0,
					withTax: item.withTax || "No",
					uom: item.uom || "",
					liftQty: item.pendingPoQty || 0,
				})),
			});
			const initialTotal = allItems.reduce((sum: number, item: any) => {
				const rate =
					parseFloat(String(item.approvedRate).replace(/[^0-9.-]/g, "")) || 0;
				const tax = item.taxValue || 0;
				const effectiveRate =
					item.withTax === "No" ? rate * (1 + tax / 100) : rate;
				return sum + effectiveRate * (item.pendingPoQty || 0);
			}, 0);
			form.setValue("billAmount", initialTotal);
		}
	}, [selectedIndent, form, tableData]);

	useEffect(() => {
		if (selectedHistory) {
			form.reset({
				billStatus:
					selectedHistory.billStatus === "Not Received"
						? "Bill Not Received"
						: selectedHistory.billStatus || "",
				billNo: selectedHistory.billNo || "",
				qty: selectedHistory.qty || 0,
				typeOfBill: selectedHistory.typeOfBill || "independent",
				billAmount: selectedHistory.billAmount || 0,
				billRemark: selectedHistory.billRemark || "",
				vendorName: selectedHistory.vendorName || "",
				billCopy: undefined,
				receivingStatus: "Received",
				location: "",
				photoOfProduct: undefined,
				damageOrder: undefined,
				quantityAsPerBill: undefined,
				priceAsPerPoCheck: undefined,
				remark: "",
				cancelPendingQty: 0,
				items: [
					{
						indentNo: selectedHistory.indentNo || "",
						product: selectedHistory.product || "",
						poNumber: selectedHistory.poNumber || "",
						quantity: selectedHistory.quantity || 0,
						pendingLiftQty:
							(selectedHistory.pendingLiftQty || 0) +
							(selectedHistory.qty || 0),
						receivedQty: selectedHistory.receivedQty || 0,
						pendingPoQty: selectedHistory.pendingPoQty || 0,
						approvedRate: selectedHistory.approvedRate || "0",
						taxValue: selectedHistory.taxValue || 0,
						withTax: selectedHistory.withTax || "No",
						uom: "",
						liftQty: selectedHistory.qty || 0,
					},
				],
			});
		}
	}, [selectedHistory, form]);

	// ── Cancel qty submit ───────────────────────────────────────────────
	const handleCancelQtySubmit = async () => {
		if (!cancelQtyValue || Number(cancelQtyValue) <= 0) {
			toast.error("Enter a valid quantity");
			return;
		}
		const cancelQty = Number(cancelQtyValue);
		if (cancelQty > (selectedIndent?.pendingPoQty || 0)) {
			toast.error(
				`Cannot exceed pending PO qty: ${selectedIndent?.pendingPoQty || 0}`,
			);
			return;
		}
		try {
			if (!selectedIndent?.indentNo) {
				toast.error("Could not find indent record");
				return;
			}
			await updateCancelQuantity(selectedIndent.indentNo, cancelQty);
			toast.success(`Cancelled ${cancelQty} quantity`);
			setShowCancelQty(false);
			setCancelQtyValue("");
			setTimeout(async () => {
				const [indents, storeIns] = await Promise.all([
					fetchIndentRecords(),
					fetchStoreInRecords(),
				]);
				setIndentRecords(indents);
				setStoreInRecords(storeIns);
			}, 1500);
		} catch {
			toast.error("Failed to cancel quantity");
		}
	};

	// ── Main submit ─────────────────────────────────────────────────────
	async function onSubmit() {
		const values = form.getValues();
		try {
			if (selectedHistory) {
				const newLiftQty = Number(
					values.items?.[0]?.liftQty || selectedHistory.qty || 0,
				);
				let photoProductUrl = "";
				let billCopyUrl = "";
				if (values.photoOfProduct instanceof File) {
					photoProductUrl = await uploadProductPhoto(
						values.photoOfProduct,
						selectedHistory.indentNo || "",
					);
				}
				if (values.billCopy instanceof File) {
					billCopyUrl = await uploadBillCopy(
						values.billCopy,
						selectedHistory.liftNumber || selectedHistory.indentNo || "",
					);
				}
				const updatedRecord = {
					vendor_name: values.vendorName || selectedHistory.vendorName || "",
					qty: newLiftQty.toString(),
					bill_no: values.billNo || selectedHistory.billNo || "",
					bill_status: values.billStatus || selectedHistory.billStatus || "",
					type_of_bill: values.typeOfBill || selectedHistory.typeOfBill || "",
					bill_amount:
						Number(values.billAmount) || selectedHistory.billAmount || 0,
					bill_remark: values.billRemark || selectedHistory.billRemark || "",
					...(billCopyUrl ? { photo_of_bill: billCopyUrl } : {}),
					receiving_status: values.receivingStatus || "",
					location: values.location || "",
					...(photoProductUrl ? { photo_of_product: photoProductUrl } : {}),
					damage_order: values.damageOrder || "",
					quantity_as_per_bill:
						values.quantityAsPerBill || newLiftQty.toString(),
					bill_received2: values.priceAsPerPoCheck || "",
					remark: values.remark || "",
				};
				const { error } = await supabase
					.from("store_in")
					.update(updatedRecord)
					.eq("lift_number", selectedHistory.liftNumber);
				if (error) throw error;
				const originalPending =
					(selectedHistory.pendingLiftQty || 0) + (selectedHistory.qty || 0);
				const remaining = originalPending - newLiftQty;
				await updateLiftingStatus(
					selectedHistory.indentNo,
					remaining <= 0 ? "Complete" : "Pending",
				);
				toast.success(`Updated lift: ${selectedHistory.liftNumber}`);
				setOpenDialog(false);
				setSelectedHistory(null);
				form.reset();
				setTimeout(async () => {
					const [indents, storeIns] = await Promise.all([
						fetchIndentRecords(),
						fetchStoreInRecords(),
					]);
					setIndentRecords(indents);
					setStoreInRecords(storeIns);
				}, 1500);
				return;
			}
			if (Number(values.qty) > (selectedIndent?.pendingLiftQty || 0)) {
				toast.error(`Lifting qty cannot exceed pending qty`);
				return;
			}
			if (
				values.cancelPendingQty &&
				values.cancelPendingQty > 0 &&
				selectedIndent?.indentNo
			) {
				await updateCancelQuantity(
					selectedIndent.indentNo,
					values.cancelPendingQty,
				);
				await updateActual5Timestamp(selectedIndent.indentNo);
				toast.success(`Cancelled ${values.cancelPendingQty} quantity`);
			}
			if (values.items && values.items.length > 0) {
				const currentDateTime = new Date().toISOString();
				let photoProductUrl = "";
				let billCopyUrl = "";
				if (values.photoOfProduct instanceof File) {
					photoProductUrl = await uploadProductPhoto(
						values.photoOfProduct,
						selectedIndent?.indentNo || "",
					);
				}
				if (values.billCopy instanceof File) {
					billCopyUrl = await uploadBillCopy(
						values.billCopy,
						selectedIndent?.indentNo || "",
					);
				}
				for (const item of values.items) {
					if (Number(item.liftQty) <= 0) continue;
					await insertStoreInRecord({
						timestamp: currentDateTime,
						indentNo: item.indentNo,
						billNo: values.billNo || "",
						vendorName: values.vendorName || selectedIndent?.vendorName || "",
						productName: item.product || "",
						qty: Number(item.liftQty),
						discountAmount: 0,
						typeOfBill: values.typeOfBill || "",
						billAmount: Number(values.billAmount) || 0,
						paymentType: "",
						advanceAmountIfAny: 0,
						photoOfBill: billCopyUrl,
						transportationInclude: (() => {
							const match = (selectedIndent?.originalItems || []).find(
								(oi: any) => oi.indentNumber?.toString() === item.indentNo,
							);
							return (
								match?.rawIndent?.approvedTransportType ||
								(selectedIndent?.originalItems?.[0] as any)?.rawIndent
									?.approvedTransportType ||
								""
							);
						})(),
						transporterName: "",
						amount: 0,
						billStatus: values.billStatus || "",
						quantityAsPerBill: values.quantityAsPerBill || Number(item.liftQty),
						poDate: selectedIndent?.poDate || "",
						poNumber: item.poNumber || "",
						vendor: values.vendorName || selectedIndent?.vendorName || "",
						indentNumber: item.indentNo,
						product: item.product || "",
						quantity: Number(item.quantity),
						vehicleNo: "",
						driverName: "",
						driverMobileNo: "",
						billRemark: values.billRemark || "",
						firmNameMatch:
							selectedIndent?.firmNameMatch || user?.firmNameMatch || "",
						rate: String(item.approvedRate || ""),
						department: selectedIndent?.department || "",
						areaOfUse: selectedIndent?.areaOfUse || "",
						approvedVendorName: selectedIndent?.approvedVendorName || "",
						liftingStatus: selectedIndent?.liftingStatus || "",
						notBillReceivedNo: "",
						receivingStatus: values.receivingStatus || "",
						location: values.location || "",
						photoOfProduct: photoProductUrl,
						damageOrder: values.damageOrder || "",
						priceAsPerPoCheck: values.priceAsPerPoCheck || "",
						remark: values.remark || "",
					});
					const remaining = item.pendingLiftQty - Number(item.liftQty);
					if (remaining <= 0)
						await updateLiftingStatus(item.indentNo, "Complete");
				}
				toast.success(
					`Created store records for PO: ${selectedIndent?.poNumber}`,
				);
			}
			setOpenDialog(false);
			form.reset();
			setShowCancelQty(false);
			setCancelQtyValue("");
			setTimeout(async () => {
				const [indents, storeIns] = await Promise.all([
					fetchIndentRecords(),
					fetchStoreInRecords(),
				]);
				setIndentRecords(indents);
				setStoreInRecords(storeIns);
			}, 1500);
		} catch (error: any) {
			const msg = error?.message || JSON.stringify(error) || "Unknown error";
			toast.error(`Failed to save: ${msg}`, { duration: 10000 });
		}
	}

	function onError() {
		toast.error("Please fill all required fields correctly");
	}

	// ── Pending table columns ───────────────────────────────────────────
	const pendingColumns: ColumnDef<GetPurchaseData>[] = [
		...(permissionColumns([
					{
						header: "Action",
						cell: ({ row }: { row: Row<GetPurchaseData> }) => (
							<DialogTrigger asChild>
								<Button
									variant="outline"
									size="sm"
									onClick={() => {
										setSelectedIndent(row.original);
										setShowCancelQty(false);
										setCancelQtyValue("");
									}}
								>
									Update
								</Button>
							</DialogTrigger>
						),
					},
				], "pending", "write")),
		{
			accessorKey: "timestamp",
			header: "Timestamp",
			cell: ({ getValue }) => (
				<div className="text-xs">
					{getValue() ? formatDateTime(parseCustomDate(getValue())) : "-"}
				</div>
			),
		},
		{
			accessorKey: "poNumber",
			header: "PO Number",
			cell: ({ getValue }) => (
				<div className="font-bold text-primary">
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "vendorName",
			header: "Vendor",
			cell: ({ getValue }) => (
				<div className="min-w-[120px]">{(getValue() as string) || "-"}</div>
			),
		},
		{
			accessorKey: "products",
			header: "Products",
			cell: ({ row }) => {
				const products = row.original.products || [];
				return (
					<div
						className="max-w-[180px] truncate text-sm"
						title={products.join(", ")}
					>
						{products.length > 1
							? `${products[0]} (+${products.length - 1})`
							: products[0]}
					</div>
				);
			},
		},
		{ accessorKey: "expectedDate", header: "Expected Date" },
		{
			accessorKey: "plannedDate",
			header: "Planned Date",
			cell: ({ getValue }) => {
				const v = getValue() as string;
				return (
					<div
						className={
							v === "Not Set" ? "text-muted-foreground italic text-xs" : ""
						}
					>
						{v}
					</div>
				);
			},
		},
		{
			accessorKey: "pendingLiftQty",
			header: "Pending Qty",
			cell: ({ getValue }) => (
				<div className="font-semibold text-center">
					{(getValue() as number) || 0}
				</div>
			),
		},
		{
			accessorKey: "receivedQty",
			header: "Received Qty",
			cell: ({ getValue }) => (
				<div className="text-center text-green-600 font-medium">
					{(getValue() as number) || 0}
				</div>
			),
		},
	];

	// ── History table columns ───────────────────────────────────────────
	const historyColumns: ColumnDef<HistoryData>[] = [
		...(permissionColumns([
					{
						id: "edit",
						header: "Edit",
						cell: ({ row }: { row: Row<HistoryData> }) => (
							<button
								type="button"
								className="lift-small lift-outline"
								onClick={() => {
									setSelectedHistory(row.original);
									setSelectedIndent(null);
									setOpenDialog(true);
								}}
							>
								<Pencil size={12} /> Edit
							</button>
						),
					},
				], "history", "write")),
		{
			accessorKey: "timestamp",
			header: "Timestamp",
			cell: ({ getValue }) => (
				<div className="text-xs">
					{getValue() ? formatDateTime(parseCustomDate(getValue())) : "-"}
				</div>
			),
		},
		{ accessorKey: "indentNo", header: "Indent No." },
		{ accessorKey: "firmNameMatch", header: "Firm" },
		{ accessorKey: "vendorName", header: "Vendor" },
		{
			accessorKey: "photoOfBill",
			header: "Bill Photo",
			cell: ({ getValue }) => {
				const url = getValue() as string;
				return url ? (
					<Button
						variant="outline"
						size="sm"
						onClick={() => window.open(url, "_blank")}
					>
						View
					</Button>
				) : (
					<span className="text-muted-foreground text-xs">-</span>
				);
			},
		},
		{ accessorKey: "poNumber", header: "PO Number" },
		{
			accessorKey: "poCopy",
			header: "PO Copy",
			cell: ({ getValue }) => {
				const url = getValue() as string;
				return url ? (
					<Button
						variant="outline"
						size="sm"
						onClick={() => window.open(url, "_blank")}
					>
						View
					</Button>
				) : (
					<span className="text-muted-foreground text-xs">-</span>
				);
			},
		},
		{
			accessorKey: "pendingLiftQty",
			header: "Pending Qty",
			cell: ({ getValue }) => (
				<div className="text-center">{(getValue() as number) || 0}</div>
			),
		},
		{
			accessorKey: "receivedQty",
			header: "Received Qty",
			cell: ({ getValue }) => (
				<div className="text-center text-green-600 font-medium">
					{(getValue() as number) || 0}
				</div>
			),
		},
	];

	// ── StoreIn pending columns ──────────────────────────────────────────
	const siPendingColumns: ColumnDef<SIPendingData>[] = [
		...(permissionColumns([
					{
						header: "Action",
						cell: ({ row }: { row: Row<SIPendingData> }) => (
							<Button
								variant="outline"
								size="sm"
								onClick={() => {
									setSelectedSI(row.original);
									setOpenSIDialog(true);
								}}
							>
								Store In
							</Button>
						),
					},
				], "pending", "write")),
		{
			accessorKey: "timestamp",
			header: "Timestamp",
			cell: ({ getValue }) => (
				<div className="text-xs">
					{getValue() ? formatDateTime(parseCustomDate(getValue())) : "-"}
				</div>
			),
		},
		{
			accessorKey: "poNumber",
			header: "PO Number",
			cell: ({ getValue }) => (
				<div className="font-bold text-primary">
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "vendorName",
			header: "Vendor",
			cell: ({ getValue }) => (
				<div className="min-w-[120px]">{(getValue() as string) || "-"}</div>
			),
		},

		{
			accessorKey: "products",
			header: "Products",
			cell: ({ row }) => {
				const products = row.original.products || [];
				return (
					<div
						className="max-w-[180px] truncate text-sm"
						title={products.join(", ")}
					>
						{products.length > 1
							? `${products[0]} (+${products.length - 1})`
							: products[0]}
					</div>
				);
			},
		},
		{ accessorKey: "firmNameMatch", header: "Firm" },

		{ accessorKey: "billAmount", header: "Bill Amount" },
		{ accessorKey: "qty", header: "Qty" },
		{ accessorKey: "typeOfBill", header: "Type of Bill" },
		{ accessorKey: "paymentType", header: "Payment Type" },
		{ accessorKey: "transporterName", header: "Transporter" },
		{
			accessorKey: "planned6Date",
			header: "Planned Date",
			cell: ({ getValue }) => {
				const v = getValue() as string;
				return v ? formatDateTime(parseCustomDate(v)) : "-";
			},
		},
	];

	// ── StoreIn history columns ──────────────────────────────────────────
	const siHistoryColumns: ColumnDef<SIHistoryData>[] = [
		{ accessorKey: "timestamp", header: "Timestamp" },
		{ accessorKey: "liftNumber", header: "Lift No." },
		{ accessorKey: "indentNo", header: "Indent No." },
		{ accessorKey: "poNumber", header: "PO Number" },
		{ accessorKey: "firmNameMatch", header: "Firm" },
		{ accessorKey: "vendorName", header: "Vendor" },
		{ accessorKey: "productName", header: "Product" },
		{ accessorKey: "billNo", header: "Bill No." },
		{ accessorKey: "billStatus", header: "Bill Status" },
		{ accessorKey: "billAmount", header: "Bill Amount" },
		{ accessorKey: "qty", header: "Qty" },
		{ accessorKey: "typeOfBill", header: "Type of Bill" },
		{ accessorKey: "paymentType", header: "Payment Type" },
		{ accessorKey: "receiveStatus", header: "Receive Status" },
		{
			accessorKey: "damageOrder",
			header: "Physical Check",
			cell: ({ getValue }) => {
				const v = getValue() as string;
				return v ? (
					<span
						className={
							v === "Yes"
								? "text-green-600 font-medium"
								: "text-red-600 font-medium"
						}
					>
						{v === "Yes" ? "OK" : "Not OK"}
					</span>
				) : (
					"-"
				);
			},
		},
		{
			accessorKey: "quantityAsPerBill",
			header: "Qty Match?",
			cell: ({ getValue }) => {
				const v = getValue() as string;
				return v ? (
					<span
						className={
							v === "Yes"
								? "text-green-600 font-medium"
								: "text-red-600 font-medium"
						}
					>
						{v === "Yes" ? "Match" : "Mismatch"}
					</span>
				) : (
					"-"
				);
			},
		},
		{
			accessorKey: "priceAsPerPoCheck",
			header: "Price Match?",
			cell: ({ getValue }) => {
				const v = getValue() as string;
				return v ? (
					<span
						className={
							v === "Yes"
								? "text-green-600 font-medium"
								: "text-red-600 font-medium"
						}
					>
						{v === "Yes" ? "Match" : "Mismatch"}
					</span>
				) : (
					"-"
				);
			},
		},
		{
			accessorKey: "photoOfBill",
			header: "Bill Photo",
			cell: ({ getValue }) => {
				const url = getValue() as string;
				return url ? (
					<Button
						variant="outline"
						size="sm"
						onClick={() => window.open(url, "_blank")}
					>
						View
					</Button>
				) : (
					<span className="text-muted-foreground text-xs">-</span>
				);
			},
		},
		{
			accessorKey: "photoOfProduct",
			header: "Product Photo",
			cell: ({ getValue }) => {
				const url = getValue() as string;
				return url ? (
					<Button
						variant="outline"
						size="sm"
						onClick={() => window.open(url, "_blank")}
					>
						View
					</Button>
				) : (
					<span className="text-muted-foreground text-xs">-</span>
				);
			},
		},
		{ accessorKey: "remark", header: "Remark" },
		{
			accessorKey: "planned6Date",
			header: "Planned Date",
			cell: ({ getValue }) => {
				const v = getValue() as string;
				return v ? formatDateTime(parseCustomDate(v)) : "-";
			},
		},
	];

	// ── Combined pending rows (lift + storein in one table) ─────────────
	interface CombinedPendingRow {
		rowType: "lift" | "storein";
		timestamp: string;
		poNumber: string;
		vendorName: string;
		products: string[];
		firmNameMatch: string;
		pendingQty: number;
		expectedDate?: string;
		plannedDate?: string;
		billNo?: string;
		billStatus?: string;
		billAmount?: number;
		poCopy?: string;
		liftData?: GetPurchaseData;
		siData?: SIPendingData;
	}

	const combinedPendingData = useMemo<CombinedPendingRow[]>(() => {
		const liftRows: CombinedPendingRow[] = tableData.map((r) => ({
			rowType: "lift",
			timestamp: r.timestamp || "",
			poNumber: r.poNumber || "",
			vendorName: r.vendorName || "",
			products: r.products || [],
			firmNameMatch: r.firmNameMatch || "",
			pendingQty: r.pendingLiftQty || 0,
			expectedDate: r.expectedDate || "",
			plannedDate: r.plannedDate || "",
			poCopy: r.poCopy || "",
			liftData: r,
		}));
		return liftRows;
	}, [tableData]);

	const combinedColumns: ColumnDef<CombinedPendingRow>[] = [
		{
			id: "action",
			header: "Action",
			cell: ({ row }) => {
				const r = row.original;
				if (r.rowType === "lift" && canUpdateReceipt && r.liftData) {
					return (
						<DialogTrigger asChild>
							<Button
								variant="outline"
								size="sm"
								onClick={() => {
									setSelectedIndent(r.liftData!);
									setShowCancelQty(false);
									setCancelQtyValue("");
								}}
							>
								Update
							</Button>
						</DialogTrigger>
					);
				}
				if (r.rowType === "storein" && canUpdateReceipt && r.siData) {
					return (
						<Button
							variant="outline"
							size="sm"
							onClick={() => {
								setSelectedSI(r.siData!);
								setOpenSIDialog(true);
							}}
						>
							Store In
						</Button>
					);
				}
				return null;
			},
		},
		{
			id: "stage",
			header: "Stage",
			cell: ({ row }) => {
				const r = row.original;
				return r.rowType === "lift" ? (
					<span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-700 whitespace-nowrap">
						Pending
					</span>
				) : (
					<span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 whitespace-nowrap">
						Store In
					</span>
				);
			},
		},
		{
			accessorKey: "timestamp",
			header: "Timestamp",
			cell: ({ getValue }) => (
				<div className="text-xs">
					{getValue() ? formatDateTime(parseCustomDate(getValue())) : "-"}
				</div>
			),
		},
		{
			accessorKey: "poNumber",
			header: "PO Number",
			cell: ({ getValue }) => (
				<div className="font-bold text-primary">
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "poCopy",
			header: "PO Copy",
			cell: ({ getValue }) => {
				const url = getValue() as string;
				return url ? (
					<Button
						variant="outline"
						size="sm"
						onClick={() => window.open(url, "_blank")}
					>
						View
					</Button>
				) : (
					<span className="text-muted-foreground text-xs">-</span>
				);
			},
		},
		{
			accessorKey: "vendorName",
			header: "Vendor",
			cell: ({ getValue }) => (
				<div className="min-w-[120px]">{(getValue() as string) || "-"}</div>
			),
		},
		{
			accessorKey: "products",
			header: "Products",
			cell: ({ row }) => {
				const p = row.original.products || [];
				return (
					<ProductList
						products={p}
						items={row.original.liftData?.originalItems}
					/>
				);
			},
		},
		{ accessorKey: "firmNameMatch", header: "Firm" },
		{
			accessorKey: "pendingQty",
			header: "Pending Qty",
			cell: ({ getValue }) => (
				<div className="font-semibold text-center">
					{(getValue() as number) || 0}
				</div>
			),
		},
		{
			accessorKey: "expectedDate",
			header: "Expected Date",
			cell: ({ row }) =>
				row.original.rowType === "lift"
					? row.original.expectedDate || "-"
					: "-",
		},
		{
			accessorKey: "plannedDate",
			header: "Planned Date",
			cell: ({ row }) => {
				if (row.original.rowType === "lift") {
					const v = row.original.plannedDate || "";
					return (
						<div
							className={
								v === "Not Set" ? "text-muted-foreground italic text-xs" : ""
							}
						>
							{v || "-"}
						</div>
					);
				}
				return "-";
			},
		},
	];

	// Status is derived from existing planned-date logic, without changing pending eligibility.
	combinedColumns.push({
		id: "liftStatus",
		header: "Status",
		cell: ({ row }) => {
			const all = (row.original.liftData?.originalItems || []).map(
				(i: any) =>
					processedRecords.find(
						(p) =>
							p.indentNumber === String(i.indentNumber) &&
							p.firmNameMatch === i.firmNameMatch,
					)?.status || "pending",
			);
			const priority: LiftStatus[] = [
				"overdue",
				"today",
				"this_week",
				"partial",
				"pending",
				"completed",
			];
			const status = priority.find((v) => all.includes(v)) || "pending";
			return <StatusBadge status={status} />;
		},
	});
	const [tab, setTab] = useState<"pending" | "history">("pending");
	const [historyTab, setHistoryTab] = useState<"lifting" | "receipt">(
		"lifting",
	);
	const [search, setSearch] = useState("");
	const [filterOpen, setFilterOpen] = useState(false);
	const [firmFilter, setFirmFilter] = useState("");
	const [vendorFilter, setVendorFilter] = useState("");
	const [productFilter, setProductFilter] = useState("");
	const [statusFilter, setStatusFilter] = useState("");
	const [dateFrom, setDateFrom] = useState("");
	const [dateTo, setDateTo] = useState("");
	const [dateField, setDateField] = useState("planned");
	const filterRef = useRef<HTMLDivElement>(null);
	const filterButton = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		if (!filterOpen) return;
		const outside = (e: PointerEvent) => {
			if (
				e.target instanceof Node &&
				!filterRef.current?.contains(e.target) &&
				!filterButton.current?.contains(e.target)
			)
				setFilterOpen(false);
		};
		const escape = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				setFilterOpen(false);
				filterButton.current?.focus();
			}
		};
		document.addEventListener("pointerdown", outside, true);
		document.addEventListener("keydown", escape);
		return () => {
			document.removeEventListener("pointerdown", outside, true);
			document.removeEventListener("keydown", escape);
		};
	}, [filterOpen]);
	const baseRows = (
		tab === "pending"
			? combinedPendingData
			: historyTab === "lifting"
				? historyData
				: siHistoryData
	) as any[];
	const statusByIndent = useMemo(
		() =>
			new Map(
				processedRecords.map((r) => [
					`${r.firmNameMatch}|${r.indentNumber}`,
					r.status,
				]),
			),
		[processedRecords],
	);
	const statuses = (r: any): LiftStatus[] =>
		(r.liftData?.originalItems || []).map(
			(i: any) =>
				statusByIndent.get(`${i.firmNameMatch}|${i.indentNumber}`) || "pending",
		);
	const productsOf = (r: any): string[] =>
		r.products || [r.productName || r.product || ""];
	const options = (values: string[]) =>
		Array.from(new Set(values.filter(Boolean))).sort();
	const dayKey = (v: any) => {
		try {
			const d = parseCustomDate(v);
			return d && !isNaN(d.getTime()) ? format(d, "yyyy-MM-dd") : "";
		} catch {
			return "";
		}
	};
	const filteredRows = baseRows.filter((r) => {
		const d = dayKey(
			tab === "pending"
				? dateField === "expected"
					? r.expectedDate
					: r.plannedDate
				: historyTab === "receipt"
					? r.planned6Date
					: r.timestamp,
		);
		return (
			(!firmFilter || r.firmNameMatch === firmFilter) &&
			(!vendorFilter || r.vendorName === vendorFilter) &&
			(!productFilter || productsOf(r).includes(productFilter)) &&
			(!statusFilter ||
				tab !== "pending" ||
				statuses(r).includes(statusFilter as LiftStatus)) &&
			(!dateFrom || (d && d >= dateFrom)) &&
			(!dateTo || (d && d <= dateTo)) &&
			[
				r.poNumber,
				r.vendorName,
				r.firmNameMatch,
				r.indentNo,
				r.liftNumber,
				r.billNo,
				r.liftData?.indentNumbers?.join(" "),
				...productsOf(r),
			]
				.join(" ")
				.toLowerCase()
				.includes(search.trim().toLowerCase())
		);
	});
	const clearFilters = () => {
		setSearch("");
		setFirmFilter("");
		setVendorFilter("");
		setProductFilter("");
		setStatusFilter("");
		setDateFrom("");
		setDateTo("");
	};
	const switchTab = (t: "pending" | "history") => {
		setTab(t);
		clearFilters();
		setFilterOpen(false);
	};
	const filterCount = [
		firmFilter,
		vendorFilter,
		productFilter,
		statusFilter,
		dateFrom || dateTo,
	].filter(Boolean).length;
	const exportActive = () => {
		const records = filteredRows.flatMap((r) =>
			tab === "pending"
				? (r.liftData?.originalItems || []).map((i: any) => ({
						stage: "Pending Lift",
						poNumber: r.poNumber,
						firmName: r.firmNameMatch,
						vendor: r.vendorName,
						indentNumber: i.indentNumber,
						product: i.productName,
						quantity: i.approvedQuantity || i.quantity,
						receivedQty: i.receivedQty,
						pendingQty: i.pendingPoQty,
						uom: i.uom,
						rate: i.approvedRate,
						expectedDate: i.expectedDate,
						plannedDate: i.planned5,
						poCopy: r.poCopy,
						timestamp: i.timestamp,
					}))
				: [r],
		);
		const keys = Array.from(new Set(records.flatMap((r) => Object.keys(r))));
		const text =
			"\uFEFF" +
			[keys, ...records.map((r) => keys.map((k) => r[k]))]
				.map((r) => r.map(csvCell).join(","))
				.join("\r\n");
		const url = URL.createObjectURL(
			new Blob([text], { type: "text/csv;charset=utf-8" }),
		);
		const a = document.createElement("a");
		a.href = url;
		a.download = `material_receipt_${tab === "pending" ? "pending" : historyTab}.csv`;
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	};
	const selectFilter = (
		label: string,
		value: string,
		onChange: (v: string) => void,
		values: string[],
	) => (
		<label className="grid gap-1 text-xs">
			{label}
			<select
				className="lift-control"
				value={value}
				onChange={(e) => onChange(e.target.value)}
			>
				<option value="">All</option>
				{values.map((v) => (
					<option key={v} value={v}>
						{v}
					</option>
				))}
			</select>
		</label>
	);
	const kpiStatus = (v: string) => {
		switchTab("pending");
		setStatusFilter(v);
	};
	return (
		<div data-workspace-tab={tab} className="lift-page w-full min-w-0 space-y-3 p-3 text-[var(--theme-text,#10243E)]">
			<style>{`
            .lift-page button:not(:disabled),.lift-dialog button:not(:disabled),.lift-page a,.lift-page select,.lift-dialog [role=combobox],.lift-dialog input[type=file]{cursor:pointer!important}
            .lift-page button:disabled,.lift-dialog button:disabled{cursor:not-allowed!important;opacity:.55}
            .lift-control{height:30px!important;min-height:30px!important;border:1px solid var(--theme-border,#D5E3F5);border-radius:6px;background:var(--theme-surface,white);padding:0 9px;color:var(--theme-text,#334155);font-size:12px;box-shadow:none!important;outline:none}
            .lift-control:focus{border-color:#0866DC}.lift-small{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:24px!important;min-height:24px!important;padding:0 7px!important;font-size:12px!important;border-radius:5px!important;white-space:nowrap}
            .lift-outline{background:var(--theme-wash,#EFF6FF);color:var(--theme-link,#0866DC);border:1px solid var(--theme-border,#BFDBFE)}.lift-outline:hover{background:var(--theme-wash,#DBEAFE);color:var(--theme-text,#10243E)}
            .lift-tab{height:30px;white-space:nowrap;border:1px solid var(--theme-border,#D5E3F5);border-radius:6px;padding:0 10px;font-size:12px;background:var(--theme-surface,white);color:var(--theme-text,#334155)}.lift-tab:hover{background:var(--theme-wash,#E8F2FF);color:var(--theme-text,#10243E)}.lift-tab[data-active=true]{background:#0866DC;color:white;border-color:#0866DC}
            .lift-page .lift-search{position:relative;display:flex;align-items:center;height:30px!important;min-height:30px!important;width:240px;flex-shrink:0;box-sizing:border-box;border:1px solid var(--theme-border,#D5E3F5)!important;background:var(--theme-surface,#FFFFFF)!important;border-radius:6px!important;padding:0!important;box-shadow:none!important;overflow:hidden}.lift-page .lift-search:focus-within{border-color:#0866DC!important}.lift-page .lift-search svg{position:absolute;left:9px;top:50%;transform:translateY(-50%);pointer-events:none}.lift-page .lift-search input.lift-search-input{all:unset!important;display:block!important;box-sizing:border-box!important;width:100%!important;min-width:0!important;height:28px!important;min-height:0!important;padding:0 8px 0 32px!important;font-family:inherit!important;font-size:12px!important;line-height:28px!important;color:var(--theme-text,#10243E)!important;cursor:text!important;appearance:none!important;-webkit-appearance:none!important;border:0!important;outline:0!important;box-shadow:none!important;background:transparent!important;border-radius:0!important}.lift-page .lift-search input.lift-search-input::placeholder{color:var(--theme-muted,#64748B)!important;opacity:1!important}
            .lift-toolbar{position:relative;z-index:30;isolation:isolate;overflow:visible!important}.lift-table-wrap{position:relative;z-index:0;isolation:isolate;min-width:0;width:100%;max-width:100%}.lift-scroll{overflow:auto;min-width:0;max-width:100%}.lift-table{width:max-content!important;min-width:100%!important;table-layout:auto!important;border-collapse:separate;border-spacing:0;white-space:nowrap;font-size:12px}.lift-table th{position:sticky;top:0;z-index:3;background:var(--theme-table-head,#EAF2FC);color:var(--theme-text,#475569);height:32px;padding:3px 6px;text-align:left;font-weight:600;border-bottom:1px solid var(--theme-border,#D5E3F5)}.lift-table td{height:30px;padding:3px 6px;border-bottom:0.5px solid var(--theme-border,#E2E8F0);background:inherit;vertical-align:middle}.lift-table-wrap .lift-table tbody tr:last-child>td{border-bottom:0!important}.lift-table tbody tr{background:var(--theme-surface,white)}.lift-table tbody tr:nth-child(even){background:var(--theme-surface,#F8FAFC)}.lift-table .lift-sticky{position:sticky;left:0;z-index:2}.lift-table th.lift-sticky{z-index:4;background:var(--theme-table-head,#EAF2FC)}.lift-table td button{height:24px!important;min-height:24px!important;padding:0 7px!important;font-size:12px!important;color:var(--theme-link,#0866DC);background:var(--theme-table-head,#EFF6FF);border-color:var(--theme-border,#BFDBFE)}.lift-table td button:hover{background:var(--theme-table-head,#DBEAFE);color:var(--theme-text,#10243E)}
            .lift-page .lift-table th,.lift-page .lift-table td,.lift-page .lift-table td span,.lift-page .lift-table td div,.lift-page .lift-table td button,.lift-page .lift-table td a{white-space:nowrap!important;overflow-wrap:normal!important;word-break:normal!important}

.purchase-update-dialog{display:flex!important;flex-direction:column;overflow:hidden!important;max-height:95vh!important;max-height:95dvh!important;min-height:0;gap:0!important;background:var(--theme-surface,#fff)!important}
.purchase-update-form{display:flex;flex-direction:column;min-height:0;flex:1;overflow:hidden}
.purchase-update-header,.purchase-update-footer{flex:none;background:var(--theme-surface,#fff)!important;position:relative;z-index:5}
.purchase-update-dialog > button:last-child{position:absolute!important;top:16px!important;right:16px!important;width:32px!important;height:32px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;padding:0!important;opacity:1!important;z-index:30!important;color:var(--theme-text,#475569)!important;background:var(--theme-surface,#fff)!important;border-radius:8px!important;transform:none!important;overflow:visible!important}
.purchase-update-dialog > button:last-child svg{width:20px!important;height:20px!important;min-width:20px!important;min-height:20px!important;flex-shrink:0!important;stroke-width:2!important}
.purchase-update-dialog > button:last-child:hover{background:var(--theme-wash,#f1f5f9)!important;color:var(--theme-text,#0f172a)!important}
.purchase-update-header{padding-right:36px}

.purchase-detail-card{border:1px solid var(--theme-border,#e2e8f0);border-radius:10px;background:var(--theme-surface,#fff);overflow:hidden}
.purchase-detail-heading{display:flex;align-items:center;gap:8px;padding:10px 14px;background:var(--theme-wash,#f5f8fc);border-bottom:1px solid var(--theme-border,#e2e8f0);color:var(--theme-link,#0866dc);font-size:14px;font-weight:600}
.purchase-detail-grid{padding:12px 14px;align-items:start}
.purchase-detail-grid label{font-size:12px;font-weight:500;color:var(--theme-text,#334155)}
.purchase-detail-grid .purchase-detail-control,.purchase-detail-grid .purchase-detail-upload{width:100%!important;min-width:0!important;height:36px;border:1px solid var(--theme-border,#dbe3ed)!important;border-radius:7px!important;background:var(--theme-surface,#fff);font-size:13px!important;box-sizing:border-box}
.purchase-detail-grid .purchase-detail-control:not(textarea){height:36px!important}
.purchase-detail-grid textarea.purchase-detail-control{height:36px;min-height:36px!important;max-height:none!important;resize:vertical!important;padding:8px 12px!important;line-height:18px!important;overflow:auto!important}
.purchase-detail-grid .purchase-detail-upload{display:block!important;height:36px!important;min-height:36px!important;max-height:36px!important;padding:0!important;line-height:34px!important;overflow:hidden;cursor:pointer}
.purchase-detail-grid .purchase-detail-upload[data-file-selected="true"]{padding-right:34px!important}
.purchase-detail-grid .purchase-detail-upload::file-selector-button{height:34px!important;min-height:34px!important;line-height:34px!important;vertical-align:top!important;box-sizing:border-box!important;border:0!important;border-right:1px solid var(--theme-border,#dbe3ed)!important;background:var(--theme-wash,#eff6ff);color:var(--theme-link,#0866dc);padding:0 12px!important;margin:0 10px 0 0!important;font-size:12px;font-weight:600;cursor:pointer}
.purchase-detail-grid .purchase-detail-control:focus-visible,.purchase-detail-grid .purchase-detail-upload:focus-visible{outline:2px solid var(--theme-border,#cbd5e1);outline-offset:1px}
.purchase-update-body{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;padding:12px 0;overscroll-behavior:contain}
.lift-table [data-product-column=true]{width:132px!important;min-width:132px!important;max-width:132px!important}
.lift-product-cell{width:120px;min-width:0;max-width:120px;overflow:hidden}
.lift-product-cell>div,.lift-product-cell>span{max-width:120px!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lift-dialog input:not([type=file]):not([type=hidden]),.lift-dialog [role=combobox]{height:32px!important;min-height:32px!important;font-size:12px;border-color:var(--theme-border,#D5E3F5);box-shadow:none}.lift-dialog table input{height:24px!important;min-height:24px!important}.lift-dialog table th{position:sticky;top:0;background:var(--theme-table-head,#EAF2FC);z-index:2;height:32px;font-size:12px}.lift-dialog table td,.lift-dialog table th{padding:3px 6px!important;font-size:12px;white-space:nowrap}.lift-dialog table tbody tr{background:var(--theme-surface,white);height:30px}.lift-dialog table tbody tr:nth-child(even){background:var(--theme-surface,#F8FAFC)}.lift-dialog table button{height:24px!important;width:24px!important;min-height:24px!important}.lift-dialog [data-slot=form-item]{gap:4px}.lift-dialog button[type=submit]{background:#0866DC;color:white}.lift-dialog button[type=submit]:hover{background:#0756ba;color:white}
            `}</style>
			<Dialog open={openDialog} onOpenChange={handleOpenChange}>
				<div className="flex min-h-[76px] items-center gap-3 rounded-lg border border-[var(--theme-border,#D5E3F5)] bg-white px-4 py-3">
					<div className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-lg bg-[var(--theme-wash,#DBEAFE)] text-[var(--theme-link,#0866DC)]">
						<ShoppingCart size={23} />
					</div>
					<div>
						<h1 className="text-lg font-semibold">
							Material Receipt / Store In
						</h1>
						<p className="text-xs text-slate-500">
							Track, monitor and manage material lifting activities.
						</p>
					</div>
				</div>
				<div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
					<KpiCard
						title="Total POs"
						value={kpis.totalPOs}
						icon={Package}
						color="#0866DC"
					/>
					<KpiCard
						title="Completed"
						value={kpis.totalCompleted}
						icon={CheckCircle2}
						color="#15803D"
					/>
					<KpiCard
						title="Pending"
						value={kpis.totalPending}
						icon={Clock}
						color="#0866DC"
						onClick={() => kpiStatus("")}
					/>
					<KpiCard
						title="Overdue"
						value={kpis.overdue}
						icon={AlertTriangle}
						color="#DC2626"
						active={statusFilter === "overdue"}
						onClick={() => kpiStatus("overdue")}
					/>
					<KpiCard
						title="Due Today"
						value={kpis.todayCount}
						icon={Calendar}
						color="#EA580C"
						active={statusFilter === "today"}
						onClick={() => kpiStatus("today")}
					/>
					<KpiCard
						title="This Week"
						value={kpis.thisWeek}
						icon={Activity}
						color="#B45309"
						active={statusFilter === "this_week"}
						onClick={() => kpiStatus("this_week")}
					/>
					<KpiCard
						title="This Month"
						value={kpis.thisMonth}
						icon={TrendingUp}
						color="#7C3AED"
					/>
					<KpiCard
						title="Vendors"
						value={uniqueVendors.length}
						icon={Users}
						color="#0866DC"
					/>
					<KpiCard
						title="Qty Ordered"
						value={kpis.totalQtyOrdered.toFixed(0)}
						icon={Package}
						color="#10243E"
					/>
					<KpiCard
						title="Qty Lifted"
						value={kpis.totalQtyLifted.toFixed(0)}
						icon={Truck}
						color="#15803D"
					/>
					<KpiCard
						title="Remaining"
						value={kpis.remainingQty.toFixed(0)}
						icon={AlertCircle}
						color="#D97706"
					/>
					<KpiCard
						title="Total Planned"
						value={kpis.totalPlanned}
						icon={BarChart2}
						color="#0866DC"
					/>
				</div>
				{(kpis.overdue > 0 || kpis.todayCount > 0) && (
					<div className="flex flex-wrap items-center gap-3 rounded-md border border-[var(--theme-border,#D5E3F5)] bg-white px-3 py-1.5 text-xs">
						<button
							type="button"
							className="flex items-center gap-1 text-red-600"
							onClick={() => kpiStatus("overdue")}
						>
							<AlertCircle size={14} />
							{kpis.overdue} overdue liftings
						</button>
						<span className="text-slate-300">|</span>
						<button
							type="button"
							className="flex items-center gap-1 text-orange-600"
							onClick={() => kpiStatus("today")}
						>
							<Clock size={14} />
							{kpis.todayCount} due today
						</button>
					</div>
				)}
				<div className="lift-toolbar flex flex-wrap items-center justify-between gap-2">
					<label className="lift-search">
						<Search size={15} className="shrink-0 text-[var(--theme-link,#0866DC)]" />
						<input
							className="lift-search-input"
							type="text"
							aria-label="Search records"
							placeholder="Search..."
							value={search}
							onChange={(e) => setSearch(e.target.value)}
						/>
					</label>
					<div className="flex flex-wrap items-center gap-2">
						<button
							type="button"
							className="lift-tab"
							data-active={tab === "pending"}
							onClick={() => switchTab("pending")}
						>
							Pending ({combinedPendingData.length})
						</button>
						<button
							type="button"
							className="lift-tab"
							data-active={tab === "history"}
							onClick={() => switchTab("history")}
						>
							History ({historyData.length})
						</button>
						<button
							ref={filterButton}
							type="button"
							aria-expanded={filterOpen}
							className="lift-tab inline-flex items-center gap-1.5"
							onClick={() => setFilterOpen(!filterOpen)}
						>
							<ListFilter size={14} /> Filter
							{filterCount ? ` (${filterCount})` : ""}
						</button>
						<button
							type="button"
							className="lift-tab inline-flex items-center gap-1.5"
							onClick={exportActive}
						>
							<Download size={14} /> CSV
						</button>
						<button
							type="button"
							className="lift-tab inline-flex items-center gap-1.5"
							disabled={loading}
							data-workspace-refresh
							onClick={fetchAllData}
						>
							<RefreshCw size={14} className={loading ? "animate-spin" : ""} />{" "}
							Refresh
						</button>
					</div>
					{filterOpen && (
						<div
							ref={filterRef}
							className="absolute right-0 top-full z-[100] mt-1 grid w-[min(340px,95vw)] gap-3 rounded-lg border border-[var(--theme-border,#D5E3F5)] bg-white p-3 shadow-lg"
						>
							<div className="flex items-center justify-between text-sm font-medium">
								Filters
								<button
									type="button"
									className="text-xs text-[var(--theme-link,#0866DC)]"
									onClick={clearFilters}
								>
									Clear All
								</button>
								<button
									type="button"
									aria-label="Close filters"
									onClick={() => setFilterOpen(false)}
								>
									<X size={15} />
								</button>
							</div>
							{selectFilter(
								"Firm Name",
								firmFilter,
								setFirmFilter,
								options(baseRows.map((r) => r.firmNameMatch)),
							)}
							{selectFilter(
								"Vendor Name",
								vendorFilter,
								setVendorFilter,
								options(baseRows.map((r) => r.vendorName)),
							)}
							{selectFilter(
								"Product",
								productFilter,
								setProductFilter,
								options(baseRows.flatMap(productsOf)),
							)}
							{tab === "pending" && (
								<label className="grid gap-1 text-xs">
									Lift Status
									<select
										className="lift-control"
										value={statusFilter}
										onChange={(e) => setStatusFilter(e.target.value)}
									>
										<option value="">All</option>
										{[
											["overdue", "Overdue"],
											["today", "Due Today"],
											["this_week", "This Week"],
											["partial", "Partial"],
											["pending", "Pending"],
										].map(([v, l]) => (
											<option key={v} value={v}>
												{l}
											</option>
										))}
									</select>
								</label>
							)}
							{tab === "pending" && (
								<label className="grid gap-1 text-xs">
									Date field
									<select
										className="lift-control"
										value={dateField}
										onChange={(e) => setDateField(e.target.value)}
									>
										<option value="planned">Planned Date</option>
										<option value="expected">Expected Date</option>
									</select>
								</label>
							)}
							<div className="grid grid-cols-2 gap-2">
								<label className="grid gap-1 text-xs">
									Date From
									<input
										type="date"
										className="lift-control w-full"
										value={dateFrom}
										onChange={(e) => setDateFrom(e.target.value)}
									/>
								</label>
								<label className="grid gap-1 text-xs">
									Date To
									<input
										type="date"
										className="lift-control w-full"
										value={dateTo}
										onChange={(e) => setDateTo(e.target.value)}
									/>
								</label>
							</div>
							<button
								type="button"
								className="lift-tab"
								data-active="true"
								onClick={() => setFilterOpen(false)}
							>
								Done
							</button>
						</div>
					)}
				</div>
				{tab === "history" && (
					<div className="flex gap-2">
						<button
							type="button"
							className="lift-tab"
							data-active={historyTab === "lifting"}
							onClick={() => {
								setHistoryTab("lifting");
								clearFilters();
							}}
						>
							Lifting History ({historyData.length})
						</button>
						<button
							type="button"
							className="lift-tab"
							data-active={historyTab === "receipt"}
							onClick={() => {
								setHistoryTab("receipt");
								clearFilters();
							}}
						>
							Material Receipt History ({siHistoryData.length})
						</button>
					</div>
				)}
				{tab === "pending" ? (
					<CompactTable
						data={filteredRows as CombinedPendingRow[]}
						columns={combinedColumns}
						loading={loading}
						total={baseRows.length}
					/>
				) : historyTab === "lifting" ? (
					<CompactTable
						data={filteredRows as HistoryData[]}
						columns={historyColumns}
						loading={loading}
						total={baseRows.length}
					/>
				) : (
					<CompactTable
						data={filteredRows as SIHistoryData[]}
						columns={siHistoryColumns}
						loading={loading}
						total={baseRows.length}
					/>
				)}
				{/* ── Action Modal (existing form, kept intact) ────── */}
				{(selectedIndent || selectedHistory) && (
					<DialogContent
						className="lift-dialog purchase-update-dialog max-h-[95vh] overflow-hidden bg-white text-[var(--theme-text,#10243E)]"
						style={{ maxWidth: "1100px", width: "95vw" }}
					>
						<Form {...form}>
							<form
								onSubmit={form.handleSubmit(onSubmit, onError)}
								className="purchase-update-form"
							>
								<DialogHeader className="purchase-update-header">
									<DialogTitle className="text-lg font-semibold flex items-center gap-2 text-[var(--theme-link,#0866DC)] border-b pb-3">
										<ShoppingCart size={22} />
										{selectedHistory
											? "Edit History Purchase Details"
											: "Update Purchase Details"}
									</DialogTitle>
								</DialogHeader>
<div className="purchase-update-body space-y-3">
								<div className="grid grid-cols-2 md:grid-cols-3 gap-2 bg-muted/50 p-3 rounded-lg border">
									{[
										[
											"Indent Number",
											selectedIndent?.indentNo || selectedHistory?.indentNo,
										],
										[
											"PO Number",
											selectedIndent?.poNumber || selectedHistory?.poNumber,
										],
										[
											"Vendor",
											selectedIndent?.vendorName ||
												selectedHistory?.vendorName ||
												"-",
										],
									].map(([label, value]) => (
										<div key={label} className="space-y-1">
											<p className="text-xs text-muted-foreground">{label}</p>
											<p className="text-sm font-medium">{value}</p>
										</div>
									))}
								</div>

								{/* Product table */}
								<div className="border rounded-lg overflow-auto max-h-[272px] ">
									<table className="w-full text-sm">
										<thead className="bg-muted/50 border-b">
											<tr>
												<th className="px-4 py-3 text-left font-semibold">
													Product
												</th>
												<th className="px-4 py-3 text-right font-semibold">
													Rate
												</th>
												<th className="px-4 py-3 text-right font-semibold">
													Tax%
												</th>
												<th className="px-4 py-3 text-right font-semibold">
													Eff.Rate
												</th>
												<th className="px-4 py-3 text-right font-semibold">
													Pending
												</th>
												<th className="px-4 py-3 text-center font-semibold">
													UOM
												</th>
												<th className="px-4 py-3 text-right font-semibold w-32">
													Lift Qty
												</th>
												<th className="px-4 py-3 text-right font-semibold">
													Amount
												</th>
												<th className="px-4 py-3 text-center font-semibold w-16">
													Del
												</th>
											</tr>
										</thead>
										<tbody className="divide-y">
											{fields.map((field, index) => {
												const rate =
													parseFloat(
														String(field.approvedRate).replace(/[^0-9.-]/g, ""),
													) || 0;
												const tax = Number(field.taxValue) || 0;
												const effectiveRate =
													field.withTax === "No"
														? rate * (1 + tax / 100)
														: rate;
												const liftQty =
													Number(itemsWatcher?.[index]?.liftQty) || 0;
												return (
													<tr key={field.id} className="hover:bg-muted/20">
														<td className="px-4 py-3">
															<div className="font-medium">{field.product}</div>
															<div className="text-[10px] text-muted-foreground">
																PO: {field.poNumber} | Indent: {field.indentNo}
															</div>
														</td>
														<td className="px-4 py-3 text-right text-muted-foreground">
															₹{rate.toLocaleString()}
														</td>
														<td className="px-4 py-3 text-right text-muted-foreground">
															{tax}%
														</td>
														<td className="px-4 py-3 text-right text-[var(--theme-link,#0866DC)] font-medium">
															₹
															{effectiveRate.toLocaleString(undefined, {
																minimumFractionDigits: 2,
																maximumFractionDigits: 2,
															})}
														</td>
														<td className="px-4 py-3 text-right">
															{field.pendingLiftQty}
														</td>
														<td className="px-4 py-3 text-center text-xs text-muted-foreground">
															{field.uom || "-"}
														</td>
														<td className="px-4 py-3">
															<FormField
																control={form.control}
																name={`items.${index}.liftQty`}
																render={({ field: f }) => (
																	<FormItem>
																		<FormControl>
																			<Input
																				type="number"
																				{...f}
																				className={`h-6 text-right ${form.formState.errors.items?.[index]?.liftQty ? "border-destructive" : ""}`}
																				max={field.pendingLiftQty}
																			/>
																		</FormControl>
																		<FormMessage className="text-[10px]" />
																	</FormItem>
																)}
															/>
														</td>
														<td className="px-4 py-3 text-right font-medium text-[var(--theme-link,#0866DC)]">
															₹{(effectiveRate * liftQty).toLocaleString()}
														</td>
														<td className="px-4 py-3 text-center">
															<Button
																type="button"
																variant="ghost"
																size="icon"
																className="h-8 w-8 text-destructive hover:bg-destructive/10"
																onClick={() => remove(index)}
															>
																<X size={16} />
															</Button>
														</td>
													</tr>
												);
											})}
										</tbody>
										<tfoot className="bg-muted/30 border-t font-bold">
											<tr>
												<td colSpan={6} className="px-4 py-3">
													Totals
												</td>
												<td className="px-4 py-3 text-right border-x">
													{itemsWatcher?.reduce(
														(s, i) => s + (Number(i.liftQty) || 0),
														0,
													) || 0}
												</td>
												<td
													className="px-4 py-3 text-right text-[var(--theme-link,#0866DC)]"
													colSpan={2}
												>
													₹
													{currentCalculatedTotal.toLocaleString(undefined, {
														minimumFractionDigits: 2,
														maximumFractionDigits: 2,
													})}
												</td>
											</tr>
										</tfoot>
									</table>
								</div>

								{/* Cancel section */}
								{selectedIndent && !showCancelQty ? (
									<div className="flex justify-between items-center border rounded-lg p-3 bg-orange-50 border-orange-200">
										<div>
											<h3 className="font-medium text-orange-800">
												Cancel Pending PO Quantity
											</h3>
											<p className="text-xs text-orange-600">Cancel quantity</p>
										</div>
										<Button
											type="button"
											variant="outline"
											className="border-orange-300 text-orange-700 hover:bg-orange-100"
											onClick={() => setShowCancelQty(true)}
										>
											Cancel Pending PO
										</Button>
									</div>
								) : selectedIndent ? (
									<div className="border rounded-lg p-3 bg-orange-50 border-orange-200 space-y-3">
										<div className="flex justify-between items-center">
											<h3 className="font-medium text-orange-800">
												Cancel Pending PO Quantity
											</h3>
											<Button
												type="button"
												variant="ghost"
												size="sm"
												onClick={() => {
													setShowCancelQty(false);
													setCancelQtyValue("");
												}}
											>
												<X size={16} />
											</Button>
										</div>
										<div className="grid md:grid-cols-2 gap-2 items-end">
											<div>
												<FormLabel className="text-orange-700 text-sm">
													Quantity to Cancel (Max:{" "}
													{selectedIndent.pendingPoQty || 0})
												</FormLabel>
												<Input
													type="number"
													placeholder="Enter quantity"
													min="0"
													max={selectedIndent.pendingPoQty}
													value={cancelQtyValue}
													onChange={(e) => setCancelQtyValue(e.target.value)}
													className="border-orange-300"
												/>
											</div>
											<Button
												type="button"
												variant="outline"
												className="border-orange-300 text-orange-700 hover:bg-orange-100 h-8"
												onClick={handleCancelQtySubmit}
											>
												Submit Cancel Only
											</Button>
										</div>
									</div>
								) : null}

								<FormField
									control={form.control}
									name="cancelPendingQty"
									render={({ field }) => (
										<FormItem className="hidden">
											<FormControl>
												<Input type="hidden" {...field} />
											</FormControl>
										</FormItem>
									)}
								/>

								{/* Bill Information */}
								<div className="purchase-detail-card">
									<div className="purchase-detail-heading">
										<FileText size={17} />
										<span>Bill Information</span>
									</div>
									<div className="purchase-detail-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
										<FormField
											control={form.control}
											name="billNo"
											render={({ field }) => (
												<FormItem className="min-w-0 space-y-1">
													<FormLabel>
														Bill Number{" "}
														<span className="text-destructive">*</span>
													</FormLabel>
													<FormControl>
														<Input
															{...field}
															className="purchase-detail-control"
															placeholder="Enter bill number"
														/>
													</FormControl>
													<FormMessage />
												</FormItem>
											)}
										/>
										<FormField
											control={form.control}
											name="billAmount"
											render={({ field }) => (
												<FormItem className="min-w-0 space-y-1">
													<FormLabel>
														Bill Amount (₹){" "}
														<span className="text-destructive">*</span>
													</FormLabel>
													<FormControl>
														<Input
															type="number"
															{...field}
															className="purchase-detail-control"
															disabled={!canEditHistory}
														/>
													</FormControl>
													<FormMessage />
												</FormItem>
											)}
										/>
										<FormField
											control={form.control}
											name="billRemark"
											render={({ field }) => (
												<FormItem className="min-w-0 space-y-1">
													<FormLabel>Bill Remark</FormLabel>
													<FormControl>
														<Input
															{...field}
															className="purchase-detail-control"
															placeholder="Enter remark"
														/>
													</FormControl>
												</FormItem>
											)}
										/>
										<FormField
											control={form.control}
											name="billCopy"
											render={({ field: { onChange, ...field } }) => (
												<FormItem className="min-w-0 space-y-1">
													<FormLabel>
														Bill Copy (Image/PDF){" "}
														<span className="text-destructive">*</span>
													</FormLabel>
													<div className="relative min-w-0">
														<FormControl>
														<Input
															className="purchase-detail-upload"
															data-file-selected={field.value instanceof File ? "true" : undefined}
													type="file"
															accept="image/*,.pdf"
															onChange={(e) => onChange(e.target.files?.[0])}
															{...field}
															value={undefined}
														/>
													</FormControl>
                                                        {field.value instanceof File && (
                                                            <button type="button" aria-label="Remove selected file" title="Remove selected file"
                                                                className="absolute right-1 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-red-50 hover:text-red-600"
                                                                onClick={(e) => {
                                                                    const input = e.currentTarget.parentElement?.querySelector('input[type="file"]') as HTMLInputElement | null;
                                                                    if (input) input.value = "";
                                                                    onChange(undefined);
                                                                }}>
                                                                <X size={16} />
                                                            </button>
                                                        )}
                                                    </div>
													<FormMessage />
												</FormItem>
											)}
										/>
									</div>
								</div>

								{/* Receiving & Quality Check */}
								<div className="purchase-detail-card">
									<div className="purchase-detail-heading">
										<Package size={17} />
										<span>Receiving & Quality Check</span>
									</div>
									<div className="purchase-detail-grid grid grid-cols-1 md:grid-cols-3 gap-3">
										<FormField
											control={form.control}
											name="location"
											render={({ field }) => (
												<FormItem className="min-w-0 space-y-1">
													<FormLabel>
														Storage Location{" "}
														<span className="text-destructive">*</span>
													</FormLabel>
													<FormControl>
														<Input
															{...field}
															className="purchase-detail-control"
															placeholder="Enter location"
														/>
													</FormControl>
													<FormMessage />
												</FormItem>
											)}
										/>
										<FormField
											control={form.control}
											name="damageOrder"
											render={({ field }) => (
												<FormItem className="min-w-0 space-y-1">
													<FormLabel>
														Physical Check{" "}
														<span className="text-destructive">*</span>
													</FormLabel>
													<Select
														onValueChange={field.onChange}
														value={field.value}
													>
														<FormControl>
															<SelectTrigger className="purchase-detail-control">
																<SelectValue placeholder="Select" />
															</SelectTrigger>
														</FormControl>
														<SelectContent>
															<SelectItem value="Yes">OK</SelectItem>
															<SelectItem value="No">Not OK</SelectItem>
														</SelectContent>
													</Select>
													<FormMessage />
												</FormItem>
											)}
										/>
										<FormField
											control={form.control}
											name="quantityAsPerBill"
											render={({ field }) => (
												<FormItem className="min-w-0 space-y-1">
													<FormLabel>
														Qty Matches Bill?{" "}
														<span className="text-destructive">*</span>
													</FormLabel>
													<Select
														onValueChange={field.onChange}
														value={field.value}
													>
														<FormControl>
															<SelectTrigger className="purchase-detail-control">
																<SelectValue placeholder="Select" />
															</SelectTrigger>
														</FormControl>
														<SelectContent>
															<SelectItem value="Yes">Yes</SelectItem>
															<SelectItem value="No">No</SelectItem>
														</SelectContent>
													</Select>
													<FormMessage />
												</FormItem>
											)}
										/>
										<FormField
											control={form.control}
											name="priceAsPerPoCheck"
											render={({ field }) => (
												<FormItem className="min-w-0 space-y-1">
													<FormLabel>
														Price as per PO?{" "}
														<span className="text-destructive">*</span>
													</FormLabel>
													<Select
														onValueChange={field.onChange}
														value={field.value}
													>
														<FormControl>
															<SelectTrigger className="purchase-detail-control">
																<SelectValue placeholder="Select" />
															</SelectTrigger>
														</FormControl>
														<SelectContent>
															<SelectItem value="Yes">Yes</SelectItem>
															<SelectItem value="No">No</SelectItem>
														</SelectContent>
													</Select>
													<FormMessage />
												</FormItem>
											)}
										/>
										<FormField
											control={form.control}
											name="photoOfProduct"
											render={({ field: { onChange, ...field } }) => (
												<FormItem className="min-w-0 space-y-1">
													<FormLabel>
														Photo of Product{" "}
														<span className="text-destructive">*</span>
													</FormLabel>
													<div className="relative min-w-0">
														<FormControl>
														<Input
															className="purchase-detail-upload"
															data-file-selected={field.value instanceof File ? "true" : undefined}
													type="file"
															accept="image/*"
															onChange={(e) => onChange(e.target.files?.[0])}
															{...field}
															value={undefined}
														/>
													</FormControl>
                                                        {field.value instanceof File && (
                                                            <button type="button" aria-label="Remove selected file" title="Remove selected file"
                                                                className="absolute right-1 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-red-50 hover:text-red-600"
                                                                onClick={(e) => {
                                                                    const input = e.currentTarget.parentElement?.querySelector('input[type="file"]') as HTMLInputElement | null;
                                                                    if (input) input.value = "";
                                                                    onChange(undefined);
                                                                }}>
                                                                <X size={16} />
                                                            </button>
                                                        )}
                                                    </div>
													<FormMessage />
												</FormItem>
											)}
										/>
										<FormField
											control={form.control}
											name="remark"
											render={({ field }) => (
												<FormItem className="min-w-0 space-y-1">
													<FormLabel>Remark</FormLabel>
													<FormControl>
														<textarea
															className="purchase-detail-control w-full border px-3 py-2 text-sm resize-y"
															placeholder="Enter remark"
															{...field}
														/>
													</FormControl>
												</FormItem>
											)}
										/>
									</div>
								</div>

								</div>
<DialogFooter className="purchase-update-footer border-t bg-white py-2">
									<div className="mr-auto text-xs text-slate-500">
										Total Bill Amount{" "}
										<div className="text-base font-semibold text-[var(--theme-link,#0866DC)]">
											{money(currentCalculatedTotal)}
										</div>
									</div>
									<Button
										type="button"
										variant="outline"
										onClick={() => handleOpenChange(false)}
									>
										Close
									</Button>
									<Button
										type="submit"
										disabled={form.formState.isSubmitting}
										className="min-w-[120px]"
									>
										{form.formState.isSubmitting && (
											<Loader size={18} className="mr-2" />
										)}
										Update
									</Button>
								</DialogFooter>
							</form>
						</Form>
					</DialogContent>
				)}
			</Dialog>

			{/* ── StoreIn Dialog ─────────────────────────────────── */}
			<Dialog
				open={openSIDialog}
				onOpenChange={(open) => {
					setOpenSIDialog(open);
					if (!open) setSelectedSI(null);
				}}
			>
				{selectedSI && (
					<DialogContent className="lift-dialog sm:max-w-3xl max-h-[90vh] overflow-y-auto bg-white text-[var(--theme-text,#10243E)]">
						<Form {...siForm}>
							<form
								onSubmit={siForm.handleSubmit(onSISubmit, () =>
									toast.error("Please select a status"),
								)}
								className="space-y-3"
							>
								<DialogHeader className="border-b pb-4">
									<div className="flex items-center gap-3">
										<div className="p-2 bg-[var(--theme-wash,#DBEAFE)] rounded-lg">
											<Truck className="w-6 h-6 text-[var(--theme-link,#0866DC)]" />
										</div>
										<div>
											<DialogTitle className="text-lg font-semibold">
												Store In Processing
											</DialogTitle>
											<p className="text-xs font-medium text-muted-foreground">
												Verify and confirm receipt of material for Lift #
												{selectedSI.liftNumber}
											</p>
										</div>
									</div>
								</DialogHeader>

								<div className="space-y-3 py-2">
									{/* Record Info */}
									<div className="bg-slate-50/50 rounded-lg border border-slate-100 p-3 ">
										<div className="flex items-center gap-2 mb-3 border-b border-slate-200/50 pb-2">
											<Package className="w-4 h-4 text-slate-400" />
											<h4 className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">
												Record Information
											</h4>
										</div>
										<div className="grid grid-cols-2 md:grid-cols-4 gap-2">
											<div className="space-y-1">
												<p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">
													Vendor
												</p>
												<p
													className="text-xs font-bold text-slate-900 line-clamp-1"
													title={selectedSI.vendorName}
												>
													{selectedSI.vendorName}
												</p>
											</div>
											<div className="space-y-1">
												<p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">
													PO Number
												</p>
												<p className="text-xs font-black text-[var(--theme-link,#0866DC)]">
													{selectedSI.poNumber || "—"}
												</p>
											</div>
											<div className="space-y-1">
												<p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">
													Bill Number
												</p>
												<p className="text-xs font-bold text-slate-900">
													{selectedSI.billNo || "N/A"}
												</p>
											</div>
											<div className="space-y-1 text-right">
												<p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">
													Bill Amount
												</p>
												<p className="text-sm font-black text-emerald-600">
													₹
													{selectedSI.billAmount?.toLocaleString("en-IN") ||
														"0"}
												</p>
											</div>
										</div>
									</div>

									{/* Products in shipment (read-only) */}
									{(selectedSI.originalItems?.length || 0) > 0 && (
										<div className="border rounded-lg overflow-auto max-h-[272px]">
											<div className="bg-muted/50 px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-500 border-b">
												Products in this shipment (
												{selectedSI.originalItems.length})
											</div>
											<table className="w-full text-sm">
												<thead className="bg-muted/30 border-b">
													<tr>
														<th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">
															#
														</th>
														<th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">
															Lift No.
														</th>
														<th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">
															Product
														</th>
														<th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">
															Indent No.
														</th>
														<th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">
															Qty
														</th>
													</tr>
												</thead>
												<tbody className="divide-y">
													{selectedSI.originalItems.map(
														(item: any, idx: number) => (
															<tr key={idx} className="hover:bg-muted/20">
																<td className="px-3 py-2 text-xs text-slate-400">
																	{idx + 1}
																</td>
																<td className="px-3 py-2 text-xs text-muted-foreground">
																	{item.liftNumber}
																</td>
																<td className="px-3 py-2 text-xs font-medium">
																	{item.productName}
																</td>
																<td className="px-3 py-2 text-xs text-muted-foreground">
																	{item.indentNo}
																</td>
																<td className="px-3 py-2 text-xs text-right font-semibold">
																	{item.qty}
																</td>
															</tr>
														),
													)}
												</tbody>
											</table>
										</div>
									)}

									{/* Store Verification Results (read-only from lift stage) */}
									<div className="space-y-3">
										<div className="flex items-center gap-2 px-1">
											<CheckCircle2 className="w-4 h-4 text-amber-500" />
											<h4 className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">
												Store Verification Results (from Lift)
											</h4>
										</div>
										<div className="grid grid-cols-1 md:grid-cols-3 gap-3">
											{(() => {
												const first = selectedSI.originalItems?.[0] as any;
												const damage = first?.damageOrder;
												const qtyMatch = first?.quantityAsPerBill;
												const priceMatch = first?.priceAsPerPoCheck;
												return (
													<>
														<div
															className={`p-3 rounded-lg border flex flex-col gap-1 ${damage === "No" ? "bg-red-50 border-red-100" : "bg-slate-50 border-slate-100"}`}
														>
															<span className="text-[10px] font-bold text-slate-400 uppercase">
																Physical Check
															</span>
															<div className="flex items-center justify-between">
																<span
																	className={`text-xs font-black ${damage === "No" ? "text-red-700" : "text-slate-700"}`}
																>
																	{damage === "No"
																		? "Damaged"
																		: damage === "Yes"
																			? "Good"
																			: "—"}
																</span>
																{damage === "No" ? (
																	<X className="w-3 h-3 text-red-500" />
																) : damage === "Yes" ? (
																	<CheckCircle2 className="w-3 h-3 text-emerald-500" />
																) : null}
															</div>
														</div>
														<div
															className={`p-3 rounded-lg border flex flex-col gap-1 ${qtyMatch === "No" ? "bg-red-50 border-red-100" : "bg-slate-50 border-slate-100"}`}
														>
															<span className="text-[10px] font-bold text-slate-400 uppercase">
																Qty Matching
															</span>
															<div className="flex items-center justify-between">
																<span
																	className={`text-xs font-black ${qtyMatch === "No" ? "text-red-700" : "text-slate-700"}`}
																>
																	{qtyMatch === "No"
																		? "Mismatch"
																		: qtyMatch === "Yes"
																			? "Matches"
																			: "—"}
																</span>
																{qtyMatch === "No" ? (
																	<X className="w-3 h-3 text-red-500" />
																) : qtyMatch === "Yes" ? (
																	<CheckCircle2 className="w-3 h-3 text-emerald-500" />
																) : null}
															</div>
														</div>
														<div
															className={`p-3 rounded-lg border flex flex-col gap-1 ${priceMatch === "No" ? "bg-red-50 border-red-100" : "bg-slate-50 border-slate-100"}`}
														>
															<span className="text-[10px] font-bold text-slate-400 uppercase">
																Price Matching
															</span>
															<div className="flex items-center justify-between">
																<span
																	className={`text-xs font-black ${priceMatch === "No" ? "text-red-700" : "text-slate-700"}`}
																>
																	{priceMatch === "No"
																		? "Mismatch"
																		: priceMatch === "Yes"
																			? "Matches"
																			: "—"}
																</span>
																{priceMatch === "No" ? (
																	<X className="w-3 h-3 text-red-500" />
																) : priceMatch === "Yes" ? (
																	<CheckCircle2 className="w-3 h-3 text-emerald-500" />
																) : null}
															</div>
														</div>
													</>
												);
											})()}
										</div>
										{(selectedSI.originalItems?.[0] as any)?.remark && (
											<div className="bg-amber-50/50 rounded-lg border border-amber-100/50 p-3">
												<div className="flex items-start gap-3">
													<AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
													<div className="space-y-1">
														<p className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">
															Inspector Remarks
														</p>
														<p className="text-xs text-amber-900 font-medium italic">
															"{(selectedSI.originalItems[0] as any).remark}"
														</p>
													</div>
												</div>
											</div>
										)}
									</div>

									{/* Decision */}
									<div className="bg-white rounded-lg border p-3 space-y-3">
										<div className="flex items-center gap-2">
											<TrendingUp className="w-4 h-4 text-[var(--theme-link,#0866DC)]" />
											<h4 className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">
												Store In Decision
											</h4>
										</div>
										<div className="grid grid-cols-1 md:grid-cols-2 gap-2">
											<FormField
												control={siForm.control}
												name="status"
												render={({ field }) => (
													<FormItem className="space-y-1">
														<FormLabel className="text-[10px] font-bold uppercase text-slate-400 pl-1">
															Receiving Status{" "}
															<span className="text-destructive">*</span>
														</FormLabel>
														<FormControl>
															<div className="flex flex-wrap gap-3 py-2">
																{(["Received", "Not Received"] as const).map(
																	(v) => (
																		<label
																			key={v}
																			className="flex cursor-pointer items-center gap-1.5 text-xs"
																		>
																			<input
																				type="radio"
																				name={field.name}
																				checked={field.value === v}
																				onChange={() => field.onChange(v)}
																			/>
																			{v}
																		</label>
																	),
																)}
															</div>
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>
											<FormField
												control={siForm.control}
												name="remark"
												render={({ field }) => (
													<FormItem className="space-y-1">
														<FormLabel className="text-[10px] font-bold uppercase text-slate-400 pl-1">
															Remarks
														</FormLabel>
														<FormControl>
															<Input
																placeholder="Add remarks..."
																{...field}
																className="h-8 border-slate-200"
															/>
														</FormControl>
													</FormItem>
												)}
											/>
										</div>
									</div>
								</div>

								<DialogFooter className="sticky bottom-0 z-10 border-t bg-white py-2">
									<Button
										type="button"
										variant="ghost"
										className="h-8 text-slate-500 font-semibold"
										onClick={() => {
											setOpenSIDialog(false);
											setSelectedSI(null);
										}}
									>
										Cancel
									</Button>
									<Button
										type="submit"
										disabled={
											siForm.formState.isSubmitting || !siForm.watch("status")
										}
										className={`h-8 px-8 font-black transition-all  ${siForm.watch("status") === "Not Received" ? "bg-red-600 hover:bg-red-700" : "bg-[#0866DC] hover:bg-[#0756BA]"}`}
									>
										{siForm.formState.isSubmitting ? (
											<Loader size={16} color="white" className="mr-2" />
										) : (
											<CheckCircle2 className="w-4 h-4 mr-2" />
										)}
										Confirm Store In
									</Button>
								</DialogFooter>
							</form>
						</Form>
					</DialogContent>
				)}
			</Dialog>
		</div>
	);
}
