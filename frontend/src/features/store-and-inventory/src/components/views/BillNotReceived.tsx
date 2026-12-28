import { useEffect, useState, useMemo, useRef } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
	Dialog,
	DialogContent,
	DialogTitle,
	DialogDescription,
} from "../ui/dialog";
// import { toast } from "sonner";
import { toast } from "react-toastify";
import {
	fetchStoreInRecords,
	updateStoreInBillStatus,
	uploadBillCopy,
	type StoreInRecord,
} from "@/services/storeInService";
import { useAuth } from "@/context/AuthContext";
import {
	FileCheck,
	Search,
	ListFilter,
	Download,
	Pencil,
	ExternalLink,
	Package,
	UploadCloud,
	X,
	Check,
	RotateCcw,
	Info,
	Loader2,
} from "lucide-react";
interface StoreInPendingData {
	liftNumber: string;
	indentNo: string;
	billNo: string;
	vendorName: string;
	productName: string;
	qty: number;
	typeOfBill: string;
	billAmount: number;
	paymentType: string;
	advanceAmountIfAny: string;
	photoOfBill: string;
	transportationInclude: string;
	transporterName: string;
	amount: number;
	// Add missing properties that are used in columns
	poDate: string;
	plannedDate: string; // ✅ FIXED: Changed from 'planneDate' to 'plannedDate'
	poNumber: string;
	vendor: string;
	indentNumber: string;
	product: string;
	uom: string;
	quantity: number;
	poCopy: string;

	billStatus: string;
	leadTimeToLiftMaterial: number;
	discountAmount: number;
	rowIndex?: number; // Added to fix the error
	firmNameMatch: string;
}

// Fix type names to match usage
type RecieveItemsData = StoreInPendingData;

