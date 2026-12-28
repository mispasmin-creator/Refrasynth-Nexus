import Heading from "../element/Heading";

import { useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
	Plus,
	Store,
	Search,
	Download,
	Package,
	CheckCircle2,
	AlertTriangle,
	XCircle,
	IndianRupee,
} from "lucide-react";
import DataTable from "../element/DataTable";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "../ui/select";
import { Button } from "../ui/button";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "../ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel } from "../ui/form";
import { Input } from "../ui/input";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
// import { toast } from "sonner";
import { toast } from "react-toastify";

import { fetchStoreInRecords } from "@/services/storeInService";
import { fetchIssueRecords } from "@/services/issueService";
import { supabase } from "@/lib/supabase";
import { fetchMasterRecords } from "@/services/masterService";
import { issuedStockByProduct, stockProductKey } from "@/lib/issueStock";
import { afterCutoff, fetchOpeningStock } from "@/lib/openingStock";
import { captureReadScope } from "@/lib/readScope";

interface InventoryRecord {
	itemName: string;
	department: string;
	groupMaster: string;
	uom: string;
	loc: string;
	rate: number;
	current: number;
	openingQty: number;
	indentedQty: number;
	issuedQty: number;
	minStock: number;
	totalPrice: number;
	firmName: string;
}

const minQtyReqSchema = z.object({
	itemName: z.string().nonempty("Select a product"),
	uom: z.string().optional(),
	minQtyReq: z.coerce.number().gt(0, "Must be greater than 0"),
});

async function fetchInventoryIndents() {
    const ensureCurrentPage = captureReadScope();
	const rows: {
		product_name: string;
		uom: string;
		quantity: string | number | null;
	}[] = [];
	for (let offset = 0; ; offset += 500) {
		ensureCurrentPage();
		const { data, error } = await supabase
			.from("indent")
			.select("product_name, uom, quantity")
			.order("id")
			.range(offset, offset + 499);
		ensureCurrentPage();
		if (error) throw error;
		rows.push(...(data || []));
		if (!data || data.length < 500) return rows;
	}
}

