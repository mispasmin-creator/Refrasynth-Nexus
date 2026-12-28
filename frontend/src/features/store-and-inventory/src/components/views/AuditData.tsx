import {
	Package2,
	Calculator,
	FileCheck,
	AlertTriangle,
	RotateCcw,
	ShieldCheck,
	CheckSquare,
	BarChart,
	ChevronDown,
	ChevronUp,
	Eye,
	EyeOff,
	ListFilter,
	Download,
	X,
	Check,
	Eraser,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState, useMemo, useRef } from "react";
import type { ColumnDef, Row } from "@tanstack/react-table";
import {
	flexRender,
	getCoreRowModel,
	useReactTable,
} from "@tanstack/react-table";
import { useAuth } from "@/context/AuthContext";
import { useSheets } from "@/context/SheetsContext";
import { formatDateTime, parseCustomDate, formatDate } from "@/lib/utils";
import { Button } from "../ui/button";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogFooter,
	DialogClose,
	DialogDescription,
} from "../ui/dialog";
import { z } from "zod";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel } from "../ui/form";
// import { toast } from "sonner";
import { toast } from "react-toastify";
import { PuffLoader as Loader } from "react-spinners";
import { Textarea } from "../ui/textarea";
import { Input } from "../ui/input";
import {
	auditStage,
	remarkText,
	norm,
	humanReviewUpdate,
	humanAuditUpdate,
} from "@/lib/auditWorkflow";
import {
	uploadTallyVoucher,
	submitHumanRectification,
} from "@/services/auditAutomationService";
import { updateTallyEntryRecord } from "@/services/tallyEntryService";

// Define Stage interface

// Define Stage interface
interface StageConfig {
	name: string;
	plannedField: string;
	actualField: string;
	statusField: string;
	remarksField: string;
	color: string;
	icon: LucideIcon;
	description: string;
	formTitle: string;
	statusOptions: string[];
}

// Define Stages object with proper typing
const STAGES: Record<string, StageConfig> = {
	AUDIT: {
		name: "Audit Data",
		plannedField: "planned1",
		actualField: "actual1",
		statusField: "status1",
		remarksField: "remarks1",
		color: "bg-amber-100 text-amber-800 border-amber-200",
		icon: FileCheck,
		description: "Initial audit verification",
		formTitle: "Process Audit Data",
		statusOptions: ["Done", "Not Done"],
	},
	RECTIFY: {
		name: "Rectify Mistake",
		plannedField: "planned2",
		actualField: "actual2",
		statusField: "status2",
		remarksField: "remarks2",
		color: "bg-green-100 text-green-800 border-green-200",
		icon: AlertTriangle,
		description: "Correct mistakes and add bilty",
		formTitle: "Rectify The Mistake",
		statusOptions: ["Done", "Not Done"],
	},
	REAUDIT: {
		name: "Reaudit Data",
		plannedField: "planned3",
		actualField: "actual3",
		statusField: "status3",
		remarksField: "remarks3",
		color: "bg-emerald-100 text-emerald-800 border-emerald-200",
		icon: RotateCcw,
		description: "Re-audit after corrections",
		formTitle: "Reauditing Data",
		statusOptions: ["Done", "Not Done"],
	},
	TALLY_ENTRY: {
		name: "Tally Entry",
		plannedField: "planned4",
		actualField: "actual4",
		statusField: "status4",
		remarksField: "remarks4",
		color: "bg-cyan-100 text-cyan-800 border-cyan-200",
		icon: Calculator,
		description: "Enter data into tally system",
		formTitle: "Tally Entry",
		statusOptions: ["Done"],
	},
	AGAIN_AUDIT: {
		name: "Again Audit",
		plannedField: "planned5",
		actualField: "actual5",
		statusField: "status5",
		remarksField: "remarks5",
		color: "bg-rose-100 text-rose-800 border-rose-200",
		icon: ShieldCheck,
		description: "Final audit verification after tally",
		formTitle: "Again Audit",
		statusOptions: ["Done"],
	},
	COMPLETED: {
		name: "Completed",
		plannedField: "",
		actualField: "",
		statusField: "",
		remarksField: "",
		color: "bg-green-100 text-green-800 border-green-200",
		icon: CheckSquare,
		description: "All stages completed",
		formTitle: "",
		statusOptions: [],
	},
};

// Update the ProcessedTallyData interface to include all remarks fields
interface ProcessedTallyData {
	id: number;
	indentNumber: string;
	indentDate: string;
	purchaseDate: string;
	materialInDate: string;
	plannedDate: string;
	productName: string;
	firmNameMatch: string;
	billNo: string;
	qty: number;
	partyName: string;
	billAmt: number;
	billImage: string;
	billReceivedLater: string;
	location: string;
	typeOfBills: string;
	productImage: string;
	area: string;
	indentedFor: string;
	approvedPartyName: string;
	rate: number;
	indentQty: number;
	totalRate: number;
	liftNumber: string;
	poNumber: string;
	currentStage: keyof typeof STAGES | string;
	isCompleted: boolean;

	// Add all remarks fields
	remarks1: string;
	remarks2: string;
	remarks3: string;
	remarks4: string;
	remarks5: string;

	// Add status fields for display
	status1: string;
	status2: string;
	status3: string;
	status4: string;
	status5: string;
	actual5: string;
	timestamp: string;
	damageOrder?: string;
	quantityAsPerBill?: string;
	priceAsPerPoCheck?: string;
	hodStatus?: string;
	hodRemark?: string;
	receivingStatus?: string;
	receivedQuantity?: number;
	sourceData?: Record<string, string | number | undefined>;

	// Grouping fields
	products?: string[];
	originalItems?: ProcessedTallyData[];
	qtySummarized?: number;
	billAmtSummarized?: number;
}

