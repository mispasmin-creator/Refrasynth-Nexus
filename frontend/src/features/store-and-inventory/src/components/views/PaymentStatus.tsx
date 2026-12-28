import { useEffect, useState, useMemo, useRef, Fragment } from "react";
import {
	Package2,
	FileText,
	IndianRupee,
	Upload,
	CheckCircle,
	AlertCircle,
	Search,
	SlidersHorizontal,
	Download,
	X,
	ChevronDown,
	ChevronUp,
	ExternalLink,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";
import { useSheets } from "@/context/SheetsContext";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { uploadFile } from "@/lib/fetchers";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "../ui/dialog";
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
interface PIPendingData {
	rowIndex: number;
	timestamp: string;
	partyName: string;
	poNumber: string;
	internalCode: string;
	product: string;
	description: string;
	quantity: number;
	unit: string;
	rate: number;
	gstPercent: number;
	discountPercent: number;
	amount: number;
	totalPoAmount: number;
	deliveryDate: string;
	paymentTerms: string;
	numberOfDays: string | number;
	firmNameMatch: string;
	totalPaidAmount: number;
	outstandingAmount: number;
	status: string;
	pdf?: string;
	paymentForm?: string;
	billNo?: string;
	biltyNo?: string;
	billAmount?: number;
	rowIds: number[];
	liftNumber?: string;
	remark?: string;
}

type Col = {
	key: keyof PIPendingData | "action";
	label: string;
	width: number;
	money?: boolean;
};
const cols: Col[] = [
	{ key: "action", label: "Action", width: 132 },
	{ key: "billNo", label: "Bill No.", width: 100 },
	{ key: "biltyNo", label: "Bilty No.", width: 100 },
	{ key: "poNumber", label: "PO Number", width: 165 },
	{ key: "partyName", label: "Party Name", width: 160 },
	{ key: "internalCode", label: "Indent No.", width: 105 },
	{ key: "product", label: "Product", width: 130 },
	{ key: "totalPoAmount", label: "Total PO Amount", width: 125, money: true },
	{ key: "billAmount", label: "Bill Amount", width: 115, money: true },
	{ key: "totalPaidAmount", label: "Total Paid", width: 115, money: true },
	{ key: "outstandingAmount", label: "Outstanding", width: 125, money: true },
	{ key: "status", label: "Status", width: 90 },
	{ key: "paymentTerms", label: "Payment Terms", width: 165 },
	{ key: "deliveryDate", label: "Delivery Date", width: 110 },
	{ key: "firmNameMatch", label: "Firm", width: 100 },
];
const fields = [
	{ key: "firmNameMatch", label: "Firm Name" },
	{ key: "partyName", label: "Party Name" },
	{ key: "product", label: "Product Name" },
	{ key: "paymentTerms", label: "Payment Terms" },
	{ key: "paymentForm", label: "Payment Form" },
	{ key: "status", label: "Status" },
] as const;
const money = (n: unknown) =>
	"₹" +
	(Number(n) || 0).toLocaleString("en-IN", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});
const products = (r: PIPendingData) =>
	(r.product || "")
		.split(", ")
		.map((x) => x.trim())
		.filter(Boolean);
