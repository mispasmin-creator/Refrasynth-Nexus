import { useEffect, useState, useMemo, useRef } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
	fetchStoreInRecords,
	updateStoreInDebitNote,
	uploadDebitNoteCopy,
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
	FileOutput,
	Search,
	SlidersHorizontal,
	Download,
	ExternalLink,
	X,
	Package,
	Upload,
	AlertCircle,
	ArrowRightCircle,
	FileText,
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
		const d = /^\d{4}-\d{2}-\d{2}/.test(String(v))
			? new Date(String(v))
			: parseCustomDate(String(v));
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

import { createTallyEntryRecord } from "@/services/tallyEntryService";
type Data = StoreInPendingData | StoreInHistoryData;
type Col = {
	key: string;
	label: string;
	width: number;
	kind?: "date" | "planned" | "money" | "link" | "long" | "status";
};
const col = (
	key: string,
	label: string,
	width: number,
	kind?: Col["kind"],
): Col => ({ key, label, width, kind });
const base = [
	col("timestamp", "Timestamp", 165, "date"),
	col("liftNumber", "Lift Number", 105),
];
const firm = col("firmNameMatch", "Firm Name", 130),
	indent = col("indentNumber", "Indent No.", 105);
const common = [
	col("billNo", "Bill No.", 105),
	col("vendorName", "Vendor Name", 170),
	col("productName", "Product Name", 180),
	col("qty", "Qty", 70),
	col("typeOfBill", "Type Of Bill", 110),
	col("billAmount", "Bill Amount", 130, "money"),
	col("paymentType", "Payment Type", 125),
	col("advanceAmountIfAny", "Advance Amount If Any", 165, "money"),
	col("photoOfBill", "Photo Of Bill", 110, "link"),
	col("transportationInclude", "Transportation Include", 165),
];
const pendingCols = [
	...base,
	indent,
	firm,
	...common,
	col("transporterName", "Transporter Name", 150),
	col("amount", "Amount", 110, "money"),
	col("reason", "Reason", 180, "long"),
	col("plannedDate", "Planned Date", 115, "planned"),
];
const historyCols = [
	...base,
	firm,
	indent,
	...common,
	col("status", "Status", 90, "status"),
	col("reason", "Reason", 180, "long"),
	col("billNumber", "Bill Number", 110),
	col("statusPurchaser", "Status Purchaser", 150, "status"),
	col("debitNoteCopy", "Debit Note Copy", 135, "link"),
	col("billCopy", "Bill Copy", 100, "link"),
	col("returnCopy", "Return Copy", 110, "link"),
	col("debitNoteNumber", "Debit Note Number", 145),
];
const val = (r: Data, k: string): unknown =>
	(r as unknown as Record<string, unknown>)[k];
