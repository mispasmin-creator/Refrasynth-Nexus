import { permissionColumns } from "@/components/ui/permission-columns";
import {
	flexRender,
	getCoreRowModel,
	useReactTable,
	type ColumnDef,
	type Row,
} from "@tanstack/react-table";
import { useEffect, useState, useRef } from "react";

import {
	storeInDecisionSchema,
	submitStoreInSelection,
	type StoreInDecisions,
} from "@/lib/storeInDecision";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { supabase } from "@/lib/supabase";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "../ui/dialog";
import {
	Truck,
	Search,
	ListFilter,
	Download,
	X,
	ChevronDown,
	ChevronUp,
	Package,
	CheckCircle2,
	TrendingUp,
} from "lucide-react";
import { Button } from "../ui/button";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "../ui/form";
import { PuffLoader as Loader } from "react-spinners";
// import { toast } from "sonner";
import { toast } from "react-toastify";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "../ui/select";
import { Input } from "../ui/input";

import { useAuth } from "@/context/AuthContext";
import { departmentMatches } from "@/lib/access";

import { formatDateTime, parseCustomDate } from "@/lib/utils";

import {
	fetchStoreInRecords,
	type StoreInRecord,
} from "@/services/storeInService";

interface StoreInPendingData {
	liftNumber: string;
	indentNo: string;
	billNo: string;
	vendorName: string;
	productName: string;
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
	qty: number;
	priceAsPerPo: number;
	remark: string;
	poCopy: string;
	billStatus: string;
	leadTimeToLiftMaterial: number;
	discountAmount: number;
	firmNameMatch: string;
	department: string;
	planned6Date: string;
	timestamp: string;
	products?: string[];
	indentNumbers?: string[];
	originalItems?: StoreInRecord[];
}

interface StoreInHistoryData {
	receivedQuantity: number;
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
	billNumber: string;
	anyTransport: string;
	transportingAmount: number;
	timestamp: string;
	leadTimeToLiftMaterial: number;
	discountAmount: number;
	billReceived: string;
	billImage: string;
	firmNameMatch: string;
	department: string;
	planned6Date: string;
}

type RecieveItemsData = StoreInPendingData;
type HistoryData = StoreInHistoryData;

