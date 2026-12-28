import { permissionColumns } from "@/components/ui/permission-columns";
import { type ColumnDef, type Row } from "@tanstack/react-table";
import DataTable from "../element/DataTable";
import { useEffect, useState, useMemo } from "react";
import { DownloadOutlined } from "@ant-design/icons";

import {
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	Dialog,
} from "@/components/ui/dialog";
import { Button } from "../ui/button";
import { z } from "zod";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel } from "../ui/form";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "../ui/select";
// import { toast } from "sonner";
import { toast } from "react-toastify";
import { PuffLoader as Loader } from "react-spinners";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { PenSquare, CheckSquare } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import Heading from "../element/Heading";
import { Pill } from "../ui/pill";
import { Input } from "../ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
	fetchIndentRecords,
	updateIndentApproval,
	updateIndentHistoryFields,
	type IndentRecord,
} from "@/services/indentService";

const indentApprovalStyles = `
/* Scoped: Department Indent Approval only. */
#root .indent-approval-page { padding: 12px 24px; min-width: 0; width: 100%; box-sizing: border-box; }
#root .indent-approval-page .indent-approval-layout { display:flex; flex-direction:column; gap:12px; width:100%; min-width:0; }
#root .indent-approval-page .indent-approval-heading,
#root .indent-approval-page .indent-approval-layout > [role='tabpanel'] { width:100%; min-width:0; margin:0 !important; padding:0 !important; box-sizing:border-box; }
#root .indent-approval-page .indent-approval-heading > div { width:100%; margin:0 !important; }
#root .indent-approval-page .indent-approval-heading > div > div:first-child { min-height:76px; padding:12px 16px; }
#root .indent-approval-page .indent-approval-heading h1 { margin:0; line-height:1.25 !important; }
#root .indent-approval-page .indent-approval-heading p { margin:0; line-height:1.4; }
#root .indent-approval-page .rs-inline-table-layout { padding:0 !important; margin:0 !important; width:100%; min-width:0; gap:8px; }
#root .indent-approval-page .indent-approval-frame { width:100%; min-height:0 !important; height:auto !important; max-block-size:none !important; overflow:auto !important; }
#root .indent-approval-page .indent-approval-frame table { width:100%; min-width:max-content !important; margin:0; font-size:12px !important; }
#root .indent-approval-page .indent-approval-frame table thead { position:sticky; top:0; z-index:30; }
#root .indent-approval-page .indent-approval-frame table thead th { height:32px !important; padding:4px 6px !important; white-space:nowrap; }
#root .indent-approval-page .indent-approval-frame table tbody tr:not(.rs-empty-row) { height:30px !important; }
#root .indent-approval-page .indent-approval-frame table tbody td { padding:3px 6px !important; line-height:1.25; vertical-align:middle; border-bottom:0.5px solid var(--theme-border,#e2e8f0) !important; }
#root .indent-approval-page .indent-approval-frame tbody tr:nth-child(odd) { --indent-row:var(--theme-surface,#fff); }
#root .indent-approval-page .indent-approval-frame tbody tr:nth-child(even) { --indent-row:#f8fafc; }
#root[data-night] .indent-approval-page .indent-approval-frame tbody tr:nth-child(even),
html[data-night] #root .indent-approval-page .indent-approval-frame tbody tr:nth-child(even) { --indent-row:var(--theme-wash); }
#root .indent-approval-page .indent-approval-frame tbody tr:hover { --indent-row:var(--theme-tint,#e8f2ff); }
#root .indent-approval-page .indent-approval-frame tbody tr[data-state=selected] { --indent-row:#f0f6ff; }
#root .indent-approval-page .indent-approval-frame tbody tr:not(.rs-empty-row)>td { background:var(--indent-row) !important; }
#root .indent-approval-page .indent-approval-frame .indent-quantity-input,
#root .indent-approval-page .indent-approval-frame .indent-action-select { box-sizing:border-box; height:24px !important; min-height:24px !important; max-height:24px !important; padding:0 5px !important; border-radius:5px !important; font-size:12px !important; line-height:1.2 !important; box-shadow:none !important; }
#root .indent-approval-page .indent-approval-frame .indent-quantity-input { width:60px !important; min-width:60px; }
#root .indent-approval-page .indent-approval-frame .indent-action-select { width:85px !important; min-width:85px; }
#root .indent-approval-page .indent-approval-frame button[role=checkbox] { width:16px !important; height:16px !important; min-width:16px !important; min-height:16px !important; padding:0 !important; }
#root .indent-approval-page .indent-approval-frame :is(th,td)[data-column-id=select] { position:sticky; left:0; width:44px; min-width:44px; max-width:44px; box-sizing:border-box; z-index:12; }
#root .indent-approval-page .indent-approval-frame :is(th,td)[data-column-id=action] { position:sticky; left:44px; z-index:12; }
#root .indent-approval-page .indent-approval-frame thead :is([data-column-id=select],[data-column-id=action]) { z-index:32; background:var(--theme-table-head,#eaf2fc) !important; }
#root .indent-approval-page .indent-approval-frame .rs-empty-row td { height:100px !important; }
#root .indent-approval-page .indent-approval-frame .rs-empty-content { position:sticky; left:0; width:var(--indent-visible-width,100%); max-width:100%; box-sizing:border-box; }
#root .indent-approval-page :is(button, a, [role=combobox], [role=checkbox], [role=tab]) { cursor:pointer; }
#root .indent-approval-page :is(button:disabled,[aria-disabled=true]) { cursor:not-allowed; }
@media(max-width:700px){ #root .indent-approval-page{padding:10px 12px;} }

/* Radix menus are portaled outside #root; scope by the menu class instead. */
.rs-indent-filter-menu :is(.rs-indent-filter-option,.rs-indent-filter-clear) {
    color:var(--theme-text,#10243e) !important; cursor:pointer !important;
    min-height:28px; font-size:12px;
}
.rs-indent-filter-menu .rs-indent-filter-clear { color:var(--theme-link,#0866dc) !important; }
.rs-indent-filter-menu :is(.rs-indent-filter-option,.rs-indent-filter-clear):is(:hover,:focus,[data-highlighted]) {
    background:var(--theme-tint,#e8f2ff) !important;
    color:var(--theme-text,#10243e) !important;
}
.rs-indent-filter-menu .rs-indent-filter-option[data-state=checked] {
    color:var(--theme-link,#0866dc) !important;
}
.rs-indent-filter-menu .rs-indent-filter-option[data-state=checked]:is(:hover,:focus,[data-highlighted]) {
    color:var(--theme-link,#0866dc) !important;
}
.rs-indent-filter-menu :is(.rs-indent-filter-option,.rs-indent-filter-clear) * { cursor:inherit !important; color:inherit; }
.rs-indent-filter-menu .rs-indent-filter-option > span:first-child { color:#fff !important; }
#root .indent-approval-page .rs-indent-filter-trigger:hover { background:var(--theme-tint,#e8f2ff) !important; color:var(--theme-link,#0866dc) !important; }
#root .indent-approval-page .rs-inline-table-layout .indent-toolbar-control[aria-haspopup=menu]:is(:hover,:focus,[data-state=open]) {
    background:var(--theme-tint,#e8f2ff) !important; color:var(--theme-link,#0866dc) !important;
}

/* Match the actual tab triggers, not the surrounding tab list. */
#root .indent-approval-page .rs-inline-table-layout .indent-toolbar-control,
#root .indent-approval-page .rs-inline-table-layout button[role=tab] {
    box-sizing:border-box; height:30px !important; min-height:30px !important;
    max-height:30px !important; padding-block:0 !important; line-height:1.2 !important;
    font-size:12px !important; border-radius:8px !important;
}
#root .indent-approval-page .rs-inline-table-layout .indent-toolbar-control svg { width:14px; height:14px; }
#root .indent-approval-page .rs-inline-table-layout input[aria-label="Search records"] { height:30px !important; min-height:30px !important; max-height:30px !important; padding-block:0 !important; }

#root .indent-approval-page {font-family:Calibri,Arial,sans-serif; padding:12px;}
#root .indent-approval-page .indent-approval-frame thead th {height:34px!important;}
#root .indent-approval-page .indent-approval-frame tbody tr:not(.rs-empty-row) {height:32px!important;}
#root .indent-approval-page .indent-approval-frame :is(th,td) {white-space:nowrap!important; border-right:1px solid var(--theme-border,#dce4ee)!important; text-align:left!important;}
#root .indent-approval-page .indent-approval-frame th :is(span,div) {text-align:inherit!important;}
#root .indent-approval-page .indent-approval-frame th > div > div {justify-content:flex-start!important;}
#root .indent-approval-page .indent-approval-frame :is(th,td):is([data-column-id=quantity],[data-column-id=approved_quantity],[data-column-id=approve_qty],[data-column-id=no_day]) {text-align:right!important;}
#root .indent-approval-page .indent-approval-frame :is(th,td):is([data-column-id=select],[data-column-id=action],[data-column-id=vendor_type],[data-column-id=indent_status],[data-column-id=attachment],[data-column-id=editActions]) {text-align:center!important;}
#root .indent-approval-page .indent-approval-frame :is(th,td)[data-column-id=action] {width:110px;min-width:110px;max-width:110px;box-sizing:border-box;}
#root .indent-approval-page .indent-approval-frame :is(th,td)[data-column-id=indent_number] {position:sticky;left:0;z-index:11;}
#root .indent-approval-page .indent-approval-frame tr:has([data-column-id=select]) [data-column-id=indent_number] {left:154px;}
#root .indent-approval-page .indent-approval-frame th[data-column-id=indent_number] {z-index:32;background:var(--theme-table-head,#eaf2fc)!important;}
#root .indent-approval-page .rs-inline-table-layout .indent-toolbar-control,
#root .indent-approval-page .rs-inline-table-layout input[aria-label="Search records"] {height:34px!important;min-height:34px!important;max-height:34px!important;border-radius:6px!important;}
#root .indent-approval-page .indent-tabs {order:99;background:var(--theme-wash,#edf2f7)!important;border-radius:999px!important;}
#root .indent-approval-page .indent-tabs button[role=tab] {height:28px!important;min-height:28px!important;max-height:28px!important;border-radius:999px!important;background:transparent!important;color:var(--theme-text,#475569)!important;-webkit-text-fill-color:var(--theme-text,#475569)!important;}
#root .indent-approval-page .indent-tabs button[role=tab][data-state=active] {background:var(--theme-surface,white)!important;color:var(--theme-text,#172b45)!important;-webkit-text-fill-color:var(--theme-text,#172b45)!important;box-shadow:0 1px 3px #0002!important;}
#root .indent-approval-page .indent-approval-frame .indent-quantity-input {text-align:right;}
#root .indent-approval-page .indent-approval-frame td[data-column-id=editActions] button {height:26px!important;min-height:26px!important;border-radius:6px!important;padding:0 8px!important;}
.indent-approval-dialog {font-family:Calibri,Arial,sans-serif;}
.indent-approval-dialog input,.indent-approval-dialog form button {height:34px!important;min-height:34px!important;max-height:34px!important;border-radius:6px!important;font-size:14px!important;}


/* Approval controls: override shared theme only inside this table. */
#root .indent-approval-page .indent-approval-frame :is(th,td)[data-column-id=select] {width:44px!important;min-width:44px!important;max-width:44px!important;padding:0!important;text-align:center!important;}
#root .indent-approval-page .indent-approval-frame :is(th,td)[data-column-id=action] {left:44px!important;width:110px!important;min-width:110px!important;max-width:110px!important;padding:0 8px!important;}
#root .indent-approval-page .indent-approval-frame th:is([data-column-id=select],[data-column-id=action]) > div > div {justify-content:center!important;}
#root .indent-approval-page .indent-approval-frame [data-column-id=select] button[role=checkbox] {display:inline-flex!important;align-items:center!important;justify-content:center!important;vertical-align:middle!important;width:16px!important;height:16px!important;min-width:16px!important;min-height:16px!important;max-width:16px!important;max-height:16px!important;border-radius:4px!important;border:1px solid var(--theme-border,#b7c4d4)!important;background:var(--theme-surface,#fff)!important;box-shadow:none!important;color:#fff!important;}
#root .indent-approval-page .indent-approval-frame [data-column-id=select] button[role=checkbox]:is([data-state=checked],[data-state=indeterminate]) {background:#2563eb!important;border-color:#2563eb!important;color:#fff!important;}
#root .indent-approval-page .indent-approval-frame [data-column-id=select] button[role=checkbox] :is(span,svg,path,line,polyline) {color:#fff!important;stroke:#fff!important;}
#root .indent-approval-page .indent-approval-frame [data-column-id=select] button[role=checkbox] svg {width:12px!important;height:12px!important;}
#root .indent-approval-page .indent-approval-frame .indent-action-select {display:flex!important;align-items:center!important;justify-content:space-between!important;width:94px!important;min-width:94px!important;max-width:94px!important;height:26px!important;min-height:26px!important;max-height:26px!important;border:1px solid var(--theme-border,#d5deea)!important;border-radius:5px!important;background:var(--theme-surface,#fff)!important;color:var(--theme-text,#334155)!important;-webkit-text-fill-color:var(--theme-text,#334155)!important;}
#root .indent-approval-page .indent-approval-frame .indent-action-select :is(span,svg) {color:var(--theme-text,#334155)!important;-webkit-text-fill-color:var(--theme-text,#334155)!important;}
#root .indent-approval-page .indent-approval-frame tbody tr[data-state=selected] {--indent-row:#f0f6ff!important;}
#root .indent-approval-page .indent-approval-frame tbody tr[data-state=selected]>td {background:var(--theme-wash,#f0f6ff)!important;}

`;