// Define form values type
export default function PcReportTable() {
	const {
		tallyEntrySheet,
		indentSheet,
		poMasterSheet,
		storeInSheet,
		updateAll,
		tallyEntryLoading: dataLoading,
	} = useSheets();
	const [selectedRow, setSelectedRow] = useState<ProcessedTallyData | null>(
		null,
	);
	const [openDialog, setOpenDialog] = useState(false);
	const { user } = useAuth();
	const [evidence, setEvidence] = useState<{
		title: string;
		rows: { name: string; value: React.ReactNode }[];
	} | null>(null);
	const [activeTab, setActiveTab] = useState("ALL");
	const [columnVisibility, setColumnVisibility] = useState<
		Record<string, boolean>
	>({});
	const [expandedProducts, setExpandedProducts] = useState<Set<number>>(
		new Set(),
	);
	const [tallyAnswer, setTallyAnswer] = useState("");
	const [correction, setCorrection] = useState({
		billNo: "",
		billAmt: 0,
		qty: 0,
		rate: 0,
	});
	const [correctedBill, setCorrectedBill] = useState<File | null>(null);

	// Function to toggle product expansion in dialog
	const toggleProductExpand = (id: number) => {
		setExpandedProducts((prev) => {
			const next = new Set(prev);
			if (next.has(id)) {
				next.delete(id);
			} else {
				next.add(id);
			}
			return next;
		});
	};

	const allData = useMemo(() => {
		const records = Array.isArray(tallyEntrySheet) ? tallyEntrySheet : [];

		const filteredByFirm = records.filter((item) => {
			const itemFirm = (item.firmNameMatch || "").trim().toLowerCase();
			const userFirm = (user.firmNameMatch || "").trim().toLowerCase();
			const matchesFirm = userFirm === "all" || itemFirm === userFirm;
			return matchesFirm;
		});

		const key = (...parts: unknown[]) =>
			parts.every((p) => norm(p) !== "")
				? JSON.stringify(parts.map((p) => norm(p)))
				: "";
		function indexUnique<T>(items: T[], getKey: (item: T) => string) {
			const map = new Map<string, T | undefined>();
			for (const item of items) {
				const k = getKey(item);
				if (k) map.set(k, map.has(k) ? undefined : item);
			}
			return map;
		}
		const indents = indexUnique(indentSheet, (r) =>
			key(r.firmNameMatch, r.indentNumber, r.productName),
		);
		const pos = indexUnique(
			poMasterSheet as unknown as Record<string, string | number>[],
			(r) => key(r.firmNameMatch, r.poNumber, r.product),
		);
		const lifts = indexUnique(storeInSheet, (r) =>
			key(r.firmNameMatch, r.poNumber, r.productName, r.liftNumber, r.indentNo),
		);
		return filteredByFirm
			.map((item): ProcessedTallyData | null => {
				const indent = indents.get(
					key(item.firmNameMatch, item.indentNumber, item.productName),
				);
				const po = pos.get(
					key(item.firmNameMatch, item.poNumber, item.productName),
				);
				const lift = lifts.get(
					key(
						item.firmNameMatch,
						item.poNumber,
						item.productName,
						item.liftNumber,
						item.indentNumber,
					),
				);
				const currentStage = auditStage(
					item as unknown as Record<string, unknown>,
				);
				const isCompleted = currentStage === "COMPLETED";
				const stageConfig = STAGES[currentStage];
				const plannedDate = String(
					(item as unknown as Record<string, unknown>)[
						stageConfig.plannedField
					] ||
						item.timestamp ||
						"",
				);

				return {
					id: item.id,
					sourceData: {
						indentProduct: indent?.productName,
						indentQuantity: indent?.quantity,
						indentApprovedQuantity: indent?.approvedQuantity,
						indentRate: indent?.approvedRate,
						indentVendor: indent?.approvedVendorName,
						poProduct: po?.product,
						poQuantity: po?.quantity,
						poRate: po?.rate,
						poVendor: po?.partyName,
						liftingQty: lift?.qty,
						liftingBill: lift?.billNo,
						liftingVendor: lift?.vendorName,
						liftingBillAmount: lift?.billAmount,
					},
					indentNumber: item.indentNumber,
					indentDate: "",
					purchaseDate: "",
					materialInDate: item.materialInDate,
					plannedDate: plannedDate,
					productName: item.productName,
					firmNameMatch: item.firmNameMatch,
					billNo: item.billNo,
					qty: item.qty,
					partyName: item.partyName,
					billAmt: item.billAmt,
					billImage: item.billImage,
					billReceivedLater: item.billReceivedLater,
					location: item.location,
					typeOfBills: item.typeOfBills,
					productImage: item.productImage,
					area: item.area,
					indentedFor: item.indentedFor,
					approvedPartyName: item.approvedPartyName,
					rate: item.rate,
					indentQty: item.indentQty,
					totalRate: item.totalRate,
					liftNumber: item.liftNumber,
					poNumber: item.poNumber,
					currentStage,
					isCompleted,
					remarks1: item.remarks1,
					remarks2: item.remarks2,
					remarks3: item.remarks3,
					remarks4: item.remarks4,
					remarks5: item.remarks5 || "",
					status1: item.status1,
					status2: item.status2,
					status3: item.status3,
					status4: item.status4,
					status5: item.status5,
					actual5: item.actual5,
					timestamp: item.timestamp || "",
					damageOrder: item.damageOrder,
					quantityAsPerBill: item.quantityAsPerBill,
					priceAsPerPoCheck: item.priceAsPerPoCheck,
					hodStatus: item.hodStatus,
					hodRemark: item.hodRemark,
					receivingStatus: item.receivingStatus,
					receivedQuantity: item.receivedQuantity,
				};
			})
			.filter((item): item is ProcessedTallyData => item !== null);
	}, [
		tallyEntrySheet,
		indentSheet,
		poMasterSheet,
		storeInSheet,
		user.firmNameMatch,
	]);

	// Get grouped data for ALL stages (to calculate counts)
	const groupedAllData = useMemo(() => {
		const groupedMap = new Map<string, ProcessedTallyData>();

		allData.forEach((item) => {
			const key = JSON.stringify([
				item.firmNameMatch,
				item.partyName,
				item.poNumber,
				item.billNo,
				item.liftNumber,
				item.currentStage,
				["RECTIFY", "TALLY_ENTRY", "AGAIN_AUDIT"].includes(item.currentStage)
					? item.id
					: "",
			]);

			if (!groupedMap.has(key)) {
				groupedMap.set(key, {
					...item,
					products: [item.productName],
					originalItems: [item],
					qtySummarized: item.qty,
					billAmtSummarized: item.billAmt,
				});
			} else {
				const group = groupedMap.get(key)!;
				if (!group.products?.includes(item.productName)) {
					group.products?.push(item.productName);
				}
				group.originalItems?.push(item);
				group.qtySummarized = (group.qtySummarized || 0) + item.qty;

				// Sum unique bills only
				const uniqueBills = new Map<string, number>();
				group.originalItems?.forEach((oi) => {
					const bKey = oi.billNo?.trim()
						? oi.billNo.trim().toUpperCase()
						: `unique-${oi.id}`;
					uniqueBills.set(bKey, oi.billAmt);
				});
				group.billAmtSummarized = Array.from(uniqueBills.values()).reduce(
					(sum, val) => sum + val,
					0,
				);
			}
		});

		return Array.from(groupedMap.values());
	}, [allData]);

	const filteredData = useMemo(
		() =>
			groupedAllData.filter((item) =>
				activeTab === "COMPLETED"
					? item.isCompleted
					: !item.isCompleted &&
						(activeTab === "ALL" || item.currentStage === activeTab),
			),
		[groupedAllData, activeTab],
	);
	// Get stage counts (based on grouped data)
	const stageCounts = useMemo(() => {
		const counts: Record<string, number> = {
			ALL: groupedAllData.filter((item) => !item.isCompleted).length,
			COMPLETED: groupedAllData.filter((item) => item.isCompleted).length,
		};

		["AUDIT", "RECTIFY", "REAUDIT", "TALLY_ENTRY", "AGAIN_AUDIT"].forEach(
			(stage) => {
				counts[stage] = groupedAllData.filter(
					(item) => !item.isCompleted && item.currentStage === stage,
				).length;
			},
		);

		return counts;
	}, [groupedAllData]);

	// Get schema based on stage
	const formSchema = z.object({
		remarks: z
			.string()
			.trim()
			.max(1000, "Keep remarks under 1,000 characters")
			.refine(
				(value) => selectedRow?.currentStage !== "RECTIFY" || value.length > 0,
				"Remarks are required",
			),
	});

	const form = useForm<z.infer<typeof formSchema>>({
		resolver: zodResolver(formSchema),
		defaultValues: {
			remarks: "",
		},
	});

	// Reset form when dialog closes
	useEffect(() => {
		if (!openDialog) {
			form.reset({
				remarks: "",
			});
			setExpandedProducts(new Set());
			setTallyAnswer("");
			setCorrectedBill(null);
		}
	}, [openDialog, form]);

	// Handle item selection
	const handleItemSelect = (item: ProcessedTallyData) => {
		setSelectedRow(item);
		setCorrection({
			billNo: item.billNo,
			billAmt: item.billAmt,
			qty: item.qty,
			rate: item.rate,
		});
		form.reset({
			remarks: "",
		});
		setOpenDialog(true);
	};

	// Handle form submission
	async function onSubmit(values: z.infer<typeof formSchema>) {
		if (!selectedRow) {
			toast.error("No row selected!");
			return;
		}

		if (selectedRow.currentStage === "RECTIFY") {
			try {
				const billImage = correctedBill
					? await uploadTallyVoucher(correctedBill, "audit-bills")
					: undefined;
				await submitHumanRectification(
					selectedRow.id,
					{ ...correction, billImage },
					values.remarks,
					selectedRow.firmNameMatch,
					selectedRow,
				);
				toast.success("Correction saved. Sent to Reaudit.");
				setOpenDialog(false);
				updateAll();
			} catch (error) {
				toast.error(
					error instanceof Error ? error.message : "Could not save correction.",
				);
			}
			return;
		}
		if (
			selectedRow.currentStage === "AUDIT" ||
			selectedRow.currentStage === "REAUDIT"
		) {
			const stage = selectedRow.currentStage;
			if (!["Yes", "No"].includes(tallyAnswer)) {
				toast.error("Select Yes or No.");
				return;
			}
			if (tallyAnswer === "No" && !values.remarks) {
				toast.error("Remarks are required when sending to Rectify.");
				return;
			}
			try {
				const updates = humanAuditUpdate(
					stage,
					tallyAnswer,
					values.remarks,
					new Date().toISOString(),
				);
				// Every product on this bill is reviewed together.
				for (const item of selectedRow.originalItems || [selectedRow]) {
					await updateTallyEntryRecord(
						item.id,
						updates,
						{ firm_name_match: item.firmNameMatch },
						item,
						stage,
					);
				}
				toast.success(
					tallyAnswer === "Yes"
						? "Approved. Sent to Tally Entry."
						: "Sent to Rectify.",
				);
				setOpenDialog(false);
				updateAll();
			} catch (error) {
				toast.error(
					error instanceof Error ? error.message : "Could not save review.",
				);
				updateAll();
			}
			return;
		}
		if (selectedRow.currentStage === "AGAIN_AUDIT") {
			if (!["Yes", "No"].includes(tallyAnswer)) {
				toast.error("Select Yes or No.");
				return;
			}
			try {
				const now = new Date().toISOString();
				const approved = tallyAnswer === "Yes";
				await updateTallyEntryRecord(
					selectedRow.id,
					humanReviewUpdate(
						"AGAIN_AUDIT",
						tallyAnswer,
						user.username || user.name || "",
						now,
					),
					{ firm_name_match: selectedRow.firmNameMatch },
					selectedRow,
					"AGAIN_AUDIT",
				);
				toast.success(
					approved
						? "Final audit approved. Entry completed."
						: "Returned to Tally Entry for correction.",
				);
				setOpenDialog(false);
				updateAll();
			} catch (error) {
				toast.error(
					error instanceof Error
						? error.message
						: "Could not save final audit.",
				);
			}
			return;
		}
		if (selectedRow.currentStage !== "TALLY_ENTRY") {
			toast.error("This record has no action available.");
			return;
		}
		if (!["Yes", "No"].includes(tallyAnswer)) {
			toast.error("Select Yes or No.");
			return;
		}
		if (tallyAnswer === "No") {
			toast.info("Tally entry remains pending.");
			setOpenDialog(false);
			return;
		}
		try {
			const items = selectedRow.originalItems || [selectedRow];
			if (items.length !== 1)
				throw new Error("Open an individual Tally entry before submitting.");
			const now = new Date().toISOString();
			const item = items[0];
			await updateTallyEntryRecord(
				item.id,
				humanReviewUpdate(
					"TALLY_ENTRY",
					tallyAnswer,
					user.username || user.name || "",
					now,
				),
				{
					...(item.status1 ? { status1: item.status1 } : {}),
					...(item.status3 ? { status3: item.status3 } : {}),
					bill_no: item.billNo,
					bill_amt: String(item.billAmt),
					firm_name_match: item.firmNameMatch,
				},
				item,
			);
			toast.success("Tally entry confirmed. Submitted for final audit.");
			setOpenDialog(false);
			updateAll();
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not save Tally entry.",
			);
			updateAll();
		}
	}

	function onError(errors: FieldErrors<z.infer<typeof formSchema>>) {
		console.log(errors);
		toast.error("Please fill all required fields");
	}

	// Keep each product's evidence separate even when the invoice row is grouped.
	const evidenceCell = (
		item: ProcessedTallyData,
		render: (product: ProcessedTallyData) => React.ReactNode,
	) => {
		const products = item.originalItems || [item];
		return products.length === 1 ? (
			render(products[0])
		) : (
			<button
				type="button"
				className="pc-link"
				onClick={() =>
					setEvidence({
						title: "Product evidence",
						rows: products.map((product) => ({
							name: product.productName,
							value: render(product),
						})),
					})
				}
			>
				{products.length} items ▾
			</button>
		);
	};
	const sourceColumns: ColumnDef<ProcessedTallyData>[] = [
		...(
			[
				["indentNumber", "Indent No."],
				["liftNumber", "Lift No."],
			] as const
		).map(
			([key, header]): ColumnDef<ProcessedTallyData> => ({
				id: "source-" + key,
				header,
				cell: ({ row }) =>
					evidenceCell(row.original, (item) => {
						const value = item[key];
						return value === undefined || value === null || value === ""
							? "-"
							: String(value);
					}),
			}),
		),
		...[
			["indentProduct", "Indent Product"],
			["indentQuantity", "Indent Quantity"],
			["indentApprovedQuantity", "Indent Approved Qty"],
			["poRate", "PO Rate"],
			["liftingQty", "Lifting Qty"],
			["liftingBill", "Lifting Bill No."],
			["liftingVendor", "Lifting Vendor"],
			["liftingBillAmount", "Lifting Bill Amount"],
		].map(
			([key, header]): ColumnDef<ProcessedTallyData> => ({
				id: "source-" + key,
				header,
				cell: ({ row }) =>
					evidenceCell(row.original, (item) =>
						String(item.sourceData?.[key] ?? "-"),
					),
			}),
		),
	];
	const pendingColumns: ColumnDef<ProcessedTallyData>[] = [
		{
			id: "actions",
			header: "Action",
			cell: ({ row }: { row: Row<ProcessedTallyData> }) => {
				const rowData = row.original;
				const stageInfo = STAGES[rowData.currentStage];
				const IconComponent = stageInfo?.icon;

				return (
					<div>
						<Button
							variant="outline"
							onClick={() => handleItemSelect(rowData)}
							className="flex items-center gap-2"
						>
							{IconComponent && <IconComponent className="w-4 h-4" />}
							{rowData.currentStage === "TALLY_ENTRY"
								? "Update Tally Entry"
								: rowData.currentStage === "RECTIFY"
									? "Rectify"
									: rowData.currentStage === "AGAIN_AUDIT"
										? "Again Audit"
										: rowData.currentStage === "REAUDIT"
											? "Reaudit"
											: "Audit"}
						</Button>
					</div>
				);
			},
		},
		{
			accessorKey: "timestamp",
			header: "Timestamp",
			cell: ({ getValue }) => (
				<div>
					{getValue() ? formatDateTime(parseCustomDate(getValue())) : "-"}
				</div>
			),
		},
		{
			accessorKey: "poNumber",
			header: "PO Number",
			cell: ({ row }) => (
				<div className="font-bold text-primary">
					{row.original.poNumber || "-"}
				</div>
			),
		},
		{ accessorKey: "partyName", header: "Bill Vendor (Entered)" },
		{
			accessorKey: "products",
			header: "Product Summary",
			cell: ({ row }) => {
				const products = row.original.products || [];
				return products.length > 1 ? (
					<button
						type="button"
						className="pc-link"
						onClick={() =>
							setEvidence({
								title: "Products",
								rows: (row.original.originalItems || [row.original]).map(
									(p) => ({
										name: p.productName,
										value: `${p.indentNumber} · Qty ${p.qty}`,
									}),
								),
							})
						}
					>
						{products.length} Products ▾
					</button>
				) : (
					products[0]
				);
			},
		},
		{ accessorKey: "billNo", header: "Bill No." },
		{
			accessorKey: "plannedDate",
			header: "Planned Date",
			cell: ({ row }) => formatDate(row.original.plannedDate),
		},
		{
			accessorKey: "currentStage",
			header: "Current Stage",
			cell: ({ row }) => {
				const stage = row.original.currentStage;
				const stageInfo = STAGES[stage];

				return (
					<span
						className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${stageInfo?.color || "bg-gray-100 text-gray-800"}`}
					>
						{stageInfo?.name}
					</span>
				);
			},
		},
		{
			accessorKey: "qtySummarized",
			header: "Total Qty",
			cell: ({ row }) => row.original.qtySummarized ?? row.original.qty,
		},
		{
			accessorKey: "billAmtSummarized",
			header: "Total Bill Amt",
			cell: ({ row }) => row.original.billAmtSummarized ?? row.original.billAmt,
		},
		{
			accessorKey: "billImage",
			header: "Bill Image",
			cell: ({ row }) => {
				const image = row.original.billImage;
				return image ? (
					<a
						href={image}
						target="_blank"
						rel="noopener noreferrer"
						className="text-green-600 hover:underline"
					>
						View
					</a>
				) : null;
			},
		},
		{
			accessorKey: "rate",
			header: "Bill Rate (Entered)",
			cell: ({ row }) => evidenceCell(row.original, (item) => item.rate),
		},

		...sourceColumns,
		// Add status and remarks columns for each stage
		{
			accessorKey: "status1",
			header: "Audit Status",
			cell: ({ row }) => {
				const status = row.original.status1;
				return status ? (
					<span
						className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${
							status === "Done"
								? "bg-green-100 text-green-800"
								: "bg-red-100 text-red-800"
						}`}
					>
						{status}
					</span>
				) : null;
			},
		},
		{
			accessorKey: "remarks1",
			header: "Audit Remarks",
			cell: ({ row }) => {
				const remarks = remarkText(row.original.remarks1, "AUDIT");
				return remarks ? (
					<div className="whitespace-nowrap text-left" title={remarks}>
						{remarks}
					</div>
				) : null;
			},
		},
		{
			accessorKey: "status2",
			header: "Rectify Status",
			cell: ({ row }) => {
				const status = row.original.status2;
				return status ? (
					<span
						className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${
							status === "Done"
								? "bg-green-100 text-green-800"
								: "bg-red-100 text-red-800"
						}`}
					>
						{status}
					</span>
				) : null;
			},
		},
		{
			accessorKey: "remarks2",
			header: "Rectify Remarks",
			cell: ({ row }) => {
				const remarks = remarkText(row.original.remarks2, "RECTIFY");
				return remarks ? (
					<div className="whitespace-nowrap text-left" title={remarks}>
						{remarks}
					</div>
				) : null;
			},
		},
		{
			accessorKey: "status3",
			header: "Reaudit Status",
			cell: ({ row }) => {
				const status = row.original.status3;
				return status ? (
					<span
						className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${
							status === "Done"
								? "bg-green-100 text-green-800"
								: "bg-red-100 text-red-800"
						}`}
					>
						{status}
					</span>
				) : null;
			},
		},
		{
			accessorKey: "remarks3",
			header: "Reaudit Remarks",
			cell: ({ row }) => {
				const remarks = remarkText(row.original.remarks3, "REAUDIT");
				return remarks ? (
					<div className="whitespace-nowrap text-left" title={remarks}>
						{remarks}
					</div>
				) : null;
			},
		},
		{
			accessorKey: "status4",
			header: "Tally Status",
			cell: ({ row }) => {
				const status = row.original.status4;
				return status ? (
					<span
						className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${
							status === "Done"
								? "bg-green-100 text-green-800"
								: "bg-red-100 text-red-800"
						}`}
					>
						{status}
					</span>
				) : null;
			},
		},
		{
			accessorKey: "remarks4",
			header: "Tally Remarks",
			cell: ({ row }) => {
				const remarks = remarkText(row.original.remarks4, "TALLY_ENTRY");
				return remarks ? (
					<div className="whitespace-nowrap text-left" title={remarks}>
						{remarks}
					</div>
				) : null;
			},
		},
		{
			accessorKey: "status5",
			header: "Again Audit Status",
			cell: ({ row }) => {
				const status = row.original.status5;
				return status ? (
					<span
						className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${
							status === "Done"
								? "bg-green-100 text-green-800"
								: "bg-red-100 text-red-800"
						}`}
					>
						{status}
					</span>
				) : null;
			},
		},
		{
			accessorKey: "remarks5",
			header: "Again Audit Remarks",
			cell: ({ row }) => {
				const remarks = remarkText(row.original.remarks5, "AGAIN_AUDIT");
				return remarks ? (
					<div className="whitespace-nowrap text-left" title={remarks}>
						{remarks}
					</div>
				) : null;
			},
		},
	];

	const completedColumns = pendingColumns.filter(
		(column) => column.id !== "actions",
	);

	// Stats data
	const statsData = [
		{ title: "Total Pending", value: stageCounts.ALL, color: "text-gray-600" },
		{ title: "Audit", value: stageCounts.AUDIT, color: "text-amber-600" },
		{ title: "Rectify", value: stageCounts.RECTIFY, color: "text-green-600" },
		{ title: "Reaudit", value: stageCounts.REAUDIT, color: "text-emerald-600" },
		{
			title: "Tally Entry",
			value: stageCounts.TALLY_ENTRY,
			color: "text-cyan-600",
		},
		{
			title: "Again Audit",
			value: stageCounts.AGAIN_AUDIT,
			color: "text-rose-600",
		},
	];

	const [search, setSearch] = useState("");
	const [filters, setFilters] = useState<Record<string, string>>({});
	const [panel, setPanel] = useState("");
	const panelRef = useRef<HTMLDivElement>(null);
	const scrollRef = useRef<HTMLDivElement>(null);
	const [scrollTop, setScrollTop] = useState(0);
	const stageTabs = [
		["ALL", "All Pending"],
		["AUDIT", "Audit"],
		["RECTIFY", "Rectify"],
		["REAUDIT", "Reaudit"],
		["TALLY_ENTRY", "Tally Entry"],
		["AGAIN_AUDIT", "Again Audit"],
		["COMPLETED", "Completed"],
	];
	const filterFields = [
		["firmNameMatch", "Firm Name"],
		["partyName", "Party Name"],
		["productName", "Product Name"],
		["poNumber", "PO Number"],
		["billNo", "Bill Number"],
		["currentStage", "Current Stage"],
	];
	const valuesFor = (r: ProcessedTallyData, k: string) =>
		k === "productName" || k === "indentNumber"
			? (r.originalItems || [r]).map((i) => String(i[k] || ""))
			: [String(r[k as keyof ProcessedTallyData] ?? "")];
	const dateKey = (v: string) => {
		if (!v) return "";
		const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
		if (m)
			return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
		const d = new Date(v);
		return Number.isNaN(d.getTime())
			? ""
			: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
	};
	const displayed = useMemo(
		() =>
			filteredData.filter((r) => {
				const q = search.trim().toLowerCase();
				if (
					q &&
					![
						"indentNumber",
						"productName",
						"partyName",
						"billNo",
						"firmNameMatch",
						"poNumber",
						"liftNumber",
					].some((k) =>
						valuesFor(r, k).some((v) => v.toLowerCase().includes(q)),
					)
				)
					return false;
				if (
					filterFields.some(
						([k]) => filters[k] && !valuesFor(r, k).includes(filters[k]),
					)
				)
					return false;
				const d = dateKey(
					activeTab === "COMPLETED" ? r.actual5 : r.plannedDate,
				);
				return (
					(!filters.from || (d && d >= filters.from)) &&
					(!filters.to || (d && d <= filters.to))
				);
			}),
		[filteredData, search, filters, activeTab],
	);
	useEffect(() => {
		setScrollTop(0);
		if (scrollRef.current) scrollRef.current.scrollTop = 0;
	}, [displayed]);
	useEffect(() => {
		const outside = (e: PointerEvent) => {
			if (!panelRef.current?.contains(e.target as Node)) setPanel("");
		};
		const esc = (e: KeyboardEvent) => {
			if (e.key === "Escape") setPanel("");
		};
		document.addEventListener("pointerdown", outside);
		document.addEventListener("keydown", esc);
		return () => {
			document.removeEventListener("pointerdown", outside);
			document.removeEventListener("keydown", esc);
		};
	}, []);
	const table = useReactTable({
		data: displayed,
		columns: activeTab === "COMPLETED" ? completedColumns : pendingColumns,
		state: { columnVisibility },
		onColumnVisibilityChange: setColumnVisibility,
		getCoreRowModel: getCoreRowModel(),
		getRowId: (r) => String(r.id),
	});
	const tableRows = table.getRowModel().rows;
	const first = Math.max(0, Math.floor(scrollTop / 30) - 5),
		last = Math.min(tableRows.length, first + 21);
	const visibleColumns = table.getVisibleLeafColumns();
	const switchStage = (stage: string) => {
		setActiveTab(stage);
		setFilters({});
		setPanel("");
	};
	const exportCsv = () => {
		const escape = (v: unknown) =>
			'"' +
			String(v ?? "")
				.replace(/^[=+@-]/, "'$&")
				.replace(/"/g, '""') +
			'"';
		const cols = table.getAllLeafColumns().filter((c) => c.id !== "actions");
		const csv = [
			cols.map((c) => escape(c.columnDef.header)).join(","),
			...displayed.map((r) =>
				cols
					.map((c) => {
						const k = c.id;
						const products = r.originalItems || [r];
						if (k.startsWith("source-")) {
							const field = k.slice(7);
							return escape(
								products
									.map(
										(p) =>
											`${p.productName}: ${p.sourceData?.[field] ?? p[field as keyof ProcessedTallyData] ?? "-"}`,
									)
									.join("; "),
							);
						}
						if (k === "rate")
							return escape(
								products.map((p) => `${p.productName}: ${p.rate}`).join("; "),
							);
						if (k.startsWith("remarks"))
							return escape(
								remarkText(
									String(r[k as keyof ProcessedTallyData] || ""),
									(
										[
											"AUDIT",
											"RECTIFY",
											"REAUDIT",
											"TALLY_ENTRY",
											"AGAIN_AUDIT",
										] as const
									)[Number(k.slice(-1)) - 1],
								),
							);
						return escape(r[k as keyof ProcessedTallyData]);
					})
					.join(","),
			),
		].join("\r\n");
		const url = URL.createObjectURL(
			new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
		);
		const a = document.createElement("a");
		a.href = url;
		a.download = `audit-${activeTab}.csv`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	};
	const chip = (name: string, cls: string) => (
		<span className={"pc-chip " + cls}>{name}</span>
	);
	return (
		<div className="pc-audit">
			<style>{pcAuditCss}</style>
			<Dialog
				open={openDialog}
				onOpenChange={(v) => {
					if (!form.formState.isSubmitting) setOpenDialog(v);
				}}
			>
				<div className="pc-heading">
					<span className="pc-heading-icon">
						<BarChart size={24} />
					</span>
					<div>
						<h2>Audit Data</h2>
						<p>Audit, Rectify, Reaudit, Tally Entry &amp; Again Audit</p>
					</div>
				</div>
				<div className="pc-workflow">
					<span>ⓘ Manual Workflow:</span>
					{chip("Audit", "blue")} → {chip("Tally Entry", "cyan")} →{" "}
					{chip("Again Audit", "indigo")} → {chip("Completed", "green")}{" "}
					<span className="pc-sep" /> <span>Failed Audit:</span>
					{chip("Rectify", "amber")} → {chip("Reaudit", "purple")}
				</div>
				<div className="pc-stats">
					{statsData.map((stat, i) => (
						<button
							type="button"
							key={stat.title}
							onClick={() => switchStage(stageTabs[i][0])}
						>
							<span>{stat.title}</span>
							<strong className={stat.color}>{stat.value}</strong>
						</button>
					))}
				</div>
				<div className="pc-tabs" role="tablist">
					{stageTabs.map(([key, label]) => (
						<button
							type="button"
							role="tab"
							aria-selected={activeTab === key}
							key={key}
							onClick={() => switchStage(key)}
							className={activeTab === key ? "active" : ""}
						>
							{label} ({stageCounts[key] ?? 0})
						</button>
					))}
				</div>
				<div className="pc-toolbar" ref={panelRef}>
					<div className="pc-search">
						<svg
							width="15"
							height="15"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							strokeWidth="2"
							aria-hidden="true"
						>
							<circle cx="11" cy="11" r="7" />
							<path d="m20 20-4-4" />
						</svg>
						<input
							type="text"
							className="pc-search-input"
							aria-label="Search"
							placeholder="Search..."
							value={search}
							onChange={(e) => setSearch(e.target.value)}
						/>
					</div>
					<div className="pc-tools">
						<button
							type="button"
							onClick={() => setPanel(panel === "columns" ? "" : "columns")}
						>
							<Eye size={15} aria-hidden="true" />
							Column Visibility
						</button>
						<button
							type="button"
							onClick={() => setPanel(panel === "filter" ? "" : "filter")}
						>
							<ListFilter size={15} aria-hidden="true" />
							Filter
							{Object.values(filters).filter(Boolean).length
								? ` (${Object.values(filters).filter(Boolean).length})`
								: ""}
						</button>
						<button type="button" onClick={exportCsv}>
							<Download size={15} aria-hidden="true" />
							CSV
						</button>
					</div>
					{panel === "filter" && (
						<div className="pc-pop" data-rfs-glass-menu="">
							<div className="pc-pop-title">
								<strong>
									<ListFilter size={15} aria-hidden="true" />
									Filters
								</strong>
								<button type="button" onClick={() => setFilters({})}>
									<Eraser size={14} aria-hidden="true" />
									Clear All
								</button>
								<button type="button" onClick={() => setPanel("")}>
									<X size={14} aria-hidden="true" />
								</button>
							</div>
							<div className="pc-filter-grid">
								{filterFields.map(([k, label]) => (
									<label key={k}>
										{label}
										<select
											value={filters[k] || ""}
											onChange={(e) =>
												setFilters((f) => ({ ...f, [k]: e.target.value }))
											}
										>
											<option value="">All</option>
											{Array.from(
												new Set(
													filteredData
														.flatMap((r) => valuesFor(r, k))
														.filter(Boolean),
												),
											)
												.sort()
												.map((v) => (
													<option key={v} value={v}>
														{k === "currentStage" ? STAGES[v]?.name || v : v}
													</option>
												))}
										</select>
									</label>
								))}
								{["from", "to"].map((k) => (
									<label key={k}>
										{activeTab === "COMPLETED" ? "Actual" : "Planned"}{" "}
										{k === "from" ? "From" : "To"}
										<input
											type="date"
											value={filters[k] || ""}
											onChange={(e) =>
												setFilters((f) => ({ ...f, [k]: e.target.value }))
											}
										/>
									</label>
								))}
							</div>
							<button
								className="pc-primary"
								type="button"
								onClick={() => setPanel("")}
							>
								<Check size={14} aria-hidden="true" />
								Done
							</button>
						</div>
					)}
					{panel === "columns" && (
						<div className="pc-pop pc-columns-pop" data-rfs-glass-menu="">
							<div className="pc-pop-title">
								<strong>
									<Eye size={15} aria-hidden="true" />
									Column Visibility
								</strong>
								<button type="button" onClick={() => setColumnVisibility({})}>
									<Eye size={14} aria-hidden="true" />
									Show All
								</button>
								<button
									type="button"
									onClick={() =>
										setColumnVisibility(
											Object.fromEntries(
												pendingColumns
													.filter((c) => c.id !== "actions")
													.map((c) => [
														c.id ||
															("accessorKey" in c ? String(c.accessorKey) : ""),
														false,
													]),
											),
										)
									}
								>
									<EyeOff size={14} aria-hidden="true" />
									Hide All
								</button>
								<button
									type="button"
									aria-label="Close columns"
									onClick={() => setPanel("")}
								>
									<X size={14} aria-hidden="true" />
								</button>
							</div>
							<div className="pc-column-count">
								{visibleColumns.filter((c) => c.id !== "actions").length} of{" "}
								{
									table.getAllLeafColumns().filter((c) => c.id !== "actions")
										.length
								}{" "}
								data columns visible
							</div>
							<div className="pc-column-list">
								{[
									[
										"Basic Details",
										table
											.getAllLeafColumns()
											.filter(
												(c) =>
													c.id !== "actions" &&
													!c.id.startsWith("source-") &&
													!/^(status|remarks)[1-5]$/.test(c.id),
											),
									],
									[
										"Source Verification",
										table
											.getAllLeafColumns()
											.filter((c) => c.id.startsWith("source-")),
									],
									[
										"Audit Status & Remarks",
										table
											.getAllLeafColumns()
											.filter((c) => /^(status|remarks)[1-5]$/.test(c.id)),
									],
								].map(([label, group]) => {
									const list = group as typeof visibleColumns;
									return (
										<section key={String(label)}>
											<div className="pc-group-title">
												<strong>{String(label)}</strong>
												<button
													type="button"
													onClick={() =>
														setColumnVisibility((prev) => ({
															...prev,
															...Object.fromEntries(
																list.map((c) => [c.id, true]),
															),
														}))
													}
												>
													<Eye size={14} aria-hidden="true" />
													Show All
												</button>
												<button
													type="button"
													onClick={() =>
														setColumnVisibility((prev) => ({
															...prev,
															...Object.fromEntries(
																list.map((c) => [c.id, false]),
															),
														}))
													}
												>
													<EyeOff size={14} aria-hidden="true" />
													Hide All
												</button>
											</div>
											<div className="pc-column-grid">
												{list.map((c) => (
													<label className="pc-check" key={c.id}>
														<input
															type="checkbox"
															checked={c.getIsVisible()}
															onChange={c.getToggleVisibilityHandler()}
														/>
														<span>{String(c.columnDef.header)}</span>
													</label>
												))}
											</div>
										</section>
									);
								})}
							</div>
							<button
								className="pc-primary"
								type="button"
								onClick={() => setPanel("")}
							>
								<Check size={14} aria-hidden="true" />
								Done
							</button>
						</div>
					)}
				</div>
				<div className="pc-table-box">
					<div
						className="pc-scroll"
						ref={scrollRef}
						onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
					>
						{visibleColumns.length === 0 ? (
							<div className="pc-empty">
								All data columns hidden. Use Column Visibility → Show All to
								restore them.
							</div>
						) : (
							<table>
								<thead>
									{table.getHeaderGroups().map((g) => (
										<tr key={g.id}>
											{g.headers.map((h) => (
												<th
													key={h.id}
													className={
														h.column.id === "actions" ? "pc-sticky" : ""
													}
												>
													{flexRender(
														h.column.columnDef.header,
														h.getContext(),
													)}
												</th>
											))}
										</tr>
									))}
								</thead>
								<tbody>
									{first > 0 && (
										<tr>
											<td
												colSpan={visibleColumns.length}
												style={{ height: first * 30, padding: 0, border: 0 }}
											/>
										</tr>
									)}
									{tableRows.slice(first, last).map((r, i) => (
										<tr key={r.id} className={(first + i) % 2 ? "odd" : ""}>
											{r.getVisibleCells().map((c) => (
												<td
													key={c.id}
													className={
														c.column.id === "actions" ? "pc-sticky" : ""
													}
													onDoubleClick={() => {
														if (c.column.id.startsWith("remarks"))
															setEvidence({
																title: String(c.column.columnDef.header),
																rows: [
																	{
																		name: r.original.poNumber,
																		value: remarkText(
																			String(c.getValue() || ""),
																		),
																	},
																],
															});
													}}
												>
													{flexRender(c.column.columnDef.cell, c.getContext())}
												</td>
											))}
										</tr>
									))}
									{last < tableRows.length && (
										<tr>
											<td
												colSpan={visibleColumns.length}
												style={{
													height: (tableRows.length - last) * 30,
													padding: 0,
													border: 0,
												}}
											/>
										</tr>
									)}
									{!tableRows.length && (
										<tr>
											<td colSpan={Math.max(1, visibleColumns.length)}>
												{dataLoading ? "Loading..." : "No records found"}
											</td>
										</tr>
									)}
								</tbody>
							</table>
						)}
					</div>
					<div className="pc-footer">
						<span>
							{displayed.length} out of {filteredData.length} records
						</span>
						<span>
							Total Bill Amount:{" "}
							<strong>
								₹
								{displayed
									.reduce(
										(a, r) => a + Number(r.billAmtSummarized ?? r.billAmt ?? 0),
										0,
									)
									.toLocaleString("en-IN")}
							</strong>
						</span>
					</div>
				</div>
				{evidence && (
					<div
						className="pc-evidence-overlay"
						onClick={() => setEvidence(null)}
					>
						<div
							className="pc-evidence-card"
							role="dialog"
							aria-label={evidence.title}
							onClick={(e) => e.stopPropagation()}
						>
							<div className="pc-pop-title">
								<strong>{evidence.title}</strong>
								<button type="button" onClick={() => setEvidence(null)}>
									Close
								</button>
							</div>
							{evidence.rows.map((r, i) => (
								<p key={i}>
									<strong>{r.name}</strong> — {r.value}
								</p>
							))}
						</div>
					</div>
				)}
				{selectedRow &&
					[
						"AUDIT",
						"RECTIFY",
						"REAUDIT",
						"TALLY_ENTRY",
						"AGAIN_AUDIT",
					].includes(selectedRow.currentStage) && (
						<DialogContent className="pc-audit-dialog sm:max-w-2xl max-h-[85vh] overflow-y-auto">
							<Form {...form}>
								<form
									onSubmit={form.handleSubmit(onSubmit, onError)}
									className="space-y-3"
								>
									<DialogHeader className="space-y-1">
										<DialogTitle>
											{STAGES[selectedRow.currentStage]?.formTitle ||
												"Update Status"}
										</DialogTitle>
										<DialogDescription>
											Process entries for PO Number{" "}
											<span className="font-medium">
												{selectedRow.poNumber}
											</span>{" "}
											in{" "}
											<span className="font-medium">
												{STAGES[selectedRow.currentStage]?.name}
											</span>{" "}
											stage
										</DialogDescription>
									</DialogHeader>

									<div className="bg-gray-50 p-3 rounded-md space-y-4">
										<div className="flex justify-between items-center border-b pb-2">
											<h3 className="text-lg font-bold flex items-center gap-2">
												<Package2 className="w-5 h-5 text-primary" />
												Shipment Details
											</h3>
											<div className="text-right">
												<p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
													PO Number
												</p>
												<p className="text-lg text-primary font-black tracking-tight">
													{selectedRow.poNumber}
												</p>
											</div>
										</div>

										<div className="space-y-3">
											{(selectedRow.originalItems || [selectedRow]).map(
												(item, idx) => {
													const isExpanded = expandedProducts.has(item.id);
													return (
														<div
															key={item.id}
															className="bg-white border rounded-lg shadow-sm overflow-hidden transition-all duration-200"
														>
															<div
																className="p-2 cursor-pointer hover:bg-gray-50 flex justify-between items-center select-none"
																onClick={() => toggleProductExpand(item.id)}
															>
																<div className="flex-1">
																	<div className="flex items-center gap-2 mb-1">
																		<span className="bg-primary/10 text-primary text-[10px] font-bold px-1.5 py-0.5 rounded uppercase">
																			Item #{idx + 1}
																		</span>
																		<h4 className="font-bold text-gray-900">
																			{item.productName}
																		</h4>
																	</div>
																	<div className="flex gap-4 text-xs text-muted-foreground">
																		<span>
																			Qty:{" "}
																			<strong className="text-gray-700">
																				{item.qty}
																			</strong>
																		</span>
																		{Number(item.billAmt) !==
																			Number(item.totalRate) && (
																			<span>
																				Bill Amt:{" "}
																				<strong className="text-gray-700">
																					₹{item.billAmt}
																				</strong>
																			</span>
																		)}
																		<span>
																			Indent:{" "}
																			<strong className="text-gray-700">
																				{item.indentNumber}
																			</strong>
																		</span>
																	</div>
																</div>
																<div className="flex items-center gap-3">
																	<div className="text-right mr-2 hidden md:block">
																		<p className="text-[10px] text-muted-foreground font-medium uppercase">
																			Lift Number
																		</p>
																		<p className="text-xs font-bold text-gray-700">
																			{item.liftNumber}
																		</p>
																	</div>
																	{isExpanded ? (
																		<ChevronUp className="w-5 h-5 text-gray-400" />
																	) : (
																		<ChevronDown className="w-5 h-5 text-gray-400" />
																	)}
																</div>
															</div>

															{isExpanded && (
																<div className="px-3 py-3 bg-gray-50/50 border-t animate-in fade-in slide-in-from-top-1 duration-200">
																	<div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
																		{/* Core Shipment Info */}
																		<div>
																			<p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">
																				Lifting Quantity
																			</p>
																			<p className="text-sm font-semibold text-gray-900">
																				{item.qty} units
																			</p>
																		</div>
																		<div>
																			<p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">
																				Store-In Quantity
																			</p>
																			<p
																				className={`text-sm font-bold ${Number(item.receivedQuantity) !== Number(item.qty) ? "text-amber-600" : "text-gray-900"}`}
																			>
																				{item.receivedQuantity} units
																			</p>
																		</div>
																		<div>
																			<p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">
																				Bill Number
																			</p>
																			<p className="text-sm font-semibold text-gray-900">
																				{item.billNo || "Not Provided"}
																			</p>
																		</div>
																		<div>
																			<p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">
																				Bill Amount
																			</p>
																			<p className="text-sm font-bold text-green-700">
																				₹{Number(item.billAmt).toLocaleString()}
																			</p>
																		</div>

																		<div className="col-span-full overflow-x-auto">
																			<p className="text-xs font-semibold mb-2">
																				Source Data Verification
																			</p>
																			<table className="w-full text-xs border-collapse">
																				<thead>
																					<tr>
																						{[
																							"Source",
																							"Product",
																							"Quantity",
																							"Rate",
																							"Vendor",
																						].map((h) => (
																							<th
																								key={h}
																								className="border p-1 text-left"
																							>
																								{h}
																							</th>
																						))}
																					</tr>
																				</thead>
																				<tbody>
																					{[
																						[
																							"Indent",
																							item.sourceData?.indentProduct,
																							item.sourceData?.indentQuantity,
																							item.sourceData?.indentRate,
																							item.sourceData?.indentVendor,
																						],
																						[
																							"PO Master",
																							item.sourceData?.poProduct,
																							item.sourceData?.poQuantity,
																							item.sourceData?.poRate,
																							item.sourceData?.poVendor,
																						],
																						[
																							"Lifting",
																							undefined,
																							item.sourceData?.liftingQty,
																							undefined,
																							item.sourceData?.liftingVendor,
																						],
																						[
																							"Bill Entered",
																							item.productName,
																							item.qty,
																							item.rate,
																							item.partyName,
																						],
																					].map((r, i) => (
																						<tr key={i}>
																							{r.map((v, j) => (
																								<td
																									key={j}
																									className="border p-1"
																								>
																									{v ?? "—"}
																								</td>
																							))}
																						</tr>
																					))}
																				</tbody>
																			</table>
																		</div>
																		{/* Quality Checks */}
																		<div className="col-span-2 md:col-span-3 lg:col-span-4 mt-2">
																			<p className="text-[10px] font-extrabold text-gray-500 uppercase tracking-widest mb-3 flex items-center gap-2">
																				<ShieldCheck className="w-3.5 h-3.5 text-primary" />
																				Store Quality Verification
																			</p>
																			<div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
																				<div
																					className={`flex flex-col p-3 rounded-xl border transition-all ${item.damageOrder === "No" ? "bg-red-50/50 border-red-100 shadow-sm" : "bg-green-50/30 border-green-100/50"}`}
																				>
																					<span className="text-[10px] font-bold text-gray-400 uppercase mb-1">
																						Physical Condition
																					</span>
																					<div className="flex items-center justify-between">
																						<span
																							className={`text-sm font-black ${item.damageOrder === "No" ? "text-red-700" : "text-green-700"}`}
																						>
																							{item.damageOrder === "No"
																								? "Damaged / Varied"
																								: item.damageOrder ||
																									"Not Checked"}
																						</span>
																						<div
																							className={`w-2 h-2 rounded-full ${item.damageOrder === "No" ? "bg-red-500 animate-pulse" : "bg-green-500"}`}
																						/>
																					</div>
																				</div>

																				<div
																					className={`flex flex-col p-3 rounded-xl border transition-all ${item.quantityAsPerBill === "No" ? "bg-red-50/50 border-red-100 shadow-sm" : "bg-green-50/30 border-green-100/50"}`}
																				>
																					<span className="text-[10px] font-bold text-gray-400 uppercase mb-1">
																						Quantity Match
																					</span>
																					<div className="flex items-center justify-between">
																						<span
																							className={`text-sm font-black ${item.quantityAsPerBill === "No" ? "text-red-700" : "text-green-700"}`}
																						>
																							{item.quantityAsPerBill === "No"
																								? "Mismatch"
																								: item.quantityAsPerBill ||
																									"Not Checked"}
																						</span>
																						<div
																							className={`w-2 h-2 rounded-full ${item.quantityAsPerBill === "No" ? "bg-red-500 animate-pulse" : "bg-green-500"}`}
																						/>
																					</div>
																				</div>

																				<div
																					className={`flex flex-col p-3 rounded-xl border transition-all ${item.priceAsPerPoCheck === "No" ? "bg-red-50/50 border-red-100 shadow-sm" : "bg-emerald-50/30 border-emerald-100/50"}`}
																				>
																					<span className="text-[10px] font-bold text-gray-400 uppercase mb-1">
																						Price Verification
																					</span>
																					<div className="flex items-center justify-between">
																						<span
																							className={`text-sm font-black ${item.priceAsPerPoCheck === "No" ? "text-red-700" : "text-emerald-700"}`}
																						>
																							{item.priceAsPerPoCheck === "No"
																								? "Price Varied"
																								: item.priceAsPerPoCheck ||
																									"Not Checked"}
																						</span>
																						<div
																							className={`w-2 h-2 rounded-full ${item.priceAsPerPoCheck === "No" ? "bg-red-500 animate-pulse" : "bg-emerald-500"}`}
																						/>
																					</div>
																				</div>
																			</div>
																		</div>

																		<div>
																			<p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">
																				HOD Approval
																			</p>
																			<div className="flex flex-col gap-1">
																				<span
																					className={`text-[10px] font-black px-2 py-0.5 rounded w-fit uppercase ${item.hodStatus === "Approved" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}
																				>
																					{item.hodStatus || "Pending"}
																				</span>
																				<p
																					className="text-[10px] text-muted-foreground font-medium italic truncate max-w-[150px]"
																					title={item.hodRemark}
																				>
																					{item.hodRemark ||
																						"No remarks provided"}
																				</p>
																			</div>
																		</div>

																		<div>
																			<p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">
																				Location Details
																			</p>
																			<p className="text-xs font-medium text-gray-600">
																				{item.location || "N/A"}
																			</p>
																		</div>
																	</div>

																	<div className="mt-2 pt-2 border-t border-gray-200 flex items-center justify-between">
																		<div className="flex gap-3">
																			{item.billImage && (
																				<Button
																					variant="outline"
																					size="sm"
																					asChild
																					className="h-8 text-xs font-semibold bg-white"
																				>
																					<a
																						href={item.billImage}
																						target="_blank"
																						rel="noopener noreferrer"
																					>
																						<CheckSquare className="w-3.5 h-3.5 mr-2 text-primary" />
																						Invoice Copy
																					</a>
																				</Button>
																			)}
																		</div>
																	</div>
																</div>
															)}
														</div>
													);
												},
											)}
										</div>

										<div className="grid grid-cols-4 gap-2 p-2 bg-muted/30 rounded-lg border border-dashed text-primary shadow-inner">
											<div className="space-y-0.5">
												<p className="text-[10px] font-bold uppercase opacity-70">
													Total Products
												</p>
												<p className="text-lg font-black tracking-tight">
													{(() => {
														const items = selectedRow.originalItems || [
															selectedRow,
														];
														const uniqueItems = Array.from(
															new Set(items.map((i) => i.productName)),
														);
														return uniqueItems.length;
													})()}
												</p>
											</div>
											<div className="space-y-0.5">
												<p className="text-[10px] font-bold uppercase opacity-70">
													Total Quantity
												</p>
												<p className="text-lg font-black tracking-tight">
													{selectedRow.qtySummarized ?? selectedRow.qty}
												</p>
											</div>
											<div className="space-y-0.5">
												<p className="text-[10px] font-bold uppercase opacity-70">
													Total Amount
												</p>
												<p className="text-lg font-black tracking-tight">
													₹
													{selectedRow.billAmtSummarized ?? selectedRow.billAmt}
												</p>
											</div>
											<div className="space-y-0.5">
												<p className="text-[10px] font-bold uppercase opacity-70">
													Firm Name
												</p>
												<p
													className="text-sm font-bold truncate"
													title={selectedRow.firmNameMatch}
												>
													{selectedRow.firmNameMatch}
												</p>
											</div>
										</div>
									</div>

									<div className="grid gap-4">
										{selectedRow.currentStage === "RECTIFY" ? (
											<div className="space-y-3">
												<div className="rounded border bg-amber-50 p-3 text-sm whitespace-pre-wrap">
													{remarkText(
														selectedRow.remarks3 || selectedRow.remarks1,
													)}
												</div>
												<p className="text-sm text-muted-foreground">
													Correct the bill fields below. Fix PO/receipt issues
													in their source screens before submitting for Reaudit.
												</p>
												<label
													htmlFor="rectify-bill-no"
													className="text-sm font-medium"
												>
													Bill number
												</label>
												<Input
													id="rectify-bill-no"
													required
													value={correction.billNo}
													onChange={(e) =>
														setCorrection({
															...correction,
															billNo: e.target.value,
														})
													}
												/>
												{(["billAmt", "qty", "rate"] as const).map((field) => (
													<div key={field} className="space-y-1">
														<label
															htmlFor={"rectify-" + field}
															className="text-sm font-medium"
														>
															{
																{
																	billAmt: "Bill amount",
																	qty: "Quantity",
																	rate: "Unit rate",
																}[field]
															}
														</label>
														<Input
															id={"rectify-" + field}
															type="number"
															required
															min="0.001"
															step="any"
															value={
																Number.isFinite(correction[field])
																	? correction[field]
																	: ""
															}
															onChange={(e) =>
																setCorrection({
																	...correction,
																	[field]: e.target.valueAsNumber,
																})
															}
														/>
													</div>
												))}
												<label
													htmlFor="rectify-bill-file"
													className="text-sm font-medium"
												>
													Replacement bill (optional, PDF/image up to 5 MB)
												</label>
												<Input
													id="rectify-bill-file"
													type="file"
													accept="application/pdf,image/png,image/jpeg,image/webp"
													onChange={(e) =>
														setCorrectedBill(e.target.files?.[0] || null)
													}
												/>
											</div>
										) : (
											<div className="space-y-2">
												{selectedRow.currentStage === "AUDIT" &&
													remarkText(selectedRow.remarks1, "AUDIT") && (
														<div className="rounded border bg-amber-50 p-3 text-sm whitespace-pre-wrap">
															Earlier note:{" "}
															{remarkText(selectedRow.remarks1, "AUDIT")}
														</div>
													)}
												<fieldset className="space-y-3">
													<legend className="text-sm font-medium">
														{{
															AUDIT: "Audit approved?",
															REAUDIT: "Reaudit approved?",
															AGAIN_AUDIT: "Final audit approved?",
														}[selectedRow.currentStage as string] ||
															"Tally entry completed?"}{" "}
														*
													</legend>
													<div className="grid grid-cols-2 gap-2">
														{["Yes", "No"].map((answer) => (
															<label
																key={answer}
																className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2"
															>
																<input
																	type="radio"
																	name="tally-answer"
																	value={answer}
																	required
																	checked={tallyAnswer === answer}
																	onChange={() => setTallyAnswer(answer)}
																	className="accent-green-600"
																/>
																{answer}
															</label>
														))}
													</div>
												</fieldset>
											</div>
										)}
										{["RECTIFY", "AUDIT", "REAUDIT"].includes(
											selectedRow.currentStage,
										) && (
											<FormField
												control={form.control}
												name="remarks"
												render={({ field }) => (
													<FormItem>
														<FormLabel>
															{selectedRow.currentStage === "RECTIFY"
																? "Remarks *"
																: "Remarks (required if No)"}
														</FormLabel>
														<FormControl>
															<Textarea
																placeholder="Enter remarks..."
																{...field}
																rows={4}
															/>
														</FormControl>
													</FormItem>
												)}
											/>
										)}
									</div>

									<DialogFooter className="sticky bottom-0 bg-white border-t pt-2">
										<DialogClose asChild>
											<Button
												type="button"
												variant="outline"
												disabled={form.formState.isSubmitting}
											>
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
											{selectedRow.currentStage === "RECTIFY"
												? "Submit for Reaudit"
												: "Save"}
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

const pcAuditCss = `
.pc-audit{background:var(--theme-table-head,#eff6ff);padding:12px;display:flex;flex-direction:column;gap:12px;color:var(--theme-text,#10243e);min-width:0;font-size:12px}.pc-audit button{cursor:pointer}.pc-heading{min-height:76px;background:var(--theme-surface,white);border:1px solid var(--theme-border,#d5e3f5);border-radius:8px;padding:12px 16px;display:flex;align-items:center;gap:12px;box-sizing:border-box}.pc-heading-icon{width:42px;height:42px;background:var(--theme-table-head,#dbeafe);color:var(--theme-link,#0866dc);border-radius:8px;display:grid;place-items:center}.pc-heading h2{font-size:20px;font-weight:650;margin:0}.pc-heading p{color:var(--theme-muted,#64748b);margin:3px 0 0}.pc-workflow{display:flex;align-items:center;gap:7px;min-height:48px;padding:8px 12px;background:var(--theme-surface,white);border:1px solid var(--theme-border,#d5e3f5);border-radius:6px;overflow-x:auto;white-space:nowrap}.pc-chip{padding:4px 8px;border:1px solid;border-radius:5px;font-weight:600;white-space:nowrap}.pc-chip.blue{background:var(--theme-table-head,#eff6ff);border-color:var(--theme-border,#bfdbfe);color:var(--theme-link,#1d4ed8)}.pc-chip.cyan{background:var(--theme-table-head,#ecfeff);border-color:var(--theme-border,#a5e3ed);color:var(--theme-link,#0e7490)}.pc-chip.indigo{background:var(--theme-table-head,#eef2ff);border-color:var(--theme-border,#c7d2fe);color:var(--theme-link,#4338ca)}.pc-chip.green{background:var(--theme-success-soft,#f0fdf4);border-color:var(--theme-border,#bbe5c8);color:var(--theme-success,#15803d)}.pc-chip.amber{background:var(--theme-orange-soft,#fff7ed);border-color:var(--theme-border,#fed7aa);color:var(--theme-orange,#c2410c)}.pc-chip.purple{background:var(--theme-purple-soft,#faf5ff);border-color:var(--theme-border,#e9d5ff);color:var(--theme-link,#7c3aed)}.pc-sep{height:22px;border-left:1px solid var(--theme-border,#cbd5e1)}.pc-stats{display:grid;grid-template-columns:repeat(6,minmax(100px,1fr));gap:8px;overflow:auto}.pc-stats button{height:68px;background:var(--theme-surface,white);border:1px solid var(--theme-border,#d5e3f5);border-radius:8px;padding:8px 10px;text-align:left;display:flex;flex-direction:column;justify-content:center}.pc-stats span{color:var(--theme-muted,#64748b)}.pc-stats strong{font-size:22px}.pc-tabs{display:flex;gap:4px;overflow:auto;background:var(--theme-table-head,#f1f6fa);border:1px solid var(--theme-border,#d5e3f0);border-radius:14px;padding:4px}.pc-tabs button{flex:1 0 auto;white-space:nowrap;height:34px;padding:0 10px;border:1px solid transparent;border-radius:11px;background:transparent;color:var(--theme-text,#475569);font-weight:500}.pc-tabs button.active{background:var(--theme-surface,white);color:var(--theme-text,#0f172a);border-color:var(--theme-border,#e2e8f0);box-shadow:0 1px 3px #0f172a12}.pc-toolbar{display:flex;justify-content:space-between;align-items:center;position:relative;z-index:30;gap:8px}.pc-search{height:30px;border:1px solid var(--theme-border,#d5e3f5);border-radius:6px;background:var(--theme-surface,white);display:flex;align-items:center;gap:6px;padding:0 8px;width:220px}.pc-search input{border:0!important;outline:none!important;box-shadow:none!important;border-radius:0!important;background:transparent!important;padding:0!important;margin:0!important;width:100%;min-width:0;height:100%}.pc-tools,.pc-pop-title{display:flex;align-items:center;gap:6px}.pc-tools button,.pc-pop-title button{height:30px;background:var(--theme-surface,white);border:1px solid var(--theme-border,#d5e3f5);border-radius:6px;padding:0 9px}.pc-pop{position:absolute;right:0;top:calc(100% + 6px);width:min(340px,100%);background:var(--theme-surface,white);border:1px solid var(--theme-border,#d5e3f5);border-radius:8px;padding:12px;box-shadow:0 8px 24px #0f172a15;display:grid;gap:10px}.pc-pop-title strong{margin-right:auto}.pc-filter-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.pc-filter-grid label{display:grid;gap:4px;color:var(--theme-text,#475569)}.pc-filter-grid select,.pc-filter-grid input[type=date]{width:100%;min-width:0;height:30px;border:1px solid var(--theme-border,#d5e3f5);border-radius:5px;background:var(--theme-surface,white);padding:0 5px}.pc-primary{background:#0866dc;color:white;height:30px;border-radius:5px}.pc-column-list{max-height:300px;overflow:auto;display:grid;gap:10px}.pc-filter-grid .pc-check{display:flex;align-items:center;gap:4px}.pc-table-box{background:var(--theme-surface,white);border:1px solid var(--theme-border,#d5e3f5);border-radius:8px;overflow:hidden;position:relative;z-index:1}.pc-scroll{max-height:312px;overflow:auto}.pc-scroll table{border-collapse:separate;border-spacing:0;width:max-content;min-width:100%;font-size:12px}.pc-scroll th{position:sticky;top:0;z-index:2;height:32px;background:var(--theme-table-head,#eaf2fc);color:var(--theme-text,#475569);font-weight:600;white-space:nowrap;text-align:left;padding:0 8px}.pc-scroll td{height:30px;max-width:240px;padding:0 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-bottom:1px solid var(--theme-border,#e2e8f0);box-sizing:border-box}.pc-scroll td>div{max-height:29px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pc-scroll tr.odd td{background:var(--theme-surface,#f8fafc)}.pc-scroll td.pc-sticky{position:sticky;left:0;z-index:1;background:var(--theme-surface,white)}.pc-scroll th.pc-sticky{left:0;z-index:3}.pc-scroll td button{height:24px!important;min-height:24px!important;padding:0 7px!important;font-size:12px!important}.pc-scroll td .pc-link{color:var(--theme-link,#0866dc)}.pc-footer{border-top:1px solid var(--theme-border,#d5e3f5);display:flex;justify-content:space-between;padding:6px 10px;color:var(--theme-muted,#64748b)}.pc-scroll tbody tr:last-child td{border-bottom:0}.pc-evidence-overlay{position:fixed;inset:0;z-index:60;background:#0f172a44;display:grid;place-items:center}.pc-evidence-card{background:var(--theme-surface,white);border:1px solid var(--theme-border,#d5e3f5);border-radius:8px;padding:16px;width:min(480px,90vw);max-height:75vh;overflow:auto;white-space:pre-wrap}.pc-audit-dialog{background:var(--theme-surface,white);color:var(--theme-text,#10243e)}.pc-audit-dialog input:not([type=radio]):not([type=file]){height:32px}.pc-audit-dialog button{cursor:pointer}

.pc-audit .pc-toolbar .pc-search{box-sizing:border-box;height:34px;min-height:34px;width:220px;overflow:hidden;flex-shrink:0;gap:7px;align-items:center;padding:0 9px;background:var(--theme-surface,#fff);border:1px solid var(--theme-border,#d5e3f5);border-radius:6px}.pc-audit .pc-toolbar .pc-search svg{flex:none;color:var(--theme-muted,#64748b)}.pc-audit .pc-toolbar .pc-search input.pc-search-input,.pc-audit .pc-toolbar .pc-search input.pc-search-input:focus,.pc-audit .pc-toolbar .pc-search input.pc-search-input:hover{all:unset!important;box-sizing:border-box!important;display:block!important;flex:1 1 0%!important;min-width:0!important;width:0!important;height:100%!important;font:inherit!important;color:var(--theme-text,#10243e)!important;cursor:text!important;appearance:none!important;-webkit-appearance:none!important;border:0!important;outline:0!important;box-shadow:none!important;background:transparent!important;border-radius:0!important;padding:0!important;margin:0!important}.pc-audit .pc-search:focus-within{border-color:var(--theme-border,#86b6f5)}.pc-audit .pc-tools button{height:34px;border-radius:6px!important}.pc-audit .pc-columns-pop{width:min(660px,100%);box-sizing:border-box}.pc-column-count{color:var(--theme-muted,#64748b)}.pc-column-list section{padding:8px;border:1px solid var(--theme-border,#e2e8f0);border-radius:6px}.pc-group-title{display:flex;align-items:center;gap:6px;margin-bottom:8px}.pc-group-title strong{margin-right:auto}.pc-group-title button{border:1px solid var(--theme-border,#d5e3f5);border-radius:5px;background:var(--theme-surface,#f8fafc);padding:3px 6px;font-size:11px;white-space:nowrap}.pc-column-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.pc-column-grid .pc-check{display:flex;align-items:center;gap:6px;min-width:0;line-height:1.35;font-size:12px;color:var(--theme-text,#334155);cursor:pointer}.pc-audit .pc-column-grid input[type=checkbox]{appearance:auto!important;width:14px!important;height:14px!important;min-width:14px!important;margin:0!important;padding:0!important;accent-color:var(--theme-link,#0866dc);flex:none}.pc-column-grid .pc-check span{overflow-wrap:anywhere}.pc-empty{padding:12px;color:var(--theme-muted,#64748b)}.pc-audit .pc-scroll{max-height:312px!important;min-height:0!important;height:auto!important}.pc-audit .pc-scroll table{height:auto!important;min-height:0!important}.pc-audit .pc-scroll tbody{height:auto!important;min-height:0!important}.pc-audit .pc-scroll th{height:32px!important}.pc-audit .pc-scroll td{height:30px}.pc-audit .pc-scroll tbody tr:has(>td[style]) td{min-height:0}.pc-audit .pc-scroll tbody tr:last-child td{border-bottom:0}

.pc-audit .pc-tools button,.pc-audit .pc-pop-title button,.pc-audit .pc-group-title button,.pc-audit .pc-primary{display:inline-flex!important;align-items:center;justify-content:center;gap:6px;white-space:nowrap;cursor:pointer}.pc-audit .pc-tools button{height:34px!important;padding:0 10px!important;border-radius:6px!important;background:var(--theme-surface,#fff);color:var(--theme-text,#334155);font-weight:500}.pc-audit .pc-tools button svg,.pc-audit .pc-pop-title svg,.pc-audit .pc-group-title svg{color:var(--theme-link,#0866dc);flex-shrink:0}.pc-audit .pc-pop-title strong{display:flex;align-items:center;gap:6px}.pc-audit .pc-tools button:hover,.pc-audit .pc-pop-title button:hover,.pc-audit .pc-group-title button:hover{background:var(--theme-wash,#eff6ff);color:var(--theme-text,#10243e)}.pc-audit .pc-primary svg{color:inherit;flex-shrink:0}
`;