const csvCell = (v: unknown) => {
	let t = String(v ?? "");
	if (/^[=+@\-\t\r]/.test(t)) t = "'" + t;
	return '"' + t.replace(/"/g, '""') + '"';
};
const dateLabel = (v: string) => {
	if (!v) return "-";
	const d = new Date(v);
	return Number.isNaN(d.getTime())
		? v
		: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getFullYear()).slice(-2)}`;
};
const styles = `
.pi-page,.pi-dialog{color:var(--theme-text,#10243e);font-size:12px;box-sizing:border-box;--pi-border:var(--theme-border,#d5e3f5);--pi-blue:#0866dc;}
.pi-page *, .pi-dialog *{box-sizing:border-box;}
.pi-page{display:flex;flex-direction:column;gap:12px;padding:12px;background:var(--theme-wash,#eff6ff);min-width:0;width:100%;overflow:visible;}
.pi-heading{display:flex!important;align-items:center;gap:12px;min-height:76px;padding:12px 16px;background:var(--theme-surface,#fff);border:1px solid var(--pi-border);border-radius:10px;width:100%;}
.pi-icon{width:42px;height:42px;flex:0 0 42px;display:flex;align-items:center;justify-content:center;background:var(--theme-wash,#dbeafe);color:var(--pi-blue);border-radius:9px;}
.pi-heading h2{font-size:20px;font-weight:650;margin:0;line-height:1.3;color:var(--theme-text,#10243e);}.pi-heading p{font-size:12px;margin:3px 0 0;color:var(--theme-muted,#64748b);}
.pi-toolbar{position:relative;z-index:20;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;overflow:visible;}
.pi-tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-left:auto;}
.pi-page button,.pi-dialog button:not([aria-label="Close"]),.pi-small{display:inline-flex;align-items:center;justify-content:center;gap:5px;border:1px solid var(--pi-border);border-radius:6px;background:var(--theme-surface,#fff);color:var(--theme-text,#10243e);font-size:12px;font-weight:500;height:30px;padding:0 10px;white-space:nowrap;cursor:pointer;box-shadow:none;text-decoration:none;}
.pi-page button:hover,.pi-dialog button:hover,.pi-small:hover{background:var(--theme-wash,#e8f2ff);color:var(--theme-text,#10243e);}.pi-page button.pi-active,.pi-dialog button.pi-active{background:#0866dc;color:#fff;border-color:#0866dc;}.pi-page button.pi-active:hover,.pi-dialog button.pi-active:hover{background:#0754b5;color:#fff;}.pi-dialog button:disabled{opacity:.5;cursor:not-allowed;}
.pi-search{display:flex;align-items:center;gap:8px;width:210px;height:30px;border:1px solid var(--pi-border);border-radius:6px;background:var(--theme-surface,#fff);padding:0 9px;color:var(--pi-blue);}
.pi-page .pi-search input{appearance:none!important;display:block!important;width:100%!important;min-width:0!important;height:26px!important;border:0!important;border-radius:0!important;outline:0!important;box-shadow:none!important;background:transparent!important;padding:0!important;margin:0!important;color:var(--theme-text,#10243e)!important;font-size:12px!important;}
.pi-search:focus-within{border-color:#0866dc;}.pi-filter-anchor{position:relative;}.pi-filter{position:absolute;right:0;top:calc(100% + 5px);z-index:100;width:340px;max-width:calc(100vw - 24px);background:var(--theme-surface,#fff);border:1px solid var(--pi-border);border-radius:9px;padding:12px;box-shadow:0 8px 24px #10243e20;}
.pi-filter-head{display:flex;align-items:center;gap:6px;margin-bottom:10px;}.pi-filter-head strong{margin-right:auto;}.pi-filter-head button{border:0;height:24px;padding:0 4px;color:var(--pi-blue);}.pi-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}.pi-grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}.pi-filter label{display:block;min-width:0;font-size:11px;color:var(--theme-text,#475569);}.pi-filter select,.pi-filter input,.pi-dialog .pi-control{display:block;width:100%;min-width:0;height:30px;padding:0 7px;background:var(--theme-surface,white);color:var(--theme-text,#10243e);border:1px solid var(--pi-border);border-radius:6px;box-shadow:none;font-size:12px;}.pi-filter label select,.pi-filter label input{margin-top:4px;}.pi-done{width:100%;margin-top:10px;}
.pi-table-card{background:var(--theme-surface,white);border:1px solid var(--pi-border);border-radius:8px;overflow:hidden;position:relative;z-index:0;}.pi-viewport{overflow:auto;width:100%;}.pi-page table{border-collapse:separate;border-spacing:0;table-layout:fixed;width:100%;font-size:12px;}.pi-page th,.pi-page td{padding:0 6px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.2;border:0!important;}.pi-page th{position:sticky;top:0;z-index:2;height:32px;background:var(--theme-table-head,#eaf2fc);font-size:12px;font-weight:600;color:var(--theme-text,#475569);}.pi-page tbody tr{height:30px;background:var(--theme-surface,white);}.pi-page tbody tr.pi-alt{background:var(--theme-surface,#f8fafc);}.pi-page tbody td{height:30px;box-shadow:inset 0 1px #e2e8f0;}.pi-page tbody tr:hover{background:var(--theme-table-head,#e8f2ff);}.pi-page .pi-sticky{position:sticky;left:0;z-index:1;background:inherit;}.pi-page th.pi-sticky{z-index:3;background:var(--theme-table-head,#eaf2fc);}.pi-page .pi-small{height:24px;padding:0 7px;color:var(--theme-link,#0866dc);background:var(--theme-table-head,#eff6ff);}.pi-page .pi-spacer,.pi-page .pi-spacer td{padding:0!important;border:0!important;box-shadow:none!important;}.pi-page td.pi-empty{height:95px;text-align:center;color:var(--theme-muted,#64748b);box-shadow:none;}.pi-footer{display:flex;justify-content:space-between;gap:8px;border-top:1px solid var(--pi-border);padding:8px 10px;color:var(--theme-muted,#64748b);}.pi-footer strong,.pi-money{color:var(--theme-link,#0866dc);}.pi-good{color:var(--theme-success,#15803d);background:var(--theme-success-soft,#dcfce7);padding:3px 7px;border-radius:4px;}.pi-muted{color:var(--theme-muted,#64748b);}
.pi-dialog{background:var(--theme-surface,white)!important;border:1px solid var(--theme-border,#d5e3f5)!important;border-radius:12px!important;}.pi-popup-head{display:flex;gap:10px;align-items:center;padding-bottom:10px;border-bottom:1px solid var(--pi-border);}.pi-popup-head h2{font-size:18px;}.pi-form{display:flex;flex-direction:column;gap:12px;}.pi-form section,.pi-record{border:1px solid var(--pi-border);border-radius:8px;padding:10px;}.pi-record{background:var(--theme-surface,#f8fafc);}.pi-form h3{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;margin:0 0 10px;color:var(--theme-text,#10243e);}.pi-form h3 svg{color:var(--theme-link,#0866dc);}.pi-record span,.pi-record strong{display:block;overflow-wrap:anywhere;}.pi-record span{font-size:11px;color:var(--theme-muted,#64748b);margin-bottom:3px;}.pi-record strong{font-size:12px;font-weight:600;}.pi-dialog .pi-control{height:32px;}.pi-dialog .pi-textarea{height:54px;padding:7px;resize:vertical;}.pi-total{display:flex;justify-content:space-between;align-items:center;background:var(--theme-surface,#f8fafc);border:1px solid var(--pi-border);border-radius:6px;padding:8px;margin-top:10px;}.pi-total strong,.pi-popup-footer strong{color:var(--theme-link,#0866dc);font-size:16px;}.pi-upload{display:flex;align-items:center;gap:10px;padding:10px;background:var(--theme-surface,#f8fafc);border:1px dashed var(--theme-border,#bfdbfe);border-radius:8px;color:var(--theme-link,#0866dc);}.pi-upload div{min-width:0;flex:1;}.pi-upload input{display:block;max-width:100%;font-size:12px;margin-top:5px;}.pi-upload img{width:65px;height:50px;object-fit:contain;}.pi-popup-footer{position:sticky;bottom:-16px;display:flex;align-items:center;gap:8px;background:var(--theme-surface,white);border-top:1px solid var(--pi-border);padding:10px 0;z-index:4;}.pi-popup-footer div{margin-right:auto;}.pi-popup-footer small,.pi-popup-footer strong{display:block;}.pi-popup-footer small{color:var(--theme-muted,#64748b);font-size:11px;}
@media(max-width:600px){.pi-grid3{grid-template-columns:repeat(2,minmax(0,1fr));}.pi-toolbar{align-items:flex-start;}.pi-tools{margin-left:0;}.pi-filter{right:-50px;}.pi-footer{flex-wrap:wrap;}}

.pi-page{display:flex!important;gap:12px!important;padding:12px!important;max-width:none!important;align-items:stretch!important;overflow:visible!important;}
.pi-page>.pi-heading,.pi-page>.pi-toolbar,.pi-page>.pi-table-card,.pi-page>.pi-stats{margin:0!important;width:100%;min-width:0;}
.pi-page .pi-heading{min-height:76px!important;height:76px!important;flex-shrink:0!important;display:flex!important;}
.pi-page .pi-search{flex:0 0 210px;}.pi-page .pi-search svg{flex-shrink:0;}.pi-page .pi-search input{flex:1!important;min-width:0!important;max-width:100%!important;}
.pi-page .pi-tools select{width:180px;max-width:100%;height:30px;min-height:30px;box-sizing:border-box;border:1px solid var(--theme-border,#d5e3f5);border-radius:6px;background:var(--theme-surface,#fff);color:var(--theme-text,#10243e);font-size:12px;padding:0 7px;}
.pi-page button,.pi-dialog button:not([aria-label="Close"]){min-height:0!important;border-radius:6px!important;line-height:1.2!important;}.pi-page button:disabled,.pi-dialog button:disabled{cursor:not-allowed!important;opacity:.5;}
.pi-stats,.pi-finance{display:grid;gap:8px;grid-template-columns:repeat(3,minmax(0,1fr));}.pi-finance{grid-template-columns:repeat(4,minmax(0,1fr));}.pi-stat{min-width:0;min-height:64px;display:flex;flex-direction:column;justify-content:center;gap:5px;padding:10px 12px;background:var(--theme-surface,#fff);border:1px solid var(--theme-border,#d5e3f5);border-radius:8px;}.pi-stat-top{display:flex;justify-content:space-between;align-items:center;gap:4px;color:var(--theme-muted,#64748b);font-size:11px;}.pi-stat strong{font-size:18px;line-height:1.25;font-weight:650;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}.pi-finance .pi-stat{height:64px;min-height:64px;padding:8px;}.pi-finance .pi-stat strong{font-size:clamp(11px,1.2vw,15px);white-space:nowrap;letter-spacing:-.2px;}.pi-finance .pi-stat-top{font-size:11px;line-height:1.2;}
.pi-page .pi-filter select,.pi-page .pi-filter input{width:100%!important;max-width:100%!important;min-width:0!important;min-height:30px!important;border-radius:6px!important;}.pi-page .pi-filter{z-index:100!important;}.pi-page .pi-toolbar{z-index:30!important;}.pi-page .pi-table-card{z-index:0!important;}
.pi-page table{border:0!important;border-collapse:separate!important;border-spacing:0!important;}.pi-page tr{border:0!important;}.pi-page th,.pi-page td{border:0!important;}.pi-page .pi-viewport{max-height:272px;}.pi-page .pi-small{height:24px!important;min-height:24px!important;}.pi-page .pi-amount{text-align:right;font-variant-numeric:tabular-nums;}.pi-page .pi-expanded td{height:90px;padding:0!important;}.pi-items{height:90px;overflow:auto;padding:6px 12px;background:var(--theme-table-head,#eff6ff);}.pi-items div{padding:3px 8px;background:var(--theme-surface,white);border:1px solid var(--theme-border,#d5e3f5);border-radius:4px;margin-bottom:3px;white-space:normal;}.pi-page .pi-footer{border-top:1px solid var(--theme-border,#d5e3f5)!important;border-bottom:0!important;margin:0!important;}.pi-page .pi-status{display:inline-block;padding:2px 6px;border-radius:4px;background:var(--theme-table-head,#f1f5f9);color:var(--theme-text,#475569);}.pi-page .pi-status.pending{background:var(--theme-warning-soft,#fef3c7);color:var(--theme-warning,#92400e);}.pi-page .pi-status.complete{background:var(--theme-success-soft,#dcfce7);color:var(--theme-success,#15803d);}
.pi-dialog .pi-form{gap:12px!important;}.pi-dialog .pi-control{height:32px!important;min-height:32px!important;border-radius:6px!important;box-shadow:none!important;}.pi-dialog .pi-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:start;}.pi-dialog .pi-pair>div{min-width:0;margin:0!important;}.pi-dialog .pi-pair label{display:block;margin:0 0 5px!important;line-height:16px;font-size:12px;font-weight:500;}.pi-dialog .pi-pair textarea,.pi-dialog .pi-proof{height:84px!important;min-height:84px!important;max-height:84px!important;width:100%;margin:0!important;box-sizing:border-box;}.pi-dialog .pi-pair textarea{resize:none;padding:8px!important;}.pi-proof{display:flex;flex-direction:column;justify-content:center;gap:4px;border:1px dashed var(--theme-border,#bfdbfe);border-radius:6px;background:var(--theme-surface,#f8fafc);padding:8px;overflow:hidden;}.pi-proof input{max-width:100%;width:100%;font-size:11px;cursor:pointer;}.pi-proof small{font-size:10px;color:var(--theme-muted,#64748b);}.pi-proof a{color:var(--theme-link,#0866dc);font-size:11px;}.pi-proof-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.pi-dialog .pi-popup-footer{bottom:-16px;}.pi-summary-line{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0;}.pi-summary-line:last-child{border-top:1px solid var(--theme-border,#d5e3f5);margin-top:4px;padding-top:8px;}.pi-dialog .pi-full{height:24px!important;border:0!important;color:var(--theme-link,#0866dc)!important;padding:0 4px!important;}.pi-dialog label{color:var(--theme-text,#334155);}.pi-dialog .pi-record strong{font-size:12px;}.pi-dialog .pi-grid3>div{min-width:0;}.pi-dialog .pi-finance{gap:8px;}
@media(max-width:600px){.pi-stats{grid-template-columns:repeat(3,minmax(0,1fr));}.pi-stat{padding:7px;}.pi-stat strong{font-size:13px;}.pi-finance .pi-stat{padding:5px;}.pi-finance .pi-stat-top{font-size:9px;}.pi-finance .pi-stat strong{font-size:10px;white-space:normal;}.pi-dialog .pi-pair{gap:8px;}.pi-page .pi-filter{right:0;}.pi-page .pi-tools{margin-left:auto;}}
`;
export default function PIApprovals() {
	const {
		poMasterSheet,
		paymentsSheet,
		storeInSheet,
		paymentHistorySheet,
		fullkittingSheet,
		updateAll,
		allLoading: poMasterLoading,
	} = useSheets();
	const { user } = useAuth();
	const [pendingData, setPendingData] = useState<PIPendingData[]>([]);
	const [selectedItem, setSelectedItem] = useState<PIPendingData | null>(null);
	const [openDialog, setOpenDialog] = useState(false);
	const [uploadingFile, setUploadingFile] = useState(false);
	const [filterTerm, setFilterTerm] = useState("All");

	// ✅ Memoized filtered data
	const filteredData = useMemo(() => {
		if (filterTerm === "All") return pendingData;
		if (filterTerm === "Advance Terms") {
			return pendingData.filter((item) => {
				const pt = (item.paymentTerms || "").toLowerCase();
				return pt.includes("advance") || pt.includes("pi");
			});
		}
		return pendingData.filter((item) => {
			const pt = (item.paymentTerms || "").trim().toLowerCase();
			if (filterTerm === "Partly Advance/ Partly PI") {
				return (
					pt.includes("partly") && (pt.includes("advance") || pt.includes("pi"))
				);
			}
			return pt === filterTerm.trim().toLowerCase();
		});
	}, [pendingData, filterTerm]);

	useEffect(() => {
		try {
			// ✅ Use data from useSheets context
			const safePoMasterSheet: any[] = Array.isArray(poMasterSheet)
				? poMasterSheet
				: [];
			const safePaymentsSheet: any[] = Array.isArray(paymentsSheet)
				? paymentsSheet
				: [];
			const safeStoreInSheet: any[] = Array.isArray(storeInSheet)
				? storeInSheet
				: [];
			const safeFullkittingSheet: any[] = Array.isArray(fullkittingSheet)
				? fullkittingSheet
				: [];

			// 1. Identify received PO numbers from store_in
			const receivedPoNumbersSet = new Set(
				safeStoreInSheet
					.filter((s) => s.actual6 && s.actual6.toString().trim() !== "")
					.map((s) => s.poNumber || s.po_number || "")
					.filter(Boolean),
			);

			// 2. Identify PO-based pending items
			const poBasedPendingItems = safePoMasterSheet
				.filter((record: any) => {
					// Firm filtering
					const firmMatch =
						!user ||
						user.firmNameMatch?.toLowerCase() === "all" ||
						record.firmNameMatch === user.firmNameMatch;
					if (!firmMatch) return false;

					// Status filtering
					const status = (record.status || record.indent_status || "")
						.toString()
						.trim()
						.toLowerCase();
					const isPending =
						status === "pending" || status === "" || status === undefined;
					if (!isPending) return false;

					// Outstanding amount calculation
					const totalPo = Number(record.totalPoAmount || 0);

					// Sum payments for this PO
					const totalPaid = safePaymentsSheet
						.filter(
							(p: any) =>
								(p.poNumber || p.po_number || p.po_no) ===
								(record.poNumber || record.po_number || record.po_no),
						)
						.reduce(
							(sum, p) => sum + Number(p.payAmount || p.pay_amount || 0),
							0,
						);

					const outstanding = totalPo - totalPaid;

					return outstanding > 0;
				})
				.map((record: any) => {
					const totalPo = Number(record.totalPoAmount || 0);
					const totalPaid = safePaymentsSheet
						.filter(
							(p: any) =>
								(p.poNumber || p.po_number || p.po_no) ===
								(record.poNumber || record.po_number || record.po_no),
						)
						.reduce(
							(sum, p) => sum + Number(p.payAmount || p.pay_amount || 0),
							0,
						);

					const linkedStoreIn = safeStoreInSheet.find(
						(s: any) =>
							(s.poNumber || s.po_number || "") ===
							(record.poNumber || record.po_number || record.po_no || ""),
					);

					const linkedFullkitting = safeFullkittingSheet.find(
						(f: any) =>
							(f.indentNumber || f.indent_number) ===
							(record.internalCode || record.internal_code),
					);

					return {
						rowIndex: record.id || 0,
						timestamp: record.timestamp || "",
						partyName: record.partyName || record.party_name || "",
						poNumber: record.poNumber || record.po_number || "",
						internalCode: record.internalCode || record.internal_code || "",
						product: record.product || "",
						description: record.description || record.product || "",
						quantity: Number(record.quantity || 0),
						unit: record.unit || "",
						rate: Number(record.rate || 0),
						gstPercent: Number(record.gstPercent || record.gst_percent || 0),
						discountPercent: Number(
							record.discountPercent || record.discount_percent || 0,
						),
						amount: Number(record.amount || 0),
						totalPoAmount: totalPo,
						deliveryDate: record.deliveryDate || record.delivery_date || "",
						paymentTerms: record.paymentTerms || record.payment_terms || "",
						numberOfDays: record.numberOfDays || record.number_of_days || 0,
						firmNameMatch: record.firmNameMatch || "",
						totalPaidAmount: totalPaid,
						outstandingAmount: totalPo - totalPaid,
						status: record.status || "Pending",
						pdf: record.pdf || "",
						billNo: linkedStoreIn?.billNo || linkedStoreIn?.bill_no || "",
						biltyNo:
							linkedFullkitting?.biltyNumber ||
							linkedFullkitting?.bilty_number ||
							"",
						billAmount: Number(
							linkedStoreIn?.billAmount || linkedStoreIn?.bill_amount || 0,
						),
						advanceAmount: Number(
							record.advanceAmount || record.advance_amount || 0,
						),
						advancePercent: Number(
							record.advancePercent ||
								record.advance_percent ||
								record.advance_percentage ||
								record.number_of_days ||
								0,
						),
						rowIds: [record.id || 0],
						liftNumber:
							linkedStoreIn?.liftNumber || linkedStoreIn?.lift_number || "",
					};
				});

			// 3. Identify Payment-based pending items (Direct entries like Store In or Freight)
			const paymentBasedItems = safePaymentsSheet
				.filter((payment: any) => {
					const status = String(payment?.status || "").toLowerCase();
					const firmMatch =
						!user ||
						user.firmNameMatch?.toLowerCase() === "all" ||
						(payment?.firmNameMatch || payment?.firm_name) ===
							user?.firmNameMatch;

					// Show payments that are pending and not yet scheduled
					const isPending = status === "pending";
					const notScheduled =
						!payment?.planned || String(payment?.planned || "").trim() === "";

					// ✅ Link with StoreIn to check Bill Type and HOD Status
					// If Bill Type is "common", or HOD Status is "Rejected", DO NOT show in HOD Approval (Process for Payment)
					// Match by indent number, and by PO number too when both sides have one,
					// so an indent with multiple lifts doesn't pick the wrong store_in row.
					const linkedStoreIn = safeStoreInSheet.find(
						(s: any) =>
							(s.indentNo || s.indentNumber) ===
								(payment?.internalCode || payment?.internal_code) &&
							(!s.poNumber ||
								!payment?.poNumber ||
								s.poNumber === payment.poNumber),
					);

					if (
						linkedStoreIn &&
						String(
							payment?.paymentForm || payment?.payment_form || "",
						).toLowerCase() !== "freight"
					) {
						if (
							linkedStoreIn.typeOfBill &&
							linkedStoreIn.typeOfBill.toLowerCase() !== "independent"
						) {
							return false;
						}
						// ✅ HOD Status Check: Only show if Approved
						if (
							(linkedStoreIn.hodStatus || linkedStoreIn.hod_status) !==
							"Approved"
						) {
							return false;
						}
					}

					// ✅ Relaxed Payment Terms for paymentBasedItems
					const paymentTerms = (
						payment?.paymentTerms ||
						payment?.payment_terms ||
						""
					)
						.toString()
						.trim();
					const paymentForm = (
						payment?.paymentForm ||
						payment?.payment_form ||
						""
					)
						.toString()
						.trim()
						.toLowerCase();
					const isPI =
						paymentTerms === "Partly PI / Party Advance" ||
						paymentTerms === "Partly PI";
					const isStoreIn = paymentForm === "store_in";

					if (!isPI && !isStoreIn && paymentTerms !== "") {
						// If it's not PI AND not StoreIn AND it HAS some other term, maybe filter out?
						// But usually, if it's in payments table, it's there to be paid.
						// Let's allow if it's pending.
					}

					return firmMatch && isPending && notScheduled;
				})
				.map((payment: any) => {
					const linkedStoreIn = Array.isArray(safeStoreInSheet)
						? safeStoreInSheet.find(
								(s) =>
									(s.indentNo || s.indentNumber) ===
										(payment?.internalCode || payment?.internal_code) &&
									(!s.poNumber ||
										!payment?.poNumber ||
										s.poNumber === payment.poNumber),
							)
						: null;

					return {
						rowIndex: payment?.id || payment?.rowIndex || 0,
						timestamp: payment?.timestamp || "",
						partyName: payment?.partyName || payment?.party_name || "",
						poNumber: payment?.poNumber || payment?.po_number || "",
						internalCode: payment?.internalCode || payment?.internal_code || "",
						product: payment?.product || payment?.product_name || "",
						description: `${payment?.paymentForm || payment?.payment_form ? (payment.paymentForm || payment.payment_form).toUpperCase() + " - " : ""}${payment?.product || ""}`,
						quantity: 0,
						unit: "",
						rate: 0,
						gstPercent: 0,
						discountPercent: 0,
						amount: Number(payment?.payAmount || payment?.pay_amount || 0),
						totalPoAmount: Number(
							payment?.totalPoAmount ||
								payment?.total_po_amount ||
								payment?.payAmount ||
								payment?.pay_amount ||
								0,
						),
						deliveryDate: payment?.deliveryDate || payment?.delivery_date || "",
						paymentTerms: payment?.paymentTerms || payment?.payment_terms || "",
						numberOfDays: Number(
							payment?.numberOfDays || payment?.number_of_days || 0,
						),
						firmNameMatch: payment?.firmNameMatch || payment?.firm_name || "",
						totalPaidAmount: Number(
							payment?.totalPaidAmount || payment?.total_paid_amount || 0,
						),
						outstandingAmount: Number(
							payment?.outstandingAmount ||
								payment?.outstanding_amount ||
								payment?.payAmount ||
								payment?.pay_amount ||
								0,
						),
						status: payment?.status || "Pending",
						pdf: payment?.pdf || payment?.file || "",
						paymentForm: payment?.paymentForm || payment?.payment_form || "",
						billNo: (() => {
							const isFreight =
								String(
									payment?.paymentForm || payment?.payment_form || "",
								).toLowerCase() === "freight";
							if (isFreight) return "";
							return (
								payment?.billNo ||
								payment?.bill_no ||
								linkedStoreIn?.billNo ||
								linkedStoreIn?.bill_no ||
								""
							);
						})(),
						biltyNo: (() => {
							const isFreight =
								String(
									payment?.paymentForm || payment?.payment_form || "",
								).toLowerCase() === "freight";
							if (!isFreight) {
								const linkedFullkitting = safeFullkittingSheet.find(
									(f: any) =>
										(f.indentNumber || f.indent_number) ===
										(payment?.internalCode || payment?.internal_code),
								);
								return (
									payment?.biltyNo ||
									payment?.bilty_number ||
									linkedFullkitting?.biltyNumber ||
									linkedFullkitting?.bilty_number ||
									""
								);
							}
							const remarkStr = payment?.remark || "";
							const match =
								remarkStr.match(/Bilty No:\s*([^\s|]+)/i) ||
								remarkStr.match(/Bilty:\s*([^\s|]+)/i);
							return (
								payment?.biltyNo ||
								payment?.bilty_number ||
								(match ? match[1] : "") ||
								payment?.billNo ||
								payment?.bill_no ||
								""
							);
						})(),
						billAmount: Number(
							payment?.billAmount ||
								payment?.bill_amount ||
								linkedStoreIn?.billAmount ||
								linkedStoreIn?.bill_amount ||
								0,
						),
						rowIds: [payment?.id || 0],
						liftNumber:
							linkedStoreIn?.liftNumber || linkedStoreIn?.lift_number || "",
					};
				});

			// 3. Store-In based items: directly from Get Purchase (GetLift) history
			const storeInBasedItems: PIPendingData[] = safeStoreInSheet
				.filter((record: any) => {
					// Firm filtering
					const firmMatch =
						!user ||
						user.firmNameMatch?.toLowerCase() === "all" ||
						record.firmNameMatch === user.firmNameMatch;
					if (!firmMatch) return false;

					// Must have a bill number or bill amount
					const hasBill =
						Number(record.billAmount || 0) > 0 ||
						(record.billNo || "").trim() !== "";
					if (!hasBill) return false;

					return true;
				})
				.map((record: any) => {
					const billAmt = Number(record.billAmount || 0);
					const linkedFullkitting = safeFullkittingSheet.find(
						(f: any) =>
							(f.indentNumber || f.indent_number) ===
							(record.indentNo || record.indentNumber),
					);
					return {
						rowIndex: record.id || 0,
						timestamp: record.timestamp || "",
						partyName: record.vendorName || "",
						poNumber: record.poNumber || "",
						internalCode: record.indentNo || "",
						product: record.productName || record.product || "",
						description: record.productName || record.product || "",
						quantity: Number(record.qty || 0),
						unit: record.uom || "",
						rate: Number(record.priceAsPerPo || 0),
						gstPercent: 0,
						discountPercent: 0,
						amount: billAmt,
						totalPoAmount: billAmt,
						deliveryDate: "",
						paymentTerms: record.paymentTerms || "",
						numberOfDays: 0,
						firmNameMatch: record.firmNameMatch || "",
						totalPaidAmount: 0,
						outstandingAmount: billAmt,
						status: "Pending",
						billNo: record.billNo || "",
						biltyNo:
							linkedFullkitting?.biltyNumber ||
							linkedFullkitting?.bilty_number ||
							"",
						billAmount: billAmt,
						rowIds: [record.id || 0],
						liftNumber: record.liftNumber || "",
					} as PIPendingData;
				});

			// 4. Freight-based items: completed fullkitting records that don't have a payments record yet
			const freightBasedItems: PIPendingData[] = safeFullkittingSheet
				.filter((record: any) => {
					const isCompleted =
						record.actual && record.actual.toString().trim() !== "";
					if (!isCompleted) return false;

					const firmMatch =
						!user ||
						user.firmNameMatch?.toLowerCase() === "all" ||
						record.firmNameMatch === user.firmNameMatch;
					if (!firmMatch) return false;

					// Skip if a payment entry for this freight already exists in payments table
					const hasPaymentEntry = safePaymentsSheet.some(
						(p: any) =>
							(p.internalCode || p.internal_code) === record.indentNumber &&
							String(p.payment_form || p.paymentForm || "").toLowerCase() ===
								"freight" &&
							(p.remark || "").includes(
								`Bilty No: ${record.biltyNumber || record.bilty_number}`,
							),
					);
					if (hasPaymentEntry) return false;

					return true;
				})
				.map((record: any) => {
					const linkedStoreIn = safeStoreInSheet.find(
						(s: any) => (s.indentNo || s.indentNumber) === record.indentNumber,
					);
					const poNum = linkedStoreIn?.poNumber || "";
					const amt = Number(record.amount1 || record.amount || 0);

					return {
						rowIndex: record.id || 0,
						timestamp: record.timestamp || "",
						partyName: record.transporterName || "Freight Transporter",
						poNumber: poNum,
						internalCode: record.indentNumber,
						product: record.productName || "",
						description: `FREIGHT - ${record.productName || ""}`,
						quantity: Number(record.qty || 0),
						unit: "",
						rate: 0,
						gstPercent: 0,
						discountPercent: 0,
						amount: amt,
						totalPoAmount: amt,
						deliveryDate: "",
						paymentTerms: "Partly PI",
						numberOfDays: 0,
						firmNameMatch: record.firmNameMatch || "",
						totalPaidAmount: 0,
						outstandingAmount: amt,
						status: "Pending",
						billNo: "", // Freight has no Bill No, only Bilty No
						biltyNo: record.biltyNumber || record.bilty_number || "",
						billAmount: amt,
						rowIds: [record.id || 0],
						liftNumber: linkedStoreIn?.liftNumber || "",
						paymentForm: "freight",
						pdf: record.biltyImage || "",
					} as PIPendingData;
				});

			// Combine all three lists and remove duplicates by Party Name + billNo
			const uniqueBillMap = new Map<string, PIPendingData>();

			// Process poBasedPendingItems first
			poBasedPendingItems.forEach((item) => {
				const billKey = item.billNo || "NoBill";
				const uniqueKey = `${item.partyName || "NoVendor"}-${item.poNumber || "NoPO"}-${billKey}`;

				if (!uniqueBillMap.has(uniqueKey)) {
					uniqueBillMap.set(uniqueKey, { ...item });
				} else {
					const existing = uniqueBillMap.get(uniqueKey)!;
					existing.rowIds = Array.from(
						new Set([...existing.rowIds, ...item.rowIds]),
					);

					// Concatenate unique products
					const existingProducts = existing.product
						.split(", ")
						.map((p) => p.trim());
					if (item.product && !existingProducts.includes(item.product.trim())) {
						existing.product = [...existingProducts, item.product.trim()].join(
							", ",
						);
					}
				}
			});

			// Process paymentBasedItems
			paymentBasedItems.forEach((paymentItem) => {
				const billKey = paymentItem.billNo || "NoBill";
				const uniqueKey = `${paymentItem.partyName || "NoVendor"}-${paymentItem.poNumber || "NoPO"}-${billKey}`;

				if (!uniqueBillMap.has(uniqueKey)) {
					uniqueBillMap.set(uniqueKey, { ...paymentItem });
				} else {
					const existing = uniqueBillMap.get(uniqueKey)!;
					existing.rowIds = Array.from(
						new Set([...existing.rowIds, ...paymentItem.rowIds]),
					);

					// Concatenate unique products
					const existingProducts = (existing.product || "")
						.split(", ")
						.map((p) => p.trim())
						.filter(Boolean);
					const newProduct = paymentItem.product?.trim();
					if (newProduct && !existingProducts.includes(newProduct)) {
						existing.product = [...existingProducts, newProduct].join(", ");
					}
				}
			});

			// Process storeInBasedItems (Get Purchase history)
			storeInBasedItems.forEach((storeItem) => {
				const billKey = storeItem.billNo || "NoBill";
				const uniqueKey = `${storeItem.partyName || "NoVendor"}-${storeItem.poNumber || "NoPO"}-${billKey}`;

				if (!uniqueBillMap.has(uniqueKey)) {
					uniqueBillMap.set(uniqueKey, { ...storeItem });
				} else {
					const existing = uniqueBillMap.get(uniqueKey)!;
					// Enrich existing with liftNumber and billAmount if missing
					if (!existing.liftNumber) existing.liftNumber = storeItem.liftNumber;
					if (!existing.billAmount) existing.billAmount = storeItem.billAmount;
					existing.rowIds = Array.from(
						new Set([...existing.rowIds, ...storeItem.rowIds]),
					);
					const existingProducts = (existing.product || "")
						.split(", ")
						.map((p) => p.trim())
						.filter(Boolean);
					const newProduct = storeItem.product?.trim();
					if (newProduct && !existingProducts.includes(newProduct)) {
						existing.product = [...existingProducts, newProduct].join(", ");
					}
				}
			});

			// Process freightBasedItems
			freightBasedItems.forEach((freightItem) => {
				const billKey = freightItem.billNo || "NoBill";
				const biltyKey = freightItem.biltyNo || "NoBilty";
				const uniqueKey = `${freightItem.partyName || "NoVendor"}-${freightItem.poNumber || "NoPO"}-${billKey}-${biltyKey}`;

				if (!uniqueBillMap.has(uniqueKey)) {
					uniqueBillMap.set(uniqueKey, { ...freightItem });
				} else {
					const existing = uniqueBillMap.get(uniqueKey)!;
					existing.rowIds = Array.from(
						new Set([...existing.rowIds, ...freightItem.rowIds]),
					);
				}
			});

			// Final processing: Filter out items that are already "Processed"
			// (meaning a payment record exists for this PO + Bill, OR it's in history)
			const finalProcessedList = Array.from(uniqueBillMap.values()).filter(
				(item) => {
					const paymentRecords = Array.isArray(safePaymentsSheet)
						? safePaymentsSheet
						: [];
					const historyRecords = Array.isArray(paymentHistorySheet)
						? paymentHistorySheet
						: [];

					const isFreight = item.paymentForm === "freight";

					// 1. Check if it exists in the payments table
					const isProcessTable = paymentRecords.some((p) => {
						const poMatch =
							(p.poNumber || p.po_number || p.po_no) === item.poNumber;
						if (!poMatch) return false;

						const isFreightPayment =
							String(p.payment_form || p.paymentForm || "").toLowerCase() ===
								"freight" || (p.remark || "").startsWith("Freight Payment");

						if (isFreight) {
							if (!isFreightPayment) return false;
							return (
								(p.remark || "").includes(`Bilty No: ${item.biltyNo}`) ||
								(p as any).biltyNo === item.biltyNo ||
								(p as any).bilty_no === item.biltyNo
							);
						}

						if (isFreightPayment) return false;

						const billMatch = item.billNo
							? (p.remark || "").includes(`Bill: ${item.billNo}`) ||
								(p as any).billNo === item.billNo ||
								(p as any).bill_no === item.billNo
							: (p.internalCode || (p as any).internal_code || "") ===
								item.internalCode;

						const statusVal = String(p.status1 || p.status || "").toLowerCase();
						// Processed if it's already scheduled or approved
						const isProcessedStatus = [
							"pending",
							"approved",
							"complete",
							"completed",
							"process",
						].includes(statusVal);
						// Also check for planned date as a sign of proceeding
						const hasPlannedDate =
							p.planned && p.planned.toString().trim() !== "";

						return billMatch && (isProcessedStatus || hasPlannedDate);
					});

					// 2. Check if it exists in the payment history
					const isInHistory = historyRecords.some((h) => {
						const poMatch =
							(h.po_number || (h as any).po_number || (h as any).poNumber) ===
							item.poNumber;
						if (!poMatch) return false;

						const isFreightHistory =
							((h as any).remarks || "").startsWith("Freight Payment") ||
							((h as any).remark || "").startsWith("Freight Payment") ||
							(h as any).payment_form === "freight" ||
							(h as any).paymentForm === "freight";

						if (isFreight) {
							if (!isFreightHistory) return false;
							return (
								((h as any).remarks || (h as any).remark || "").includes(
									`Bilty No: ${item.biltyNo}`,
								) ||
								(h as any).biltyNo === item.biltyNo ||
								(h as any).bilty_no === item.biltyNo
							);
						}

						if (isFreightHistory) return false;

						const billMatch = item.billNo
							? (h.bill_no || (h as any).billNo || (h as any).bill_no) ===
								item.billNo
							: (h.indent_no ||
									(h as any).indentNo ||
									(h as any).internalCode ||
									"") === item.internalCode;
						return billMatch;
					});

					return !(isProcessTable || isInHistory);
				},
			);

			setPendingData(finalProcessedList);
		} catch (error) {
			console.error("❌ Error in HOD Approval logic:", error);
			setPendingData([]);
		}
	}, [
		poMasterSheet,
		paymentsSheet,
		storeInSheet,
		paymentHistorySheet,
		fullkittingSheet,
		user?.firmNameMatch,
	]);

	const [fileName, setFileName] = useState("");
	const submissionLock = useRef(false);
	const processedRows = useMemo(() => {
		const result = new Set<PIPendingData>();
		for (const item of pendingData) {
			const paymentRecords = Array.isArray(paymentsSheet) ? paymentsSheet : [];
			const historyRecords = Array.isArray(paymentHistorySheet)
				? paymentHistorySheet
				: [];

			const isFreight = item.paymentForm === "freight";

			// 1. Check if it exists in the payments table (already processed for payment)
			const isProcessTable = paymentRecords.some((p) => {
				const poMatch = (p.poNumber || p.po_number) === item.poNumber;
				if (!poMatch) return false;

				const isFreightPayment =
					String(
						(p as any).payment_form || p.paymentForm || "",
					).toLowerCase() === "freight" ||
					(p.remark || "").startsWith("Freight Payment");

				if (isFreight) {
					if (!isFreightPayment) return false;
					return (
						(p.remark || "").includes(`Bilty No: ${item.biltyNo}`) ||
						(p as any).biltyNo === item.biltyNo ||
						(p as any).bilty_no === item.biltyNo
					);
				}

				if (isFreightPayment) return false;

				const billMatch = item.billNo
					? (p.remark || "").includes(`Bill: ${item.billNo}`) ||
						(p as any).billNo === item.billNo ||
						(p as any).bill_no === item.billNo
					: (p.internalCode || (p as any).internal_code || "") ===
						item.internalCode;

				const statusVal = String(p.status1 || p.status || "").toLowerCase();
				const isProcessedStatus = [
					"pending",
					"approved",
					"complete",
					"completed",
					"process",
				].includes(statusVal);

				return billMatch && isProcessedStatus;
			});

			// 2. Check if it exists in the payment history (already paid)
			const isInHistory = historyRecords.some((h) => {
				const poMatch = (h.po_number || (h as any).poNumber) === item.poNumber;
				if (!poMatch) return false;

				const isFreightHistory =
					((h as any).remarks || "").startsWith("Freight Payment") ||
					((h as any).remark || "").startsWith("Freight Payment") ||
					(h as any).payment_form === "freight" ||
					(h as any).paymentForm === "freight";

				if (isFreight) {
					if (!isFreightHistory) return false;
					return (
						((h as any).remarks || (h as any).remark || "").includes(
							`Bilty No: ${item.biltyNo}`,
						) ||
						(h as any).biltyNo === item.biltyNo ||
						(h as any).bilty_no === item.biltyNo
					);
				}

				if (isFreightHistory) return false;

				const billMatch = item.billNo
					? (h.bill_no || (h as any).billNo) === item.billNo
					: (h.indent_no ||
							(h as any).indentNo ||
							(h as any).internalCode ||
							"") === item.internalCode;
				return billMatch;
			});

			const isProcessed = isProcessTable || isInHistory;

			if (isProcessed) result.add(item);
		}
		return result;
	}, [pendingData, paymentsSheet, paymentHistorySheet]);
	// ✅ UPDATED SCHEMA - Pay Amount, File, Remarks
	const schema = z.object({
		payAmount: z.coerce.number().min(1, "Amount must be greater than 0"),
		file: z.string().optional(),
		remark: z.string().trim().min(1, "Remarks are required"),
	});

	const form = useForm({
		resolver: zodResolver(schema),
		defaultValues: {
			payAmount: 0,
			file: "",
			remark: "",
		},
	});

	useEffect(() => {
		if (!openDialog) {
			form.reset();
			setFileName("");
		} else if (selectedItem) {
			const defaultAmt =
				selectedItem.billAmount && selectedItem.billAmount > 0
					? selectedItem.billAmount
					: selectedItem.outstandingAmount || 0;
			form.setValue("payAmount", defaultAmt);
		}
	}, [openDialog, selectedItem, form]);

	const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		if (!file) return;

		const allowedTypes = [
			"application/pdf",
			"image/jpeg",
			"image/jpg",
			"image/png",
		];
		if (!allowedTypes.includes(file.type)) {
			toast.error("Only PDF, JPG, and PNG files are allowed");
			return;
		}

		const maxSize = 10 * 1024 * 1024;
		if (file.size > maxSize) {
			toast.error("File size must be less than 10MB");
			return;
		}

		try {
			setUploadingFile(true);
			const driveLink = await uploadFile({
				file: file,
				folderId: "photo_of_bill",
			});

			form.setValue("file", driveLink);
			setFileName(file.name);
			toast.success("File uploaded successfully");
		} catch (error) {
			toast.error("Failed to upload file");
			console.error("Upload error:", error);
		} finally {
			setUploadingFile(false);
		}
	};

	// payments.delivery_date is a Postgres `date`; anything unparsable must go as null
	function toIsoDate(value?: string | null): string | null {
		if (!value) return null;
		if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
		const dmy = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
		if (dmy)
			return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
		const d = new Date(value);
		return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
	}

	function generateUniqueNo(): string {
		const existingCount = Array.isArray(paymentsSheet)
			? paymentsSheet.length
			: 0;
		return `PAY-${(existingCount + 1).toString().padStart(4, "0")}`;
	}

	async function onSubmit(values: z.infer<typeof schema>) {
		try {
			if (!selectedItem) {
				toast.error("No item selected");
				return;
			}

			const isoNow = new Date().toISOString();
			const payAmount = Number(values.payAmount) || 0;
			if (
				!Number.isFinite(payAmount) ||
				payAmount < 1 ||
				payAmount > selectedItem.outstandingAmount
			) {
				form.setError("payAmount", {
					type: "manual",
					message: "Amount must be between ₹1 and the outstanding amount",
				});
				return;
			}
			if (uploadingFile || submissionLock.current) return;
			if (processedRows.has(selectedItem)) {
				toast.error("Payment already processed");
				return;
			}
			submissionLock.current = true;
			const newOutstanding = (selectedItem.outstandingAmount || 0) - payAmount;
			const newStatus = newOutstanding <= 0 ? "Complete" : "Pending";
			const isFreight =
				selectedItem.paymentForm === "freight" ||
				(selectedItem.remark || "").startsWith("Freight Payment");
			const remarkPrefix = isFreight ? "Freight Payment | " : "";
			const biltySuffix = selectedItem.biltyNo
				? ` | Bilty No: ${selectedItem.biltyNo}`
				: "";
			const finalRemark = selectedItem.billNo
				? `${remarkPrefix}${values.remark} | Bill: ${selectedItem.billNo}${biltySuffix}`
				: `${remarkPrefix}${values.remark}${biltySuffix}`;

			const uniqueNo = generateUniqueNo();

			const paymentData = {
				timestamp: isoNow,
				unique_no: uniqueNo,
				party_name: selectedItem.partyName,
				po_number: selectedItem.poNumber,
				total_po_amount: String(selectedItem.totalPoAmount || ""),
				internal_code: selectedItem.internalCode,
				product: selectedItem.product,
				delivery_date: toIsoDate(selectedItem.deliveryDate),
				payment_terms: selectedItem.paymentTerms || "",
				number_of_days: String(selectedItem.numberOfDays || "0"),
				pdf: selectedItem.pdf || "",
				pay_amount: String(payAmount),
				file: values.file || "",
				remark: finalRemark,
				total_paid_amount: String(
					(selectedItem.totalPaidAmount || 0) + payAmount,
				),
				outstanding_amount: String(newOutstanding),
				status: newStatus,
				planned: isoNow.split("T")[0],
				actual: null,
				firm_name: selectedItem.firmNameMatch || user?.firmNameMatch || "",
				status1: "pending",
			};

			const { error: insertError } = await supabase
				.from("payments")
				.insert([paymentData]);

			if (insertError) throw insertError;

			toast.success(`✅ Payment queued for: ${selectedItem.partyName}`);
			setOpenDialog(false);
			setSelectedItem(null);
			setTimeout(() => updateAll(), 1000);
		} catch (error) {
			toast.error(
				`Failed to process payment: ${(error as any)?.message || "unknown error"}`,
			);
			console.error("Payment error:", JSON.stringify(error), error);
		} finally {
			submissionLock.current = false;
		}
	}

	function onError(e: any) {
		console.log(e);
		toast.error("Please fill all required fields correctly");
	}

	const [query, setQuery] = useState("");
	const [filters, setFilters] = useState<Record<string, string>>({});
	const [fromDate, setFromDate] = useState("");
	const [toDate, setToDate] = useState("");
	const [filterOpen, setFilterOpen] = useState(false);
	const filterRef = useRef<HTMLDivElement>(null);
	const viewport = useRef<HTMLDivElement>(null);
	const [scrollTop, setScrollTop] = useState(0);
	const [expanded, setExpanded] = useState<PIPendingData | null>(null);
	useEffect(() => {
		if (!filterOpen) return;
		const outside = (e: PointerEvent) => {
			if (!filterRef.current?.contains(e.target as Node)) setFilterOpen(false);
		};
		const escape = (e: KeyboardEvent) => {
			if (e.key === "Escape") setFilterOpen(false);
		};
		document.addEventListener("pointerdown", outside, true);
		document.addEventListener("keydown", escape);
		return () => {
			document.removeEventListener("pointerdown", outside, true);
			document.removeEventListener("keydown", escape);
		};
	}, [filterOpen]);
	const options = useMemo(
		() =>
			fields.map((f) => ({
				...f,
				values: Array.from(
					new Set(
						pendingData
							.flatMap((r) =>
								f.key === "product" ? products(r) : [String(r[f.key] ?? "")],
							)
							.filter(Boolean),
					),
				).sort((a, b) => a.localeCompare(b)),
			})),
		[pendingData],
	);
	const rows = useMemo(() => {
		const q = query.trim().toLowerCase();
		return filteredData.filter((r) => {
			if (
				q &&
				![
					r.poNumber,
					r.partyName,
					r.product,
					r.internalCode,
					r.firmNameMatch,
					r.billNo,
					r.biltyNo,
					r.paymentTerms,
					r.paymentForm,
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
						f.key !== "paymentTerms" &&
						filters[f.key] &&
						(f.key === "product"
							? !products(r).includes(filters[f.key])
							: String(r[f.key] ?? "") !== filters[f.key]),
				)
			)
				return false;
			const d = toIsoDate(r.deliveryDate);
			return (
				(!fromDate || (d !== null && d >= fromDate)) &&
				(!toDate || (d !== null && d <= toDate))
			);
		});
	}, [filteredData, query, filters, fromDate, toDate]);
	const outstandingTotal = useMemo(
		() => rows.reduce((s, r) => s + r.outstandingAmount, 0),
		[rows],
	);
	useEffect(() => {
		setScrollTop(0);
		setExpanded(null);
		if (viewport.current) viewport.current.scrollTop = 0;
	}, [rows]);
	const expandedIndex = expanded ? rows.indexOf(expanded) : -1;
	const offset = (i: number) =>
		i * 30 + (expandedIndex >= 0 && i > expandedIndex ? 90 : 0);
	const indexAt = (px: number) => {
		let lo = 0,
			hi = rows.length;
		while (lo < hi) {
			const m = (lo + hi) >> 1;
			if (offset(m + 1) <= px) lo = m + 1;
			else hi = m;
		}
		return lo;
	};
	const first = Math.max(0, indexAt(scrollTop) - 3),
		last = Math.min(rows.length, indexAt(scrollTop + 240) + 5);
	const clear = () => {
		setFilters({});
		setFilterTerm("All");
		setFromDate("");
		setToDate("");
	};
	const activeCount =
		Object.values(filters).filter(Boolean).length +
		Number(filterTerm !== "All") +
		Number(!!fromDate) +
		Number(!!toDate);
	const exportCsv = () => {
		const c = cols.filter((x) => x.key !== "action");
		const csv = [
			c.map((x) => csvCell(x.label)).join(","),
			...rows.map((r) =>
				c.map((x) => csvCell(r[x.key as keyof PIPendingData])).join(","),
			),
		].join("\r\n");
		const url = URL.createObjectURL(
			new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
		);
		const a = document.createElement("a");
		a.href = url;
		a.download = "process-for-payment.csv";
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	};
	const pay = Number(form.watch("payAmount")) || 0;
	const remark = form.watch("remark");
	const proof = form.watch("file");
	const busy = form.formState.isSubmitting || uploadingFile;
	const remaining = (selectedItem?.outstandingAmount || 0) - pay;
	const valid =
		!!selectedItem &&
		pay >= 1 &&
		pay <= selectedItem.outstandingAmount &&
		Number.isFinite(pay) &&
		!!remark?.trim();
	const close = () => {
		if (!busy) {
			setOpenDialog(false);
			setSelectedItem(null);
		}
	};
	const renderCell = (r: PIPendingData, c: Col) => {
		if (c.key === "action") {
			const processed = processedRows.has(r);
			return (
				<button
					type="button"
					className="pi-small"
					disabled={processed}
					onClick={() => {
						setSelectedItem(r);
						setOpenDialog(true);
					}}
				>
					{processed ? <CheckCircle size={12} /> : <FileText size={12} />}{" "}
					{processed ? "Processed" : "Process Payment"}
				</button>
			);
		}
		const v = r[c.key];
		if (c.money)
			return (
				<span
					style={{
						color:
							c.key === "outstandingAmount"
								? "#dc2626"
								: c.key === "totalPaidAmount"
									? "#15803d"
									: c.key === "billAmount"
										? "#0866dc"
										: undefined,
						fontWeight: c.key === "outstandingAmount" ? 600 : 400,
					}}
				>
					{money(v)}
				</span>
			);
		if (c.key === "product") {
			const p = products(r);
			return p.length > 1 ? (
				<button
					type="button"
					className="pi-small"
					aria-expanded={expanded === r}
					onClick={() => setExpanded((old) => (old === r ? null : r))}
				>
					{p.length} Items{" "}
					{expanded === r ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
				</button>
			) : (
				p[0] || "-"
			);
		}
		if (c.key === "status") {
			const status = String(v || "Pending");
			return (
				<span
					className={
						"pi-status " +
						(/^(complete|completed)$/i.test(status)
							? "complete"
							: /^pending$/i.test(status)
								? "pending"
								: "")
					}
				>
					{status}
				</span>
			);
		}
		if (c.key === "deliveryDate") return dateLabel(String(v || ""));
		return String(v ?? "-") || "-";
	};
	const termsOptions = (
		<>
			<option value="All">All Terms</option>
			<option value="Advance Terms">Advance Terms (PI/Advance)</option>
			<option value="100% Advance">100% Advance</option>
			<option value="Credit">Credit</option>
			<option value="Partly Advance/ Partly PI">
				Partly Advance/ Partly PI
			</option>
		</>
	);
	return (
		<>
			<style>{styles}</style>
			<div className="pi-page">
				<div className="pi-heading">
					<div className="pi-icon">
						<IndianRupee size={25} />
					</div>
					<div>
						<h2>Process for Payment / Debit Note</h2>
						<p>Process pending purchase and freight payments.</p>
					</div>
				</div>
				<div className="pi-stats">
					{[
						{
							label: "Pending Payments",
							value: rows.length,
							color: "var(--theme-link, #0866dc)",
							Icon: FileText,
						},
						{
							label: "Total Outstanding",
							value: money(outstandingTotal),
							color: "var(--theme-danger, #dc2626)",
							Icon: IndianRupee,
						},
						{
							label: "Payment Status",
							value: rows.length ? "Pending" : "No Pending Payments",
							color: rows.length ? "#b45309" : "#15803d",
							Icon: rows.length ? AlertCircle : CheckCircle,
						},
					].map(({ label, value, color, Icon }) => (
						<div className="pi-stat" key={label}>
							<div className="pi-stat-top">
								<span>{label}</span>
								<Icon size={16} color={color} />
							</div>
							<strong style={{ color }}>{value}</strong>
						</div>
					))}
				</div>
				<div className="pi-toolbar">
					<div className="pi-search">
						<Search size={16} />
						<input
							aria-label="Search payments"
							placeholder="Search..."
							value={query}
							onChange={(e) => setQuery(e.target.value)}
						/>
					</div>
					<div className="pi-tools">
						<select
							aria-label="Payment Terms"
							value={filterTerm}
							onChange={(e) => setFilterTerm(e.target.value)}
						>
							{termsOptions}
						</select>
						<div className="pi-filter-anchor" ref={filterRef}>
							<button
								type="button"
								aria-expanded={filterOpen}
								onClick={() => setFilterOpen((v) => !v)}
							>
								<SlidersHorizontal size={14} /> Filter
								{activeCount ? ` (${activeCount})` : ""}
							</button>
							{filterOpen && (
								<div className="pi-filter">
									<div className="pi-filter-head">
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
									<div className="pi-grid2">
										{options.map((f) => (
											<label key={f.key}>
												{f.label}
												{f.key === "paymentTerms" ? (
													<select
														value={filterTerm}
														onChange={(e) => setFilterTerm(e.target.value)}
													>
														{termsOptions}
													</select>
												) : (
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
												)}
											</label>
										))}
										<label>
											Delivery From
											<input
												type="date"
												value={fromDate}
												onChange={(e) => setFromDate(e.target.value)}
											/>
										</label>
										<label>
											Delivery To
											<input
												type="date"
												value={toDate}
												onChange={(e) => setToDate(e.target.value)}
											/>
										</label>
									</div>
									<button
										type="button"
										className="pi-active pi-done"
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
				<div className="pi-table-card">
					<div
						className="pi-viewport"
						ref={viewport}
						onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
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
													? "pi-sticky"
													: c.money
														? "pi-amount"
														: ""
											}
											title={c.label}
										>
											{c.label}
										</th>
									))}
								</tr>
							</thead>
							<tbody>
								{poMasterLoading ? (
									<tr>
										<td colSpan={cols.length} className="pi-empty">
											Loading records...
										</td>
									</tr>
								) : !rows.length ? (
									<tr>
										<td colSpan={cols.length} className="pi-empty">
											No pending payments found
										</td>
									</tr>
								) : (
									<>
										{first > 0 && (
											<tr className="pi-spacer" aria-hidden="true">
												<td
													colSpan={cols.length}
													style={{ height: offset(first) }}
												/>
											</tr>
										)}
										{rows.slice(first, last).map((r, i) => (
											<Fragment
												key={`${first + i}-${r.poNumber}-${r.rowIndex}`}
											>
												<tr className={(first + i) % 2 ? "pi-alt" : ""}>
													{cols.map((c) => (
														<td
															key={c.key}
															className={
																c.key === "action"
																	? "pi-sticky"
																	: c.money
																		? "pi-amount"
																		: ""
															}
															title={
																c.key === "action"
																	? undefined
																	: String(r[c.key] ?? "")
															}
														>
															{renderCell(r, c)}
														</td>
													))}
												</tr>
												{expanded === r && (
													<tr className="pi-expanded">
														<td colSpan={cols.length}>
															<div className="pi-items">
																{products(r).map((p, j) => (
																	<div key={j}>
																		{j + 1}. {p}
																	</div>
																))}
															</div>
														</td>
													</tr>
												)}
											</Fragment>
										))}
										{last < rows.length && (
											<tr className="pi-spacer" aria-hidden="true">
												<td
													colSpan={cols.length}
													style={{ height: offset(rows.length) - offset(last) }}
												/>
											</tr>
										)}
									</>
								)}
							</tbody>
						</table>
					</div>
					<div className="pi-footer">
						<span>
							{rows.length} out of {pendingData.length} records
						</span>
						<span>
							Outstanding:{" "}
							<strong style={{ color: "var(--theme-danger, #dc2626)" }}>
								{money(outstandingTotal)}
							</strong>
						</span>
					</div>
				</div>
			</div>
			<Dialog
				open={openDialog}
				onOpenChange={(o) => {
					if (!busy) {
						setOpenDialog(o);
						if (!o) setSelectedItem(null);
					}
				}}
			>
				{selectedItem && (
					<DialogContent
						className="pi-dialog"
						style={{
							width: "min(768px, calc(100vw - 24px))",
							maxWidth: 768,
							maxHeight: "90vh",
							overflowY: "auto",
							padding: 16,
						}}
						onEscapeKeyDown={(e) => {
							if (busy) e.preventDefault();
						}}
						onPointerDownOutside={(e) => {
							if (busy) e.preventDefault();
						}}
					>
						<div className="pi-popup-head">
							<div className="pi-icon">
								<IndianRupee size={24} />
							</div>
							<div>
								<DialogTitle>Make Payment</DialogTitle>
								<DialogDescription>
									Process payment for PO: {selectedItem.poNumber}
								</DialogDescription>
							</div>
						</div>
						<Form {...form}>
							<form
								className="pi-form"
								onSubmit={form.handleSubmit(onSubmit, onError)}
							>
								<div className="pi-record">
									<h3>
										<FileText size={15} /> PO Details
									</h3>
									<div className="pi-grid3">
										{[
											["PO Number", selectedItem.poNumber],
											["Party Name", selectedItem.partyName],
											["Indent No.", selectedItem.internalCode],
											["Firm Name", selectedItem.firmNameMatch],
											["Bill Number", selectedItem.billNo],
											["Bilty Number", selectedItem.biltyNo],
											["Payment Terms", selectedItem.paymentTerms],
											["Delivery Date", dateLabel(selectedItem.deliveryDate)],
											["Status", selectedItem.status],
										].map(([k, v]) => (
											<div key={k}>
												<span>{k}</span>
												<strong>{v || "-"}</strong>
											</div>
										))}
										<div style={{ gridColumn: "1/-1" }}>
											<span>Products</span>
											<strong>{selectedItem.product || "-"}</strong>
										</div>
									</div>
								</div>
								<div className="pi-finance">
									{[
										{
											label: "Total PO Amount",
											v: selectedItem.totalPoAmount,
											color: "var(--theme-text, #10243e)",
										},
										{
											label: "Bill Amount",
											v: selectedItem.billAmount,
											color: "var(--theme-link, #0866dc)",
										},
										{
											label: "Total Paid",
											v: selectedItem.totalPaidAmount,
											color: "var(--theme-success, #15803d)",
										},
										{
											label: "Outstanding Amount",
											v: selectedItem.outstandingAmount,
											color: "var(--theme-danger, #dc2626)",
										},
									].map((k) => (
										<div className="pi-stat" key={k.label}>
											<div className="pi-stat-top">{k.label}</div>
											<strong title={money(k.v)} style={{ color: k.color }}>
												{money(k.v)}
											</strong>
										</div>
									))}
								</div>
								<section>
									<h3>
										<IndianRupee size={15} /> Payment Details
									</h3>
									<FormField
										control={form.control}
										name="payAmount"
										render={({ field }) => (
											<FormItem>
												<FormLabel>Amount to Pay (₹) *</FormLabel>
												<FormControl>
													<input
														className="pi-control"
														type="number"
														min={1}
														max={selectedItem.outstandingAmount}
														step="any"
														disabled={busy}
														{...field}
													/>
												</FormControl>
												<div
													style={{
														display: "flex",
														alignItems: "center",
														justifyContent: "space-between",
														gap: 8,
														color: "var(--theme-muted, #64748b)",
														fontSize: 11,
													}}
												>
													<span>
														Maximum: {money(selectedItem.outstandingAmount)}
													</span>
													<button
														type="button"
														className="pi-full"
														disabled={busy}
														onClick={() =>
															form.setValue(
																"payAmount",
																selectedItem.outstandingAmount,
																{ shouldValidate: true },
															)
														}
													>
														Pay Full Outstanding
													</button>
												</div>
												{pay > selectedItem.outstandingAmount && (
													<div style={{ color: "var(--theme-danger, #dc2626)", fontSize: 11 }}>
														Payment amount cannot exceed outstanding amount.
													</div>
												)}
												<FormMessage />
											</FormItem>
										)}
									/>
									<div className="pi-pair" style={{ marginTop: 10 }}>
										<FormField
											control={form.control}
											name="remark"
											render={({ field }) => (
												<FormItem>
													<FormLabel>Remarks *</FormLabel>
													<FormControl>
														<textarea
															className="pi-control"
															placeholder="Enter payment remarks..."
															disabled={busy}
															{...field}
														/>
													</FormControl>
													<FormMessage />
												</FormItem>
											)}
										/>
										<FormField
											control={form.control}
											name="file"
											render={() => (
												<FormItem>
													<FormLabel>Upload Payment Proof (Optional)</FormLabel>
													<FormControl>
														<div className="pi-proof">
															<div
																style={{
																	display: "flex",
																	alignItems: "center",
																	gap: 5,
																	color: "var(--theme-link, #0866dc)",
																}}
															>
																<Upload size={14} />
																<span>Choose payment proof</span>
															</div>
															<input
																aria-label="Upload Payment Proof"
																type="file"
																accept=".pdf,.jpg,.jpeg,.png"
																disabled={busy}
																onChange={handleFileUpload}
															/>
															<small>PDF, JPG, JPEG, PNG · Max 10 MB</small>
														</div>
													</FormControl>
													{uploadingFile && (
														<div
															style={{
																display: "flex",
																alignItems: "center",
																gap: 5,
															}}
														>
															<Loader size={14} color="#0866dc" /> Uploading...
														</div>
													)}
													{proof && !uploadingFile && (
														<div
															className="pi-proof-name"
															title={fileName}
															style={{ color: "var(--theme-success, #15803d)" }}
														>
															<CheckCircle
																size={12}
																style={{ display: "inline" }}
															/>{" "}
															{fileName || "File uploaded"} ·{" "}
															<a
																href={proof}
																target="_blank"
																rel="noopener noreferrer"
																style={{ color: "var(--theme-link, #0866dc)" }}
															>
																View{" "}
																<ExternalLink
																	size={11}
																	style={{ display: "inline" }}
																/>
															</a>
														</div>
													)}
													<FormMessage />
												</FormItem>
											)}
										/>
									</div>
								</section>
								<div className="pi-record">
									<h3>Payment Summary</h3>
									<div className="pi-summary-line">
										<span>Current Outstanding</span>
										<strong>{money(selectedItem.outstandingAmount)}</strong>
									</div>
									<div className="pi-summary-line">
										<span>Amount to Process</span>
										<strong style={{ color: "var(--theme-link, #0866dc)" }}>{money(pay)}</strong>
									</div>
									<div className="pi-summary-line">
										<strong>Remaining Outstanding</strong>
										<strong
											style={{
												color: remaining === 0 ? "#15803d" : "#dc2626",
												fontSize: 16,
											}}
										>
											{money(remaining)}
										</strong>
									</div>
								</div>
								<div className="pi-popup-footer">
									<div>
										<small>Amount to Process</small>
										<strong>{money(pay)}</strong>
									</div>
									<button type="button" disabled={busy} onClick={close}>
										Cancel
									</button>
									<button
										type="submit"
										className="pi-active"
										disabled={busy || !valid}
									>
										{form.formState.isSubmitting ? (
											<Loader size={15} color="white" />
										) : (
											<CheckCircle size={15} />
										)}{" "}
										{form.formState.isSubmitting
											? "Submitting..."
											: "Submit Payment"}
									</button>
								</div>
							</form>
						</Form>
					</DialogContent>
				)}
			</Dialog>
		</>
	);
}
