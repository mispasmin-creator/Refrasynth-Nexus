import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useFieldArray } from "react-hook-form";
// import { toast } from "sonner";
import { toast } from "react-toastify";
import {
	Form,
	FormField,
	FormItem,
	FormLabel,
	FormControl,
	FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
	Select,
	SelectTrigger,
	SelectValue,
	SelectContent,
	SelectItem,
} from "@/components/ui/select";
import { ClipLoader as Loader } from "react-spinners";
import { useState, useEffect } from "react";
import { supabase, supabaseEnabled } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import DataTable from "../element/DataTable";
import type { ColumnDef } from "@tanstack/react-table";
import { formatDate } from "@/lib/utils";
import {
	Trash,
	Search,
	PlusCircle,
	History,
	Download,
	Package,
	Warehouse,
	FileText,
	CheckCircle2,
	UploadCloud,
	ChevronDown,
	ChevronRight,
} from "lucide-react";
import { useSheets } from "@/context/SheetsContext";
import Heading from "../element/Heading";
import { fetchStoreInRecords } from "@/services/storeInService";
import { fetchIssueRecords } from "@/services/issueService";
import { issuedStockByProduct, stockProductKey } from "@/lib/issueStock";
import { afterCutoff, fetchOpeningStock } from "@/lib/openingStock";
import { fetchMasterOptions, type MasterData } from "@/services/masterService";

