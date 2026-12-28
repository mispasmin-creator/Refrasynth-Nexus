import {
	flexRender,
	getCoreRowModel,
	useReactTable,
	type ColumnDef,
} from "@tanstack/react-table";
import { useEffect, useState, useRef, useMemo } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
	fetchStoreInRecords,
	updateStoreInHodApproval,
	createPaymentEntry,
	type StoreInRecord,
} from "@/services/storeInService";
import { createTallyEntryRecord } from "@/services/tallyEntryService";
import { insertFullkittingRecord } from "@/services/fullkittingService";
import { useSheets } from "@/context/SheetsContext";

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogClose,
} from "../ui/dialog";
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
import { Input } from "../ui/input";
import {
	Truck,
	Search,
	SlidersHorizontal,
	Download,
	X,
	CheckSquare,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { formatDateTime, parseCustomDate } from "@/lib/utils";
import { Pill } from "../ui/pill";

interface HodPendingData {
	liftNumber: string;
	indentNo: string;
	vendorName: string;
	productName: string;
	qty: number;
	receivingStatus: string;
	receivedQuantity: number;
	damageOrder: string;
	quantityAsPerBill: string;
	priceAsPerPoCheck: string;
	remark: string;
	plannedHod: string;
	timestamp: string;
	firmNameMatch: string;
	poNumber: string;
	billAmount: number;
	photoOfBill: string;
	typeOfBill: string;
	transportationInclude: string;
	billNo?: string;
	paymentTerms: string;
	indentQty: number;
}

interface HodHistoryData {
	liftNumber: string;
	indentNo: string;
	vendorName: string;
	productName: string;
	qty: number;
	hodStatus: string;
	hodDate: string;
	plannedHod: string;
	firmNameMatch: string;
	transportationInclude: string;
	transporterName: string;
	vehicleNo: string;
	driverName: string;
	driverMobileNo: string;
	amount: number;
}

const missingNumericCells = new WeakMap<object, Set<string>>();
const markMissingNumericCells = <T extends object>(
	row: T,
	raw: Record<string, unknown>,
	keys: string[],
): T => {
	missingNumericCells.set(
		row,
		new Set(keys.filter((key) => isBlankTableValue(raw[key]))),
	);
	return row;
};

const isBlankTableValue = (value: unknown) =>
	value == null || (typeof value === "string" && value.trim() === "");

const schema = z
	.object({
		transportationInclude: z.string().min(1, "Required"),
		transporterName: z.string().optional(),
		vehicleNo: z.string().optional(),
		driverName: z.string().optional(),
		driverMobileNo: z
			.string()
			.regex(
				/^(?:\d{10}|\+[1-9]\d{9,14})?$/,
				"Enter a 10-digit phone number or include the country code.",
			)
			.optional(),
		amount: z.coerce.number().optional(),
	})
	.superRefine((data, ctx) => {
		if (data.transportationInclude === "Yes") {
			if (!data.transporterName || data.transporterName.trim() === "") {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["transporterName"],
					message:
						"Transporter name is required when transportation is included",
				});
			}
			if (!data.vehicleNo || data.vehicleNo.trim() === "") {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["vehicleNo"],
					message: "Vehicle number is required when transportation is included",
				});
			}
			if (!data.driverName || data.driverName.trim() === "") {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["driverName"],
					message: "Driver name is required when transportation is included",
				});
			}
			if (!data.driverMobileNo || data.driverMobileNo.trim() === "") {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["driverMobileNo"],
					message:
						"Driver mobile number is required when transportation is included",
				});
			}
			if (!data.amount || data.amount <= 0) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["amount"],
					message:
						"Amount must be greater than 0 when transportation is included",
				});
			}
		}
	});

type FormValues = z.infer<typeof schema>;

