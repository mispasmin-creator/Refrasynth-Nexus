import { permissionColumns } from "@/components/ui/permission-columns";
import type { ColumnDef, Row } from "@tanstack/react-table";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "../ui/dialog";
import { useEffect, useState, useRef } from "react";
import DataTable from "../element/DataTable";
import { Button } from "../ui/button";
import { Form } from "../ui/form";
import { z } from "zod";
import { type SubmitHandler, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
// import { toast } from "sonner";
import { toast } from "react-toastify";
import { PuffLoader as Loader } from "react-spinners";
import {
	Users,
	Search,
	ListFilter,
	Download,
	ChevronDown,
	ChevronUp,
	Plus,
	GripVertical,
	CheckCircle,
	RotateCcw,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { canStoreAct, useAuth } from "@/context/AuthContext";
import Heading from "../element/Heading";
import { formatDate, formatDateTime } from "@/lib/utils";
import { Input } from "../ui/input";
import { supabase, supabaseEnabled } from "@/lib/supabase";

interface RateApprovalData {
	id: number;
	indentNo: string;
	indenter: string;
	department: string;
	product: string;
	comparisonSheet: string;
	vendors: [
		string,
		string,
		string,
		string,
		string,
		string,
		string,
		string,
		string,
		string,
		string,
		string,
	][];
	date: string;
	firmNameMatch?: string;
	plannedDate: string;
	quantity: number;
	uom: string;
	areaOfUse: string;
}

interface HistoryData {
	id: number;
	indentNo: string;
	indenter: string;
	firmNameMatch: string;
	department: string;
	product: string;
	vendors: [
		string,
		string,
		string,
		string,
		string,
		string,
		string,
		string,
		string,
		string,
		string,
		string,
	][];
	date: string;
	quantity: number;
	uom: string;
	areaOfUse: string;
}

const technicalApprovalSchema = z
	.object({
		ranks: z.record(z.string()),
	})
	.refine(
		(data) => {
			return Object.values(data.ranks).some((val) => val !== "");
		},
		{
			message: "At least one rank must be assigned",
			path: ["ranks"],
		},
	);
type TechnicalApprovalValues = z.infer<typeof technicalApprovalSchema>;

const historyUpdateSchema = z
	.object({
		ranks: z.record(z.string()),
	})
	.refine(
		(data) => {
			return Object.values(data.ranks).some((val) => val !== "");
		},
		{
			message: "At least one rank must be assigned",
			path: ["ranks"],
		},
	);
type HistoryUpdateValues = z.infer<typeof historyUpdateSchema>;

const technicalStyles = `
#root .tech-page {padding:12px 24px;min-width:0;width:100%;box-sizing:border-box;}
#root .tech-layout {display:flex;flex-direction:column;gap:12px;min-width:0;width:100%;}
#root .tech-heading, #root .tech-table-panel {margin:0!important;padding:0!important;min-width:0;width:100%;}
#root .tech-heading>div>div:first-child {min-height:76px;padding:12px 16px;}
#root .tech-table-panel>div {padding:0!important;gap:8px;min-width:0;}
#root .tech-toolbar {position:relative;z-index:40;flex-wrap:nowrap;}
#root .tech-toolbar :is(input,button[role=tab],.tech-toolbar-button) {height:30px!important;min-height:30px!important;max-height:30px!important;box-sizing:border-box;padding-block:0!important;font-size:12px!important;border-radius:6px!important;line-height:1.2;}
#root .tech-search {min-width:100px;}
#root .tech-search input {padding-left:30px!important;padding-right:26px!important;}
#root .tech-toolbar .tech-tabs {height:30px!important;min-height:30px!important;background:transparent!important;border-radius:6px!important;}
#root .tech-toolbar button[role=tab] {padding-inline:10px!important;white-space:nowrap;}
#root .tech-toolbar button[role=tab][data-state=active] {background:var(--theme-primary,#0866dc)!important;color:white!important;}
#root .tech-toolbar-button {display:inline-flex;align-items:center;gap:6px;white-space:nowrap;padding-inline:10px;border:1px solid var(--theme-border,#d5e3f5);background:var(--theme-surface,#fff)!important;color:var(--theme-text,#10243e)!important;}
#root .tech-toolbar-button:is(:hover,[aria-expanded=true]) {background:var(--theme-tint,#e8f2ff)!important;color:var(--theme-link,#0866dc)!important;}
#root .tech-filter-panel {position:absolute;right:0;top:calc(100% + 6px);width:260px;max-width:80vw;max-height:65vh;overflow:auto;padding:12px;border:1px solid var(--theme-border,#d5e3f5);border-radius:10px;background:var(--theme-surface,#fff);color:var(--theme-text,#10243e);box-shadow:0 8px 24px #16366020;font-size:12px;}
#root .tech-filter-panel label {display:grid;gap:4px;margin:8px 0;font-weight:500;}
#root .tech-filter-panel :is(input,select) {width:100%;height:30px!important;min-height:30px!important;padding:3px 7px!important;border-radius:6px!important;font-size:12px!important;color:var(--theme-text,#10243e)!important;background:var(--theme-surface,#fff)!important;}
#root .tech-filter-panel select {cursor:pointer;}
#root .tech-clear {font-size:11px;color:var(--theme-link,#0866dc)!important;background:transparent!important;}
#root .tech-clear:hover {background:var(--theme-tint,#e8f2ff)!important;color:var(--theme-text,#10243e)!important;}
#root .tech-apply {width:100%;height:30px;padding:0 10px;background:var(--theme-primary,#0866dc)!important;color:white!important;}
#root .tech-frame {width:100%;min-height:0!important;height:auto!important;overflow:auto!important;}
#root .tech-frame table {width:100%;min-width:max-content!important;margin:0;font-size:12px!important;}
#root .tech-frame thead {position:sticky;top:0;z-index:20;}
#root .tech-frame th {height:32px!important;padding:4px 6px!important;white-space:nowrap;}
#root .tech-frame tbody tr {height:30px!important;}
#root .tech-frame td {padding:3px 6px!important;line-height:1.25!important;vertical-align:middle;border-bottom:.5px solid var(--theme-border,#e2e8f0)!important;}
#root .tech-frame tbody tr:nth-child(odd) {--tech-row:var(--theme-surface,#fff);}
#root .tech-frame tbody tr:nth-child(even) {--tech-row:#f8fafc;}
html[data-night] #root .tech-frame tbody tr:nth-child(even) {--tech-row:var(--theme-wash,#26332d);}
#root .tech-frame tbody tr:hover {--tech-row:var(--theme-tint,#e8f2ff);}
#root .tech-frame tbody td {background:var(--tech-row)!important;}
#root .tech-sticky-action .tech-frame td[data-column-id="action"] {position:sticky!important;left:0!important;z-index:12;}
#root .tech-sticky-action .tech-frame th[data-column-id="action"] {position:sticky!important;left:0!important;top:0; background:var(--theme-table-head,#eaf2fc)!important;z-index:22;}
#root .tech-frame .tech-action {height:24px!important;min-height:24px!important;max-height:24px!important;padding:0 8px!important;line-height:1.2!important;font-size:12px!important;border-radius:5px!important;color:var(--theme-link,#0866dc)!important;background:var(--theme-surface,#fff)!important;}
#root .tech-frame .tech-action:hover {background:var(--theme-tint,#e8f2ff)!important;}
#root .tech-frame td[colspan] {height:100px!important;}
#root .tech-page :is(button,a,[role=tab]), .tech-dialog :is(button,[role=combobox]) {cursor:pointer;}
#root .tech-page :disabled,.tech-dialog :disabled {cursor:not-allowed;}

#root .tech-vendor-toggle {height:24px;display:inline-flex;align-items:center;gap:5px;padding:0 6px;color:var(--theme-link,#0866dc);border:1px solid var(--theme-border,#d5e3f5);border-radius:5px!important;background:var(--theme-tint,#eff6ff);font-size:12px;cursor:pointer;}
#root .tech-vendor-details {display:grid;gap:3px;padding:5px 0;white-space:normal;min-width:160px;}
#root .tech-toolbar {gap:8px;}
.tech-ranking-dialog {color:var(--theme-text,#10243e);background:var(--theme-surface,#fff);}
.tech-ranking-dialog button {cursor:pointer;}
.tech-ranking-dialog button:disabled {cursor:not-allowed;}
@media(max-width:700px){#root .tech-page{padding:10px 12px;}#root .tech-toolbar{gap:4px;}#root .tech-toolbar-button{padding-inline:6px;}}

#root .tech-page,.tech-ranking-dialog {font-family:Calibri,Arial,sans-serif;}
#root .tech-toolbar {background:var(--theme-surface,#fff);border:1px solid var(--theme-border,#d9e3ef);border-radius:8px;padding:8px;flex-wrap:wrap;}
#root .tech-toolbar :is(input,.tech-toolbar-button) {height:34px!important;min-height:34px!important;max-height:34px!important;}
#root .tech-toolbar .tech-tabs {height:34px!important;min-height:34px!important;background:var(--theme-wash,#edf2f7)!important;border:1px solid var(--theme-border,#dce4ee);border-radius:999px!important;padding:3px!important;}
#root .tech-toolbar .tech-tabs button[role=tab] {height:26px!important;min-height:26px!important;max-height:26px!important;border-radius:999px!important;background:transparent!important;color:var(--theme-text,#475569)!important;-webkit-text-fill-color:var(--theme-text,#475569)!important;box-shadow:none!important;}
#root .tech-toolbar .tech-tabs button[role=tab][data-state=active] {background:var(--theme-surface,#fff)!important;color:var(--theme-text,#172b45)!important;-webkit-text-fill-color:var(--theme-text,#172b45)!important;box-shadow:0 1px 3px #172b451a!important;}
#root .tech-frame table {table-layout:fixed!important;width:max-content!important;min-width:100%!important;border-collapse:separate;border-spacing:0;}
#root .tech-frame :is(th,td)[data-column-id] {width:110px;min-width:110px;max-width:110px;box-sizing:border-box;border-right:1px solid var(--theme-border,#dce4ee)!important;white-space:nowrap;text-align:left;}
#root .tech-frame th {height:34px!important;background:var(--theme-table-head,#eaf2fc)!important;}
#root .tech-frame tbody tr {height:32px!important;}
#root .tech-frame td {padding:2px 6px!important;overflow:hidden;text-overflow:ellipsis;}
#root .tech-frame th[data-column-id] > div > div:first-child {justify-content:flex-start!important;}
#root .tech-frame th[data-column-id] span {text-align:left!important;}
#root .tech-frame :is(th,td)[data-column-id="product"] {width:120px!important;min-width:120px!important;max-width:120px!important;}
#root .tech-frame .tech-product-text {display:block;width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
#root .tech-frame :is(th,td)[data-column-id="date"] {width:145px;min-width:145px;max-width:145px;}
#root .tech-frame :is(th,td)[data-column-id="quantity"] {width:80px;min-width:80px;max-width:80px;text-align:right;}
#root .tech-frame th[data-column-id="quantity"] > div > div:first-child {justify-content:flex-end!important;}
#root .tech-frame :is(th,td):is([data-column-id="action"],[data-column-id="Action"],[data-column-id="vendors"]) {text-align:center;}
#root .tech-frame th:is([data-column-id="action"],[data-column-id="Action"],[data-column-id="vendors"]) > div > div:first-child {justify-content:center!important;}
#root .tech-frame :is(th,td)[data-column-id="vendors"] {width:190px;min-width:190px;max-width:190px;}
#root .tech-frame .tech-vendor-toggle {background:var(--theme-surface,white)!important;}
.tech-ranking-dialog form > div:last-child button {height:34px!important;min-height:34px!important;border-radius:6px!important;}
.tech-ranking-dialog table {border-collapse:separate;border-spacing:0;}
.tech-ranking-dialog table :is(th,td) {white-space:nowrap;border-right:1px solid var(--theme-border,#dce4ee);border-bottom:1px solid var(--theme-border,#dce4ee);}
.tech-ranking-dialog table th {height:34px;padding-block:0;}
.tech-ranking-dialog table td {height:32px;padding-block:0;}
.tech-ranking-dialog table :is(th,td):nth-child(n+3):nth-child(-n+6) {text-align:right;}

/* Keep full header labels and their sorting controls visible. */
#root .tech-frame th[data-column-id] {overflow:visible!important;text-overflow:clip!important;white-space:nowrap!important;}
#root .tech-frame th[data-column-id] > div > div:first-child {min-width:max-content!important;}
#root .tech-frame th[data-column-id] span {overflow:visible!important;text-overflow:clip!important;white-space:nowrap!important;}
#root .tech-frame th[data-column-id] > div > div:nth-child(2) {width:18px!important;min-width:18px!important;}
#root .tech-frame :is(th,td)[data-column-id="plannedDate"] {width:130px!important;min-width:130px!important;max-width:130px!important;}
#root .tech-frame :is(th,td)[data-column-id="quantity"] {width:100px!important;min-width:100px!important;max-width:100px!important;}
#root .tech-frame :is(th,td)[data-column-id="areaOfUse"] {width:125px!important;min-width:125px!important;max-width:125px!important;}
#root .tech-frame :is(th,td)[data-column-id="firmNameMatch"] {width:125px!important;min-width:125px!important;max-width:125px!important;}
#root .tech-frame :is(th,td)[data-column-id="indentNo"] {width:120px!important;min-width:120px!important;max-width:120px!important;}
#root .tech-frame th[data-column-id="quantity"] span {text-align:right!important;}
#root .tech-frame th[data-column-id="action"] span,#root .tech-frame th[data-column-id="vendors"] span {text-align:center!important;}
#root .tech-table-panel:not(.tech-sticky-action) .tech-frame :is(th,td)[data-column-id="action"] {position:static!important;left:auto!important;}

`;

function effectiveRate(v: RateApprovalData["vendors"][number]) {
	const rate = Number(v[1]) || 0;
	return v[3] === "Basic Rate" ? rate * (1 + (Number(v[5]) || 0) / 100) : rate;
}
function VendorDetails({ vendors }: { vendors: RateApprovalData["vendors"] }) {
	const [expanded, setExpanded] = useState(false);
	if (!vendors.length) return <span>—</span>;
	return (
		<div>
			<button
				type="button"
				className="tech-vendor-toggle"
				aria-expanded={expanded}
				onClick={() => setExpanded((x) => !x)}
			>
				{vendors.length} {vendors.length === 1 ? "Vendor" : "Vendors"}{" "}
				{expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
			</button>
			{expanded && (
				<div className="tech-vendor-details">
					{vendors.map((v) => (
						<div
							key={v[11]}
							className="flex items-center justify-between gap-2 text-xs"
						>
							<span>{v[0]}</span>
							<span className="whitespace-nowrap">
								₹{v[1]} {v[8] && <b className="text-blue-600">{v[8]}</b>}
							</span>
						</div>
					))}
				</div>
			)}
		</div>
	);
}

export default () => {
	const { user } = useAuth();

	const [selectedIndent, setSelectedIndent] = useState<RateApprovalData | null>(
		null,
	);
	const [selectedHistory, setSelectedHistory] = useState<HistoryData | null>(
		null,
	);
	const [tableData, setTableData] = useState<RateApprovalData[]>([]);
	const [historyData, setHistoryData] = useState<HistoryData[]>([]);
	const [openDialog, setOpenDialog] = useState(false);
	const [dataLoading, setDataLoading] = useState(false);

	const [activeTab, setActiveTab] = useState("pending");
	const [search, setSearch] = useState("");
	const [filterOpen, setFilterOpen] = useState(false);
	const [filters, setFilters] = useState({ firm: "", category: "", uom: "" });
	const filterRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const outside = (e: PointerEvent) => {
			if (e.target instanceof Node && !filterRef.current?.contains(e.target))
				setFilterOpen(false);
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
	}, []);
	const pending = activeTab === "pending";
	const activeData = pending ? tableData : historyData;
	const matches = (r: RateApprovalData | HistoryData) =>
		(!filters.firm || r.firmNameMatch === filters.firm) &&
		(!filters.category || r.department === filters.category) &&
		(!filters.uom || r.uom === filters.uom) &&
		[
			r.indentNo,
			r.product,
			r.department,
			r.indenter,
			r.firmNameMatch,
			r.areaOfUse,
			r.uom,
			...r.vendors.map((v) => v[0]),
		]
			.join(" ")
			.toLowerCase()
			.includes(search.trim().toLowerCase());
	const filterCount = Object.values(filters).filter(Boolean).length;
	const downloadCsv = () => {
		const rows = activeData.filter(matches);
		if (!rows.length) {
			toast.warn("No records available to export!");
			return;
		}
		try {
			const headers = [
				"Indent No.",
				"Timestamp",
				"Firm",
				"Indenter",
				"Category",
				"Product",
				"Quantity",
				"UOM",
				"Area of Use",
				"Planned Date",
				"Comparison Sheet",
				...Array.from({ length: 3 }, (_, i) =>
					[
						"Name",
						"Rate",
						"Payment Term",
						"Rate Type",
						"With Tax",
						"Tax",
						"Quotation No",
						"Quotation Date",
						"Rank",
						"Delivery",
						"Make",
					].map((h) => `Vendor ${i + 1} ${h}`),
				).flat(),
			];
			const csv = (value: unknown) => {
				const t = String(value ?? "");
				return (
					'"' + (/^[=+@\-\t\r]/.test(t) ? "'" + t : t).replace(/"/g, '""') + '"'
				);
			};
			const lines = [
				headers,
				...rows.map((r) => [
					r.indentNo,
					r.date,
					r.firmNameMatch,
					r.indenter,
					r.department,
					r.product,
					r.quantity,
					r.uom,
					r.areaOfUse,
					"plannedDate" in r ? r.plannedDate : "",
					"comparisonSheet" in r ? r.comparisonSheet : "",
					...["1", "2", "3"].flatMap(
						(slot) =>
							r.vendors.find((v) => v[11] === slot)?.slice(0, 11) ??
							Array(11).fill(""),
					),
				]),
			];
			const url = URL.createObjectURL(
				new Blob(
					["\uFEFF" + lines.map((row) => row.map(csv).join(",")).join("\r\n")],
					{ type: "text/csv;charset=utf-8;" },
				),
			);
			const a = document.createElement("a");
			a.href = url;
			a.download = `technical-approval-${activeTab}.csv`;
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(url), 1000);
			toast.success("CSV export started successfully!");
		} catch {
			toast.error("Failed to export CSV!");
		}
	};

	// Fetch pending three party approvals from Supabase
	const fetchPendingApprovals = async () => {
		if (!supabaseEnabled) return;

		try {
			setDataLoading(true);
			let query = supabase
				.from("indent")
				.select("*")
				.not("planned3", "is", null)
				.is("actual3", null)
				.in("vendor_type", ["Three Party", "Regular"]);

			if (user.firmNameMatch.toLowerCase() !== "all") {
				query = query.eq("firm_name", user.firmNameMatch);
			}

			const { data, error } = await query.order("indent_number", {
				ascending: false,
			});

			if (error) throw error;

			const rows = (data ?? []) as any[];
			setTableData(
				rows
					.filter((r) => !r.vendor1_rank && !r.vendor2_rank && !r.vendor3_rank)
					.map(
						(r): RateApprovalData => ({
							id: r.id,
							indentNo: r.indent_number || "",
							firmNameMatch: r.firm_name_match || r.firm_name || "",
							indenter: r.indenter_name || "",
							department: r.category || "",
							product: r.product_name || "",
							comparisonSheet: r.comparison_sheet || "",
							date: formatDateTime(new Date(r.timestamp)).replace(/\//g, "-"),
							plannedDate: r.planned3
								? formatDate(new Date(r.planned3))
								: "Not Set",
							quantity: r.approved_quantity || r.quantity || 0,
							uom: r.uom || "",
							areaOfUse: r.area_of_use || "",
							vendors: [
								[
									r.vendor_name1 || "",
									r.rate1?.toString() || "0",
									r.payment_term1 || "",
									r.select_rate_type1 || "With Tax",
									r.with_tax_or_not1 || "Yes",
									r.tax_value1?.toString() || "0",
									r.quotation_no1 || "",
									r.quotation_date1 || "",
									r.vendor1_rank || "",
									r.delivery_time1 || "",
									r.make1 || "",
									"1",
								],
								[
									r.vendor_name2 || "",
									r.rate2?.toString() || "0",
									r.payment_term2 || "",
									r.select_rate_type2 || "With Tax",
									r.with_tax_or_not2 || "Yes",
									r.tax_value2?.toString() || "0",
									r.quotation_no2 || "",
									r.quotation_date2 || "",
									r.vendor2_rank || "",
									r.delivery_time2 || "",
									r.make2 || "",
									"2",
								],
								[
									r.vendor_name3 || "",
									r.rate3?.toString() || "0",
									r.payment_term3 || "",
									r.select_rate_type3 || "With Tax",
									r.with_tax_or_not3 || "Yes",
									r.tax_value3?.toString() || "0",
									r.quotation_no3 || "",
									r.quotation_date3 || "",
									r.vendor3_rank || "",
									r.delivery_time3 || "",
									r.make3 || "",
									"3",
								],
							].filter((vendor) => vendor[0] !== "") as [
								string,
								string,
								string,
								string,
								string,
								string,
								string,
								string,
								string,
								string,
								string,
								string,
							][],
						}),
					),
			);
		} catch (err) {
			console.error("Error fetching pending approvals:", err);
			toast.error("Failed to fetch pending approvals");
		} finally {
			setDataLoading(false);
		}
	};

	// Fetch completed three party approvals from Supabase
	const fetchCompletedApprovals = async () => {
		if (!supabaseEnabled) return;

		try {
			setDataLoading(true);
			let query = supabase
				.from("indent")
				.select("*")
				.not("planned3", "is", null)
				.in("vendor_type", ["Three Party", "Regular"]);

			if (user.firmNameMatch.toLowerCase() !== "all") {
				query = query.eq("firm_name", user.firmNameMatch);
			}

			const { data, error } = await query.order("indent_number", {
				ascending: false,
			});

			if (error) throw error;

			const rows = (data ?? []) as any[];
			setHistoryData(
				rows
					.filter((r) => r.vendor1_rank || r.vendor2_rank || r.vendor3_rank)
					.map(
						(r): HistoryData => ({
							id: r.id,
							indentNo: r.indent_number || "",
							firmNameMatch: r.firm_name_match || r.firm_name || "",
							indenter: r.indenter_name || "",
							department: r.category || "",
							product: r.product_name || "",
							date: r.actual3
								? formatDate(new Date(r.actual3))
								: formatDate(new Date(r.timestamp)),
							quantity: r.approved_quantity || r.quantity || 0,
							uom: r.uom || "",
							areaOfUse: r.area_of_use || "",
							vendors: [
								[
									r.vendor_name1 || "",
									r.rate1?.toString() || "0",
									r.payment_term1 || "",
									r.select_rate_type1 || "With Tax",
									r.with_tax_or_not1 || "Yes",
									r.tax_value1?.toString() || "0",
									r.quotation_no1 || "",
									r.quotation_date1 || "",
									r.vendor1_rank || "",
									r.delivery_time1 || "",
									r.make1 || "",
									"1",
								],
								[
									r.vendor_name2 || "",
									r.rate2?.toString() || "0",
									r.payment_term2 || "",
									r.select_rate_type2 || "With Tax",
									r.with_tax_or_not2 || "Yes",
									r.tax_value2?.toString() || "0",
									r.quotation_no2 || "",
									r.quotation_date2 || "",
									r.vendor2_rank || "",
									r.delivery_time2 || "",
									r.make2 || "",
									"2",
								],
								[
									r.vendor_name3 || "",
									r.rate3?.toString() || "0",
									r.payment_term3 || "",
									r.select_rate_type3 || "With Tax",
									r.with_tax_or_not3 || "Yes",
									r.tax_value3?.toString() || "0",
									r.quotation_no3 || "",
									r.quotation_date3 || "",
									r.vendor3_rank || "",
									r.delivery_time3 || "",
									r.make3 || "",
									"3",
								],
							].filter((vendor) => vendor[0] !== "") as [
								string,
								string,
								string,
								string,
								string,
								string,
								string,
								string,
								string,
								string,
								string,
								string,
							][],
						}),
					),
			);
		} catch (err) {
			console.error("Error fetching completed approvals:", err);
			toast.error("Failed to fetch completed approvals");
		} finally {
			setDataLoading(false);
		}
	};

	useEffect(() => {
		fetchPendingApprovals();
		fetchCompletedApprovals();
	}, [user.firmNameMatch]);

	const columns: ColumnDef<RateApprovalData>[] = [
		...(permissionColumns([
					{
						header: "Action",
						id: "action",
						cell: ({ row }: { row: Row<RateApprovalData> }) => {
							const indent = row.original;
							return (
								<Button
									variant="outline"
									className="tech-action"
									onClick={() => {
										setSelectedHistory(null);
										setSelectedIndent(indent);
										setOpenDialog(true);
									}}
								>
									Approve
								</Button>
							);
						},
					},
				], "pending", "approve")),
		{ accessorKey: "date", header: "Timestamp" },
		{ accessorKey: "indentNo", header: "Indent No." },
		{ accessorKey: "firmNameMatch", header: "Firm Name" },
		{ accessorKey: "indenter", header: "Indenter" },
		{ accessorKey: "department", header: "Category" },
		{
			accessorKey: "product",
			header: "Product",
			size: 120,
			minSize: 120,
			maxSize: 120,
			cell: ({ getValue }) => (
				<span className="tech-product-text" title={String(getValue() ?? "")}>
					{String(getValue() ?? "")}
				</span>
			),
		},
		{ accessorKey: "quantity", header: "Quantity" },
		{ accessorKey: "uom", header: "UOM" },
		{ accessorKey: "areaOfUse", header: "Area of Use" },
		{
			accessorKey: "plannedDate",
			header: "Planned Date", // ✅ ADD THIS COLUMN
			cell: ({ getValue }) => {
				const plannedDate = getValue() as string;
				return (
					<div
						className={`${plannedDate === "Not Set" ? "text-muted-foreground italic" : ""}`}
					>
						{plannedDate}
					</div>
				);
			},
		},
		{
			accessorKey: "vendors",
			header: "Vendors",
			cell: ({ row }) => <VendorDetails vendors={row.original.vendors} />,
		},
	];

	const historyColumns: ColumnDef<HistoryData>[] = [
		...(permissionColumns([
					{
						header: "Action",
						id: "action",
						cell: ({ row }: { row: Row<HistoryData> }) => {
							const indent = row.original;

							return (
								<Button
									variant="outline"
									className="tech-action"
									onClick={() => {
										setSelectedIndent(null);
										setSelectedHistory(indent);
										setOpenDialog(true);
									}}
								>
									Update
								</Button>
							);
						},
					},
				], "history", "write")),
		{ accessorKey: "date", header: "Timestamp" },
		{ accessorKey: "indentNo", header: "Indent No." },
		{ accessorKey: "firmNameMatch", header: "Firm Name" },
		{ accessorKey: "indenter", header: "Indenter" },
		{ accessorKey: "department", header: "Category" },
		{
			accessorKey: "product",
			header: "Product",
			size: 120,
			minSize: 120,
			maxSize: 120,
			cell: ({ getValue }) => (
				<span className="tech-product-text" title={String(getValue() ?? "")}>
					{String(getValue() ?? "")}
				</span>
			),
		},
		{ accessorKey: "quantity", header: "Quantity" },
		{ accessorKey: "uom", header: "UOM" },
		{ accessorKey: "areaOfUse", header: "Area of Use" },
		{
			accessorKey: "vendors",
			header: "Vendors",
			cell: ({ row }) => <VendorDetails vendors={row.original.vendors} />,
		},
	];

	const form = useForm<TechnicalApprovalValues>({
		resolver: zodResolver(technicalApprovalSchema),
		defaultValues: {
			ranks: {},
		},
	});

	// State for ranking boxes
	const [ranking, setRanking] = useState<Record<string, number | null>>({
		T1: null,
		T2: null,
		T3: null,
	});
	const [unrankedIndices, setUnrankedIndices] = useState<number[]>([]);

	const resetRankingState = () => {
		if (selectedIndent) {
			setActiveVendor(null);
			setUnrankedIndices(selectedIndent.vendors.map((_, i) => i));
			setRanking({ T1: null, T2: null, T3: null });
			form.reset({ ranks: {} });
		}
	};

	useEffect(() => {
		if (openDialog && selectedIndent) {
			resetRankingState();
		}
	}, [openDialog, selectedIndent]);

	const handleDragStartBox = (
		e: React.DragEvent,
		source: { type: "pool" | "box"; indexOrRank: number | string },
	) => {
		e.dataTransfer.setData("sourceType", source.type);
		e.dataTransfer.setData("sourceId", source.indexOrRank.toString());
		e.dataTransfer.effectAllowed = "move";
	};

	const handleDragOver = (e: React.DragEvent) => {
		e.preventDefault();
		e.dataTransfer.dropEffect = "move";
	};

	const [activeVendor, setActiveVendor] = useState<number | null>(null);
	const assignRank = (vendorIndex: number, targetRank: string) => {
		if (
			!selectedIndent?.vendors[vendorIndex] ||
			!["T1", "T2", "T3"].includes(targetRank)
		)
			return;
		const next = { ...ranking };
		Object.keys(next).forEach((rank) => {
			if (next[rank] === vendorIndex) next[rank] = null;
		});
		next[targetRank] = vendorIndex;
		setRanking(next);
		setUnrankedIndices(
			selectedIndent.vendors
				.map((_, i) => i)
				.filter((i) => !Object.values(next).includes(i)),
		);
		form.setValue(
			"ranks",
			Object.fromEntries(
				Object.entries(next)
					.filter(([, i]) => i !== null)
					.map(([rank, i]) => [String(i), rank]),
			),
		);
		setActiveVendor(null);
	};
	const handleDropOnBox = (e: React.DragEvent, targetRank: string) => {
		e.preventDefault();
		const source = e.dataTransfer.getData("sourceType");
		const id = e.dataTransfer.getData("sourceId");
		const index =
			source === "pool" ? Number(id) : source === "box" ? ranking[id] : null;
		if (index !== null && index !== undefined) assignRank(index, targetRank);
	};

	const handleDropOnPool = (e: React.DragEvent) => {
		e.preventDefault();
		const sourceType = e.dataTransfer.getData("sourceType");
		const sourceId = e.dataTransfer.getData("sourceId");

		if (sourceType === "box") {
			const sourceRank = sourceId;
			const vendorIndex = ranking[sourceRank];
			if (vendorIndex == null) return;
			setRanking((prev) => ({ ...prev, [sourceRank]: null }));
			setUnrankedIndices((prev) => [...prev, vendorIndex]);

			const currentRanks = { ...form.getValues("ranks") };
			delete currentRanks[vendorIndex.toString()];
			form.setValue("ranks", currentRanks);
		}
	};

	const onSubmit: SubmitHandler<TechnicalApprovalValues> = async () => {
		try {
			const updates: any = {
				actual3: new Date().toISOString(),
				planned4: new Date().toISOString(),
			};

			Object.entries(ranking).forEach(([rank, vendorIdx]) => {
				if (vendorIdx === null) return;
				if (selectedIndent?.vendors[vendorIdx]?.[11] === "1")
					updates.vendor1_rank = rank;
				if (selectedIndent?.vendors[vendorIdx]?.[11] === "2")
					updates.vendor2_rank = rank;
				if (selectedIndent?.vendors[vendorIdx]?.[11] === "3")
					updates.vendor3_rank = rank;
			});

			const { error } = await supabase
				.from("indent")
				.update(updates)
				.eq("id", selectedIndent?.id);

			if (error) throw error;

			toast.success(
				`Completed Department Approval for ${selectedIndent?.indentNo}`,
			);
			setOpenDialog(false);
			form.reset();

			fetchPendingApprovals();
			fetchCompletedApprovals();
		} catch (error) {
			console.error("Error approving vendor:", error);
			toast.error("Failed to update vendor");
		}
	};

	const historyUpdateForm = useForm<HistoryUpdateValues>({
		resolver: zodResolver(historyUpdateSchema),
		defaultValues: {
			ranks: {},
		},
	});

	const [orderedHistoryIndices, setOrderedHistoryIndices] = useState<number[]>(
		[],
	);

	useEffect(() => {
		if (selectedHistory) {
			const initialOrder = selectedHistory.vendors.map((_, i) => i);
			const rankedOrder = [...initialOrder].sort((a, b) => {
				const rankA = selectedHistory.vendors[a][8] || "T9";
				const rankB = selectedHistory.vendors[b][8] || "T9";
				return rankA.localeCompare(rankB);
			});
			setOrderedHistoryIndices(rankedOrder);

			const initialRanks: Record<string, string> = {};
			rankedOrder.forEach((originalIdx, pos) => {
				initialRanks[originalIdx.toString()] = `T${pos + 1}`;
			});
			historyUpdateForm.reset({ ranks: initialRanks });
		}
	}, [selectedHistory]);

	const handleHistoryDrop = (e: React.DragEvent, targetIndex: number) => {
		e.preventDefault();
		const sourceIndex = parseInt(e.dataTransfer.getData("sourceId"));
		if (sourceIndex === targetIndex) return;

		const newOrder = [...orderedHistoryIndices];
		const [removed] = newOrder.splice(sourceIndex, 1);
		newOrder.splice(targetIndex, 0, removed);
		setOrderedHistoryIndices(newOrder);

		const newRanks: Record<string, string> = {};
		newOrder.forEach((originalIdx, position) => {
			newRanks[originalIdx.toString()] = `T${position + 1}`;
		});
		historyUpdateForm.setValue("ranks", newRanks);
	};

	const onSubmitHistoryUpdate: SubmitHandler<
		HistoryUpdateValues
	> = async () => {
		try {
			const updates: any = {};
			orderedHistoryIndices.forEach((originalIdx, position) => {
				const rankVal = `T${position + 1}`;
				if (selectedHistory?.vendors[originalIdx]?.[11] === "1")
					updates.vendor1_rank = rankVal;
				if (selectedHistory?.vendors[originalIdx]?.[11] === "2")
					updates.vendor2_rank = rankVal;
				if (selectedHistory?.vendors[originalIdx]?.[11] === "3")
					updates.vendor3_rank = rankVal;
			});

			const { error } = await supabase
				.from("indent")
				.update(updates)
				.eq("id", selectedHistory?.id);

			if (error) throw error;

			toast.success(`Updated ranks for ${selectedHistory?.indentNo}`);
			setOpenDialog(false);
			historyUpdateForm.reset({ ranks: {} });
			fetchCompletedApprovals();
		} catch (err) {
			console.error("Error updating ranks:", err);
			toast.error("Failed to update vendor");
		}
	};

	function onError(e: any) {
		console.log(e);
		toast.error("Please fill all required fields");
	}

	return (
		<div className="tech-page min-w-0">
			<style>{technicalStyles}</style>
			<Dialog
				open={openDialog}
				onOpenChange={(open) => {
					setOpenDialog(open);
					if (!open) {
						setSelectedIndent(null);
						setSelectedHistory(null);
					}
				}}
			>
				<Tabs
					value={activeTab}
					onValueChange={(value) => {
						setActiveTab(value);
						setFilterOpen(false);
						setFilters({ firm: "", category: "", uom: "" });
					}}
					className="tech-layout"
				>
					<div className="tech-heading">
						<Heading
							heading="Technical Approval"
							subtext="Review vendor quotations and assign technical priorities."
							theme="ice-blue"
							compactHeader
						>
							<Users size={24} className="text-blue-600" />
						</Heading>
					</div>
					<div className="tech-toolbar flex items-center justify-between min-w-0">
						<div className="tech-search relative flex-1 max-w-xs">
							<Search className="absolute left-2 top-1/2 -translate-y-1/2 size-4 text-slate-400 pointer-events-none" />
							<Input
								aria-label="Search approvals"
								value={search}
								onChange={(e) => setSearch(e.target.value)}
								placeholder="Search..."
								className="w-full"
							/>
						</div>
						<div className="flex items-center gap-2 ml-auto shrink-0">
							<div ref={filterRef} className="relative">
								<button
									type="button"
									className="tech-toolbar-button"
									aria-expanded={filterOpen}
									onClick={() => setFilterOpen((x) => !x)}
								>
									<ListFilter size={14} /> Filter
									{filterCount ? ` (${filterCount})` : ""}
								</button>
								{filterOpen && (
									<div
										className="tech-filter-panel"
										role="group"
										aria-label="Approval filters"
									>
										<div className="flex items-center justify-between border-b pb-2">
											<strong>Filters</strong>
											<button
												type="button"
												className="tech-clear"
												onClick={() => {
													setFilters({ firm: "", category: "", uom: "" });
													setSearch("");
												}}
											>
												Clear all filters
											</button>
										</div>
										{(
											[
												{ key: "firm", label: "Firm", field: "firmNameMatch" },
												{
													key: "category",
													label: "Category",
													field: "department",
												},
												{ key: "uom", label: "UOM", field: "uom" },
											] as const
										).map((f) => (
											<label key={f.key}>
												{f.label}
												<select
													value={filters[f.key]}
													onChange={(e) =>
														setFilters((old) => ({
															...old,
															[f.key]: e.target.value,
														}))
													}
												>
													<option value="">All {f.label}</option>
													{Array.from(
														new Set(
															activeData
																.map((r) => r[f.field])
																.filter((v): v is string => Boolean(v)),
														),
													)
														.sort()
														.map((v) => (
															<option key={v} value={v}>
																{v}
															</option>
														))}
												</select>
											</label>
										))}
										<button
											type="button"
											className="tech-apply"
											onClick={() => setFilterOpen(false)}
										>
											Apply Filters
										</button>
									</div>
								)}
							</div>
							<button
								type="button"
								className="tech-toolbar-button"
								onClick={downloadCsv}
								disabled={dataLoading}
							>
								<Download size={14} /> CSV
							</button>
							<TabsList className="tech-tabs flex items-center gap-1 p-0">
								<TabsTrigger value="pending">
									Pending ({tableData.length})
								</TabsTrigger>
								<TabsTrigger value="history">
									History ({historyData.length})
								</TabsTrigger>
							</TabsList>
						</div>
					</div>
					<TabsContent
						value="pending"
						className={`tech-table-panel ${canStoreAct("pending", "approve") ? "tech-sticky-action" : ""}`}
					>
						<DataTable
							compact
							visibleRows={8}
							paginationSize={8}
							totalRecords={tableData.length}
							className="tech-frame"
							data={tableData.filter(matches)}
							columns={columns}
							searchFields={[]}
							dataLoading={dataLoading}
						/>
					</TabsContent>
					<TabsContent
						value="history"
						className={`tech-table-panel ${canStoreAct("history") ? "tech-sticky-action" : ""}`}
					>
						<DataTable
							compact
							visibleRows={8}
							paginationSize={8}
							totalRecords={historyData.length}
							className="tech-frame"
							data={historyData.filter(matches)}
							columns={historyColumns}
							searchFields={[]}
							dataLoading={dataLoading}
						/>
					</TabsContent>
				</Tabs>

				{selectedIndent && (
					<DialogContent className="tech-ranking-dialog w-[96vw] md:max-w-4xl p-0 gap-0 rounded-xl overflow-hidden border border-[var(--theme-border,#D5E3F5)] shadow-lg">
						<Form {...form}>
							<form
								onSubmit={form.handleSubmit(onSubmit, onError)}
								className="flex flex-col min-h-0 bg-white text-[var(--theme-text,#10243E)]"
							>
								<div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--theme-border,#D5E3F5)]">
									<div className="size-10 rounded-lg bg-[var(--theme-wash,#DBEAFE)] flex items-center justify-center text-[var(--theme-link,#0866DC)]">
										<Users size={22} />
									</div>
									<div>
										<DialogTitle className="text-lg font-semibold">
											Vendor Ranking Board
										</DialogTitle>
										<DialogDescription className="text-xs text-slate-500">
											Technical evaluation
										</DialogDescription>
									</div>
								</div>
								<div className="max-h-[72vh] overflow-y-auto p-4 space-y-3">
									<div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-[var(--theme-border,#D5E3F5)] bg-[var(--theme-surface,#F8FAFC)] p-3 text-sm">
										<div>
											<div className="text-xs text-slate-500">Indent No.</div>
											<div className="font-semibold break-words">
												{selectedIndent.indentNo}
											</div>
										</div>
										<div>
											<div className="text-xs text-slate-500">Product</div>
											<div className="font-semibold break-words">
												{selectedIndent.product}
											</div>
										</div>
										<div>
											<div className="text-xs text-slate-500">Quantity</div>
											<div className="font-semibold">
												{selectedIndent.quantity} {selectedIndent.uom}
											</div>
										</div>
										<div className="min-w-0">
											<div className="text-xs text-slate-500">Firm Name</div>
											<div
												className="font-semibold truncate"
												title={selectedIndent.firmNameMatch}
											>
												{selectedIndent.firmNameMatch || "—"}
											</div>
										</div>
									</div>
									<div className="flex items-center justify-between text-sm">
										<strong className="font-semibold">Technical Ranking</strong>
										<span className="text-xs text-slate-500">
											{Object.values(ranking).filter((v) => v !== null).length}{" "}
											of {selectedIndent.vendors.length} assigned
										</span>
									</div>
									<div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
										<div
											className="h-full rounded-full bg-[#0866DC] transition-all"
											style={{
												width: `${(100 * Object.values(ranking).filter((v) => v !== null).length) / Math.max(1, selectedIndent.vendors.length)}%`,
											}}
										/>
									</div>
									<div className="grid grid-cols-3 gap-2">
										{[
											{
												rank: "T1",
												label: "Primary Choice",
												color: "var(--theme-link, #0866DC)",
												bg: "#EFF6FF",
												border: "#93C5FD",
											},
											{
												rank: "T2",
												label: "Secondary Choice",
												color: "var(--theme-purple, #7C3AED)",
												bg: "#F5F3FF",
												border: "#C4B5FD",
											},
											{
												rank: "T3",
												label: "Backup Option",
												color: "var(--theme-orange, #EA580C)",
												bg: "#FFF7ED",
												border: "#FDBA74",
											},
										].map(({ rank, label, color, bg, border }) => {
											const idx = ranking[rank];
											const vendor =
												idx === null ? null : selectedIndent.vendors[idx];
											const activate = () => {
												if (activeVendor !== null) {
													assignRank(activeVendor, rank);
												} else if (idx !== null) {
													const next = { ...ranking, [rank]: null };
													setRanking(next);
													setUnrankedIndices(
														selectedIndent.vendors
															.map((_, i) => i)
															.filter((i) => !Object.values(next).includes(i)),
													);
													form.setValue(
														"ranks",
														Object.fromEntries(
															Object.entries(next)
																.filter(([, i]) => i !== null)
																.map(([r, i]) => [String(i), r]),
														),
													);
												}
											};
											return (
												<button
													key={rank}
													type="button"
													onClick={activate}
													onDragOver={handleDragOver}
													onDrop={(e) => handleDropOnBox(e, rank)}
													draggable={!!vendor}
													onDragStart={(e) => {
														if (vendor)
															handleDragStartBox(e, {
																type: "box",
																indexOrRank: rank,
															});
													}}
													style={{
														background: bg,
														borderColor: vendor ? border : "#D5E3F5",
													}}
													className="min-h-[110px] border rounded-lg p-2 flex flex-col items-center justify-center gap-1 text-center cursor-pointer hover:brightness-[.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
												>
													<span
														className="rounded px-2 py-0.5 text-xs font-semibold text-white"
														style={{ background: color }}
													>
														{rank}
													</span>
													<span className="text-xs text-slate-600">
														{label}
													</span>
													{vendor ? (
														<>
															<span className="text-sm font-medium break-words">
																{vendor[0]}
															</span>
															<span className="text-sm font-semibold">
																₹
																{effectiveRate(vendor).toLocaleString("en-IN", {
																	maximumFractionDigits: 2,
																})}
															</span>
															<span className="text-[11px] text-slate-500">
																Click to remove
															</span>
														</>
													) : (
														<>
															<Plus size={20} className="text-slate-400" />
															<span className="text-xs text-slate-500">
																Assign vendor
															</span>
														</>
													)}
												</button>
											);
										})}
									</div>
									<h3 className="text-sm font-semibold">Available Vendors</h3>
									<div
										onDragOver={handleDragOver}
										onDrop={handleDropOnPool}
										className="rounded-lg border border-[var(--theme-border,#D5E3F5)] p-2 space-y-1"
									>
										{unrankedIndices.map((idx) => {
											const v = selectedIndent.vendors[idx];
											const rate = effectiveRate(v);
											const valid = selectedIndent.vendors
												.map(effectiveRate)
												.filter((r) => r > 0);
											const lowest = rate > 0 && rate === Math.min(...valid);
											return (
												<button
													key={idx}
													type="button"
													draggable
													onDragStart={(e) =>
														handleDragStartBox(e, {
															type: "pool",
															indexOrRank: idx,
														})
													}
													onClick={() =>
														setActiveVendor((old) => (old === idx ? null : idx))
													}
													aria-pressed={activeVendor === idx}
													className={`w-full flex items-center gap-2 border rounded-md px-3 py-2 text-left cursor-pointer hover:bg-[var(--theme-wash,#EFF6FF)] ${activeVendor === idx ? "bg-[var(--theme-wash,#DBEAFE)] border-blue-400" : "bg-white border-[var(--theme-border,#D5E3F5)]"}`}
												>
													<GripVertical
														size={16}
														className="text-slate-400 shrink-0"
													/>
													<span className="flex-1 min-w-0">
														<span className="block text-sm font-medium break-words">
															{v[0]}
														</span>
														<span className="block text-xs text-slate-500">
															Vendor {v[11]}
														</span>
													</span>
													{lowest && (
														<span className="text-xs text-green-700 bg-green-50 rounded px-2 py-0.5">
															Lowest rate
														</span>
													)}
													<span className="font-semibold text-sm whitespace-nowrap">
														₹
														{rate.toLocaleString("en-IN", {
															maximumFractionDigits: 2,
														})}
													</span>
												</button>
											);
										})}
										{!unrankedIndices.length && (
											<div className="flex items-center gap-2 p-2 text-sm text-green-700">
												<CheckCircle size={16} />
												{selectedIndent.vendors.length
													? "All vendors ranked"
													: "No vendors available"}
											</div>
										)}
									</div>
									<p className="text-xs text-slate-500">
										Select a vendor, then click T1, T2 or T3, or drag and drop.
										Technical ranking is assigned manually.
									</p>
									<div className="border border-[var(--theme-border,#D5E3F5)] rounded-lg overflow-hidden">
										<h3 className="px-3 py-2 text-sm font-semibold border-b border-[var(--theme-border,#D5E3F5)]">
											Vendor Rate Details
										</h3>
										<div className="overflow-x-auto">
											<table className="w-full text-xs text-left">
												<thead className="bg-[var(--theme-wash,#EAF2FC)] text-slate-600">
													<tr>
														{[
															"Vendor",
															"Make",
															"Qty / UOM",
															"Basic Rate",
															"GST",
															"Eff. Rate",
															"Payment",
															"Delivery",
															"Quotation",
														].map((h) => (
															<th
																key={h}
																className="px-2 py-2 font-medium whitespace-nowrap"
															>
																{h}
															</th>
														))}
													</tr>
												</thead>
												<tbody>
													{selectedIndent.vendors.map((v, i) => {
														const rate = effectiveRate(v);
														const valid = selectedIndent.vendors
															.map(effectiveRate)
															.filter((r) => r > 0);
														const low = rate > 0 && rate === Math.min(...valid);
														const high =
															rate > 0 &&
															rate === Math.max(...valid) &&
															Math.max(...valid) !== Math.min(...valid);
														return (
															<tr
																key={i}
																className={i % 2 ? "bg-[var(--theme-surface,#F8FAFC)]" : "bg-white"}
															>
																{[
																	v[0],
																	v[10] || "—",
																	`${selectedIndent.quantity} ${selectedIndent.uom}`,
																	`₹${Number(v[1] || 0).toLocaleString("en-IN")} (${v[3]})`,
																	`${v[5] || 0}%`,
																	`₹${rate.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
																	v[2] || "—",
																	v[9] ? `${v[9]} days` : "—",
																	[v[6], v[7]].filter(Boolean).join(" / ") ||
																		"—",
																].map((value, j) => (
																	<td
																		key={j}
																		className={`px-2 py-1.5 border-t border-slate-100 ${j === 5 ? (low ? "text-green-700 font-semibold" : high ? "text-red-600 font-semibold" : "font-semibold") : ""}`}
																	>
																		{value}
																	</td>
																))}
															</tr>
														);
													})}
												</tbody>
											</table>
										</div>
									</div>
								</div>
								<div className="flex items-center gap-2 border-t border-[var(--theme-border,#D5E3F5)] px-4 py-3 bg-white">
									<Button
										type="button"
										variant="outline"
										onClick={resetRankingState}
										className="h-8 min-h-0 text-xs gap-1"
									>
										<RotateCcw size={14} /> Reset Board
									</Button>
									<div className="flex-1" />
									<DialogClose asChild>
										<Button
											type="button"
											variant="outline"
											className="h-8 min-h-0 text-xs"
										>
											Cancel
										</Button>
									</DialogClose>
									<Button
										type="submit"
										disabled={
											form.formState.isSubmitting ||
											Object.values(ranking).every((v) => v === null)
										}
										className="h-8 min-h-0 bg-[#0866DC] hover:bg-blue-700 text-white text-xs"
									>
										{form.formState.isSubmitting && (
											<Loader size={14} color="white" />
										)}{" "}
										Finalize Approval
									</Button>
								</div>
							</form>
						</Form>
					</DialogContent>
				)}

				{selectedHistory && (
					<DialogContent className="tech-ranking-dialog w-[95vw] md:max-w-xl p-0 gap-0 border-0 shadow-lg rounded-xl overflow-hidden">
						<Form {...historyUpdateForm}>
							<form
								onSubmit={historyUpdateForm.handleSubmit(
									onSubmitHistoryUpdate,
									onError,
								)}
								className="flex flex-col"
							>
								{/* Header */}
								<div className="bg-[var(--theme-wash,#EAF2FC)] px-5 pt-4 pb-3 text-slate-900">
									<div className="flex items-center gap-2 mb-2">
										<div className="bg-blue-100 rounded-lg p-1.5">
											<Users size={14} className="text-slate-900" />
										</div>
										<span className="text-[10px] font-black text-blue-700 uppercase tracking-widest">
											Modify Ranking
										</span>
									</div>
									<DialogTitle className="text-xl font-black text-slate-900">
										Adjust Technical Priorities
									</DialogTitle>
									<DialogDescription className="mt-1.5 flex items-center gap-2">
										<span className="text-slate-600 text-xs">Indent</span>
										<span className="bg-blue-100 text-slate-900 text-xs font-black px-2.5 py-0.5 rounded-full border border-blue-200">
											#{selectedHistory.indentNo}
										</span>
									</DialogDescription>
								</div>

								{/* Body */}
								<div className="overflow-y-auto max-h-[60vh] p-5 space-y-3 bg-gray-50/60">
									<p className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1 flex items-center gap-2">
										<span className="inline-block w-4 h-px bg-gray-300"></span>
										Drag to reorder vendors
										<span className="inline-block w-4 h-px bg-gray-300"></span>
									</p>

									<div className="space-y-2.5">
										{orderedHistoryIndices.map((originalIndex, i) => {
											const vendor = selectedHistory.vendors[originalIndex];
											const rate = effectiveRate(vendor);
											const tax = parseFloat(vendor[5]) || 0;
											const total = rate;

											const rankColors = ["#0866DC", "#7C3AED", "#EA580C"];

											const validTotals = selectedHistory.vendors
												.map((v) => {
													const r = parseFloat(v[1]) || 0;
													const t = parseFloat(v[5]) || 0;
													return v[3] === "Basic Rate" ? r * (1 + t / 100) : r;
												})
												.filter((t) => t > 0);
											const minTotal = Math.min(...validTotals);
											const maxTotal = Math.max(...validTotals);
											const isMin = total === minTotal;
											const isMax = total === maxTotal && maxTotal !== minTotal;

											return (
												<div
													key={originalIndex}
													draggable
													onDragStart={(e) => {
														e.dataTransfer.setData("sourceId", i.toString());
													}}
													onDragOver={handleDragOver}
													onDrop={(e) => handleHistoryDrop(e, i)}
													className={`group flex items-center gap-3 p-2 rounded-lg border transition-colors cursor-grab active:cursor-grabbing border-l-[3px]
                                                        bg-white border-[var(--theme-border,#D5E3F5)] hover:bg-[var(--theme-wash,#EFF6FF)]
                                                    `}
													style={{
														borderLeftColor: rankColors[i] ?? "#94a3b8",
													}}
												>
													{/* Rank indicator */}
													<div
														className="flex flex-col items-center justify-center w-9 h-9 rounded-md bg-white border flex-shrink-0"
														style={{ borderColor: rankColors[i] ?? "#94a3b8" }}
													>
														<span className="text-[8px] font-black text-gray-500">
															T{i + 1}
														</span>
													</div>

													{/* Vendor info */}
													<div className="flex-1 min-w-0">
														<h4 className="font-black text-sm text-gray-800 break-words">
															{vendor[0]}
														</h4>
														<div className="flex items-center gap-1.5 mt-1 flex-wrap">
															<span className="text-[9px] font-bold text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded uppercase tracking-wide">
																{vendor[3]}
															</span>
															{vendor[10] && (
																<span className="text-[9px] font-bold text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded uppercase tracking-wide">
																	{vendor[10]}
																</span>
															)}
														</div>
													</div>

													{/* Rate */}
													<div className="text-right flex-shrink-0">
														<p
															className={`text-base font-black leading-tight ${isMin ? "text-green-600" : isMax ? "text-red-500" : "text-gray-700"}`}
														>
															₹{total.toLocaleString("en-IN")}
														</p>
														<p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest mt-0.5">
															Effective Rate
														</p>
													</div>

													{/* Drag handle dots */}
													<div className="flex flex-col gap-0.5 ml-1 opacity-30 group-hover:opacity-60 transition-opacity flex-shrink-0">
														{[...Array(3)].map((_, di) => (
															<div key={di} className="flex gap-0.5">
																<div className="w-1 h-1 rounded-full bg-gray-500"></div>
																<div className="w-1 h-1 rounded-full bg-gray-500"></div>
															</div>
														))}
													</div>
												</div>
											);
										})}
									</div>
								</div>

								{/* Footer */}
								<div className="border-t bg-white px-5 py-4 flex items-center justify-end gap-3 shadow-[0_-1px_0_rgba(0,0,0,0.04)]">
									<DialogClose asChild>
										<Button
											variant="outline"
											type="button"
											className="font-semibold"
										>
											Close
										</Button>
									</DialogClose>
									<Button
										type="submit"
										disabled={historyUpdateForm.formState.isSubmitting}
										className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 shadow-none"
									>
										{historyUpdateForm.formState.isSubmitting && (
											<Loader size={16} color="white" className="mr-2" />
										)}
										Apply Rank Updates
									</Button>
								</div>
							</form>
						</Form>
					</DialogContent>
				)}
			</Dialog>
		</div>
	);
};
