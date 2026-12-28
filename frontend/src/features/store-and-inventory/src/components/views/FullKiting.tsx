import { useRef, useEffect, useState, useMemo } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@/context/AuthContext";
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
import {
	Truck,
	Search,
	SlidersHorizontal,
	Download,
	ExternalLink,
	X,
	Package,
	Upload,
	CheckCircle2,
} from "lucide-react";
// import { toast } from "sonner";
import { toast } from "react-toastify";
import {
	fetchFullkittingRecords,
	updateFullkittingRecord,
	uploadBiltyImage,
	createFreightPaymentEntry,
	type FullkittingRecord,
} from "@/services/fullkittingService";
import { useSheets } from "@/context/SheetsContext";
import { formatDateTime, parseCustomDate } from "@/lib/utils";

type Col = {
	key: keyof FullkittingRecord | "action";
	label: string;
	width: number;
	kind?: "date" | "money" | "link";
};
const common: Col[] = [
	{ key: "timestamp", label: "Timestamp", width: 165, kind: "date" },
	{ key: "indentNumber", label: "Indent Number", width: 115 },
	{ key: "firmNameMatch", label: "Firm Name", width: 100 },
	{ key: "vendorName", label: "Vendor Name", width: 160 },
	{ key: "productName", label: "Product Name", width: 165 },
	{ key: "qty", label: "Qty", width: 65 },
];
const pendingCols: Col[] = [
	{ key: "action", label: "Action", width: 80 },
	...common,
	{ key: "billNo", label: "Bill No.", width: 110 },
	{ key: "planned", label: "Planned Date", width: 165, kind: "date" },
	{ key: "transportingInclude", label: "Transportation Include", width: 150 },
	{ key: "transporterName", label: "Transporter Name", width: 155 },
	{ key: "amount", label: "Amount", width: 110, kind: "money" },
];
const historyCols: Col[] = [
	...common,
	{ key: "actual", label: "Actual Date", width: 165, kind: "date" },
	{ key: "vehicleNumber", label: "Vehicle Number", width: 140 },
	{ key: "biltyNumber", label: "Bilty Number", width: 130 },
	{ key: "amount1", label: "Freight Amount", width: 125, kind: "money" },
	{ key: "biltyImage", label: "Bilty Image", width: 100, kind: "link" },
];
const baseFilters = [
	{ key: "firmNameMatch", label: "Firm Name" },
	{ key: "vendorName", label: "Vendor Name" },
	{ key: "productName", label: "Product Name" },
] as const;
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