const columns: {
	key: keyof RecieveItemsData;
	label: string;
	width: number;
	numeric?: boolean;
	currency?: boolean;
}[] = [
	{ key: "liftNumber", label: "Lift Number", width: 105 },
	{ key: "indentNo", label: "Indent No.", width: 105 },
	{ key: "poNumber", label: "PO Number", width: 145 },
	{ key: "vendorName", label: "Vendor Name", width: 175 },
	{ key: "firmNameMatch", label: "Firm Name", width: 120 },
	{ key: "productName", label: "Product Name", width: 180 },
	{ key: "billStatus", label: "Bill Status", width: 165 },
	{ key: "plannedDate", label: "Planned Date", width: 120 },
	{ key: "billNo", label: "Bill No.", width: 120 },
	{ key: "qty", label: "Qty", width: 75, numeric: true },
	{
		key: "leadTimeToLiftMaterial",
		label: "Lead Time To Lift Material",
		width: 190,
		numeric: true,
	},
	{ key: "typeOfBill", label: "Type Of Bill", width: 125 },
	{ key: "billAmount", label: "Bill Amount", width: 135, currency: true },
	{
		key: "discountAmount",
		label: "Discount Amount",
		width: 145,
		currency: true,
	},
	{ key: "paymentType", label: "Payment Type", width: 145 },
	{
		key: "advanceAmountIfAny",
		label: "Advance Amount If Any",
		width: 180,
		currency: true,
	},
	{ key: "photoOfBill", label: "Photo Of Bill", width: 115 },
	{ key: "transportationInclude", label: "Transportation Include", width: 175 },
	{ key: "transporterName", label: "Transporter Name", width: 175 },
	{ key: "amount", label: "Amount", width: 130, currency: true },
];
const filterFields = [
	["firmNameMatch", "Firm Name"],
	["vendorName", "Vendor Name"],
	["productName", "Product Name"],
	["billStatus", "Bill Status"],
	["typeOfBill", "Type Of Bill"],
	["paymentType", "Payment Type"],
] as const;
const searchFields = [
	...columns.map((c) => c.key),
	"firmNameMatch",
] as (keyof RecieveItemsData)[];
const text = (v: unknown) => String(v ?? "").trim();
const money = (v: unknown) => {
	const raw = text(v);
	if (!raw) return "—";
	const n = Number(raw.replace(/[,₹]/g, ""));
	return Number.isFinite(n)
		? n.toLocaleString("en-IN", {
				style: "currency",
				currency: "INR",
				minimumFractionDigits: 2,
			})
		: raw;
};
function dateKey(v: unknown) {
	const s = text(v);
	if (!s) return "";
	const slash = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s|$)/);
	if (slash) {
		const [, d, m, y] = slash;
		const yyyy = y.length === 2 ? "20" + y : y;
		const key = `${yyyy}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
		const dt = new Date(key + "T00:00:00");
		return Number.isNaN(dt.getTime()) ||
			dt.getDate() !== Number(d) ||
			dt.getMonth() + 1 !== Number(m)
			? ""
			: key;
	}
	const dt = new Date(s);
	if (Number.isNaN(dt.getTime())) return "";
	return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}
const displayDate = (v: unknown) => {
	const d = dateKey(v);
	return d ? d.split("-").reverse().join("/") : text(v) || "—";
};
function BillBadge({ value }: { value: unknown }) {
	const s = text(value);
	const k = s.toLowerCase();
	const tone = !s
		? "neutral"
		: k === "ok"
			? "blue"
			: k === "bill received" || k === "received"
				? "green"
				: k.includes("later") || k.includes("pending")
					? "amber"
					: "neutral";
	return <span className={`bs-badge ${tone}`}>{s || "Not Available"}</span>;
}
const csvCell = (v: unknown) => {
	let s = String(v ?? "");
	if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
	return '"' + s.replace(/"/g, '""') + '"';
};

const styles = `
.bs-page,.bs-dialog{font-size:13px;color:var(--theme-text,#10243e);box-sizing:border-box;--bs-border:var(--theme-border,#d5e3f5);--bs-blue:#0866dc;}
.bs-page *,.bs-dialog *{box-sizing:border-box}.bs-page{background:var(--theme-wash,#eff6ff);padding:12px;display:flex;flex-direction:column;gap:12px;min-width:0;width:100%;}
.bs-heading{min-height:76px;display:flex;align-items:center;gap:12px;background:var(--theme-surface,#fff);border:1px solid var(--bs-border);border-radius:8px;padding:12px 16px}.bs-heading-icon{width:42px;height:42px;flex:none;display:grid;place-items:center;border-radius:9px;background:var(--theme-table-head,#dbeafe);color:var(--bs-blue)}.bs-heading h1{font-size:20px;font-weight:650;margin:0;line-height:1.35}.bs-heading p{margin:3px 0 0;color:var(--theme-muted,#64748b);font-size:12px}.bs-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;position:relative;z-index:20;flex-wrap:wrap}.bs-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-left:auto}.bs-search{height:34px;width:220px;display:flex;align-items:center;gap:8px;padding:0 9px;border:1px solid var(--bs-border);border-radius:6px;background:var(--theme-surface,white);color:var(--theme-muted,#64748b);min-width:0}.bs-page .bs-search input{border:0!important;outline:0!important;box-shadow:none!important;border-radius:0!important;background:transparent!important;padding:0!important;margin:0!important;width:100%!important;min-width:0!important;height:100%!important;min-height:0!important;flex:1;font-size:13px;color:var(--theme-text,#10243e)}.bs-search:focus-within{border-color:var(--theme-border,#93c5fd)}.bs-search svg{flex:none}.bs-segment{height:34px;display:flex;align-items:center;padding:3px;border:1px solid var(--theme-border,#d5e3f0);background:var(--theme-table-head,#f1f6fa);border-radius:12px}.bs-segment span{background:var(--theme-surface,#fff);border:1px solid var(--theme-border,#e2e8f0);border-radius:9px;padding:3px 11px;font-weight:600;box-shadow:0 1px 2px #0f172a0a;white-space:nowrap}.bs-page .bs-btn,.bs-dialog .bs-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;min-height:0;padding:0 10px;border:1px solid var(--bs-border);border-radius:6px;background:var(--theme-surface,#fff);color:var(--theme-text,#334155);font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;box-shadow:none}.bs-btn svg,.bs-link svg{color:var(--bs-blue);flex:none}.bs-page .bs-btn:hover,.bs-dialog .bs-btn:hover{background:var(--theme-table-head,#eff6ff);color:var(--theme-text,#10243e)}.bs-page .bs-btn.primary,.bs-dialog .bs-btn.primary{background:var(--bs-blue);color:white;border-color:var(--bs-blue)}.bs-btn.primary svg{color:white}.bs-btn:disabled,.bs-link:disabled,.bs-icon:disabled{opacity:.55;cursor:not-allowed}.bs-filter-anchor{position:relative}.bs-filter{position:absolute;right:0;top:calc(100% + 6px);width:min(340px,calc(100vw - 32px));z-index:60;background:var(--theme-surface,#fff);border:1px solid var(--bs-border);border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:10px;box-shadow:0 8px 24px #0f172a14}.bs-filter-head{display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--theme-border,#e2e8f0);padding-bottom:8px}.bs-filter-head strong{display:flex;gap:6px;align-items:center;margin-right:auto}.bs-filter-head strong svg{color:var(--bs-blue)}.bs-filter-grid,.bs-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.bs-filter-grid label,.bs-fields label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:500;color:var(--theme-text,#475569)}.bs-filter-grid select,.bs-filter-grid input,.bs-field-card select{width:100%;min-width:0;height:32px!important;min-height:0!important;border:1px solid var(--bs-border)!important;border-radius:5px!important;background:var(--theme-surface,white)!important;padding:0 7px!important;box-shadow:none!important;color:var(--theme-text,#10243e);font-size:12px}.bs-link,.bs-icon{display:inline-flex;align-items:center;justify-content:center;gap:4px;color:var(--bs-blue);background:transparent;border:0;padding:0;cursor:pointer;font-size:12px;text-decoration:none;white-space:nowrap}.bs-table-box{background:var(--theme-surface,white);border:1px solid var(--bs-border);border-radius:8px;overflow:hidden;min-width:0}.bs-table-scroll{max-height:312px;overflow:auto;position:relative}.bs-table{border-collapse:separate;border-spacing:0;table-layout:fixed;width:100%;font-size:12px}.bs-table th{position:sticky;top:0;z-index:3;height:32px;background:var(--theme-table-head,#eaf2fc);color:var(--theme-text,#475569);font-weight:600;text-align:left;white-space:nowrap;padding:0 8px;border-bottom:1px solid var(--bs-border)}.bs-table td{height:30px;max-height:30px;padding:0 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-bottom:1px solid var(--theme-border,#e8eef5);line-height:29px;background:var(--theme-surface,#fff)}.bs-table tr.alt td{background:var(--theme-surface,#f8fafc)}.bs-table tr:last-child td{border-bottom:0}.bs-table .num{text-align:right;font-variant-numeric:tabular-nums}.bs-table .bs-sticky{position:sticky;left:0;z-index:2;border-right:1px solid var(--bs-border)}.bs-table th.bs-sticky{z-index:4}.bs-table .bs-spacer td{padding:0;border:0;max-height:none;line-height:0}.bs-table td.bs-empty{height:72px;text-align:center;color:var(--theme-muted,#64748b)}.bs-empty svg{vertical-align:middle;margin-right:5px}.bs-action{display:inline-flex;align-items:center;gap:4px;justify-content:center;height:24px;line-height:22px;padding:0 7px;border:1px solid var(--theme-border,#bfdbfe);border-radius:5px;background:var(--theme-table-head,#eff6ff);color:var(--bs-blue);font-size:11px;cursor:pointer;text-decoration:none;vertical-align:middle}.bs-action:hover{background:var(--theme-table-head,#dbeafe);color:var(--theme-link,#1e40af)}.bs-table-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-top:1px solid var(--bs-border);font-size:12px;color:var(--theme-muted,#64748b)}.bs-table-footer strong{color:var(--bs-blue)}.bs-badge{display:inline-flex;align-items:center;line-height:18px;border:1px solid var(--theme-border,#e2e8f0);border-radius:5px;padding:0 6px;background:var(--theme-surface,#f8fafc);color:var(--theme-muted,#64748b);font-size:11px;font-weight:600;white-space:nowrap}.bs-badge.green{background:var(--theme-success-soft,#f0fdf4);border-color:var(--theme-border,#bbf7d0);color:var(--theme-success,#15803d)}.bs-badge.amber{background:var(--theme-orange-soft,#fff7ed);border-color:var(--theme-border,#fed7aa);color:var(--theme-warning,#b45309)}.bs-badge.blue{background:var(--theme-table-head,#eff6ff);border-color:var(--theme-border,#bfdbfe);color:var(--theme-link,#0866dc)}
.bs-dialog{background:var(--theme-surface,#fff)!important;padding:0!important;gap:0!important;max-height:90vh;overflow:hidden!important;width:min(768px,calc(100vw - 24px))!important;border-radius:10px!important}.bs-form{display:flex;flex-direction:column;max-height:90vh;min-height:0}.bs-modal-head{display:flex;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid var(--bs-border);padding-right:38px}.bs-modal-body{display:flex;flex-direction:column;gap:12px;padding:12px 16px;overflow:auto;min-height:0}.bs-section{border:1px solid var(--bs-border);border-radius:7px;padding:12px;background:var(--theme-surface,#f8fafc)}.bs-section.white{background:var(--theme-surface,white)}.bs-section h3{display:flex;align-items:center;gap:6px;margin:0 0 10px;font-size:13px;font-weight:650}.bs-section h3 svg{color:var(--bs-blue)}.bs-details,.bs-amounts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 12px}.bs-details>div,.bs-amounts>div{min-width:0;display:flex;flex-direction:column;gap:4px}.bs-details strong{font-size:12px;overflow-wrap:anywhere;font-weight:600}.bs-dialog small{font-size:11px;color:var(--theme-muted,#64748b)}.bs-amounts{gap:8px}.bs-amounts>div{min-height:64px;border:1px solid var(--bs-border);border-radius:6px;padding:8px;background:var(--theme-surface,#fff);justify-content:center;text-align:right}.bs-amounts strong{font-size:15px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.bs-dialog .blue{color:var(--theme-link,#0866dc)}.bs-dialog .green{color:var(--theme-success,#15803d)}.bs-dialog .amber{color:var(--theme-warning,#b45309)}.bs-current{display:flex;align-items:center;gap:8px;flex-wrap:wrap;border:1px solid var(--theme-border,#fde68a);background:var(--theme-warning-soft,#fffbeb);border-radius:6px;padding:8px 10px;color:var(--theme-warning,#92400e);font-size:12px}.bs-current a{margin-left:auto}.bs-fields>div{min-width:0}.bs-fields label{margin-bottom:5px}.bs-field-card{height:100px;display:flex;flex-direction:column;justify-content:center;gap:6px;padding:8px;border:1px solid var(--bs-border);border-radius:6px;background:var(--theme-surface,#f8fafc)}.bs-field-card.upload{align-items:center;text-align:center}.bs-field-card small span{display:flex;align-items:center;gap:4px}.bs-file{display:flex;align-items:center;gap:5px;max-width:100%;font-size:11px}.bs-file span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bs-dialog .bs-error{color:var(--theme-danger,#dc2626);display:block}.bs-modal-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 16px;border-top:1px solid var(--bs-border);background:var(--theme-surface,white);flex:none}.bs-modal-footer>div{display:flex;gap:8px}.bs-spin{animation:bs-spin 1s linear infinite}@keyframes bs-spin{to{transform:rotate(360deg)}}@media(max-width:550px){.bs-details,.bs-amounts{grid-template-columns:repeat(2,minmax(0,1fr))}.bs-fields{grid-template-columns:1fr}.bs-search{width:100%}.bs-tools{margin-left:0}.bs-filter{right:auto;left:0}.bs-modal-footer{flex-wrap:wrap}}
`;
export default function BillStatus() {
	const { user } = useAuth();
	const [allData, setAllData] = useState<StoreInRecord[]>([]);
	const [tableData, setTableData] = useState<RecieveItemsData[]>([]);
	const [selectedIndent, setSelectedIndent] = useState<RecieveItemsData | null>(
		null,
	);
	const [openDialog, setOpenDialog] = useState(false);
	const [dataLoading, setDataLoading] = useState(false);
	const [query, setQuery] = useState("");
	const [filters, setFilters] = useState<Record<string, string>>({});
	const [from, setFrom] = useState("");
	const [to, setTo] = useState("");
	const [filterOpen, setFilterOpen] = useState(false);
	const [scrollTop, setScrollTop] = useState(0);
	const filterRef = useRef<HTMLDivElement>(null);
	const tableRef = useRef<HTMLDivElement>(null);
	const uploadRef = useRef<HTMLInputElement>(null);
	const fetchAllData = async () => {
		setDataLoading(true);
		try {
			const records = await fetchStoreInRecords();
			setAllData(records);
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
		const filteredByFirm = allData.filter(
			(item) =>
				(user.firmNameMatch || "").toLowerCase() === "all" ||
				item.firmNameMatch === user.firmNameMatch,
		);

		setTableData(
			filteredByFirm
				.filter((i) => i.planned11 !== "" && i.actual11 === "")
				.map((i) => ({
					liftNumber: i.liftNumber || "",
					indentNo: i.indentNo || "",
					billNo: String(i.billNo ?? "") || "",
					vendorName: i.vendorName || "",
					productName: i.productName || "",
					qty: i.qty || 0,
					typeOfBill: i.typeOfBill || "",
					billAmount: i.billAmount || 0,
					paymentType: i.paymentType || "",
					advanceAmountIfAny: String(i.advanceAmountIfAny ?? "") || "",
					photoOfBill: i.photoOfBill || "",
					transportationInclude: i.transportationInclude || "",
					transporterName: i.transporterName || "",
					amount: i.amount || 0,
					poDate: i.poDate || "",
					plannedDate: i.planned11 || "",
					poNumber: i.poNumber || "",
					vendor: i.vendor || "",
					indentNumber: i.indentNumber || "",
					product: i.product || "",
					uom: i.uom || "",
					quantity: i.qty || 0, // Using qty from mapping
					poCopy: i.poCopy || "",
					billStatus: i.billStatus || "",
					leadTimeToLiftMaterial: i.leadTimeToLiftMaterial || 0,
					discountAmount: i.discountAmount || 0,
					firmNameMatch: i.firmNameMatch || "",
				})),
		);
	}, [allData, user.firmNameMatch]);

	const schema = z.object({
		status: z.enum(["ok"]),
		billImageStatus: z
			.instanceof(File)
			.optional()
			.refine((file) => {
				if (!file) return true; // Optional field
				const allowedTypes = [
					"image/jpeg",
					"image/jpg",
					"image/png",
					"image/gif",
					"image/webp",
					"application/pdf",
				];
				return allowedTypes.includes(file.type);
			}, "File must be an image (JPEG, PNG, GIF, WebP) or PDF")
			.refine((file) => {
				if (!file) return true;
				return file.size <= 5 * 1024 * 1024; // 5MB max
			}, "File size should be less than 5MB"),
	});

	const form = useForm({
		resolver: zodResolver(schema),
		defaultValues: {
			status: undefined,
			billImageStatus: undefined,
		},
	});

	const busy = form.formState.isSubmitting;
	const status = form.watch("status");
	const file = form.watch("billImageStatus");
	const options = useMemo(
		() =>
			Object.fromEntries(
				filterFields.map(([k]) => [
					k,
					Array.from(
						new Set(tableData.map((r) => text(r[k])).filter(Boolean)),
					).sort((a, b) => a.localeCompare(b)),
				]),
			),
		[tableData],
	);
	const rows = useMemo(() => {
		const q = query.trim().toLowerCase();
		return tableData.filter((r) => {
			if (q && !searchFields.some((k) => text(r[k]).toLowerCase().includes(q)))
				return false;
			if (
				!filterFields.every(([k]) => !filters[k] || text(r[k]) === filters[k])
			)
				return false;
			if (from || to) {
				const d = dateKey(r.plannedDate);
				if (!d || (from && d < from) || (to && d > to)) return false;
			}
			return true;
		});
	}, [tableData, query, filters, from, to]);
	const filterCount =
		Object.values(filters).filter(Boolean).length +
		Number(!!from) +
		Number(!!to);
	const total = useMemo(
		() =>
			rows.reduce(
				(sum, r) =>
					sum + (Number(String(r.billAmount).replace(/[,₹]/g, "")) || 0),
				0,
			),
		[rows],
	);
	useEffect(() => {
		setScrollTop(0);
		if (tableRef.current) tableRef.current.scrollTop = 0;
	}, [rows]);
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
	useEffect(() => {
		if (!openDialog) {
			form.reset({ status: undefined, billImageStatus: undefined });
		}
	}, [openDialog, form]);
	const start = Math.max(
		0,
		Math.min(rows.length, Math.floor(scrollTop / 30) - 5),
	);
	const end = Math.min(rows.length, start + 21);
	const colCount = columns.length + (user.receiveItemView ? 1 : 0);
	const clearFilters = () => {
		setFilters({});
		setFrom("");
		setTo("");
	};
	const openItem = (r: RecieveItemsData) => {
		if (!user.receiveItemView) return;
		form.reset({ status: undefined, billImageStatus: undefined });
		setSelectedIndent(r);
		setOpenDialog(true);
	};
	const download = () => {
		const csv = [
			columns.map((c) => csvCell(c.label)).join(","),
			...rows.map((r) =>
				columns
					.map((c) =>
						csvCell(c.key === "plannedDate" ? displayDate(r[c.key]) : r[c.key]),
					)
					.join(","),
			),
		].join("\r\n");
		const url = URL.createObjectURL(
			new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8;" }),
		);
		const a = document.createElement("a");
		a.href = url;
		a.download = "Bill_Status.csv";
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	};
	async function onSubmit(values: z.infer<typeof schema>) {
		if (!user.receiveItemView || !selectedIndent?.liftNumber) {
			toast.error("No permitted record selected");
			return;
		}
		try {
			console.log("🔄 Starting form submission...");
			console.log("📝 Selected indent:", selectedIndent);
			console.log("📋 Form values:", values);

			let billImageUrl = "";

			// Upload file if provided
			if (values.billImageStatus) {
				console.log("📤 Uploading file...");
				try {
					billImageUrl = await uploadBillCopy(
						values.billImageStatus,
						selectedIndent?.liftNumber || "unknown",
					);
					console.log("✅ File uploaded:", billImageUrl);
					toast.success("Document uploaded successfully");
				} catch (uploadError) {
					console.error("❌ File upload error:", uploadError);
					toast.error("Failed to upload file. Please try again.");
					return;
				}
			}

			const currentDateTime = new Date().toISOString();

			if (!selectedIndent?.liftNumber) {
				toast.error("No record selected");
				return;
			}

			console.log("📤 Updating record");

			await updateStoreInBillStatus(selectedIndent.liftNumber, {
				actual11: currentDateTime,
				billStatusNew: values.status,
				billImageStatus: billImageUrl || "",
			});

			console.log("✅ Update successful");
			toast.success(`Bill status updated for ${selectedIndent?.indentNo}`);
			setOpenDialog(false);

			// Refresh data
			setTimeout(() => {
				fetchAllData();
				console.log("🔄 Data refreshed after update");
			}, 1000);
		} catch (err) {
			console.error("❌ Error in onSubmit:", err);
			toast.error("Failed to update. Please try again.");
		}
	}

	return (
		<div className="bs-page">
			<style>{styles}</style>
			<div className="bs-heading">
				<span className="bs-heading-icon">
					<FileCheck size={24} />
				</span>
				<div>
					<h1>Bill Status</h1>
					<p>Verify bill status and upload supporting documents.</p>
				</div>
			</div>
			<div className="bs-toolbar">
				<div className="bs-search">
					<Search size={15} />
					<input
						aria-label="Search records"
						placeholder="Search..."
						value={query}
						onChange={(e) => setQuery(e.target.value)}
					/>
					{query && (
						<button
							type="button"
							className="bs-icon"
							aria-label="Clear search"
							onClick={() => setQuery("")}
						>
							<X size={14} />
						</button>
					)}
				</div>
				<div className="bs-tools">
					<div className="bs-segment">
						<span>Pending ({tableData.length})</span>
					</div>
					<div className="bs-filter-anchor" ref={filterRef}>
						<button
							className="bs-btn"
							type="button"
							aria-expanded={filterOpen}
							onClick={() => setFilterOpen((v) => !v)}
						>
							<ListFilter size={15} />
							Filter{filterCount > 0 ? ` (${filterCount})` : ""}
						</button>
						{filterOpen && (
							<div className="bs-filter">
								<div className="bs-filter-head">
									<strong>
										<ListFilter size={15} /> Filters
									</strong>
									<button
										type="button"
										className="bs-link"
										onClick={clearFilters}
									>
										<RotateCcw size={13} />
										Clear All
									</button>
									<button
										type="button"
										className="bs-icon"
										aria-label="Close filters"
										onClick={() => setFilterOpen(false)}
									>
										<X size={15} />
									</button>
								</div>
								<div className="bs-filter-grid">
									{filterFields.map(([k, label]) => (
										<label key={k}>
											{label}
											<select
												value={filters[k] || ""}
												onChange={(e) =>
													setFilters((old) => ({ ...old, [k]: e.target.value }))
												}
											>
												<option value="">All</option>
												{(options[k] || []).map((v) => (
													<option key={v} value={v}>
														{v}
													</option>
												))}
											</select>
										</label>
									))}
									<label>
										Planned From
										<input
											type="date"
											value={from}
											max={to || undefined}
											onChange={(e) => setFrom(e.target.value)}
										/>
									</label>
									<label>
										Planned To
										<input
											type="date"
											value={to}
											min={from || undefined}
											onChange={(e) => setTo(e.target.value)}
										/>
									</label>
								</div>
								<button
									type="button"
									className="bs-btn primary"
									onClick={() => setFilterOpen(false)}
								>
									<Check size={15} />
									Done
								</button>
							</div>
						)}
					</div>
					<button type="button" className="bs-btn" onClick={download}>
						<Download size={15} />
						CSV
					</button>
				</div>
			</div>
			<div className="bs-table-box">
				<div
					className="bs-table-scroll"
					ref={tableRef}
					onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
				>
					<table
						className="bs-table"
						style={{
							minWidth: columns.reduce(
								(sum, c) => sum + c.width,
								user.receiveItemView ? 86 : 0,
							),
						}}
					>
						<colgroup>
							{user.receiveItemView && <col style={{ width: 86 }} />}
							{columns.map((c) => (
								<col key={c.key} style={{ width: c.width }} />
							))}
						</colgroup>
						<thead>
							<tr>
								{user.receiveItemView && <th className="bs-sticky">Action</th>}
								{columns.map((c) => (
									<th
										key={c.key}
										className={c.numeric || c.currency ? "num" : ""}
									>
										{c.label}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{dataLoading ? (
								<tr>
									<td colSpan={colCount} className="bs-empty">
										<Loader2 className="bs-spin" size={16} /> Loading records...
									</td>
								</tr>
							) : !rows.length ? (
								<tr>
									<td colSpan={colCount} className="bs-empty">
										No records found
									</td>
								</tr>
							) : (
								<>
									{start > 0 && (
										<tr aria-hidden="true" className="bs-spacer">
											<td colSpan={colCount} style={{ height: start * 30 }} />
										</tr>
									)}
									{rows.slice(start, end).map((r, i) => (
										<tr
											key={`${r.liftNumber}-${r.indentNo}-${start + i}`}
											className={(start + i) % 2 ? "alt" : ""}
										>
											{user.receiveItemView && (
												<td className="bs-sticky">
													<button
														type="button"
														className="bs-action"
														onClick={() => openItem(r)}
													>
														<Pencil size={12} />
														Action
													</button>
												</td>
											)}
											{columns.map((c) => (
												<td
													key={c.key}
													className={c.numeric || c.currency ? "num" : ""}
													title={text(r[c.key])}
												>
													{c.key === "billStatus" ? (
														<BillBadge value={r.billStatus} />
													) : c.key === "photoOfBill" ? (
														r.photoOfBill ? (
															<a
																className="bs-action"
																href={r.photoOfBill}
																target="_blank"
																rel="noopener noreferrer"
															>
																<ExternalLink size={12} />
																View Bill
															</a>
														) : (
															"—"
														)
													) : c.key === "plannedDate" ? (
														displayDate(r.plannedDate)
													) : c.currency ? (
														money(r[c.key])
													) : (
														text(r[c.key]) || "—"
													)}
												</td>
											))}
										</tr>
									))}
									{end < rows.length && (
										<tr aria-hidden="true" className="bs-spacer">
											<td
												colSpan={colCount}
												style={{ height: (rows.length - end) * 30 }}
											/>
										</tr>
									)}
								</>
							)}
						</tbody>
					</table>
				</div>
				<div className="bs-table-footer">
					<span>
						{rows.length} out of {tableData.length} records
					</span>
					<span>
						Total Bill Amount: <strong>{money(total)}</strong>
					</span>
				</div>
			</div>
			<Dialog
				open={openDialog}
				onOpenChange={(v) => {
					if (!busy) setOpenDialog(v);
				}}
			>
				{selectedIndent && (
					<DialogContent
						className="bs-dialog sm:max-w-3xl"
						onEscapeKeyDown={(e) => {
							if (busy) e.preventDefault();
						}}
						onPointerDownOutside={(e) => {
							if (busy) e.preventDefault();
						}}
					>
						<form
							onSubmit={form.handleSubmit(onSubmit, () =>
								toast.error("Please fill all required fields"),
							)}
							className="bs-form"
						>
							<div className="bs-modal-head">
								<span className="bs-heading-icon">
									<FileCheck size={23} />
								</span>
								<div>
									<DialogTitle>Store In — Bill Status</DialogTitle>
									<DialogDescription>
										Update bill status for Indent {selectedIndent.indentNo}
									</DialogDescription>
								</div>
							</div>
							<div className="bs-modal-body">
								<section className="bs-section">
									<h3>
										<Package size={15} />
										Item Details
									</h3>
									<div className="bs-details">
										{[
											["Indent Number", selectedIndent.indentNo],
											["Lift Number", selectedIndent.liftNumber],
											["PO Number", selectedIndent.poNumber],
											["Firm Name", selectedIndent.firmNameMatch],
											["Item Name", selectedIndent.productName],
											["Vendor Name", selectedIndent.vendorName],
											["Ordered Quantity", selectedIndent.quantity],
											["UOM", selectedIndent.uom],
											["Bill Number", selectedIndent.billNo],
											["Type Of Bill", selectedIndent.typeOfBill],
											["Payment Type", selectedIndent.paymentType],
											["Planned Date", displayDate(selectedIndent.plannedDate)],
										].map(([label, value]) => (
											<div key={label}>
												<small>{label}</small>
												<strong>{text(value) || "—"}</strong>
											</div>
										))}
									</div>
								</section>
								<div className="bs-amounts">
									{[
										["Bill Amount", selectedIndent.billAmount, "blue"],
										["Discount Amount", selectedIndent.discountAmount, "green"],
										[
											"Advance Amount",
											selectedIndent.advanceAmountIfAny,
											"amber",
										],
										["Transport Amount", selectedIndent.amount, "neutral"],
									].map(([label, value, tone]) => (
										<div key={label} className={String(tone)}>
											<small>{label}</small>
											<strong>{money(value)}</strong>
										</div>
									))}
								</div>
								<div className="bs-current">
									<Info size={15} />
									Current Bill Status:{" "}
									<BillBadge value={selectedIndent.billStatus} />
									{selectedIndent.photoOfBill && (
										<a
											href={selectedIndent.photoOfBill}
											target="_blank"
											rel="noopener noreferrer"
											className="bs-link"
										>
											<ExternalLink size={13} />
											View Original Bill
										</a>
									)}
								</div>
								<section className="bs-section white">
									<h3>
										<FileCheck size={15} />
										Bill Verification Details
									</h3>
									<div className="bs-fields">
										<div>
											<label htmlFor="bs-status">Status *</label>
											<div className="bs-field-card">
												<select
													id="bs-status"
													disabled={busy}
													value={status || ""}
													onChange={(e) => {
														form.setValue(
															"status",
															e.target.value === "ok" ? "ok" : undefined,
															{ shouldValidate: true },
														);
														if (e.target.value !== "ok")
															form.setValue("billImageStatus", undefined);
													}}
												>
													<option value="">Set status</option>
													<option value="ok">OK</option>
												</select>
												<small>
													{status === "ok" ? (
														<span className="green">
															<Check size={13} />
															Status set to OK
														</span>
													) : (
														"Select bill verification status."
													)}
												</small>
												{form.formState.errors.status && (
													<small className="bs-error">Select status.</small>
												)}
											</div>
										</div>
										{status === "ok" && (
											<div>
												<label htmlFor="bs-upload">Bill Image / Document</label>
												<div className="bs-field-card upload">
													<input
														ref={uploadRef}
														id="bs-upload"
														type="file"
														accept="image/jpeg,image/png,image/gif,image/webp,application/pdf"
														hidden
														disabled={busy}
														onChange={(e) =>
															form.setValue(
																"billImageStatus",
																e.target.files?.[0],
																{ shouldValidate: true },
															)
														}
													/>
													<button
														type="button"
														className="bs-link"
														disabled={busy}
														onClick={() => uploadRef.current?.click()}
													>
														<UploadCloud size={20} />
														{file ? "Change File" : "Choose File"}
													</button>
													{file ? (
														<div className="bs-file">
															<span title={file.name}>{file.name}</span>
															<button
																type="button"
																className="bs-icon"
																disabled={busy}
																aria-label="Remove file"
																onClick={() => {
																	form.setValue("billImageStatus", undefined, {
																		shouldValidate: true,
																	});
																	if (uploadRef.current)
																		uploadRef.current.value = "";
																}}
															>
																<X size={14} />
															</button>
														</div>
													) : (
														<small>JPEG, PNG, GIF, WebP or PDF</small>
													)}
													<small>Maximum 5 MB · Optional</small>
												</div>
												{form.formState.errors.billImageStatus && (
													<small className="bs-error">
														{form.formState.errors.billImageStatus.message}
													</small>
												)}
											</div>
										)}
									</div>
								</section>
							</div>
							<div className="bs-modal-footer">
								<small>
									{selectedIndent.liftNumber} · {selectedIndent.indentNo}
								</small>
								<div>
									<button
										type="button"
										className="bs-btn"
										disabled={busy}
										onClick={() => setOpenDialog(false)}
									>
										<X size={15} />
										Close
									</button>
									<button
										type="submit"
										className="bs-btn primary"
										disabled={busy || status !== "ok"}
									>
										{busy ? (
											<Loader2 size={15} className="bs-spin" />
										) : (
											<Check size={15} />
										)}{" "}
										{busy ? "Saving..." : "Store In"}
									</button>
								</div>
							</div>
						</form>
					</DialogContent>
				)}
			</Dialog>
		</div>
	);
}