export default () => {
	const { user } = useAuth();
	const { updateAll } = useSheets();
	const [storeInRecords, setStoreInRecords] = useState<StoreInRecord[]>([]);
	const [dataLoading, setDataLoading] = useState(false);
	const [pendingData, setPendingData] = useState<HodPendingData[]>([]);
	const [historyData, setHistoryData] = useState<HodHistoryData[]>([]);
	const [selectedItem, setSelectedItem] = useState<HodPendingData | null>(null);
	const [openDialog, setOpenDialog] = useState(false);
	const [isSubmitting, setIsSubmitting] = useState(false);

	const form = useForm<FormValues>({
		resolver: zodResolver(schema),
		defaultValues: {
			transportationInclude: "",
			transporterName: "",
			vehicleNo: "",
			driverName: "",
			driverMobileNo: "",
			amount: 0,
		},
	});

	const [tab, setTab] = useState<"pending" | "history">("pending");
	const [search, setSearch] = useState("");
	const scrollRef = useRef<HTMLDivElement>(null);
	const [scrollTop, setScrollTop] = useState(0);
	const [filterOpen, setFilterOpen] = useState(false);
	const [filters, setFilters] = useState<Record<string, string>>({});
	const filterRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!filterOpen) return;
		const close = (e: PointerEvent) => {
			if (!filterRef.current?.contains(e.target as Node)) setFilterOpen(false);
		};
		const key = (e: KeyboardEvent) => {
			if (e.key === "Escape") setFilterOpen(false);
		};
		document.addEventListener("pointerdown", close);
		document.addEventListener("keydown", key);
		return () => {
			document.removeEventListener("pointerdown", close);
			document.removeEventListener("keydown", key);
		};
	}, [filterOpen]);
	const transportationInclude = form.watch("transportationInclude");

	// Reset transportation details when "No" is selected
	useEffect(() => {
		if (transportationInclude === "No") {
			form.setValue("transporterName", "");
			form.setValue("vehicleNo", "");
			form.setValue("driverName", "");
			form.setValue("driverMobileNo", "");
			form.setValue("amount", 0);
		}
	}, [transportationInclude, form]);

	const fetchAllData = async () => {
		setDataLoading(true);
		try {
			const records = await fetchStoreInRecords();
			setStoreInRecords(records);
		} catch (error) {
			console.error("Failed to fetch store-in records:", error);
			toast.error("Failed to load data");
		} finally {
			setDataLoading(false);
		}
	};

	useEffect(() => {
		fetchAllData();
	}, []);

	useEffect(() => {
		const filteredByFirm = storeInRecords.filter(
			(item) =>
				user.firmNameMatch?.toLowerCase() === "all" ||
				item.firmNameMatch === user.firmNameMatch,
		);

		setPendingData(
			filteredByFirm
				.filter((i) => i.plannedHod !== "" && i.actualHod === "")
				.map((i) =>
					markMissingNumericCells(
						{
							liftNumber: i.liftNumber || "",
							indentNo: i.indentNo || "",
							vendorName: i.vendorName || "",
							productName: i.productName || "",
							qty: Number(i.qty) || 0,
							receivingStatus: i.receivingStatus || "",
							receivedQuantity: Number(i.receivedQuantity) || 0,
							damageOrder: i.damageOrder || "",
							quantityAsPerBill: i.quantityAsPerBill || "",
							priceAsPerPoCheck: i.priceAsPerPoCheck || "",
							remark: i.remark || "",
							plannedHod: i.plannedHod || "",
							timestamp: i.timestamp || "",
							firmNameMatch: i.firmNameMatch || "",
							poNumber: i.poNumber || "",
							billAmount: Number(i.billAmount) || 0,
							photoOfBill: i.photoOfBill || "",
							typeOfBill: i.typeOfBill || "",
							transportationInclude: i.transportationInclude || "",
							billNo: i.billNo || "",
							paymentTerms: i.paymentTerms || "",
							indentQty: Number(i.indentQty) || 0,
						},
						i as unknown as Record<string, unknown>,
						["qty", "receivedQuantity"],
					),
				),
		);

		setHistoryData(
			filteredByFirm
				.filter((i) => i.plannedHod !== "" && i.actualHod !== "")
				.map((i) =>
					markMissingNumericCells(
						{
							liftNumber: i.liftNumber || "",
							indentNo: i.indentNo || "",
							vendorName: i.vendorName || "",
							productName: i.productName || "",
							qty: Number(i.qty) || 0,
							hodStatus: i.hodStatus || "",
							hodDate: i.actualHod ? formatDateTime(new Date(i.actualHod)) : "",
							plannedHod: i.plannedHod || "",
							firmNameMatch: i.firmNameMatch || "",
							transportationInclude: i.transportationInclude || "",
							transporterName: i.transporterName || "",
							vehicleNo: i.vehicleNo || "",
							driverName: i.driverName || "",
							driverMobileNo: i.driverMobileNo || "",
							amount: Number(i.amount) || 0,
						},
						i as unknown as Record<string, unknown>,
						["amount"],
					),
				),
		);
	}, [storeInRecords, user.firmNameMatch]);

	async function onSubmit(values: FormValues) {
		if (!selectedItem || isSubmitting) return;

		setIsSubmitting(true);
		try {
			const currentDateTime = new Date().toISOString();

			await updateStoreInHodApproval(selectedItem.liftNumber, {
				actualHod: currentDateTime,
				hodStatus: "Approved",
				hodRemark: "",
				triggerStage7: false,
				transportationInclude: values.transportationInclude,
				transporterName: values.transporterName || "",
				vehicleNo: values.vehicleNo || "",
				driverName: values.driverName || "",
				driverMobileNo: values.driverMobileNo || "",
				amount: values.amount || 0,
			});

			// ✅ Create Payment Entry ONLY if transportation is not included
			const terms = (selectedItem.paymentTerms || "").toString().toLowerCase();
			const isAdvanceTerm =
				terms.includes("partly pi") ||
				terms.includes("partly advance") ||
				terms.includes("100% advance") ||
				terms.includes("advance");

			if (
				isAdvanceTerm &&
				values.transportationInclude !== "Yes" &&
				selectedItem.typeOfBill !== "common"
			) {
				console.log("✅ Advance payment detected. Creating payment entry...");
				await createPaymentEntry({
					indent_number: selectedItem.indentNo,
					vendor_name: selectedItem.vendorName || "",
					po_number: selectedItem.poNumber || "",
					bill_amount: selectedItem.billAmount || 0,
					photo_of_bill: selectedItem.photoOfBill || "",
					product_name: selectedItem.productName,
					firm_name_match: selectedItem.firmNameMatch,
					payment_terms: selectedItem.paymentTerms,
				});
			}

			// ✅ Create entry in Tally Entry (Audit Data) table
			try {
				console.log("📝 Creating Audit Data entry from HOD Approval...");
				const formattedDateOnly = currentDateTime.split("T")[0];
				await createTallyEntryRecord({
					timestamp: currentDateTime,
					lift_number: selectedItem.liftNumber || "",
					indent_number: selectedItem.indentNo || "",
					po_number: selectedItem.poNumber || "",
					material_in_date: formattedDateOnly,
					product_name: selectedItem.productName || "",
					bill_status: "Bill Received",
					qty: Number(selectedItem.receivedQuantity || selectedItem.qty || 0),
					party_name: selectedItem.vendorName || "",
					bill_amt: Number(selectedItem.billAmount || 0),
					bill_image: selectedItem.photoOfBill || "",
					bill_no: selectedItem.billNo || "",
					indent_qty: Number(selectedItem.indentQty || 0),
					planned1: formattedDateOnly,
					firm_name_match:
						selectedItem.firmNameMatch || user?.firmNameMatch || "",
				} as any);
			} catch (auditError) {
				console.error(
					"Failed to create audit entry during HOD Approval:",
					auditError,
				);
			}

			// ✅ If transportation included, create a Full Kitting record
			if (values.transportationInclude === "Yes") {
				try {
					await insertFullkittingRecord({
						indentNumber: selectedItem.indentNo,
						vendorName: selectedItem.vendorName || "",
						productName: selectedItem.productName || "",
						qty: Number(selectedItem.qty || 0),
						billNo: selectedItem.billNo || "",
						transportingInclude: values.transportationInclude,
						transporterName: values.transporterName || "",
						amount: values.amount || 0,
						vehicalNo: values.vehicleNo || "",
						driverName: values.driverName || "",
						driverMobileNo: values.driverMobileNo || "",
						planned: currentDateTime,
						firmNameMatch: selectedItem.firmNameMatch || "",
						timestamp: currentDateTime,
					});
				} catch (fkError) {
					console.error("Failed to create Full Kitting record:", fkError);
				}
			}

			toast.success(`Transportation updated for ${selectedItem.liftNumber}`);
			setOpenDialog(false);
			fetchAllData();
			updateAll();
		} catch (error) {
			console.error("Error in onSubmit:", error);
			toast.error("Failed to update transportation details");
		} finally {
			setIsSubmitting(false);
		}
	}

	const pendingColumns = useMemo<ColumnDef<HodPendingData>[]>(
		() => [
			{
				header: "Action",
				cell: ({ row }) => (
					<button
						type="button"
						className="tu-action"
						onClick={() => {
							form.reset({
								transportationInclude: "",
								transporterName: "",
								vehicleNo: "",
								driverName: "",
								driverMobileNo: "",
								amount: 0,
							});
							setSelectedItem(row.original);
							setOpenDialog(true);
						}}
					>
						Check
					</button>
				),
			},
			{ accessorKey: "liftNumber", header: "Lift No." },
			{ accessorKey: "indentNo", header: "Indent No." },
			{ accessorKey: "productName", header: "Product" },
			{ accessorKey: "vendorName", header: "Vendor" },
			{ accessorKey: "firmNameMatch", header: "Firm Name" },
			{ accessorKey: "qty", header: "Order Qty" },
			{ accessorKey: "receivedQuantity", header: "Rec. Qty" },
			{
				accessorKey: "damageOrder",
				header: "Physical Good?",
				cell: ({ getValue }) => {
					const val = getValue() as string;
					return (
						<Pill variant={val === "Yes" ? "default" : "reject"}>
							{val || "N/A"}
						</Pill>
					);
				},
			},
			{
				accessorKey: "plannedHod",
				header: "Planned Date",
				cell: ({ getValue }) => {
					const v = getValue() as string;
					return v ? formatDateTime(parseCustomDate(v)) : "-";
				},
			},
		],
		[form],
	);

	const historyColumns = useMemo<ColumnDef<HodHistoryData>[]>(
		() => [
			{ accessorKey: "firmNameMatch", header: "Firm Name" },
			{ accessorKey: "vendorName", header: "Vendor" },
			{ accessorKey: "liftNumber", header: "Lift No." },
			{ accessorKey: "indentNo", header: "Indent No." },
			{ accessorKey: "productName", header: "Product" },
			{
				accessorKey: "hodStatus",
				header: "HOD Status",
				cell: ({ getValue }) => {
					const val = (getValue() || "") as string;
					return (
						<Pill variant={val === "Approved" ? "default" : "reject"}>
							{val}
						</Pill>
					);
				},
			},
			{ accessorKey: "transportationInclude", header: "Trans. Include" },
			{ accessorKey: "transporterName", header: "Transporter" },
			{ accessorKey: "vehicleNo", header: "Vehicle No." },
			{ accessorKey: "driverName", header: "Driver Name" },
			{ accessorKey: "driverMobileNo", header: "Driver Mobile" },
			{
				accessorKey: "amount",
				header: "Freight Amount",
				cell: ({ getValue }) => money(Number(getValue()) || 0),
			},
			{
				accessorKey: "plannedHod",
				header: "Planned Date",
				cell: ({ getValue }) => {
					const v = getValue() as string;
					return v ? formatDateTime(parseCustomDate(v)) : "-";
				},
			},
			{ accessorKey: "hodDate", header: "Date" },
		],
		[],
	);

	const money = (n: number) =>
		n.toLocaleString("en-IN", { style: "currency", currency: "INR" });
	const fields = useMemo(
		() =>
			tab === "pending"
				? [
						["firmNameMatch", "Firm Name"],
						["vendorName", "Vendor Name"],
						["productName", "Product Name"],
						["damageOrder", "Physical Good?"],
						["receivingStatus", "Receiving Status"],
						["typeOfBill", "Bill Type"],
					]
				: [
						["firmNameMatch", "Firm Name"],
						["vendorName", "Vendor Name"],
						["productName", "Product Name"],
						["hodStatus", "HOD Status"],
						["transportationInclude", "Trans. Include"],
						["transporterName", "Transporter"],
					],
		[tab],
	);
	const source: (HodPendingData | HodHistoryData)[] =
		tab === "pending" ? pendingData : historyData;
	const val = (r: HodPendingData | HodHistoryData, k: string) =>
		String((r as unknown as Record<string, unknown>)[k] ?? "");
	const dateKey = (v: string) => {
		try {
			const d = parseCustomDate(v);
			if (!d || !Number.isFinite(d.getTime())) return "";
			return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
		} catch {
			return "";
		}
	};
	const filterOptions = useMemo(
		() =>
			Object.fromEntries(
				fields.map(([k]) => [
					k,
					Array.from(
						new Set(source.map((r) => val(r, k)).filter(Boolean)),
					).sort(),
				]),
			),
		[source, fields],
	);
	const filtered = useMemo(
		() =>
			source.filter((r) => {
				if (
					search.trim() &&
					!Object.values(r).some((v) =>
						String(v).toLowerCase().includes(search.trim().toLowerCase()),
					)
				)
					return false;
				if (!fields.every(([k]) => !filters[k] || val(r, k) === filters[k]))
					return false;
				if (!filters.from && !filters.to) return true;
				const d = dateKey(r.plannedHod);
				return (
					(!filters.from || (!!d && d >= filters.from)) &&
					(!filters.to || (!!d && d <= filters.to))
				);
			}),
		[source, search, filters, fields],
	);
	useEffect(() => {
		if (scrollRef.current) scrollRef.current.scrollTop = 0;
		setScrollTop(0);
	}, [tab, search, filters, source]);
	const activeColumns = (
		tab === "pending" ? pendingColumns : historyColumns
	) as ColumnDef<HodPendingData | HodHistoryData>[];
	const table = useReactTable({
		data: filtered,
		columns: activeColumns,
		getCoreRowModel: getCoreRowModel(),
		autoResetAll: false,
	});
	const allRows = table.getRowModel().rows;
	const start = Math.max(
		0,
		Math.min(allRows.length - 1, Math.floor(scrollTop / 30)) - 4,
	);
	const end = Math.min(allRows.length, start + 20);
	const visibleRows = allRows.slice(start, end);
	const exportCsv = () => {
		const keys = Array.from(new Set(source.flatMap((r) => Object.keys(r))));
		const quote = (v: unknown) =>
			'"' +
			String(v ?? "")
				.replace(/^[=+@-]/, (m) => "'" + m)
				.replace(/"/g, '""') +
			'"';
		const csv = [
			keys.map(quote).join(","),
			...filtered.map((r) => keys.map((k) => quote(val(r, k))).join(",")),
		].join("\r\n");
		const url = URL.createObjectURL(
			new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
		);
		const a = document.createElement("a");
		a.href = url;
		a.download = `Transporting-${tab}.csv`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	};
	return (
		<div
			className="tu-page"
			style={{
				display: "block",
				width: "100%",
				minWidth: 0,
				boxSizing: "border-box",
				padding: 12,
				background: "var(--theme-canvas, #EFF6FF)",
			}}
		>
			<style>{`
.tu-page{color:var(--theme-text,#10243e);font-size:12px;display:block!important;width:100%;min-width:0;box-sizing:border-box;padding:12px!important;background:var(--theme-wash,#eff6ff)}.tu-page .tu-layout{display:flex!important;flex-direction:column!important;gap:12px!important;width:100%;min-width:0;overflow:visible!important}.tu-page .tu-head{display:flex!important;visibility:visible!important;opacity:1!important;position:relative!important;flex-shrink:0;width:100%;margin:0!important}.tu-page .tu-tools{margin:0!important;padding:0!important;min-height:30px;flex-shrink:0}.tu-page .tu-table-wrap{margin:0!important;width:100%;box-sizing:border-box}
.tu-head{display:flex;align-items:center;gap:12px;min-height:76px;padding:12px 16px;background:var(--theme-surface,white);border:1px solid var(--theme-border,#d5e3f5);border-radius:9px;box-sizing:border-box}
.tu-icon{display:grid;place-items:center;width:42px;height:42px;background:var(--theme-wash,#dbeafe);color:var(--theme-link,#0866dc);border-radius:7px;flex-shrink:0}
.tu-head h2{font-size:19px;font-weight:650;margin:0}.tu-head p{margin:3px 0 0;color:var(--theme-muted,#64748b)}
.tu-tools{display:flex;align-items:center;gap:6px;flex-wrap:wrap;position:relative;z-index:20}.tu-spacer{flex:1}
.tu-search{position:relative;display:block;height:30px;width:210px;flex:0 0 210px;margin:0;padding:0;border:0!important;background:transparent!important;box-shadow:none!important}
.tu-search svg{position:absolute;left:9px;top:50%;transform:translateY(-50%);pointer-events:none;color:var(--theme-link,#0866dc);z-index:1}
.tu-page .tu-search > input{all:unset!important;display:block!important;box-sizing:border-box!important;width:100%!important;height:30px!important;padding:0 9px 0 30px!important;border:1px solid var(--theme-border,#d5e3f5)!important;border-radius:6px!important;background:var(--theme-surface,#fff)!important;color:var(--theme-text,#10243e)!important;font:inherit!important;box-shadow:none!important;outline:none!important}
.tu-page .tu-search > input:focus{border-color:#0866dc!important}.tu-page .tu-search > input::placeholder{color:var(--theme-muted,#64748b)!important;opacity:1!important}
.tu-page button,.tu-modal button,.tu-filter select{cursor:pointer}.tu-page button:disabled,.tu-modal button:disabled{cursor:not-allowed;opacity:.55}
.tu-btn,.tu-action{display:inline-flex;align-items:center;justify-content:center;gap:5px;background:var(--theme-surface,white);border:1px solid var(--theme-border,#d5e3f5);border-radius:5px;color:var(--theme-text,#10243e);padding:0 9px;height:30px;font-size:12px;white-space:nowrap;box-sizing:border-box}.tu-action{height:24px;background:var(--theme-wash,#eff6ff);color:var(--theme-link,#0866dc);border-color:var(--theme-border,#bfdbfe)}.tu-btn.active{background:#0866dc;color:white;border-color:#0866dc}.tu-btn:hover,.tu-action:hover{background:var(--theme-wash,#e8f2ff);color:var(--theme-text,#10243e)}
.tu-filter-anchor{position:relative}.tu-filter{position:absolute;right:0;top:36px;width:340px;max-width:calc(100vw - 24px);padding:12px;box-sizing:border-box;background:var(--theme-surface,white);border:1px solid var(--theme-border,#d5e3f5);border-radius:8px;box-shadow:0 8px 24px #10243e20;z-index:100}.tu-filter-head{display:flex;align-items:center;gap:8px;margin-bottom:10px}.tu-filter-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}.tu-filter label{display:grid;gap:4px;font-size:11px;color:var(--theme-text,#475569);min-width:0}.tu-filter select,.tu-filter input{width:100%;min-width:0;height:30px;border:1px solid var(--theme-border,#d5e3f5);background:var(--theme-surface,white);border-radius:5px;padding:0 5px;font-size:11px;box-sizing:border-box;color:var(--theme-text,#10243e)}.tu-filter .tu-done{width:100%;margin-top:10px;background:#0866dc;color:white}
.tu-table-wrap{border:1px solid var(--theme-border,#d5e3f5);border-radius:7px;background:var(--theme-surface,white);overflow:hidden;position:relative;z-index:0}.tu-scroll{max-height:272px;overflow:auto}.tu-table{width:100%;min-width:1250px;table-layout:fixed;border-collapse:separate;border-spacing:0;font-size:12px;text-align:left}.tu-table th{overflow:hidden;text-overflow:ellipsis;height:32px;position:sticky;top:0;z-index:2;background:var(--theme-table-head,#eaf2fc);color:var(--theme-text,#475569);font-weight:600;padding:0 8px;white-space:nowrap;border-bottom:1px solid var(--theme-border,#d5e3f5)}.tu-table td{overflow:hidden;text-overflow:ellipsis;height:30px;box-sizing:border-box;padding:2px 8px;white-space:nowrap;border-bottom:1px solid var(--theme-border,#e2e8f0)}.tu-table tr:last-child td{border-bottom:0}.tu-table tbody tr:nth-child(even){background:var(--theme-surface,#f8fafc)}.tu-table tbody tr:hover{background:var(--theme-table-head,#e8f2ff)}.tu-table.pending th:first-child{width:75px;left:0;z-index:3}.tu-table.pending td:first-child{position:sticky;left:0;z-index:1;background:var(--theme-surface,white)}.tu-table.pending tr:nth-child(even) td:first-child{background:var(--theme-surface,#f8fafc)}.tu-table tbody tr[aria-hidden=true] td{position:static!important;background:transparent!important;box-shadow:none!important}.tu-footer{border-top:1px solid var(--theme-border,#d5e3f5);padding:6px 10px;color:var(--theme-muted,#64748b);font-size:11px}.tu-modal{color:var(--theme-text,#10243e);font-size:12px;background:var(--theme-surface,white)!important}.tu-modal input:not([type=checkbox]){height:32px!important;font-size:12px;border-color:var(--theme-border,#d5e3f5)}.tu-modal label{font-size:12px;color:var(--theme-text,#475569);font-weight:500}.tu-modal [role=combobox]{height:32px!important;font-size:12px}.tu-modal button:hover{color:var(--theme-text,#10243e)}.tu-modal .tu-yesno{display:flex;gap:8px}.tu-modal .tu-yesno button{flex:1;height:32px;border:1px solid var(--theme-border,#d5e3f5);border-radius:5px;background:var(--theme-surface,white)}.tu-modal .tu-yesno button.active{background:var(--theme-table-head,#eff6ff);border-color:#0866dc;color:var(--theme-link,#0866dc)}.tu-check-good{color:var(--theme-success,#15803d);background:var(--theme-success-soft,#dcfce7);padding:2px 7px;border-radius:4px}.tu-check-bad{color:var(--theme-danger,#dc2626);background:var(--theme-danger-soft,#fee2e2);padding:2px 7px;border-radius:4px}

.tu-page .tu-layout>.tu-head,.tu-page .tu-layout>.tu-tools,.tu-page .tu-layout>.tu-table-wrap{flex-shrink:0!important;position:relative!important;float:none!important;transform:none!important;max-width:100%!important;visibility:visible!important;opacity:1!important}
.tu-page .tu-layout>.tu-head{min-height:76px!important;height:auto!important;overflow:visible!important;display:flex!important}
.tu-page .tu-layout>.tu-tools{margin-top:0!important;margin-bottom:0!important;z-index:30!important;overflow:visible!important}
.tu-page .tu-layout>.tu-table-wrap{z-index:0!important}
.tu-page .tu-tools button,.tu-page .tu-filter button{height:30px!important;min-height:30px!important;border-radius:6px!important;box-shadow:none!important;padding:0 9px!important;font-size:12px!important;line-height:1!important}
.tu-page .tu-search{height:30px!important}.tu-page .tu-search>input{border-radius:6px!important;min-height:0!important;max-height:30px!important}
.tu-page .tu-table{margin:0!important;border:0!important;table-layout:fixed!important}.tu-page .tu-table th{height:32px!important;box-sizing:border-box!important;padding:0 6px!important;line-height:16px!important;font-size:12px!important}.tu-page .tu-table tbody tr:not([aria-hidden=true])>td{height:30px!important;max-height:30px!important;padding:2px 6px!important;line-height:24px!important;font-size:12px!important}.tu-page .tu-table tbody tr:not([aria-hidden=true]){height:30px!important}.tu-page .tu-table .tu-action{height:24px!important;min-height:24px!important;border-radius:5px!important;padding:0 9px!important;font-size:12px!important;line-height:1!important}
.tu-page .tu-scroll{min-height:0!important;height:auto!important;max-height:272px!important}.tu-page .tu-footer{margin:0!important;border-bottom:0!important;border-top:1px solid var(--theme-border,#D5E3F5)!important}.tu-page .tu-table tbody tr:last-child td{border-bottom:0!important}
.tu-modal .tu-yesno button{min-height:32px!important;border-radius:5px!important}.tu-modal input:not([type=checkbox]){border-radius:6px!important;box-shadow:none!important}.tu-modal button{cursor:pointer}.tu-modal button:disabled{cursor:not-allowed}
            `}</style>
			<div
				className="tu-layout"
				style={{
					display: "flex",
					flexDirection: "column",
					gap: 12,
					width: "100%",
					minWidth: 0,
					overflow: "visible",
				}}
			>
				<div
					className="tu-head"
					style={{
						display: "flex",
						alignItems: "center",
						gap: 12,
						minHeight: 76,
						padding: "12px 16px",
						width: "100%",
						boxSizing: "border-box",
						background: "var(--theme-surface, #FFFFFF)",
						border: "1px solid #D5E3F5",
						borderRadius: 9,
						flexShrink: 0,
					}}
				>
					<div className="tu-icon">
						<Truck size={25} />
					</div>
					<div style={{ minWidth: 0 }}>
						<div
							style={{
								fontSize: 19,
								fontWeight: 650,
								color: "var(--theme-text, #10243e)",
								lineHeight: 1.3,
							}}
						>
							Transporting Update
						</div>
						<div style={{ marginTop: 3, color: "var(--theme-muted, #64748b)", fontSize: 12 }}>
							Validate store receiving results and update transportation
							details.
						</div>
					</div>
				</div>
				<div
					className="tu-tools"
					style={{
						display: "flex",
						alignItems: "center",
						gap: 8,
						minHeight: 30,
						position: "relative",
						zIndex: 20,
						flexWrap: "wrap",
						margin: 0,
					}}
				>
					<div className="tu-search">
						<Search size={15} />
						<input
							type="text"
							aria-label="Search records"
							placeholder="Search..."
							value={search}
							onChange={(e) => setSearch(e.target.value)}
						/>
					</div>
					<div className="tu-spacer" />
					{(["pending", "history"] as const).map((t) => (
						<button
							type="button"
							key={t}
							className={`tu-btn ${tab === t ? "active" : ""}`}
							onClick={() => {
								if (t === tab) return;
								setTab(t);
								setFilters({});
								setFilterOpen(false);
								setScrollTop(0);
								if (scrollRef.current) scrollRef.current.scrollTop = 0;
							}}
						>
							{t === "pending" ? "Pending" : "History"} (
							{t === "pending" ? pendingData.length : historyData.length})
						</button>
					))}
					<div className="tu-filter-anchor" ref={filterRef}>
						<button
							className="tu-btn"
							onClick={() => setFilterOpen((v) => !v)}
							aria-expanded={filterOpen}
						>
							<SlidersHorizontal size={14} /> Filter{" "}
							{Object.values(filters).filter(Boolean).length || ""}
						</button>
						{filterOpen && (
							<div className="tu-filter">
								<div className="tu-filter-head">
									<strong>Filters</strong>
									<div className="tu-spacer" />
									<button className="tu-action" onClick={() => setFilters({})}>
										Clear All
									</button>
									<button
										className="tu-action"
										aria-label="Close filters"
										onClick={() => setFilterOpen(false)}
									>
										<X size={13} />
									</button>
								</div>
								<div className="tu-filter-grid">
									{fields.map(([k, label]) => (
										<label key={k}>
											{label}
											<select
												value={filters[k] || ""}
												onChange={(e) =>
													setFilters((f) => ({ ...f, [k]: e.target.value }))
												}
											>
												<option value="">All</option>
												{(filterOptions[k] || []).map((v) => (
													<option key={v} value={v}>
														{v}
													</option>
												))}
											</select>
										</label>
									))}
									{["from", "to"].map((k) => (
										<label key={k}>
											Planned {k === "from" ? "From" : "To"}
											<input
												type="date"
												value={filters[k] || ""}
												onChange={(e) =>
													setFilters((f) => ({ ...f, [k]: e.target.value }))
												}
											/>
										</label>
									))}
								</div>
								<button
									className="tu-btn tu-done"
									onClick={() => setFilterOpen(false)}
								>
									Done
								</button>
							</div>
						)}
					</div>
					<button className="tu-btn" onClick={exportCsv}>
						<Download size={14} /> CSV
					</button>
				</div>
				<div
					className="tu-table-wrap"
					style={{
						width: "100%",
						boxSizing: "border-box",
						margin: 0,
						border: "1px solid #D5E3F5",
						borderRadius: 7,
						background: "var(--theme-surface, #FFFFFF)",
						overflow: "hidden",
					}}
				>
					<div
						className="tu-scroll"
						ref={scrollRef}
						onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
					>
						<table
							className={`tu-table ${tab}`}
							style={{ minWidth: tab === "pending" ? 1226 : 1910 }}
						>
							<colgroup>
								{activeColumns.map((c, i) => {
									const name = String(c.header || "");
									const widths: Record<string, number> = {
										Action: 76,
										"Lift No.": 95,
										"Indent No.": 105,
										Product: 180,
										Vendor: 160,
										"Firm Name": 125,
										"Order Qty": 100,
										"Rec. Qty": 90,
										"Physical Good?": 125,
										"Planned Date": 170,
										"HOD Status": 115,
										"Trans. Include": 125,
										Transporter: 150,
										"Vehicle No.": 125,
										"Driver Name": 145,
										"Driver Mobile": 140,
										"Freight Amount": 125,
										Date: 170,
									};
									return <col key={i} style={{ width: widths[name] || 120 }} />;
								})}
							</colgroup>
							<thead>
								{table.getHeaderGroups().map((g) => (
									<tr key={g.id}>
										{g.headers.map((h) => (
											<th
												key={h.id}
												title={
													typeof h.column.columnDef.header === "string"
														? h.column.columnDef.header
														: undefined
												}
											>
												{flexRender(h.column.columnDef.header, h.getContext())}
											</th>
										))}
									</tr>
								))}
							</thead>
							<tbody>
								{start > 0 && allRows.length > 0 && (
									<tr aria-hidden="true">
										<td
											colSpan={activeColumns.length}
											style={{ height: start * 30, padding: 0, border: 0 }}
										/>
									</tr>
								)}
								{visibleRows.map((r) => (
									<tr key={r.id}>
										{r.getVisibleCells().map((c) => (
											<td
												key={c.id}
												title={
													c.getValue() == null
														? undefined
														: String(c.getValue())
												}
											>
												{c.column.accessorFn &&
												(isBlankTableValue(c.getValue()) ||
													missingNumericCells.get(r.original)?.has(c.column.id))
													? "-"
													: flexRender(c.column.columnDef.cell, c.getContext())}
											</td>
										))}
									</tr>
								))}
								{end < allRows.length && (
									<tr aria-hidden="true">
										<td
											colSpan={activeColumns.length}
											style={{
												height: (allRows.length - end) * 30,
												padding: 0,
												border: 0,
											}}
										/>
									</tr>
								)}
								{!filtered.length && (
									<tr>
										<td
											colSpan={activeColumns.length}
											style={{ textAlign: "center", height: 60 }}
										>
											{dataLoading ? "Loading..." : "No records found"}
										</td>
									</tr>
								)}
							</tbody>
						</table>
					</div>
					<div className="tu-footer">
						{filtered.length} out of {source.length} records
					</div>
				</div>
			</div>
			<Dialog
				open={openDialog}
				onOpenChange={(v) => {
					if (!isSubmitting) {
						setOpenDialog(v);
						if (!v) setSelectedItem(null);
					}
				}}
			>
				{selectedItem && (
					<DialogContent
						className="tu-modal sm:max-w-2xl max-h-[90vh] overflow-y-auto"
						style={{ padding: 16, gap: 12 }}
					>
						<Form {...form}>
							<form
								onSubmit={form.handleSubmit(onSubmit)}
								className="space-y-3"
							>
								<DialogHeader className="border-b pb-3">
									<div className="flex items-center gap-3">
										<div className="tu-icon">
											<Truck size={22} />
										</div>
										<div>
											<DialogTitle className="text-lg font-semibold">
												Transporting Update
											</DialogTitle>
											<DialogDescription className="text-xs">
												Verify receiving results for {selectedItem.liftNumber}
											</DialogDescription>
										</div>
									</div>
								</DialogHeader>
								<div className="rounded-md border border-[var(--theme-border,#D5E3F5)] bg-[var(--theme-surface,#F8FAFC)] p-3">
									<h4 className="text-xs font-semibold mb-2">
										Record Information
									</h4>
									<div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
										{[
											["Lift Number", selectedItem.liftNumber],
											["Indent Number", selectedItem.indentNo],
											["Firm Name", selectedItem.firmNameMatch],
											["Product Name", selectedItem.productName],
											["Vendor Name", selectedItem.vendorName],
											["PO Number", selectedItem.poNumber],
											["Order Qty", selectedItem.qty],
											["Received Qty", selectedItem.receivedQuantity],
											["Bill Amount", money(selectedItem.billAmount)],
										].map(([label, value]) => (
											<div key={label}>
												<div className="text-[11px] text-slate-500">
													{label}
												</div>
												<div className="font-medium break-words">
													{value === "" || value == null ? "—" : value}
												</div>
											</div>
										))}
									</div>
								</div>
								<div className="rounded-md border border-[var(--theme-border,#D5E3F5)] p-3 space-y-3">
									<h4 className="flex items-center gap-2 font-semibold">
										<Truck size={16} className="text-[var(--theme-link,#0866DC)]" />{" "}
										Transportation Details
									</h4>
									<FormField
										control={form.control}
										name="transportationInclude"
										render={({ field }) => (
											<FormItem>
												<FormLabel>Transportation Include *</FormLabel>
												<FormControl>
													<div className="tu-yesno">
														{["Yes", "No"].map((v) => (
															<button
																type="button"
																key={v}
																aria-pressed={field.value === v}
																className={field.value === v ? "active" : ""}
																disabled={isSubmitting}
																onClick={() => field.onChange(v)}
															>
																{v}
															</button>
														))}
													</div>
												</FormControl>
												<FormMessage />
											</FormItem>
										)}
									/>
									{transportationInclude === "Yes" ? (
										<>
											<div className="grid grid-cols-2 gap-3">
												{(
													[
														[
															"transporterName",
															"Transporter Name",
															"Enter transporter name",
														],
														[
															"vehicleNo",
															"Vehicle No.",
															"Enter vehicle number",
														],
														["driverName", "Driver Name", "Enter driver name"],
														[
															"driverMobileNo",
															"Driver Mobile No.",
															"Enter mobile number",
														],
													] as const
												).map(([name, label, placeholder]) => (
													<FormField
														key={name}
														control={form.control}
														name={name}
														render={({ field }) => (
															<FormItem>
																<FormLabel>{label} *</FormLabel>
																<FormControl>
																	<Input
																		{...field}
																		type={
																			name === "driverMobileNo" ? "tel" : "text"
																		}
																		maxLength={
																			name === "driverMobileNo" ? 16 : undefined
																		}
																		placeholder={placeholder}
																		disabled={isSubmitting}
																	/>
																</FormControl>
																<FormMessage />
															</FormItem>
														)}
													/>
												))}
											</div>
											<FormField
												control={form.control}
												name="amount"
												render={({ field }) => (
													<FormItem>
														<FormLabel>Freight Amount (₹) *</FormLabel>
														<FormControl>
															<Input
																{...field}
																type="number"
																min="0"
																step="any"
																placeholder="0.00"
																disabled={isSubmitting}
															/>
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>
											<div className="flex justify-between items-center rounded-md border bg-[var(--theme-surface,#F8FAFC)] p-2">
												<span>Total Freight Amount</span>
												<strong className="text-[var(--theme-link,#0866DC)] text-base">
													{money(Number(form.watch("amount")) || 0)}
												</strong>
											</div>
										</>
									) : transportationInclude === "No" ? (
										<div className="bg-[var(--theme-surface,#F8FAFC)] border rounded-md p-3 text-slate-500">
											Transportation details are not required.
										</div>
									) : null}
								</div>
								<DialogFooter className="border-t pt-3">
									<DialogClose asChild>
										<Button
											type="button"
											variant="outline"
											className="h-8"
											disabled={isSubmitting}
										>
											Cancel
										</Button>
									</DialogClose>
									<Button
										type="submit"
										disabled={isSubmitting || !transportationInclude}
										className="h-8 bg-[#0866DC] text-white hover:bg-[var(--theme-wash,#DBEAFE)] hover:text-[var(--theme-text,#10243E)]"
									>
										{isSubmitting ? (
											<Loader size={16} />
										) : (
											<CheckSquare size={15} />
										)}{" "}
										Save Update
									</Button>
								</DialogFooter>
							</form>
						</Form>
					</DialogContent>
				)}
			</Dialog>
		</div>
	);
};
