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
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
// import { toast } from "sonner";
import { toast } from "react-toastify";
import { PuffLoader as Loader } from "react-spinners";
import {
	Search,
	ListFilter,
	Download,
	ChevronDown,
	ChevronUp,
	ShieldCheck,
	Pencil,
	CheckCircle,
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
	department: string;
	firmNameMatch: string;
	product: string;
	vendor: [string, string];
	date: string;
	rank: string;
	quantity: number;
	uom: string;
	areaOfUse: string;
}

const managementStyles = `
#root .mgmt-page {padding:12px 24px;min-width:0;width:100%;box-sizing:border-box;}
#root .mgmt-layout {display:flex;flex-direction:column;gap:12px;min-width:0;width:100%;}
#root .mgmt-heading, #root .mgmt-table-panel {margin:0!important;padding:0!important;min-width:0;width:100%;}
#root .mgmt-heading>div>div:first-child {min-height:76px;padding:12px 16px;}
#root .mgmt-table-panel>div {padding:0!important;gap:8px;min-width:0;}
#root .mgmt-toolbar {position:relative;z-index:40;flex-wrap:nowrap;}
#root .mgmt-toolbar :is(input,button[role=tab],.mgmt-toolbar-button) {height:30px!important;min-height:30px!important;max-height:30px!important;box-sizing:border-box;padding-block:0!important;font-size:12px!important;border-radius:6px!important;line-height:1.2;}
#root .mgmt-search {min-width:100px;}
#root .mgmt-search input {padding-left:30px!important;padding-right:26px!important;}
#root .mgmt-toolbar .mgmt-tabs {height:30px!important;min-height:30px!important;background:transparent!important;border-radius:6px!important;}
#root .mgmt-toolbar button[role=tab] {padding-inline:10px!important;white-space:nowrap;}
#root .mgmt-toolbar button[role=tab][data-state=active] {background:var(--theme-primary,#0866dc)!important;color:white!important;}
#root .mgmt-toolbar-button {display:inline-flex;align-items:center;gap:6px;white-space:nowrap;padding-inline:10px;border:1px solid var(--theme-border,#d5e3f5);background:var(--theme-surface,#fff)!important;color:var(--theme-text,#10243e)!important;}
#root .mgmt-toolbar-button:is(:hover,[aria-expanded=true]) {background:var(--theme-tint,#e8f2ff)!important;color:var(--theme-link,#0866dc)!important;}
#root .mgmt-filter-panel {position:absolute;right:0;top:calc(100% + 6px);width:260px;max-width:80vw;max-height:65vh;overflow:auto;padding:12px;border:1px solid var(--theme-border,#d5e3f5);border-radius:10px;background:var(--theme-surface,#fff);color:var(--theme-text,#10243e);box-shadow:0 8px 24px #16366020;font-size:12px;}
#root .mgmt-filter-panel label {display:grid;gap:4px;margin:8px 0;font-weight:500;}
#root .mgmt-filter-panel :is(input,select) {width:100%;height:30px!important;min-height:30px!important;padding:3px 7px!important;border-radius:6px!important;font-size:12px!important;color:var(--theme-text,#10243e)!important;background:var(--theme-surface,#fff)!important;}
#root .mgmt-filter-panel select {cursor:pointer;}
#root .mgmt-clear {font-size:11px;color:var(--theme-link,#0866dc)!important;background:transparent!important;}
#root .mgmt-clear:hover {background:var(--theme-tint,#e8f2ff)!important;color:var(--theme-text,#10243e)!important;}
#root .mgmt-apply {width:100%;height:30px;padding:0 10px;background:var(--theme-primary,#0866dc)!important;color:white!important;}
#root .mgmt-frame {width:100%;min-height:0!important;height:auto!important;overflow:auto!important;}
#root .mgmt-frame table {width:100%;min-width:max-content!important;margin:0;font-size:12px!important;}
#root .mgmt-frame thead {position:sticky;top:0;z-index:20;}
#root .mgmt-frame th {height:32px!important;padding:4px 6px!important;white-space:nowrap;}
#root .mgmt-frame tbody tr {height:30px!important;}
#root .mgmt-frame td {padding:3px 6px!important;line-height:1.25!important;vertical-align:middle;border-bottom:.5px solid var(--theme-border,#e2e8f0)!important;}
#root .mgmt-frame tbody tr:nth-child(odd) {--mgmt-row:var(--theme-surface,#fff);}
#root .mgmt-frame tbody tr:nth-child(even) {--mgmt-row:#f8fafc;}
html[data-night] #root .mgmt-frame tbody tr:nth-child(even) {--mgmt-row:var(--theme-wash,#26332d);}
#root .mgmt-frame tbody tr:hover {--mgmt-row:var(--theme-tint,#e8f2ff);}
#root .mgmt-frame tbody td {background:var(--mgmt-row)!important;}
#root .mgmt-sticky-action .mgmt-frame :is(th,td)[data-column-id="action"] {position:sticky;left:0;z-index:12;}
#root .mgmt-sticky-action .mgmt-frame th[data-column-id="action"] {background:var(--theme-table-head,#eaf2fc)!important;z-index:22;}
#root .mgmt-frame .mgmt-action {height:24px!important;min-height:24px!important;max-height:24px!important;padding:0 8px!important;line-height:1.2!important;font-size:12px!important;border-radius:5px!important;color:var(--theme-link,#0866dc)!important;background:var(--theme-surface,#fff)!important;}
#root .mgmt-frame .mgmt-action:hover {background:var(--theme-tint,#e8f2ff)!important;}
#root .mgmt-frame td[colspan] {height:100px!important;}
#root .mgmt-page :is(button,a,[role=tab]), .mgmt-dialog :is(button,[role=combobox]) {cursor:pointer;}
#root .mgmt-page :disabled,.mgmt-dialog :disabled {cursor:not-allowed;}

#root .mgmt-vendor-toggle {height:24px!important;min-height:24px!important;max-height:24px!important;display:inline-flex;align-items:center;gap:5px;padding:0 6px;color:var(--theme-link,#0866dc);border:1px solid var(--theme-border,#d5e3f5);border-radius:5px!important;background:var(--theme-tint,#eff6ff);font-size:12px;cursor:pointer;}
#root .mgmt-vendor-details {display:grid;gap:3px;padding:5px 0;white-space:normal;min-width:160px;}
#root .mgmt-toolbar {gap:8px;}
.mgmt-ranking-dialog {color:var(--theme-text,#10243e);background:var(--theme-surface,#fff);}
.mgmt-ranking-dialog button {cursor:pointer;}
.mgmt-ranking-dialog button:disabled {cursor:not-allowed;}
@media(max-width:700px){#root .mgmt-page{padding:10px 12px;}#root .mgmt-toolbar{gap:4px;}#root .mgmt-toolbar-button{padding-inline:6px;}}

.mgmt-dialog {background:var(--theme-surface,#fff)!important;color:var(--theme-text,#10243e)!important;max-height:90vh;overflow:auto;}
.mgmt-dialog button {cursor:pointer;border-radius:6px!important;}
.mgmt-dialog button:disabled {cursor:not-allowed;}
.mgmt-dialog .mgmt-primary {background:#0866dc!important;color:white!important;}
.mgmt-dialog .mgmt-primary:hover:not(:disabled) {background:#0755b8!important;color:white!important;}
.mgmt-dialog .mgmt-detail {color:var(--theme-text,#475569)!important;background:transparent!important;}
.mgmt-dialog .mgmt-detail:hover {color:var(--theme-link,#0866dc)!important;background:var(--theme-wash,#eff6ff)!important;}
.mgmt-dialog .mgmt-rate-input {height:34px!important;min-height:34px!important;border-radius:6px!important;}
#root .mgmt-toolbar button {cursor:pointer;}
#root .mgmt-toolbar button:disabled {cursor:not-allowed;}
#root .mgmt-filter-panel button {cursor:pointer;}
#root .mgmt-toolbar :is(input,.mgmt-toolbar-button) {height:34px!important;min-height:34px!important;max-height:34px!important;}
#root .mgmt-toolbar .mgmt-tabs {height:34px!important;min-height:34px!important;background:var(--theme-wash,#edf2f7)!important;border:1px solid var(--theme-border,#dce4ee);border-radius:999px!important;padding:3px!important;}
#root .mgmt-toolbar .mgmt-tabs button[role=tab] {height:26px!important;min-height:26px!important;max-height:26px!important;border-radius:999px!important;background:transparent!important;color:var(--theme-text,#475569)!important;-webkit-text-fill-color:var(--theme-text,#475569)!important;box-shadow:none!important;}
#root .mgmt-toolbar .mgmt-tabs button[role=tab][data-state=active] {background:var(--theme-surface,#fff)!important;color:var(--theme-text,#172b45)!important;-webkit-text-fill-color:var(--theme-text,#172b45)!important;box-shadow:0 1px 3px #172b451a!important;}
#root .mgmt-frame table {table-layout:fixed!important;width:max-content!important;min-width:100%!important;border-collapse:separate;border-spacing:0;}
#root .mgmt-frame :is(th,td)[data-column-id] {width:110px;min-width:110px;max-width:110px;box-sizing:border-box;border-right:1px solid var(--theme-border,#dce4ee)!important;white-space:nowrap;text-align:left;}
#root .mgmt-frame th {height:34px!important;background:var(--theme-table-head,#eaf2fc)!important;}
#root .mgmt-frame tbody tr {height:32px!important;}
#root .mgmt-frame td {padding:2px 6px!important;overflow:hidden;text-overflow:ellipsis;}
#root .mgmt-frame th[data-column-id] > div > div:first-child {justify-content:flex-start!important;}
#root .mgmt-frame th[data-column-id] span {text-align:left!important;}
#root .mgmt-frame :is(th,td)[data-column-id="product"] {width:120px!important;min-width:120px!important;max-width:120px!important;}
#root .mgmt-frame .mgmt-product-text {display:block;width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
#root .mgmt-frame :is(th,td)[data-column-id="date"] {width:145px;min-width:145px;max-width:145px;}
#root .mgmt-frame :is(th,td)[data-column-id="quantity"] {width:80px;min-width:80px;max-width:80px;text-align:right;}
#root .mgmt-frame th[data-column-id="quantity"] > div > div:first-child {justify-content:flex-end!important;}
#root .mgmt-frame :is(th,td):is([data-column-id="action"],[data-column-id="Action"],[data-column-id="vendors"]) {text-align:center;}
#root .mgmt-frame th:is([data-column-id="action"],[data-column-id="Action"],[data-column-id="vendors"]) > div > div:first-child {justify-content:center!important;}
#root .mgmt-frame :is(th,td)[data-column-id="vendors"] {width:190px;min-width:190px;max-width:190px;}
#root .mgmt-frame .mgmt-vendor-toggle {background:var(--theme-surface,white)!important;}
/* Keep full header labels and their sorting controls visible. */
#root .mgmt-frame th[data-column-id] {overflow:visible!important;text-overflow:clip!important;white-space:nowrap!important;}
#root .mgmt-frame th[data-column-id] > div > div:first-child {min-width:max-content!important;}
#root .mgmt-frame th[data-column-id] span {overflow:visible!important;text-overflow:clip!important;white-space:nowrap!important;}
#root .mgmt-frame th[data-column-id] > div > div:nth-child(2) {width:18px!important;min-width:18px!important;}
#root .mgmt-frame :is(th,td)[data-column-id="plannedDate"] {width:130px!important;min-width:130px!important;max-width:130px!important;}
#root .mgmt-frame :is(th,td)[data-column-id="quantity"] {width:100px!important;min-width:100px!important;max-width:100px!important;}
#root .mgmt-frame :is(th,td)[data-column-id="areaOfUse"] {width:125px!important;min-width:125px!important;max-width:125px!important;}
#root .mgmt-frame :is(th,td)[data-column-id="firmNameMatch"] {width:125px!important;min-width:125px!important;max-width:125px!important;}
#root .mgmt-frame :is(th,td)[data-column-id="indentNo"] {width:120px!important;min-width:120px!important;max-width:120px!important;}
#root .mgmt-frame th[data-column-id="quantity"] span {text-align:right!important;}
#root .mgmt-frame th[data-column-id="action"] span,#root .mgmt-frame th[data-column-id="vendors"] span {text-align:center!important;}
#root .mgmt-table-panel:not(.mgmt-sticky-action) .mgmt-frame :is(th,td)[data-column-id="action"] {position:static!important;left:auto!important;}

#root .mgmt-frame table {width:1315px!important;min-width:1315px!important;}
#root .mgmt-sticky-action .mgmt-frame table {width:1425px!important;min-width:1425px!important;}
#root .mgmt-frame :is(th,td)[data-column-id="vendor"] {width:250px!important;min-width:250px!important;max-width:250px!important;}
#root .mgmt-frame .mgmt-product-text {max-width:106px!important;}
#root .mgmt-frame th[data-column-id="action"] {top:0;}

#root .mgmt-table-panel[data-state="active"] .mgmt-frame table:has(th[data-column-id="vendors"]) {width:1385px!important;min-width:1385px!important;}
#root .mgmt-sticky-action[data-state="active"] .mgmt-frame table:has(th[data-column-id="vendors"]) {width:1495px!important;min-width:1495px!important;}

`;

