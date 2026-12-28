import {
	Fragment as RowGroup,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	Wallet,
	FileText,
	History,
	CheckSquare,
	Search,
	SlidersHorizontal,
	Download,
	RefreshCw,
	ExternalLink,
	ChevronDown,
	ChevronUp,
	X,
	Info,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import {
	Dialog,
	DialogContent,
	DialogTitle,
	DialogDescription,
} from "../ui/dialog";
// import { toast } from "sonner";
import { toast } from "react-toastify";
import { formatDate, formatDateTime as formatTimestamp } from "@/lib/utils";

type MPColumn = {
	key: string;
	title: string;
	width: number;
	money?: boolean;
	date?: boolean;
};
const pcols: MPColumn[] = [
	{ key: "select", title: "Select", width: 52 },
	{ key: "action", title: "Action", width: 130 },
	{ key: "planned", title: "Planned Date", width: 105, date: true },
	{ key: "uniqueNo", title: "Payment No.", width: 110 },
	{ key: "poNumber", title: "PO Number", width: 170 },
	{ key: "partyName", title: "Party Name", width: 170 },
	{ key: "paymentTerms", title: "Payment Terms", width: 175 },
	{ key: "internalCode", title: "Indent No.", width: 105 },
	{ key: "product", title: "Product", width: 155 },
	{ key: "totalPoAmount", title: "Total PO Amount", width: 130, money: true },
	{ key: "payAmount", title: "Pay Amount", width: 120, money: true },
	{ key: "outstandingAmount", title: "Outstanding", width: 120, money: true },
	{ key: "status", title: "Status", width: 100 },
	{ key: "bill_image", title: "Bill Image", width: 180 },
	{ key: "po_image", title: "PO Image", width: 100 },
];
const hcols: MPColumn[] = [
	{ key: "timestamp", title: "Timestamp", width: 170 },
	{ key: "uniqueNumber", title: "Unique Number", width: 120 },
	{ key: "apPaymentNumber", title: "AP Payment No.", width: 130 },
	{ key: "payTo", title: "Pay To", width: 175 },
	{ key: "amountToBePaid", title: "Amount", width: 125, money: true },
	{ key: "paymentTerms", title: "Payment Terms", width: 175 },
	{ key: "status", title: "Status", width: 100 },
	{ key: "planned", title: "Planned Date", width: 110, date: true },
	{ key: "bill_image", title: "Bill Image", width: 180 },
	{ key: "po_image", title: "PO Image", width: 100 },
	{ key: "remarks", title: "Remarks", width: 250 },
];
const terms = [
	{ value: "All", label: "All Terms" },
	{ value: "Advance Terms", label: "Advance Terms (PI/Advance)" },
	{ value: "100% Advance", label: "100% Advance" },
	{ value: "Credit", label: "Credit" },
	{ value: "Partly Advance/ Partly PI", label: "Partly Advance/ Partly PI" },
];
const money = (v: unknown) =>
	"₹" +
	(Number(v) || 0).toLocaleString("en-IN", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});
const products = (v: unknown) =>
	String(v || "")
		.split(", ")
		.map((x) => x.trim())
		.filter(Boolean);