const formatPlannedDate = (dateString: string) => {
	if (!dateString || dateString.trim() === "") return "";
	try {
		if (dateString.includes("/")) return dateString;
		const dateObj = new Date(dateString);
		if (isNaN(dateObj.getTime())) return dateString;
		const day = String(dateObj.getDate()).padStart(2, "0");
		const month = String(dateObj.getMonth() + 1).padStart(2, "0");
		const year = String(dateObj.getFullYear()).slice(-2);
		return `${day}/${month}/${year}`;
	} catch {
		return dateString;
	}
};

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
	if (products.length === 1) return <span>{products[0]}</span>;
	return (
		<div>
			<button
				type="button"
				aria-expanded={open}
				className="hod-small hod-outline"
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
							className="rounded border border-[var(--theme-border,#D5E3F5)] bg-white px-2 py-1 text-xs"
						>
							{items?.[i]?.indentNumber || items?.[i]?.indentNo || ""} {product}{" "}
							{items?.[i]?.qty != null
								? ` · ${items[i].qty} ${items[i].uom || ""}`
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
		getRowId: (r, index) =>
			JSON.stringify([
				(r as any).firmNameMatch,
				(r as any).poNumber,
				(r as any).liftNumber,
				(r as any).billNo,
				(r as any).indentNo,
				index,
			]),
	});
	return (
		<div className="hod-table-wrap rounded-lg border border-[var(--theme-border,#D5E3F5)] bg-white">
			<div
				className="hod-scroll"
				style={{ maxHeight: data.length > 8 ? 32 + 8 * 30 : undefined }}
			>
				<table className="hod-table">
					<thead>
						{table.getHeaderGroups().map((g) => (
							<tr key={g.id}>
								{g.headers.map((h) => (
									<th
										key={h.id}
										className={
											["Action", "Edit"].includes(
												String(h.column.columnDef.header),
											)
												? "hod-sticky"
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
										className={
											["Action", "Edit"].includes(
												String(c.column.columnDef.header),
											)
												? "hod-sticky"
												: ""
										}
									>
										{flexRender(c.column.columnDef.cell, c.getContext())}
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

export default function HODCheck() {
	const { user } = useAuth();

	const [tableData, setTableData] = useState<StoreInPendingData[]>([]);
	const [historyData, setHistoryData] = useState<StoreInHistoryData[]>([]);
	const [selectedIndent, setSelectedIndent] =
		useState<StoreInPendingData | null>(null);
	const [openDialog, setOpenDialog] = useState(false);
	const [indentLoading, setIndentLoading] = useState(false);
	const [receivedLoading, setReceivedLoading] = useState(false);
	const [storeInRecords, setStoreInRecords] = useState<StoreInRecord[]>([]);

	const fetchAllData = async () => {
		setIndentLoading(true);
		setReceivedLoading(true);
		try {
			const storeIns = await fetchStoreInRecords();
			setStoreInRecords(storeIns);
		} catch (error) {
			console.error("Failed to fetch data:", error);
			toast.error("Failed to load data");
		} finally {
			setIndentLoading(false);
			setReceivedLoading(false);
		}
	};

	useEffect(() => {
		fetchAllData();
	}, []);

	useEffect(() => {
		const filteredByFirm = storeInRecords.filter(
			(item) =>
				(user.firmNameMatch.toLowerCase() === "all" ||
					item.firmNameMatch === user.firmNameMatch) &&
				departmentMatches(user, item.department),
		);

		const latestRecords: any[] = [];
		const seen = new Set<string>();
		for (const item of filteredByFirm) {
			const key = String(item.id);
			if (!seen.has(key)) {
				seen.add(key);
				latestRecords.push(item);
			}
		}

		const groupedMap = new Map<string, any>();
		const pendingItems = latestRecords.filter(
			(i) => i.planned6 !== "" && i.actual6 === "",
		);

		pendingItems.forEach((i) => {
			const billNo = String(i.billNo || "");
			const key = JSON.stringify([
				i.firmNameMatch,
				i.poNumber,
				i.vendorName,
				billNo || i.liftNumber,
			]);
			if (!groupedMap.has(key)) {
				groupedMap.set(key, {
					liftNumber: i.liftNumber || "",
					indentNo: i.indentNo || "",
					billNo: billNo,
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
					department: "",
					planned6Date: i.planned6 || "",
					timestamp: i.timestamp || "",
					priceAsPerPo: i.priceAsPerPo || 0,
					remark: i.remark || "",
					products: [],
					indentNumbers: [],
					originalItems: [],
				});
			}
			const group = groupedMap.get(key);
			group.qty += Number(i.qty) || 0;
			// One bill can carry items from several departments; list each once.
			if (
				i.department &&
				!group.department.split(", ").includes(i.department)
			) {
				group.department = group.department
					? `${group.department}, ${i.department}`
					: i.department;
			}
			group.products.push(i.productName);
			group.indentNumbers.push(i.indentNo);
			group.originalItems.push(i);
		});

		setTableData(Array.from(groupedMap.values()));
	}, [storeInRecords, user.firmNameMatch, user.department]);

	useEffect(() => {
		const filteredByFirm = storeInRecords.filter(
			(item) =>
				(user.firmNameMatch.toLowerCase() === "all" ||
					item.firmNameMatch === user.firmNameMatch) &&
				departmentMatches(user, item.department),
		);

		const latestRecords: any[] = [];
		const seen = new Set<string>();
		for (const item of filteredByFirm) {
			const key = String(item.id);
			if (!seen.has(key)) {
				seen.add(key);
				latestRecords.push(item);
			}
		}

		setHistoryData(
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
					receivedQuantity: i.receivedQuantity || 0,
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
					billNumber: i.billNumber || String(i.billNo) || "",
					anyTransport: i.transportationInclude || "",
					transportingAmount: i.amount || 0,
					timestamp: i.timestamp
						? formatDateTime(parseCustomDate(i.timestamp))
						: "",
					leadTimeToLiftMaterial: i.leadTimeToLiftMaterial || 0,
					discountAmount: i.discountAmount || 0,
					billReceived: i.billStatus || "",
					billImage: i.photoOfBill || "",
					firmNameMatch: i.firmNameMatch || "",
					department: i.department || "",
					planned6Date: i.planned6 || "",
				})),
		);
	}, [storeInRecords, user.firmNameMatch, user.department]);

	const checkText = (v: string, yes: string, no: string) => (
		<span
			className={
				v === "Yes"
					? "text-emerald-700"
					: v === "No"
						? "text-red-600"
						: "text-slate-500"
			}
		>
			{v === "Yes" ? yes : v === "No" ? no : "Not Checked"}
		</span>
	);
	const textWrapCell = ({ getValue }: { getValue: () => any }) => {
		const value = getValue();
		return <div className="whitespace-nowrap">{value?.toString() || "-"}</div>;
	};

	const columns: ColumnDef<RecieveItemsData>[] = [
		...(permissionColumns([
					{
						header: "Action",
						cell: ({ row }: { row: Row<RecieveItemsData> }) => (
							<DialogTrigger asChild>
								<Button
									variant="outline"
									onClick={() => setSelectedIndent(row.original)}
								>
									Store In
								</Button>
							</DialogTrigger>
						),
					},
				], "pending", "approve")),
		{
			accessorKey: "timestamp",
			header: "Timestamp",
			cell: ({ getValue }) => (
				<div>
					{getValue() ? formatDateTime(parseCustomDate(getValue())) : "-"}
				</div>
			),
		},
		{ accessorKey: "poNumber", header: "PO Number", cell: textWrapCell },
		{ accessorKey: "vendorName", header: "Vendor Name", cell: textWrapCell },
		{ accessorKey: "billNo", header: "Bill No.", cell: textWrapCell },
		{
			accessorKey: "products",
			header: "Products",
			cell: ({ row }) => {
				const products = row.original.products || [];
				return (
					<ProductList products={products} items={row.original.originalItems} />
				);
			},
		},
		{ accessorKey: "firmNameMatch", header: "Firm Name", cell: textWrapCell },
		{ accessorKey: "department", header: "Department", cell: textWrapCell },
		{
			accessorKey: "billStatus",
			header: "Bill Status",
			cell: ({ getValue }) => {
				const status = getValue() as string;
				return (
					<span
						className={`rounded px-2 py-0.5 ${status === "Bill Received" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
					>
						{status || "Unknown"}
					</span>
				);
			},
		},
		{
			accessorKey: "billAmount",
			header: "Bill Amount",
			cell: ({ getValue }) => money(Number(getValue()) || 0),
		},
		{
			accessorKey: "discountAmount",
			header: "Discount Amount",
			cell: ({ getValue }) => money(Number(getValue()) || 0),
		},
		{ accessorKey: "qty", header: "Qty" },
		{ accessorKey: "leadTimeToLiftMaterial", header: "Lead Time To Lift" },
		{ accessorKey: "typeOfBill", header: "Type Of Bill", cell: textWrapCell },
		{ accessorKey: "paymentType", header: "Payment Type", cell: textWrapCell },
		{
			accessorKey: "advanceAmountIfAny",
			header: "Advance",
			cell: ({ getValue }) => money(Number(getValue()) || 0),
		},
		{
			accessorKey: "photoOfBill",
			header: "Photo Of Bill",
			cell: ({ row }) => {
				const photo = row.original.photoOfBill;
				return photo ? (
					<a
						href={photo}
						target="_blank"
						rel="noopener noreferrer"
						className="hod-small hod-outline"
					>
						View
					</a>
				) : (
					<span className="text-slate-400">—</span>
				);
			},
		},
		{
			accessorKey: "transportationInclude",
			header: "Transporter",
			cell: textWrapCell,
		},
		{
			accessorKey: "amount",
			header: "Freight Amount",
			cell: ({ getValue }) => money(Number(getValue()) || 0),
		},
		{
			accessorKey: "planned6Date",
			header: "Planned Date",
			cell: ({ row }) => formatPlannedDate(row.original.planned6Date),
		},
	];

	const historyColumns: ColumnDef<HistoryData>[] = [
		{ accessorKey: "timestamp", header: "Timestamp" },
		{ accessorKey: "liftNumber", header: "Lift Number", cell: textWrapCell },
		{ accessorKey: "indentNo", header: "Indent No.", cell: textWrapCell },
		{ accessorKey: "poNumber", header: "PO Number", cell: textWrapCell },
		{ accessorKey: "firmNameMatch", header: "Firm Name", cell: textWrapCell },
		{ accessorKey: "department", header: "Department", cell: textWrapCell },
		{ accessorKey: "vendorName", header: "Vendor Name", cell: textWrapCell },
		{ accessorKey: "productName", header: "Product Name", cell: textWrapCell },
		{
			accessorKey: "billStatus",
			header: "Bill Status",
			cell: ({ getValue }) => {
				const status = getValue() as string;
				return (
					<span
						className={`rounded px-2 py-0.5 ${status === "Bill Received" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
					>
						{status || "Unknown"}
					</span>
				);
			},
		},
		{ accessorKey: "billNo", header: "Bill No.", cell: textWrapCell },
		{ accessorKey: "qty", header: "Qty" },
		{
			accessorKey: "leadTimeToLiftMaterial",
			header: "Lead Time To Lift",
			cell: textWrapCell,
		},
		{ accessorKey: "typeOfBill", header: "Type Of Bill", cell: textWrapCell },
		{
			accessorKey: "billAmount",
			header: "Bill Amount",
			cell: ({ getValue }) => money(Number(getValue()) || 0),
		},
		{
			accessorKey: "discountAmount",
			header: "Discount",
			cell: ({ getValue }) => money(Number(getValue()) || 0),
		},
		{ accessorKey: "paymentType", header: "Payment Type", cell: textWrapCell },
		{
			accessorKey: "advanceAmountIfAny",
			header: "Advance",
			cell: ({ getValue }) => money(Number(getValue()) || 0),
		},
		{
			accessorKey: "photoOfBill",
			header: "Photo Of Bill",
			cell: ({ row }) => {
				const photo = row.original.photoOfBill;
				return photo ? (
					<a
						href={photo}
						target="_blank"
						rel="noopener noreferrer"
						className="hod-small hod-outline"
					>
						View
					</a>
				) : (
					<span className="text-slate-400">—</span>
				);
			},
		},
		{
			accessorKey: "transportationInclude",
			header: "Trans. Include",
			cell: textWrapCell,
		},
		{
			accessorKey: "transporterName",
			header: "Transporter",
			cell: textWrapCell,
		},
		{
			accessorKey: "amount",
			header: "Freight Amount",
			cell: ({ getValue }) => money(Number(getValue()) || 0),
		},
		{
			accessorKey: "receiveStatus",
			header: "Rec. Status",
			cell: ({ getValue }) => {
				const val = getValue() as string;
				if (val === "Not Received")
					return <span className="text-red-600 font-bold">Rejected</span>;
				if (val === "Received")
					return <span className="text-emerald-600 font-bold">Received</span>;
				return val || "-";
			},
		},
		{ accessorKey: "receivedQuantity", header: "Rec. Qty" },
		{
			accessorKey: "photoOfProduct",
			header: "Product Photo",
			cell: ({ row }) => {
				const photo = row.original.photoOfProduct;
				return photo ? (
					<a
						href={photo}
						target="_blank"
						rel="noopener noreferrer"
						className="hod-small hod-outline"
					>
						View
					</a>
				) : (
					<span className="text-slate-400">—</span>
				);
			},
		},
		{
			accessorKey: "damageOrder",
			header: "Physical Check",
			cell: ({ row }) => {
				return checkText(row.original.damageOrder, "Good", "Not Good");
			},
		},
		{
			accessorKey: "quantityAsPerBill",
			header: "Qty Match?",
			cell: ({ row }) =>
				checkText(row.original.quantityAsPerBill, "Match", "Mismatch"),
		},
		{
			accessorKey: "priceAsPerPoCheck",
			header: "Price Match?",
			cell: ({ row }) =>
				checkText(row.original.priceAsPerPoCheck, "Match", "Mismatch"),
		},
		{ accessorKey: "remark", header: "Remark", cell: textWrapCell },
		{
			accessorKey: "planned6Date",
			header: "Planned Date",
			cell: ({ row }) => formatPlannedDate(row.original.planned6Date),
		},
	];

	// ── Schema ──────────────────────────────────────────────
	const form = useForm<StoreInDecisions>({
		resolver: zodResolver(storeInDecisionSchema),
		defaultValues: { items: [] },
	});

	useEffect(() => {
		if (!openDialog) {
			form.reset({ items: [] });
		}
	}, [openDialog]);

	useEffect(() => {
		form.reset({ items: [] });
	}, [selectedIndent, form]);

	const selectedItems = form.watch("items") || [];
	const receivedCount = selectedItems.filter(
		(item) => item.status === "Received",
	).length;
	const rejectedCount = selectedItems.filter(
		(item) => item.status === "Not Received",
	).length;
	const decisionsComplete =
		selectedItems.length > 0 &&
		receivedCount + rejectedCount === selectedItems.length &&
		selectedItems.every(
			(item) => item.status !== "Not Received" || Boolean(item.remark?.trim()),
		);
	const selectedIds = new Set(selectedItems.map((item) => item.id));
	const availableItems = (selectedIndent?.originalItems || []).filter(
		(item) => !selectedIds.has(item.id),
	);

	function toggleItem(id: number, checked: boolean) {
		const current = form.getValues("items");
		form.setValue(
			"items",
			checked
				? [...current, { id, status: "" as const, remark: "" }]
				: current.filter((item) => item.id !== id),
			{ shouldValidate: false },
		);
		form.clearErrors();
	}

	async function onSubmit(values: StoreInDecisions) {
		if (!selectedIndent) return;
		const items = selectedIndent.originalItems || [];
		const savedIds: number[] = [];
		try {
			await submitStoreInSelection(
				values,
				items.map((item) => item.id),
				new Date().toISOString(),
				async (id, update) => {
					const item = items.find((item) => item.id === id)!;
					const { error } = await supabase
						.from("store_in")
						.update(update)
						.eq("id", item.id)
						.eq("firm_name_match", item.firmNameMatch)
						.select("id")
						.single();
					if (error) throw error;
					savedIds.push(id);
				},
			);
			toast.success(
				`Saved ${values.items.filter((item) => item.status === "Received").length} received, ${values.items.filter((item) => item.status === "Not Received").length} rejected item(s).`,
			);
		} catch (error: unknown) {
			const message =
				error instanceof Error
					? error.message
					: (error as { message?: string })?.message || "Please try again.";
			toast.error(
				`Saved ${savedIds.length} of ${values.items.length} selected items. ${message}`,
			);
		}
		if (!savedIds.length) return;
		// Keep the dialog open for a separate decision on the remaining items.
		const remaining = items.filter((item) => !savedIds.includes(item.id));
		setStoreInRecords((records) =>
			records.filter((item) => !savedIds.includes(item.id)),
		);
		if (remaining.length) {
			setSelectedIndent({
				...selectedIndent,
				liftNumber: remaining[0].liftNumber,
				originalItems: remaining,
				products: remaining.map((item) => item.productName),
				qty: remaining.reduce((sum, item) => sum + Number(item.qty || 0), 0),
			});
		} else {
			setOpenDialog(false);
			setSelectedIndent(null);
		}
		await fetchAllData();
	}

	const [tab, setTab] = useState<"pending" | "history">("pending");
	const [search, setSearch] = useState("");
	const [filters, setFilters] = useState<Record<string, string>>({});
	const [filterOpen, setFilterOpen] = useState(false);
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
	const baseRows: (StoreInPendingData | StoreInHistoryData)[] =
		tab === "pending" ? tableData : historyData;
	const fieldsFor = (
		r: StoreInPendingData | StoreInHistoryData,
		key: string,
	): string[] => {
		if (key === "product")
			return "products" in r ? r.products || [r.productName] : [r.productName];
		if (key === "department")
			return (r.department || "").split(", ").filter(Boolean);
		return [String((r as any)[key] ?? "")];
	};
	const filterFields = [
		["firmNameMatch", "Firm Name"],
		["department", "Department"],
		["vendorName", "Vendor Name"],
		["product", "Product"],
		["billStatus", "Bill Status"],
		...(tab === "history" ? [["receiveStatus", "Receiving Status"]] : []),
	];
	const dateKey = (value: string) => {
		try {
			const d = value.includes("/") ? parseCustomDate(value) : new Date(value);
			return Number.isNaN(d.getTime())
				? ""
				: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
		} catch {
			return "";
		}
	};
	const visible = baseRows.filter(
		(r) =>
			filterFields.every(
				([k]) => !filters[k] || fieldsFor(r, k).includes(filters[k]),
			) &&
			(!filters.from ||
				(dateKey(r.planned6Date) && dateKey(r.planned6Date) >= filters.from)) &&
			(!filters.to ||
				(dateKey(r.planned6Date) && dateKey(r.planned6Date) <= filters.to)) &&
			[
				r.poNumber,
				r.vendorName,
				r.billNo,
				r.indentNo,
				r.liftNumber,
				r.firmNameMatch,
				r.department,
				...fieldsFor(r, "product"),
				...("indentNumbers" in r ? r.indentNumbers || [] : []),
			]
				.join(" ")
				.toLowerCase()
				.includes(search.trim().toLowerCase()),
	);
	const setFilter = (key: string, value: string) =>
		setFilters((old) => ({ ...old, [key]: value }));
	const switchTab = (value: "pending" | "history") => {
		setTab(value);
		setFilters({});
		setFilterOpen(false);
	};
	const exportActive = () => {
		const defs = (
			tab === "pending" ? columns : historyColumns
		) as ColumnDef<any>[];
		const fields = defs
			.filter((c) => "accessorKey" in c)
			.map((c) => ({
				key: String((c as any).accessorKey),
				header: String(c.header),
			}));
		const extra =
			tab === "pending"
				? [{ key: "indentNumbers", header: "Indent Numbers" }]
				: [];
		const all = [...fields, ...extra];
		const text =
			"\uFEFF" +
			[
				all.map((c) => c.header),
				...visible.map((r) =>
					all.map((c) => {
						const v = (r as any)[c.key];
						return Array.isArray(v) ? v.join("; ") : v;
					}),
				),
			]
				.map((row) => row.map(csvCell).join(","))
				.join("\r\n");
		const url = URL.createObjectURL(
			new Blob([text], { type: "text/csv;charset=utf-8" }),
		);
		const a = document.createElement("a");
		a.href = url;
		a.download = `hod_check_${tab}.csv`;
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	};
	return (
		<div data-workspace-tab={tab} className="hod-page w-full min-w-0 space-y-3 p-3 text-[var(--theme-text,#10243E)]">
			<style>{`
            .hod-page button:not(:disabled),.hod-dialog button:not(:disabled),.hod-page a,.hod-page select,.hod-dialog [role=combobox],.hod-dialog input[type=file]{cursor:pointer!important}
            .hod-page button:disabled,.hod-dialog button:disabled{cursor:not-allowed!important;opacity:.55}
            .hod-control{height:30px!important;min-height:30px!important;border:1px solid var(--theme-border,#D5E3F5);border-radius:6px;background:var(--theme-surface,white);padding:0 9px;color:var(--theme-text,#334155);font-size:12px;box-shadow:none!important;outline:none}
            .hod-control:focus{border-color:#0866DC}.hod-small{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:24px!important;min-height:24px!important;padding:0 7px!important;font-size:12px!important;border-radius:5px!important;white-space:nowrap}
            .hod-outline{background:var(--theme-wash,#EFF6FF);color:var(--theme-link,#0866DC);border:1px solid var(--theme-border,#BFDBFE)}.hod-outline:hover{background:var(--theme-wash,#DBEAFE);color:var(--theme-text,#10243E)}
            .hod-tab{height:30px;white-space:nowrap;border:1px solid var(--theme-border,#D5E3F5);border-radius:6px;padding:0 10px;font-size:12px;background:var(--theme-surface,white);color:var(--theme-text,#334155)}.hod-tab:hover{background:var(--theme-wash,#E8F2FF);color:var(--theme-text,#10243E)}.hod-tab[data-active=true]{background:#0866DC;color:white;border-color:#0866DC}
            .hod-page .hod-search{position:relative;display:flex;align-items:center;height:30px!important;min-height:30px!important;width:240px;flex-shrink:0;box-sizing:border-box;border:1px solid var(--theme-border,#D5E3F5)!important;background:var(--theme-surface,#FFFFFF)!important;border-radius:6px!important;padding:0!important;box-shadow:none!important;overflow:hidden}.hod-page .hod-search:focus-within{border-color:#0866DC!important}.hod-page .hod-search svg{position:absolute;left:9px;top:50%;transform:translateY(-50%);pointer-events:none}.hod-page .hod-search input.hod-search-input{all:unset!important;display:block!important;box-sizing:border-box!important;width:100%!important;min-width:0!important;height:28px!important;min-height:0!important;padding:0 8px 0 32px!important;font-family:inherit!important;font-size:12px!important;line-height:28px!important;color:var(--theme-text,#10243E)!important;cursor:text!important;appearance:none!important;-webkit-appearance:none!important;border:0!important;outline:0!important;box-shadow:none!important;background:transparent!important;border-radius:0!important}.hod-page .hod-search input.hod-search-input::placeholder{color:var(--theme-muted,#64748B)!important;opacity:1!important}
            .hod-toolbar{position:relative;z-index:30;isolation:isolate;overflow:visible!important}.hod-table-wrap{position:relative;z-index:0;isolation:isolate}.hod-scroll{overflow:auto}.hod-table{width:100%;border-collapse:separate;border-spacing:0;white-space:nowrap;font-size:12px}.hod-table th{position:sticky;top:0;z-index:3;background:var(--theme-table-head,#EAF2FC);color:var(--theme-text,#475569);height:32px;padding:3px 6px;text-align:left;font-weight:600;border-bottom:1px solid var(--theme-border,#D5E3F5)}.hod-table td{height:30px;padding:3px 6px;border-bottom:0.5px solid var(--theme-border,#E2E8F0);background:inherit;vertical-align:middle}.hod-table-wrap .hod-table tbody tr:last-child>td{border-bottom:0!important}.hod-table tbody tr{background:var(--theme-surface,white)}.hod-table tbody tr:nth-child(even){background:var(--theme-surface,#F8FAFC)}.hod-table .hod-sticky{position:sticky;left:0;z-index:2}.hod-table th.hod-sticky{z-index:4;background:var(--theme-table-head,#EAF2FC)}.hod-table td button{height:24px!important;min-height:24px!important;padding:0 7px!important;font-size:12px!important;color:var(--theme-link,#0866DC);background:var(--theme-table-head,#EFF6FF);border-color:var(--theme-border,#BFDBFE)}.hod-table td button:hover{background:var(--theme-table-head,#DBEAFE);color:var(--theme-text,#10243E)}
            .hod-dialog input:not([type=file]):not([type=hidden]),.hod-dialog [role=combobox]{height:32px!important;min-height:32px!important;font-size:12px;border-color:var(--theme-border,#D5E3F5);box-shadow:none}.hod-dialog table input:not([type=checkbox]),.hod-dialog table [role=combobox]{height:24px!important;min-height:24px!important}.hod-dialog input[type=checkbox]{height:16px!important;width:16px!important;min-height:16px!important;cursor:pointer!important}.hod-dialog table td:last-child{white-space:normal}.hod-dialog [data-slot=select-trigger]{cursor:pointer!important}.hod-dialog table th{position:sticky;top:0;background:var(--theme-table-head,#EAF2FC);z-index:2;height:32px;font-size:12px}.hod-dialog table td,.hod-dialog table th{padding:3px 6px!important;font-size:12px;white-space:nowrap}.hod-dialog table tbody tr{background:var(--theme-surface,white);height:30px}.hod-dialog table tbody tr:nth-child(even){background:var(--theme-surface,#F8FAFC)}.hod-dialog table button{height:24px!important;min-height:24px!important}.hod-dialog [data-slot=form-item]{gap:4px}.hod-dialog button[type=submit]{background:#0866DC;color:white}.hod-dialog button[type=submit]:hover{background:#0756ba;color:white}
            `}</style>
			<Dialog
				open={openDialog}
				onOpenChange={(open) => {
					if (form.formState.isSubmitting) return;
					setOpenDialog(open);
					if (!open) setSelectedIndent(null);
				}}
			>
				<div className="flex min-h-[76px] items-center gap-3 rounded-lg border border-[var(--theme-border,#D5E3F5)] bg-white px-4 py-3">
					<div className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-lg bg-[var(--theme-wash,#DBEAFE)] text-[var(--theme-link,#0866DC)]">
						<Truck size={23} />
					</div>
					<div>
						<h1 className="text-lg font-semibold">HOD Check</h1>
						<p className="text-xs text-slate-500">
							Verify material quality and confirm receipt of purchase items.
						</p>
					</div>
				</div>
				<div className="hod-toolbar flex flex-wrap items-center justify-between gap-2">
					<label className="hod-search">
						<Search size={15} className="text-[var(--theme-link,#0866DC)]" />
						<input
							type="text"
							className="hod-search-input"
							aria-label="Search records"
							placeholder="Search..."
							value={search}
							onChange={(e) => setSearch(e.target.value)}
						/>
					</label>
					<div className="flex items-center gap-2 flex-wrap">
						<button
							type="button"
							className="hod-tab"
							data-active={tab === "pending"}
							onClick={() => switchTab("pending")}
						>
							Pending ({tableData.length})
						</button>
						<button
							type="button"
							className="hod-tab"
							data-active={tab === "history"}
							onClick={() => switchTab("history")}
						>
							History ({historyData.length})
						</button>
						<button
							type="button"
							ref={filterButton}
							aria-expanded={filterOpen}
							className="hod-tab inline-flex items-center gap-1.5"
							onClick={() => setFilterOpen((v) => !v)}
						>
							<ListFilter size={14} /> Filter
							{Object.values(filters).filter(Boolean).length
								? ` (${Object.values(filters).filter(Boolean).length})`
								: ""}
						</button>
						<button
							type="button"
							className="hod-tab inline-flex items-center gap-1.5"
							onClick={exportActive}
						>
							<Download size={14} /> CSV
						</button>
					</div>
					{filterOpen && (
						<div
							ref={filterRef}
							className="absolute right-0 top-full z-[100] mt-1 grid grid-cols-2 w-[min(340px,calc(100vw-32px))] max-h-[65vh] overflow-auto gap-2 rounded-lg border border-[var(--theme-border,#D5E3F5)] bg-white p-3 shadow-lg"
						>
							<div className="col-span-2 flex items-center justify-between text-sm font-medium">
								Filters
								<button
									type="button"
									className="text-xs text-[var(--theme-link,#0866DC)]"
									onClick={() => {
										setFilters({});
										setSearch("");
									}}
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
							{filterFields.map(([k, label]) => (
								<label key={k} className="grid min-w-0 gap-1 text-xs">
									{label}
									<select
										className="hod-control w-full min-w-0"
										value={filters[k] || ""}
										onChange={(e) => setFilter(k, e.target.value)}
									>
										<option value="">All</option>
										{[
											...new Set(
												baseRows
													.flatMap((r) => fieldsFor(r, k))
													.filter(Boolean),
											),
										]
											.sort()
											.map((v) => (
												<option key={v} value={v}>
													{k === "receiveStatus" && v === "Not Received"
														? "Rejected"
														: v}
												</option>
											))}
									</select>
								</label>
							))}
							<div className="col-span-2 grid grid-cols-2 gap-2">
								<label className="grid min-w-0 gap-1 text-xs">
									Planned From
									<input
										type="date"
										className="hod-control w-full min-w-0"
										value={filters.from || ""}
										onChange={(e) => setFilter("from", e.target.value)}
									/>
								</label>
								<label className="grid min-w-0 gap-1 text-xs">
									Planned To
									<input
										type="date"
										className="hod-control w-full min-w-0"
										value={filters.to || ""}
										onChange={(e) => setFilter("to", e.target.value)}
									/>
								</label>
							</div>
							<button
								type="button"
								className="hod-tab col-span-2"
								data-active="true"
								onClick={() => setFilterOpen(false)}
							>
								Done
							</button>
						</div>
					)}
				</div>
				{tab === "pending" ? (
					<CompactTable
						data={visible as StoreInPendingData[]}
						columns={columns}
						loading={indentLoading}
						total={baseRows.length}
					/>
				) : (
					<CompactTable
						data={visible as StoreInHistoryData[]}
						columns={historyColumns}
						loading={receivedLoading}
						total={baseRows.length}
					/>
				)}
				{selectedIndent && (
					<DialogContent
						className="hod-dialog bg-white text-[var(--theme-text,#10243E)] max-h-[90vh] overflow-y-auto"
						style={{ width: "95vw", maxWidth: "1180px" }}
					>
						<Form {...form}>
							<form
								onSubmit={form.handleSubmit(onSubmit, () =>
									toast.error(
										"Select items, choose a decision and add remarks for rejected items",
									),
								)}
								className="space-y-3"
							>
								<DialogHeader className="border-b pb-2">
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
												{selectedIndent.liftNumber}
											</p>
										</div>
									</div>
								</DialogHeader>

								<div className="space-y-3 py-1">
									{/* Record Info */}
									<div className="bg-[var(--theme-surface,#F8FAFC)] rounded-md border border-[var(--theme-border,#D5E3F5)] p-3">
										<div className="flex items-center gap-2 mb-3 border-b border-slate-200/50 pb-2">
											<Package className="w-4 h-4 text-slate-400" />
											<h4 className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">
												Record Information
											</h4>
										</div>
										<div className="grid grid-cols-2 md:grid-cols-3 gap-3">
											<div className="space-y-1">
												<p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">
													Vendor
												</p>
												<p
													className="text-xs font-bold text-slate-900 line-clamp-1"
													title={selectedIndent.vendorName}
												>
													{selectedIndent.vendorName}
												</p>
											</div>
											<div className="space-y-1">
												<p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">
													PO Number
												</p>
												<p className="text-xs font-black text-primary">
													{selectedIndent.poNumber || "—"}
												</p>
											</div>
											<div className="space-y-1">
												<p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">
													Bill Number
												</p>
												<p className="text-xs font-bold text-slate-900">
													{selectedIndent.billNo || "N/A"}
												</p>
											</div>
											<div className="space-y-1 text-right">
												<p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">
													Bill Amount
												</p>
												<p className="text-sm font-black text-emerald-600">
													₹
													{selectedIndent.billAmount?.toLocaleString("en-IN") ||
														"0"}
												</p>
											</div>
											<div>
												<p className="text-xs text-slate-500">Firm Name</p>
												<p className="text-xs font-medium">
													{selectedIndent.firmNameMatch || "—"}
												</p>
											</div>
											<div>
												<p className="text-xs text-slate-500">Department</p>
												<p className="text-xs font-medium">
													{selectedIndent.department || "—"}
												</p>
											</div>
										</div>
									</div>

									<div className="rounded-md border border-[var(--theme-border,#D5E3F5)] overflow-hidden">
										<div className="bg-muted/50 px-4 py-2 text-xs font-bold text-slate-600">
											Pending items ({availableItems.length}){" "}
											<button
												type="button"
												className="float-right text-[var(--theme-link,#0866DC)]"
												disabled={
													!availableItems.length || form.formState.isSubmitting
												}
												onClick={() => {
													form.setValue(
														"items",
														[
															...form.getValues("items"),
															...availableItems.map((item) => ({
																id: item.id,
																status: "" as const,
																remark: "",
															})),
														],
														{ shouldValidate: false },
													);
													form.clearErrors();
												}}
											>
												Select All
											</button>
										</div>
										<p className="px-4 py-2 text-xs text-muted-foreground">
											Tick the items to receive or reject. Review your selection
											below before submitting.
										</p>
										<div className="overflow-auto max-h-[272px]">
											<table className="w-full min-w-[960px] text-sm">
												<thead className="bg-muted/30 border-y">
													<tr>
														<th className="p-3 text-left">Select</th>
														<th className="p-3 text-left">Lift No.</th>
														<th className="p-3 text-left">Product</th>
														<th className="p-3 text-left">Indent No.</th>
														<th className="p-3 text-right">Qty</th>
														<th className="p-3 text-left">Physical Check</th>
														<th className="p-3 text-left">Qty Matching</th>
														<th className="p-3 text-left">Price Matching</th>
														<th className="p-3 text-left">Inspector Remarks</th>
													</tr>
												</thead>
												<tbody className="divide-y">
													{availableItems.map((item) => (
														<tr key={item.id}>
															<td className="p-3">
																<input
																	type="checkbox"
																	aria-label={`Select ${item.productName}, lift ${item.liftNumber}, indent ${item.indentNo}`}
																	checked={false}
																	disabled={form.formState.isSubmitting}
																	onChange={(event) =>
																		toggleItem(item.id, event.target.checked)
																	}
																	className="h-4 w-4 accent-blue-600"
																/>
															</td>
															<td className="p-3 text-xs">{item.liftNumber}</td>
															<td className="p-3 text-xs font-semibold">
																{item.productName}
															</td>
															<td className="p-3 text-xs">{item.indentNo}</td>
															<td className="p-3 text-right">{item.qty}</td>
															{[
																{
																	key: "physical",
																	value: item.damageOrder,
																	yes: "Good",
																	no: "Damaged",
																},
																{
																	key: "quantity",
																	value: item.quantityAsPerBill,
																	yes: "Matches",
																	no: "Mismatch",
																},
																{
																	key: "price",
																	value: item.priceAsPerPoCheck,
																	yes: "Matches",
																	no: "Mismatch",
																},
															].map((check) => (
																<td key={check.key} className="p-3 text-xs">
																	<span
																		className={`inline-block rounded px-2 py-1 font-semibold whitespace-nowrap ${check.value === "Yes" ? "bg-emerald-50 text-emerald-700" : check.value === "No" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}
																	>
																		{check.value === "Yes"
																			? check.yes
																			: check.value === "No"
																				? check.no
																				: "Pending"}
																	</span>
																</td>
															))}
															<td className="p-3 text-xs min-w-[150px] max-w-[240px] whitespace-pre-wrap break-words">
																{item.remark || "-"}
															</td>
														</tr>
													))}
													{!availableItems.length && (
														<tr>
															<td
																colSpan={9}
																className="p-3 text-xs text-muted-foreground"
															>
																All remaining items are selected below.
															</td>
														</tr>
													)}
												</tbody>
											</table>
										</div>
									</div>
									{selectedItems.length > 0 && (
										<div className="rounded-md border border-[var(--theme-border,#D5E3F5)] p-2 space-y-2">
											<div className="flex items-center gap-2">
												<TrendingUp className="w-4 h-4 text-primary" />
												<h4 className="text-sm font-bold">
													Review selected items ({selectedItems.length})
												</h4>
											</div>
											<div className="overflow-auto max-h-[272px]">
												<table className="w-full min-w-[850px] text-sm">
													<thead className="bg-muted/30 border-y">
														<tr>
															<th className="p-3 text-left">Select</th>
															<th className="p-3 text-left">Lift No.</th>
															<th className="p-3 text-left">Product</th>
															<th className="p-3 text-left">Indent No.</th>
															<th className="p-3 text-right">Qty</th>
															<th className="p-3 text-left">
																Received / Rejected *
															</th>
															<th className="p-3 text-left">Remarks</th>
														</tr>
													</thead>
													<tbody className="divide-y">
														{selectedItems.map((selection, index) => {
															const item = selectedIndent.originalItems?.find(
																(item) => item.id === selection.id,
															);
															if (!item) return null;
															return (
																<tr key={item.id}>
																	<td className="p-3">
																		<input
																			type="checkbox"
																			checked
																			aria-label={`Deselect ${item.productName}, lift ${item.liftNumber}, indent ${item.indentNo}`}
																			disabled={form.formState.isSubmitting}
																			onChange={() =>
																				toggleItem(item.id, false)
																			}
																			className="h-4 w-4 accent-blue-600"
																		/>
																	</td>
																	<td className="p-3 text-xs whitespace-nowrap">
																		{item.liftNumber}
																	</td>
																	<td className="p-3 text-xs font-semibold">
																		{item.productName}
																	</td>
																	<td className="p-3 text-xs">
																		{item.indentNo}
																	</td>
																	<td className="p-3 text-right">{item.qty}</td>
																	<td className="p-3 min-w-[175px]">
																		<FormField
																			control={form.control}
																			name={`items.${index}.status`}
																			render={({ field }) => (
																				<FormItem>
																					<FormLabel className="sr-only">
																						Decision for {item.productName},
																						lift {item.liftNumber}
																					</FormLabel>
																					<Select
																						onValueChange={field.onChange}
																						value={field.value || ""}
																						disabled={
																							form.formState.isSubmitting
																						}
																					>
																						<FormControl>
																							<SelectTrigger>
																								<SelectValue placeholder="Select status" />
																							</SelectTrigger>
																						</FormControl>
																						<SelectContent>
																							<SelectItem value="Received">
																								Received
																							</SelectItem>
																							<SelectItem value="Not Received">
																								Rejected
																							</SelectItem>
																						</SelectContent>
																					</Select>
																					<FormMessage />
																				</FormItem>
																			)}
																		/>
																	</td>
																	<td className="p-3 min-w-[240px]">
																		<FormField
																			control={form.control}
																			name={`items.${index}.remark`}
																			render={({ field }) => (
																				<FormItem>
																					<FormLabel className="sr-only">
																						Remarks for {item.productName}, lift{" "}
																						{item.liftNumber}
																						{selection.status === "Not Received"
																							? " (required)"
																							: ""}
																					</FormLabel>
																					<FormControl>
																						<Input
																							placeholder={
																								selection.status ===
																								"Not Received"
																									? "Reason for rejection *"
																									: "Add remarks..."
																							}
																							{...field}
																							disabled={
																								form.formState.isSubmitting
																							}
																							maxLength={1000}
																						/>
																					</FormControl>
																					<FormMessage />
																				</FormItem>
																			)}
																		/>
																	</td>
																</tr>
															);
														})}
													</tbody>
												</table>
											</div>
											<p className="text-xs font-medium" role="status">
												Selected: {receivedCount} Received, {rejectedCount}{" "}
												Rejected
												{selectedItems.length - receivedCount - rejectedCount >
												0
													? `, ${selectedItems.length - receivedCount - rejectedCount} awaiting decision`
													: ""}
												. {availableItems.length} unselected item(s) will remain
												pending.
											</p>
										</div>
									)}
								</div>

								<div className="grid grid-cols-4 gap-2">
									{[
										["Selected", selectedItems.length, "#0866DC"],
										["Received", receivedCount, "#15803D"],
										["Rejected", rejectedCount, "#DC2626"],
										["Remaining", availableItems.length, "#D97706"],
									].map(([label, count, color]) => (
										<div
											key={label}
											className="rounded-md border border-[var(--theme-border,#D5E3F5)] bg-[var(--theme-surface,#F8FAFC)] p-2"
										>
											<p className="text-xs text-slate-500">{label}</p>
											<p
												className="text-lg font-semibold"
												style={{ color: String(color) }}
											>
												{count}
											</p>
										</div>
									))}
								</div>
								{selectedItems.some(
									(item) =>
										item.status === "Not Received" && !item.remark?.trim(),
								) && (
									<p className="text-xs text-red-600">
										Rejection reason is required.
									</p>
								)}
								<DialogFooter className="sticky bottom-0 z-10 bg-white border-t border-[var(--theme-border,#D5E3F5)] py-2">
									<Button
										type="button"
										variant="ghost"
										disabled={form.formState.isSubmitting}
										className="h-8 text-slate-600 font-medium"
										onClick={() => {
											setOpenDialog(false);
											setSelectedIndent(null);
										}}
									>
										Cancel
									</Button>
									<Button
										type="submit"
										disabled={form.formState.isSubmitting || !decisionsComplete}
										className="h-8 px-3 font-medium bg-[#0866DC] hover:bg-[#0756ba]"
									>
										{form.formState.isSubmitting ? (
											<Loader size={16} color="white" className="mr-2" />
										) : (
											<CheckCircle2 className="w-4 h-4 mr-2" />
										)}
										{`Confirm Selected Items (${selectedItems.length})`}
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