function effectiveRate(v: RateApprovalData["vendors"][number]) {
	const rate = parseFloat(v[1]) || 0;
	return v[3] === "Basic Rate"
		? rate * (1 + (parseFloat(v[5]) || 0) / 100)
		: rate;
}
const money = (n: number) =>
	n.toLocaleString("en-IN", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});
function RankTag({ rank }: { rank: string }) {
	const colors: Record<string, [string, string]> = {
		T1: ["#DBEAFE", "#0866DC"],
		T2: ["#F3E8FF", "#7C3AED"],
		T3: ["#FFEDD5", "#EA580C"],
	};
	const [background, color] = colors[rank] || ["#F1F5F9", "#475569"];
	return (
		<span
			className="inline-block rounded px-1.5 py-0.5 text-xs whitespace-nowrap"
			style={{ background, color }}
		>
			{rank || "Not Ranked"}
		</span>
	);
}
function VendorDetails({ vendors }: { vendors: RateApprovalData["vendors"] }) {
	const [expanded, setExpanded] = useState(false);
	return (
		<div>
			<button
				type="button"
				className="mgmt-vendor-toggle"
				aria-expanded={expanded}
				onClick={(e) => {
					e.stopPropagation();
					setExpanded((v) => !v);
				}}
			>
				{vendors.length} {vendors.length === 1 ? "Vendor" : "Vendors"}{" "}
				{expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
			</button>
			{expanded && (
				<div className="mgmt-vendor-details">
					{vendors.map((v, i) => (
						<div key={i} className="flex items-center gap-2 text-xs">
							<RankTag rank={v[8]} />
							<span className="flex-1">{v[0]}</span>
							<span className="whitespace-nowrap">
								₹{money(parseFloat(v[1]) || 0)}
							</span>
						</div>
					))}
				</div>
			)}
		</div>
	);
}

function VendorComparisonRow({
	vendor: v,
	index,
	total,
	color,
	selected,
	expanded,
	alternate,
	onSelect,
	onToggle,
}: {
	vendor: RateApprovalData["vendors"][number];
	index: number;
	total: number;
	color: string;
	selected: boolean;
	expanded: boolean;
	alternate: boolean;
	onSelect: () => void;
	onToggle: () => void;
}) {
	return (
		<>
			<tr
				className="border-b border-slate-200"
				style={{
					background: selected ? "#E8F2FF" : alternate ? "#F8FAFC" : "#FFFFFF",
				}}
			>
				<td className="px-2 py-1.5">
					<input
						type="radio"
						name="management-vendor"
						id={`mgmt-vendor-${index}`}
						checked={selected}
						onChange={onSelect}
						aria-label={`Select ${v[0]}`}
						style={{
							width: 16,
							height: 16,
							minHeight: 0,
							accentColor: "#0866DC",
							cursor: "pointer",
						}}
					/>
				</td>
				<td className="px-2 py-1.5">
					<label
						htmlFor={`mgmt-vendor-${index}`}
						className="font-medium cursor-pointer"
					>
						{v[0]}
					</label>
					<button
						type="button"
						onClick={onToggle}
						aria-expanded={expanded}
						className="mgmt-detail flex items-center gap-1 text-xs"
					>
						Details{" "}
						{expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
					</button>
				</td>
				<td className="px-2 py-1.5">
					<RankTag rank={v[8]} />
				</td>
				<td className="px-2 py-1.5 whitespace-nowrap">
					₹{money(parseFloat(v[1]) || 0)}
				</td>
				<td className="px-2 py-1.5">{v[5]}%</td>
				<td
					className="px-2 py-1.5 font-semibold whitespace-nowrap"
					style={{ color }}
				>
					₹{money(total)}
				</td>
			</tr>
			{expanded && (
				<tr>
					<td colSpan={6} className="bg-slate-50 p-3">
						<div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
							{[
								["Payment Term", v[2]],
								["Advance %", v[11]],
								["Delivery", v[9] ? `${v[9]} days` : ""],
								["Quotation No.", v[6]],
								["Quotation Date", v[7]],
								["Make", v[10]],
								["Transport", v[12]],
								["Rate Type", v[3]],
								["With Tax", v[4]],
							].map(([label, value]) => (
								<div key={label}>
									<div className="text-slate-500">{label}</div>
									<div className="break-words">{value || "—"}</div>
								</div>
							))}
						</div>
					</td>
				</tr>
			)}
		</>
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
			...("vendors" in r ? r.vendors.flat() : [...r.vendor, r.rank]),
		]
			.join(" ")
			.toLowerCase()
			.includes(search.trim().toLowerCase());
	const filterCount = Object.values(filters).filter(Boolean).length;
	const [details, setDetails] = useState<number[]>([]);
	const downloadCsv = () => {
		const rows = activeData.filter(matches);
		if (!rows.length) { toast.warning("No records to export"); return; }
		try {
		const common = [
			"Indent No.",
			"Timestamp",
			"Firm",
			"Indenter",
			"Category",
			"Product",
			"Quantity",
			"UOM",
			"Area of Use",
		];
		const vendorFields = [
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
			"Advance %",
			"Transport",
		];
		const headers = pending
			? [
					...common,
					"Planned Date",
					"Comparison Sheet",
					...Array.from({ length: 3 }, (_, i) =>
						vendorFields.map((h) => `Vendor ${i + 1} ${h}`),
					).flat(),
				]
			: [...common, "Approved Vendor", "Approved Rate", "Technical Rank"];
		const csv = (value: unknown) => {
			const text = String(value ?? "");
			return (
				'"' +
				(/^[=+@\-\t\r]/.test(text) ? "'" + text : text).replace(/"/g, '""') +
				'"'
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
				...("vendors" in r
					? [
							r.plannedDate,
							r.comparisonSheet,
							...Array.from(
								{ length: 3 },
								(_, i) => r.vendors[i] ?? Array(13).fill(""),
							).flat(),
						]
					: [...r.vendor, r.rank]),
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
		a.download = `management-approval-${activeTab}.csv`;
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		toast.success("CSV export started successfully!");
		} catch (error) { console.error(error); toast.error("CSV export failed"); }
	};

	// Fetch pending three party approvals from Supabase
	const fetchPendingApprovals = async () => {
		if (!supabaseEnabled) return;

		try {
			setDataLoading(true);
			let query = supabase
				.from("indent")
				.select("*")
				.not("planned4", "is", null)
				.is("approved_vendor_name", null)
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
					.filter((r) => r.vendor1_rank || r.vendor2_rank || r.vendor3_rank)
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
							plannedDate: r.planned4
								? formatDate(new Date(r.planned4))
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
									r.advance_percent1 || "",
									r.transport_type1 || "",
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
									r.advance_percent2 || "",
									r.transport_type2 || "",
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
									r.advance_percent3 || "",
									r.transport_type3 || "",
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
				.not("planned4", "is", null)
				.not("approved_vendor_name", "is", null)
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
					.filter((r) => r.approved_vendor_name)
					.map(
						(r): HistoryData => ({
							id: r.id,
							indentNo: r.indent_number || "",
							firmNameMatch: r.firm_name_match || r.firm_name || "",
							indenter: r.indenter_name || "",
							department: r.category || "",
							product: r.product_name || "",
							date: formatDateTime(new Date(r.timestamp)).replace(/\//g, "-"),
							vendor: [
								r.approved_vendor_name || "",
								r.approved_rate?.toString() || "0",
							],
							rank: r.vendor_rate || "",
							quantity: r.approved_quantity || r.quantity || 0,
							uom: r.uom || "",
							areaOfUse: r.area_of_use || "",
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
								<div>
									<Button
										variant="outline"
										className="mgmt-action"
										onClick={() => {
											setSelectedHistory(null);
											form.reset();
											setDetails([]);
											setSelectedIndent(indent);
											setOpenDialog(true);
										}}
									>
										Approve
									</Button>
								</div>
							);
						},
					},
				], "pending", "approve")),
		{ accessorKey: "date", header: "Timestamp" },
		{ accessorKey: "indentNo", header: "Indent No." },
		{ accessorKey: "firmNameMatch", header: "Firm Name" },
		{ accessorKey: "indenter", header: "Indenter" },
		{ accessorKey: "department", header: "Category" },
		{ accessorKey: "product", header: "Product", size: 120, minSize: 120, maxSize: 120, cell: ({ getValue }) => <span className="mgmt-product-text" title={String(getValue() ?? "")}>{String(getValue() ?? "")}</span> },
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
								<div>
									<Button
										variant="outline"
										className="mgmt-action"
										onClick={() => {
											setSelectedIndent(null);
											setSelectedHistory(indent);
											setOpenDialog(true);
										}}
									>
										Update
									</Button>
								</div>
							);
						},
					},
				], "history", "write")),
		{ accessorKey: "date", header: "Timestamp" },
		{ accessorKey: "indentNo", header: "Indent No." },
		{ accessorKey: "firmNameMatch", header: "Firm Name" },
		{ accessorKey: "indenter", header: "Indenter" },
		{ accessorKey: "department", header: "Category" },
		{ accessorKey: "product", header: "Product", size: 120, minSize: 120, maxSize: 120, cell: ({ getValue }) => <span className="mgmt-product-text" title={String(getValue() ?? "")}>{String(getValue() ?? "")}</span> },
		{ accessorKey: "quantity", header: "Quantity" },
		{ accessorKey: "uom", header: "UOM" },
		{ accessorKey: "areaOfUse", header: "Area of Use" },
		{
			accessorKey: "vendor",
			header: "Approved Vendor",
			cell: ({ row }) => (
				<div className="flex items-center gap-2 whitespace-nowrap">
					<span>{row.original.vendor[0]}</span>
					<span>₹{row.original.vendor[1]}</span>
					<RankTag rank={row.original.rank} />
				</div>
			),
		},
	];

	const schema = z.object({
		vendor: z.coerce.number(),
	});

	const form = useForm<z.infer<typeof schema>>({
		resolver: zodResolver(schema),
		defaultValues: {
			vendor: undefined,
		},
	});

	async function onSubmit(values: z.infer<typeof schema>) {
		try {
			const selectedVendor = selectedIndent?.vendors[values.vendor];
			if (!selectedVendor) return;

			const rate = parseFloat(selectedVendor[1]) || 0;

			const updates = {
				po_requred: "Yes", // Automatically set PO Required to Yes
				approved_vendor_name: selectedVendor[0] || "",
				approved_rate: rate.toString(), // Store base rate, not final rate
				approved_payment_term: selectedVendor[2] || "",
				approved_advance_percent: selectedVendor[11] || "",
				with_tax_or_not4: selectedVendor[3] === "Basic Rate" ? "No" : "Yes", // Map Basic Rate to No, With Tax to Yes
				tax_value4: selectedVendor[5] || "0",
				approved_quotation_no: selectedVendor[6] || "",
				approved_quotation_date: selectedVendor[7] || "",
				vendor_rate: selectedVendor[8] || "", // Store pre-assigned rank (T1/T2/T3)
			};

			const { error } = await supabase
				.from("indent")
				.update(updates)
				.eq("id", selectedIndent?.id);

			if (error) throw error;

			toast.success(`Approved vendor for ${selectedIndent?.indentNo}`);
			setOpenDialog(false);
			form.reset();

			// Refresh both tables
			fetchPendingApprovals();
			fetchCompletedApprovals();
		} catch (error) {
			console.error("Error approving vendor:", error);
			toast.error("Failed to update vendor");
		}
	}

	const historyUpdateSchema = z.object({
		rate: z.coerce.number(),
	});

	const historyUpdateForm = useForm<z.infer<typeof historyUpdateSchema>>({
		resolver: zodResolver(historyUpdateSchema),
		defaultValues: {
			rate: 0,
		},
	});

	useEffect(() => {
		if (selectedHistory) {
			historyUpdateForm.reset({
				rate: parseFloat(selectedHistory.vendor[1]) || 0,
			});
		}
	}, [selectedHistory, historyUpdateForm]);

	async function onSubmitHistoryUpdate(
		values: z.infer<typeof historyUpdateSchema>,
	) {
		try {
			const { error } = await supabase
				.from("indent")
				.update({ approved_rate: values.rate.toString() })
				.eq("id", selectedHistory?.id);

			if (error) throw error;

			toast.success(`Updated rate of ${selectedHistory?.indentNo}`);
			setOpenDialog(false);
			historyUpdateForm.reset({ rate: 0 });

			// Refresh history table
			fetchCompletedApprovals();
		} catch (err) {
			console.error("Error updating rate:", err);
			toast.error("Failed to update vendor");
		}
	}

	function onError(e: any) {
		console.log(e);
		toast.error("Please fill all required fields");
	}

	return (
		<div className="mgmt-page min-w-0">
			<style>{managementStyles}</style>
			<Dialog
				open={openDialog}
				onOpenChange={(open) => {
					setOpenDialog(open);
					if (!open) {
						setSelectedIndent(null);
						setSelectedHistory(null);
						form.reset();
						setDetails([]);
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
					className="mgmt-layout"
				>
					<div className="mgmt-heading">
						<Heading
							heading="Management Approval"
							subtext="Review quotations and approve the preferred vendor."
							theme="ice-blue"
							compactHeader
						>
							<ShieldCheck size={24} className="text-blue-600" />
						</Heading>
					</div>
					<div className="mgmt-toolbar flex items-center justify-between min-w-0">
						<div className="mgmt-search relative flex-1 max-w-xs">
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
									className="mgmt-toolbar-button"
									aria-expanded={filterOpen}
									onClick={() => setFilterOpen((x) => !x)}
								>
									<ListFilter size={14} /> Filter
									{filterCount ? ` (${filterCount})` : ""}
								</button>
								{filterOpen && (
									<div
										className="mgmt-filter-panel"
										role="group"
										aria-label="Approval filters"
									>
										<div className="flex items-center justify-between border-b pb-2">
											<strong>Filters</strong>
											<button
												type="button"
												className="mgmt-clear"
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
											className="mgmt-apply"
											onClick={() => setFilterOpen(false)}
										>
											Apply Filters
										</button>
									</div>
								)}
							</div>
							<button
								type="button"
								className="mgmt-toolbar-button"
								onClick={downloadCsv}
								disabled={dataLoading}
							>
								<Download size={14} /> CSV
							</button>
							<TabsList className="mgmt-tabs flex items-center gap-1 p-0">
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
						className={`mgmt-table-panel ${canStoreAct("pending", "approve") ? "mgmt-sticky-action" : ""}`}
					>
						<DataTable
							compact
							visibleRows={8}
							paginationSize={8}
							totalRecords={tableData.length}
							className="mgmt-frame"
							data={tableData.filter(matches)}
							columns={columns}
							searchFields={[]}
							dataLoading={dataLoading}
						/>
					</TabsContent>
					<TabsContent
						value="history"
						className={`mgmt-table-panel ${canStoreAct("history") ? "mgmt-sticky-action" : ""}`}
					>
						<DataTable
							compact
							visibleRows={8}
							paginationSize={8}
							totalRecords={historyData.length}
							className="mgmt-frame"
							data={historyData.filter(matches)}
							columns={historyColumns}
							searchFields={[]}
							dataLoading={dataLoading}
						/>
					</TabsContent>
				</Tabs>

				{selectedIndent && (
					<DialogContent className="mgmt-dialog w-[95vw] max-w-3xl p-4 gap-3 rounded-xl border border-blue-100">
						<Form {...form}>
							<form
								onSubmit={form.handleSubmit(onSubmit, onError)}
								className="grid gap-3"
							>
								<div className="flex items-center gap-3 pr-6">
									<div className="size-10 rounded-lg bg-blue-100 text-blue-700 grid place-items-center">
										<ShieldCheck size={22} />
									</div>
									<div>
										<DialogTitle className="text-lg text-slate-900">
											Management Approval
										</DialogTitle>
										<DialogDescription className="text-xs text-slate-500">
											Select and approve the preferred vendor.
										</DialogDescription>
									</div>
								</div>
								<div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-lg border border-blue-100 bg-slate-50 p-3 text-xs">
									{[
										["Indent No.", selectedIndent.indentNo],
										["Firm", selectedIndent.firmNameMatch],
										["Category", selectedIndent.department],
										["Product", selectedIndent.product],
										[
											"Quantity",
											`${selectedIndent.quantity} ${selectedIndent.uom}`,
										],
										["Indenter", selectedIndent.indenter],
									].map(([label, value]) => (
										<div key={label}>
											<div className="text-slate-500 mb-1">{label}</div>
											<div className="font-medium text-slate-900 break-words">
												{value || "—"}
											</div>
										</div>
									))}
								</div>
								<h3 className="text-sm font-semibold">Vendor Comparison</h3>
								<div className="rounded-lg border border-blue-100 overflow-x-auto">
									<table className="w-full min-w-[520px] text-xs text-left">
										<thead className="bg-[var(--theme-wash,#EAF2FC)] text-slate-700">
											<tr>
												{[
													"Select",
													"Vendor",
													"Rank",
													"Basic Rate",
													"GST",
													"Eff. Rate",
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
											{(() => {
												const sorted = selectedIndent.vendors
													.map((v, i) => ({ v, i, total: effectiveRate(v) }))
													.sort((a, b) => a.total - b.total);
												const valid = sorted
													.map((x) => x.total)
													.filter((x) => x > 0);
												const min = valid.length ? Math.min(...valid) : -1;
												const max = valid.length ? Math.max(...valid) : -1;
												return sorted.map(({ v, i, total }, pos) => {
													const chosen = form.watch("vendor") === i;
													return (
														<VendorComparisonRow
															key={i}
															vendor={v}
															index={i}
															total={total}
															color={
																total === min
																	? "#15803D"
																	: total === max && max !== min
																		? "#DC2626"
																		: "#10243E"
															}
															selected={chosen}
															expanded={details.includes(i)}
															alternate={pos % 2 === 1}
															onSelect={() =>
																form.setValue("vendor", i, {
																	shouldValidate: true,
																	shouldDirty: true,
																})
															}
															onToggle={() =>
																setDetails((old) =>
																	old.includes(i)
																		? old.filter((x) => x !== i)
																		: [...old, i],
																)
															}
														/>
													);
												});
											})()}
										</tbody>
									</table>
								</div>
								<div className="flex gap-4 text-xs text-slate-500">
									<span className="flex items-center gap-1">
										<span className="size-2 rounded-full bg-green-600" />
										Lowest effective rate
									</span>
									<span className="flex items-center gap-1">
										<span className="size-2 rounded-full bg-red-600" />
										Highest effective rate
									</span>
								</div>
								{(() => {
									const v = selectedIndent.vendors[form.watch("vendor")];
									return v ? (
										<div className="rounded-lg bg-slate-50 border border-blue-100 p-3 grid gap-2">
											<div className="flex items-center gap-2 text-xs font-semibold">
												<CheckCircle size={16} className="text-blue-600" />
												Selected Vendor
												<span className="ml-auto">
													<RankTag rank={v[8]} />
												</span>
											</div>
											<div className="flex items-center justify-between gap-3 border-t border-blue-100 pt-2">
												<div>
													<div className="font-medium text-sm">{v[0]}</div>
													<div className="text-xs text-slate-500">{v[2]}</div>
												</div>
												<div className="text-right">
													<div className="text-lg font-semibold text-slate-900">
														₹{money(effectiveRate(v))}
													</div>
													<div className="text-xs text-slate-500">
														Effective unit rate
													</div>
												</div>
											</div>
										</div>
									) : null;
								})()}
								<div className="flex justify-end gap-2 border-t border-blue-100 pt-3">
									<DialogClose asChild>
										<Button type="button" variant="outline">
											Cancel
										</Button>
									</DialogClose>
									<Button
										type="submit"
										className="mgmt-primary"
										disabled={
											form.formState.isSubmitting ||
											!selectedIndent.vendors[form.watch("vendor")]
										}
									>
										{form.formState.isSubmitting && (
											<Loader size={14} color="white" />
										)}
										Save Approval
									</Button>
								</div>
							</form>
						</Form>
					</DialogContent>
				)}
				{selectedHistory && (
					<DialogContent className="mgmt-dialog w-[95vw] max-w-md p-4 gap-3 rounded-xl border border-blue-100">
						<Form {...historyUpdateForm}>
							<form
								onSubmit={historyUpdateForm.handleSubmit(
									onSubmitHistoryUpdate,
									onError,
								)}
								className="grid gap-3"
							>
								<div className="flex items-center gap-3 pr-6">
									<div className="size-9 grid place-items-center rounded-lg bg-blue-100 text-blue-700">
										<Pencil size={18} />
									</div>
									<div>
										<DialogTitle className="text-lg">
											Update Approved Rate
										</DialogTitle>
										<DialogDescription className="text-xs">
											Modify the approved vendor rate.
										</DialogDescription>
									</div>
								</div>
								<div className="grid grid-cols-2 gap-3 rounded-lg border border-blue-100 bg-slate-50 p-3 text-xs">
									<div>
										<div className="text-slate-500">Indent No.</div>
										<strong>{selectedHistory.indentNo}</strong>
									</div>
									<div>
										<div className="text-slate-500">Approved Vendor</div>
										<strong>{selectedHistory.vendor[0]}</strong>
									</div>
									<div>
										<div className="text-slate-500">Technical Rank</div>
										<RankTag rank={selectedHistory.rank} />
									</div>
									<div>
										<div className="text-slate-500">Previous Basic Rate</div>
										<strong>
											₹{money(parseFloat(selectedHistory.vendor[1]) || 0)}
										</strong>
									</div>
								</div>
								<label htmlFor="mgmt-new-rate" className="text-xs font-medium">
									New Basic Rate (₹)
								</label>
								<Input
									id="mgmt-new-rate"
									className="mgmt-rate-input"
									type="number"
									step="any"
									{...historyUpdateForm.register("rate")}
								/>
								<div className="flex justify-end gap-2 border-t border-blue-100 pt-3">
									<DialogClose asChild>
										<Button type="button" variant="outline">
											Cancel
										</Button>
									</DialogClose>
									<Button
										type="submit"
										className="mgmt-primary"
										disabled={historyUpdateForm.formState.isSubmitting}
									>
										{historyUpdateForm.formState.isSubmitting && (
											<Loader size={14} color="white" />
										)}
										Update Rate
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
