import Heading from "../element/Heading";

import { useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
	Database,
	MoreHorizontal,
	RefreshCw,
	Pencil,
	Plus,
	Trash,
	Search,
	Download,
	Package,
	Building2,
	Layers,
	Building,
} from "lucide-react";
import DataTable from "../element/DataTable";
import { supabase } from "@/lib/supabase";
import { fetchMasterRecords } from "@/services/masterService";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { Button } from "../ui/button";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "../ui/select";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "../ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel } from "../ui/form";
import { Input } from "../ui/input";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PuffLoader as Loader } from "react-spinners";
// import { toast } from "sonner";
import { toast } from "react-toastify";
import { useSheets } from "@/context/SheetsContext";

interface MasterRecord {
	id: number;
	itemName: string;
	uom: string;
	department: string;
	groupHead: string;
	category: string;
	areaOfUse: string;
	location: string;
	vendorName: string;
	firmName: string;
	companyName: string;
}

const schema = z.object({
	itemName: z.string().min(1, "Item name is required"),
	uom: z.string().optional(),
	department: z.string().optional(),
	groupHead: z.string().optional(),
	category: z.string().optional(),
	areaOfUse: z.string().optional(),
	location: z.string().optional(),
	vendorName: z.string().optional(),
	firmName: z.string().optional(),
	companyName: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

const emptyValues: FormValues = {
	itemName: "",
	uom: "",
	department: "",
	groupHead: "",
	category: "",
	areaOfUse: "",
	location: "",
	vendorName: "",
	firmName: "",
	companyName: "",
};

const firmLabel = (name: string) => name.trim().replace(/\s+/g, " ");
const firmKey = (name: string) => firmLabel(name).toLowerCase();

export default () => {
	const { updateMasterSheet } = useSheets();
	const [tableData, setTableData] = useState<MasterRecord[]>([]);
	const [dataLoading, setDataLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [openDialog, setOpenDialog] = useState(false);
	const [selectedRecord, setSelectedRecord] = useState<MasterRecord | null>(
		null,
	);

	const [search, setSearch] = useState("");
	const [departmentFilter, setDepartmentFilter] = useState("__all__");
	const [firmFilter, setFirmFilter] = useState("__all__");
	const [deleteRecord, setDeleteRecord] = useState<MasterRecord | null>(null);
	const [deleting, setDeleting] = useState(false);
	const departments = useMemo(
		() =>
			[...new Set(tableData.map((r) => r.department).filter(Boolean))].sort(),
		[tableData],
	);
	const firms = useMemo(
		() => {
			const names = new Map<string, string>();
			for (const record of tableData) {
				const key = firmKey(record.firmName);
				if (key && !names.has(key)) names.set(key, firmLabel(record.firmName));
			}
			return [...names.values()].sort();
		},
		[tableData],
	);
	const groups = useMemo(
		() => new Set(tableData.map((r) => r.groupHead).filter(Boolean)).size,
		[tableData],
	);
	const visibleData = useMemo(
		() =>
			tableData.filter(
				(r) =>
					(departmentFilter === "__all__" ||
						r.department === departmentFilter) &&
					(firmFilter === "__all__" || firmKey(r.firmName) === firmKey(firmFilter)) &&
					Object.entries(r).some(
						([key, value]) =>
							key !== "id" &&
							String(value).toLowerCase().includes(search.trim().toLowerCase()),
					),
			),
		[tableData, search, departmentFilter, firmFilter],
	);
	const exportCSV = () => {
		if (!visibleData.length) {
			toast.warn("No records available to export!");
			return;
		}
		try {
			const fields = [
				"itemName",
				"uom",
				"department",
				"groupHead",
				"category",
				"areaOfUse",
				"location",
				"vendorName",
				"firmName",
				"companyName",
			] as const;
			const quote = (value: unknown) =>
				'"' + String(value ?? "").replace(/"/g, '""') + '"';
			const csv = [
				"Item Name,UOM,Department,Group,Category,Area of Use,Location,Vendor Name,Firm Name,Company Name",
				...visibleData.map((r) => fields.map((k) => quote(r[k])).join(",")),
			].join("\r\n");
			const url = URL.createObjectURL(
				new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" }),
			);
			const a = document.createElement("a");
			a.href = url;
			a.download = `master-${new Date().toISOString().slice(0, 10)}.csv`;
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(url), 1000);
			toast.success("CSV export started successfully!");
		} catch (error) {
			console.error(error);
			toast.error("Failed to export CSV!");
		}
	};
	const form = useForm<FormValues>({
		resolver: zodResolver(schema),
		defaultValues: emptyValues,
	});

	const fetchData = async (manual = false) => {
		try {
			if (manual) setRefreshing(true);
			else setDataLoading(true);
			setTableData(
				(await fetchMasterRecords()).map((r: any) => ({
					id: r.id,
					itemName: r.item_name || "",
					uom: r.uom || "",
					department: r.department || "",
					groupHead: r.group_name || "",
					category: r.category || "",
					areaOfUse: r.area_of_use || "",
					location: r.where || "",
					vendorName: r.vendor_name || "",
					firmName: r.firm_name || "",
					companyName: r.company_name || "",
				})),
			);
			if (manual) toast.success("Data refreshed successfully!");
		} catch (error) {
			console.error("Error fetching master data:", error);
			toast.error(
				manual ? "Failed to refresh data!" : "Failed to load master data",
			);
		} finally {
			setDataLoading(false);
			setRefreshing(false);
		}
	};

	useEffect(() => {
		fetchData();
	}, []);

	useEffect(() => {
		if (!openDialog) {
			setSelectedRecord(null);
			return;
		}
		if (selectedRecord) {
			form.reset({
				itemName: selectedRecord.itemName,
				uom: selectedRecord.uom,
				department: selectedRecord.department,
				groupHead: selectedRecord.groupHead,
				category: selectedRecord.category,
				areaOfUse: selectedRecord.areaOfUse,
				location: selectedRecord.location,
				vendorName: selectedRecord.vendorName,
				firmName: selectedRecord.firmName,
				companyName: selectedRecord.companyName,
			});
		} else {
			form.reset(emptyValues);
		}
	}, [openDialog, selectedRecord]);

	async function onSubmit(values: FormValues) {
		const duplicate = tableData.some(
			(r) =>
				r.itemName.trim().toLowerCase() ===
					values.itemName.trim().toLowerCase() && r.id !== selectedRecord?.id,
		);
		if (duplicate) {
			toast.error("An item with this name already exists");
			return;
		}

		const dbRow = {
			item_name: values.itemName,
			uom: values.uom || "",
			department: values.department || "",
			group_name: values.groupHead || "",
			category: values.category || "",
			area_of_use: values.areaOfUse || "",
			where: values.location || "",
			vendor_name: values.vendorName || "",
			firm_name: values.firmName || "",
			company_name: values.companyName || "",
		};

		try {
			if (selectedRecord) {
				const { error } = await supabase
					.from("master")
					.update(dbRow)
					.eq("id", selectedRecord.id);
				if (error) throw error;
				toast.success("Updated master item");
			} else {
				const { error } = await supabase.from("master").insert([dbRow]);
				if (error) throw error;
				toast.success("Added master item");
			}
			setOpenDialog(false);
			fetchData();
			updateMasterSheet();
		} catch (error) {
			console.error("Error saving master item:", error);
			toast.error("Failed to save master item");
		}
	}

	async function handleDelete(record: MasterRecord) {
		setDeleting(true);
		try {
			const { error } = await supabase
				.from("master")
				.delete()
				.eq("id", record.id);
			if (error) throw error;
			toast.success("Deleted master item");
			setDeleteRecord(null);
			fetchData();
			updateMasterSheet();
		} catch (error) {
			console.error("Error deleting master item:", error);
			toast.error("Failed to delete master item");
		} finally {
			setDeleting(false);
		}
	}

	function onError(e: any) {
		console.log(e);
		toast.error("Please fill all required fields");
	}

	const columns: ColumnDef<MasterRecord>[] = [
		{
			id: "srNo",
			header: "SR no.",
			cell: ({ row }) => <>{row.index + 1}</>,
		},
		{
			accessorKey: "itemName",
			header: "Item Name",
			cell: ({ row }) => (
				<div className="master-cell" title={row.original.itemName}>
					{row.original.itemName}
				</div>
			),
		},
		{
			accessorKey: "uom",
			header: "UOM",
			cell: ({ row }) => (
				<span className="master-cell" title={row.original.uom}>
					{row.original.uom}
				</span>
			),
		},
		{
			accessorKey: "department",
			header: "Department",
			cell: ({ row }) => (
				<span className="master-cell" title={row.original.department}>
					{row.original.department}
				</span>
			),
		},
		{
			accessorKey: "groupHead",
			header: "Group",
			cell: ({ row }) => (
				<span className="master-cell" title={row.original.groupHead}>
					{row.original.groupHead}
				</span>
			),
		},
		{
			accessorKey: "category",
			header: "Category",
			cell: ({ row }) => (
				<span className="master-cell" title={row.original.category}>
					{row.original.category}
				</span>
			),
		},
		{
			accessorKey: "areaOfUse",
			header: "Area of Use",
			cell: ({ row }) => (
				<span className="master-cell" title={row.original.areaOfUse}>
					{row.original.areaOfUse}
				</span>
			),
		},
		{
			accessorKey: "location",
			header: "Location",
			cell: ({ row }) => (
				<span className="master-cell" title={row.original.location}>
					{row.original.location}
				</span>
			),
		},
		{
			accessorKey: "vendorName",
			header: "Vendor Name",
			cell: ({ row }) => (
				<span className="master-cell" title={row.original.vendorName}>
					{row.original.vendorName}
				</span>
			),
		},
		{
			accessorKey: "firmName",
			header: "Firm Name",
			cell: ({ row }) => (
				<span className="master-cell" title={row.original.firmName}>
					{row.original.firmName}
				</span>
			),
		},
		{
			accessorKey: "companyName",
			header: "Company Name",
			cell: ({ row }) => (
				<span className="master-cell" title={row.original.companyName}>
					{row.original.companyName}
				</span>
			),
		},
		{
			id: "actions",
			header: "Action",
			cell: ({ row }) => {
				const record = row.original;
				return (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button variant="ghost" className="h-8 w-8 p-0">
								<span className="sr-only">Open menu</span>
								<MoreHorizontal className="h-4 w-4" />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							<DropdownMenuItem
								onClick={() => {
									setSelectedRecord(record);
									setOpenDialog(true);
								}}
							>
								<Pencil className="h-4 w-4 mr-2" /> Edit
							</DropdownMenuItem>
							<DropdownMenuItem onClick={() => setDeleteRecord(record)}>
								<Trash className="h-4 w-4 mr-2 text-destructive" /> Delete
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				);
			},
		},
	];

	return (
		<div className="master-page min-w-0 space-y-3 p-3">
			<style>{`
.master-page,.master-dialog{font-family:Calibri,sans-serif!important}
.master-kpis{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:8px}
@media(max-width:700px){.master-kpis{grid-template-columns:repeat(2,minmax(0,1fr))!important}}
.master-kpi{padding:9px 12px!important;min-height:65px!important;box-shadow:none!important}
.master-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.master-toolbar :is(button,input){height:34px!important;min-height:34px!important;white-space:nowrap}
.master-search{border:1px solid var(--theme-border,#d5deea);border-radius:7px;height:34px;background:var(--theme-surface,white)}
.master-search input{border:0!important;box-shadow:none!important;height:32px!important;min-height:0!important}
.master-refresh,.master-refresh:hover,.master-refresh:active,.master-refresh:focus{width:115px!important;background:var(--theme-surface,white)!important;color:var(--theme-text,#334155)!important;-webkit-text-fill-color:var(--theme-text,#334155)!important}
.master-frame{overflow:auto!important;max-width:100%}
.master-frame table{table-layout:fixed!important;width:1320px!important;min-width:1320px!important;border-collapse:separate!important;border-spacing:0!important}
.master-frame table :is(th,td){box-sizing:border-box!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;padding:0 8px!important;font-size:12px!important;border-right:1px solid var(--theme-border,#cdd8e6)!important;border-bottom:1px solid var(--theme-border,#dce4ef)!important;text-align:left!important;vertical-align:middle!important}
.master-frame table th{height:34px!important;background:var(--theme-table-head,#e5edf7)!important;color:var(--theme-text,#26374c)!important;text-transform:none!important}
.master-frame tbody tr:not(.rs-empty-row),.master-frame td:not([colspan]){height:32px!important;min-height:32px!important;max-height:32px!important}
.master-frame th>div>div:first-child{justify-content:flex-start!important}
.master-frame th>div>div:last-child:not(:first-child){width:14px!important}
.master-frame th span{padding:0!important;text-align:inherit!important}
.master-frame :is(th,td):is([data-column-id="srNo"],[data-column-id="actions"]){text-align:center!important}
.master-frame th:is(:first-child,:last-child)>div>div:first-child{justify-content:center!important}
.master-frame tbody tr:nth-child(even){background:var(--theme-surface,#f7f9fc)!important}
.master-frame :is(th,td):last-child:not([colspan]){position:sticky!important;z-index:3;background:var(--theme-surface,#fff)!important}
.master-frame tbody td:is(:first-child,:nth-child(2)):not([colspan]){position:static!important;left:auto!important;right:auto!important;box-shadow:none!important}
.master-frame thead th:is(:first-child,:nth-child(2)){position:sticky!important;top:0!important;left:auto!important;right:auto!important;box-shadow:none!important}
.master-frame :is(th,td):last-child:not([colspan]){right:0}
.master-frame thead th{background:var(--theme-table-head,#e5edf7)!important;z-index:4}
.master-frame table thead,.master-frame table thead tr{position:static!important;inset:auto!important;z-index:auto!important;transform:none!important;overflow:visible!important}
.master-frame table thead tr th{position:sticky!important;top:0!important;left:auto!important;right:auto!important;z-index:4!important}
.master-frame table thead tr th[data-column-id="actions"]{position:sticky!important;top:0!important;right:0!important;left:auto!important;inset-inline-start:auto!important;inset-inline-end:0!important;z-index:6!important;background:var(--theme-table-head,#e5edf7)!important}
.master-frame table tbody tr td[data-column-id="actions"]{position:sticky!important;right:0!important;left:auto!important;z-index:3!important}
.master-frame tbody tr:nth-child(even) td:not([colspan]){background:var(--theme-surface,#f7f9fc)!important}
.master-cell{display:block;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;max-width:100%}
.master-frame td:last-child button{height:28px!important;min-height:28px!important;color:var(--theme-text,#334155)!important;background:transparent!important}
.master-dialog input,.master-dialog button{height:34px!important;min-height:34px!important}
.master-dialog .master-section{background:var(--theme-wash,#edf4fc);border-radius:6px;padding:8px!important;border:0!important}
.master-frame th:nth-child(1){width:55px!important;min-width:55px!important;max-width:55px!important}
.master-frame th:nth-child(2){width:190px!important;min-width:190px!important;max-width:190px!important}
.master-frame th:nth-child(3){width:65px!important;min-width:65px!important;max-width:65px!important}
.master-frame th:nth-child(4){width:130px!important;min-width:130px!important;max-width:130px!important}
.master-frame th:nth-child(5){width:105px!important;min-width:105px!important;max-width:105px!important}
.master-frame th:nth-child(6){width:105px!important;min-width:105px!important;max-width:105px!important}
.master-frame th:nth-child(7){width:105px!important;min-width:105px!important;max-width:105px!important}
.master-frame th:nth-child(8){width:90px!important;min-width:90px!important;max-width:90px!important}
.master-frame th:nth-child(9){width:145px!important;min-width:145px!important;max-width:145px!important}
.master-frame th:nth-child(10){width:105px!important;min-width:105px!important;max-width:105px!important}
.master-frame th:nth-child(11){width:155px!important;min-width:155px!important;max-width:155px!important}
.master-frame th:nth-child(12){width:70px!important;min-width:70px!important;max-width:70px!important}
`}</style>
			<Dialog open={openDialog} onOpenChange={setOpenDialog}>
				<Heading
					heading="Master"
					subtext="Manage products, departments and master information"
					theme="ice-blue"
				>
					<Database size={28} className="text-blue-600" />
				</Heading>
				<div className="master-kpis">
					{[
						{
							label: "Total Items",
							value: tableData.length,
							Icon: Package,
							color: "text-blue-600",
						},
						{
							label: "Departments",
							value: departments.length,
							Icon: Building2,
							color: "text-emerald-600",
						},
						{
							label: "Product Groups",
							value: groups,
							Icon: Layers,
							color: "text-violet-600",
						},
						{
							label: "Total Firms",
							value: firms.length,
							Icon: Building,
							color: "text-amber-600",
						},
					].map(({ label, value, Icon, color }) => (
						<div
							key={label}
							className="master-kpi rounded-lg border border-blue-100 bg-white min-w-0"
						>
							<div className="flex items-center justify-between gap-2 text-xs text-slate-500">
								{label}
								<Icon size={18} className={color} />
							</div>
							{dataLoading ? (
								<div className="mt-2 h-7 w-16 animate-pulse rounded bg-slate-100" />
							) : (
								<div className="mt-1 text-xl font-bold tabular-nums text-slate-900">
									{value}
								</div>
							)}
						</div>
					))}
				</div>
				<div className="min-w-0 rounded-xl border border-blue-100 bg-white p-2 shadow-sm">
					<div className="px-1 pb-1">
						<div className="master-toolbar">
							<div className="master-search relative min-w-[180px] flex-1">
								<Search
									size={16}
									className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
								/>
								<Input
									aria-label="Search master items"
									placeholder="Search items..."
									value={search}
									onChange={(e) => setSearch(e.target.value)}
									className="h-9 border-blue-100 bg-white pl-9"
								/>
							</div>
							<Select
								value={departmentFilter}
								onValueChange={setDepartmentFilter}
							>
								<SelectTrigger
									aria-label="Department"
									className="!h-9 w-40 shrink-0 border-blue-100 bg-white"
								>
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="__all__">All Departments</SelectItem>
									{departments.map((v) => (
										<SelectItem key={v} value={v}>
											{v}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<Select value={firmFilter} onValueChange={setFirmFilter}>
								<SelectTrigger
									aria-label="Firm"
									className="!h-9 w-36 shrink-0 border-blue-100 bg-white"
								>
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="__all__">All Firms</SelectItem>
									{firms.map((v) => (
										<SelectItem key={v} value={v}>
											{v}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<Button
								type="button"
								variant="outline"
								className="master-refresh shrink-0"
								disabled={refreshing || dataLoading}
								onClick={() => void fetchData(true)}
							>
								<RefreshCw
									size={15}
									className={refreshing ? "animate-spin" : ""}
								/>{" "}
								Refresh
							</Button>
							<Button
								type="button"
								variant="outline"
								onClick={exportCSV}
								disabled={dataLoading}
								className="h-9 shrink-0 border-blue-200 bg-white text-blue-700 hover:bg-blue-50"
							>
								<Download size={15} /> Export CSV
							</Button>
							<Button
								type="button"
								onClick={() => {
									setSelectedRecord(null);
									setOpenDialog(true);
								}}
								className="h-9 shrink-0 bg-blue-600 text-white hover:bg-blue-700"
							>
								<Plus size={15} /> Add New Item
							</Button>
						</div>
					</div>
					<DataTable
						className="master-frame"
						paginationSize={8}
						data={visibleData}
						columns={columns}
						dataLoading={dataLoading}
						compact
						visibleRows={8}
						totalRecords={tableData.length}
					/>
				</div>

				<DialogContent className="master-dialog sm:max-w-4xl max-h-[90vh] overflow-y-auto border-blue-100 bg-white">
					<Form {...form}>
						<form
							onSubmit={form.handleSubmit(onSubmit, onError)}
							className="grid gap-3"
						>
							<DialogHeader>
								<DialogTitle className="text-slate-900">
									{selectedRecord ? "Edit" : "Add"} Master Item
								</DialogTitle>
								<DialogDescription>
									Manage product, storage and business information.
								</DialogDescription>
							</DialogHeader>

							<div className="grid grid-cols-2 md:grid-cols-4 gap-3">
								<div className="col-span-2 md:col-span-4 master-section border-b border-blue-100 pb-2 text-sm font-semibold text-blue-700">
									Product Information
								</div>
								<FormField
									control={form.control}
									name="itemName"
									render={({ field }) => (
										<FormItem className="col-span-2 md:col-span-4">
											<FormLabel>
												Item Name<span className="text-destructive">*</span>
											</FormLabel>
											<FormControl>
												<Input placeholder="Enter item name" {...field} />
											</FormControl>
										</FormItem>
									)}
								/>
								<FormField
									control={form.control}
									name="uom"
									render={({ field }) => (
										<FormItem>
											<FormLabel>UOM</FormLabel>
											<FormControl>
												<Input placeholder="e.g. PCS" {...field} />
											</FormControl>
										</FormItem>
									)}
								/>
								<FormField
									control={form.control}
									name="department"
									render={({ field }) => (
										<FormItem>
											<FormLabel>Department</FormLabel>
											<FormControl>
												<Input placeholder="e.g. MECHANICAL" {...field} />
											</FormControl>
										</FormItem>
									)}
								/>
								<FormField
									control={form.control}
									name="groupHead"
									render={({ field }) => (
										<FormItem>
											<FormLabel>Group</FormLabel>
											<FormControl>
												<Input placeholder="e.g. BEARING" {...field} />
											</FormControl>
										</FormItem>
									)}
								/>
								<FormField
									control={form.control}
									name="category"
									render={({ field }) => (
										<FormItem>
											<FormLabel>Category</FormLabel>
											<FormControl>
												<Input placeholder="e.g. Others" {...field} />
											</FormControl>
										</FormItem>
									)}
								/>
								<div className="col-span-2 md:col-span-4 master-section border-b border-blue-100 pb-2 pt-2 text-sm font-semibold text-blue-700">
									Storage Information
								</div>
								<FormField
									control={form.control}
									name="areaOfUse"
									render={({ field }) => (
										<FormItem className="md:col-span-2">
											<FormLabel>Area of Use</FormLabel>
											<FormControl>
												<Input placeholder="e.g. RT-29" {...field} />
											</FormControl>
										</FormItem>
									)}
								/>
								<FormField
									control={form.control}
									name="location"
									render={({ field }) => (
										<FormItem className="md:col-span-2">
											<FormLabel>Location</FormLabel>
											<FormControl>
												<Input placeholder="Storage location" {...field} />
											</FormControl>
										</FormItem>
									)}
								/>
								<div className="col-span-2 md:col-span-4 master-section border-b border-blue-100 pb-2 pt-2 text-sm font-semibold text-blue-700">
									Business Information
								</div>
								<FormField
									control={form.control}
									name="vendorName"
									render={({ field }) => (
										<FormItem className="md:col-span-2">
											<FormLabel>Vendor Name</FormLabel>
											<FormControl>
												<Input placeholder="Vendor name" {...field} />
											</FormControl>
										</FormItem>
									)}
								/>
								<FormField
									control={form.control}
									name="firmName"
									render={({ field }) => (
										<FormItem>
											<FormLabel>Firm Name</FormLabel>
											<FormControl>
												<Input placeholder="Firm name" {...field} />
											</FormControl>
										</FormItem>
									)}
								/>
								<FormField
									control={form.control}
									name="companyName"
									render={({ field }) => (
										<FormItem>
											<FormLabel>Company Name</FormLabel>
											<FormControl>
												<Input placeholder="Company name" {...field} />
											</FormControl>
										</FormItem>
									)}
								/>
							</div>

							<DialogFooter>
								<DialogClose asChild>
									<Button variant="outline" type="button">
										Cancel
									</Button>
								</DialogClose>
								<Button
									type="submit"
									disabled={form.formState.isSubmitting}
									className="bg-blue-600 text-white hover:bg-blue-700"
								>
									{form.formState.isSubmitting && (
										<Loader size={16} color="white" className="mr-2" />
									)}
									{selectedRecord ? "Save" : "Add"}
								</Button>
							</DialogFooter>
						</form>
					</Form>
				</DialogContent>
			</Dialog>
			<Dialog
				open={!!deleteRecord}
				onOpenChange={(open) => {
					if (!open && !deleting) setDeleteRecord(null);
				}}
			>
				<DialogContent className="sm:max-w-md bg-white">
					<DialogHeader>
						<div className="mb-2 w-fit rounded-lg bg-red-50 p-3 text-red-600">
							<Trash size={24} />
						</div>
						<DialogTitle>Delete Master Item?</DialogTitle>
						<DialogDescription>
							Are you sure you want to delete {deleteRecord?.itemName}? This
							action cannot be undone.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							disabled={deleting}
							onClick={() => setDeleteRecord(null)}
						>
							Cancel
						</Button>
						<Button
							type="button"
							variant="destructive"
							disabled={deleting}
							onClick={() => {
								if (deleteRecord) void handleDelete(deleteRecord);
							}}
						>
							{deleting ? "Deleting..." : "Delete Item"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
};
