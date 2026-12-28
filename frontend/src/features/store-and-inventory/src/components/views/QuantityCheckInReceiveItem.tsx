import { permissionColumns } from "@/components/ui/permission-columns";
import { useEffect, useState, useMemo, useRef } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
	fetchStoreInRecords,
	updateStoreInQuantityCheck,
	uploadBillCopy,
	type StoreInRecord,
} from "@/services/storeInService";
import {
	Dialog,
	DialogContent,
	DialogTitle,
	DialogDescription,
} from "../ui/dialog";
import {
	Form,
	FormField,
	FormItem,
	FormLabel,
	FormControl,
	FormMessage,
} from "../ui/form";
// import { toast } from "sonner";
import { toast } from "react-toastify";
import {
	ClipboardCheck,
	Search,
	SlidersHorizontal,
	Download,
	ExternalLink,
	X,
	Package,
	Upload,
	CheckCircle2,
	XCircle,
	UserCheck,
	ShieldCheck,
	FileCheck,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { formatDateTime, parseCustomDate } from "@/lib/utils";
const money = (v: unknown) =>
	"₹" +
	(Number(v) || 0).toLocaleString("en-IN", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});
const dateText = (v: unknown) => {
	if (!v) return "-";
	try {
		const d = parseCustomDate(String(v));
		return Number.isNaN(d.getTime()) ? String(v) : formatDateTime(d);
	} catch {
		return String(v);
	}
};
const dateKey = (v: unknown) => {
	if (!v) return "";
	try {
		const d = parseCustomDate(String(v));
		if (Number.isNaN(d.getTime())) return "";
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
	} catch {
		return "";
	}
};
const csvCell = (v: unknown) => {
	let t = String(v ?? "");
	if (/^[=+@\-\t\r]/.test(t)) t = "'" + t;
	return '"' + t.replace(/"/g, '""') + '"';
};

type Data = StoreInPendingData | StoreInHistoryData;
type Col = {
	key: string;
	label: string;
	width: number;
	kind?: "date" | "planned" | "money" | "link" | "check" | "long" | "status";
};
const common: Col[] = [
	{ key: "timestamp", label: "Timestamp", width: 165, kind: "date" },
	{ key: "liftNumber", label: "Lift Number", width: 105 },
	{ key: "indentNumber", label: "Indent No.", width: 105 },
	{ key: "billNo", label: "Bill No.", width: 100 },
	{ key: "vendorName", label: "Vendor Name", width: 160 },
	{ key: "firmNameMatch", label: "Firm Name", width: 100 },
	{ key: "productName", label: "Product Name", width: 165 },
	{ key: "qty", label: "Qty", width: 65 },
	{ key: "typeOfBill", label: "Type Of Bill", width: 110 },
	{ key: "billAmount", label: "Bill Amount", width: 120, kind: "money" },
	{ key: "paymentType", label: "Payment Type", width: 120 },
	{
		key: "advanceAmountIfAny",
		label: "Advance Amount If Any",
		width: 155,
		kind: "money",
	},
	{ key: "photoOfBill", label: "Photo Of Bill", width: 100, kind: "link" },
	{ key: "transportationInclude", label: "Transportation Include", width: 155 },
];
const checks: Col[] = [
	{ key: "damageOrder", label: "Physical Good ?", width: 115, kind: "check" },
	{ key: "quantityAsPerBill", label: "Qty Match?", width: 100, kind: "check" },
	{
		key: "priceAsPerPoCheck",
		label: "Price Match?",
		width: 105,
		kind: "check",
	},
	{ key: "remark", label: "Remark", width: 160, kind: "long" },
	{ key: "planned7Date", label: "Planned Date", width: 115, kind: "planned" },
];
const pendingCols: Col[] = [
	...common,
	{ key: "transporterName", label: "Transporter Name", width: 150 },
	{ key: "amount", label: "Amount", width: 110, kind: "money" },
	...checks,
];
const historyCols: Col[] = [
	...common,
	{ key: "status", label: "Status", width: 85, kind: "status" },
	{
		key: "billCopyAttached",
		label: "Bill Copy Attached",
		width: 135,
		kind: "link",
	},
	{ key: "debitNote", label: "Debit Note", width: 90 },
	{ key: "reason", label: "Reason", width: 180, kind: "long" },
	...checks,
];
const val = (r: Data, k: string): unknown =>
	(r as unknown as Record<string, unknown>)[k];
const checkText = (k: string, v: unknown) =>
	v === "Yes"
		? k === "damageOrder"
			? "Good"
			: "Match"
		: v === "No"
			? k === "damageOrder"
				? "Not Good"
				: "Mismatch"
			: "Not Checked";
const checkClass = (v: unknown) =>
	v === "Yes" ? "grn-good" : v === "No" ? "grn-bad" : "grn-neutral";
const styles = `
.grn-page,.grn-dialog{color:var(--theme-text,#10243e);font-size:12px;box-sizing:border-box;--grn-border:var(--theme-border,#d5e3f5);--grn-blue:#0866dc;}
.grn-page *, .grn-dialog *{box-sizing:border-box;}
.grn-page{display:flex;flex-direction:column;gap:12px;padding:12px;background:var(--theme-wash,#eff6ff);min-width:0;width:100%;overflow:visible;}
.grn-heading{display:flex!important;align-items:center;gap:12px;min-height:76px;padding:12px 16px;background:var(--theme-surface,#fff);border:1px solid var(--grn-border);border-radius:10px;width:100%;}
.grn-icon{width:42px;height:42px;flex:0 0 42px;display:flex;align-items:center;justify-content:center;background:var(--theme-wash,#dbeafe);color:var(--grn-blue);border-radius:9px;}
.grn-heading h2{font-size:20px;font-weight:650;margin:0;line-height:1.3;color:var(--theme-text,#10243e);}.grn-heading p{font-size:12px;margin:3px 0 0;color:var(--theme-muted,#64748b);}
.grn-toolbar{position:relative;z-index:20;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;overflow:visible;}
.grn-tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-left:auto;}
.grn-page button,.grn-dialog button:not([aria-label="Close"]),.grn-small{display:inline-flex;align-items:center;justify-content:center;gap:5px;border:1px solid var(--grn-border);border-radius:6px;background:var(--theme-surface,#fff);color:var(--theme-text,#10243e);font-size:12px;font-weight:500;height:30px;padding:0 10px;white-space:nowrap;cursor:pointer;box-shadow:none;text-decoration:none;}
.grn-page button:hover,.grn-dialog button:hover,.grn-small:hover{background:var(--theme-wash,#e8f2ff);color:var(--theme-text,#10243e);}.grn-page button.grn-active,.grn-dialog button.grn-active{background:#0866dc;color:#fff;border-color:#0866dc;}.grn-page button.grn-active:hover,.grn-dialog button.grn-active:hover{background:#0754b5;color:#fff;}.grn-dialog button:disabled{opacity:.5;cursor:not-allowed;}
.grn-search{display:flex;align-items:center;gap:8px;width:210px;height:30px;border:1px solid var(--grn-border);border-radius:6px;background:var(--theme-surface,#fff);padding:0 9px;color:var(--grn-blue);}
.grn-page .grn-search input{appearance:none!important;display:block!important;width:100%!important;min-width:0!important;height:26px!important;border:0!important;border-radius:0!important;outline:0!important;box-shadow:none!important;background:transparent!important;padding:0!important;margin:0!important;color:var(--theme-text,#10243e)!important;font-size:12px!important;}
.grn-search:focus-within{border-color:#0866dc;}.grn-filter-anchor{position:relative;}.grn-filter{position:absolute;right:0;top:calc(100% + 5px);z-index:100;width:340px;max-width:calc(100vw - 24px);background:var(--theme-surface,#fff);border:1px solid var(--grn-border);border-radius:9px;padding:12px;box-shadow:0 8px 24px #10243e20;}
.grn-filter-head{display:flex;align-items:center;gap:6px;margin-bottom:10px;}.grn-filter-head strong{margin-right:auto;}.grn-filter-head button{border:0;height:24px;padding:0 4px;color:var(--grn-blue);}.grn-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}.grn-grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}.grn-filter label{display:block;min-width:0;font-size:11px;color:var(--theme-text,#475569);}.grn-filter select,.grn-filter input,.grn-dialog .grn-control{display:block;width:100%;min-width:0;height:30px;padding:0 7px;background:var(--theme-surface,white);color:var(--theme-text,#10243e);border:1px solid var(--grn-border);border-radius:6px;box-shadow:none;font-size:12px;}.grn-filter label select,.grn-filter label input{margin-top:4px;}.grn-done{width:100%;margin-top:10px;}
.grn-table-card{background:var(--theme-surface,white);border:1px solid var(--grn-border);border-radius:8px;overflow:hidden;position:relative;z-index:0;}.grn-viewport{overflow:auto;width:100%;}.grn-page table{border-collapse:separate;border-spacing:0;table-layout:fixed;width:100%;font-size:12px;}.grn-page th,.grn-page td{padding:0 6px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.2;border:0!important;}.grn-page th{position:sticky;top:0;z-index:2;height:32px;background:var(--theme-table-head,#eaf2fc);font-size:12px;font-weight:600;color:var(--theme-text,#475569);}.grn-page tbody tr{height:30px;background:var(--theme-surface,white);}.grn-page tbody tr.grn-alt{background:var(--theme-surface,#f8fafc);}.grn-page tbody td{height:30px;box-shadow:none;}.grn-page tbody tr:not(:first-child):not(.grn-spacer) td{box-shadow:inset 0 1px #e2e8f0;}.grn-page tbody tr:hover{background:var(--theme-table-head,#e8f2ff);}.grn-page .grn-sticky{position:sticky;left:0;z-index:1;background:inherit;}.grn-page th.grn-sticky{z-index:3;background:var(--theme-table-head,#eaf2fc);}.grn-page .grn-small{height:24px;padding:0 7px;color:var(--theme-link,#0866dc);background:var(--theme-table-head,#eff6ff);}.grn-page .grn-spacer,.grn-page .grn-spacer td{padding:0!important;border:0!important;box-shadow:none!important;}.grn-page td.grn-empty{height:95px;text-align:center;color:var(--theme-muted,#64748b);box-shadow:none;}.grn-footer{display:flex;justify-content:space-between;gap:8px;border-top:1px solid var(--grn-border);padding:8px 10px;color:var(--theme-muted,#64748b);}.grn-footer strong,.grn-money{color:var(--theme-link,#0866dc);}.grn-good{color:var(--theme-success,#15803d);background:var(--theme-success-soft,#dcfce7);padding:3px 7px;border-radius:4px;}.grn-muted{color:var(--theme-muted,#64748b);}
.grn-dialog{background:var(--theme-surface,white)!important;border:1px solid var(--theme-border,#d5e3f5)!important;border-radius:12px!important;}.grn-popup-head{display:flex;gap:10px;align-items:center;padding-bottom:10px;border-bottom:1px solid var(--grn-border);}.grn-popup-head h2{font-size:18px;}.grn-form{display:flex;flex-direction:column;gap:12px;}.grn-form section,.grn-record{border:1px solid var(--grn-border);border-radius:8px;padding:10px;}.grn-record{background:var(--theme-surface,#f8fafc);}.grn-form h3{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;margin:0 0 10px;color:var(--theme-text,#10243e);}.grn-form h3 svg{color:var(--theme-link,#0866dc);}.grn-record span,.grn-record strong{display:block;overflow-wrap:anywhere;}.grn-record span{font-size:11px;color:var(--theme-muted,#64748b);margin-bottom:3px;}.grn-record strong{font-size:12px;font-weight:600;}.grn-dialog .grn-control{height:32px;}.grn-dialog .grn-textarea{height:54px;padding:7px;resize:vertical;}.grn-total{display:flex;justify-content:space-between;align-items:center;background:var(--theme-surface,#f8fafc);border:1px solid var(--grn-border);border-radius:6px;padding:8px;margin-top:10px;}.grn-total strong,.grn-popup-footer strong{color:var(--theme-link,#0866dc);font-size:16px;}.grn-upload{display:flex;align-items:center;gap:10px;padding:10px;background:var(--theme-surface,#f8fafc);border:1px dashed var(--theme-border,#bfdbfe);border-radius:8px;color:var(--theme-link,#0866dc);}.grn-upload div{min-width:0;flex:1;}.grn-upload input{display:block;max-width:100%;font-size:12px;margin-top:5px;}.grn-upload img{width:65px;height:50px;object-fit:contain;}.grn-popup-footer{position:sticky;bottom:-16px;display:flex;align-items:center;gap:8px;background:var(--theme-surface,white);border-top:1px solid var(--grn-border);padding:10px 0;z-index:4;}.grn-popup-footer div{margin-right:auto;}.grn-popup-footer small,.grn-popup-footer strong{display:block;}.grn-popup-footer small{color:var(--theme-muted,#64748b);font-size:11px;}
@media(max-width:600px){.grn-grid3{grid-template-columns:repeat(2,minmax(0,1fr));}.grn-toolbar{align-items:flex-start;}.grn-tools{margin-left:0;}.grn-filter{right:-50px;}.grn-footer{flex-wrap:wrap;}}

.grn-page .grn-money{text-align:right;font-variant-numeric:tabular-nums;}.grn-bad,.grn-good,.grn-neutral{display:inline-block;padding:3px 7px;border-radius:4px;white-space:nowrap;}.grn-bad{background:var(--theme-danger-soft,#fee2e2);color:var(--theme-danger,#dc2626);}.grn-neutral{background:var(--theme-wash,#f1f5f9);color:var(--theme-muted,#64748b);}.grn-check{border:1px solid var(--theme-border,#d5e3f5);border-radius:8px;padding:10px;min-height:64px;display:flex;flex-direction:column;gap:6px;justify-content:center;}.grn-check strong{display:flex;gap:5px;align-items:center;}.grn-dialog .grn-choice{width:100%;height:36px;}.grn-dialog .grn-accept{background:var(--theme-success-soft,#f0fdf4)!important;border-color:#16a34a!important;color:var(--theme-success,#15803d)!important;}.grn-dialog .grn-reject{background:var(--theme-danger-soft,#fef2f2)!important;border-color:#dc2626!important;color:var(--theme-danger,#dc2626)!important;}.grn-dialog .grn-reason,.grn-dialog .grn-upload{height:84px;min-height:84px;}.grn-dialog .grn-reason{resize:none;padding:8px;}.grn-upload input{width:100%;min-width:0;}.grn-dialog label{font-size:12px;color:var(--theme-text,#475569);}.grn-dialog .grn-popup-footer{justify-content:flex-end;}.grn-dialog .grn-popup-footer div{margin-right:auto;}.grn-long{cursor:pointer;text-align:left;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;width:100%;}.grn-text-dialog{white-space:pre-wrap;overflow-wrap:anywhere;}
`;
interface StoreInPendingData {
	liftNumber: string;
	indentNumber: string;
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
	firmNameMatch: string;
	damageOrder?: string;
	quantityAsPerBill?: string;
	priceAsPerPo?: number;
	priceAsPerPoCheck?: string;
	remark?: string;
	planned7Date: string;
	timestamp: string;
	hodStatus?: string;
	hodRemark?: string;
}

interface StoreInHistoryData {
	liftNumber: string;
	indentNumber: string;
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
	status: string;
	billCopyAttached: string;
	debitNote: string;
	reason: string;
	firmNameMatch: string;
	damageOrder?: string;
	quantityAsPerBill?: string;
	priceAsPerPo?: number;
	priceAsPerPoCheck?: string;
	remark?: string;
	planned7Date: string;
	timestamp: string;
	hodStatus?: string;
	hodRemark?: string;
}

// ✅ Safe date formatter
const formatPlannedDate = (dateString: string) => {
	if (!dateString || dateString.trim() === "") return "";
	try {
		if (dateString.includes("/")) {
			return dateString;
		}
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

const schema = z.object({
	status: z.enum(["Accept", "Reject"]),
	billCopyAttached: z.instanceof(File).optional(),
	debitNote: z.enum(["Yes", "No"]),
	reason: z.string().trim().min(1, "Reason is required"),
});

type FormValues = z.infer<typeof schema>;

export default function RejectForGRN() {
	const { user } = useAuth();

	const [storeInRecords, setStoreInRecords] = useState<StoreInRecord[]>([]);
	const [dataLoading, setDataLoading] = useState(false);
	const [pendingData, setPendingData] = useState<StoreInPendingData[]>([]);
	const [historyData, setHistoryData] = useState<StoreInHistoryData[]>([]);
	const [selectedItem, setSelectedItem] = useState<StoreInPendingData | null>(
		null,
	);
	const [openDialog, setOpenDialog] = useState(false);

	const form = useForm<FormValues>({
		resolver: zodResolver(schema),
		defaultValues: {
			status: undefined,
			billCopyAttached: undefined,
			debitNote: undefined,
			reason: "",
		},
	});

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
				.filter((i) => i.planned7 !== "" && i.actual7 === "")
				.sort((a, b) =>
					(b.liftNumber || "").localeCompare(a.liftNumber || "", undefined, {
						numeric: true,
						sensitivity: "base",
					}),
				)
				.map((i) => ({
					liftNumber: i.liftNumber || "",
					indentNumber: i.indentNo || "",
					billNo: i.billNo || "",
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
					damageOrder: i.damageOrder || "",
					quantityAsPerBill: i.quantityAsPerBill || "",
					priceAsPerPo: i.priceAsPerPo || 0,
					priceAsPerPoCheck: i.priceAsPerPoCheck || "",
					remark: i.remark || "",
					firmNameMatch: i.firmNameMatch || "",
					planned7Date: i.planned7 || "",
					timestamp: i.timestamp || "",
					hodStatus: i.hodStatus || "",
					hodRemark: i.hodRemark || "",
				})),
		);

		setHistoryData(
			filteredByFirm
				.filter((i) => i.planned7 !== "" && i.actual7 !== "")
				.sort((a, b) =>
					(b.liftNumber || "").localeCompare(a.liftNumber || "", undefined, {
						numeric: true,
						sensitivity: "base",
					}),
				)
				.map((i) => ({
					liftNumber: i.liftNumber || "",
					indentNumber: i.indentNo || "",
					billNo: i.billNo || "",
					vendorName: i.vendorName || "",
					productName: i.productName || "",
					qty: i.qty || 0,
					typeOfBill: i.typeOfBill || "",
					billAmount: i.billAmount || 0,
					paymentType: i.paymentType || "",
					advanceAmountIfAny: Number(i.advanceAmountIfAny) || 0,
					photoOfBill: i.photoOfBill || "",
					transportationInclude: i.transportationInclude || "",
					status: i.status || "",
					billCopyAttached: i.billCopyAttached || "",
					debitNote: i.sendDebitNote || "",
					reason: i.reason || "",
					damageOrder: i.damageOrder || "",
					quantityAsPerBill: i.quantityAsPerBill || "",
					priceAsPerPo: i.priceAsPerPo || 0,
					priceAsPerPoCheck: i.priceAsPerPoCheck || "",
					remark: i.remark || "",
					firmNameMatch: i.firmNameMatch || "",
					planned7Date: i.planned7 || "",
					timestamp: i.timestamp || "",
				})),
		);
	}, [storeInRecords, user.firmNameMatch]);

	useEffect(() => {
		if (!openDialog) {
			form.reset({
				status: undefined,
				billCopyAttached: undefined,
				debitNote: undefined,
				reason: "",
			});
		}
	}, [openDialog, form]);

	async function onSubmit(values: FormValues) {
		if (!selectedItem?.liftNumber) {
			toast.error("No record selected");
			return;
		}
		try {
			let billCopyAttachedUrl = "";

			if (values.status === "Accept" && values.billCopyAttached) {
				try {
					console.log("📤 Uploading bill copy...");
					billCopyAttachedUrl = await uploadBillCopy(
						values.billCopyAttached,
						selectedItem?.liftNumber || "unknown",
					);
					console.log("✅ Bill copy uploaded:", billCopyAttachedUrl);
				} catch (uploadError) {
					console.error("❌ Upload error:", uploadError);
					toast.error("Failed to upload bill copy");
					return;
				}
			}

			const currentDateTime = new Date().toISOString();

			if (!selectedItem?.liftNumber) {
				toast.error("No record selected");
				return;
			}

			console.log("📤 Updating record in Supabase...");

			await updateStoreInQuantityCheck(selectedItem.liftNumber, {
				actual7: currentDateTime,
				status: values.status,
				billCopyAttached: billCopyAttachedUrl,
				sendDebitNote: values.debitNote || "No",
				reason: values.reason,
			});

			console.log("✅ Update successful");
			toast.success(`Updated status for ${selectedItem.liftNumber}`);
			setOpenDialog(false);

			// Refresh data
			setTimeout(() => fetchAllData(), 1000);
		} catch (error) {
			console.error("❌ Error in onSubmit:", error);
			if (error instanceof Error) {
				toast.error(`Failed to update: ${error.message}`);
			} else {
				toast.error("Failed to update status");
			}
		}
	}

	const [tab, setTab] = useState<"pending" | "history">("pending");
	const [search, setSearch] = useState("");
	const [filters, setFilters] = useState<Record<string, string>>({});
	const [fromDate, setFromDate] = useState("");
	const [toDate, setToDate] = useState("");
	const [filterOpen, setFilterOpen] = useState(false);
	const [scrollTop, setScrollTop] = useState(0);
	const [longText, setLongText] = useState<{
		label: string;
		value: string;
	} | null>(null);
	const filterRef = useRef<HTMLDivElement>(null);
	const viewport = useRef<HTMLDivElement>(null);
	const decision = form.watch("status");
	const debit = form.watch("debitNote");
	const reason = form.watch("reason");
	const file = form.watch("billCopyAttached");
	const submitting = form.formState.isSubmitting;
	useEffect(() => {
		if (decision === "Reject") form.setValue("billCopyAttached", undefined);
	}, [decision, form]);
	useEffect(() => {
		if (!filterOpen) return;
		const click = (e: PointerEvent) => {
			if (!filterRef.current?.contains(e.target as Node)) setFilterOpen(false);
		};
		const key = (e: KeyboardEvent) => {
			if (e.key === "Escape") setFilterOpen(false);
		};
		document.addEventListener("pointerdown", click);
		document.addEventListener("keydown", key);
		return () => {
			document.removeEventListener("pointerdown", click);
			document.removeEventListener("keydown", key);
		};
	}, [filterOpen]);
	const source: Data[] = tab === "pending" ? pendingData : historyData;
	const cols = useMemo(
		() =>
			tab === "pending"
				? permissionColumns([
							{ key: "action", label: "Action", width: 85 } as Col,
							...pendingCols,
						], "pending", "approve")
				: historyCols,
		[tab],
	);
	const fields = useMemo(
		() => [
			{ key: "firmNameMatch", label: "Firm Name" },
			{ key: "vendorName", label: "Vendor Name" },
			{ key: "productName", label: "Product Name" },
			{ key: "typeOfBill", label: "Type Of Bill" },
			...(tab === "pending"
				? [
						{ key: "paymentType", label: "Payment Type" },
						{ key: "damageOrder", label: "Physical Good?" },
					]
				: [
						{ key: "status", label: "Status" },
						{ key: "debitNote", label: "Debit Note" },
					]),
		],
		[tab],
	);
	const options = useMemo(
		() =>
			fields.map((f) => ({
				...f,
				values: Array.from(
					new Set(
						source.map((r) => String(val(r, f.key) ?? "")).filter(Boolean),
					),
				).sort((a, b) => a.localeCompare(b)),
			})),
		[source, fields],
	);
	const rows = useMemo(() => {
		const q = search.trim().toLowerCase();
		return source.filter((r) => {
			if (
				q &&
				![
					r.liftNumber,
					r.indentNumber,
					r.billNo,
					r.productName,
					r.vendorName,
					r.firmNameMatch,
					val(r, "status"),
				].some((v) =>
					String(v ?? "")
						.toLowerCase()
						.includes(q),
				)
			)
				return false;
			if (
				fields.some(
					(f) =>
						filters[f.key] && String(val(r, f.key) ?? "") !== filters[f.key],
				)
			)
				return false;
			const d = dateKey(r.planned7Date);
			return (
				(!fromDate || (d && d >= fromDate)) && (!toDate || (d && d <= toDate))
			);
		});
	}, [source, search, filters, fields, fromDate, toDate]);
	useEffect(() => {
		setScrollTop(0);
		if (viewport.current) viewport.current.scrollTop = 0;
	}, [rows]);
	const first = Math.min(
		rows.length,
		Math.max(0, Math.floor(scrollTop / 30) - 3),
	);
	const last = Math.min(rows.length, first + 16);
	const clear = () => {
		setFilters({});
		setFromDate("");
		setToDate("");
	};
	const changeTab = (t: "pending" | "history") => {
		setTab(t);
		clear();
		setFilterOpen(false);
	};
	const activeCount =
		Object.values(filters).filter(Boolean).length +
		Number(!!fromDate) +
		Number(!!toDate);
	const exportCsv = () => {
		const c = cols.filter((x) => x.key !== "action");
		const csv = [
			c.map((x) => csvCell(x.label)).join(","),
			...rows.map((r) =>
				c
					.map((x) => {
						const v = val(r, x.key);
						return csvCell(
							x.kind === "date"
								? dateText(v)
								: x.kind === "planned"
									? formatPlannedDate(String(v || ""))
									: x.kind === "check"
										? checkText(x.key, v)
										: v,
						);
					})
					.join(","),
			),
		].join("\r\n");
		const url = URL.createObjectURL(
			new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
		);
		const a = document.createElement("a");
		a.href = url;
		a.download = `reject-for-grn-${tab}.csv`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	};
	const renderCell = (r: Data, c: Col) => {
		if (c.key === "action")
			return (
				<button
					data-workspace-action="approve" data-workspace-tab="pending"
					type="button"
					className="grn-small"
					onClick={() => {
						setSelectedItem(r as StoreInPendingData);
						setOpenDialog(true);
					}}
				>
					Process
				</button>
			);
		const v = val(r, c.key);
		if (c.kind === "link")
			return v ? (
				<a
					className="grn-small"
					href={String(v)}
					target="_blank"
					rel="noopener noreferrer"
				>
					<ExternalLink size={12} /> {c.key === "photoOfBill" ? "Bill" : "View"}
				</a>
			) : (
				"-"
			);
		if (c.kind === "date") return dateText(v);
		if (c.kind === "planned") return formatPlannedDate(String(v || "")) || "-";
		if (c.kind === "money") return money(v);
		if (c.kind === "check")
			return <span className={checkClass(v)}>{checkText(c.key, v)}</span>;
		if (c.kind === "status")
			return (
				<span
					className={
						v === "Accept"
							? "grn-good"
							: v === "Reject"
								? "grn-bad"
								: "grn-neutral"
					}
				>
					{String(v || "-")}
				</span>
			);
		if (c.kind === "long" && v)
			return (
				<span
					className="grn-long"
					role="button"
					tabIndex={0}
					onClick={() => setLongText({ label: c.label, value: String(v) })}
					onKeyDown={(e) => {
						if (e.key === "Enter" || e.key === " ") {
							e.preventDefault();
							setLongText({ label: c.label, value: String(v) });
						}
					}}
				>
					{String(v)}
				</span>
			);
		return String(v ?? "-") || "-";
	};
	return (
		<>
			<style>{styles}</style>
			<div className="grn-page">
				<div className="grn-heading">
					<div className="grn-icon">
						<ClipboardCheck size={25} />
					</div>
					<div>
						<h2>Reject For GRN</h2>
						<p>
							Process store items, verify receiving results and manage debit
							notes.
						</p>
					</div>
				</div>
				<div className="grn-toolbar">
					<div className="grn-search">
						<Search size={16} />
						<input
							aria-label="Search records"
							value={search}
							onChange={(e) => setSearch(e.target.value)}
							placeholder="Search..."
						/>
					</div>
					<div className="grn-tools">
						<button
							type="button"
							className={tab === "pending" ? "grn-active" : ""}
							onClick={() => changeTab("pending")}
						>
							Pending ({pendingData.length})
						</button>
						<button
							type="button"
							className={tab === "history" ? "grn-active" : ""}
							onClick={() => changeTab("history")}
						>
							History ({historyData.length})
						</button>
						<div className="grn-filter-anchor" ref={filterRef}>
							<button
								type="button"
								aria-expanded={filterOpen}
								onClick={() => setFilterOpen((v) => !v)}
							>
								<SlidersHorizontal size={14} /> Filter
								{activeCount ? ` (${activeCount})` : ""}
							</button>
							{filterOpen && (
								<div className="grn-filter">
									<div className="grn-filter-head">
										<strong>Filters</strong>
										<button type="button" onClick={clear}>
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
									<div className="grn-grid2">
										{options.map((f) => (
											<label key={f.key}>
												{f.label}
												<select
													value={filters[f.key] || ""}
													onChange={(e) =>
														setFilters((old) => ({
															...old,
															[f.key]: e.target.value,
														}))
													}
												>
													<option value="">All</option>
													{f.values.map((v) => (
														<option key={v} value={v}>
															{f.key === "damageOrder"
																? checkText(f.key, v)
																: v}
														</option>
													))}
												</select>
											</label>
										))}
										<label>
											Planned From
											<input
												type="date"
												value={fromDate}
												onChange={(e) => setFromDate(e.target.value)}
											/>
										</label>
										<label>
											Planned To
											<input
												type="date"
												value={toDate}
												onChange={(e) => setToDate(e.target.value)}
											/>
										</label>
									</div>
									<button
										type="button"
										className="grn-active grn-done"
										onClick={() => setFilterOpen(false)}
									>
										Done
									</button>
								</div>
							)}
						</div>
						<button type="button" onClick={exportCsv}>
							<Download size={14} /> CSV
						</button>
					</div>
				</div>
				<div className="grn-table-card">
					<div
						ref={viewport}
						className="grn-viewport"
						onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
						style={{ maxHeight: 272 }}
					>
						<table style={{ minWidth: cols.reduce((s, c) => s + c.width, 0) }}>
							<colgroup>
								{cols.map((c) => (
									<col key={c.key} style={{ width: c.width }} />
								))}
							</colgroup>
							<thead>
								<tr>
									{cols.map((c) => (
										<th
											key={c.key}
											className={
												c.key === "action"
													? "grn-sticky"
													: c.kind === "money"
														? "grn-money"
														: ""
											}
										>
											{c.label}
										</th>
									))}
								</tr>
							</thead>
							<tbody>
								{dataLoading ? (
									<tr>
										<td colSpan={cols.length} className="grn-empty">
											Loading records...
										</td>
									</tr>
								) : !rows.length ? (
									<tr>
										<td colSpan={cols.length} className="grn-empty">
											No records found
										</td>
									</tr>
								) : (
									<>
										{first > 0 && (
											<tr
												aria-hidden="true"
												className="grn-spacer"
												style={{ height: first * 30 }}
											>
												<td
													colSpan={cols.length}
													style={{ height: first * 30 }}
												/>
											</tr>
										)}
										{rows.slice(first, last).map((r, i) => (
											<tr
												key={`${first + i}-${r.liftNumber}`}
												className={(first + i) % 2 ? "grn-alt" : ""}
											>
												{cols.map((c) => (
													<td
														key={c.key}
														className={
															c.key === "action"
																? "grn-sticky"
																: c.kind === "money"
																	? "grn-money"
																	: ""
														}
														title={
															c.key === "action" || c.kind === "link"
																? undefined
																: String(val(r, c.key) ?? "")
														}
													>
														{renderCell(r, c)}
													</td>
												))}
											</tr>
										))}
										{last < rows.length && (
											<tr
												aria-hidden="true"
												className="grn-spacer"
												style={{ height: (rows.length - last) * 30 }}
											>
												<td
													colSpan={cols.length}
													style={{ height: (rows.length - last) * 30 }}
												/>
											</tr>
										)}
									</>
								)}
							</tbody>
						</table>
					</div>
					<div className="grn-footer">
						<span>
							{rows.length} out of {source.length} records
						</span>
					</div>
				</div>
			</div>
			<Dialog
				open={openDialog}
				onOpenChange={(open) => {
					if (!submitting) {
						setOpenDialog(open);
						if (!open) setSelectedItem(null);
					}
				}}
			>
				{selectedItem && (
					<DialogContent
						className="grn-dialog"
						style={{
							width: "min(672px, calc(100vw - 24px))",
							maxWidth: 672,
							maxHeight: "90vh",
							overflowY: "auto",
							padding: 16,
						}}
					>
						<div className="grn-popup-head">
							<div className="grn-icon">
								<ClipboardCheck size={24} />
							</div>
							<div>
								<DialogTitle>Process Store Item</DialogTitle>
								<DialogDescription>
									Review and process material for Lift #
									{selectedItem.liftNumber}
								</DialogDescription>
							</div>
						</div>
						<Form {...form}>
							<form
								className="grn-form"
								onSubmit={form.handleSubmit(onSubmit, () =>
									toast.error("Please fill all required fields"),
								)}
							>
								<div className="grn-record">
									<h3>
										<Package size={15} /> Item Details
									</h3>
									<div className="grn-grid3">
										{[
											["Indent Number", selectedItem.indentNumber],
											["Lift Number", selectedItem.liftNumber],
											["Bill Number", selectedItem.billNo],
											["Product Name", selectedItem.productName],
											["Vendor Name", selectedItem.vendorName],
											["Firm Name", selectedItem.firmNameMatch],
											["Quantity", selectedItem.qty],
											["Bill Amount", money(selectedItem.billAmount)],
											["Payment Type", selectedItem.paymentType],
										].map(([k, v]) => (
											<div key={String(k)}>
												<span>{k}</span>
												<strong>{String(v ?? "-") || "-"}</strong>
											</div>
										))}
									</div>
								</div>
								<div>
									<h3>
										<ShieldCheck size={15} /> Store-In Validation Results
									</h3>
									<div className="grn-grid3">
										{checks.slice(0, 3).map((c) => {
											const v = val(selectedItem, c.key);
											return (
												<div className="grn-check" key={c.key}>
													<span style={{ color: "var(--theme-muted, #64748b)" }}>{c.label}</span>
													<strong className={checkClass(v)}>
														{v === "Yes" ? (
															<CheckCircle2 size={14} />
														) : v === "No" ? (
															<XCircle size={14} />
														) : null}
														{checkText(c.key, v)}
													</strong>
												</div>
											);
										})}
									</div>
								</div>
								<div className="grn-record">
									<h3>
										<UserCheck size={15} /> HOD Decision
									</h3>
									<div className="grn-grid2">
										<div>
											<span>Decision Status</span>
											<strong
												className={
													selectedItem.hodStatus === "Approved"
														? "grn-good"
														: selectedItem.hodStatus === "Rejected"
															? "grn-bad"
															: "grn-neutral"
												}
											>
												{selectedItem.hodStatus || "N/A"}
											</strong>
										</div>
										<div>
											<span>HOD Remarks</span>
											<strong>
												{selectedItem.hodRemark || "No remarks provided."}
											</strong>
										</div>
									</div>
								</div>
								<section>
									<h3>
										<FileCheck size={15} /> Processing Details
									</h3>
									<FormField
										control={form.control}
										name="status"
										render={({ field }) => (
											<FormItem>
												<FormLabel>Status *</FormLabel>
												<FormControl>
													<div className="grn-grid2">
														{(["Accept", "Reject"] as const).map((d) => (
															<button
																key={d}
																type="button"
																aria-pressed={field.value === d}
																disabled={submitting}
																className={`grn-choice ${field.value === d ? (d === "Accept" ? "grn-accept" : "grn-reject") : ""}`}
																onClick={() => field.onChange(d)}
															>
																{d === "Accept" ? (
																	<CheckCircle2 size={15} />
																) : (
																	<XCircle size={15} />
																)}{" "}
																{d}
															</button>
														))}
													</div>
												</FormControl>
												<FormMessage />
											</FormItem>
										)}
									/>
									{decision && (
										<div
											className="grn-grid2"
											style={{ marginTop: 10, alignItems: "start" }}
										>
											<FormField
												control={form.control}
												name="debitNote"
												render={({ field }) => (
													<FormItem>
														<FormLabel>Send Debit Note *</FormLabel>
														<FormControl>
															<select
																className="grn-control"
																value={field.value || ""}
																onChange={field.onChange}
																onBlur={field.onBlur}
																ref={field.ref}
																disabled={submitting}
															>
																<option value="">Select option</option>
																<option value="Yes">Yes</option>
																<option value="No">No</option>
															</select>
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>
											<div>
												<label>Bill Amount (Read-only)</label>
												<div
													className="grn-control"
													style={{
														display: "flex",
														alignItems: "center",
														marginTop: 4,
														background: "var(--theme-wash, #f1f5f9)",
														color: "var(--theme-link, #0866dc)",
														fontWeight: 600,
													}}
												>
													{money(selectedItem.billAmount)}
												</div>
											</div>
											<div
												style={{
													gridColumn:
														decision === "Reject" ? "1 / -1" : undefined,
												}}
											>
												<FormField
													control={form.control}
													name="reason"
													render={({ field }) => (
														<FormItem>
															<FormLabel>Reason *</FormLabel>
															<FormControl>
																<textarea
																	className="grn-control grn-reason"
																	placeholder="Enter reason..."
																	disabled={submitting}
																	{...field}
																/>
															</FormControl>
															<FormMessage />
														</FormItem>
													)}
												/>
											</div>
											{decision === "Accept" && (
												<FormField
													control={form.control}
													name="billCopyAttached"
													render={({ field: { value, onChange, ...rest } }) => (
														<FormItem>
															<FormLabel>Bill Copy Attached</FormLabel>
															<FormControl>
																<div className="grn-upload">
																	<Upload size={20} />
																	<div>
																		<strong>Choose File</strong>
																		<input
																			{...rest}
																			type="file"
																			accept="image/*,.pdf"
																			disabled={submitting}
																			onChange={(e) =>
																				onChange(e.target.files?.[0])
																			}
																		/>
																		<small
																			style={{
																				display: "block",
																				overflow: "hidden",
																				textOverflow: "ellipsis",
																				whiteSpace: "nowrap",
																			}}
																		>
																			{file?.name || "Image or PDF · Optional"}
																		</small>
																	</div>
																</div>
															</FormControl>
															<FormMessage />
														</FormItem>
													)}
												/>
											)}
										</div>
									)}
								</section>
								<div className="grn-popup-footer">
									<div>
										<small>
											{selectedItem.liftNumber} ·{" "}
											{decision || "Awaiting decision"}
										</small>
									</div>
									<button
										type="button"
										disabled={submitting}
										onClick={() => {
											setOpenDialog(false);
											setSelectedItem(null);
										}}
									>
										Close
									</button>
									<button
										type="submit"
										className="grn-active"
										data-workspace-action="approve" data-workspace-tab="pending"
										disabled={
											submitting || !decision || !debit || !reason.trim()
										}
									>
										{submitting ? "Updating..." : "Update Status"}
									</button>
								</div>
							</form>
						</Form>
					</DialogContent>
				)}
			</Dialog>
			<Dialog
				open={!!longText}
				onOpenChange={(open) => {
					if (!open) setLongText(null);
				}}
			>
				{longText && (
					<DialogContent className="grn-dialog" style={{ maxWidth: 480 }}>
						<DialogTitle>{longText.label}</DialogTitle>
						<DialogDescription className="grn-text-dialog">
							{longText.value}
						</DialogDescription>
					</DialogContent>
				)}
			</Dialog>
		</>
	);
}