const dateKey = (v: unknown) => {
	const t = String(v || "");
	if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
	const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
	if (m)
		return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
	const d = new Date(t);
	return Number.isNaN(d.getTime())
		? ""
		: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const csvCell = (v: unknown) => {
	let s = String(v ?? "");
	if (/^[=+@\-\t\r]/.test(s)) s = "'" + s;
	return '"' + s.replace(/"/g, '""') + '"';
};
const termMatches = (value: unknown, term: string) => {
	const t = String(value || "")
		.toLowerCase()
		.trim();
	return (
		term === "All" ||
		(term === "Advance Terms"
			? /advance|pi/.test(t)
			: term === "Partly Advance/ Partly PI"
				? /partly|party advance/.test(t)
				: t === term.toLowerCase())
	);
};
const pfilters = [
	["firmNameMatch", "Firm Name"],
	["partyName", "Party Name"],
	["product", "Product Name"],
	["paymentTerms", "Payment Terms"],
	["status", "Status"],
	["paymentForm", "Payment Form"],
];
const hfilters = [
	["fmsName", "Firm / FMS Name"],
	["payTo", "Pay To"],
	["productName", "Product Name"],
	["paymentTerms", "Payment Terms"],
	["status", "Status"],
	["apPaymentNumber", "AP Payment No."],
];
const styles = `
.mp-page button.mp-refresh-stable, .mp-page button.mp-refresh-stable:hover, .mp-page button.mp-refresh-stable:active, .mp-page button.mp-refresh-stable:disabled { background:var(--theme-surface,#fff)!important; color:var(--theme-text,#10243e)!important; border-color:var(--theme-border,#d5e3f5)!important; opacity:1!important; box-shadow:none!important; transform:none!important; }
.mp-page button.mp-refresh,.mp-page button.mp-refresh:hover,.mp-page button.mp-refresh:active,.mp-page button.mp-refresh:focus{background:var(--theme-surface,#fff)!important;color:var(--theme-text,#10243e)!important;}

.mp-page,.mp-dialog{color:var(--theme-text,#10243e);font-size:12px;box-sizing:border-box;--mp-border:var(--theme-border,#d5e3f5);--mp-blue:#0866dc;}
.mp-page *, .mp-dialog *{box-sizing:border-box;}
.mp-page{display:flex;flex-direction:column;gap:12px;padding:12px;background:var(--theme-wash,#eff6ff);min-width:0;width:100%;overflow:visible;}
.mp-heading{display:flex!important;align-items:center;gap:12px;min-height:76px;padding:12px 16px;background:var(--theme-surface,#fff);border:1px solid var(--mp-border);border-radius:10px;width:100%;}
.mp-icon{width:42px;height:42px;flex:0 0 42px;display:flex;align-items:center;justify-content:center;background:var(--theme-wash,#dbeafe);color:var(--mp-blue);border-radius:9px;}
.mp-heading h2{font-size:20px;font-weight:650;margin:0;line-height:1.3;color:var(--theme-text,#10243e);}.mp-heading p{font-size:12px;margin:3px 0 0;color:var(--theme-muted,#64748b);}
.mp-toolbar{position:relative;z-index:20;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;overflow:visible;}
.mp-tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-left:auto;}
.mp-page button,.mp-dialog button:not([aria-label="Close"]),.mp-small{display:inline-flex;align-items:center;justify-content:center;gap:5px;border:1px solid var(--mp-border);border-radius:6px;background:var(--theme-surface,#fff);color:var(--theme-text,#10243e);font-size:12px;font-weight:500;height:30px;padding:0 10px;white-space:nowrap;cursor:pointer;box-shadow:none;text-decoration:none;}
.mp-page button:hover,.mp-dialog button:hover,.mp-small:hover{background:var(--theme-wash,#e8f2ff);color:var(--theme-text,#10243e);}.mp-page button.mp-active,.mp-dialog button.mp-active{background:#0866dc;color:#fff;border-color:#0866dc;}.mp-page button.mp-active:hover,.mp-dialog button.mp-active:hover{background:#0754b5;color:#fff;}.mp-dialog button:disabled{opacity:.5;cursor:not-allowed;}
.mp-search{display:flex;align-items:center;gap:8px;width:210px;height:30px;border:1px solid var(--mp-border);border-radius:6px;background:var(--theme-surface,#fff);padding:0 9px;color:var(--mp-blue);}
.mp-page .mp-search input{appearance:none!important;display:block!important;width:100%!important;min-width:0!important;height:26px!important;border:0!important;border-radius:0!important;outline:0!important;box-shadow:none!important;background:transparent!important;padding:0!important;margin:0!important;color:var(--theme-text,#10243e)!important;font-size:12px!important;}
.mp-search:focus-within{border-color:#0866dc;}.mp-filter-anchor{position:relative;}.mp-filter{position:absolute;right:0;top:calc(100% + 5px);z-index:100;width:340px;max-width:calc(100vw - 24px);background:var(--theme-surface,#fff);border:1px solid var(--mp-border);border-radius:9px;padding:12px;box-shadow:0 8px 24px #10243e20;}
.mp-filter-head{display:flex;align-items:center;gap:6px;margin-bottom:10px;}.mp-filter-head strong{margin-right:auto;}.mp-filter-head button{border:0;height:24px;padding:0 4px;color:var(--mp-blue);}.mp-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}.mp-grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}.mp-filter label{display:block;min-width:0;font-size:11px;color:var(--theme-text,#475569);}.mp-filter select,.mp-filter input,.mp-dialog .mp-control{display:block;width:100%;min-width:0;height:30px;padding:0 7px;background:var(--theme-surface,white);color:var(--theme-text,#10243e);border:1px solid var(--mp-border);border-radius:6px;box-shadow:none;font-size:12px;}.mp-filter label select,.mp-filter label input{margin-top:4px;}.mp-done{width:100%;margin-top:10px;}
.mp-table-card{background:var(--theme-surface,white);border:1px solid var(--mp-border);border-radius:8px;overflow:hidden;position:relative;z-index:0;}.mp-viewport{overflow:auto;width:100%;}.mp-page table{border-collapse:separate;border-spacing:0;table-layout:fixed;width:100%;font-size:12px;}.mp-page th,.mp-page td{padding:0 6px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.2;border:0!important;}.mp-page th{position:sticky;top:0;z-index:2;height:32px;background:var(--theme-table-head,#eaf2fc);font-size:12px;font-weight:600;color:var(--theme-text,#475569);}.mp-page tbody tr{height:30px;background:var(--theme-surface,white);}.mp-page tbody tr.mp-alt{background:var(--theme-surface,#f8fafc);}.mp-page tbody td{height:30px;box-shadow:inset 0 1px #e2e8f0;}.mp-page tbody tr:hover{background:var(--theme-table-head,#e8f2ff);}.mp-page .mp-sticky{position:sticky;left:0;z-index:1;background:inherit;}.mp-page th.mp-sticky{z-index:3;background:var(--theme-table-head,#eaf2fc);}.mp-page .mp-small{height:24px;padding:0 7px;color:var(--theme-link,#0866dc);background:var(--theme-table-head,#eff6ff);}.mp-page .mp-spacer,.mp-page .mp-spacer td{padding:0!important;border:0!important;box-shadow:none!important;}.mp-page td.mp-empty{height:95px;text-align:center;color:var(--theme-muted,#64748b);box-shadow:none;}.mp-footer{display:flex;justify-content:space-between;gap:8px;border-top:1px solid var(--mp-border);padding:8px 10px;color:var(--theme-muted,#64748b);}.mp-footer strong,.mp-money{color:var(--theme-link,#0866dc);}.mp-good{color:var(--theme-success,#15803d);background:var(--theme-success-soft,#dcfce7);padding:3px 7px;border-radius:4px;}.mp-muted{color:var(--theme-muted,#64748b);}
.mp-dialog{background:var(--theme-surface,white)!important;border:1px solid var(--theme-border,#d5e3f5)!important;border-radius:12px!important;}.mp-popup-head{display:flex;gap:10px;align-items:center;padding-bottom:10px;border-bottom:1px solid var(--mp-border);}.mp-popup-head h2{font-size:18px;}.mp-form{display:flex;flex-direction:column;gap:12px;}.mp-form section,.mp-record{border:1px solid var(--mp-border);border-radius:8px;padding:10px;}.mp-record{background:var(--theme-surface,#f8fafc);}.mp-form h3{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;margin:0 0 10px;color:var(--theme-text,#10243e);}.mp-form h3 svg{color:var(--theme-link,#0866dc);}.mp-record span,.mp-record strong{display:block;overflow-wrap:anywhere;}.mp-record span{font-size:11px;color:var(--theme-muted,#64748b);margin-bottom:3px;}.mp-record strong{font-size:12px;font-weight:600;}.mp-dialog .mp-control{height:32px;}.mp-dialog .mp-textarea{height:54px;padding:7px;resize:vertical;}.mp-total{display:flex;justify-content:space-between;align-items:center;background:var(--theme-surface,#f8fafc);border:1px solid var(--mp-border);border-radius:6px;padding:8px;margin-top:10px;}.mp-total strong,.mp-popup-footer strong{color:var(--theme-link,#0866dc);font-size:16px;}.mp-upload{display:flex;align-items:center;gap:10px;padding:10px;background:var(--theme-surface,#f8fafc);border:1px dashed var(--theme-border,#bfdbfe);border-radius:8px;color:var(--theme-link,#0866dc);}.mp-upload div{min-width:0;flex:1;}.mp-upload input{display:block;max-width:100%;font-size:12px;margin-top:5px;}.mp-upload img{width:65px;height:50px;object-fit:contain;}.mp-popup-footer{position:sticky;bottom:-16px;display:flex;align-items:center;gap:8px;background:var(--theme-surface,white);border-top:1px solid var(--mp-border);padding:10px 0;z-index:4;}.mp-popup-footer div{margin-right:auto;}.mp-popup-footer small,.mp-popup-footer strong{display:block;}.mp-popup-footer small{color:var(--theme-muted,#64748b);font-size:11px;}
@media(max-width:600px){.mp-grid3{grid-template-columns:repeat(2,minmax(0,1fr));}.mp-toolbar{align-items:flex-start;}.mp-tools{margin-left:0;}.mp-filter{right:-50px;}.mp-footer{flex-wrap:wrap;}}

.mp-page .mp-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;}.mp-page .mp-stat{display:flex;flex-direction:column;align-items:stretch;justify-content:center;gap:5px;background:var(--theme-surface,#fff);height:68px;padding:9px 12px;border:1px solid var(--theme-border,#d5e3f5);border-radius:8px;text-align:left;}.mp-stat span{display:flex;justify-content:space-between;align-items:center;color:var(--theme-muted,#64748b);font-size:12px;}.mp-stat strong{font-size:22px;line-height:1.1;color:var(--theme-link,#0866dc);}.mp-stat:nth-child(2) strong{color:var(--theme-success,#15803d);}.mp-page .mp-select{height:30px!important;max-width:180px;min-width:0;background:var(--theme-surface,#fff);border:1px solid var(--theme-border,#d5e3f5);border-radius:6px;font-size:12px;padding:0 7px;}.mp-page .mp-selection{display:flex;align-items:center;gap:8px;padding:7px 10px;background:var(--theme-surface,white);border:1px solid var(--theme-border,#bfdbfe);border-radius:8px;flex-wrap:wrap;}.mp-grow{flex:1;}.mp-page .mp-checked{background:var(--theme-table-head,#eff6ff)!important;}.mp-page .mp-check{width:14px!important;height:14px!important;margin:0!important;accent-color:var(--theme-link,#0866dc);cursor:pointer;}.mp-page .mp-action-sticky{left:52px;}.mp-page .mp-links{display:flex;align-items:center;gap:4px;white-space:nowrap;}.mp-page a.mp-small{display:inline-flex;align-items:center;gap:3px;text-decoration:none;}.mp-page .mp-bad{color:var(--theme-danger,#dc2626);}.mp-page .mp-paid{color:var(--theme-success,#15803d);}.mp-page .mp-status{display:inline-block;font-size:11px;border-radius:4px;background:var(--theme-table-head,#f1f5f9);color:var(--theme-text,#475569);padding:3px 6px;}.mp-page .mp-status.paid{background:var(--theme-success-soft,#dcfce7);color:var(--theme-success,#15803d);}.mp-page .mp-status.pending{background:var(--theme-warning-soft,#fef3c7);color:var(--theme-warning,#92400e);}.mp-page .mp-number{text-align:right!important;font-variant-numeric:tabular-nums;}.mp-page .mp-expanded td{height:auto;padding:0!important;box-shadow:none;}.mp-expanded-content{background:var(--theme-table-head,#eff6ff);padding:4px 8px 4px 188px;overflow:auto;box-sizing:border-box;}.mp-expanded-content div{height:24px;line-height:24px;white-space:nowrap;}.mp-confirm-summary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}.mp-confirm-summary div{background:var(--theme-surface,#f8fafc);border:1px solid var(--theme-border,#d5e3f5);border-radius:6px;padding:10px;}.mp-confirm-summary small,.mp-confirm-summary strong{display:block;}.mp-confirm-summary strong{font-size:18px;color:var(--theme-link,#0866dc);margin-top:4px;}.mp-confirm-table{max-height:240px;overflow:auto;border:1px solid var(--theme-border,#d5e3f5);border-radius:6px;}.mp-confirm-table table{width:100%;border-collapse:collapse;font-size:12px;}.mp-confirm-table th,.mp-confirm-table td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--theme-border,#e2e8f0);}.mp-confirm-table th{position:sticky;top:0;background:var(--theme-table-head,#eaf2fc);}.mp-confirm-table td:last-child,.mp-confirm-table th:last-child{text-align:right;}.mp-confirm-note{display:flex;gap:8px;align-items:center;background:var(--theme-surface,#f8fafc);padding:10px;border-radius:6px;font-size:12px;}.mp-confirm-actions{display:flex;justify-content:flex-end;gap:8px;}.mp-page button:disabled{opacity:.5;cursor:not-allowed;}
`;
interface PaymentsRecord {
	rowIndex?: number;
	timestamp?: string;
	uniqueNo?: string;
	partyName?: string;
	poNumber?: string;
	totalPoAmount?: string | number;
	internalCode?: string;
	product?: string;
	deliveryDate?: string;
	paymentTerms?: string;
	numberOfDays?: string | number;
	pdf?: string;
	payAmount?: string | number;
	file?: string;
	remark?: string;
	totalPaidAmount?: string | number;
	outstandingAmount?: string | number;
	status?: string;
	planned?: string;
	actual?: string;
	delay?: string;
	status1?: string;
	paymentForm?: string;
	firmNameMatch?: string;
	paymentDone?: boolean;
	billImageStatus?: string;
	billNo?: string;
	rowIds?: number[];
}

interface DisplayPayment {
	rowIndex: number;
	uniqueNo: string;
	partyName: string;
	poNumber: string;
	totalPoAmount: number;
	internalCode: string;
	product: string;
	deliveryDate: string;
	paymentTerms: string;
	numberOfDays: number;
	pdf: string;
	payAmount: number;
	file: string;
	remark: string;
	totalPaidAmount: number;
	outstandingAmount: number;
	status: string;
	planned: string;
	actual: string;
	delay: string;
	status1: string;
	paymentForm: string;
	firmNameMatch: string;
	billImageStatus?: string;
	billNo?: string;
	rowIds: number[];
}

interface DisplayPaymentHistory {
	rowIndex: number;
	timestamp: string;
	apPaymentNumber: string;
	status: string;
	uniqueNumber: string;
	fmsName: string;
	payTo: string;
	amountToBePaid: number;
	remarks: string;
	anyAttachments: string;
	planned: string;
	paymentTerms: string;
	billImage: string;
	poImage: string;
	billImageStatus?: string;
	// New fields from schema
	liftNumber: string;
	indentNo: string;
	poNumber: string;
	vendorName: string;
	productName: string;
	billNo: string;
	qty: string;
	typeOfBill: string;
	billAmount: string;
	discountAmount: string;
	paymentType: string;
	advanceAmountIfAny: string;
	transportationInclude: string;
	transporterName: string;
	amount: string;
	billRemark: string;
	timestamp1: string;
	vehicle_no: string;
	driver_name: string;
	driver_mobile_no: string;
}

export default function MakePayment() {
	const [paymentsLoading, setPaymentsLoading] = useState(false);
	const [paymentHistoryLoading, setPaymentHistoryLoading] = useState(false);
	const [reloadKey, setReloadKey] = useState(0);
	const manualRefresh = useRef(false);
	const updateAll = (showToast = false) => {
		manualRefresh.current = showToast;
		setReloadKey((k) => k + 1);
	};
	const [pendingData, setPendingData] = useState<DisplayPayment[]>([]);
	const [historyData, setHistoryData] = useState<DisplayPaymentHistory[]>([]);
	const [storeInRecords, setStoreInRecords] = useState<any[]>([]); // To store full metadata
	const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set());
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [activeTab, setActiveTab] = useState("pending");

	useEffect(() => {
		// fetch payments and payment_history from Supabase
		const fetchData = async () => {
			try {
				setPaymentsLoading(true);
				setPaymentHistoryLoading(true);

				const { data: paymentsData, error: paymentsError } = await supabase
					.from("payments")
					.select("*")
					.order("id", { ascending: false });

				const { data: storeInData, error: storeInError } = await supabase
					.from("store_in")
					.select("*")
					.order("indent_no", { ascending: false }); // Get all columns for history insertion

				const { data: historyDbData, error: historyDbError } = await supabase
					.from("payment_history")
					.select("*")
					.order("id", { ascending: false });

				if (paymentsError) throw paymentsError;
				if (storeInError) throw storeInError;
				if (historyDbError) throw historyDbError;

				const storeInMap = new Map();
				if (storeInData) {
					setStoreInRecords(storeInData);
					storeInData.forEach((item: any) => {
						const indentKey = item.indent_no || item.indent_number || "";
						if (indentKey) {
							storeInMap.set(indentKey, {
								billImageStatus: item.bill_image_status || "",
								billNo: item.bill_no || "",
							});
						}
					});
				}

				const allPaymentsData = Array.isArray(paymentsData) ? paymentsData : [];

				const mappedPayments: PaymentsRecord[] = allPaymentsData.map(
					(r: any) => ({
						rowIndex: r.id,
						timestamp: r.timestamp,
						uniqueNo: r.unique_no,
						partyName: r.party_name,
						poNumber: r.po_number,
						totalPoAmount: r.total_po_amount,
						internalCode: r.internal_code,
						product: r.product,
						deliveryDate: r.delivery_date,
						paymentTerms: r.payment_terms,
						numberOfDays: r.number_of_days,
						pdf: r.pdf,
						payAmount: r.pay_amount,
						file: r.file,
						remark: r.remark,
						totalPaidAmount: r.total_paid_amount,
						outstandingAmount: r.outstanding_amount,
						status: r.status,
						status1: r.status1,
						planned: r.planned,
						actual: r.actual,
						delay: r.delay,
						paymentForm: r.payment_form,
						firmNameMatch: r.firm_name,
						paymentDone: r.payment_done || false,
						billImageStatus:
							storeInMap.get(r.internal_code)?.billImageStatus || "",
						billNo: storeInMap.get(r.internal_code)?.billNo || "",
						rowIds: [r.id],
					}),
				);

				// Filter Pending: Has planned date and status is not 'Completed'
				const pendingBasic = mappedPayments.filter((sheet: PaymentsRecord) => {
					const plannedValue = String(sheet?.planned || "").trim();
					const hasPlanned = plannedValue !== "";
					const status = String(sheet?.status || "").toLowerCase();
					const isCompleted = status === "completed";
					return hasPlanned && !isCompleted;
				});

				// Filter to show only the latest record for each Indent Number and Product
				const seenPending = new Set();
				const latestPending = [];
				for (const record of pendingBasic) {
					const key = `${record.internalCode}-${record.product}`;
					if (!seenPending.has(key)) {
						seenPending.add(key);
						latestPending.push(record);
					}
				}

				const pendingItems: DisplayPayment[] = latestPending.map(
					(sheet: PaymentsRecord, index) => ({
						rowIndex: sheet?.rowIndex || index,
						uniqueNo: sheet?.uniqueNo || "",
						partyName: sheet?.partyName || "",
						poNumber: sheet?.poNumber || "",
						totalPoAmount: Number(sheet?.totalPoAmount || 0),
						internalCode: sheet?.internalCode || "",
						product: sheet?.product || "",
						deliveryDate: sheet?.deliveryDate || "",
						paymentTerms: sheet?.paymentTerms || "",
						numberOfDays: Number(sheet?.numberOfDays || 0),
						pdf: sheet?.pdf || "",
						payAmount: Number(sheet?.payAmount || 0),
						file: sheet?.file || "",
						remark: sheet?.remark || "",
						totalPaidAmount: Number(sheet?.totalPaidAmount || 0),
						outstandingAmount: Number(sheet?.outstandingAmount || 0),
						status: sheet?.status || "Pending",
						planned: sheet?.planned || "",
						actual: sheet?.actual || "",
						delay: sheet?.delay || "",
						status1: sheet?.status1 || "",
						paymentForm: sheet?.paymentForm || "",
						firmNameMatch: sheet?.firmNameMatch || "",
						billImageStatus: sheet?.billImageStatus || "",
						billNo: sheet?.billNo || "",
						rowIds: sheet?.rowIds || [],
					}),
				);

				// Group by Bill No + Party Name
				const groupedPendingMap = new Map<string, DisplayPayment>();
				pendingItems.forEach((item) => {
					const billKey = item.billNo || "NoBill";
					const uniqueKey = `${item.partyName || "NoVendor"}-${billKey}`;

					if (!groupedPendingMap.has(uniqueKey)) {
						groupedPendingMap.set(uniqueKey, { ...item });
					} else {
						const existing = groupedPendingMap.get(uniqueKey)!;
						// Add rowIds
						existing.rowIds = [...existing.rowIds, ...item.rowIds];

						// Concatenate products
						const existingProducts = existing.product
							.split(", ")
							.map((p) => p.trim());
						if (
							item.product &&
							!existingProducts.includes(item.product.trim())
						) {
							existing.product = [
								...existingProducts,
								item.product.trim(),
							].join(", ");
						}

						// Sum Amounts
						existing.payAmount += item.payAmount;
						existing.outstandingAmount += item.outstandingAmount;
						existing.totalPaidAmount += item.totalPaidAmount;
						// For unique numbers and other non-summing fields, keep the first one
					}
				});

				const sortedPending = Array.from(groupedPendingMap.values()).sort(
					(a, b) => b.rowIndex - a.rowIndex,
				);
				setPendingData(sortedPending);

				// 2. Fetch History directly from payment_history table
				const historyItems = (historyDbData || []).map(
					(r: any, index: number) => ({
						rowIndex: r.id || index,
						timestamp: r.timestamp || "",
						apPaymentNumber: r.ap_payment_number || "",
						status: r.status || "",
						uniqueNumber: r.unique_number || "",
						fmsName: r.fms_name || "",
						payTo: r.pay_to || "",
						amountToBePaid: Number(r.amount_to_be_paid) || 0,
						remarks: r.remarks || "",
						anyAttachments: r.any_attachments || "",
						planned: r.planned || "",
						paymentTerms: r.payment_terms || "",
						billImage: r.photo_of_bill || r.any_attachments || "",
						poImage: r.any_attachments || "",
						billImageStatus: r.bill_status || "",
						// Mapping new fields
						liftNumber: r.lift_number || "",
						indentNo: r.indent_no || "",
						poNumber: r.po_number || "",
						vendorName: r.vendor_name || "",
						productName: r.product_name || "",
						billNo: r.bill_no || "",
						qty: r.qty || "",
						typeOfBill: r.type_of_bill || "",
						billAmount: r.bill_amount || "",
						discountAmount: r.discount_amount || "",
						paymentType: r.payment_type || "",
						advanceAmountIfAny: r.advance_amount_if_any || "",
						transportationInclude: r.transportation_include || "",
						transporterName: r.transporter_name || "",
						amount: r.amount || "",
						billRemark: r.bill_remark || "",
						timestamp1: r.timestamp1 || "",
						vehicle_no: r.vehicle_no || "",
						driver_name: r.driver_name || "",
						driver_mobile_no: r.driver_mobile_no || "",
					}),
				);

				setHistoryData(historyItems);

				setSelectedRows(new Set());
				if (manualRefresh.current) {
					toast.success("Data refreshed successfully!");
				}
			} catch (error) {
				console.error("Error refreshing payments:", error);
				if (manualRefresh.current) {
					toast.error("Failed to refresh data!");
				}
			} finally {
				manualRefresh.current = false;
				setPaymentsLoading(false);
				setPaymentHistoryLoading(false);
			}
		};

		fetchData();
	}, [reloadKey]);
	const handleSubmitSelected = async () => {
		if (isSubmitting) return;
		if (selectedRows.size === 0) {
			toast.error("Please select at least one payment to mark as completed");
			return;
		}

		setIsSubmitting(true);
		const isoNow = new Date().toISOString();
		const currentDateOnly = isoNow.split("T")[0];

		try {
			// Get the selected items
			const selectedItems = pendingData.filter((item) =>
				selectedRows.has(item.rowIndex),
			);

			console.log("🔍 Selected items to update:", selectedItems);

			// Prepare IDs and update payments table in Supabase
			const ids = selectedItems.map((item) => item.rowIndex).filter(Boolean);
			if (ids.length === 0) {
				toast.error("Could not find matching records to update");
				setIsSubmitting(false);
				return;
			}

			// Update payments rows in bulk
			// Update payments rows in bulk
			const { error: updateError } = await supabase
				.from("payments")
				.update({
					actual: currentDateOnly,
					status: "Completed",
					status1: "ok",
					payment_done: true,
				})
				.in("id", ids);

			if (updateError) {
				console.error("❌ Supabase update error:", updateError);
				toast.error("Failed to update payments in database");
				setIsSubmitting(false);
				return;
			}

			// --- INSERT INTO PAYMENT_HISTORY ---
			const historyRows = selectedItems.map((item) => {
				// Try to find the matching store_in record to get more metadata
				const storeIn = storeInRecords.find(
					(si) =>
						si.po_number === item.poNumber &&
						(si.indent_no === item.internalCode ||
							si.indent_number === item.internalCode),
				);

				// Auto-generate AP Payment Number (e.g., AP-7707)
				const apPaymentNumber = `AP-${Math.floor(1000 + Math.random() * 9000)}`;

				return {
					timestamp: isoNow,
					ap_payment_number: apPaymentNumber,
					status: "Paid",
					unique_number: item.uniqueNo,
					fms_name: item.firmNameMatch,
					pay_to: item.partyName,
					amount_to_be_paid: String(item.payAmount),
					remarks: item.remark || `Payment completed for ${item.uniqueNo}`,
					any_attachments: item.file || item.pdf || "",
					timestamp1: isoNow,
					planned: item.planned || "",
					payment_terms: item.paymentTerms || "",
					indent_no: item.internalCode,
					po_number: item.poNumber,
					product_name: item.product,
					// Additional fields from store_in if found
					lift_number: storeIn?.liftNumber || "",
					bill_status: storeIn?.billStatus || "",
					bill_no: String(storeIn?.billNo || ""),
					qty: String(storeIn?.qty || ""),
					vendor_name: storeIn?.vendorName || item.partyName,
					type_of_bill: storeIn?.typeOfBill || "",
					bill_amount: String(storeIn?.billAmount || ""),
					discount_amount: String(storeIn?.discountAmount || ""),
					payment_type: storeIn?.paymentType || "",
					advance_amount_if_any: String(storeIn?.advanceAmountIfAny || ""),
					photo_of_bill: storeIn?.photoOfBill || item.file || "",
					transportation_include: storeIn?.transportationInclude || "",
					transporter_name: storeIn?.transporterName || "",
					amount: String(storeIn?.amount || ""),
					lead_time_to_lift_material: String(
						storeIn?.leadTimeToLiftMaterial || "",
					),
					vehicle_no: storeIn?.vehicleNo || "",
					driver_name: storeIn?.driverName || "",
					driver_mobile_no: storeIn?.driverMobileNo || "",
					bill_remark: storeIn?.billRemark || item.remark || "",
				};
			});

			const { error: historyError } = await supabase
				.from("payment_history")
				.insert(historyRows);

			if (historyError) {
				console.warn("⚠️ Error inserting into payment_history:", historyError);
				// We don't block the UI as the main payment update succeeded
			}

			if (historyError)
				toast.error(
					`Updated ${ids.length} payment(s), but payment history insertion failed. Check reconciliation before retrying.`,
				);
			else toast.success(`Successfully updated ${ids.length} payment(s)`);

			// Refresh data
			setConfirmOpen(false);
			updateAll();
			setSelectedRows(new Set());
		} catch (error) {
			console.error("❌ Error submitting payments:", error);
			toast.error("Error updating payments. Check console for details.");
		} finally {
			setIsSubmitting(false);
		}
	};

	// Pre-filled Google Form: Payment No., Store FMS, Yes, Party Name, Pay Amount, and every table heading as one text block
	const PAYMENT_FORM_BASE =
		"https://docs.google.com/forms/d/e/1FAIpQLSdHF5shP_liUbm1tsyOS3nrEmNUY9Y5zl4y2odXK0weaDjcpA/viewform";

	const buildPaymentFormUrl = (item: DisplayPayment): string => {
		const rupee = (n?: number) => `₹${(n ?? 0).toLocaleString("en-IN")}`;
		const allRowData = [
			["Planned Date", formatDate(item.planned) || "-"],
			["Payment No.", item.uniqueNo || "-"],
			["PO Number", item.poNumber || "-"],
			["Party Name", item.partyName || "-"],
			["Payment Terms", item.paymentTerms || "-"],
			["Indent No.", item.internalCode || "-"],
			["Product", item.product || "-"],
			["Total PO Amount", rupee(item.totalPoAmount)],
			["Pay Amount", rupee(item.payAmount)],
			["Outstanding", rupee(item.outstandingAmount)],
			["Status", item.status || "Pending"],
			["Bill Image", item.file || item.billImageStatus || "-"],
			["PO Image", item.pdf || "-"],
		]
			.map(([heading, value]) => `${heading}: ${value}`)
			.join("\n");

		const params = new URLSearchParams({
			usp: "pp_url",
			"entry.1200639812": item.uniqueNo || "",
			"entry.604194301": "Store FMS",
			"entry.1358288895": "Yes",
			"entry.1091308719": item.partyName || "",
			"entry.1486176123": String(item.payAmount ?? ""),
			"entry.2102057582": allRowData,
		});
		return `${PAYMENT_FORM_BASE}?${params.toString()}`;
	};

	const [query, setQuery] = useState("");
	const [term, setTerm] = useState("All");
	const [filters, setFilters] = useState<Record<string, string>>({});
	const [fromDate, setFromDate] = useState("");
	const [toDate, setToDate] = useState("");
	const [filterOpen, setFilterOpen] = useState(false);
	const [confirmOpen, setConfirmOpen] = useState(false);
	const [expanded, setExpanded] = useState<Set<number>>(new Set());
	const [scrollTop, setScrollTop] = useState(0);
	const filterRef = useRef<HTMLDivElement>(null);
	const viewportRef = useRef<HTMLDivElement>(null);
	const pending = activeTab === "pending";
	const source = useMemo(
		() =>
			(pending ? pendingData : historyData) as unknown as Record<string, any>[],
		[pending, pendingData, historyData],
	);
	const cols = pending ? pcols : hcols;
	const fields = pending ? pfilters : hfilters;
	const loading = pending ? paymentsLoading : paymentHistoryLoading;
	const options = useMemo(
		() =>
			Object.fromEntries(
				fields
					.filter(([key]) => key !== "paymentTerms")
					.map(([key]) => [
						key,
						Array.from(
							new Set(
								source
									.flatMap((r) =>
										key === "product"
											? products(r[key])
											: [String(r[key] ?? "")],
									)
									.filter(Boolean),
							),
						).sort((a, b) => a.localeCompare(b)),
					]),
			),
		[source, fields],
	);
	const rows = useMemo(() => {
		const q = query.trim().toLowerCase();
		const searchKeys = pending
			? [
					"uniqueNo",
					"poNumber",
					"partyName",
					"product",
					"internalCode",
					"firmNameMatch",
					"billNo",
					"remark",
				]
			: [
					"apPaymentNumber",
					"uniqueNumber",
					"fmsName",
					"payTo",
					"remarks",
					"productName",
					"poNumber",
					"billNo",
					"indentNo",
				];
		return source.filter((r) => {
			if (
				q &&
				!searchKeys.some((k) =>
					String(r[k] ?? "")
						.toLowerCase()
						.includes(q),
				)
			)
				return false;
			if (!termMatches(r.paymentTerms, term)) return false;
			if (
				!fields.every(
					([k]) =>
						k === "paymentTerms" ||
						!filters[k] ||
						(k === "product"
							? products(r[k]).includes(filters[k])
							: String(r[k] ?? "") === filters[k]),
				)
			)
				return false;
			const d = dateKey(r[pending ? "planned" : "timestamp"]);
			return (
				(!fromDate || (!!d && d >= fromDate)) &&
				(!toDate || (!!d && d <= toDate))
			);
		});
	}, [source, query, term, filters, fields, pending, fromDate, toDate]);
	const selectedItems = useMemo(
		() => pendingData.filter((r) => selectedRows.has(r.rowIndex)),
		[pendingData, selectedRows],
	);
	const selectedAmount = useMemo(
		() => selectedItems.reduce((s, r) => s + r.payAmount, 0),
		[selectedItems],
	);
	const total = useMemo(
		() =>
			rows.reduce(
				(s, r) =>
					s + (Number(r[pending ? "payAmount" : "amountToBePaid"]) || 0),
				0,
			),
		[rows, pending],
	);
	const allSelected =
		rows.length > 0 && rows.every((r) => selectedRows.has(r.rowIndex));
	const someSelected = rows.some((r) => selectedRows.has(r.rowIndex));
	const selectAllRef = useRef<HTMLInputElement>(null);
	useEffect(() => {
		if (selectAllRef.current)
			selectAllRef.current.indeterminate = someSelected && !allSelected;
	}, [someSelected, allSelected, pending]);
	useEffect(() => {
		if (!filterOpen) return;
		const outside = (e: PointerEvent) => {
			if (!filterRef.current?.contains(e.target as Node)) setFilterOpen(false);
		};
		const escape = (e: KeyboardEvent) => {
			if (e.key === "Escape") setFilterOpen(false);
		};
		document.addEventListener("pointerdown", outside);
		document.addEventListener("keydown", escape);
		return () => {
			document.removeEventListener("pointerdown", outside);
			document.removeEventListener("keydown", escape);
		};
	}, [filterOpen]);
	useEffect(() => {
		if (viewportRef.current) viewportRef.current.scrollTop = 0;
		setScrollTop(0);
	}, [rows]);
	const switchTab = (value: string) => {
		if (isSubmitting || value === activeTab) return;
		setActiveTab(value);
		setFilters({});
		setFromDate("");
		setToDate("");
		setExpanded(new Set());
		setFilterOpen(false);
	};
	const clearFilters = () => {
		setFilters({});
		setTerm("All");
		setFromDate("");
		setToDate("");
	};
	const toggleRow = (id: number) =>
		setSelectedRows((old) => {
			const next = new Set(old);
			next.has(id) ? next.delete(id) : next.add(id);
			return next;
		});
	const toggleAll = () =>
		setSelectedRows((old) => {
			const next = new Set(old);
			rows.forEach((r) =>
				allSelected ? next.delete(r.rowIndex) : next.add(r.rowIndex),
			);
			return next;
		});
	const toggleExpanded = (id: number) =>
		setExpanded((old) => {
			const next = new Set(old);
			next.has(id) ? next.delete(id) : next.add(id);
			return next;
		});
	// Variable-height virtual rows; expanded product lists have their own bounded scroll area.
	const offsets = useMemo(() => {
		const a = [0];
		for (const r of rows)
			a.push(
				a[a.length - 1] +
					30 +
					(pending && expanded.has(r.rowIndex)
						? 8 + 24 * Math.min(5, products(r.product).length)
						: 0),
			);
		return a;
	}, [rows, pending, expanded]);
	const totalHeight = offsets[offsets.length - 1] || 0;
	const findIndex = (y: number) => {
		let lo = 0,
			hi = rows.length;
		while (lo < hi) {
			const m = (lo + hi) >> 1;
			if (offsets[m + 1] <= y) lo = m + 1;
			else hi = m;
		}
		return lo;
	};
	const first = Math.max(0, findIndex(Math.max(0, scrollTop)) - 3);
	const last = Math.min(rows.length, findIndex(scrollTop + 272) + 4);
	const before = offsets[first] || 0,
		after = totalHeight - (offsets[last] || 0);
	const exportCSV = () => {
		const exportCols = cols.filter(
			(c) => c.key !== "select" && c.key !== "action",
		);
		const val = (r: Record<string, any>, k: string) =>
			k === "bill_image"
				? [pending ? r.file : r.billImage, r.billImageStatus]
						.filter(Boolean)
						.join(" | ")
				: k === "po_image"
					? pending
						? r.pdf
						: r.poImage
					: r[k];
		const csv = [
			exportCols.map((c) => csvCell(c.title)).join(","),
			...rows.map((r) =>
				exportCols.map((c) => csvCell(val(r, c.key))).join(","),
			),
		].join("\r\n");
		const url = URL.createObjectURL(
			new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8;" }),
		);
		const a = document.createElement("a");
		a.href = url;
		a.download = `MakePayment-${activeTab}.csv`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	};
	const safeLink = (value: unknown) => {
		try {
			const u = new URL(String(value || ""));
			return ["https:", "http:"].includes(u.protocol) ? u.href : "";
		} catch {
			return "";
		}
	};
	const link = (value: unknown, label: string) => {
		const href = safeLink(value);
		return href ? (
			<a
				className="mp-small"
				href={href}
				target="_blank"
				rel="noopener noreferrer"
			>
				<ExternalLink size={11} />
				{label}
			</a>
		) : null;
	};
	const statusChip = (value: unknown) => {
		const text = String(value || "Pending");
		const v = text.toLowerCase();
		return (
			<span
				className={
					"mp-status " +
					(["paid", "completed", "complete", "done", "received", "ok"].includes(
						v,
					)
						? "paid"
						: v === "pending"
							? "pending"
							: "")
				}
			>
				{text}
			</span>
		);
	};
	const cell = (r: Record<string, any>, c: MPColumn) => {
		const v = r[c.key];
		switch (c.key) {
			case "select":
				return (
					<input
						className="mp-check"
						type="checkbox"
						aria-label={`Select ${r.uniqueNo}`}
						checked={selectedRows.has(r.rowIndex)}
						disabled={isSubmitting}
						onChange={() => toggleRow(r.rowIndex)}
					/>
				);
			case "action":
				return (
					<button
						type="button"
						className="mp-small"
						disabled={isSubmitting}
						onClick={() =>
							window.open(
								buildPaymentFormUrl(r as unknown as DisplayPayment),
								"_blank",
								"noopener,noreferrer",
							)
						}
					>
						<ExternalLink size={12} />
						Make Payment
					</button>
				);
			case "product": {
				const p = products(v);
				return p.length > 1 ? (
					<button
						type="button"
						className="mp-small"
						aria-expanded={expanded.has(r.rowIndex)}
						onClick={() => toggleExpanded(r.rowIndex)}
					>
						{p.length} Items{" "}
						{expanded.has(r.rowIndex) ? (
							<ChevronUp size={12} />
						) : (
							<ChevronDown size={12} />
						)}
					</button>
				) : (
					p[0] || "-"
				);
			}
			case "bill_image": {
				const bill = link(pending ? r.file : r.billImage, "View Bill");
				const store = safeLink(r.billImageStatus)
					? link(r.billImageStatus, "Store Bill")
					: r.billImageStatus
						? statusChip(r.billImageStatus)
						: null;
				return (
					<div className="mp-links">
						{bill}
						{store}
						{!bill && !store ? "-" : null}
					</div>
				);
			}
			case "po_image":
				return link(pending ? r.pdf : r.poImage, "View PO") || "-";
			case "status":
				return statusChip(v);
			case "planned":
				return v ? formatDate(v) || String(v) : "-";
			case "timestamp":
				return v ? formatTimestamp(v) : "-";
			default:
				return c.money ? (
					<span
						className={
							c.key === "outstandingAmount"
								? "mp-bad"
								: c.key === "payAmount"
									? "mp-money"
									: c.key === "amountToBePaid"
										? "mp-paid"
										: ""
						}
					>
						{money(v)}
					</span>
				) : (
					<span title={String(v ?? "")}>{String(v ?? "") || "-"}</span>
				);
		}
	};
	const width = cols.reduce((s, c) => s + c.width, 0);
	const filterCount =
		Object.values(filters).filter(Boolean).length +
		Number(term !== "All") +
		Number(!!fromDate) +
		Number(!!toDate);
	return (
		<div className="mp-page">
			<style>{styles}</style>
			<div className="mp-heading">
				<div className="mp-icon">
					<Wallet size={24} />
				</div>
				<div>
					<h2>Make Payment</h2>
					<p>Manage pending payments and confirm completed transactions.</p>
				</div>
			</div>
			<div className="mp-stats">
				<button
					type="button"
					className="mp-stat"
					onClick={() => switchTab("pending")}
				>
					<span>
						Pending Payments
						<FileText size={16} />
					</span>
					<strong>{pendingData.length}</strong>
				</button>
				<button
					type="button"
					className="mp-stat"
					onClick={() => switchTab("history")}
				>
					<span>
						Payment History
						<History size={16} />
					</span>
					<strong>{historyData.length}</strong>
				</button>
				<button
					type="button"
					className="mp-stat"
					onClick={() => switchTab("pending")}
				>
					<span>
						Selected
						<CheckSquare size={16} />
					</span>
					<strong>{pending ? selectedItems.length : 0}</strong>
				</button>
			</div>
			<div className="mp-toolbar">
				<div className="mp-search">
					<Search size={16} />
					<input
						aria-label="Search payments"
						placeholder="Search..."
						value={query}
						onChange={(e) => setQuery(e.target.value)}
					/>
				</div>
				<div className="mp-tools">
					<button
						type="button"
						className={pending ? "mp-active" : ""}
						onClick={() => switchTab("pending")}
						disabled={isSubmitting}
					>
						Pending ({pendingData.length})
					</button>
					<button
						type="button"
						className={!pending ? "mp-active" : ""}
						onClick={() => switchTab("history")}
						disabled={isSubmitting}
					>
						History ({historyData.length})
					</button>
					<select
						className="mp-select"
						aria-label="Payment Terms"
						value={term}
						onChange={(e) => setTerm(e.target.value)}
					>
						{terms.map((t) => (
							<option key={t.value} value={t.value}>
								{t.label}
							</option>
						))}
					</select>
					<div className="mp-filter-anchor" ref={filterRef}>
						<button
							type="button"
							aria-expanded={filterOpen}
							onClick={() => setFilterOpen((v) => !v)}
						>
							<SlidersHorizontal size={14} />
							Filter{filterCount ? ` (${filterCount})` : ""}
						</button>
						{filterOpen && (
							<div className="mp-filter">
								<div className="mp-filter-head">
									<SlidersHorizontal size={14} />
									<strong>Filters</strong>
									<button type="button" onClick={clearFilters}>
										Clear All
									</button>
									<button
										type="button"
										aria-label="Close filters"
										onClick={() => setFilterOpen(false)}
									>
										<X size={14} />
									</button>
								</div>
								<div className="mp-grid2">
									{fields.map(([k, label]) => (
										<label key={k}>
											{label}
											<select
												value={k === "paymentTerms" ? term : filters[k] || ""}
												onChange={(e) =>
													k === "paymentTerms"
														? setTerm(e.target.value)
														: setFilters((old) => ({
																...old,
																[k]: e.target.value,
															}))
												}
											>
												{k === "paymentTerms" ? (
													terms.map((t) => (
														<option key={t.value} value={t.value}>
															{t.label}
														</option>
													))
												) : (
													<>
														<option value="">All</option>
														{(options[k] || []).map((v) => (
															<option key={v} value={v}>
																{v}
															</option>
														))}
													</>
												)}
											</select>
										</label>
									))}
									<label>
										{pending ? "Planned From" : "Payment From"}
										<input
											type="date"
											value={fromDate}
											onChange={(e) => setFromDate(e.target.value)}
										/>
									</label>
									<label>
										{pending ? "Planned To" : "Payment To"}
										<input
											type="date"
											value={toDate}
											min={fromDate || undefined}
											onChange={(e) => setToDate(e.target.value)}
										/>
									</label>
								</div>
								<button
									type="button"
									className="mp-active mp-done"
									onClick={() => setFilterOpen(false)}
								>
									Done
								</button>
							</div>
						)}
					</div>
					<button type="button" onClick={exportCSV}>
						<Download size={14} />
						CSV
					</button>
					<button
						type="button"
						data-workspace-refresh onClick={() => updateAll(true)}
						disabled={loading || isSubmitting}
						className="mp-refresh mp-refresh-stable"
						style={{ width: "115px", minWidth: "115px", flexShrink: 0 }}
						aria-busy={loading}
					>
						<RefreshCw size={14} className={loading ? "animate-spin" : ""} />
						{loading ? "Refreshing..." : "Refresh"}
					</button>
				</div>
			</div>
			{pending && selectedItems.length > 0 && (
				<div className="mp-selection">
					<CheckSquare size={15} color="#0866dc" />
					<strong>{selectedItems.length} selected</strong>
					<span>|</span>
					<span>
						Selected Amount: <strong>{money(selectedAmount)}</strong>
					</span>
					<span className="mp-grow" />
					<button
						type="button"
						disabled={isSubmitting}
						onClick={() => setSelectedRows(new Set())}
					>
						Clear All
					</button>
					<button
						type="button"
						className="mp-active"
						disabled={isSubmitting || loading}
						onClick={() => setConfirmOpen(true)}
					>
						Mark Done ({selectedItems.length})
					</button>
				</div>
			)}
			<div className="mp-table-card">
				<div
					className="mp-viewport"
					ref={viewportRef}
					style={{ maxHeight: 272 }}
					onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
				>
					<table style={{ minWidth: width }}>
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
										className={`${c.key === "select" || c.key === "action" ? "mp-sticky" : ""} ${c.key === "action" ? "mp-action-sticky" : ""} ${c.money ? "mp-number" : ""}`}
										title={c.title}
									>
										{c.key === "select" ? (
											<input
												type="checkbox"
												ref={selectAllRef}
												className="mp-check"
												aria-label="Select all filtered payments"
												checked={allSelected}
												disabled={isSubmitting || !rows.length}
												onChange={toggleAll}
											/>
										) : (
											c.title
										)}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{loading && !manualRefresh.current ? (
								<tr>
									<td colSpan={cols.length} className="mp-empty">
										Loading records...
									</td>
								</tr>
							) : !rows.length ? (
								<tr>
									<td colSpan={cols.length} className="mp-empty">
										No records found
									</td>
								</tr>
							) : (
								<>
									{before > 0 && (
										<tr
											className="mp-spacer"
											aria-hidden="true"
											style={{ height: before }}
										>
											<td colSpan={cols.length} style={{ height: before }} />
										</tr>
									)}
									{rows.slice(first, last).map((r, i) => {
										const idx = first + i;
										const open = pending && expanded.has(r.rowIndex);
										const ps = products(r.product);
										return (
											<RowGroup key={`${activeTab}-${r.rowIndex}`}>
												<tr
													className={`${idx % 2 ? "mp-alt" : ""} ${pending && selectedRows.has(r.rowIndex) ? "mp-checked" : ""}`}
												>
													{cols.map((c) => (
														<td
															key={c.key}
															className={`${c.key === "select" || c.key === "action" ? "mp-sticky" : ""} ${c.key === "action" ? "mp-action-sticky" : ""} ${c.money ? "mp-number" : ""}`}
														>
															{cell(r, c)}
														</td>
													))}
												</tr>
												{open && (
													<tr className="mp-expanded">
														<td colSpan={cols.length}>
															<div
																className="mp-expanded-content"
																style={{
																	height: 8 + 24 * Math.min(5, ps.length),
																}}
															>
																{ps.map((p, j) => (
																	<div key={j}>
																		{j + 1}. {p}
																	</div>
																))}
															</div>
														</td>
													</tr>
												)}
											</RowGroup>
										);
									})}
									{after > 0 && (
										<tr
											className="mp-spacer"
											aria-hidden="true"
											style={{ height: after }}
										>
											<td colSpan={cols.length} style={{ height: after }} />
										</tr>
									)}
								</>
							)}
						</tbody>
					</table>
				</div>
				<div className="mp-footer">
					<span>
						{rows.length} out of {source.length} records
					</span>
					<span>
						{pending ? "Total Pay Amount" : "Total Paid"}:{" "}
						<strong>{money(total)}</strong>
					</span>
				</div>
			</div>
			<Dialog
				open={confirmOpen}
				onOpenChange={(v) => {
					if (!isSubmitting) setConfirmOpen(v);
				}}
			>
				<DialogContent
					className="mp-dialog sm:max-w-xl max-h-[90vh] overflow-y-auto"
					onEscapeKeyDown={(e) => {
						if (isSubmitting) e.preventDefault();
					}}
					onInteractOutside={(e) => {
						if (isSubmitting) e.preventDefault();
					}}
				>
					<div className="mp-popup-head">
						<div className="mp-icon">
							<CheckSquare size={23} />
						</div>
						<div>
							<DialogTitle>Confirm Payment Completion</DialogTitle>
							<DialogDescription>
								Review selected payments before marking them done.
							</DialogDescription>
						</div>
					</div>
					<div className="mp-confirm-summary">
						<div>
							<small>Selected Payments</small>
							<strong>{selectedItems.length}</strong>
						</div>
						<div>
							<small>Total Pay Amount</small>
							<strong>{money(selectedAmount)}</strong>
						</div>
					</div>
					<div className="mp-confirm-table">
						<table>
							<thead>
								<tr>
									<th>Payment No.</th>
									<th>Party Name</th>
									<th>Pay Amount</th>
								</tr>
							</thead>
							<tbody>
								{selectedItems.map((r) => (
									<tr key={r.rowIndex}>
										<td>{r.uniqueNo || "-"}</td>
										<td>{r.partyName || "-"}</td>
										<td>{money(r.payAmount)}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<div className="mp-confirm-note">
						<Info size={16} color="#64748b" />
						Confirm only after the selected payments have actually been made.
						The existing completion status and history update will be applied.
					</div>
					<div className="mp-confirm-actions">
						<button
							type="button"
							disabled={isSubmitting}
							onClick={() => setConfirmOpen(false)}
						>
							Cancel
						</button>
						<button
							type="button"
							className="mp-active"
							disabled={isSubmitting || !selectedItems.length || loading}
							onClick={handleSubmitSelected}
						>
							{isSubmitting ? "Submitting..." : "Confirm Mark Done"}
						</button>
					</div>
				</DialogContent>
			</Dialog>
		</div>
	);
}
