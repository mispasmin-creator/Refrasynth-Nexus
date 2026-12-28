import {
	CheckCircle,
	ClipboardCheck,
	Search,
	ListFilter,
	Download,
	ExternalLink,
	ShoppingCart,
	Clock,
	Package,
} from "lucide-react";
import Heading from "../element/Heading";
import { useEffect, useState, useRef, useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { formatDate, formatDateTime } from "@/lib/utils";
import DataTable from "../element/DataTable";
import { useAuth } from "@/context/AuthContext";
import { supabase, supabaseEnabled } from "@/lib/supabase";
// import { toast } from "sonner";
import { toast } from "react-toastify";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";

interface ApprovedPOData {
	date: string;
	plannedDate: string;
	indentNo: string;
	product: string;
	quantity: number;
	rate: number;
	uom: string;
	vendorName: string;
	paymentTerm: string;
	specifications: string;
	firmNameMatch: string;
	poRequired: string;
	poRequiredStatus: "Yes";
	expectedReqDate: string;
	expectedReqDateRaw: string | null;
	rawTimestamp: number;
}

interface CreatedPOData {
	poNumber: string;
	indentNo: string;
	firmNameMatch: string;
	product: string;
	vendorName: string;
	poQty: number;
	unit: string;
	rate: number;
	totalAmount: number;
	paymentTerms: string;
	deliveryDate: string;
	poDate: string;
	pdf: string;
	receivedQty: number;
	pendingQty: number;
	cancelQty: number;
	liftingStatus: string;
	liftPercent: number;
	rawPoDate: number;
}

const approvedPOStyles = `
#root .apo-page {padding:12px 24px;min-width:0;width:100%;box-sizing:border-box;}
#root .apo-layout {display:flex;flex-direction:column;gap:12px;min-width:0;width:100%;}
#root .apo-heading, #root .apo-table-panel {margin:0!important;padding:0!important;min-width:0;width:100%;}
#root .apo-heading>div>div:first-child {min-height:76px;padding:12px 16px;}
#root .apo-table-panel>div {padding:0!important;gap:8px;min-width:0;}
#root .apo-toolbar {position:relative;z-index:40;flex-wrap:nowrap;}
#root .apo-toolbar :is(input,button[role=tab],.apo-toolbar-button) {height:30px!important;min-height:30px!important;max-height:30px!important;box-sizing:border-box;padding-block:0!important;font-size:12px!important;border-radius:6px!important;line-height:1.2;}
#root .apo-search {min-width:100px;}
#root .apo-search input {padding-left:30px!important;padding-right:26px!important;}
#root .apo-toolbar .apo-tabs {height:30px!important;min-height:30px!important;background:transparent!important;border-radius:6px!important;}
#root .apo-toolbar button[role=tab] {padding-inline:10px!important;white-space:nowrap;}
#root .apo-toolbar button[role=tab][data-state=active] {background:var(--theme-surface,#fff)!important;color:var(--theme-text,#172b45)!important;}
#root .apo-toolbar-button {display:inline-flex;align-items:center;gap:6px;white-space:nowrap;padding-inline:10px;border:1px solid var(--theme-border,#d5e3f5);background:var(--theme-surface,#fff)!important;color:var(--theme-text,#10243e)!important;}
#root .apo-toolbar-button:is(:hover,[aria-expanded=true]) {background:var(--theme-tint,#e8f2ff)!important;color:var(--theme-link,#0866dc)!important;}
#root .apo-filter-panel {position:absolute;right:0;top:calc(100% + 6px);width:260px;max-width:80vw;max-height:65vh;overflow:auto;padding:12px;border:1px solid var(--theme-border,#d5e3f5);border-radius:10px;background:var(--theme-surface,#fff);color:var(--theme-text,#10243e);box-shadow:0 8px 24px #16366020;font-size:12px;}
#root .apo-filter-panel label {display:grid;gap:4px;margin:8px 0;font-weight:500;}
#root .apo-filter-panel :is(input,select) {width:100%;height:30px!important;min-height:30px!important;padding:3px 7px!important;border-radius:6px!important;font-size:12px!important;color:var(--theme-text,#10243e)!important;background:var(--theme-surface,#fff)!important;}
#root .apo-filter-panel select {cursor:pointer;}
#root .apo-clear {font-size:11px;color:var(--theme-link,#0866dc)!important;background:transparent!important;}
#root .apo-clear:hover {background:var(--theme-tint,#e8f2ff)!important;color:var(--theme-text,#10243e)!important;}
#root .apo-apply {width:100%;height:30px;padding:0 10px;background:var(--theme-primary,#0866dc)!important;color:white!important;}
#root .apo-frame {width:100%;min-height:0!important;height:auto!important;overflow:auto!important;}
#root .apo-frame table {width:100%;min-width:max-content!important;margin:0;font-size:12px!important;}
#root .apo-frame thead {position:sticky;top:0;z-index:20;}
#root .apo-frame th {height:32px!important;padding:4px 6px!important;white-space:nowrap;}
#root .apo-frame tbody tr {height:30px!important;}
#root .apo-frame td {padding:3px 6px!important;line-height:1.25!important;vertical-align:middle;border-bottom:.5px solid var(--theme-border,#e2e8f0)!important;}
#root .apo-frame tbody tr:nth-child(odd) {--apo-row:var(--theme-surface,#fff);}
#root .apo-frame tbody tr:nth-child(even) {--apo-row:#f8fafc;}
html[data-night] #root .apo-frame tbody tr:nth-child(even) {--apo-row:var(--theme-wash,#26332d);}
#root .apo-frame tbody tr:hover {--apo-row:var(--theme-tint,#e8f2ff);}
#root .apo-frame tbody td {background:var(--apo-row)!important;}

#root .apo-toolbar {gap:8px;}
#root .apo-page :is(button,a,select) {cursor:pointer;}
#root .apo-page :disabled {cursor:not-allowed;}
#root .apo-frame tbody tr {height:30px!important;}
#root .apo-frame td {padding:3px 6px!important;font-size:12px!important;}
#root .apo-frame td>div {font-size:12px;}
#root .apo-frame th {background:var(--theme-table-head,#EAF2FC)!important;color:var(--theme-text,#475569)!important;}
#root .apo-frame .apo-progress {min-width:112px;display:grid;gap:2px;line-height:12px;}
#root .apo-frame .apo-progress-track {height:4px;background:var(--theme-wash,#e2e8f0);border-radius:4px;overflow:hidden;}
#root .apo-frame .apo-progress-track>span {display:block;height:4px;border-radius:4px;}
#root .apo-frame .apo-status {display:inline-flex;align-items:center;white-space:nowrap;padding:2px 6px;border-radius:4px;font-size:11px;line-height:14px;}
#root .apo-frame a {color:var(--theme-link,#0866dc)!important;cursor:pointer;}
#root .apo-card {min-height:68px;box-sizing:border-box;}
#root .apo-toolbar .apo-controls {display:flex;align-items:center;gap:8px;flex-shrink:0;}
#root .apo-frame td[colspan] {height:100px!important;}
@media(max-width:700px){#root .apo-page{padding:10px 12px;}#root .apo-toolbar{gap:4px;}#root .apo-toolbar .apo-controls{gap:4px;}#root .apo-toolbar-button{padding-inline:6px;}}

#root .apo-page {font-family:Calibri,Arial,sans-serif;padding:12px;}
#root .apo-layout {gap:10px;}
#root .apo-toolbar {background:var(--theme-surface,#fff);border:1px solid var(--theme-border,#d9e3ef);border-radius:8px;padding:6px;flex-wrap:wrap;}
#root .apo-toolbar :is(input,.apo-toolbar-button) {height:34px!important;min-height:34px!important;max-height:34px!important;}
#root .apo-toolbar .apo-tabs {height:34px!important;min-height:34px!important;background:var(--theme-wash,#edf2f7)!important;border:1px solid var(--theme-border,#dce4ee)!important;border-radius:999px!important;padding:3px!important;gap:3px;}
#root .apo-toolbar .apo-tabs button[role=tab] {height:26px!important;min-height:26px!important;max-height:26px!important;border-radius:999px!important;background:transparent!important;color:var(--theme-text,#475569)!important;-webkit-text-fill-color:var(--theme-text,#475569)!important;box-shadow:none!important;border:1px solid transparent!important;}
#root .apo-toolbar .apo-tabs button[role=tab][data-state=active] {background:var(--theme-surface,#fff)!important;color:var(--theme-text,#172b45)!important;-webkit-text-fill-color:var(--theme-text,#172b45)!important;border-color:var(--theme-border,#dce4ee)!important;box-shadow:0 1px 2px #172b4510!important;}
#root .apo-toolbar .apo-tabs button[role=tab]:focus-visible {outline:2px solid var(--theme-border,#93b7f2);outline-offset:1px;}
#root .apo-frame table {table-layout:fixed!important;width:max-content!important;min-width:100%!important;border-collapse:separate;border-spacing:0;}
#root .apo-frame :is(th,td) {box-sizing:border-box;white-space:nowrap!important;overflow:hidden;text-overflow:ellipsis;border-right:1px solid var(--theme-border,#dce4ee)!important;border-bottom:1px solid var(--theme-border,#dce4ee)!important;text-align:left!important;}
#root .apo-frame th {height:34px!important;padding:0 6px!important;}
#root .apo-frame tbody tr,#root .apo-frame tbody td:not([colspan]) {height:32px!important;}
#root .apo-frame td {padding:0 6px!important;}
#root .apo-frame th>div>div:first-child {justify-content:flex-start!important;}
#root .apo-frame th>div>div:first-child>span {text-align:left!important;padding:0!important;}
#root .apo-frame th>div>div:last-child:not(:first-child) {width:12px!important;}
#root .apo-frame th svg {width:12px;height:12px;}
#root .apo-frame th {text-overflow:clip!important;}
#root .apo-frame th>div>div:first-child {min-width:max-content!important;}
#root .apo-frame th>div>div:first-child>span {white-space:nowrap!important;overflow:visible!important;text-overflow:clip!important;max-width:none!important;}
#root .apo-frame th>div {gap:4px;}
#root .apo-frame th>div>div:last-child:not(:first-child) {flex-shrink:0!important;}
#root .apo-frame .apo-cell {display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap!important;}
#root .apo-frame .apo-progress {min-width:0;gap:2px;}
#root .apo-frame .apo-progress-track {height:4px;}
#root .apo-frame td[colspan] {height:100px!important;text-align:center!important;}
#root .apo-card {min-height:68px;}
#root .apo-table-panel button:is(:hover,:active,:focus) {color:var(--theme-text,#334155)!important;-webkit-text-fill-color:var(--theme-text,#334155)!important;}
#root .apo-frame :is(th,td)[data-column-id="date"] {width:145px!important;min-width:145px!important;max-width:145px!important;}
#root .apo-frame :is(th,td)[data-column-id="poDate"] {width:145px!important;min-width:145px!important;max-width:145px!important;}
#root .apo-frame :is(th,td)[data-column-id="plannedDate"] {width:125px!important;min-width:125px!important;max-width:125px!important;}
#root .apo-frame :is(th,td)[data-column-id="expectedReqDate"] {width:130px!important;min-width:130px!important;max-width:130px!important;}
#root .apo-frame :is(th,td)[data-column-id="indentNo"] {width:140px!important;min-width:140px!important;max-width:140px!important;}
#root .apo-frame :is(th,td)[data-column-id="poNumber"] {width:125px!important;min-width:125px!important;max-width:125px!important;}
#root .apo-frame :is(th,td)[data-column-id="firmNameMatch"] {width:115px!important;min-width:115px!important;max-width:115px!important;}
#root .apo-frame :is(th,td)[data-column-id="product"] {width:120px!important;min-width:120px!important;max-width:120px!important;}
#root .apo-frame :is(th,td)[data-column-id="vendorName"] {width:135px!important;min-width:135px!important;max-width:135px!important;}
#root .apo-frame :is(th,td)[data-column-id="quantity"] {width:150px!important;min-width:150px!important;max-width:150px!important;}
#root .apo-frame :is(th,td)[data-column-id="rate"] {width:85px!important;min-width:85px!important;max-width:85px!important;}
#root .apo-frame :is(th,td)[data-column-id="uom"] {width:65px!important;min-width:65px!important;max-width:65px!important;}
#root .apo-frame :is(th,td)[data-column-id="paymentTerm"] {width:135px!important;min-width:135px!important;max-width:135px!important;}
#root .apo-frame :is(th,td)[data-column-id="paymentTerms"] {width:140px!important;min-width:140px!important;max-width:140px!important;}
#root .apo-frame :is(th,td)[data-column-id="specifications"] {width:140px!important;min-width:140px!important;max-width:140px!important;}
#root .apo-frame :is(th,td)[data-column-id="poRequiredStatus"] {width:130px!important;min-width:130px!important;max-width:130px!important;}
#root .apo-frame :is(th,td)[data-column-id="poQty"] {width:100px!important;min-width:100px!important;max-width:100px!important;}
#root .apo-frame :is(th,td)[data-column-id="receivedQty"] {width:130px!important;min-width:130px!important;max-width:130px!important;}
#root .apo-frame :is(th,td)[data-column-id="pendingQty"] {width:95px!important;min-width:95px!important;max-width:95px!important;}
#root .apo-frame :is(th,td)[data-column-id="cancelQty"] {width:105px!important;min-width:105px!important;max-width:105px!important;}
#root .apo-frame :is(th,td)[data-column-id="liftingStatus"] {width:115px!important;min-width:115px!important;max-width:115px!important;}
#root .apo-frame :is(th,td)[data-column-id="totalAmount"] {width:135px!important;min-width:135px!important;max-width:135px!important;}
#root .apo-frame :is(th,td)[data-column-id="deliveryDate"] {width:130px!important;min-width:130px!important;max-width:130px!important;}
#root .apo-frame :is(th,td):is([data-column-id="quantity"],[data-column-id="rate"],[data-column-id="poQty"],[data-column-id="pendingQty"],[data-column-id="cancelQty"],[data-column-id="totalAmount"]) {text-align:right!important;}
#root .apo-frame :is(th,td):is([data-column-id="quantity"],[data-column-id="rate"],[data-column-id="poQty"],[data-column-id="pendingQty"],[data-column-id="cancelQty"],[data-column-id="totalAmount"])>div:not(.apo-progress) {text-align:right!important;}
#root .apo-frame :is(th,td):is([data-column-id="quantity"],[data-column-id="rate"],[data-column-id="poQty"],[data-column-id="pendingQty"],[data-column-id="cancelQty"],[data-column-id="totalAmount"])>div>div:first-child {justify-content:flex-end!important;}
#root .apo-frame :is(th,td):is([data-column-id="quantity"],[data-column-id="rate"],[data-column-id="poQty"],[data-column-id="pendingQty"],[data-column-id="cancelQty"],[data-column-id="totalAmount"])>div>div:first-child>span {text-align:right!important;}
#root .apo-frame :is(th,td):is([data-column-id="poRequiredStatus"],[data-column-id="liftingStatus"]) {text-align:center!important;}
#root .apo-frame :is(th,td):is([data-column-id="poRequiredStatus"],[data-column-id="liftingStatus"])>div:not(.apo-progress) {text-align:center!important;}
#root .apo-frame :is(th,td):is([data-column-id="poRequiredStatus"],[data-column-id="liftingStatus"])>div>div:first-child {justify-content:center!important;}
#root .apo-frame :is(th,td):is([data-column-id="poRequiredStatus"],[data-column-id="liftingStatus"])>div>div:first-child>span {text-align:center!important;}
#root .apo-frame-pending table {width:1615px!important;min-width:1615px!important;}
#root .apo-frame-created table {width:1815px!important;min-width:1815px!important;}

`;

type PORecord = ApprovedPOData | CreatedPOData;
type FilterKey = "firm" | "vendor" | "product" | "uom" | "payment" | "status";
const emptyFilters: Record<FilterKey, string> = {
	firm: "",
	vendor: "",
	product: "",
	uom: "",
	payment: "",
	status: "",
};
function filterValue(row: PORecord, key: FilterKey): string {
	switch (key) {
		case "firm":
			return row.firmNameMatch;
		case "vendor":
			return row.vendorName;
		case "product":
			return row.product;
		case "uom":
			return "unit" in row ? row.unit : row.uom;
		case "payment":
			return "paymentTerms" in row ? row.paymentTerms : row.paymentTerm;
		case "status":
			return "liftingStatus" in row ? row.liftingStatus : "";
	}
}
function Status({ value }: { value: string }) {
	const color =
		value === "Complete" || value === "Yes"
			? ["#DCFCE7", "#15803D"]
			: value === "Partial"
				? ["#FEF3C7", "#B45309"]
				: value === "Pending"
					? ["#FEE2E2", "#DC2626"]
					: ["#F1F5F9", "#475569"];
	return (
		<span
			className="apo-status"
			style={{ background: color[0], color: color[1] }}
		>
			{value || "Pending"}
		</span>
	);
}

export default function ApprovedPOs() {
	const { user } = useAuth();

	const [approvedTableData, setApprovedTableData] = useState<ApprovedPOData[]>(
		[],
	);
	const [createdPOData, setCreatedPOData] = useState<CreatedPOData[]>([]);
	const [pendingLoading, setPendingLoading] = useState(false);
	const [createdLoading, setCreatedLoading] = useState(false);
	const [activeTab, setActiveTab] = useState("pending");
	const [search, setSearch] = useState("");
	const [filters, setFilters] = useState({ ...emptyFilters });
	const [filterOpen, setFilterOpen] = useState(false);
	const filterRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!filterOpen) return;
		const outside = (event: PointerEvent) => {
			if (!filterRef.current?.contains(event.target as Node))
				setFilterOpen(false);
		};
		const escape = (event: KeyboardEvent) => {
			if (event.key === "Escape") setFilterOpen(false);
		};
		document.addEventListener("pointerdown", outside);
		document.addEventListener("keydown", escape);
		return () => {
			document.removeEventListener("pointerdown", outside);
			document.removeEventListener("keydown", escape);
		};
	}, [filterOpen]);

	const fetchPendingPOs = async () => {
		if (!supabaseEnabled) return;
		try {
			setPendingLoading(true);

			const { data: poMasterData, error: poMasterError } = await supabase
				.from("po_master")
				.select("internal_code");
			if (poMasterError) throw poMasterError;

			const poMasterInternalCodes = new Set(
				(poMasterData || [])
					.filter((r) => r.internal_code)
					.map((r) => r.internal_code?.toString().trim())
					.filter(Boolean),
			);

			let query = supabase.from("indent").select("*").eq("po_requred", "Yes");
			if (user?.firmNameMatch?.toLowerCase() !== "all") {
				query = query.eq("firm_name", user.firmNameMatch);
			}
			const { data: indentData, error: indentError } = await query;
			if (indentError) throw indentError;

			const filteredData = (indentData || []).filter((sheet) => {
				const indentNumber = sheet.indent_number?.toString().trim();
				return !(indentNumber && poMasterInternalCodes.has(indentNumber));
			});

			const mappedData = filteredData
				.map((sheet) => {
					let formattedDate = "";
					let formattedPlannedDate = "";
					try {
						if (sheet.timestamp)
							formattedDate = formatDateTime(sheet.timestamp);
					} catch {}
					try {
						if (sheet.planned5)
							formattedPlannedDate = formatDate(sheet.planned5);
					} catch {}

					let rawExpected =
						sheet.expected_req_date || sheet.delivery_date || null;
					let formattedExpectedDate = "";
					if (rawExpected) {
						try {
							formattedExpectedDate = formatDate(new Date(rawExpected));
						} catch {}
					}

					return {
						date: formattedDate,
						plannedDate: formattedPlannedDate,
						indentNo: sheet.indent_number?.toString() || "",
						firmNameMatch: sheet.firm_name_match || "",
						product: sheet.product_name || "",
						quantity:
							Number(sheet.pending_po_qty) || Number(sheet.quantity) || 0,
						rate: Number(sheet.approved_rate) || Number(sheet.rate1) || 0,
						uom: sheet.uom || "",
						vendorName: sheet.approved_vendor_name || sheet.vendor_name1 || "",
						paymentTerm:
							sheet.approved_payment_term || sheet.payment_term1 || "",
						specifications: sheet.specifications || "",
						poRequired: sheet.po_requred?.toString() || "",
						poRequiredStatus: "Yes" as const,
						expectedReqDateRaw: rawExpected,
						expectedReqDate: formattedExpectedDate,
						rawTimestamp: sheet.timestamp
							? new Date(sheet.timestamp).getTime()
							: 0,
					};
				})
				.sort((a, b) => b.rawTimestamp - a.rawTimestamp);

			setApprovedTableData(mappedData);
		} catch (err) {
			console.error("Error fetching pending POs:", err);
			toast.error("Failed to fetch pending POs");
		} finally {
			setPendingLoading(false);
		}
	};

	const fetchCreatedPOs = async () => {
		if (!supabaseEnabled) return;
		try {
			setCreatedLoading(true);

			// Fetch all po_master records
			let poQuery = supabase
				.from("po_master")
				.select("*")
				.order("timestamp", { ascending: false });
			if (user?.firmNameMatch?.toLowerCase() !== "all") {
				poQuery = poQuery.eq("firm_name_match", user.firmNameMatch);
			}
			const { data: poData, error: poError } = await poQuery;
			if (poError) throw poError;

			const internalCodes = (poData || [])
				.map((r) => r.internal_code?.toString().trim())
				.filter(Boolean) as string[];

			// Read the existing row shape, as the shared indent reader does. Some
			// deployments omit optional lifting fields (e.g. received_quantity);
			// an explicit projection of a missing field rejects the entire query.
			let indentMap: Record<string, any> = {};
			if (internalCodes.length > 0) {
				const { data: indentData, error: indentError } = await supabase
					.from("indent")
					.select("*")
					.in("indent_number", internalCodes);
				if (indentError) throw indentError;
				(indentData || []).forEach((r: any) => {
					indentMap[r.indent_number?.toString().trim()] = r;
				});
			}

			// Fetch store_in records and aggregate qty per indent_no
			// liftedQty = indent.received_quantity + SUM(store_in.qty) for that indent
			let storeInSumMap: Record<string, number> = {};
			if (internalCodes.length > 0) {
				const { data: storeInData, error: storeInError } = await supabase
					.from("store_in")
					.select("indent_no, qty")
					.in("indent_no", internalCodes);
				if (storeInError) throw storeInError;
				(storeInData || []).forEach((r: any) => {
					const key = r.indent_no?.toString().trim();
					if (key)
						storeInSumMap[key] =
							(storeInSumMap[key] || 0) + (Number(r.qty) || 0);
				});
			}

			const mapped: CreatedPOData[] = (poData || []).map((r: any) => {
				const indentKey = r.internal_code?.toString().trim();
				const indent = indentMap[indentKey] || {};
				const poQty = Number(r.quantity) || 0;
				const cancelQty = Number(indent.cancel_qty) || 0;
				// liftedQty mirrors GetLift logic: indent.received_quantity + SUM(store_in.qty)
				const receivedQty =
					(Number(indent.received_quantity) || 0) +
					(storeInSumMap[indentKey] || 0);
				const effectiveQty = poQty - cancelQty;
				const pendingQty = Math.max(0, effectiveQty - receivedQty);
				const liftPercent =
					effectiveQty > 0
						? Math.min(100, Math.round((receivedQty / effectiveQty) * 100))
						: 0;

				let liftingStatus = indent.lifting_status || "";
				if (!liftingStatus) {
					if (liftPercent >= 100) liftingStatus = "Complete";
					else if (liftPercent > 0) liftingStatus = "Partial";
					else liftingStatus = "Pending";
				}

				let poDate = "";
				try {
					if (r.timestamp) poDate = formatDateTime(new Date(r.timestamp));
				} catch {}
				let deliveryDate = "";
				try {
					if (r.delivery_date)
						deliveryDate = formatDate(new Date(r.delivery_date));
				} catch {}

				return {
					poNumber: r.po_number || "",
					indentNo: r.internal_code || "",
					firmNameMatch: r.firm_name_match || "",
					product: r.product || "",
					vendorName: r.party_name || "",
					poQty,
					unit: r.unit || "",
					rate: Number(r.rate) || 0,
					totalAmount: Number(r.total_po_amount) || 0,
					paymentTerms: r.payment_terms || "",
					deliveryDate,
					poDate,
					pdf: r.pdf || "",
					receivedQty,
					pendingQty,
					cancelQty,
					liftingStatus,
					liftPercent,
					rawPoDate: r.timestamp ? new Date(r.timestamp).getTime() : 0,
				};
			});

			setCreatedPOData(mapped);
		} catch (err) {
			console.error("Error fetching created POs:", err);
			toast.error("Failed to fetch created POs");
		} finally {
			setCreatedLoading(false);
		}
	};

	useEffect(() => {
		fetchPendingPOs();
		fetchCreatedPOs();
	}, [user?.firmNameMatch]);

	const approvedColumns: ColumnDef<ApprovedPOData>[] = [
		{
			accessorKey: "date",
			header: "Timestamp",
			cell: ({ getValue }) => (
				<div className="apo-cell" title={String(getValue() ?? "")}>
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "plannedDate",
			header: "Planned Date",
			cell: ({ getValue }) => (
				<div className="apo-cell" title={String(getValue() ?? "")}>
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "expectedReqDate",
			header: "Expected Date",
			cell: ({ getValue }) => (
				<div className="apo-cell" title={String(getValue() ?? "")}>
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "indentNo",
			header: "Indent Number",
			cell: ({ getValue }) => (
				<div className="apo-cell" title={String(getValue() ?? "")}>
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "firmNameMatch",
			header: "Firm Name",
			cell: ({ getValue }) => (
				<div className="apo-cell" title={String(getValue() ?? "")}>
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "product",
			header: "Product",
			cell: ({ getValue }) => (
				<div className="apo-cell" title={String(getValue() ?? "")}>
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "quantity",
			header: "Pending PO Qty",
			cell: ({ getValue }) => (
				<div className="whitespace-nowrap">{(getValue() as number) || 0}</div>
			),
		},
		{
			accessorKey: "rate",
			header: "Rate",
			cell: ({ row }) => (
				<div className="whitespace-nowrap">&#8377;{row.original.rate || 0}</div>
			),
		},
		{
			accessorKey: "uom",
			header: "UOM",
			cell: ({ getValue }) => (
				<div className="apo-cell" title={String(getValue() ?? "")}>
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "vendorName",
			header: "Vendor Name",
			cell: ({ getValue }) => (
				<div className="apo-cell" title={String(getValue() ?? "")}>
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "paymentTerm",
			header: "Payment Term",
			cell: ({ getValue }) => (
				<div className="apo-cell" title={String(getValue() ?? "")}>
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "specifications",
			header: "Specifications",
			cell: ({ getValue }) => (
				<div className="apo-cell" title={String(getValue() ?? "")}>
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "poRequiredStatus",
			header: "PO Required",
			cell: ({ row }) => (
				<div className="whitespace-nowrap">
					<Status value={row.original.poRequiredStatus} />
				</div>
			),
		},
	];

	const createdPOColumns: ColumnDef<CreatedPOData>[] = [
		{
			accessorKey: "poDate",
			header: "PO Date",
			cell: ({ getValue }) => (
				<div className="apo-cell" title={String(getValue() ?? "")}>
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "poNumber",
			header: "PO Number",
			cell: ({ row }) => {
				const { poNumber, pdf } = row.original;
				return pdf ? (
					<a
						href={pdf}
						target="_blank"
						rel="noopener noreferrer"
						title={poNumber}
						className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline underline-offset-2 whitespace-nowrap cursor-pointer"
					>
						{poNumber}
						<ExternalLink size={12} aria-hidden="true" />
					</a>
				) : (
					<span className="font-bold text-gray-800 whitespace-nowrap">
						{poNumber || "-"}
					</span>
				);
			},
		},
		{
			accessorKey: "indentNo",
			header: "Indent No.",
			cell: ({ getValue }) => (
				<span className="apo-cell" title={String(getValue() ?? "")}>
					{(getValue() as string) || "-"}
				</span>
			),
		},
		{
			accessorKey: "firmNameMatch",
			header: "Firm Name",
			cell: ({ getValue }) => <span>{(getValue() as string) || "-"}</span>,
		},
		{
			accessorKey: "product",
			header: "Product",
			cell: ({ getValue }) => (
				<div className="apo-cell" title={String(getValue() ?? "")}>
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "vendorName",
			header: "Vendor",
			cell: ({ getValue }) => (
				<div className="apo-cell" title={String(getValue() ?? "")}>
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "poQty",
			header: "PO Qty",
			cell: ({ row }) => (
				<span className="whitespace-nowrap text-xs font-medium">
					{row.original.poQty} {row.original.unit}
				</span>
			),
		},
		{
			accessorKey: "receivedQty",
			header: "Lifted",
			cell: ({ row }) => {
				const { receivedQty, poQty, cancelQty, liftPercent } = row.original;
				const effectiveQty = poQty - cancelQty;
				return (
					<div
						className="apo-progress"
						aria-label={`${receivedQty} of ${effectiveQty}, ${liftPercent}% lifted`}
					>
						<div className="flex items-center justify-between gap-2 whitespace-nowrap">
							<span className="text-xs font-medium text-green-700">
								{receivedQty} / {effectiveQty}
							</span>
							<span className="text-[10px] text-slate-500">{liftPercent}%</span>
						</div>
						<div className="apo-progress-track">
							<span
								style={{
									width: `${Math.max(0, Math.min(100, liftPercent))}%`,
									background: liftPercent >= 100 ? "#16a34a" : "#f59e0b",
								}}
							/>
						</div>
					</div>
				);
			},
		},
		{
			accessorKey: "pendingQty",
			header: "Pending",
			cell: ({ row }) => {
				const { pendingQty } = row.original;
				return (
					<div className="text-center">
						<span
							className={`font-medium text-xs ${pendingQty > 0 ? "text-orange-600" : "text-green-600"}`}
						>
							{pendingQty}
						</span>
					</div>
				);
			},
		},
		{
			accessorKey: "cancelQty",
			header: "Cancelled",
			cell: ({ row }) => {
				const { cancelQty } = row.original;
				return (
					<div className="text-center">
						<span
							className={`text-xs ${cancelQty > 0 ? "text-red-500 font-semibold" : "text-muted-foreground"}`}
						>
							{cancelQty || "-"}
						</span>
					</div>
				);
			},
		},
		{
			accessorKey: "liftingStatus",
			header: "Lift Status",
			cell: ({ row }) => {
				const s = row.original.liftingStatus;
				return <Status value={s} />;
			},
		},
		{
			accessorKey: "rate",
			header: "Rate",
			cell: ({ row }) => (
				<span className="font-semibold">
					&#8377;{row.original.rate.toLocaleString("en-IN")}
				</span>
			),
		},
		{
			accessorKey: "totalAmount",
			header: "Total Amount",
			cell: ({ row }) => (
				<span className="font-medium text-slate-900">
					&#8377;{row.original.totalAmount.toLocaleString("en-IN")}
				</span>
			),
		},
		{
			accessorKey: "paymentTerms",
			header: "Payment Terms",
			cell: ({ getValue }) => (
				<div className="apo-cell" title={String(getValue() ?? "")}>
					{(getValue() as string) || "-"}
				</div>
			),
		},
		{
			accessorKey: "deliveryDate",
			header: "Delivery Date",
			cell: ({ getValue }) => (
				<span className="apo-cell" title={String(getValue() ?? "")}>
					{(getValue() as string) || "-"}
				</span>
			),
		},
	];

	// Summary stats and splits for created POs
	const totalPOs = createdPOData.length;
	const completedPOsList = createdPOData.filter(
		(r) => r.liftingStatus === "Complete",
	);
	const completedPOs = completedPOsList.length;
	const partialPOs = createdPOData.filter(
		(r) => r.liftingStatus === "Partial",
	).length;
	const pendingLiftPOs = createdPOData.filter(
		(r) => r.liftingStatus === "Pending" || !r.liftingStatus,
	).length;
	// History tab shows only non-complete (active) POs
	const activePOData = createdPOData.filter(
		(r) => r.liftingStatus !== "Complete",
	);

	const base =
		activeTab === "pending"
			? approvedTableData
			: activeTab === "complete"
				? completedPOsList
				: activePOData;
	const dataLoading = activeTab === "pending" ? pendingLoading : createdLoading;
	const filterFields: { key: FilterKey; label: string }[] = [
		{ key: "firm", label: "Firm Name" },
		{ key: "vendor", label: "Vendor Name" },
		{ key: "product", label: "Product" },
		{ key: "uom", label: "UOM" },
		{ key: "payment", label: "Payment Terms" },
		...(activeTab === "history"
			? [{ key: "status" as const, label: "Lift Status" }]
			: []),
	];
	const filterCount = filterFields.filter((f) => filters[f.key]).length;
	const matches = (row: PORecord) => {
		const q = search.trim().toLowerCase();
		return (
			(!q ||
				Object.values(row).some((v) =>
					String(v ?? "")
						.toLowerCase()
						.includes(q),
				)) &&
			filterFields.every(
				(f) => !filters[f.key] || filterValue(row, f.key) === filters[f.key],
			)
		);
	};
	const filteredRecords = useMemo(
		() => base.filter(matches),
		[approvedTableData, createdPOData, activeTab, search, filters],
	);

	const downloadCsv = () => {
		const records: PORecord[] = base.filter(matches);
		if (!records.length) {
			toast.warn("No records available to export!");
			return;
		}
		try {
			const fields = (
				activeTab === "pending" ? approvedColumns : createdPOColumns
			)
				.map((c) => ({
					key: (c as { accessorKey?: string }).accessorKey,
					label: String(c.header ?? ""),
				}))
				.filter((f) => f.key);
			const quote = (v: unknown) => {
				const raw = String(v ?? "");
				const safe =
					typeof v === "string" && /^[=+@\-\t\r]/.test(raw) ? "'" + raw : raw;
				return '"' + safe.replace(/"/g, '""') + '"';
			};
			const csv = [
				fields.map((f) => quote(f.label)).join(","),
				...records.map((r) =>
					fields
						.map((f) =>
							quote((r as unknown as Record<string, unknown>)[f.key!]),
						)
						.join(","),
				),
			].join("\r\n");
			const url = URL.createObjectURL(
				new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8;" }),
			);
			const a = document.createElement("a");
			a.href = url;
			a.download = `approved-pos-${activeTab}.csv`;
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(url), 1000);
			toast.success("CSV export started successfully!");
		} catch (error) {
			console.error("CSV export failed", error);
			toast.error("Failed to export purchase orders!");
		}
	};
	return (
		<div className="apo-page min-w-0">
			<style>{approvedPOStyles}</style>
			<Tabs
				value={activeTab}
				onValueChange={(v) => {
					setActiveTab(v);
					setFilterOpen(false);
					setFilters({ ...emptyFilters });
				}}
				className="apo-layout"
			>
				<div className="apo-heading">
					<Heading
						heading="Pending POs to be created"
						subtext="Track pending purchase orders and lifting progress."
						theme="ice-blue"
						compactHeader
					>
						<ClipboardCheck size={24} className="text-blue-600" />
					</Heading>
				</div>
				<div className="grid grid-cols-2 md:grid-cols-4 gap-2">
					{[
						{
							label: "Total POs",
							value: totalPOs,
							color: "var(--theme-link, #0866DC)",
							Icon: ShoppingCart,
						},
						{
							label: "Completed",
							value: completedPOs,
							color: "var(--theme-success, #15803D)",
							Icon: CheckCircle,
						},
						{
							label: "Partial",
							value: partialPOs,
							color: "var(--theme-warning, #D97706)",
							Icon: Clock,
						},
						{
							label: "Lift Pending",
							value: pendingLiftPOs,
							color: "var(--theme-danger, #DC2626)",
							Icon: Package,
						},
					].map(({ label, value, color, Icon }) => (
						<div
							key={label}
							className="apo-card rounded-lg border border-blue-100 bg-white px-3 py-2 grid gap-1"
						>
							<div className="flex items-center justify-between gap-2 text-xs text-slate-500">
								{label}
								<Icon size={15} style={{ color }} />
							</div>
							<div
								className="text-xl font-semibold tabular-nums"
								style={{ color }}
							>
								{value.toLocaleString("en-IN")}
							</div>
						</div>
					))}
				</div>
				<div className="apo-toolbar flex items-center justify-between min-w-0">
					<div className="apo-search relative flex-1 max-w-xs">
						<Search className="absolute left-2 top-1/2 -translate-y-1/2 size-4 text-slate-400 pointer-events-none" />
						<input
							aria-label="Search purchase orders"
							value={search}
							onChange={(e) => setSearch(e.target.value)}
							placeholder="Search..."
							className="w-full border border-blue-100 bg-white text-slate-900"
						/>
					</div>
					<div className="apo-controls">
						<div ref={filterRef} className="relative">
							<button
								type="button"
								className="apo-toolbar-button"
								aria-expanded={filterOpen}
								onClick={() => setFilterOpen((v) => !v)}
							>
								<ListFilter size={14} />
								Filter{filterCount ? ` (${filterCount})` : ""}
							</button>
							{filterOpen && (
								<div
									className="apo-filter-panel"
									role="group"
									aria-label="Purchase order filters"
								>
									<div className="flex items-center justify-between border-b pb-2">
										<strong>Filters</strong>
										<button
											type="button"
											className="apo-clear"
											onClick={() => {
												setFilters({ ...emptyFilters });
												setSearch("");
											}}
										>
											Clear all filters
										</button>
									</div>
									{filterFields.map((f) => (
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
														base
															.map((r) => filterValue(r, f.key))
															.filter(Boolean),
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
									{!base.length && (
										<p className="text-xs text-slate-500">
											No records available for filtering.
										</p>
									)}
									<button
										type="button"
										className="apo-apply rounded-md"
										onClick={() => setFilterOpen(false)}
									>
										Apply Filters
									</button>
								</div>
							)}
						</div>
						<button
							type="button"
							className="apo-toolbar-button"
							onClick={downloadCsv}
							disabled={dataLoading}
						>
							<Download size={14} />
							CSV
						</button>
						<TabsList className="apo-tabs flex items-center gap-1 p-0">
							<TabsTrigger value="pending">
								Pending ({approvedTableData.length})
							</TabsTrigger>
							<TabsTrigger value="history">
								History ({activePOData.length})
							</TabsTrigger>
							<TabsTrigger value="complete">
								Complete ({completedPOs})
							</TabsTrigger>
						</TabsList>
					</div>
				</div>
				<TabsContent value="pending" className="apo-table-panel">
					<DataTable
						compact
						visibleRows={8}
						paginationSize={8}
						totalRecords={approvedTableData.length}
						data={filteredRecords as ApprovedPOData[]}
						columns={approvedColumns}
						searchFields={[]}
						dataLoading={pendingLoading}
						className="apo-frame apo-frame-pending"
					/>
				</TabsContent>
				<TabsContent value="history" className="apo-table-panel">
					<DataTable
						compact
						visibleRows={8}
						paginationSize={8}
						totalRecords={activePOData.length}
						data={filteredRecords as CreatedPOData[]}
						columns={createdPOColumns}
						searchFields={[]}
						dataLoading={createdLoading}
						className="apo-frame apo-frame-created"
					/>
				</TabsContent>
				<TabsContent value="complete" className="apo-table-panel">
					<DataTable
						compact
						visibleRows={8}
						paginationSize={8}
						totalRecords={completedPOsList.length}
						data={filteredRecords as CreatedPOData[]}
						columns={createdPOColumns}
						searchFields={[]}
						dataLoading={createdLoading}
						className="apo-frame apo-frame-created"
					/>
				</TabsContent>
			</Tabs>
		</div>
	);
}
