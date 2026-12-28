import { type ColumnDef, type Row } from "@tanstack/react-table";
import DataTable from "../element/DataTable";
import Heading from "../element/Heading";
import { useEffect, useState, useMemo } from "react";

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
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "../ui/form";
import { toast } from "react-toastify";
import { PuffLoader as Loader } from "react-spinners";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import {
	ClipboardCheck,
	Download,
	Clock,
	CheckCircle2,
	XCircle,
	Search,
} from "lucide-react";
import { Input } from "../ui/input";
import { formatDate } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import {
	fetchIssueRecords,
	updateIssueApproval,
	type IssueRecord,
} from "@/services/issueService";
import { fetchStoreInRecords } from "@/services/storeInService";
import { issuedStockByProduct, stockProductKey } from "@/lib/issueStock";
import { afterCutoff, fetchOpeningStock } from "@/lib/openingStock";
import { captureReadScope } from "@/lib/readScope";

export default function IssueData() {
	const { user } = useAuth();
	const [activeTab, setActiveTab] = useState<"pending" | "history">("pending");
	const [search, setSearch] = useState("");
	const [allData, setAllData] = useState<IssueRecord[]>([]);
	const [dataLoading, setDataLoading] = useState(true);
	const [selectedIssue, setSelectedIssue] = useState<IssueRecord | null>(null);
	const [openDialog, setOpenDialog] = useState(false);
	const [availableQtyByProduct, setAvailableQtyByProduct] = useState<
		Map<string, number>
	>(new Map());

	const fetchData = async () => {
		setDataLoading(true);
		try {
			const records = await fetchIssueRecords();
			// Filter by firm name. The issue table has no firm column, so records
			// without a firm are visible to every user (otherwise non-"all" users see nothing).
			const userFirm = (user.firmNameMatch || "").toLowerCase();
			const filteredByFirm = records.filter((item) => {
				return (
					userFirm === "all" ||
					!item.firm_name_match ||
					item.firm_name_match === user.firmNameMatch
				);
			});
			setAllData(filteredByFirm);
		} catch (error) {
			console.error("Failed to fetch issue records:", error);
			toast.error("Failed to load data");
		} finally {
			setDataLoading(false);
		}
	};

	useEffect(() => {
		fetchData();
	}, [user.firmNameMatch]);

	// Available Qty per product: HOD Check history qty (Received only) minus
	// Issue Data history's Given Qty — same logic as the Inventory/Store Issue pages.
	useEffect(() => {
		const fetchAvailableQty = async () => {
			const ensureCurrentPage = captureReadScope();
			try {
				const [storeInRecords, issueRecords] = await Promise.all([
					fetchStoreInRecords(),
					fetchIssueRecords(),
				]);

				const latestRecords: typeof storeInRecords = [];
				const seen = new Set<string>();
				for (const item of storeInRecords) {
					const key = `${item.indentNo}-${item.productName}`;
					if (!seen.has(key)) {
						seen.add(key);
						latestRecords.push(item);
					}
				}
				ensureCurrentPage();
				const opening = await fetchOpeningStock();
				const historyRecords = latestRecords.filter(
					(r) =>
						r.actual6 !== "" &&
						r.receivingStatus !== "Not Received" &&
						afterCutoff(r.actual6, opening.cutoff),
				);

				const qtyByProduct = new Map<string, number>();
				for (const [key, o] of opening.items) qtyByProduct.set(key, o.qty);
				for (const r of historyRecords) {
					const key = stockProductKey(r.productName || "");
					qtyByProduct.set(
						key,
						(qtyByProduct.get(key) || 0) + (Number(r.qty) || 0),
					);
				}

				for (const [key, quantity] of issuedStockByProduct(
					issueRecords,
					opening.cutoff,
				)) {
					qtyByProduct.set(key, (qtyByProduct.get(key) || 0) - quantity);
				}

				setAvailableQtyByProduct(qtyByProduct);
			} catch (error) {
				console.error("Error fetching available qty:", error);
			}
		};

		fetchAvailableQty();
	}, [allData]);

	const pendingData = useMemo(() => {
		return allData.filter((i) => i.planned1 && !i.actual1);
	}, [allData]);

	const historyData = useMemo(() => {
		return allData.filter((i) => i.planned1 && i.actual1);
	}, [allData]);

	const handleDownload = (data: any[]) => {
		if (!data || data.length === 0) {
			toast.warn("No records available to export");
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
			link.setAttribute("download", `issue-data-${Date.now()}.csv`);
			document.body.appendChild(link);
			link.click();
			document.body.removeChild(link);
			window.setTimeout(() => URL.revokeObjectURL(url), 1000);
			toast.success("CSV export started successfully!");
		} catch (error) {
			console.error("CSV export failed", error);
			toast.error("Failed to export CSV");
		}
	};

	const columns: ColumnDef<IssueRecord>[] = [
		{
			accessorKey: "issue_no",
			header: "Issue No",
			cell: ({ row }) => (
				<span
					className="issue-cell"
					title={String(row.original.issue_no ?? "")}
				>
					{String(row.original.issue_no ?? "")}
				</span>
			),
		},
		{
			accessorKey: "issue_to",
			header: "Issue to",
			cell: ({ row }) => (
				<span
					className="issue-cell"
					title={String(row.original.issue_to ?? "")}
				>
					{String(row.original.issue_to ?? "")}
				</span>
			),
		},
		{
			accessorKey: "group_head",
			header: "Group",
			cell: ({ row }) => (
				<span
					className="issue-cell"
					title={String(row.original.group_head ?? "")}
				>
					{String(row.original.group_head ?? "")}
				</span>
			),
		},
		{
			accessorKey: "uom",
			header: "Uom",
			cell: ({ row }) => (
				<span className="issue-cell" title={String(row.original.uom ?? "")}>
					{String(row.original.uom ?? "")}
				</span>
			),
		},
		{
			accessorKey: "product_name",
			header: "Product Name",
			cell: ({ row }) => (
				<span
					className="issue-cell"
					title={String(row.original.product_name ?? "")}
				>
					{String(row.original.product_name ?? "")}
				</span>
			),
		},
		{
			accessorKey: "quantity",
			header: "Quantity",
			cell: ({ row }) => (
				<span
					className="issue-cell"
					title={String(row.original.quantity ?? "")}
				>
					{String(row.original.quantity ?? "")}
				</span>
			),
		},
		{
			accessorKey: "department",
			header: "Category",
			cell: ({ row }) => (
				<span
					className="issue-cell"
					title={String(row.original.department ?? "")}
				>
					{String(row.original.department ?? "")}
				</span>
			),
		},
		{
			accessorKey: "planned1",
			header: "Planned Date",
			cell: ({ row }) =>
				row.original.planned1
					? formatDate(new Date(row.original.planned1))
					: "-",
		},
		...(user.issueData
			? [
					{
						header: "Action",
						id: "action",
						cell: ({ row }: { row: Row<IssueRecord> }) => {
							const indent = row.original;
							return (
								<>
									<Button
										variant="outline"
										className="border-blue-200 bg-white text-blue-700 hover:bg-blue-50 hover:text-blue-800"
										onClick={() => {
											form.reset({ status: undefined, givenQty: undefined });
											setSelectedIssue(indent);
											setOpenDialog(true);
										}}
									>
										Approve
									</Button>
								</>
							);
						},
					},
				]
			: []),
	];

	const historyColumns: ColumnDef<IssueRecord>[] = [
		{
			accessorKey: "issue_no",
			header: "Issue No",
			cell: ({ row }) => (
				<span
					className="issue-cell"
					title={String(row.original.issue_no ?? "")}
				>
					{String(row.original.issue_no ?? "")}
				</span>
			),
		},
		{
			accessorKey: "issue_to",
			header: "Issue to",
			cell: ({ row }) => (
				<span
					className="issue-cell"
					title={String(row.original.issue_to ?? "")}
				>
					{String(row.original.issue_to ?? "")}
				</span>
			),
		},
		{
			accessorKey: "group_head",
			header: "Group",
			cell: ({ row }) => (
				<span
					className="issue-cell"
					title={String(row.original.group_head ?? "")}
				>
					{String(row.original.group_head ?? "")}
				</span>
			),
		},
		{
			accessorKey: "uom",
			header: "Uom",
			cell: ({ row }) => (
				<span className="issue-cell" title={String(row.original.uom ?? "")}>
					{String(row.original.uom ?? "")}
				</span>
			),
		},
		{
			accessorKey: "product_name",
			header: "Product Name",
			cell: ({ row }) => (
				<span
					className="issue-cell"
					title={String(row.original.product_name ?? "")}
				>
					{String(row.original.product_name ?? "")}
				</span>
			),
		},
		{
			accessorKey: "quantity",
			header: "Quantity",
			cell: ({ row }) => (
				<span
					className="issue-cell"
					title={String(row.original.quantity ?? "")}
				>
					{String(row.original.quantity ?? "")}
				</span>
			),
		},
		{
			accessorKey: "department",
			header: "Category",
			cell: ({ row }) => (
				<span
					className="issue-cell"
					title={String(row.original.department ?? "")}
				>
					{String(row.original.department ?? "")}
				</span>
			),
		},
		{
			accessorKey: "status",
			header: "Status",
			cell: ({ row }) => {
				const status = row.original.status;
				return (
					<span
						className={
							status === "Yes"
								? "text-emerald-700 font-medium"
								: status === "No"
									? "text-red-700 font-medium"
									: "text-slate-600"
						}
					>
						{status === "Yes"
							? "Approved"
							: status === "No"
								? "Rejected"
								: status || "—"}
					</span>
				);
			},
		},
		{
			accessorKey: "given_qty",
			header: "Given Qty",
			cell: ({ row }) => (
				<span
					className="issue-cell"
					title={String(row.original.given_qty ?? "")}
				>
					{String(row.original.given_qty ?? "")}
				</span>
			),
		},
		{
			accessorKey: "planned1",
			header: "Planned Date",
			cell: ({ row }) =>
				row.original.planned1
					? formatDate(new Date(row.original.planned1))
					: "-",
		},
		{
			accessorKey: "actual1",
			header: "Actual Date",
			cell: ({ row }) =>
				row.original.actual1 ? formatDate(new Date(row.original.actual1)) : "-",
		},
	];

	const schema = z
		.object({
			status: z.enum(["Yes", "No"], {
				required_error: "Please select a status",
			}),
			givenQty: z.number().optional(),
		})
		.superRefine((data, ctx) => {
			if (data.status === "Yes" && (!data.givenQty || data.givenQty <= 0)) {
				ctx.addIssue({
					path: ["givenQty"],
					code: z.ZodIssueCode.custom,
					message: "Given quantity is required when status is Yes",
				});
			}
			if (data.status === "Yes" && data.givenQty && selectedIssue) {
				if (data.givenQty > selectedIssue.quantity) {
					ctx.addIssue({
						path: ["givenQty"],
						code: z.ZodIssueCode.custom,
						message: `Cannot exceed requested quantity (${selectedIssue.quantity})`,
					});
				}

				const key = stockProductKey(selectedIssue.product_name || "");
				const availableQty = availableQtyByProduct.get(key) ?? 0;
				if (data.givenQty > availableQty) {
					ctx.addIssue({
						path: ["givenQty"],
						code: z.ZodIssueCode.custom,
						message: `Cannot exceed available stock (${availableQty})`,
					});
				}
			}
		});

	const form = useForm<z.infer<typeof schema>>({
		resolver: zodResolver(schema),
		defaultValues: { givenQty: undefined, status: undefined },
	});

	async function onSubmit(values: z.infer<typeof schema>) {
		try {
			if (!selectedIssue) return;

			if (values.status === "Yes") {
				const key = stockProductKey(selectedIssue.product_name || "");
				const availableQty = availableQtyByProduct.get(key) ?? 0;
				if (availableQty <= 0) {
					toast.error(`No stock available for ${selectedIssue.product_name}`);
					return;
				}
			}

			const currentDateTime = new Date().toISOString();

			await updateIssueApproval(selectedIssue.id, {
				actual1: currentDateTime,
				status: values.status,
				given_qty: values.status === "Yes" ? values.givenQty : null,
			});

			toast.success(
				`Issue ${selectedIssue.issue_no} ${values.status === "Yes" ? "approved" : "rejected"} successfully!`,
			);
			setOpenDialog(false);
			form.reset();
			setSelectedIssue(null);
			fetchData();
		} catch (err) {
			console.error("Error updating approval", err);
			toast.error(
				err &&
					typeof err === "object" &&
					"message" in err &&
					typeof err.message === "string"
					? err.message
					: "Could not update issue. Please try again.",
			);
		}
	}

	function onError(e: FieldErrors<z.infer<typeof schema>>) {
		console.log(e);
		if (e.givenQty?.message) {
			toast.error(e.givenQty.message);
		} else if (e.status?.message) {
			toast.error(e.status.message);
		} else {
			toast.error("Please fill all required fields");
		}
	}

	const filterIssueRecords = (records: IssueRecord[]) => {
		const query = search.trim().toLowerCase();
		if (!query) return records;
		return records.filter((record) =>
			[
				record.product_name,
				record.department,
				record.issue_no,
				record.issue_to,
				record.firm_name_match,
			].some((value) =>
				String(value ?? "")
					.toLowerCase()
					.includes(query),
			),
		);
	};

	const filteredPending = useMemo(
		() => filterIssueRecords(pendingData),
		[pendingData, search],
	);
	const filteredHistory = useMemo(
		() => filterIssueRecords(historyData),
		[historyData, search],
	);
	const exportButton = (data: IssueRecord[]) => (
		<Button
			type="button"
			variant="outline"
			className="h-9 gap-2 border-blue-200 bg-white text-blue-700 shadow-none hover:bg-blue-50 hover:text-blue-800"
			onClick={() => handleDownload(data)}
		>
			<Download size={15} /> Export CSV
		</Button>
	);
	const stock = selectedIssue
		? (availableQtyByProduct.get(
				stockProductKey(selectedIssue.product_name || ""),
			) ?? 0)
		: 0;
	const approvalStatus = form.watch("status");
	const given = Number(form.watch("givenQty")) || 0;
	return (
		<div className="issue-page min-w-0 space-y-3 bg-white p-3">
			<style>{`
.issue-page,.issue-dialog{font-family:Calibri,sans-serif!important}
.issue-kpis{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px}
@media(max-width:600px){.issue-kpis{grid-template-columns:1fr!important}}
.issue-kpi{padding:9px 12px!important;min-height:65px!important;box-shadow:none!important}
.issue-toolbar :is(button,input){height:34px!important;min-height:34px!important;white-space:nowrap}
.issue-search{border:1px solid var(--theme-border,#d5deea);border-radius:7px;background:var(--theme-surface,white);height:34px}
.issue-search input{border:0!important;box-shadow:none!important;height:32px!important;min-height:0!important}
 .issue-tabs.issue-tabs{display:inline-flex!important;background:var(--theme-wash,#edf2f7)!important;border:1px solid var(--theme-border,#d9e3ef)!important;border-radius:9999px!important;padding:3px!important;height:34px!important;gap:3px!important}
.issue-tabs.issue-tabs button.issue-tab[role="tab"]{height:26px!important;min-height:26px!important;border:1px solid transparent!important;border-radius:9999px!important;background:transparent!important;color:var(--theme-text,var(--theme-muted,#475569))!important;-webkit-text-fill-color:var(--theme-text,var(--theme-muted,#475569))!important;box-shadow:none!important}
.issue-tabs.issue-tabs button.issue-tab[role="tab"][data-state="active"],.issue-tabs.issue-tabs button.issue-tab[role="tab"][aria-selected="true"]{background:var(--theme-surface,#fff)!important;background-image:none!important;color:var(--theme-text,var(--theme-text,#172b45))!important;-webkit-text-fill-color:var(--theme-text,var(--theme-text,#172b45))!important;border-color:var(--theme-border,#dce4ee)!important;box-shadow:0 1px 3px #20365020!important}
.issue-frame{overflow:auto!important;max-width:100%}
.issue-frame table{table-layout:fixed!important;border-collapse:separate!important;border-spacing:0!important}
.issue-frame :is(th,td){box-sizing:border-box!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;padding:0 8px!important;font-size:12px!important;border-right:1px solid var(--theme-border,#cdd8e6)!important;border-bottom:1px solid var(--theme-border,#dce4ef)!important;text-align:left!important;vertical-align:middle!important}
.issue-frame th{height:34px!important;background:var(--theme-table-head,#e5edf7)!important;color:var(--theme-text,#26374c)!important;text-transform:none!important}
.issue-frame tbody tr:not(.rs-empty-row),.issue-frame td:not([colspan]){height:32px!important;min-height:32px!important;max-height:32px!important}
.issue-frame th>div>div:first-child{justify-content:flex-start!important}
.issue-frame th>div>div:last-child:not(:first-child){width:14px!important}
.issue-frame th span{padding:0!important;text-align:inherit!important}
.issue-frame :is(th,td)[data-column-id=quantity],.issue-frame :is(th,td)[data-column-id=given_qty]{text-align:right!important}
.issue-frame th:is([data-column-id=quantity],[data-column-id=given_qty])>div>div:first-child{justify-content:flex-end!important}
.issue-frame :is(th,td):is([data-column-id=status],[data-column-id=action]){text-align:center!important}
.issue-frame th:is([data-column-id=status],[data-column-id=action])>div>div:first-child{justify-content:center!important}
.issue-frame :is(th,td)[data-column-id=issue_no]{position:sticky!important;left:0;z-index:3;background:var(--theme-surface,white)!important}
.issue-frame :is(th,td)[data-column-id=action]{position:sticky!important;right:0;z-index:3;background:var(--theme-surface,white)!important}
.issue-frame tbody tr:nth-child(even) td:not([colspan]){background:var(--theme-surface,#f7f9fc)!important}
.issue-frame thead th{background:var(--theme-table-head,#e5edf7)!important;z-index:4}
.issue-frame thead{z-index:5!important}
.issue-cell{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.issue-frame td button{height:26px!important;min-height:26px!important;padding:0 10px!important;color:var(--theme-link,#2563eb)!important;background:var(--theme-surface,white)!important;-webkit-text-fill-color:var(--theme-link,#2563eb)!important}
.issue-dialog :is(input,button){height:34px!important;min-height:34px!important}
.issue-dialog .issue-approval-fields{align-items:start!important}
.issue-dialog .issue-approval-field{display:flex!important;flex-direction:column!important;gap:4px!important;min-width:0!important;margin:0!important}
.issue-dialog .issue-approval-field label{font-size:14px!important;line-height:20px!important;margin:0!important}
.issue-dialog .issue-approval-fields :is(button.issue-decision,input.issue-given-qty){box-sizing:border-box!important;height:34px!important;min-height:34px!important;max-height:34px!important;border-radius:6px!important;font-size:14px!important;line-height:20px!important;margin:0!important;border-width:1px!important;box-shadow:none!important}
.issue-dialog input.issue-given-qty{width:100%!important;padding:0 12px!important;background:var(--theme-surface,#fff)!important;color:var(--theme-text,var(--theme-text,#172b45))!important;-webkit-text-fill-color:var(--theme-text,var(--theme-text,#172b45))!important;border-color:var(--theme-border,#d1d5db)!important}
.issue-dialog .issue-decision{padding:0 8px!important;color:var(--theme-text,var(--theme-muted,#475569))!important;-webkit-text-fill-color:var(--theme-text,var(--theme-muted,#475569))!important;background:var(--theme-surface,#fff)!important;border-color:var(--theme-border,#d1d5db)!important}
.issue-dialog .issue-decision[data-decision=Yes][aria-pressed=true]{color:var(--theme-success,#15803d)!important;-webkit-text-fill-color:var(--theme-success,#15803d)!important;background:var(--theme-success-soft,#ecfdf5)!important;border-color:#16a34a!important}
.issue-dialog .issue-decision[data-decision=No][aria-pressed=true]{color:var(--theme-danger,#dc2626)!important;-webkit-text-fill-color:var(--theme-danger,#dc2626)!important;background:var(--theme-danger-soft,#fef2f2)!important;border-color:#dc2626!important}
.issue-dialog .issue-approval-fields :is(button.issue-decision,input.issue-given-qty):focus-visible{outline:2px solid var(--theme-border,#93c5fd)!important;outline-offset:2px!important}
.issue-frame th[data-column-id=issue_no]{width:100px!important;min-width:100px!important;max-width:100px!important}
.issue-frame th[data-column-id=issue_to]{width:120px!important;min-width:120px!important;max-width:120px!important}
.issue-frame th[data-column-id=group_head]{width:120px!important;min-width:120px!important;max-width:120px!important}
.issue-frame th[data-column-id=uom]{width:65px!important;min-width:65px!important;max-width:65px!important}
.issue-frame th[data-column-id=product_name]{width:200px!important;min-width:200px!important;max-width:200px!important}
.issue-frame th[data-column-id=quantity]{width:85px!important;min-width:85px!important;max-width:85px!important}
.issue-frame th[data-column-id=department]{width:120px!important;min-width:120px!important;max-width:120px!important}
.issue-frame th[data-column-id=planned1]{width:135px!important;min-width:135px!important;max-width:135px!important}
.issue-frame th[data-column-id=actual1]{width:135px!important;min-width:135px!important;max-width:135px!important}
.issue-frame th[data-column-id=status]{width:100px!important;min-width:100px!important;max-width:100px!important}
.issue-frame th[data-column-id=given_qty]{width:90px!important;min-width:90px!important;max-width:90px!important}
.issue-frame th[data-column-id=action]{width:100px!important;min-width:100px!important;max-width:100px!important}
.issue-pending table{width:945px!important;min-width:100%!important}
.issue-pending:has(th[data-column-id=action]) table{width:1045px!important}
.issue-history table{width:1270px!important;min-width:100%!important}
`}</style>
			<Dialog open={openDialog} onOpenChange={setOpenDialog}>
				<Heading
					theme="ice-blue"
					heading="Issue Data"
					subtext="Manage and approve material issue requests"
				>
					<ClipboardCheck size={25} />
				</Heading>
				<div className="issue-kpis">
					{[
						{
							label: "Pending Requests",
							value: pendingData.length,
							Icon: Clock,
							color: "text-amber-700",
						},
						{
							label: "Approved Issues",
							value: historyData.filter((r) => r.status === "Yes").length,
							Icon: CheckCircle2,
							color: "text-emerald-700",
						},
						{
							label: "Rejected Issues",
							value: historyData.filter((r) => r.status === "No").length,
							Icon: XCircle,
							color: "text-red-700",
						},
					].map(({ label, value, Icon, color }) => (
						<div
							key={label}
							className="issue-kpi rounded-lg border border-blue-100 bg-white"
						>
							<div className="flex items-center justify-between gap-2">
								<p className="text-xs text-slate-500">{label}</p>
								<Icon size={18} className={color} />
							</div>
							<p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">
								{dataLoading ? "—" : value}
							</p>
						</div>
					))}
				</div>
				<Tabs
					value={activeTab}
					onValueChange={(value) => {
						if (value === "pending" || value === "history") setActiveTab(value);
					}}
					className="min-w-0 gap-0 rounded-xl border border-blue-100 bg-white"
				>
					<div className="issue-toolbar flex flex-wrap items-center gap-2 border-b border-blue-100 px-3 py-1.5">
						<div className="issue-search relative min-w-[160px] flex-1 sm:max-w-xs">
							<Search
								aria-hidden="true"
								className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
							/>
							<Input
								aria-label="Search issue records"
								placeholder="Search issue no, product..."
								value={search}
								onChange={(e) => setSearch(e.target.value)}
								className="h-9 w-full border-blue-100 bg-white pl-9 focus-visible:ring-blue-300"
							/>
						</div>
						<div className="ml-auto shrink-0">
							{exportButton(
								activeTab === "pending" ? filteredPending : filteredHistory,
							)}
						</div>
						<TabsList className="issue-tabs shrink-0">
							<TabsTrigger
								value="pending"
								ref={(node) => {
									if (node) {
										node.style.setProperty(
											"background",
											activeTab === "pending" ? "var(--theme-surface,#ffffff)" : "transparent",
											"important",
										);
										node.style.setProperty(
											"color",
											activeTab === "pending" ? "var(--theme-text,#172b45)" : "var(--theme-muted,#475569)",
											"important",
										);
									}
								}}
								className="issue-tab !rounded-full px-3 !text-[var(--theme-text)] data-[state=active]:!bg-[var(--theme-surface)] data-[state=active]:!text-[var(--theme-text)] data-[state=active]:!shadow-sm"
							>
								Pending ({pendingData.length})
							</TabsTrigger>
							<TabsTrigger
								value="history"
								ref={(node) => {
									if (node) {
										node.style.setProperty(
											"background",
											activeTab === "history" ? "var(--theme-surface,#ffffff)" : "transparent",
											"important",
										);
										node.style.setProperty(
											"color",
											activeTab === "history" ? "var(--theme-text,#172b45)" : "var(--theme-muted,#475569)",
											"important",
										);
									}
								}}
								className="issue-tab !rounded-full px-3 !text-[var(--theme-text)] data-[state=active]:!bg-[var(--theme-surface)] data-[state=active]:!text-[var(--theme-text)] data-[state=active]:!shadow-sm"
							>
								History ({historyData.length})
							</TabsTrigger>
						</TabsList>
					</div>
					<TabsContent value="pending" className="min-w-0 mt-0 p-0">
						<DataTable
							data={filteredPending}
							className="issue-frame issue-pending"
							paginationSize={8}
							totalRecords={pendingData.length}
							visibleRows={8}
							compact
							columns={columns}
							dataLoading={dataLoading}
						/>
					</TabsContent>
					<TabsContent value="history" className="min-w-0 mt-0 p-0">
						<DataTable
							data={filteredHistory}
							className="issue-frame issue-history"
							paginationSize={8}
							totalRecords={historyData.length}
							visibleRows={8}
							compact
							columns={historyColumns}
							dataLoading={dataLoading}
						/>
					</TabsContent>
				</Tabs>

				{selectedIssue && (
					<DialogContent className="issue-dialog max-h-[90dvh] overflow-y-auto bg-white sm:max-w-[650px]">
						<Form {...form}>
							<form
								onSubmit={form.handleSubmit(onSubmit, onError)}
								className="grid gap-3"
							>
								<DialogHeader className="grid gap-2">
									<DialogTitle>Approve Material Issue</DialogTitle>
									<DialogDescription>
										Review issue request{" "}
										<span className="font-medium">
											{selectedIssue.issue_no}
										</span>
									</DialogDescription>
								</DialogHeader>

								<div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-blue-100 bg-blue-50/30 p-3 text-sm">
									{[
										["Product", selectedIssue.product_name],
										["Category", selectedIssue.department],
										["Group", selectedIssue.group_head],
										["UOM", selectedIssue.uom],
									].map(([label, value]) => (
										<div key={label} className="min-w-0">
											<p className="text-xs text-slate-500">{label}</p>
											<p
												className="truncate font-medium text-slate-800"
												title={String(value || "—")}
											>
												{value || "—"}
											</p>
										</div>
									))}
								</div>
								<div className="grid grid-cols-3 gap-2 rounded-lg border border-blue-100 bg-blue-50/40 p-3">
									{[
										["Requested", selectedIssue.quantity],
										["Available", stock],
										[
											"After issue",
											stock - (approvalStatus === "Yes" ? given : 0),
										],
									].map(([label, value]) => (
										<div key={label}>
											<p className="text-xs text-slate-500">{label}</p>
											<p className="text-xl font-semibold tabular-nums text-slate-900">
												{value}
											</p>
										</div>
									))}
								</div>
								<div className="issue-approval-fields grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-blue-100 p-3">
									<FormField
										control={form.control}
										name="status"
										render={({ field }) => (
											<FormItem className="issue-approval-field">
												<FormLabel>Status *</FormLabel>
												<FormControl>
													<div
														className="grid grid-cols-2 gap-2"
														role="group"
														aria-label="Approval status"
													>
														{(["Yes", "No"] as const).map((value) => (
															<Button
																key={value}
																type="button"
																variant="outline"
																data-decision={value}
																aria-pressed={field.value === value}
																onClick={() => field.onChange(value)}
																style={{
																	color:
																		field.value === value
																			? value === "Yes"
																				? "#15803d"
																				: "#dc2626"
																			: "var(--theme-muted,#475569)",
																	WebkitTextFillColor:
																		field.value === value
																			? value === "Yes"
																				? "#15803d"
																				: "#dc2626"
																			: "var(--theme-muted,#475569)",
																}}
																className="issue-decision !h-[34px] !min-h-[34px] !max-h-[34px] !rounded-md !text-sm"
															>
																{value === "Yes" ? "Approve" : "Reject"}
															</Button>
														))}
													</div>
												</FormControl>
												<FormMessage />
											</FormItem>
										)}
									/>

									{form.watch("status") === "Yes" && (
										<FormField
											control={form.control}
											name="givenQty"
											render={({ field }) => (
												<FormItem className="issue-approval-field">
													<FormLabel>Given Quantity *</FormLabel>
													<FormControl>
														<Input
															{...field}
															value={field.value ?? ""}
															className="issue-given-qty !h-[34px] !min-h-[34px] !max-h-[34px] !rounded-md !text-sm"
															type="number"
															min="0"
															step="any"
															onChange={(e) =>
																field.onChange(
																	e.target.value === ""
																		? undefined
																		: Number(e.target.value),
																)
															}
														/>
													</FormControl>
													<FormMessage />
												</FormItem>
											)}
										/>
									)}
								</div>
								<DialogFooter>
									<DialogClose asChild>
										<Button type="button" variant="outline">
											Close
										</Button>
									</DialogClose>

									<Button
										type="submit"
										className={
											approvalStatus === "No"
												? "bg-red-600 text-white hover:bg-red-700"
												: "bg-blue-600 text-white hover:bg-blue-700"
										}
										disabled={form.formState.isSubmitting}
									>
										{form.formState.isSubmitting && (
											<Loader
												size={20}
												color="white"
												aria-label="Loading Spinner"
											/>
										)}
										{approvalStatus === "No"
											? "Reject Issue"
											: "Confirm Approval"}
									</Button>
								</DialogFooter>
							</form>
						</Form>
					</DialogContent>
				)}
			</Dialog>
		</div>
	);
}