export default () => {
	const { masterSheet, updateMasterSheet } = useSheets();
	const [options, setOptions] = useState<MasterData | undefined>(masterSheet);
	const { user } = useAuth();

	useEffect(() => {
		updateMasterSheet?.();
	}, []);
	const [searchTerm, setSearchTerm] = useState("");
	const [searchTermGroupHead, setSearchTermGroupHead] = useState("");
	const [searchTermGroupMaster, setSearchTermGroupMaster] = useState("");
	const [searchTermProductName, setSearchTermProductName] = useState("");
	const [searchTermUOM, setSearchTermUOM] = useState("");
	const [searchTermFirmName, setSearchTermFirmName] = useState("");
	const [searchTermAreaOfUse, setSearchTermAreaOfUse] = useState("");

	const [indenterOptions, setIndenterOptions] = useState<string[]>([]);
	const [indenterLoading, setIndenterLoading] = useState(false);
	const [searchTermIndenter, setSearchTermIndenter] = useState("");
	const [historyData, setHistoryData] = useState<any[]>([]);
	const [historyLoading, setHistoryLoading] = useState(false);
	const [collapsedProducts, setCollapsedProducts] = useState<
		Record<string, boolean>
	>({});
	const [activeTab, setActiveTab] = useState("pending");
	const [historySearch, setHistorySearch] = useState("");
	const [historyStatus, setHistoryStatus] = useState("all");
	const [stockReady, setStockReady] = useState(false);
	const [availableQtyByProduct, setAvailableQtyByProduct] = useState<
		Map<string, number>
	>(new Map());

	// Refresh master options whenever Create Indent opens so newly added products
	// are available even if the app-level cached options have not refreshed yet.
	useEffect(() => {
		let isActive = true;
		fetchMasterOptions().then((freshOptions) => {
			if (isActive) setOptions(freshOptions);
		});

		return () => {
			isActive = false;
		};
	}, []);

	// Available Qty per product: HOD Check history qty (Received only) minus
	// Issue Data history's Given Qty — same logic as the Inventory/Store Issue pages.
	useEffect(() => {
		const fetchAvailableQty = async () => {
			try {
				const [storeInRecords, issueRecords, opening] = await Promise.all([
					fetchStoreInRecords(),
					fetchIssueRecords(),
					fetchOpeningStock(),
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
				setStockReady(true);
			} catch (error) {
				console.error("Error fetching available qty:", error);
			}
		};

		fetchAvailableQty();
	}, []);

	const schema = z.object({
		indenterName: z.string().nonempty(),
		firmName: z.string().nonempty({ message: "Select Firm Name" }),
		indentStatus: z.enum(["Critical", "Non-Critical"], {
			required_error: "Select indent status",
		}),
		products: z
			.array(
				z.object({
					department: z.string().nonempty(),
					groupHead: z.string().nonempty(),
					groupMaster: z.string().nonempty(),
					productName: z.string().nonempty(),
					quantity: z.coerce.number().gt(0, "Must be greater than 0"),
					minStockQty: z.coerce.number().optional(),
					uom: z.string().nonempty(),
					areaOfUse: z.string().nonempty(),
					expectedRequirementDate: z.string().nonempty("Date is required"),
					attachment: z.instanceof(File).optional(),
					specifications: z.string().optional(),
				}),
			)
			.min(1, "At least one product is required"),
	});

	const form = useForm({
		resolver: zodResolver(schema),
		defaultValues: {
			indenterName: "",
			firmName: "",
			indentStatus: undefined,
			products: [
				{
					attachment: undefined,
					uom: "",
					productName: "",
					specifications: "",
					quantity: "" as any,
					minStockQty: 0,
					areaOfUse: "",
					expectedRequirementDate: "",
					groupHead: "",
					groupMaster: "",
					department: "",
				},
			],
		},
	});

	const products = form.watch("products");
	const { fields, append, remove } = useFieldArray({
		control: form.control,
		name: "products",
	});

	// Fetch indenter names for a selected firm and auto-fill if only one exists
	const handleFirmSelect = async (val: string) => {
		form.setValue("firmName", val);
		form.setValue("indenterName", "");
		setIndenterOptions([]);
		setIndenterLoading(true);
		try {
			const { data, error } = await supabase
				.from("master")
				.select("indenter_name")
				.eq("firm_name", val);

			if (!error && data) {
				// Deduplicate indenter names
				const unique = Array.from(
					new Set(data.map((r: any) => r.indenter_name).filter(Boolean)),
				) as string[];
				setIndenterOptions(unique);
				if (unique.length === 1) {
					form.setValue("indenterName", unique[0]);
				}
			}
		} catch (err) {
			console.error("Error fetching indenter names:", err);
		} finally {
			setIndenterLoading(false);
		}
	};

	// Auto-select the firm when only one option is available
	useEffect(() => {
		const firms = options?.firms || [];
		if (firms.length === 1 && !form.getValues("firmName")) {
			handleFirmSelect(firms[0]);
		}
	}, [options?.firms]);

	// Helper: Generate next indent number from Supabase
	const getNextIndentNumber = async (): Promise<string> => {
		try {
			const { data, error } = await supabase
				.from("indent")
				.select("indent_number")
				.order("indent_number", { ascending: false })
				.limit(1);

			if (error) throw error;

			if (!data || data.length === 0) return "SI-0001";

			const lastIndent = data[0].indent_number;
			if (!lastIndent || !/^SI-\d+$/.test(lastIndent)) return "SI-0001";

			const lastNumber = parseInt(lastIndent.split("-")[1], 10);
			return `SI-${String(lastNumber + 1).padStart(4, "0")}`;
		} catch (error) {
			console.error("Error generating indent number:", error);
			return "SI-0001";
		}
	};

	// Helper: Upload file to Supabase Storage
	const uploadFileToSupabase = async (
		file: File,
		indentNumber: string,
	): Promise<string> => {
		try {
			const fileExt = file.name.split(".").pop();
			const fileName = `${indentNumber}_${Date.now()}.${fileExt}`;
			const filePath = `indent-attachments/${fileName}`;

			const { error: uploadError } = await supabase.storage
				.from("images")
				.upload(filePath, file);

			if (uploadError) throw uploadError;

			const {
				data: { publicUrl },
			} = supabase.storage.from("images").getPublicUrl(filePath);

			return publicUrl;
		} catch (error) {
			console.error("File upload error:", error);
			throw error;
		}
	};

	async function onSubmit(data: z.infer<typeof schema>) {
		try {
			if (!supabaseEnabled) {
				toast.error("Supabase is not enabled. Please configure Supabase.");
				return;
			}

			// Generate next indent number
			const nextIndentNumber = await getNextIndentNumber();

			// Prepare rows for insertion (with snake_case for database)
			const rows = [];
			for (const product of data.products) {
				let attachmentUrl = "";

				// Upload attachment if exists
				if (product.attachment && product.attachment instanceof File) {
					try {
						attachmentUrl = await uploadFileToSupabase(
							product.attachment,
							nextIndentNumber,
						);
					} catch (uploadError) {
						console.error("File upload failed:", uploadError);
						toast.warning("Attachment upload failed, continuing without it");
					}
				}

				// Map to database schema (snake_case)
				const row = {
					timestamp: new Date().toISOString(),
					planned1: new Date().toISOString(),
					indent_number: nextIndentNumber,
					indenter_name: data.indenterName,
					category: product.department,
					area_of_use: product.areaOfUse,
					group_name: product.groupHead,
					department: product.groupMaster,
					product_name: product.productName,
					quantity: product.quantity,
					min_stock_qty: product.minStockQty || 0,
					uom: product.uom,
					firm_name: data.firmName,
					specifications: product.specifications || "",
					indent_status: data.indentStatus,
					expected_req_date: product.expectedRequirementDate,
					attachment: attachmentUrl,
					firm_name_match: user?.firmNameMatch || "",
					status: "Pending",
				};

				rows.push(row);
			}

			// Insert into Supabase
			const { error } = await supabase.from("indent").insert(rows);

			if (error) throw error;

			toast.success(`Indent ${nextIndentNumber} created successfully!`);

			// Reset form
			setCollapsedProducts({});
			form.reset({
				indenterName: "",
				firmName: "",
				indentStatus: "" as any,
				products: [
					{
						attachment: undefined,
						uom: "",
						productName: "",
						specifications: "",
						quantity: "" as any,
						minStockQty: 0,
						areaOfUse: "",
						expectedRequirementDate: "",
						groupHead: "",
						groupMaster: "",
						department: "",
					},
				],
			});
			setIndenterOptions([]);
		} catch (error) {
			console.error("Error in onSubmit:", error);
			toast.error("Error while creating indent! Please try again");
		}
	}

	const fetchHistory = async () => {
		if (!supabaseEnabled) return;
		setHistoryLoading(true);
		try {
			const rows: any[] = [];
			for (let offset = 0; ; offset += 500) {
				let query = supabase
					.from("indent")
					.select(
						"id,timestamp,indent_number,indenter_name,firm_name,department,product_name,quantity,uom,indent_status,status",
					)
					.order("timestamp", { ascending: false })
					.order("id", { ascending: false })
					.range(offset, offset + 499);
				if (user?.firmNameMatch && user.firmNameMatch.toLowerCase() !== "all") {
					query = query.eq("firm_name_match", user.firmNameMatch);
				}
				const { data, error } = await query;
				if (error) throw error;
				rows.push(...(data || []));
				if (!data || data.length < 500) break;
			}
			setHistoryData(rows);
		} catch (error) {
			console.error("Error fetching history:", error);
			toast.error("Failed to fetch indent history");
		} finally {
			setHistoryLoading(false);
		}
	};

	useEffect(() => {
		fetchHistory();
	}, [user?.firmNameMatch]);

	const historyColumns: ColumnDef<any>[] = [
		{
			accessorKey: "timestamp",
			header: "Date",
			cell: ({ getValue }) => formatDate(new Date(getValue() as string)),
		},
		{
			accessorKey: "indent_number",
			header: "Indent No",
		},
		{
			accessorKey: "indenter_name",
			header: "Indenter",
		},
		{
			accessorKey: "firm_name",
			header: "Firm Name",
		},
		{
			accessorKey: "department",
			header: "Category",
		},
		{
			accessorKey: "product_name",
			header: "Product",
		},
		{
			accessorKey: "quantity",
			header: "Qty",
		},
		{
			accessorKey: "uom",
			header: "UOM",
		},
		{
			accessorKey: "indent_status",
			header: "Status",
		},
		{
			accessorKey: "status",
			header: "Process Status",
		},
	];

	function onError(e: any) {
		setCollapsedProducts({});
		console.log(e);
		toast.error("Please fill all required fields");
	}

	const filteredHistory = historyData.filter((row) => {
		const query = historySearch.trim().toLowerCase();
		return (
			(historyStatus === "all" || row.indent_status === historyStatus) &&
			["indent_number", "product_name", "indenter_name", "firm_name"].some(
				(key) =>
					String(row[key] ?? "")
						.toLowerCase()
						.includes(query),
			)
		);
	});
	function exportHistory() {
		if (!filteredHistory.length) {
			toast.error("No records to export");
			return;
		}
		const keys = [
			"timestamp",
			"indent_number",
			"indenter_name",
			"firm_name",
			"department",
			"product_name",
			"quantity",
			"uom",
			"indent_status",
			"status",
		];
		const headers = [
			"Date",
			"Indent No",
			"Indenter",
			"Firm Name",
			"Category",
			"Product",
			"Qty",
			"UOM",
			"Status",
			"Process Status",
		];
		const escape = (value: unknown) =>
			'"' + String(value ?? "").replace(/"/g, '""') + '"';
		const csv = [
			headers.join(","),
			...filteredHistory.map((row) =>
				keys.map((key) => escape(row[key])).join(","),
			),
		].join("\r\n");
		const url = URL.createObjectURL(
			new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" }),
		);
		const link = document.createElement("a");
		link.href = url;
		link.download = "indent-history.csv";
		document.body.appendChild(link);
		link.click();
		link.remove();
		URL.revokeObjectURL(url);
	}

	return (
		<div className="min-w-0 bg-[var(--theme-wash,#F1F7FD)] p-3 space-y-3 [&_button:not(:disabled)]:cursor-pointer [&_button:disabled]:cursor-not-allowed [&_select:not(:disabled)]:cursor-pointer [&_select:disabled]:cursor-not-allowed [&_[role=option]:not([data-disabled])]:cursor-pointer [&_th.cursor-pointer]:cursor-pointer">
			<Tabs
				value={activeTab}
				onValueChange={(val) => {
					setActiveTab(val);
					if (val === "history") void fetchHistory();
				}}
			>
				<Heading
					theme="ice-blue"
					heading="Create Indent"
					subtext="Create and track material procurement requests"
				>
					<PlusCircle size={25} />
				</Heading>
				<div className="mt-2 flex items-center gap-2 overflow-x-auto rounded-lg border border-blue-100 bg-white p-2">
					{activeTab === "history" && (
						<div className="relative min-w-40 flex-1">
							<Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
							<Input
								aria-label="Search indent history"
								value={historySearch}
								onChange={(e) => setHistorySearch(e.target.value)}
								placeholder="Search indent, product..."
								className="h-9 pl-9 border-blue-100"
							/>
						</div>
					)}
					<TabsList className="h-9 shrink-0 rounded-none bg-white p-0 shadow-none">
						<TabsTrigger
							value="pending"
							className="rounded-none border-0 border-b-2 border-transparent px-4 data-[state=active]:border-blue-600 data-[state=active]:text-blue-700 data-[state=active]:shadow-none"
						>
							<PlusCircle className="size-4 mr-1" /> Create Indent
						</TabsTrigger>
						<TabsTrigger
							value="history"
							className="rounded-none border-0 border-b-2 border-transparent px-4 data-[state=active]:border-blue-600 data-[state=active]:text-blue-700 data-[state=active]:shadow-none"
						>
							<History className="size-4 mr-1" /> History ({historyData.length})
						</TabsTrigger>
					</TabsList>
					{activeTab === "history" && (
						<>
							<select
								aria-label="Indent priority"
								value={historyStatus}
								onChange={(e) => setHistoryStatus(e.target.value)}
								className="h-9 shrink-0 rounded-md border border-blue-100 bg-white px-2 text-sm"
							>
								<option value="all">All Status</option>
								<option value="Critical">Critical</option>
								<option value="Non-Critical">Non-Critical</option>
							</select>
							<Button
								type="button"
								variant="outline"
								onClick={exportHistory}
								className="h-9 shrink-0 border-blue-200 bg-white text-blue-700 hover:bg-blue-50"
							>
								<Download className="size-4 mr-1" /> Export CSV
							</Button>
						</>
					)}
				</div>

				<TabsContent value="pending" className="mt-2">
					<Form {...form}>
						<form
							onSubmit={form.handleSubmit(onSubmit, onError)}
							className="space-y-3 [&_[data-slot=input]]:border-blue-100 [&_[data-slot=select-trigger]]:border-blue-100"
						>
							<div className="rounded-lg border border-blue-100 bg-white p-4 space-y-3">
								<h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
									<FileText className="size-4 text-blue-600" /> Indent
									Information
								</h2>
								<div className="grid grid-cols-1 md:grid-cols-3 gap-3">
									<FormField
										control={form.control}
										name="firmName"
										render={({ field }) => (
											<FormItem>
												<FormLabel>
													Firm Name
													<span className="text-destructive">*</span>
												</FormLabel>
												<Select
													onValueChange={(val) => handleFirmSelect(val)}
													value={field.value}
												>
													<FormControl>
														<SelectTrigger className="w-full cursor-pointer disabled:cursor-not-allowed">
															<SelectValue placeholder="Select Firm Name" />
														</SelectTrigger>
													</FormControl>
													<SelectContent>
														<div className="flex items-center border-b px-3 pb-3">
															<Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
															<input
																placeholder="Search Firm Name..."
																value={searchTermFirmName}
																onChange={(e) =>
																	setSearchTermFirmName(e.target.value)
																}
																onKeyDown={(e) => e.stopPropagation()}
																className="flex h-10 w-full rounded-md border-0 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
															/>
														</div>
														{(options?.firms || [])
															.filter((firm) =>
																firm
																	.toLowerCase()
																	.includes(searchTermFirmName.toLowerCase()),
															)
															.map((firm, i) => (
																<SelectItem
																	className="cursor-pointer data-[disabled]:cursor-not-allowed"
																	key={i}
																	value={firm}
																>
																	{firm}
																</SelectItem>
															))}
													</SelectContent>
												</Select>
												<FormMessage className="text-xs text-red-600" />
											</FormItem>
										)}
									/>
									<FormField
										control={form.control}
										name="indenterName"
										render={({ field }) => (
											<FormItem>
												<FormLabel>
													Indenter Name
													<span className="text-destructive">*</span>
												</FormLabel>
												{indenterLoading ? (
													<div className="flex items-center h-10 px-3 border rounded-md text-sm text-muted-foreground gap-2">
														<svg
															className="animate-spin h-4 w-4 text-primary"
															xmlns="http://www.w3.org/2000/svg"
															fill="none"
															viewBox="0 0 24 24"
														>
															<circle
																className="opacity-25"
																cx="12"
																cy="12"
																r="10"
																stroke="currentColor"
																strokeWidth="4"
															/>
															<path
																className="opacity-75"
																fill="currentColor"
																d="M4 12a8 8 0 018-8v8H4z"
															/>
														</svg>
														Fetching indenters...
													</div>
												) : indenterOptions.length > 1 ? (
													// Multiple indenters → show dropdown
													<Select
														onValueChange={field.onChange}
														value={field.value}
													>
														<FormControl>
															<SelectTrigger className="w-full cursor-pointer disabled:cursor-not-allowed">
																<SelectValue placeholder="Select Indenter Name" />
															</SelectTrigger>
														</FormControl>
														<SelectContent>
															<div className="flex items-center border-b px-3 pb-3">
																<Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
																<input
																	placeholder="Search indenter..."
																	value={searchTermIndenter}
																	onChange={(e) =>
																		setSearchTermIndenter(e.target.value)
																	}
																	onKeyDown={(e) => e.stopPropagation()}
																	className="flex h-10 w-full rounded-md border-0 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
																/>
															</div>
															{indenterOptions
																.filter((name) =>
																	name
																		.toLowerCase()
																		.includes(searchTermIndenter.toLowerCase()),
																)
																.map((name, i) => (
																	<SelectItem
																		className="cursor-pointer data-[disabled]:cursor-not-allowed"
																		key={i}
																		value={name}
																	>
																		{name}
																	</SelectItem>
																))}
														</SelectContent>
													</Select>
												) : (
													// Single or no indenter → auto-filled read-only input
													<FormControl>
														<Input
															placeholder={
																indenterOptions.length === 0
																	? "Select a Firm Name first"
																	: "Indenter name (auto-filled)"
															}
															readOnly={indenterOptions.length === 1}
															{...field}
														/>
													</FormControl>
												)}
												<FormMessage className="text-xs text-red-600" />
											</FormItem>
										)}
									/>
									<FormField
										control={form.control}
										name="indentStatus"
										render={({ field }) => (
											<FormItem>
												<FormLabel>
													Indent Status
													<span className="text-destructive">*</span>
												</FormLabel>
												<Select
													onValueChange={field.onChange}
													value={field.value || ""}
												>
													<FormControl>
														<SelectTrigger className="w-full cursor-pointer disabled:cursor-not-allowed">
															<SelectValue placeholder="Select status" />
														</SelectTrigger>
													</FormControl>
													<SelectContent>
														<SelectItem
															className="cursor-pointer data-[disabled]:cursor-not-allowed"
															value="Critical"
														>
															Critical
														</SelectItem>
														<SelectItem
															className="cursor-pointer data-[disabled]:cursor-not-allowed"
															value="Non-Critical"
														>
															Non-Critical
														</SelectItem>
													</SelectContent>
												</Select>
												<FormMessage className="text-xs text-red-600" />
											</FormItem>
										)}
									/>
								</div>
							</div>
							<div className="space-y-3">
								<div className="flex justify-between items-center">
									<h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
										<Package className="size-4 text-blue-600" /> Product Details{" "}
										<span className="text-xs font-normal text-slate-500">
											({fields.length} items)
										</span>
									</h2>
									<div className="flex items-center gap-2 flex-wrap justify-end">
										{fields.length > 1 && (
											<Button
												type="button"
												variant="outline"
												className="h-9 border-blue-200 text-blue-700"
												onClick={() =>
													setCollapsedProducts(
														fields.every((f) => collapsedProducts[f.id])
															? {}
															: Object.fromEntries(
																	fields.map((f) => [f.id, true]),
																),
													)
												}
											>
												{fields.every((f) => collapsedProducts[f.id])
													? "Expand All"
													: "Collapse All"}
											</Button>
										)}
										<Button
											type="button"
											variant="outline"
											className="h-9 border-blue-200 bg-white text-blue-700 hover:bg-blue-50"
											onClick={() =>
												append({
													department: "",
													groupHead: "",
													groupMaster: "",
													productName: "",
													quantity: "" as any,
													minStockQty: 0,
													uom: "",
													areaOfUse: "",
													expectedRequirementDate: "",
													attachment: undefined,
													specifications: "",
												})
											}
										>
											<PlusCircle className="size-4 mr-1" /> Add Product
										</Button>
									</div>
								</div>

								{fields.map((field, index) => {
									const currentGroupHead = products[index]?.groupHead;
									const groupHeadOptions = options?.allGroupHeads || [];
									const productOptions =
										options?.products[currentGroupHead] || [];
									const selectedProductName = products[index]?.productName;
									const isCollapsed = !!collapsedProducts[field.id];
									const availableQty = selectedProductName
										? (availableQtyByProduct.get(
												stockProductKey(selectedProductName),
											) ?? 0)
										: null;

									return (
										<div
											key={field.id}
											className="min-w-0 flex flex-col gap-3 border border-blue-100 bg-white p-4 rounded-lg"
										>
											<div
												className={`flex items-center justify-between gap-2 ${isCollapsed ? "" : "border-b border-slate-100 pb-2"}`}
											>
												<button
													type="button"
													aria-expanded={!isCollapsed}
													aria-controls={`product-details-${field.id}`}
													onClick={() =>
														setCollapsedProducts((prev) => ({
															...prev,
															[field.id]: !prev[field.id],
														}))
													}
													className="flex min-w-0 flex-1 items-center gap-2 text-left rounded-md hover:bg-blue-50 p-1 focus-visible:outline-blue-500"
												>
													{isCollapsed ? (
														<ChevronRight className="size-4 shrink-0 text-blue-600" />
													) : (
														<ChevronDown className="size-4 shrink-0 text-blue-600" />
													)}
													<span className="text-sm font-semibold text-slate-800 shrink-0">
														Product {index + 1}
													</span>
													<span className="truncate text-xs text-slate-500">
														{selectedProductName || "Select product"}
														{products[index]?.quantity
															? ` · Qty: ${products[index].quantity} ${products[index]?.uom || ""}`
															: ""}
													</span>
												</button>
												<Button
													variant="outline"
													className="h-8 w-8 p-0 border-red-200 text-red-600 hover:bg-red-50"
													aria-label={`Remove product ${index + 1}`}
													type="button"
													onClick={() => fields.length > 1 && remove(index)}
													disabled={fields.length === 1}
												>
													<Trash className="size-4" />
												</Button>
											</div>
											<div
												id={`product-details-${field.id}`}
												className={isCollapsed ? "hidden" : "grid gap-3"}
											>
												<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
													<FormField
														control={form.control}
														name={`products.${index}.department`}
														render={({ field }) => (
															<FormItem>
																<FormLabel>
																	Category
																	<span className="text-destructive">*</span>
																</FormLabel>
																<Select
																	onValueChange={(val) => {
																		field.onChange(val);
																	}}
																	value={field.value}
																>
																	<FormControl>
																		<SelectTrigger className="w-full cursor-pointer disabled:cursor-not-allowed">
																			<SelectValue placeholder="Select Category" />
																		</SelectTrigger>
																	</FormControl>
																	<SelectContent>
																		<div className="flex items-center border-b px-3 pb-3">
																			<Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
																			<input
																				placeholder="Search locations..."
																				value={searchTerm}
																				onChange={(e) =>
																					setSearchTerm(e.target.value)
																				}
																				onKeyDown={(e) => e.stopPropagation()}
																				className="flex h-10 w-full rounded-md border-0 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
																			/>
																		</div>
																		{(options?.departments || [])
																			.filter((dep) =>
																				dep
																					.toLowerCase()
																					.includes(searchTerm.toLowerCase()),
																			)
																			.map((dep, i) => (
																				<SelectItem
																					className="cursor-pointer data-[disabled]:cursor-not-allowed"
																					key={i}
																					value={dep}
																				>
																					{dep}
																				</SelectItem>
																			))}
																	</SelectContent>
																</Select>
																<FormMessage className="text-xs text-red-600" />
															</FormItem>
														)}
													/>
													<FormField
														control={form.control}
														name={`products.${index}.groupMaster`}
														render={({ field }) => (
															<FormItem>
																<FormLabel>
																	Department
																	<span className="text-destructive">*</span>
																</FormLabel>
																<Select
																	onValueChange={(val) => {
																		field.onChange(val);
																	}}
																	value={field.value}
																>
																	<FormControl>
																		<SelectTrigger className="w-full cursor-pointer disabled:cursor-not-allowed">
																			<SelectValue placeholder="Select Department" />
																		</SelectTrigger>
																	</FormControl>
																	<SelectContent>
																		<div className="flex items-center border-b px-3 pb-3">
																			<Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
																			<input
																				placeholder="Search department..."
																				value={searchTermGroupMaster}
																				onChange={(e) =>
																					setSearchTermGroupMaster(
																						e.target.value,
																					)
																				}
																				onKeyDown={(e) => e.stopPropagation()}
																				className="flex h-10 w-full rounded-md border-0 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
																			/>
																		</div>
																		{(options?.groupMasters || [])
																			.filter((gm) =>
																				gm
																					.toLowerCase()
																					.includes(
																						searchTermGroupMaster.toLowerCase(),
																					),
																			)
																			.map((gm, i) => (
																				<SelectItem
																					className="cursor-pointer data-[disabled]:cursor-not-allowed"
																					key={i}
																					value={gm}
																				>
																					{gm}
																				</SelectItem>
																			))}
																	</SelectContent>
																</Select>
																<FormMessage className="text-xs text-red-600" />
															</FormItem>
														)}
													/>
													<FormField
														control={form.control}
														name={`products.${index}.groupHead`}
														render={({ field }) => (
															<FormItem>
																<FormLabel>
																	Group
																	<span className="text-destructive">*</span>
																</FormLabel>
																<Select
																	onValueChange={(val) => {
																		field.onChange(val);
																	}}
																	value={field.value}
																>
																	<FormControl>
																		<SelectTrigger className="w-full cursor-pointer disabled:cursor-not-allowed">
																			<SelectValue placeholder="Select Group" />
																		</SelectTrigger>
																	</FormControl>
																	<SelectContent>
																		<div className="flex items-center border-b px-3 pb-3">
																			<Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
																			<input
																				placeholder="Search groups..."
																				value={searchTermGroupHead}
																				onChange={(e) =>
																					setSearchTermGroupHead(e.target.value)
																				}
																				onKeyDown={(e) => e.stopPropagation()}
																				className="flex h-10 w-full rounded-md border-0 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
																			/>
																		</div>
																		{groupHeadOptions
																			.filter((gh) =>
																				gh
																					.toLowerCase()
																					.includes(
																						searchTermGroupHead.toLowerCase(),
																					),
																			)
																			.map((gh, i) => (
																				<SelectItem
																					className="cursor-pointer data-[disabled]:cursor-not-allowed"
																					key={i}
																					value={gh}
																				>
																					{gh}
																				</SelectItem>
																			))}
																	</SelectContent>
																</Select>
																<FormMessage className="text-xs text-red-600" />
															</FormItem>
														)}
													/>
													<FormField
														control={form.control}
														name={`products.${index}.areaOfUse`}
														render={({ field }) => (
															<FormItem>
																<FormLabel>
																	Area Of Use
																	<span className="text-destructive">*</span>
																</FormLabel>
																<Select
																	onValueChange={field.onChange}
																	value={field.value}
																>
																	<FormControl>
																		<SelectTrigger className="w-full cursor-pointer disabled:cursor-not-allowed">
																			<SelectValue placeholder="Select Area of Use" />
																		</SelectTrigger>
																	</FormControl>
																	<SelectContent>
																		<div className="flex items-center border-b px-3 pb-3">
																			<Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
																			<input
																				placeholder="Search Area of Use..."
																				value={searchTermAreaOfUse}
																				onChange={(e) =>
																					setSearchTermAreaOfUse(e.target.value)
																				}
																				onKeyDown={(e) => e.stopPropagation()}
																				className="flex h-10 w-full rounded-md border-0 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
																			/>
																		</div>
																		{(options?.areasOfUse || [])
																			.filter((area) =>
																				area
																					.toLowerCase()
																					.includes(
																						searchTermAreaOfUse.toLowerCase(),
																					),
																			)
																			.map((area, i) => (
																				<SelectItem
																					className="cursor-pointer data-[disabled]:cursor-not-allowed"
																					key={i}
																					value={area}
																				>
																					{area}
																				</SelectItem>
																			))}
																	</SelectContent>
																</Select>
																<FormMessage className="text-xs text-red-600" />
															</FormItem>
														)}
													/>
													<FormField
														control={form.control}
														name={`products.${index}.productName`}
														render={({ field }) => (
															<FormItem>
																<FormLabel>
																	Product Name
																	<span className="text-destructive">*</span>
																</FormLabel>
																<Select
																	onValueChange={field.onChange}
																	value={field.value}
																	disabled={!currentGroupHead}
																>
																	<FormControl>
																		<SelectTrigger className="w-full cursor-pointer disabled:cursor-not-allowed">
																			<SelectValue placeholder="Select product" />
																		</SelectTrigger>
																	</FormControl>
																	<SelectContent>
																		<div className="flex items-center border-b px-3 pb-3">
																			<Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
																			<input
																				placeholder="Search products..."
																				value={searchTermProductName}
																				onChange={(e) =>
																					setSearchTermProductName(
																						e.target.value,
																					)
																				}
																				onKeyDown={(e) => e.stopPropagation()}
																				className="flex h-10 w-full rounded-md border-0 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
																			/>
																		</div>
																		{productOptions
																			.filter((prod: string) =>
																				prod
																					.toLowerCase()
																					.includes(
																						searchTermProductName.toLowerCase(),
																					),
																			)
																			.map((prod: string, i: number) => (
																				<SelectItem
																					className="cursor-pointer data-[disabled]:cursor-not-allowed"
																					key={i}
																					value={prod}
																				>
																					{prod}
																				</SelectItem>
																			))}
																	</SelectContent>
																</Select>
																<FormMessage className="text-xs text-red-600" />
															</FormItem>
														)}
													/>
													<FormField
														control={form.control}
														name={`products.${index}.quantity`}
														render={({ field }) => (
															<FormItem>
																<FormLabel>
																	Quantity
																	<span className="text-destructive">*</span>
																</FormLabel>
																<FormControl>
																	<Input
																		type="number"
																		{...field}
																		disabled={!currentGroupHead}
																	/>
																</FormControl>
																<FormMessage className="text-xs text-red-600" />
															</FormItem>
														)}
													/>
													<FormField
														control={form.control}
														name={`products.${index}.minStockQty`}
														render={({ field }) => (
															<FormItem>
																<FormLabel>Current Stock Qty</FormLabel>
																<FormControl>
																	<Input
																		type="number"
																		{...field}
																		placeholder="Enter min stock qty"
																		disabled={!currentGroupHead}
																	/>
																</FormControl>
																<FormMessage className="text-xs text-red-600" />
															</FormItem>
														)}
													/>
													<FormField
														control={form.control}
														name={`products.${index}.uom`}
														render={({ field }) => (
															<FormItem>
																<FormLabel>
																	UOM
																	<span className="text-destructive">*</span>
																</FormLabel>
																<Select
																	onValueChange={field.onChange}
																	value={field.value}
																	disabled={!currentGroupHead}
																>
																	<FormControl>
																		<SelectTrigger className="w-full cursor-pointer disabled:cursor-not-allowed">
																			<SelectValue placeholder="Select UOM" />
																		</SelectTrigger>
																	</FormControl>
																	<SelectContent>
																		<div className="flex items-center border-b px-3 pb-3">
																			<Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
																			<input
																				placeholder="Search UOM..."
																				value={searchTermUOM}
																				onChange={(e) =>
																					setSearchTermUOM(e.target.value)
																				}
																				onKeyDown={(e) => e.stopPropagation()}
																				className="flex h-10 w-full rounded-md border-0 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
																			/>
																		</div>
																		{(options?.uoms || [])
																			.filter((uom) =>
																				uom
																					.toLowerCase()
																					.includes(
																						searchTermUOM.toLowerCase(),
																					),
																			)
																			.map((uom, i) => (
																				<SelectItem
																					className="cursor-pointer data-[disabled]:cursor-not-allowed"
																					key={i}
																					value={uom}
																				>
																					{uom}
																				</SelectItem>
																			))}
																	</SelectContent>
																</Select>
																<FormMessage className="text-xs text-red-600" />
															</FormItem>
														)}
													/>
													<FormField
														control={form.control}
														name={`products.${index}.expectedRequirementDate`}
														render={({ field }) => (
															<FormItem>
																<FormLabel>
																	Expected Requirement Date
																	<span className="text-destructive">*</span>
																</FormLabel>
																<FormControl>
																	<Input
																		type="date"
																		{...field}
																		disabled={!currentGroupHead}
																	/>
																</FormControl>
																<FormMessage className="text-xs text-red-600" />
															</FormItem>
														)}
													/>
												</div>

												<div className="flex items-center gap-3 rounded-md border border-blue-100 bg-[var(--theme-wash,#F4F8FD)] p-3">
													<Warehouse className="size-5 text-blue-600" />
													<div className="min-w-0 flex-1">
														<p className="text-xs text-slate-500">
															Available Inventory Stock
														</p>
														<p className="truncate text-sm font-medium text-slate-800">
															{selectedProductName ||
																"Select a product to view stock"}
														</p>
													</div>
													<strong className="text-xl text-blue-700">
														{availableQty === null || !stockReady
															? "—"
															: availableQty}
													</strong>
												</div>
												<div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
													<FormField
														control={form.control}
														name={`products.${index}.attachment`}
														render={({ field }) => (
															<FormItem className="flex min-w-0 flex-col justify-start gap-2 space-y-0">
																<FormLabel className="flex h-5 items-center leading-5">
																	Attachment
																</FormLabel>
																<label className="relative flex h-[102px] w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-blue-200 bg-[var(--theme-wash,#F4F8FB)] px-3 text-center transition-colors hover:bg-blue-50 focus-within:ring-2 focus-within:ring-blue-400">
																	<FormControl>
																		<input
																			type="file"
																			className="sr-only"
																			name={field.name}
																			ref={field.ref}
																			onBlur={field.onBlur}
																			aria-label="Choose attachment"
																			onChange={(e) => {
																				if (e.target.files?.[0])
																					field.onChange(e.target.files[0]);
																				e.target.value = "";
																			}}
																		/>
																	</FormControl>
																	<UploadCloud
																		className="h-6 w-6 text-blue-600"
																		aria-hidden="true"
																	/>
																	<span className="max-w-full truncate text-sm text-blue-700">
																		{field.value?.name || "Choose attachment"}
																	</span>
																	<span className="text-sm text-slate-500">
																		{field.value
																			? "Click to replace"
																			: "Optional"}
																	</span>
																</label>
																<FormMessage className="text-xs text-red-600" />
															</FormItem>
														)}
													/>
													<FormField
														control={form.control}
														name={`products.${index}.specifications`}
														render={({ field }) => (
															<FormItem className="flex w-full min-w-0 flex-col justify-start gap-2 space-y-0">
																<FormLabel className="flex h-5 items-center leading-5">
																	Specifications
																</FormLabel>
																<FormControl>
																	<Textarea
																		placeholder="Enter material specifications..."
																		className="h-[102px] min-h-[102px] resize-none rounded-lg border-slate-200 bg-white px-3 py-2 text-sm"
																		{...field}
																	/>
																</FormControl>
																<FormMessage className="text-xs text-red-600" />
															</FormItem>
														)}
													/>
												</div>
											</div>
										</div>
									);
								})}
							</div>

							<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-100 bg-white p-3">
								<div>
									<p className="text-sm font-medium text-slate-800">
										{fields.length} product(s) added
									</p>
									<p className="text-xs text-slate-500">
										Complete all required fields before submitting
									</p>
								</div>
								<Button
									className="h-9 bg-blue-600 hover:bg-blue-700 text-white"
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
									<CheckCircle2 className="size-4 mr-1" /> Create Indent
								</Button>
							</div>
						</form>
					</Form>
				</TabsContent>

				<TabsContent
					value="history"
					className="mt-1 rounded-lg border border-blue-100 bg-white"
				>
					<DataTable
						data={filteredHistory}
						totalRecords={historyData.length}
						visibleRows={7}
						compact
						columns={historyColumns}
						dataLoading={historyLoading}
					/>
				</TabsContent>
			</Tabs>
		</div>
	);
};