const styles = `
.sdn-page,.sdn-dialog{color:var(--theme-text,#10243e);font-size:12px;box-sizing:border-box;--sdn-border:var(--theme-border,#d5e3f5);--sdn-blue:#0866dc;}
.sdn-page *, .sdn-dialog *{box-sizing:border-box;}
.sdn-page{display:flex;flex-direction:column;gap:12px;padding:12px;background:var(--theme-wash,#eff6ff);min-width:0;width:100%;overflow:visible;}
.sdn-heading{display:flex!important;align-items:center;gap:12px;min-height:76px;padding:12px 16px;background:var(--theme-surface,#fff);border:1px solid var(--sdn-border);border-radius:10px;width:100%;}
.sdn-icon{width:42px;height:42px;flex:0 0 42px;display:flex;align-items:center;justify-content:center;background:var(--theme-wash,#dbeafe);color:var(--sdn-blue);border-radius:9px;}
.sdn-heading h2{font-size:20px;font-weight:650;margin:0;line-height:1.3;color:var(--theme-text,#10243e);}.sdn-heading p{font-size:12px;margin:3px 0 0;color:var(--theme-muted,#64748b);}
.sdn-toolbar{position:relative;z-index:20;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;overflow:visible;}
.sdn-tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-left:auto;}
.sdn-page button,.sdn-dialog button:not([aria-label="Close"]),.sdn-small{display:inline-flex;align-items:center;justify-content:center;gap:5px;border:1px solid var(--sdn-border);border-radius:6px;background:var(--theme-surface,#fff);color:var(--theme-text,#10243e);font-size:12px;font-weight:500;height:30px;padding:0 10px;white-space:nowrap;cursor:pointer;box-shadow:none;text-decoration:none;}
.sdn-page button:hover,.sdn-dialog button:hover,.sdn-small:hover{background:var(--theme-wash,#e8f2ff);color:var(--theme-text,#10243e);}.sdn-page button.sdn-active,.sdn-dialog button.sdn-active{background:#0866dc;color:#fff;border-color:#0866dc;}.sdn-page button.sdn-active:hover,.sdn-dialog button.sdn-active:hover{background:#0754b5;color:#fff;}.sdn-dialog button:disabled{opacity:.5;cursor:not-allowed;}
.sdn-search{display:flex;align-items:center;gap:8px;width:210px;height:30px;border:1px solid var(--sdn-border);border-radius:6px;background:var(--theme-surface,#fff);padding:0 9px;color:var(--sdn-blue);}
.sdn-page .sdn-search input{appearance:none!important;display:block!important;width:100%!important;min-width:0!important;height:26px!important;border:0!important;border-radius:0!important;outline:0!important;box-shadow:none!important;background:transparent!important;padding:0!important;margin:0!important;color:var(--theme-text,#10243e)!important;font-size:12px!important;}
.sdn-search:focus-within{border-color:#0866dc;}.sdn-filter-anchor{position:relative;}.sdn-filter{position:absolute;right:0;top:calc(100% + 5px);z-index:100;width:340px;max-width:calc(100vw - 24px);background:var(--theme-surface,#fff);border:1px solid var(--sdn-border);border-radius:9px;padding:12px;box-shadow:0 8px 24px #10243e20;}
.sdn-filter-head{display:flex;align-items:center;gap:6px;margin-bottom:10px;}.sdn-filter-head strong{margin-right:auto;}.sdn-filter-head button{border:0;height:24px;padding:0 4px;color:var(--sdn-blue);}.sdn-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}.sdn-grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}.sdn-filter label{display:block;min-width:0;font-size:11px;color:var(--theme-text,#475569);}.sdn-filter select,.sdn-filter input,.sdn-dialog .sdn-control{display:block;width:100%;min-width:0;height:30px;padding:0 7px;background:var(--theme-surface,white);color:var(--theme-text,#10243e);border:1px solid var(--sdn-border);border-radius:6px;box-shadow:none;font-size:12px;}.sdn-filter label select,.sdn-filter label input{margin-top:4px;}.sdn-done{width:100%;margin-top:10px;}
.sdn-table-card{background:var(--theme-surface,white);border:1px solid var(--sdn-border);border-radius:8px;overflow:hidden;position:relative;z-index:0;}.sdn-viewport{overflow:auto;width:100%;}.sdn-page table{border-collapse:separate;border-spacing:0;table-layout:fixed;width:100%;font-size:12px;}.sdn-page th,.sdn-page td{padding:0 6px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.2;border:0!important;}.sdn-page th{position:sticky;top:0;z-index:2;height:32px;background:var(--theme-table-head,#eaf2fc);font-size:12px;font-weight:600;color:var(--theme-text,#475569);}.sdn-page tbody tr{height:30px;background:var(--theme-surface,white);}.sdn-page tbody tr.sdn-alt{background:var(--theme-surface,#f8fafc);}.sdn-page tbody td{height:30px;box-shadow:none;}.sdn-page tbody tr:not(:first-child):not(.sdn-spacer) td{box-shadow:inset 0 1px #e2e8f0;}.sdn-page tbody tr:hover{background:var(--theme-table-head,#e8f2ff);}.sdn-page .sdn-sticky{position:sticky;left:0;z-index:1;background:inherit;}.sdn-page th.sdn-sticky{z-index:3;background:var(--theme-table-head,#eaf2fc);}.sdn-page .sdn-small{height:24px;padding:0 7px;color:var(--theme-link,#0866dc);background:var(--theme-table-head,#eff6ff);}.sdn-page .sdn-spacer,.sdn-page .sdn-spacer td{padding:0!important;border:0!important;box-shadow:none!important;}.sdn-page td.sdn-empty{height:95px;text-align:center;color:var(--theme-muted,#64748b);box-shadow:none;}.sdn-footer{display:flex;justify-content:space-between;gap:8px;border-top:1px solid var(--sdn-border);padding:8px 10px;color:var(--theme-muted,#64748b);}.sdn-footer strong,.sdn-money{color:var(--theme-link,#0866dc);}.sdn-good{color:var(--theme-success,#15803d);background:var(--theme-success-soft,#dcfce7);padding:3px 7px;border-radius:4px;}.sdn-muted{color:var(--theme-muted,#64748b);}
.sdn-dialog{background:var(--theme-surface,white)!important;border:1px solid var(--theme-border,#d5e3f5)!important;border-radius:12px!important;}.sdn-popup-head{display:flex;gap:10px;align-items:center;padding-bottom:10px;border-bottom:1px solid var(--sdn-border);}.sdn-popup-head h2{font-size:18px;}.sdn-form{display:flex;flex-direction:column;gap:12px;}.sdn-form section,.sdn-record{border:1px solid var(--sdn-border);border-radius:8px;padding:10px;}.sdn-record{background:var(--theme-surface,#f8fafc);}.sdn-form h3{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;margin:0 0 10px;color:var(--theme-text,#10243e);}.sdn-form h3 svg{color:var(--theme-link,#0866dc);}.sdn-record span,.sdn-record strong{display:block;overflow-wrap:anywhere;}.sdn-record span{font-size:11px;color:var(--theme-muted,#64748b);margin-bottom:3px;}.sdn-record strong{font-size:12px;font-weight:600;}.sdn-dialog .sdn-control{height:32px;}.sdn-dialog .sdn-textarea{height:54px;padding:7px;resize:vertical;}.sdn-total{display:flex;justify-content:space-between;align-items:center;background:var(--theme-surface,#f8fafc);border:1px solid var(--sdn-border);border-radius:6px;padding:8px;margin-top:10px;}.sdn-total strong,.sdn-popup-footer strong{color:var(--theme-link,#0866dc);font-size:16px;}.sdn-upload{display:flex;align-items:center;gap:10px;padding:10px;background:var(--theme-surface,#f8fafc);border:1px dashed var(--theme-border,#bfdbfe);border-radius:8px;color:var(--theme-link,#0866dc);}.sdn-upload div{min-width:0;flex:1;}.sdn-upload input{display:block;max-width:100%;font-size:12px;margin-top:5px;}.sdn-upload img{width:65px;height:50px;object-fit:contain;}.sdn-popup-footer{position:sticky;bottom:-16px;display:flex;align-items:center;gap:8px;background:var(--theme-surface,white);border-top:1px solid var(--sdn-border);padding:10px 0;z-index:4;}.sdn-popup-footer div{margin-right:auto;}.sdn-popup-footer small,.sdn-popup-footer strong{display:block;}.sdn-popup-footer small{color:var(--theme-muted,#64748b);font-size:11px;}
@media(max-width:600px){.sdn-grid3{grid-template-columns:repeat(2,minmax(0,1fr));}.sdn-toolbar{align-items:flex-start;}.sdn-tools{margin-left:0;}.sdn-filter{right:-50px;}.sdn-footer{flex-wrap:wrap;}}

.sdn-page .sdn-money{text-align:right;font-variant-numeric:tabular-nums;}.sdn-bad,.sdn-good,.sdn-neutral{display:inline-block;padding:3px 7px;border-radius:4px;white-space:nowrap;}.sdn-bad{background:var(--theme-danger-soft,#fee2e2);color:var(--theme-danger,#dc2626);}.sdn-neutral{background:var(--theme-wash,#f1f5f9);color:var(--theme-muted,#64748b);}.sdn-check{border:1px solid var(--theme-border,#d5e3f5);border-radius:8px;padding:10px;min-height:64px;display:flex;flex-direction:column;gap:6px;justify-content:center;}.sdn-check strong{display:flex;gap:5px;align-items:center;}.sdn-dialog .sdn-choice{width:100%;height:36px;}.sdn-dialog .sdn-accept{background:var(--theme-success-soft,#f0fdf4)!important;border-color:#16a34a!important;color:var(--theme-success,#15803d)!important;}.sdn-dialog .sdn-reject{background:var(--theme-danger-soft,#fef2f2)!important;border-color:#dc2626!important;color:var(--theme-danger,#dc2626)!important;}.sdn-dialog .sdn-reason,.sdn-dialog .sdn-upload{height:84px;min-height:84px;}.sdn-dialog .sdn-reason{resize:none;padding:8px;}.sdn-upload input{width:100%;min-width:0;}.sdn-dialog label{font-size:12px;color:var(--theme-text,#475569);}.sdn-dialog .sdn-popup-footer{justify-content:flex-end;}.sdn-dialog .sdn-popup-footer div{margin-right:auto;}.sdn-long{cursor:pointer;text-align:left;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;width:100%;}.sdn-text-dialog{white-space:pre-wrap;overflow-wrap:anywhere;}

.sdn-dialog .sdn-equal{height:84px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;gap:5px;padding:9px;border:1px solid var(--theme-border,#d5e3f5);border-radius:6px;background:var(--theme-surface,#f8fafc);min-width:0;}.sdn-equal small{font-size:11px;color:var(--theme-muted,#64748b);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.sdn-dialog .sdn-equal input[type=file]{font-size:11px;width:100%;min-width:0;}.sdn-dialog .sdn-equal button{height:22px;align-self:flex-start;}.sdn-dialog .sdn-card{height:64px;border:1px solid var(--theme-border,#d5e3f5);border-radius:6px;padding:8px;display:flex;flex-direction:column;justify-content:center;gap:4px;min-width:0;}.sdn-card span{font-size:11px;color:var(--theme-muted,#64748b);}.sdn-card strong{font-size:16px;color:var(--theme-link,#0866dc);overflow-wrap:anywhere;}.sdn-note{display:flex;gap:8px;align-items:center;background:var(--theme-warning-soft,#fffbeb);border:1px solid var(--theme-border,#fde68a);border-radius:6px;padding:8px;color:var(--theme-warning,#92400e);overflow-wrap:anywhere;}.sdn-next{display:flex;gap:8px;align-items:center;background:var(--theme-table-head,#eff6ff);border:1px solid var(--theme-border,#bfdbfe);border-radius:6px;padding:8px;color:var(--theme-link,#0866dc);}.sdn-note svg,.sdn-next svg{flex-shrink:0;}.sdn-dialog .sdn-grid2{align-items:start;}.sdn-page .sdn-spacer td{line-height:0;}.sdn-page .sdn-sticky{background:var(--theme-surface,#fff);}.sdn-page tr.sdn-alt .sdn-sticky{background:var(--theme-surface,#f8fafc);}.sdn-page th.sdn-sticky{background:var(--theme-table-head,#eaf2fc);}.sdn-page tr:hover td.sdn-sticky{background:var(--theme-table-head,#e8f2ff);}
`;
function formatDateDisplay(dateString: string): string {
	if (!dateString) return "";
	try {
		const date = new Date(dateString);
		if (isNaN(date.getTime())) return dateString;
		const day = date.getDate().toString().padStart(2, "0");
		const month = (date.getMonth() + 1).toString().padStart(2, "0");
		const year = date.getFullYear().toString().slice(-2);
		return `${day}/${month}/${year}`;
	} catch (error) {
		console.error("Date formatting error:", error);
		return dateString;
	}
}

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
	reason: string;
	plannedDate: string;
	timestamp: string;
	poNumber: string;
	indentQty: number;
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
	reason: string;
	billNumber: string;
	statusPurchaser: string;
	debitNoteCopy: string;
	billCopy: string;
	returnCopy: string;
	actualDate: string;
	debitNoteNumber: string;
	firmNameMatch: string;
	timestamp: string;
}