export default function ApproveIndent() {
	const { user } = useAuth();
	const [allData, setAllData] = useState<IndentRecord[]>([]);
	const [dataLoading, setDataLoading] = useState(true);
	const [selectedIndent, setSelectedIndent] = useState<IndentRecord | null>(
		null,
	);
	const [openDialog, setOpenDialog] = useState(false);
	const [editingRow, setEditingRow] = useState<number | null>(null);
	const [editValues, setEditValues] = useState<Partial<IndentRecord>>({});
	const [rowSelection, setRowSelection] = useState<Record<string, boolean>>({});
	const [editedStatuses, setEditedStatuses] = useState<Record<number, string>>(
		{},
	);
	const [editedQuantities, setEditedQuantities] = useState<
		Record<number, number>
	>({});
	const [bulkSubmitting, setBulkSubmitting] = useState(false);

	const fetchData = async () => {
		setDataLoading(true);
		try {
			const records = await fetchIndentRecords();
			// Filter by firm name
			const filteredByFirm = records.filter((item) => {
				return (
					user.firmNameMatch.toLowerCase() === "all" ||
					item.firm_name_match === user.firmNameMatch
				);
			});
			setAllData(filteredByFirm);
		} catch (error) {
			console.error("Failed to fetch indent records:", error);
			toast.error("Failed to load data");
		} finally {
			setDataLoading(false);
		}
	};

	useEffect(() => {
		fetchData();
	}, [user.firmNameMatch]);

	const pendingData = useMemo(() => {
		return allData.filter((i) => i.planned1 && !i.actual1);
	}, [allData]);

	const historyData = useMemo(() => {
		return allData.filter((i) => i.planned1 && i.actual1);
	}, [allData]);

	const handleDownload = (data: any[]) => {
		if (!data || data.length === 0) {
			toast.warn("No data to download");
			return;
		}

		try {
			const headers = Object.keys(data[0]);
			const csvRows = [
				headers.join(","),
				...data.map((row) =>
					headers
						.map((h) => `"${String(row[h] ?? "").replace(/"/g, '""')}"`)
						.join(","),
				),
			];
			const csvContent = csvRows.join("\n");
			const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
			const url = URL.createObjectURL(blob);
			const link = document.createElement("a");
			link.href = url;
			link.setAttribute("download", `approve-indent-data-${Date.now()}.csv`);
			document.body.appendChild(link);
			link.click();
			document.body.removeChild(link);
			URL.revokeObjectURL(url);
			toast.success("CSV export started successfully!");
		} catch (error) {
			console.error(error);
			toast.error("Failed to export CSV");
		}
	};

	const handleEditClick = (row: IndentRecord) => {
		setEditingRow(row.id);
		setEditValues({
			approved_quantity: row.approved_quantity,
			uom: row.uom,
			vendor_type: row.vendor_type,
		});
	};

	const handleCancelEdit = () => {
		setEditingRow(null);
		setEditValues({});
	};

	const handleSaveEdit = async (id: number) => {
		try {
			await updateIndentHistoryFields(id, {
				approved_quantity: Number(editValues.approved_quantity),
				uom: editValues.uom,
				vendor_type: editValues.vendor_type,
			});

			toast.success(`Updated record ID ${id}`);
			fetchData();
			setEditingRow(null);
			setEditValues({});
		} catch (err) {
			console.error("Error updating indent:", err);
			toast.error("Failed to update indent");
		}
	};

	const handleInputChange = (field: keyof IndentRecord, value: any) => {
		setEditValues((prev) => ({ ...prev, [field]: value }));
	};

	const columns = useMemo<ColumnDef<IndentRecord>[]>(
		() => [
			...(permissionColumns([
						{
							id: "select",
							header: ({ table }: { table: any }) => (
								<Checkbox
									checked={
										table.getIsAllPageRowsSelected() ||
										(table.getIsSomePageRowsSelected() && "indeterminate")
									}
									onCheckedChange={(value) =>
										table.toggleAllPageRowsSelected(!!value)
									}
									aria-label="Select all"
								/>
							),
							cell: ({ row }: { row: any }) => (
								<Checkbox
									checked={row.getIsSelected()}
									onCheckedChange={(value) => row.toggleSelected(!!value)}
									aria-label="Select row"
								/>
							),
							enableSorting: false,
							enableHiding: false,
						},
						{
							header: "Action",
							id: "action",
							cell: ({
								row,
								table,
							}: {
								row: Row<IndentRecord>;
								table: any;
							}) => {
								const id = row.original.id;
								const status =
									table.options.meta?.editedStatuses[id] ?? "Regular";

								return (
									<div className="flex items-center gap-2">
										<Select
											value={status}
											onValueChange={(val) =>
												table.options.meta?.updateStatus(id, val)
											}
										>
											<SelectTrigger className="indent-action-select w-[94px] text-xs cursor-pointer">
												<SelectValue placeholder="Action" />
											</SelectTrigger>
											<SelectContent>
												<SelectItem value="Regular">Accept</SelectItem>
												<SelectItem value="Reject">Reject</SelectItem>
											</SelectContent>
										</Select>
									</div>
								);
							},
						},
					], "pending", "approve")),
			{ accessorKey: "indent_number", header: "Indent No." },
			{
				accessorKey: "product_name",
				header: "Product",
				cell: ({ getValue }) => (
					<div
						title={String(getValue() ?? "")}
						className="max-w-[180px] truncate whitespace-nowrap"
					>
						{getValue() as string}
					</div>
				),
			},
			{ accessorKey: "area_of_use", header: "Area of Use" },
			{
				accessorKey: "quantity",
				header: "Req Qty",
			},
			...(permissionColumns([
						{
							header: "Approve Qty",
							id: "approve_qty",
							cell: ({
								row,
								table,
							}: {
								row: Row<IndentRecord>;
								table: any;
							}) => {
								const id = row.original.id;
								const qty =
									table.options.meta?.editedQuantities[id] ??
									row.original.quantity;
								return (
									<div className="flex items-center gap-1">
										<Input
											type="number"
											className="indent-quantity-input w-[60px] text-xs"
											value={qty}
											onChange={(e) => {
												const val = e.target.value;
												table.options.meta?.updateQuantity(
													id,
													val === "" ? 0 : Number(val),
												);
											}}
										/>
										<span className="text-[10px] text-muted-foreground">
											{row.original.uom}
										</span>
									</div>
								);
							},
						},
					], "pending", "approve")),
			{ accessorKey: "firm_name_match", header: "Firm Name" },
			{ accessorKey: "indenter_name", header: "Indenter" },
			{ accessorKey: "department", header: "Category" },
			{
				accessorKey: "specifications",
				header: "Specifications",
				cell: ({ getValue }) => (
					<div
						title={String(getValue() ?? "")}
						className="max-w-[180px] truncate whitespace-nowrap"
					>
						{getValue() as string}
					</div>
				),
			},
			{
				accessorKey: "vendor_type",
				header: "Vendor Type",
				cell: ({ row }: { row: Row<IndentRecord> }) => {
					const status = row.original.vendor_type;
					return (
						<Pill
							variant={
								status === "Reject"
									? "reject"
									: status === "Regular"
										? "primary"
										: "secondary"
							}
						>
							{status}
						</Pill>
					);
				},
			},
			{
				accessorKey: "indent_status",
				header: "Priority",
				cell: ({ row }: { row: Row<IndentRecord> }) => {
					const status = row.original.indent_status;
					return (
						<Pill variant={status === "Critical" ? "reject" : "secondary"}>
							{status}
						</Pill>
					);
				},
			},
			{
				accessorKey: "no_day",
				header: "Days",
				cell: ({ getValue }) => (
					<div className="text-right">{getValue() as number}</div>
				),
			},
			{
				accessorKey: "attachment",
				header: "Attachment",
				cell: ({ row }: { row: Row<IndentRecord> }) => {
					const attachment = row.original.attachment;
					return attachment ? (
						<a
							href={attachment}
							target="_blank"
							rel="noopener noreferrer"
							className="text-green-600 hover:underline"
						>
							Attachment
						</a>
					) : null;
				},
			},
			{
				accessorKey: "timestamp",
				header: "Date",
				cell: ({ row }) =>
					row.original.timestamp
						? formatDate(new Date(row.original.timestamp))
						: "-",
			},
			{
				accessorKey: "planned1",
				header: "Planned Date",
				cell: ({ row }) =>
					row.original.planned1
						? formatDate(new Date(row.original.planned1))
						: "-",
			},
		],
		[],
	);

	const historyColumns = useMemo<ColumnDef<IndentRecord>[]>(
		() => [
			{ accessorKey: "indent_number", header: "Indent No." },
			{ accessorKey: "firm_name_match", header: "Firm Name" },
			{ accessorKey: "indenter_name", header: "Indenter" },
			{ accessorKey: "department", header: "Category" },
			{
				accessorKey: "product_name",
				header: "Product",
				cell: ({ getValue }) => (
					<div
						title={String(getValue() ?? "")}
						className="max-w-[180px] truncate whitespace-nowrap"
					>
						{getValue() as string}
					</div>
				),
			},
			{ accessorKey: "area_of_use", header: "Area of Use" },
			{
				accessorKey: "approved_quantity",
				header: "Quantity",
				cell: ({ row, table }: { row: any; table: any }) => {
					const id = row.original.id;
					const isEditing = table.options.meta?.editingRow === id;
					const val =
						table.options.meta?.editValues?.approved_quantity ??
						row.original.approved_quantity;
					return isEditing ? (
						<Input
							type="number"
							value={val}
							onChange={(e) =>
								table.options.meta?.onInputChange(
									"approved_quantity",
									Number(e.target.value),
								)
							}
							className="indent-quantity-input w-[60px] text-xs"
						/>
					) : (
						<div className="flex items-center justify-end gap-2">
							{row.original.approved_quantity}
							{(<span style={{display:'contents'}} data-workspace-tab={"history"} data-workspace-action-scope={"write"}>{(
								<Button
									variant="ghost"
									size="icon"
									className="h-4 w-4 cursor-pointer"
									onClick={() => handleEditClick(row.original)}
								>
									<PenSquare className="h-3 w-3" />
								</Button>
							)}</span>)}
						</div>
					);
				},
			},
			{
				accessorKey: "uom",
				header: "UOM",
				cell: ({ row, table }: { row: any; table: any }) => {
					const id = row.original.id;
					const isEditing = table.options.meta?.editingRow === id;
					const val = table.options.meta?.editValues?.uom ?? row.original.uom;
					return isEditing ? (
						<Input
							value={val}
							onChange={(e) =>
								table.options.meta?.onInputChange("uom", e.target.value)
							}
							className="indent-quantity-input w-[60px] text-xs"
						/>
					) : (
						<div className="flex items-center gap-2">
							{row.original.uom}
							{(<span style={{display:'contents'}} data-workspace-tab={"history"} data-workspace-action-scope={"write"}>{!isEditing && (
								<Button
									variant="ghost"
									size="icon"
									className="h-4 w-4 cursor-pointer"
									onClick={() => handleEditClick(row.original)}
								>
									<PenSquare className="h-3 w-3" />
								</Button>
							)}</span>)}
						</div>
					);
				},
			},
			{
				accessorKey: "specifications",
				header: "Specifications",
				cell: ({ getValue }) => (
					<div
						title={String(getValue() ?? "")}
						className="max-w-[180px] truncate whitespace-nowrap"
					>
						{getValue() as string}
					</div>
				),
			},
			{
				accessorKey: "indent_status",
				header: "Priority",
				cell: ({ row }: { row: Row<IndentRecord> }) => {
					const status = row.original.indent_status;
					return (
						<Pill variant={status === "Critical" ? "reject" : "secondary"}>
							{status}
						</Pill>
					);
				},
			},
			{
				accessorKey: "no_day",
				header: "Days",
				cell: ({ getValue }) => (
					<div className="text-right">{getValue() as number}</div>
				),
			},
			{
				accessorKey: "timestamp",
				header: "Request Date",
				cell: ({ row }) =>
					row.original.timestamp
						? formatDate(new Date(row.original.timestamp))
						: "-",
			},
			{
				accessorKey: "actual1",
				header: "Approval Date",
				cell: ({ row }) =>
					row.original.actual1
						? formatDate(new Date(row.original.actual1))
						: "-",
			},
			{
				accessorKey: "planned1",
				header: "Planned Date",
				cell: ({ row }) =>
					row.original.planned1
						? formatDate(new Date(row.original.planned1))
						: "-",
			},
			...(permissionColumns([
						{
							id: "editActions",
							cell: ({
								row,
								table,
							}: {
								row: Row<IndentRecord>;
								table: any;
							}) => {
								const id = row.original.id;
								const isEditing = table.options.meta?.editingRow === id;
								return isEditing ? (
									<div className="flex gap-2">
										<Button size="sm" onClick={() => handleSaveEdit(id)}>
											Save
										</Button>
										<Button
											size="sm"
											variant="outline"
											onClick={handleCancelEdit}
										>
											Cancel
										</Button>
									</div>
								) : null;
							},
						},
					], "history", "write")),
		],
		[handleEditClick, handleSaveEdit, handleCancelEdit],
	);

	const schema = z
		.object({
			approval: z.enum(["Reject", "Three Party", "Regular"], {
				required_error: "Please select an approval status",
			}),
			approvedQuantity: z.coerce.number().optional(),
		})
		.superRefine((data, ctx) => {
			if (data.approval !== "Reject") {
				if (!data.approvedQuantity || data.approvedQuantity <= 0) {
					ctx.addIssue({
						path: ["approvedQuantity"],
						code: z.ZodIssueCode.custom,
						message: "Approved quantity must be greater than 0",
					});
				}
			}
		});

	const form = useForm<z.infer<typeof schema>>({
		resolver: zodResolver(schema),
		defaultValues: { approvedQuantity: undefined, approval: "Regular" },
	});

	useEffect(() => {
		if (selectedIndent) {
			form.setValue("approvedQuantity", selectedIndent.quantity);
			form.setValue("approval", "Regular");
		}
	}, [selectedIndent, form]);

	const handleReject = async () => {
		if (!selectedIndent) return;
		try {
			const currentDateTime = new Date().toISOString();
			await updateIndentApproval(selectedIndent.id, {
				actual1: currentDateTime,
				vendor_type: "Reject",
				approved_quantity: 0,
			});
			toast.success(
				`Rejected indent item from ${selectedIndent.indent_number}`,
			);
			setOpenDialog(false);
			setSelectedIndent(null);
			fetchData();
		} catch (err) {
			console.error("Error rejecting indent:", err);
			toast.error("Failed to reject indent");
		}
	};

	async function onSubmit(values: z.infer<typeof schema>) {
		try {
			if (!selectedIndent) return;

			const currentDateTime = new Date().toISOString();

			await updateIndentApproval(selectedIndent.id, {
				actual1: currentDateTime,
				vendor_type: values.approval,
				approved_quantity: values.approvedQuantity ?? selectedIndent.quantity,
				// Set planned2 for approved indents (not rejected)
				...(values.approval !== "Reject" && { planned2: currentDateTime }),
			});

			toast.success(
				`Updated approval status of ${selectedIndent.indent_number}`,
			);
			setOpenDialog(false);
			form.reset();
			setSelectedIndent(null);
			fetchData();
		} catch (err) {
			console.error("Error approving indent:", err);
			toast.error("Failed to approve indent");
		}
	}

	const handleBulkSubmit = async () => {
		const selectedIds = Object.keys(rowSelection).filter(
			(id) => rowSelection[id],
		);
		if (selectedIds.length === 0) {
			toast.warn("Please select items first");
			return;
		}

		setBulkSubmitting(true);
		try {
			const currentDateTime = new Date().toISOString();
			const selectedIndents = pendingData.filter((i) =>
				selectedIds.includes(String(i.id)),
			);

			for (const indent of selectedIndents) {
				const qtyToApprove = editedQuantities[indent.id] ?? indent.quantity;
				const status = editedStatuses[indent.id] ?? "Regular";
				await updateIndentApproval(indent.id, {
					actual1: currentDateTime,
					vendor_type: status,
					approved_quantity: status === "Reject" ? 0 : qtyToApprove,
					...(status !== "Reject" && { planned2: currentDateTime }),
				});
			}

			toast.success(`Successfully processed ${selectedIds.length} items`);
			setRowSelection({});
			setEditedStatuses({});
			setEditedQuantities({});
			fetchData();
		} catch (err) {
			console.error("Error in bulk approval:", err);
			toast.error("Failed to process some items");
		} finally {
			setBulkSubmitting(false);
		}
	};

	function onError(e: FieldErrors<z.infer<typeof schema>>) {
		console.log(e);
		toast.error("Please fill all required fields");
	}

	const selectedCount = pendingData.filter(
		(row) => rowSelection[String(row.id)],
	).length;
	const toolbarTabs = () => (
		<TabsList className="indent-tabs !h-[34px] shrink-0 !p-[3px] gap-1 !rounded-full !bg-slate-100 border border-slate-200">
			<TabsTrigger
				value="pending"
				className="!h-[28px] px-3 cursor-pointer !rounded-full whitespace-nowrap data-[state=active]:!bg-[var(--theme-surface)] data-[state=active]:!text-[var(--theme-text)]"
			>
				Pending ({pendingData.length})
			</TabsTrigger>
			<TabsTrigger
				value="history"
				className="!h-[28px] px-3 cursor-pointer !rounded-full whitespace-nowrap data-[state=active]:!bg-[var(--theme-surface)] data-[state=active]:!text-[var(--theme-text)]"
			>
				History ({historyData.length})
			</TabsTrigger>
		</TabsList>
	);
	const filterFields = [
		{ key: "firm_name_match", label: "Firm" },
		{ key: "department", label: "Category" },
		{ key: "indent_status", label: "Priority" },
	];

	return (
		<div className="indent-approval-page min-w-0">
			<style>{indentApprovalStyles}</style>
			<Dialog open={openDialog} onOpenChange={setOpenDialog}>
				<Tabs
					defaultValue="pending"
					className="indent-approval-layout min-w-0 gap-3"
				>
					<div className="indent-approval-heading">
						<Heading
							heading="Department Indent Approval"
							subtext="Review, approve, or reject indent requests."
							theme="ice-blue"
							compactHeader
						>
							<CheckSquare size={50} className="text-primary" />
						</Heading>
					</div>

					<TabsContent value="pending" className="mt-0 min-w-0">
						<DataTable
							compact
							visibleRows={8}
							paginationSize={8}
							inlineToolbar
							className="indent-approval-frame"
							toolbarTabs={toolbarTabs()}
							filterFields={filterFields}
							filterSource={allData}
							data={pendingData}
							columns={columns}
							searchFields={[
								"indent_number",
								"product_name",
								"department",
								"indenter_name",
								"vendor_type",
								"firm_name_match",
								"area_of_use",
							]}
							dataLoading={dataLoading}
							rowSelection={rowSelection}
							onRowSelectionChange={setRowSelection}
							getRowId={(row) => String(row.id)}
							meta={{
								editedStatuses,
								editedQuantities,
								updateStatus: (id: number, val: string) =>
									setEditedStatuses((prev) => ({ ...prev, [id]: val })),
								updateQuantity: (id: number, val: number) =>
									setEditedQuantities((prev) => ({ ...prev, [id]: val })),
							}}
							extraActions={
								<>
									<Button
										type="button"
										variant="outline"
										onClick={() => handleDownload(pendingData)}
										className="indent-toolbar-control !h-[34px] !min-h-[34px] !px-3 !py-0 cursor-pointer gap-1.5"
									>
										<DownloadOutlined /> CSV
									</Button>
									{(<span style={{display:'contents'}} data-workspace-tab={"pending"} data-workspace-action-scope={"approve"}>{selectedCount > 0 && (
										<Button
											type="button"
											onClick={handleBulkSubmit}
											disabled={bulkSubmitting}
											size="sm"
											className="indent-toolbar-control !h-[34px] !min-h-[34px] !px-3 !py-0 cursor-pointer whitespace-nowrap"
										>
											{bulkSubmitting
												? "Processing..."
												: `Submit (${selectedCount})`}
										</Button>
									)}</span>)}
								</>
							}
						/>
					</TabsContent>
					<TabsContent value="history" className="mt-0 min-w-0">
						<DataTable
							compact
							visibleRows={8}
							paginationSize={8}
							inlineToolbar
							className="indent-approval-frame"
							toolbarTabs={toolbarTabs()}
							filterFields={filterFields}
							filterSource={allData}
							extraActions={
								<Button
									type="button"
									variant="outline"
									onClick={() => handleDownload(historyData)}
									className="indent-toolbar-control !h-[34px] !min-h-[34px] !px-3 !py-0 cursor-pointer gap-1.5"
								>
									<DownloadOutlined /> CSV
								</Button>
							}
							data={historyData}
							columns={historyColumns}
							searchFields={[
								"indent_number",
								"product_name",
								"department",
								"indenter_name",
								"vendor_type",
								"firm_name_match",
								"area_of_use",
							]}
							dataLoading={dataLoading}
							meta={{
								editingRow,
								editValues,
								onInputChange: handleInputChange,
							}}
						/>
					</TabsContent>
				</Tabs>

				{selectedIndent && (
					<DialogContent className="indent-approval-dialog bg-white sm:max-w-[460px]">
						<Form {...form}>
							<form
								onSubmit={form.handleSubmit(onSubmit, onError)}
								className="grid gap-5"
							>
								<DialogHeader className="grid gap-2">
									<DialogTitle>Approve Indent</DialogTitle>
									<DialogDescription>
										Approve indent{" "}
										<span className="font-medium">
											{selectedIndent.indent_number}
										</span>
									</DialogDescription>
								</DialogHeader>

								<div className="grid gap-3">
									<FormField
										control={form.control}
										name="approvedQuantity"
										render={({ field }) => (
											<FormItem>
												<FormLabel>Approved Quantity</FormLabel>
												<FormControl>
													<Input
														{...field}
														type="number"
														placeholder="Enter quantity to approve"
													/>
												</FormControl>
											</FormItem>
										)}
									/>
								</div>
								<DialogFooter className="flex justify-between items-center w-full">
									<div className="flex gap-2">
										<Button
											type="button"
											variant="destructive"
											onClick={handleReject}
											className="bg-red-600 hover:bg-red-700"
										>
											Reject Indent
										</Button>
									</div>

									<div className="flex gap-2">
										<DialogClose asChild>
											<Button type="button" variant="outline">
												Close
											</Button>
										</DialogClose>

										<Button
											type="submit"
											disabled={form.formState.isSubmitting}
										>
											{form.formState.isSubmitting && (
												<Loader
													size={20}
													color="white"
													aria-label="Loading Spinner"
												/>
											)}
											Approve
										</Button>
									</div>
								</DialogFooter>
							</form>
						</Form>
					</DialogContent>
				)}
			</Dialog>
		</div>
	);
}