const styles = `
.fk-page,.fk-dialog{color:var(--theme-text,#10243e);font-size:12px;box-sizing:border-box;--fk-border:var(--theme-border,#d5e3f5);--fk-blue:#0866dc;}
.fk-page *, .fk-dialog *{box-sizing:border-box;}
.fk-page{display:flex;flex-direction:column;gap:12px;padding:12px;background:var(--theme-wash,#eff6ff);min-width:0;width:100%;overflow:visible;}
.fk-heading{display:flex!important;align-items:center;gap:12px;min-height:76px;padding:12px 16px;background:var(--theme-surface,#fff);border:1px solid var(--fk-border);border-radius:10px;width:100%;}
.fk-icon{width:42px;height:42px;flex:0 0 42px;display:flex;align-items:center;justify-content:center;background:var(--theme-wash,#dbeafe);color:var(--fk-blue);border-radius:9px;}
.fk-heading h2{font-size:20px;font-weight:650;margin:0;line-height:1.3;color:var(--theme-text,#10243e);}.fk-heading p{font-size:12px;margin:3px 0 0;color:var(--theme-muted,#64748b);}
.fk-toolbar{position:relative;z-index:20;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;overflow:visible;}
.fk-tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-left:auto;}
.fk-page button,.fk-dialog button:not([aria-label="Close"]),.fk-small{display:inline-flex;align-items:center;justify-content:center;gap:5px;border:1px solid var(--fk-border);border-radius:6px;background:var(--theme-surface,#fff);color:var(--theme-text,#10243e);font-size:12px;font-weight:500;height:30px;padding:0 10px;white-space:nowrap;cursor:pointer;box-shadow:none;text-decoration:none;}
.fk-page button:hover,.fk-dialog button:hover,.fk-small:hover{background:var(--theme-wash,#e8f2ff);color:var(--theme-text,#10243e);}.fk-page button.fk-active,.fk-dialog button.fk-active{background:#0866dc;color:#fff;border-color:#0866dc;}.fk-page button.fk-active:hover,.fk-dialog button.fk-active:hover{background:#0754b5;color:#fff;}.fk-dialog button:disabled{opacity:.5;cursor:not-allowed;}
.fk-search{display:flex;align-items:center;gap:8px;width:210px;height:30px;border:1px solid var(--fk-border);border-radius:6px;background:var(--theme-surface,#fff);padding:0 9px;color:var(--fk-blue);}
.fk-page .fk-search input{appearance:none!important;display:block!important;width:100%!important;min-width:0!important;height:26px!important;border:0!important;border-radius:0!important;outline:0!important;box-shadow:none!important;background:transparent!important;padding:0!important;margin:0!important;color:var(--theme-text,#10243e)!important;font-size:12px!important;}
.fk-search:focus-within{border-color:#0866dc;}.fk-filter-anchor{position:relative;}.fk-filter{position:absolute;right:0;top:calc(100% + 5px);z-index:100;width:340px;max-width:calc(100vw - 24px);background:var(--theme-surface,#fff);border:1px solid var(--fk-border);border-radius:9px;padding:12px;box-shadow:0 8px 24px #10243e20;}
.fk-filter-head{display:flex;align-items:center;gap:6px;margin-bottom:10px;}.fk-filter-head strong{margin-right:auto;}.fk-filter-head button{border:0;height:24px;padding:0 4px;color:var(--fk-blue);}.fk-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}.fk-grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}.fk-filter label{display:block;min-width:0;font-size:11px;color:var(--theme-text,#475569);}.fk-filter select,.fk-filter input,.fk-dialog .fk-control{display:block;width:100%;min-width:0;height:30px;padding:0 7px;background:var(--theme-surface,white);color:var(--theme-text,#10243e);border:1px solid var(--fk-border);border-radius:6px;box-shadow:none;font-size:12px;}.fk-filter label select,.fk-filter label input{margin-top:4px;}.fk-done{width:100%;margin-top:10px;}
.fk-table-card{background:var(--theme-surface,white);border:1px solid var(--fk-border);border-radius:8px;overflow:hidden;position:relative;z-index:0;}.fk-viewport{overflow:auto;width:100%;}.fk-page table{border-collapse:separate;border-spacing:0;table-layout:fixed;width:100%;font-size:12px;}.fk-page th,.fk-page td{padding:0 6px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.2;border:0!important;}.fk-page th{position:sticky;top:0;z-index:2;height:32px;background:var(--theme-table-head,#eaf2fc);font-size:12px;font-weight:600;color:var(--theme-text,#475569);}.fk-page tbody tr{height:30px;background:var(--theme-surface,white);}.fk-page tbody tr.fk-alt{background:var(--theme-surface,#f8fafc);}.fk-page tbody td{height:30px;box-shadow:inset 0 1px #e2e8f0;}.fk-page tbody tr:hover{background:var(--theme-table-head,#e8f2ff);}.fk-page .fk-sticky{position:sticky;left:0;z-index:1;background:inherit;}.fk-page th.fk-sticky{z-index:3;background:var(--theme-table-head,#eaf2fc);}.fk-page .fk-small{height:24px;padding:0 7px;color:var(--theme-link,#0866dc);background:var(--theme-table-head,#eff6ff);}.fk-page .fk-spacer,.fk-page .fk-spacer td{padding:0!important;border:0!important;box-shadow:none!important;}.fk-page td.fk-empty{height:95px;text-align:center;color:var(--theme-muted,#64748b);box-shadow:none;}.fk-footer{display:flex;justify-content:space-between;gap:8px;border-top:1px solid var(--fk-border);padding:8px 10px;color:var(--theme-muted,#64748b);}.fk-footer strong,.fk-money{color:var(--theme-link,#0866dc);}.fk-good{color:var(--theme-success,#15803d);background:var(--theme-success-soft,#dcfce7);padding:3px 7px;border-radius:4px;}.fk-muted{color:var(--theme-muted,#64748b);}
.fk-dialog{background:var(--theme-surface,white)!important;border:1px solid var(--theme-border,#d5e3f5)!important;border-radius:12px!important;}.fk-popup-head{display:flex;gap:10px;align-items:center;padding-bottom:10px;border-bottom:1px solid var(--fk-border);}.fk-popup-head h2{font-size:18px;}.fk-form{display:flex;flex-direction:column;gap:12px;}.fk-form section,.fk-record{border:1px solid var(--fk-border);border-radius:8px;padding:10px;}.fk-record{background:var(--theme-surface,#f8fafc);}.fk-form h3{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;margin:0 0 10px;color:var(--theme-text,#10243e);}.fk-form h3 svg{color:var(--theme-link,#0866dc);}.fk-record span,.fk-record strong{display:block;overflow-wrap:anywhere;}.fk-record span{font-size:11px;color:var(--theme-muted,#64748b);margin-bottom:3px;}.fk-record strong{font-size:12px;font-weight:600;}.fk-dialog .fk-control{height:32px;}.fk-dialog .fk-textarea{height:54px;padding:7px;resize:vertical;}.fk-total{display:flex;justify-content:space-between;align-items:center;background:var(--theme-surface,#f8fafc);border:1px solid var(--fk-border);border-radius:6px;padding:8px;margin-top:10px;}.fk-total strong,.fk-popup-footer strong{color:var(--theme-link,#0866dc);font-size:16px;}.fk-upload{display:flex;align-items:center;gap:10px;padding:10px;background:var(--theme-surface,#f8fafc);border:1px dashed var(--theme-border,#bfdbfe);border-radius:8px;color:var(--theme-link,#0866dc);}.fk-upload div{min-width:0;flex:1;}.fk-upload input{display:block;max-width:100%;font-size:12px;margin-top:5px;}.fk-upload img{width:65px;height:50px;object-fit:contain;}.fk-popup-footer{position:sticky;bottom:-16px;display:flex;align-items:center;gap:8px;background:var(--theme-surface,white);border-top:1px solid var(--fk-border);padding:10px 0;z-index:4;}.fk-popup-footer div{margin-right:auto;}.fk-popup-footer small,.fk-popup-footer strong{display:block;}.fk-popup-footer small{color:var(--theme-muted,#64748b);font-size:11px;}
@media(max-width:600px){.fk-grid3{grid-template-columns:repeat(2,minmax(0,1fr));}.fk-toolbar{align-items:flex-start;}.fk-tools{margin-left:0;}.fk-filter{right:-50px;}.fk-footer{flex-wrap:wrap;}}
`;
export default function FullKiting() {
	const { user } = useAuth();
	const { storeInSheet, updateAll } = useSheets();
	const [pendingData, setPendingData] = useState<FullkittingRecord[]>([]);
	const [historyData, setHistoryData] = useState<FullkittingRecord[]>([]);
	const [selectedIndent, setSelectedIndent] =
		useState<FullkittingRecord | null>(null);
	const [openDialog, setOpenDialog] = useState(false);
	const [dataLoading, setDataLoading] = useState(true);
	const [isSubmitting, setIsSubmitting] = useState(false);

	const fetchData = async () => {
		try {
			setDataLoading(true);
			const data = await fetchFullkittingRecords();

			// Filter by firm name match
			const filteredData = data.filter(
				(item) =>
					user.firmNameMatch?.toLowerCase() === "all" ||
					item.firmNameMatch === user.firmNameMatch,
			);

			// Pending: has planned but no actual
			setPendingData(filteredData.filter((i) => i.planned && !i.actual));

			// History: has both planned and actual
			setHistoryData(filteredData.filter((i) => i.planned && i.actual));
		} catch (error) {
			console.error("Error fetching fullkitting data:", error);
			toast.error("Failed to fetch data");
		} finally {
			setDataLoading(false);
		}
	};

	useEffect(() => {
		fetchData();
	}, [user.firmNameMatch]);

	const schema = z.object({
		vehicleNumber: z.string().min(1, "Vehicle Number is required"),
		from: z.string().min(1, "From is required"),
		to: z.string().min(1, "To is required"),
		materialLoadDetails: z.string().optional(),
		biltyNumber: z.string().min(1, "Bilty Number is required"),
		rateType: z.enum(["Fixed", "Per MT"], {
			required_error: "Rate Type is required",
		}),
		amount: z
			.string()
			.trim()
			.min(1, "Amount is required")
			.refine(
				(v) => Number.isFinite(Number(v)) && Number(v) >= 0,
				"Enter a valid non-negative amount",
			),
		biltyImage: z.instanceof(File).optional(),
	});

	const form = useForm({
		resolver: zodResolver(schema),
		defaultValues: {
			vehicleNumber: "",
			from: "",
			to: "",
			materialLoadDetails: "",
			biltyNumber: "",
			rateType: undefined as unknown as "Fixed" | "Per MT",
			amount: "",
			biltyImage: undefined,
		},
	});

	useEffect(() => {
		if (openDialog && selectedIndent) {
			form.reset({
				vehicleNumber: "",
				from: "",
				to: "",
				materialLoadDetails: "",
				biltyNumber: "",
				rateType: undefined,
				amount: selectedIndent.amount?.toString() || "",
				biltyImage: undefined,
			});
		} else if (!openDialog) {
			form.reset({
				vehicleNumber: "",
				from: "",
				to: "",
				materialLoadDetails: "",
				biltyNumber: "",
				rateType: undefined,
				amount: "",
				biltyImage: undefined,
			});
		}
	}, [openDialog, selectedIndent, form]);
	// Actually form.reset is stable.

	async function onSubmit(values: z.infer<typeof schema>) {
		if (!selectedIndent || isSubmitting) return;

		try {
			setIsSubmitting(true);
			const currentDateTime = new Date().toISOString();

			let biltyImageUrl = "";
			if (values.biltyImage) {
				biltyImageUrl = await uploadBiltyImage(
					values.biltyImage,
					selectedIndent.indentNumber,
				);
			}

			await updateFullkittingRecord(selectedIndent.indentNumber, {
				actual: currentDateTime,
				status: "Yes",
				vehicleNumber: values.vehicleNumber,
				from: values.from,
				to: values.to,
				materialLoadDetails: values.materialLoadDetails,
				biltyNumber: values.biltyNumber,
				rateType: values.rateType,
				amount1: Number(values.amount),
				biltyImage: biltyImageUrl,
			});

			// Create freight payment entry in payments table
			try {
				const linkedStoreIn = (storeInSheet || []).find(
					(s) => s.indentNo === selectedIndent.indentNumber,
				);
				const poNumber = linkedStoreIn?.poNumber || "";

				await createFreightPaymentEntry({
					indentNumber: selectedIndent.indentNumber,
					transporterName: selectedIndent.transporterName || "",
					poNumber: poNumber,
					freightAmount: Number(values.amount),
					biltyImage: biltyImageUrl,
					productName: selectedIndent.productName || "",
					firmNameMatch: selectedIndent.firmNameMatch || "",
					biltyNumber: values.biltyNumber,
					vehicleNumber: values.vehicleNumber,
				});
			} catch (payError) {
				console.error("Failed to create freight payment entry:", payError);
			}

			toast.success(`Updated fullkitting for ${selectedIndent.indentNumber}`);
			setOpenDialog(false);
			fetchData();
			updateAll();
		} catch (error) {
			console.error("Error updating fullkitting:", error);
			toast.error("Failed to update fullkitting");
		} finally {
			setIsSubmitting(false);
		}
	}

	function onError(e: any) {
		console.log(e);
		toast.error("Please fill all required fields");
	}

	const [tab, setTab] = useState<"pending" | "history">("pending");
	const [search, setSearch] = useState("");
	const [filters, setFilters] = useState<Record<string, string>>({});
	const [fromDate, setFromDate] = useState("");
	const [toDate, setToDate] = useState("");
	const [filterOpen, setFilterOpen] = useState(false);
	const [scrollTop, setScrollTop] = useState(0);
	const filterRef = useRef<HTMLDivElement>(null);
	const viewport = useRef<HTMLDivElement>(null);
	const file = form.watch("biltyImage");
	const [preview, setPreview] = useState("");
	useEffect(() => {
		if (!file) {
			setPreview("");
			return;
		}
		const url = URL.createObjectURL(file);
		setPreview(url);
		return () => URL.revokeObjectURL(url);
	}, [file]);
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
	const source = tab === "pending" ? pendingData : historyData;
	const cols = tab === "pending" ? pendingCols : historyCols;
	const fields = useMemo(
		() => [
			...baseFilters,
			...(tab === "pending"
				? ([
						{ key: "transporterName", label: "Transporter" },
						{ key: "billNo", label: "Bill No." },
						{ key: "transportingInclude", label: "Trans. Include" },
					] as const)
				: ([
						{ key: "vehicleNumber", label: "Vehicle Number" },
						{ key: "biltyNumber", label: "Bilty Number" },
						{ key: "transporterName", label: "Transporter" },
					] as const)),
		],
		[tab],
	);
	const options = useMemo(
		() =>
			fields.map((f) => ({
				...f,
				values: Array.from(
					new Set(source.map((r) => String(r[f.key] ?? "")).filter(Boolean)),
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
					r.indentNumber,
					r.productName,
					r.vendorName,
					r.firmNameMatch,
					r.vehicleNumber,
					r.biltyNumber,
					r.billNo,
					r.transporterName,
				].some((v) =>
					String(v ?? "")
						.toLowerCase()
						.includes(q),
				)
			)
				return false;
			if (
				fields.some(
					(f) => filters[f.key] && String(r[f.key] ?? "") !== filters[f.key],
				)
			)
				return false;
			const d = dateKey(tab === "pending" ? r.planned : r.actual);
			return (
				(!fromDate || (d && d >= fromDate)) && (!toDate || (d && d <= toDate))
			);
		});
	}, [source, search, filters, fields, fromDate, toDate, tab]);
	useEffect(() => {
		setScrollTop(0);
		if (viewport.current) viewport.current.scrollTop = 0;
	}, [rows]);
	const first = Math.max(0, Math.floor(scrollTop / 30) - 3);
	const last = Math.min(rows.length, first + 16);
	const total = useMemo(
		() =>
			rows.reduce(
				(sum, r) =>
					sum + (Number(tab === "pending" ? r.amount : r.amount1) || 0),
				0,
			),
		[rows, tab],
	);
	const changeTab = (t: "pending" | "history") => {
		setTab(t);
		setFilters({});
		setFromDate("");
		setToDate("");
		setFilterOpen(false);
	};
	const clear = () => {
		setFilters({});
		setFromDate("");
		setToDate("");
	};
	const exportCsv = () => {
		const c = cols.filter((x) => x.key !== "action");
		const csv = [
			c.map((x) => csvCell(x.label)).join(","),
			...rows.map((r) =>
				c
					.map((x) => {
						const v = r[x.key as keyof FullkittingRecord];
						return csvCell(x.kind === "date" ? dateText(v) : v);
					})
					.join(","),
			),
		].join("\r\n");
		const url = URL.createObjectURL(
			new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
		);
		const a = document.createElement("a");
		a.href = url;
		a.download = `full-kitting-${tab}.csv`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	};
	const amount = form.watch("amount");
	const rate = form.watch("rateType");
	const activeCount =
		Object.values(filters).filter(Boolean).length +
		Number(!!fromDate) +
		Number(!!toDate);
	const renderCell = (r: FullkittingRecord, c: Col) => {
		if (c.key === "action")
			return (
				<button
					type="button"
					className="fk-small"
					onClick={() => {
						setSelectedIndent(r);
						setOpenDialog(true);
					}}
				>
					Update
				</button>
			);
		const v = r[c.key];
		if (c.kind === "link")
			return v ? (
				<a
					className="fk-small"
					href={String(v)}
					target="_blank"
					rel="noopener noreferrer"
				>
					<ExternalLink size={12} /> View
				</a>
			) : (
				"-"
			);
		if (c.kind === "date") return dateText(v);
		if (c.kind === "money") return money(v);
		if (c.key === "transportingInclude")
			return (
				<span className={v === "Yes" ? "fk-good" : "fk-muted"}>
					{String(v || "-")}
				</span>
			);
		return String(v ?? "-") || "-";
	};
	const inputFields = [
		{
			name: "vehicleNumber",
			label: "Vehicle Number",
			placeholder: "Enter vehicle number",
		},
		{
			name: "biltyNumber",
			label: "Bilty Number",
			placeholder: "Enter bilty number",
		},
		{ name: "from", label: "From", placeholder: "Enter source location" },
		{ name: "to", label: "To", placeholder: "Enter destination location" },
	] as const;
	return (
		<>
			<style>{styles}</style>
			<div className="fk-page">
				<div className="fk-heading">
					<div className="fk-icon">
						<Truck size={25} />
					</div>
					<div>
						<h2>Full Kitting</h2>
						<p>Manage transportation, bilty and freight payment details.</p>
					</div>
				</div>
				<div className="fk-toolbar">
					<div className="fk-search">
						<Search size={16} />
						<input
							aria-label="Search full kitting"
							value={search}
							onChange={(e) => setSearch(e.target.value)}
							placeholder="Search..."
						/>
					</div>
					<div className="fk-tools">
						<button
							type="button"
							className={tab === "pending" ? "fk-active" : ""}
							onClick={() => changeTab("pending")}
						>
							Pending ({pendingData.length})
						</button>
						<button
							type="button"
							className={tab === "history" ? "fk-active" : ""}
							onClick={() => changeTab("history")}
						>
							History ({historyData.length})
						</button>
						<div className="fk-filter-anchor" ref={filterRef}>
							<button
								type="button"
								aria-expanded={filterOpen}
								onClick={() => setFilterOpen((v) => !v)}
							>
								<SlidersHorizontal size={14} /> Filter
								{activeCount ? ` (${activeCount})` : ""}
							</button>
							{filterOpen && (
								<div className="fk-filter">
									<div className="fk-filter-head">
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
									<div className="fk-grid2">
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
											{tab === "pending" ? "Planned" : "Actual"} From
											<input
												type="date"
												value={fromDate}
												onChange={(e) => setFromDate(e.target.value)}
											/>
										</label>
										<label>
											{tab === "pending" ? "Planned" : "Actual"} To
											<input
												type="date"
												value={toDate}
												onChange={(e) => setToDate(e.target.value)}
											/>
										</label>
									</div>
									<button
										className="fk-active fk-done"
										type="button"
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
				<div className="fk-table-card">
					<div
						ref={viewport}
						className="fk-viewport"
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
											className={c.key === "action" ? "fk-sticky" : ""}
										>
											{c.label}
										</th>
									))}
								</tr>
							</thead>
							<tbody>
								{dataLoading ? (
									<tr>
										<td colSpan={cols.length} className="fk-empty">
											Loading records...
										</td>
									</tr>
								) : !rows.length ? (
									<tr>
										<td colSpan={cols.length} className="fk-empty">
											No records found
										</td>
									</tr>
								) : (
									<>
										{first > 0 && (
											<tr aria-hidden="true" className="fk-spacer">
												<td
													colSpan={cols.length}
													style={{ height: first * 30 }}
												/>
											</tr>
										)}
										{rows.slice(first, last).map((r, i) => (
											<tr
												key={`${first + i}-${r.indentNumber}`}
												className={(first + i) % 2 ? "fk-alt" : ""}
											>
												{cols.map((c) => (
													<td
														key={c.key}
														className={
															c.key === "action"
																? "fk-sticky"
																: c.kind === "money"
																	? "fk-money"
																	: ""
														}
														title={
															c.key === "action" || c.kind === "link"
																? undefined
																: String(r[c.key] ?? "")
														}
													>
														{renderCell(r, c)}
													</td>
												))}
											</tr>
										))}
										{last < rows.length && (
											<tr aria-hidden="true" className="fk-spacer">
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
					<div className="fk-footer">
						<span>
							{rows.length} out of {source.length} records
						</span>
						<span>
							Total {tab === "pending" ? "Amount" : "Freight Amount"}:{" "}
							<strong>{money(total)}</strong>
						</span>
					</div>
				</div>
			</div>
			<Dialog
				open={openDialog}
				onOpenChange={(open) => {
					if (!isSubmitting) {
						setOpenDialog(open);
						if (!open) setSelectedIndent(null);
					}
				}}
			>
				{selectedIndent && (
					<DialogContent
						className="fk-dialog"
						style={{
							width: "min(760px, calc(100vw - 24px))",
							maxWidth: 760,
							maxHeight: "90vh",
							overflowY: "auto",
							padding: 16,
						}}
					>
						<div className="fk-popup-head">
							<div className="fk-icon">
								<Truck size={24} />
							</div>
							<div>
								<DialogTitle>Update Full Kitting</DialogTitle>
								<DialogDescription>
									Update details for Indent: {selectedIndent.indentNumber}
								</DialogDescription>
							</div>
						</div>
						<Form {...form}>
							<form
								className="fk-form"
								onSubmit={form.handleSubmit(onSubmit, onError)}
							>
								<div className="fk-record">
									<h3>
										<Package size={15} /> Record Information
									</h3>
									<div className="fk-grid3">
										{[
											["Indent Number", selectedIndent.indentNumber],
											["Firm Name", selectedIndent.firmNameMatch],
											["Vendor Name", selectedIndent.vendorName],
											["Product Name", selectedIndent.productName],
											["Quantity", selectedIndent.qty],
											["Bill Number", selectedIndent.billNo],
											["Transporter", selectedIndent.transporterName],
											[
												"Transportation Include",
												selectedIndent.transportingInclude,
											],
											["Previous Amount", money(selectedIndent.amount)],
										].map(([k, v]) => (
											<div key={String(k)}>
												<span>{k}</span>
												<strong>{String(v ?? "-")}</strong>
											</div>
										))}
									</div>
								</div>
								<section>
									<h3>
										<Truck size={15} /> Vehicle &amp; Bilty Details
									</h3>
									<div className="fk-grid2">
										{inputFields.map((f) => (
											<FormField
												key={f.name}
												control={form.control}
												name={f.name}
												render={({ field }) => (
													<FormItem>
														<FormLabel>{f.label} *</FormLabel>
														<FormControl>
															<input
																className="fk-control"
																placeholder={f.placeholder}
																{...field}
															/>
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>
										))}
									</div>
								</section>
								<section>
									<h3>Freight Details</h3>
									<div className="fk-grid2">
										<FormField
											control={form.control}
											name="rateType"
											render={({ field }) => (
												<FormItem>
													<FormLabel>Rate Type *</FormLabel>
													<FormControl>
														<select
															className="fk-control"
															value={field.value || ""}
															onChange={field.onChange}
															onBlur={field.onBlur}
															ref={field.ref}
														>
															<option value="">Select Rate Type</option>
															<option value="Fixed">Fixed</option>
															<option value="Per MT">Per MT</option>
														</select>
													</FormControl>
													<FormMessage />
												</FormItem>
											)}
										/>
										<FormField
											control={form.control}
											name="amount"
											render={({ field }) => (
												<FormItem>
													<FormLabel>Freight Amount (₹) *</FormLabel>
													<FormControl>
														<input
															className="fk-control"
															type="number"
															min="0"
															step="any"
															{...field}
														/>
													</FormControl>
													<FormMessage />
												</FormItem>
											)}
										/>
									</div>
									<div className="fk-total">
										<span>Freight Amount {rate ? `· ${rate}` : ""}</span>
										<strong>{money(amount)}</strong>
									</div>
								</section>
								<FormField
									control={form.control}
									name="materialLoadDetails"
									render={({ field }) => (
										<FormItem>
											<FormLabel>Material Load Details</FormLabel>
											<FormControl>
												<textarea
													className="fk-control fk-textarea"
													rows={2}
													placeholder="Enter material load details..."
													{...field}
												/>
											</FormControl>
											<FormMessage />
										</FormItem>
									)}
								/>
								<FormField
									control={form.control}
									name="biltyImage"
									render={({ field: { value, onChange, ...rest } }) => (
										<FormItem>
											<FormLabel>Bilty Image (Optional)</FormLabel>
											<FormControl>
												<div className="fk-upload">
													<Upload size={22} />
													<div>
														<strong>Upload Bilty Image</strong>
														<input
															{...rest}
															type="file"
															accept="image/*"
															onChange={(e) => onChange(e.target.files?.[0])}
														/>
													</div>
													{preview && (
														<img src={preview} alt="Selected bilty preview" />
													)}
												</div>
											</FormControl>
											<FormMessage />
										</FormItem>
									)}
								/>
								<div className="fk-popup-footer">
									<div>
										<small>Total Freight Amount</small>
										<strong>{money(amount)}</strong>
									</div>
									<button
										type="button"
										disabled={isSubmitting}
										onClick={() => {
											setOpenDialog(false);
											setSelectedIndent(null);
										}}
									>
										Cancel
									</button>
									<button
										type="submit"
										className="fk-active"
										disabled={isSubmitting}
									>
										<CheckCircle2 size={15} />
										{isSubmitting ? "Submitting..." : "Submit"}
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