const schema = z.object({
	debitNoteCopy: z.instanceof(File).optional(),
	debitNoteNumber: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

export default function SendDebitNote() {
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
			debitNoteCopy: undefined,
			debitNoteNumber: "",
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
				user?.firmNameMatch?.toLowerCase() === "all" ||
				Boolean(
					user?.firmNameMatch && item.firmNameMatch === user.firmNameMatch,
				),
		);

		setPendingData(
			filteredByFirm
				.filter((i) => i.planned9 !== "" && i.actual9 === "")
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
					firmNameMatch: i.firmNameMatch || "",
					reason: i.reason || "",
					plannedDate: i.planned9 || "",
					timestamp: i.timestamp || "",
					poNumber: i.poNumber || "",
					indentQty: i.indentQty || 0,
				})),
		);

		setHistoryData(
			filteredByFirm
				.filter((i) => i.planned9 !== "" && i.actual9 !== "")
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
					reason: i.reason || "",
					billNumber: i.billNo || "",
					statusPurchaser: i.statusPurchaser || "",
					debitNoteCopy: i.debitNoteCopy || "",
					billCopy: i.billCopy || "",
					returnCopy: i.returnCopy || "",
					actualDate: i.actual9 || "",
					debitNoteNumber: String(
						(i as StoreInRecord & { debitNoteNumber?: string })
							.debitNoteNumber || "",
					),
					firmNameMatch: i.firmNameMatch || "",
					timestamp: i.timestamp || "",
				})),
		);
	}, [storeInRecords, user?.firmNameMatch]);

	useEffect(() => {
		if (!openDialog) {
			form.reset({
				debitNoteCopy: undefined,
				debitNoteNumber: "",
			});
		}
	}, [openDialog, form]);

	async function onSubmit(values: FormValues) {
		if (!canProcess || !selectedItem?.liftNumber) {
			toast.error("No authorized record selected");
			return;
		}
		try {
			console.log("📝 Form values:", values);

			let debitNoteCopyUrl = "";

			if (values.debitNoteCopy) {
				try {
					console.log("📤 Uploading debit note copy...");
					debitNoteCopyUrl = await uploadDebitNoteCopy(
						values.debitNoteCopy,
						selectedItem?.liftNumber || "unknown",
					);
					console.log("✅ File uploaded:", debitNoteCopyUrl);
				} catch (uploadError) {
					console.error("❌ Upload error:", uploadError);
					toast.error("Failed to upload file");
					return;
				}
			}

			const currentDateTime = new Date().toISOString();

			if (!selectedItem?.liftNumber) {
				toast.error("No record selected");
				return;
			}

			console.log("📤 Updating record in Supabase...");

			await updateStoreInDebitNote(selectedItem.liftNumber, {
				actual9: currentDateTime,
				debitNoteCopy: debitNoteCopyUrl,
				debitNoteNumber: values.debitNoteNumber || "",
			});

			let auditFailed = false;
			// ✅ Forward to Account Audit by creating a Tally Entry
			try {
				console.log("📝 Creating Audit Data entry from Debit Note...");
				const formattedDateOnly = currentDateTime.split("T")[0];
				await createTallyEntryRecord({
					timestamp: currentDateTime,
					lift_number: selectedItem.liftNumber || "",
					indent_number: selectedItem.indentNumber || "",
					po_number: selectedItem.poNumber || "",
					material_in_date: formattedDateOnly,
					product_name: selectedItem.productName || "",
					bill_status: "Bill Received",
					qty: Number(selectedItem.qty || 0),
					party_name: selectedItem.vendorName || "",
					bill_amt: Number(selectedItem.billAmount || 0),
					bill_image: selectedItem.photoOfBill || "",
					bill_no: selectedItem.billNo || "",
					indent_qty: Number(selectedItem.indentQty || 0),
					location: "",
					type_of_bills: selectedItem.typeOfBill || "",
					product_image: "",
					area: "",
					indented_for: "",
					approved_party_name: selectedItem.vendorName || "",
					rate: Number(selectedItem.amount || 0),
					total_rate: Number(selectedItem.amount || 0),
					bill_recieved_later: "No",
					firm_name_match: selectedItem.firmNameMatch || "",
					planned1: formattedDateOnly,
				} as any);
				console.log("✅ Account Audit entry created successfully");
			} catch (auditError) {
				console.error("❌ Failed to create Account Audit entry:", auditError);
				auditFailed = true;
				toast.error(
					"Debit Note saved, but Account Audit forwarding failed. Please contact Accounts.",
				);
			}

			console.log("✅ Update successful");
			if (!auditFailed)
				toast.success(`Updated status for ${selectedItem.indentNumber}`);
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

	const isOn = (v: unknown) => v === true || v === "true";
	// Page is gated by 'sendDebitNote'; receiveItemView kept as legacy fallback.
	const canProcess = isOn(user?.sendDebitNote) || isOn(user?.receiveItemView);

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
	const file = form.watch("debitNoteCopy");
	const submitting = form.formState.isSubmitting;
	const fileInput = useRef<HTMLInputElement>(null);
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
	const allowed = canProcess;
	const cols = useMemo(
		() =>
			tab === "pending"
				? allowed
					? [
							{ key: "action", label: "Action", width: 85 } as Col,
							...pendingCols,
						]
					: pendingCols
				: historyCols,
		[tab, allowed],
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
						{ key: "transportationInclude", label: "Transportation Include" },
					]
				: [
						{ key: "status", label: "Status" },
						{ key: "statusPurchaser", label: "Status Purchaser" },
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
					val(r, "debitNoteNumber"),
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
			const d = dateKey(
				val(r, tab === "pending" ? "plannedDate" : "actualDate"),
			);
			return (
				(!fromDate || (d && d >= fromDate)) && (!toDate || (d && d <= toDate))
			);
		});
	}, [source, search, filters, fields, fromDate, toDate, tab]);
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
									? formatDateDisplay(String(v || ""))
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
		a.download = `send-debit-note-${tab}.csv`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	};
	const renderCell = (r: Data, c: Col) => {
		if (c.key === "action")
			return (
				<button
					type="button"
					className="sdn-small"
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
					className="sdn-small"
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
		if (c.kind === "planned") return formatDateDisplay(String(v || "")) || "-";
		if (c.kind === "money") return money(v);
		if (c.kind === "status")
			return (
				<span
					className={
						v === "Return" || v === "Return to Party"
							? "sdn-neutral"
							: v === "Reject"
								? "sdn-bad"
								: "sdn-neutral"
					}
				>
					{String(v || "-")}
				</span>
			);
		if (c.kind === "long" && v)
			return (
				<span
					className="sdn-long"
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
			<div className="sdn-page">
				<div className="sdn-heading">
					<div className="sdn-icon">
						<FileOutput size={25} />
					</div>
					<div>
						<h2>Send Debit Note</h2>
						<p>Process debit notes and forward records to Account Audit.</p>
					</div>
				</div>
				<div className="sdn-toolbar">
					<div className="sdn-search">
						<Search size={16} />
						<input
							aria-label="Search records"
							value={search}
							onChange={(e) => setSearch(e.target.value)}
							placeholder="Search..."
						/>
					</div>
					<div className="sdn-tools">
						<button
							type="button"
							className={tab === "pending" ? "sdn-active" : ""}
							onClick={() => changeTab("pending")}
						>
							Pending ({pendingData.length})
						</button>
						<button
							type="button"
							className={tab === "history" ? "sdn-active" : ""}
							onClick={() => changeTab("history")}
						>
							History ({historyData.length})
						</button>
						<div className="sdn-filter-anchor" ref={filterRef}>
							<button
								type="button"
								aria-expanded={filterOpen}
								onClick={() => setFilterOpen((v) => !v)}
							>
								<SlidersHorizontal size={14} /> Filter
								{activeCount ? ` (${activeCount})` : ""}
							</button>
							{filterOpen && (
								<div className="sdn-filter">
									<div className="sdn-filter-head">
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
									<div className="sdn-grid2">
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
															{v}
														</option>
													))}
												</select>
											</label>
										))}
										<label>
											{tab === "pending" ? "Planned From" : "Actual From"}
											<input
												type="date"
												value={fromDate}
												onChange={(e) => setFromDate(e.target.value)}
											/>
										</label>
										<label>
											{tab === "pending" ? "Planned To" : "Actual To"}
											<input
												type="date"
												value={toDate}
												onChange={(e) => setToDate(e.target.value)}
											/>
										</label>
									</div>
									<button
										type="button"
										className="sdn-active sdn-done"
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
				<div className="sdn-table-card">
					<div
						ref={viewport}
						className="sdn-viewport"
						onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
						style={{ maxHeight: 288 }}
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
													? "sdn-sticky"
													: c.kind === "money"
														? "sdn-money"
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
										<td colSpan={cols.length} className="sdn-empty">
											Loading records...
										</td>
									</tr>
								) : !rows.length ? (
									<tr>
										<td colSpan={cols.length} className="sdn-empty">
											No records found
										</td>
									</tr>
								) : (
									<>
										{first > 0 && (
											<tr
												aria-hidden="true"
												className="sdn-spacer"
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
												className={(first + i) % 2 ? "sdn-alt" : ""}
											>
												{cols.map((c) => (
													<td
														key={c.key}
														className={
															c.key === "action"
																? "sdn-sticky"
																: c.kind === "money"
																	? "sdn-money"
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
												className="sdn-spacer"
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
					<div className="sdn-footer">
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
						className="sdn-dialog"
						style={{
							width: "min(672px, calc(100vw - 24px))",
							maxWidth: 672,
							maxHeight: "90vh",
							overflowY: "auto",
							padding: 16,
						}}
					>
						<div className="sdn-popup-head">
							<div className="sdn-icon">
								<FileOutput size={24} />
							</div>
							<div>
								<DialogTitle>Process Store Item</DialogTitle>
								<DialogDescription>
									Send debit note for Lift Number {selectedItem.liftNumber}
								</DialogDescription>
							</div>
						</div>
						<Form {...form}>
							<form
								className="sdn-form"
								onSubmit={form.handleSubmit(onSubmit, () =>
									toast.error("Please check the form fields"),
								)}
							>
								<div className="sdn-record">
									<h3>
										<Package size={15} /> Item Details
									</h3>
									<div className="sdn-grid3">
										{[
											["Indent Number", selectedItem.indentNumber],
											["Lift Number", selectedItem.liftNumber],
											["PO Number", selectedItem.poNumber],
											["Product Name", selectedItem.productName],
											["Vendor Name", selectedItem.vendorName],
											["Firm Name", selectedItem.firmNameMatch],
											["Bill Number", selectedItem.billNo],
											["Quantity", selectedItem.qty],
											["Payment Type", selectedItem.paymentType],
										].map(([k, v]) => (
											<div key={String(k)}>
												<span>{k}</span>
												<strong>{String(v ?? "-") || "-"}</strong>
											</div>
										))}
									</div>
								</div>
								<div className="sdn-grid3">
									{[
										["Indent Quantity", selectedItem.indentQty],
										["Received Quantity", selectedItem.qty],
										["Bill Amount", money(selectedItem.billAmount)],
									].map(([k, v]) => (
										<div className="sdn-card" key={String(k)}>
											<span>{k}</span>
											<strong>{v}</strong>
										</div>
									))}
								</div>
								<div className="sdn-note">
									<AlertCircle size={17} />
									<div>
										<strong>Rejection Reason</strong>
										<div>{selectedItem.reason || "No reason recorded"}</div>
									</div>
								</div>
								<section>
									<h3>
										<FileText size={15} /> Debit Note Details
									</h3>
									<div className="sdn-grid2">
										<FormField
											control={form.control}
											name="debitNoteNumber"
											render={({ field }) => (
												<FormItem>
													<FormLabel>Debit Note Number</FormLabel>
													<FormControl>
														<div className="sdn-equal">
															<input
																className="sdn-control"
																placeholder="Enter debit note number"
																disabled={submitting}
																{...field}
															/>
															<small>
																Enter the issued debit note reference.
															</small>
														</div>
													</FormControl>
													<FormMessage />
												</FormItem>
											)}
										/>
										<FormField
											control={form.control}
											name="debitNoteCopy"
											render={({ field }) => (
												<FormItem>
													<FormLabel>Debit Note Copy</FormLabel>
													<FormControl>
														<div className="sdn-equal">
															<input
																type="file"
																aria-label="Debit Note Copy"
																ref={fileInput}
																disabled={submitting}
																onChange={(e) =>
																	field.onChange(e.target.files?.[0])
																}
															/>
															<small
																title={file?.name}
																style={{
																	display: "flex",
																	alignItems: "center",
																	gap: 4,
																}}
															>
																<Upload size={12} />
																{file?.name ||
																	"Attach debit note document (optional)"}
															</small>
															{file && (
																<button
																	type="button"
																	disabled={submitting}
																	onClick={() => {
																		field.onChange(undefined);
																		if (fileInput.current)
																			fileInput.current.value = "";
																	}}
																>
																	<X size={12} /> Remove
																</button>
															)}
														</div>
													</FormControl>
													<FormMessage />
												</FormItem>
											)}
										/>
									</div>
								</section>
								<div className="sdn-next">
									<ArrowRightCircle size={18} />
									<div>
										<strong>Next Stage: Account Audit</strong>
										<div>
											After submission, an Account Audit entry will be attempted
											automatically.
										</div>
									</div>
								</div>
								<div className="sdn-popup-footer">
									<div>
										<small>{selectedItem.liftNumber}</small>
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
										className="sdn-active"
										disabled={submitting || !canProcess}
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
					<DialogContent className="sdn-dialog" style={{ maxWidth: 480 }}>
						<DialogTitle>{longText.label}</DialogTitle>
						<DialogDescription className="sdn-text-dialog">
							{longText.value}
						</DialogDescription>
					</DialogContent>
				)}
			</Dialog>
		</>
	);
}