export default function Inventory() {
	const [tableData, setTableData] = useState<InventoryRecord[]>([]);
	const [dataLoading, setDataLoading] = useState(true);
	const [selectedFirm, setSelectedFirm] = useState<string>("");
	const [stockFilter, setStockFilter] = useState("all");
	const [search, setSearch] = useState("");
	const [openDialog, setOpenDialog] = useState(false);
	const [isSubmitting, setIsSubmitting] = useState(false);

	const minQtyForm = useForm<z.infer<typeof minQtyReqSchema>>({
		resolver: zodResolver(minQtyReqSchema),
		defaultValues: { itemName: "", uom: "", minQtyReq: 0 },
	});

	// Same rows as the HOD Check page's history tab: latest record per
	// indent+product, kept only once it has been through HOD check (actual6 set).
	// Avil Qty is the sum of the Qty column across those history rows per item,
	// skipping rows whose Rec. Status is Rejected (Not Received) — only Received counts.
	// Then the Issue Data page's history (Given Qty, matched by product name) is
	// subtracted, since that quantity has already gone out of stock.
	// Background refreshes are silent so the table doesn't flash/reset while it is being used.
	const fetchData = async (silent = false) => {
		try {
			if (!silent) setDataLoading(true);
			const [
				records,
				issueRecords,
				masterRows,
				indentRows,
				inventoryResult,
				opening,
			] = await Promise.all([
				fetchStoreInRecords(),
				fetchIssueRecords(),
				fetchMasterRecords(),
				fetchInventoryIndents(),
				supabase.from("inventory").select("item_name, min_qty_req"),
				fetchOpeningStock(),
			]);
			if (inventoryResult.error) throw inventoryResult.error;
			const invRows = inventoryResult.data;

			// Item-level metadata isn't stored on store_in rows — look it up by product/item name.
			// Department is shown from the master table's group_name column,
			// Group Master is shown from the master table's department column,
			// UOM is shown from the indent table's uom column,
			// Min Qty Req is shown from the inventory table's min_qty_req column.
			const departmentByName = new Map<string, string>();
			const groupMasterByName = new Map<string, string>();
			const masterUomByName = new Map<string, string>();
			for (const m of masterRows || []) {
				const key = (m.item_name || "").trim().toLowerCase();
				if (key && !departmentByName.has(key)) {
					departmentByName.set(key, m.group_name || "");
					groupMasterByName.set(key, m.department || "");
					masterUomByName.set(key, m.uom || "");
				}
			}

			const uomByName = new Map<string, string>();
			const indentedQtyByProduct = new Map<string, number>();
			for (const i of indentRows || []) {
				const productKey = stockProductKey(i.product_name || "");
				const quantity = Number(i.quantity);
				if (productKey && Number.isFinite(quantity) && quantity > 0) {
					indentedQtyByProduct.set(
						productKey,
						(indentedQtyByProduct.get(productKey) || 0) + quantity,
					);
				}
				const key = (i.product_name || "").trim().toLowerCase();
				if (key && !uomByName.has(key)) {
					uomByName.set(key, i.uom || "");
				}
			}

			const minQtyByName = new Map<string, number>();
			for (const inv of invRows || []) {
				const key = (inv.item_name || "").trim().toLowerCase();
				if (key && !minQtyByName.has(key)) {
					minQtyByName.set(key, Number(inv.min_qty_req) || 0);
				}
			}

			const latestRecords: typeof records = [];
			const seen = new Set<string>();
			for (const item of records) {
				const key = `${item.indentNo}-${item.productName}`;
				if (!seen.has(key)) {
					seen.add(key);
					latestRecords.push(item);
				}
			}

			// Physical-count (opening) stock already includes anything received before the count,
			// so only receipts/issues on or after the count date are applied on top of it.
			const historyRecords = latestRecords.filter(
				(r) =>
					r.actual6 !== "" &&
					r.receivingStatus !== "Not Received" &&
					afterCutoff(r.actual6, opening.cutoff),
			);

			const grouped = new Map<string, InventoryRecord>();
			for (const [productKey, o] of opening.items) {
				grouped.set(`stock||${productKey}`, {
					itemName: o.itemName,
					department: departmentByName.get(productKey) || o.groupHead,
					groupMaster: groupMasterByName.get(productKey) || o.groupMaster,
					uom: masterUomByName.get(productKey) || o.uom,
					loc: o.loc,
					rate: 0,
					openingQty: o.qty,
					current: o.qty,
					indentedQty: indentedQtyByProduct.get(productKey) || 0,
					issuedQty: 0,
					minStock: minQtyByName.get(productKey) || 0,
					totalPrice: 0,
					firmName: "",
				});
			}
			// Receipt history and the physical-count opening stock create stock rows. Master supplies metadata.
			for (const r of historyRecords) {
				const key = `stock||${stockProductKey(r.productName || "")}`;
				if (!grouped.has(key)) {
					const nameKey = (r.productName || "").trim().toLowerCase();
					grouped.set(key, {
						itemName: r.productName || "",
						department: departmentByName.get(nameKey) || "",
						groupMaster: groupMasterByName.get(nameKey) || "",
						uom:
							masterUomByName.get(nameKey) ||
							uomByName.get(nameKey) ||
							r.uom ||
							"",
						loc: r.location || "",
						rate: Number(r.priceAsPerPo) || 0,
						openingQty: 0,
						current: 0,
						indentedQty:
							indentedQtyByProduct.get(stockProductKey(r.productName || "")) ||
							0,
						issuedQty: 0,
						minStock: minQtyByName.get(nameKey) || 0,
						totalPrice: 0,
						firmName: r.firmNameMatch || "",
					});
				}

				const row = grouped.get(key)!;
				if (!row.rate) row.rate = Number(r.priceAsPerPo) || 0;
				if (!row.firmName) row.firmName = r.firmNameMatch || "";
				else if (row.firmName !== (r.firmNameMatch || ""))
					row.firmName = "Shared stock";
				row.current += Number(r.qty) || 0;
				row.totalPrice = row.current * row.rate;
			}

			const issuedQtyByProduct = issuedStockByProduct(
				issueRecords,
				opening.cutoff,
			);

			for (const row of grouped.values()) {
				const issuedQty =
					issuedQtyByProduct.get(stockProductKey(row.itemName)) || 0;
				row.issuedQty = issuedQty;
				row.current -= issuedQty;
				row.totalPrice = row.current * row.rate;
			}

			setTableData(Array.from(grouped.values()));
		} catch (error) {
			console.error("Error fetching inventory:", error);
			if (!silent)
				toast.error("Inventory could not load. Please refresh and try again.");
		} finally {
			setDataLoading(false);
		}
	};

	useEffect(() => {
		fetchData();
		const refresh = () => {
			void fetchData(true);
		};
		window.addEventListener("focus", refresh);
		const timer = window.setInterval(refresh, 120000);
		return () => {
			window.removeEventListener("focus", refresh);
			window.clearInterval(timer);
		};
	}, []);

	// Distinct firm names from fetched data
	const firmNames = useMemo(
		() =>
			Array.from(
				new Set(tableData.map((r) => r.firmName).filter(Boolean)),
			).sort(),
		[tableData],
	);

	// Filtered data based on selected firm
	const filteredData = useMemo(() => {
		const allFirms = !selectedFirm || selectedFirm === "__all__";
		return tableData
			.filter((row) => allFirms || row.firmName === selectedFirm)
			.sort((a, b) => a.itemName.localeCompare(b.itemName));
	}, [tableData, selectedFirm]);

	const stockStatus = (row: InventoryRecord) =>
		row.current <= 0 ? "out" : row.current <= row.minStock ? "low" : "in";
	const visibleData = useMemo(
		() =>
			filteredData.filter((row) => {
				const q = search.trim().toLowerCase();
				return (
					(stockFilter === "all" || stockStatus(row) === stockFilter) &&
					(!q ||
						[
							row.itemName,
							row.department,
							row.groupMaster,
							row.uom,
							row.loc,
						].some((v) =>
							String(v ?? "")
								.toLowerCase()
								.includes(q),
						))
				);
			}),
		[filteredData, stockFilter, search],
	);
	const money = (n: number) =>
		n.toLocaleString("en-IN", {
			style: "currency",
			currency: "INR",
			maximumFractionDigits: 2,
		});
	const exportCSV = () => {
		if (!visibleData.length) {
			toast.warn("No records available to export!");
			return;
		}
		try {
			const headers = [
				"SR no.",
				"Item Name",
				"Description",
				"UOM",
				"LOC",
				"Department",
				"Opening Qty",
				"Total Indented Qty",
				"Total Issued Qty",
				"Group",
				"Avil Qty",
				"Min Qty Req",
				"Basic Price",
				"Min Stk Value",
				"Avail Stk Value",
			];
			const escape = (v: unknown) =>
				'"' + String(v ?? "").replace(/"/g, '""') + '"';
			const rows = visibleData.map((r, i) =>
				[
					i + 1,
					r.itemName,
					"",
					r.uom,
					r.loc,
					r.groupMaster,
					r.openingQty,
					r.indentedQty,
					r.issuedQty,
					r.department,
					r.current,
					r.minStock,
					r.rate,
					r.minStock * r.rate,
					r.totalPrice,
				]
					.map(escape)
					.join(","),
			);
			const url = URL.createObjectURL(
				new Blob(
					["\uFEFF" + [headers.map(escape).join(","), ...rows].join("\r\n")],
					{ type: "text/csv;charset=utf-8;" },
				),
			);
			const a = document.createElement("a");
			a.href = url;
			a.download = "inventory.csv";
			a.click();
			toast.success("CSV export started successfully!");
			setTimeout(() => URL.revokeObjectURL(url), 1000);
		} catch (error) {
			console.error("CSV export failed:", error);
			toast.error("Failed to export CSV!");
		}
	};
	const metrics = [
		{
			label: "Total Products",
			value: filteredData.length,
			icon: Package,
			color: "text-blue-600",
		},
		{
			label: "In Stock",
			value: filteredData.filter((r) => stockStatus(r) === "in").length,
			icon: CheckCircle2,
			color: "text-emerald-600",
		},
		{
			label: "Low Stock",
			value: filteredData.filter((r) => stockStatus(r) === "low").length,
			icon: AlertTriangle,
			color: "text-amber-600",
		},
		{
			label: "Out of Stock",
			value: filteredData.filter((r) => stockStatus(r) === "out").length,
			icon: XCircle,
			color: "text-red-600",
		},
		{
			label: "Stock Value",
			value: money(filteredData.reduce((a, r) => a + r.totalPrice, 0)),
			icon: IndianRupee,
			color: "text-blue-600",
		},
		{
			label: "Minimum Stock Value",
			value: money(filteredData.reduce((a, r) => a + r.minStock * r.rate, 0)),
			icon: IndianRupee,
			color: "text-violet-600",
		},
	];

	// Distinct item names currently shown in Inventory — used as options for the
	// "Add Min Qty Req" dialog so the value gets matched by the right product name
	const itemOptions = useMemo(
		() =>
			Array.from(
				new Set(tableData.map((r) => r.itemName).filter(Boolean)),
			).sort(),
		[tableData],
	);

	async function onSubmitMinQtyReq(values: z.infer<typeof minQtyReqSchema>) {
		setIsSubmitting(true);
		try {
			const { data: existing, error: fetchError } = await supabase
				.from("inventory")
				.select("id")
				.eq("item_name", values.itemName)
				.maybeSingle();

			if (fetchError) throw fetchError;

			if (existing) {
				const { error } = await supabase
					.from("inventory")
					.update({
						uom: values.uom || "",
						min_qty_req: String(values.minQtyReq),
					})
					.eq("id", existing.id);
				if (error) throw error;
			} else {
				const { error } = await supabase.from("inventory").insert({
					item_name: values.itemName,
					uom: values.uom || "",
					min_qty_req: String(values.minQtyReq),
				});
				if (error) throw error;
			}

			toast.success(`Min Qty Req updated for ${values.itemName}`);
			setOpenDialog(false);
			minQtyForm.reset({ itemName: "", uom: "", minQtyReq: 0 });
			fetchData(true);
		} catch (error) {
			console.error("Error saving min qty req:", error);
			toast.error("Failed to save Min Qty Req");
		} finally {
			setIsSubmitting(false);
		}
	}

	const baseColumns: ColumnDef<InventoryRecord>[] = [
		{
			id: "srNo",
			header: "SR no.",
			cell: ({ row }) => <>{row.index + 1}</>,
		},
		{
			accessorKey: "itemName",
			header: "Item Name",
			cell: ({ row }) => {
				return (
					<div
						className="max-w-[170px] truncate text-left"
						style={{ textAlign: "left", whiteSpace: "nowrap" }}
						title={row.original.itemName}
					>
						{row.original.itemName}
					</div>
				);
			},
		},
		{
			id: "description",
			header: "Description",
			cell: () => <></>,
		},
		{
			accessorKey: "uom",
			header: "UOM",
			cell: ({ row }) => (
				<div
					className="max-w-[140px] truncate text-left"
					title={row.original.uom}
				>
					{row.original.uom}
				</div>
			),
		},
		{
			accessorKey: "loc",
			header: "LOC",
			cell: ({ row }) => (
				<div
					className="max-w-[140px] truncate text-left"
					title={row.original.loc}
				>
					{row.original.loc}
				</div>
			),
		},
		{
			accessorKey: "groupMaster",
			header: "Department",
			cell: ({ row }) => (
				<div
					className="max-w-[140px] truncate text-left"
					title={row.original.groupMaster}
				>
					{row.original.groupMaster}
				</div>
			),
		},
		{ accessorKey: "openingQty", header: "Opening Qty" },
		{ accessorKey: "indentedQty", header: "Total Indented Qty" },
		{ accessorKey: "issuedQty", header: "Total Issued Qty" },
		{
			accessorKey: "department",
			header: "Group",
			cell: ({ row }) => (
				<div
					className="max-w-[140px] truncate text-left"
					title={row.original.department}
				>
					{row.original.department}
				</div>
			),
		},
		{
			accessorKey: "current",
			header: "Avil Qty",
			cell: ({ row }) => {
				const status = stockStatus(row.original);
				return (
					<span
						className={`inline-flex rounded-md px-2 py-0.5 font-semibold tabular-nums ${status === "out" ? "bg-red-50 text-red-700" : status === "low" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}
					>
						{row.original.current}
					</span>
				);
			},
		},
		{ accessorKey: "minStock", header: "Min Qty Req" },
		{
			accessorKey: "rate",
			header: "Basic Price",
			cell: ({ row }) => {
				return <>{money(row.original.rate)}</>;
			},
		},
		{
			id: "minStkValue",
			header: "Min Stk Value",
			cell: ({ row }) => {
				return <>{money(row.original.minStock * row.original.rate)}</>;
			},
		},
		{
			accessorKey: "totalPrice",
			header: "Avail Stk Value",
			cell: ({ row }) => {
				return <>{money(row.original.totalPrice)}</>;
			},
		},
	];

	const columns: ColumnDef<InventoryRecord>[] = baseColumns.map(
		(column, index) => {
			const align =
				index === 0
					? "center"
					: [6, 7, 8, 10, 11, 12, 13, 14].includes(index)
						? "right"
						: "left";
			const originalCell = column.cell;
			const header = String(column.header ?? "");
			return {
				...column,
				header: () => (
					<span
						className="inv-cell"
						style={{ textAlign: align }}
						title={header}
					>
						{header}
					</span>
				),
				cell: (context) => {
					const value = context.getValue();
					return (
						<div
							className="inv-cell"
							style={{ textAlign: align, maxWidth: "100%" }}
							title={value == null ? undefined : String(value)}
						>
							{typeof originalCell === "function"
								? originalCell(context)
								: String(value ?? "")}
						</div>
					);
				},
			};
		},
	);

	return (
		<div className="inventory-page inventory-redesign-v2 min-w-0 space-y-3 p-3">
			<style>{`

.inventory-page,.inventory-dialog{font-family:Calibri,sans-serif!important}
.inventory-page .inv-kpi-grid{display:grid!important;grid-template-columns:repeat(6,minmax(0,1fr))!important;gap:8px!important}
@media(max-width:900px){.inventory-page .inv-kpi-grid{grid-template-columns:repeat(3,minmax(0,1fr))!important}}
.inventory-page .inv-kpi{display:flex!important;flex-direction:column!important;gap:6px!important;padding:9px 10px!important;min-height:65px!important;height:auto!important;border:1px solid var(--theme-border,#d5deea)!important;border-radius:9px!important;background:var(--theme-surface,white)!important;box-shadow:none!important}
.inventory-page .inv-kpi-top{display:flex;align-items:center;gap:6px;min-width:0}
.inventory-page .inv-kpi-label,.inventory-page .inv-kpi-value{white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}
.inventory-page .inv-kpi-label{font-size:12px!important;color:var(--theme-muted,#64748b)!important}
.inventory-page .inv-kpi-value{font-size:19px!important;line-height:23px!important;font-weight:700!important;color:var(--theme-text,#17263b)!important}
.inventory-page .inv-toolbar :is(button,input){height:34px!important;min-height:34px!important;box-sizing:border-box!important;white-space:nowrap!important}
.inventory-page .inv-search{border:1px solid var(--theme-border,#d5deea);border-radius:7px;height:34px;background:var(--theme-surface,white)}
.inventory-page .inv-search input{border:0!important;box-shadow:none!important;background:transparent!important;height:32px!important;min-height:0!important;padding-left:34px!important}
.inventory-page .inventory-table{min-width:0;max-width:100%}
.inventory-page .inventory-grid-frame{overflow:auto!important;max-width:100%;scrollbar-gutter:stable}
.inventory-page .inventory-grid-frame table{table-layout:fixed!important;width:1660px!important;min-width:1660px!important;border-collapse:separate!important;border-spacing:0!important}
.inventory-page .inventory-grid-frame table :is(th,td){box-sizing:border-box!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;padding:0 8px!important;font-size:12px!important;vertical-align:middle!important;border-right:1px solid var(--theme-border,#cdd8e6)!important;border-bottom:1px solid var(--theme-border,#dce4ef)!important;text-align:left!important}
.inventory-page .inventory-grid-frame table th{height:34px!important;background:var(--theme-table-head,#e5edf7)!important;color:var(--theme-text,#26374c)!important;text-transform:none!important}
.inventory-page .inventory-grid-frame table tbody tr:not(.rs-empty-row),.inventory-page .inventory-grid-frame table td:not([colspan]){height:32px!important;min-height:32px!important;max-height:32px!important}
.inventory-page .inventory-grid-frame table th>div>div:first-child{justify-content:flex-start!important}
.inventory-page .inventory-grid-frame table th>div>div:last-child:not(:first-child){width:14px!important}
.inventory-page .inventory-grid-frame table th span{padding:0!important;text-align:inherit!important}
.inventory-page .inventory-grid-frame table :is(th,td):first-child{text-align:center!important}
.inventory-page .inventory-grid-frame table :is(th,td):is(:nth-child(7),:nth-child(8),:nth-child(9),:nth-child(11),:nth-child(12),:nth-child(13),:nth-child(14),:nth-child(15)){text-align:right!important;font-variant-numeric:tabular-nums}
.inventory-page .inventory-grid-frame table tbody tr:nth-child(even){background:var(--theme-surface,#f7f9fc)!important}
.inventory-page .inventory-grid-frame table tbody td{position:static!important;left:auto!important;right:auto!important;z-index:auto!important;box-shadow:none!important}
.inventory-page .inventory-grid-frame table thead th{position:sticky!important;top:0!important;left:auto!important;right:auto!important;z-index:4!important;box-shadow:none!important}
.inventory-page .inventory-grid-frame table thead{z-index:5!important}
.inventory-page .inv-cell{display:block!important;width:100%!important;max-width:100%!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}
.inventory-page .inv-cell span{padding-top:0!important;padding-bottom:0!important;white-space:nowrap!important}
.inventory-dialog input,.inventory-dialog button[role=combobox]{height:34px!important}
.inventory-dialog input[readonly]{background:var(--theme-wash,#f1f5f9)!important;color:var(--theme-muted,#64748b)!important}
.inventory-page .inventory-grid-frame table :is(th,td):not([colspan]):nth-child(1){width:55px!important;min-width:55px!important;max-width:55px!important}
.inventory-page .inventory-grid-frame table :is(th,td):not([colspan]):nth-child(2){width:190px!important;min-width:190px!important;max-width:190px!important}
.inventory-page .inventory-grid-frame table :is(th,td):not([colspan]):nth-child(3){width:110px!important;min-width:110px!important;max-width:110px!important}
.inventory-page .inventory-grid-frame table :is(th,td):not([colspan]):nth-child(4){width:65px!important;min-width:65px!important;max-width:65px!important}
.inventory-page .inventory-grid-frame table :is(th,td):not([colspan]):nth-child(5){width:75px!important;min-width:75px!important;max-width:75px!important}
.inventory-page .inventory-grid-frame table :is(th,td):not([colspan]):nth-child(6){width:125px!important;min-width:125px!important;max-width:125px!important}
.inventory-page .inventory-grid-frame table :is(th,td):not([colspan]):nth-child(7){width:105px!important;min-width:105px!important;max-width:105px!important}
.inventory-page .inventory-grid-frame table :is(th,td):not([colspan]):nth-child(8){width:140px!important;min-width:140px!important;max-width:140px!important}
.inventory-page .inventory-grid-frame table :is(th,td):not([colspan]):nth-child(9){width:130px!important;min-width:130px!important;max-width:130px!important}
.inventory-page .inventory-grid-frame table :is(th,td):not([colspan]):nth-child(10){width:120px!important;min-width:120px!important;max-width:120px!important}
.inventory-page .inventory-grid-frame table :is(th,td):not([colspan]):nth-child(11){width:90px!important;min-width:90px!important;max-width:90px!important}
.inventory-page .inventory-grid-frame table :is(th,td):not([colspan]):nth-child(12){width:100px!important;min-width:100px!important;max-width:100px!important}
.inventory-page .inventory-grid-frame table :is(th,td):not([colspan]):nth-child(13){width:110px!important;min-width:110px!important;max-width:110px!important}
.inventory-page .inventory-grid-frame table :is(th,td):not([colspan]):nth-child(14){width:120px!important;min-width:120px!important;max-width:120px!important}
.inventory-page .inventory-grid-frame table :is(th,td):not([colspan]):nth-child(15){width:125px!important;min-width:125px!important;max-width:125px!important}
`}</style>
			<Heading
				heading="Inventory"
				subtext="Monitor stock availability and inventory valuation"
				theme="ice-blue"
			>
				<Store size={28} className="text-blue-600" />
			</Heading>
			<div className="inv-kpi-grid">
				{metrics.map(({ label, value, icon: Icon, color }) => (
					<div
						key={label}
						className="inv-kpi min-w-0 rounded-xl border bg-white"
					>
						<div className="inv-kpi-top">
							<Icon size={15} className={color} />
							<div className="inv-kpi-label" title={label}>
								{label}
							</div>
						</div>
						{dataLoading ? (
							<div className="h-6 w-2/3 animate-pulse rounded bg-slate-100" />
						) : (
							<div className="inv-kpi-value" title={String(value)}>
								{value}
							</div>
						)}
					</div>
				))}
			</div>
			<div className="min-w-0 rounded-xl border border-blue-100 bg-white p-2 shadow-sm">
				<div className="px-1 pb-2">
					<div className="inv-toolbar flex flex-wrap items-center gap-2">
						<div className="inv-search relative min-w-[180px] max-w-[320px] flex-1">
							<Search
								size={16}
								className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
							/>
							<Input
								aria-label="Search inventory"
								placeholder="Search products..."
								value={search}
								onChange={(e) => setSearch(e.target.value)}
								className="h-[34px] pl-9 bg-white"
							/>
						</div>
						<div className="flex-1" />
						<Select value={stockFilter} onValueChange={setStockFilter}>
							<SelectTrigger
								aria-label="Stock status"
								className="!h-[34px] w-36 shrink-0 border-blue-100 bg-white"
							>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="all">All Stock</SelectItem>
								<SelectItem value="in">In Stock</SelectItem>
								<SelectItem value="low">Low Stock</SelectItem>
								<SelectItem value="out">Out of Stock</SelectItem>
							</SelectContent>
						</Select>
						<Select
							value={selectedFirm || "__all__"}
							onValueChange={setSelectedFirm}
						>
							<SelectTrigger
								aria-label="Firm"
								className="!h-[34px] w-36 shrink-0 border-blue-100 bg-white"
							>
								<SelectValue placeholder="All Firms" />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="__all__">All Firms</SelectItem>
								{firmNames.map((firm) => (
									<SelectItem key={firm} value={firm}>
										{firm}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<Button
							type="button"
							variant="outline"
							onClick={exportCSV}
							disabled={dataLoading}
							className="h-[34px] shrink-0 border-blue-200 bg-white text-blue-700 hover:!bg-white"
						>
							<Download size={15} /> Export CSV
						</Button>
						<Button
							type="button"
							onClick={() => setOpenDialog(true)}
							className="h-[34px] shrink-0 bg-blue-600 text-white hover:bg-blue-700"
						>
							<Plus size={15} /> Add Min Qty Req
						</Button>
					</div>
				</div>
				<div className="inventory-table">
					<DataTable
						className="inventory-grid-frame"
						onRefresh={fetchData}
						data={visibleData}
						columns={columns}
						dataLoading={dataLoading}
						compact
						visibleRows={8}
						paginationSize={8}
						totalRecords={tableData.length}
					/>
				</div>
			</div>

			<Dialog open={openDialog} onOpenChange={setOpenDialog}>
				<DialogContent className="inventory-dialog border-blue-100 bg-white sm:max-w-lg">
					<Form {...minQtyForm}>
						<form
							onSubmit={minQtyForm.handleSubmit(onSubmitMinQtyReq)}
							className="grid gap-3"
						>
							<DialogHeader>
								<DialogTitle className="flex items-center gap-2 text-slate-900">
									<Package size={20} className="text-blue-600" />
									Minimum Stock Requirement
								</DialogTitle>
							</DialogHeader>

							<FormField
								control={minQtyForm.control}
								name="itemName"
								render={({ field }) => (
									<FormItem>
										<FormLabel>
											Product Name
											<span className="text-destructive">*</span>
										</FormLabel>
										<Select
											onValueChange={(val) => {
												field.onChange(val);
												const matched = tableData.find(
													(r) => r.itemName === val,
												);
												minQtyForm.setValue("uom", matched?.uom || "");
											}}
											value={field.value}
										>
											<FormControl>
												<SelectTrigger className="w-full">
													<SelectValue placeholder="Select product" />
												</SelectTrigger>
											</FormControl>
											<SelectContent>
												{itemOptions.map((name, i) => (
													<SelectItem key={i} value={name}>
														{name}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
									</FormItem>
								)}
							/>

							<div className="grid grid-cols-2 gap-3">
								<FormField
									control={minQtyForm.control}
									name="uom"
									render={({ field }) => (
										<FormItem>
											<FormLabel>UOM</FormLabel>
											<FormControl>
												<Input
													placeholder="Auto-filled from product"
													{...field}
													readOnly
												/>
											</FormControl>
										</FormItem>
									)}
								/>

								<FormField
									control={minQtyForm.control}
									name="minQtyReq"
									render={({ field }) => (
										<FormItem>
											<FormLabel>
												Min Qty Req
												<span className="text-destructive">*</span>
											</FormLabel>
											<FormControl>
												<Input type="number" {...field} />
											</FormControl>
										</FormItem>
									)}
								/>
							</div>
							<DialogFooter>
								<Button
									type="button"
									variant="outline"
									onClick={() => setOpenDialog(false)}
								>
									Cancel
								</Button>
								<Button
									type="submit"
									disabled={isSubmitting}
									className="bg-blue-600 text-white hover:bg-blue-700"
								>
									{isSubmitting ? "Saving..." : "Save Requirement"}
								</Button>
							</DialogFooter>
						</form>
					</Form>
				</DialogContent>
			</Dialog>
		</div>
	);
}
