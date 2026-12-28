import { closeOnBackdropClick } from "../utils/modal";
import React, { useState, useMemo } from "react";
import { PaginatedTable } from "../components/PaginatedTable";
import { MaterialReceiptRecord, DeliveryRecord } from "../types";
import { StatusPill } from "../components/StatusPill";
import {
	Scale,
	Plus,
	AlertTriangle,
	CheckCircle2,
	FileText,
	Image as ImageIcon,
	X,
	Search,
	Truck,
	Upload,
} from "lucide-react";
import { formatDateStr, formatQuantity } from "../utils/slaCalculator";

interface MaterialReceiptPageProps {
	receipts: MaterialReceiptRecord[];
	deliveries: DeliveryRecord[];
	searchTerm: string;
	onLogReceipt: (data: any) => Promise<void>;
	onUploadFile: (file: File) => Promise<{ success: boolean; fileUrl: string }>;
}

export const MaterialReceiptPage: React.FC<MaterialReceiptPageProps> = ({
	receipts,
	deliveries,
	searchTerm,
	onLogReceipt,
	onUploadFile,
}) => {
	// Active Tab: 'pending' = Incoming Lifts To Receive, 'history' = Received Register
	const [activeTab, setActiveTab] = useState<"pending" | "history">(
		(window as any).initialTab("pending"),
	);

	const [showModal, setShowModal] = useState(false);
	const [selectedLiftNo, setSelectedLiftNo] = useState<string>("");
	const [localSearch, setLocalSearch] = useState("");
	const [conditionFilter, setConditionFilter] = useState<
		"All" | "Good" | "Fair" | "Damaged"
	>("All");

	// Fast delivery lookup map
	const deliveryMap = useMemo(() => {
		const map = new Map<string, DeliveryRecord>();
		(deliveries || []).forEach((d) => {
			if (d.liftNumber) {
				map.set(d.liftNumber.trim(), d);
			}
		});
		return map;
	}, [deliveries]);

	// Set of lift numbers that have already been received
	const receivedLiftNumbers = useMemo(() => {
		const set = new Set<string>();
		(receipts || []).forEach((r) => {
			const ln = String(r.liftNumber || "").trim();
			if (ln) set.add(ln.toLowerCase());
		});
		return set;
	}, [receipts]);

	// Pending incoming lifts: in deliveries but not yet in receipts
	const pendingLifts = useMemo(() => {
		return (deliveries || []).filter((d) => {
			const cleanLift = String(d.liftNumber || "").trim();
			if (!cleanLift) return false;
			return !receivedLiftNumbers.has(cleanLift.toLowerCase());
		});
	}, [deliveries, receivedLiftNumbers]);

	const selectedDelivery = useMemo(() => {
		if (!selectedLiftNo) return null;
		return deliveryMap.get(selectedLiftNo.trim()) || null;
	}, [selectedLiftNo, deliveryMap]);

	const [formData, setFormData] = useState({
		grossWt: "",
		tareWt: "",
		weighbridgeSlip: "",
		materialCondition: "Good",
		shortageResponsibility: "vendor",
		remarks: "",
	});

	const [isSubmitting, setIsSubmitting] = useState(false);
	const [isUploadingSlip, setIsUploadingSlip] = useState(false);
	const [weightSlipCopy, setWeightSlipCopy] = useState("");
	const [weightSlipFileName, setWeightSlipFileName] = useState("");
	const [errorMsg, setErrorMsg] = useState<string | null>(null);

	// Open modal pre-selected for a specific incoming lift
	const handleOpenModalForLift = (delivery: DeliveryRecord) => {
		setSelectedLiftNo(delivery.liftNumber);
		setFormData({
			grossWt: "",
			tareWt: "",
			weighbridgeSlip: "",
			materialCondition: "Good",
			shortageResponsibility: "vendor",
			remarks: "",
		});
		setWeightSlipCopy("");
		setWeightSlipFileName("");
		setErrorMsg(null);
		setShowModal(true);
	};

	const handleWeightSlipUpload = async (
		event: React.ChangeEvent<HTMLInputElement>,
	) => {
		const file = event.target.files?.[0];
		if (!file) return;
		if (file.size > 15 * 1024 * 1024) {
			setErrorMsg("Weight slip copy maximum 15 MB honi chahiye.");
			event.target.value = "";
			return;
		}

		setIsUploadingSlip(true);
		setErrorMsg(null);
		try {
			const result = await onUploadFile(file);
			if (!result.success || !result.fileUrl)
				throw new Error("Drive link was not returned");
			setWeightSlipCopy(result.fileUrl);
			setWeightSlipFileName(file.name);
		} catch (error: any) {
			setWeightSlipCopy("");
			setWeightSlipFileName("");
			setErrorMsg(`Weight slip upload failed: ${error.message}`);
		} finally {
			setIsUploadingSlip(false);
			event.target.value = "";
		}
	};

	const gross = parseFloat(formData.grossWt) || 0;
	const tare = parseFloat(formData.tareWt) || 0;
	const netWt = Math.max(0, Number((gross - tare).toFixed(2)));
	const billedQty = selectedDelivery ? selectedDelivery.qty : 0;
	const difference = Number((netWt - billedQty).toFixed(2));

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!selectedLiftNo) {
			setErrorMsg("Please select an incoming lift to receive.");
			return;
		}
		if (netWt <= 0) {
			setErrorMsg(
				"Gross weight must exceed tare weight to calculate net weight.",
			);
			return;
		}
		if (!formData.weighbridgeSlip.trim()) {
			setErrorMsg("Weighbridge Slip Number is required.");
			return;
		}

		setIsSubmitting(true);
		setErrorMsg(null);

		try {
			await onLogReceipt({
				liftNumber: selectedLiftNo,
				poNumber: selectedDelivery?.poNumber || "",
				billNumber: selectedDelivery?.billNo || "",
				partyName: selectedDelivery?.partyName || "",
				productName: selectedDelivery?.productName || "",
				dateOfReceiving: new Date().toISOString().split("T")[0],
				totalBillQuantity: billedQty,
				actualQuantity: netWt,
				physicalCondition: formData.materialCondition,
				shortageResponsibility: formData.shortageResponsibility,
				moisture: "0.2%",
				qtyDifferenceStatus:
					difference < 0 ? "Shortage" : difference > 0 ? "Excess" : "Normal",
				differenceQty: difference,
				imageOfWeightSlip: weightSlipCopy,
				weightSlipCopy,
				weighbridgeSlip: formData.weighbridgeSlip.trim(),
				grossWt: gross,
				tareWt: tare,
				netWt: netWt,
				materialCondition: formData.materialCondition,
				remarks: formData.remarks.trim(),
			});
			setShowModal(false);
		} catch (err: any) {
			setErrorMsg(err.message || "Failed to record weighbridge entry");
		} finally {
			setIsSubmitting(false);
		}
	};

	const effectiveSearch = (localSearch || searchTerm || "")
		.toLowerCase()
		.trim();

	// Filtered Pending Lifts
	const filteredPendingLifts = useMemo(() => {
		if (!effectiveSearch) return pendingLifts;
		return pendingLifts.filter((d) => {
			return (
				(d.liftNumber || "").toLowerCase().includes(effectiveSearch) ||
				(d.poNumber || "").toLowerCase().includes(effectiveSearch) ||
				(d.partyName || "").toLowerCase().includes(effectiveSearch) ||
				(d.productName || "").toLowerCase().includes(effectiveSearch) ||
				(d.truckNo || "").toLowerCase().includes(effectiveSearch) ||
				(d.driverNo || "").toLowerCase().includes(effectiveSearch) ||
				(d.transporterName || "").toLowerCase().includes(effectiveSearch) ||
				(d.billNo || "").toLowerCase().includes(effectiveSearch) ||
				(d.areaLifting || "").toLowerCase().includes(effectiveSearch)
			);
		});
	}, [pendingLifts, effectiveSearch]);

	// Filtered Received Records
	const filteredReceipts = useMemo(() => {
		return receipts.filter((item) => {
			const cond = item.physicalCondition || item.materialCondition || "Good";
			if (
				conditionFilter !== "All" &&
				cond.toLowerCase() !== conditionFilter.toLowerCase()
			) {
				return false;
			}
			if (!effectiveSearch) return true;
			const slip = item.imageOfWeightSlip || item.weighbridgeSlip || "";
			return (
				(item.liftNumber || "").toLowerCase().includes(effectiveSearch) ||
				(item.poNumber || "").toLowerCase().includes(effectiveSearch) ||
				(item.partyName || "").toLowerCase().includes(effectiveSearch) ||
				(item.productName || "").toLowerCase().includes(effectiveSearch) ||
				slip.toLowerCase().includes(effectiveSearch) ||
				cond.toLowerCase().includes(effectiveSearch) ||
				(item.remarks || "").toLowerCase().includes(effectiveSearch)
			);
		});
	}, [receipts, conditionFilter, effectiveSearch]);

	const formatReceiptQuantity = (v: Parameters<typeof formatQuantity>[0]) =>
		String(formatQuantity(v)).replace(/(?:\s*MT)+\s*$/i, "");
	const pill = (active: boolean) =>
		`h-full min-w-0 truncate rounded-full px-2.5 whitespace-nowrap text-xs ${active ? "bg-white text-slate-900 shadow-sm font-semibold" : "text-slate-600 hover:text-slate-900"}`;
	const conditions = ["All", "Good", "Fair", "Damaged"] as const;
	const conditionCount = (c: typeof conditionFilter) =>
		c === "All"
			? receipts.length
			: receipts.filter(
					(r) =>
						(
							r.physicalCondition ||
							r.materialCondition ||
							"Good"
						).toLowerCase() === c.toLowerCase(),
				).length;
	const tabs = [
		{
			key: "pending" as const,
			label: `Lifts To Receive (${pendingLifts.length})`,
		},
		{
			key: "history" as const,
			label: `Received Register (${receipts.length})`,
		},
	].filter((t) => (window as any).allowedTab(t.key));
	return (
		<div data-workspace-tab={activeTab}
			className="h-full min-w-0 flex flex-col bg-white p-3 gap-3 overflow-y-auto"
			style={{ fontFamily: "Calibri, Arial, sans-serif" }}
		>
			<style>{`
        .receipt-toolbar { container-type: inline-size; }
        .receipt-table-scroll table { width: max-content !important; min-width: max-content !important; max-width: none !important; table-layout: auto !important; }
        .receipt-table-scroll table th, .receipt-table-scroll table td { white-space: nowrap !important; overflow-wrap: normal !important; word-break: normal !important; }
        .receipt-table-scroll table td span, .receipt-table-scroll table td a, .receipt-table-scroll table td button { white-space: nowrap !important; }
        .receipt-filter-select, .receipt-tab-select { display: none; }
        @container (max-width: 850px) { .receipt-filter-pills { display: none !important; } .receipt-filter-select { display: block; } }
        @container (max-width: 470px) { .receipt-tab-pills { display: none !important; } .receipt-tab-select { display: block; } }
      `}</style>
			<div className="flex items-center gap-2 shrink-0">
				<div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-700">
					<Scale className="w-4 h-4" />
				</div>
				<h1 className="text-lg font-semibold text-slate-800">
					Plant Weighbridge & Material Receipt
				</h1>
			</div>
			<div className="bg-white rounded-xl border border-slate-200 flex flex-col flex-none h-auto min-w-0 overflow-hidden">
				<div className="receipt-toolbar p-2 border-b border-slate-200 shrink-0">
					<div className="flex items-center gap-2 min-w-0 w-full">
						<div className="relative flex-1 min-w-0 max-w-[420px]">
							<Search className="w-4 h-4 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
							<input
								aria-label="Search records"
								value={localSearch}
								onChange={(e) => setLocalSearch(e.target.value)}
								placeholder="Search records..."
								className="h-[34px] w-full min-w-0 pl-7 pr-1 rounded-lg border border-slate-200 text-xs outline-none focus:border-blue-500"
							/>
						</div>
						<div className="flex-auto min-w-0" />
						{activeTab === "history" && (
							<>
								<div className="receipt-filter-pills flex shrink-0 h-[34px] gap-0.5 p-0.5 rounded-xl bg-[#edf2f7] border border-slate-200">
									{conditions.map((c) => (
										<button
											key={c}
											type="button"
											onClick={() => setConditionFilter(c)}
											className={pill(conditionFilter === c)}
										>
											{c} ({conditionCount(c)})
										</button>
									))}
								</div>
								<select
									aria-label="Condition filter"
									value={conditionFilter}
									onChange={(e) =>
										setConditionFilter(e.target.value as typeof conditionFilter)
									}
									className="receipt-filter-select h-[34px] min-w-0 max-w-[35%] rounded-lg border border-slate-200 bg-slate-50 text-xs"
								>
									{conditions.map((c) => (
										<option key={c} value={c}>
											{c} ({conditionCount(c)})
										</option>
									))}
								</select>
							</>
						)}
						<div className="receipt-tab-pills flex shrink-0 h-[34px] gap-0.5 p-0.5 rounded-xl bg-[#edf2f7] border border-slate-200">
							{tabs.map((t) => (
								<button
									key={t.key}
									type="button"
									onClick={() => setActiveTab(t.key)}
									className={pill(activeTab === t.key)}
								>
									{t.label}
								</button>
							))}
						</div>
						<select
							aria-label="Receipt register"
							value={activeTab}
							onChange={(e) => setActiveTab(e.target.value as typeof activeTab)}
							className="receipt-tab-select h-[34px] min-w-0 max-w-[48%] rounded-lg border border-slate-200 bg-slate-50 text-xs"
						>
							{tabs.map((t) => (
								<option key={t.key} value={t.key}>
									{t.label}
								</option>
							))}
						</select>
					</div>
				</div>
				{/* TAB 1: PENDING INCOMING LIFTS (With Create Receipt Action Button in each entry) */}
				{activeTab === "pending" && (
					<div className="receipt-table-scroll overflow-x-auto overflow-y-auto flex-none h-auto min-w-0 max-w-full">
						<PaginatedTable
							paginationKey={JSON.stringify([
								activeTab,
								effectiveSearch,
								conditionFilter,
							])}
							className="receipt-data-table border-collapse text-left text-xs"
						>
							<thead className="sticky top-0 bg-[#edf2f7] z-20 shadow-xs border-b border-slate-300">
								<tr>
									<th className="bg-[#edf2f7] border-r border-slate-200 px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Action
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Lift Number
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										PO Reference
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Supplier Name
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Raw Material
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Truck Number
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap text-right">
										Billed Qty
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Transporter
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Driver Contact
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Bill / Challan No
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Dispatch Date
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap text-center">
										Transit Status
									</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100 text-slate-600">
								{filteredPendingLifts.length === 0 ? (
									<tr>
										<td colSpan={12} className="text-center py-16">
											<div className="flex flex-col items-center justify-center space-y-2">
												<Truck className="w-10 h-10 text-slate-300" />
												<p className="text-sm font-semibold text-slate-700">
													No Incoming Lifts Pending Receipt
												</p>
												<p className="text-xs text-slate-400">
													All dispatched material lifts have been weighed and
													recorded in Material Receipt.
												</p>
											</div>
										</td>
									</tr>
								) : (
									filteredPendingLifts.map((item) => (
										<tr
											key={item.liftNumber}
											className="hover:bg-slate-50/80 transition-colors group"
										>
											{/* Action Column: "Create Receipt" Option on each entry */}
											<td className="bg-white group-hover:bg-slate-50 border-r border-slate-200 px-2.5 py-1.5 whitespace-nowrap">
												<button
													type="button"
													onClick={() => handleOpenModalForLift(item)}
													className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-lg text-xs font-semibold shadow-xs hover:shadow transition-all cursor-pointer"
													title={`Record Weighbridge Receipt for Lift ${item.liftNumber}`}
												>
													<Plus className="w-3.5 h-3.5" />
													<span>Create Receipt</span>
												</button>
											</td>

											<td className="px-2.5 py-1.5 tabular-nums font-bold text-blue-700 whitespace-nowrap">
												{item.liftNumber}
											</td>

											<td className="px-2.5 py-1.5 tabular-nums font-medium text-slate-700 whitespace-nowrap">
												{item.poNumber || "-"}
											</td>

											<td className="px-2.5 py-1.5 font-medium text-slate-900 whitespace-nowrap">
												{item.partyName || "-"}
											</td>

											<td className="px-2.5 py-1.5 font-semibold text-slate-800 whitespace-nowrap">
												{item.productName || "-"}
											</td>

											<td className="px-2.5 py-1.5 tabular-nums text-slate-700 whitespace-nowrap">
												{item.truckNo || "-"}
											</td>

											<td className="px-2.5 py-1.5 tabular-nums text-right font-bold text-slate-900 whitespace-nowrap">
												{formatReceiptQuantity(item.qty)} MT
											</td>

											<td className="px-2.5 py-1.5 text-slate-600 whitespace-nowrap">
												{item.transporterName || "-"}
											</td>

											<td className="px-2.5 py-1.5 tabular-nums text-slate-500 whitespace-nowrap">
												{item.driverNo || "-"}
											</td>

											<td className="px-2.5 py-1.5 tabular-nums text-slate-700 whitespace-nowrap">
												{item.billNo || "-"}
											</td>

											<td className="px-2.5 py-1.5 tabular-nums text-slate-500 whitespace-nowrap">
												{formatDateStr(item.timestamp)}
											</td>

											<td className="px-2.5 py-1.5 whitespace-nowrap">
												<span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
													{item.status2 || "In Transit"}
												</span>
											</td>
										</tr>
									))
								)}
							</tbody>
						</PaginatedTable>
					</div>
				)}

				{/* TAB 2: RECEIVED REGISTER (Historical Recorded Receipts) */}
				{activeTab === "history" && (
					<div className="receipt-table-scroll overflow-x-auto overflow-y-auto flex-none h-auto min-w-0 max-w-full">
						<PaginatedTable
							paginationKey={JSON.stringify([
								activeTab,
								effectiveSearch,
								conditionFilter,
							])}
							className="receipt-data-table border-collapse text-left text-xs"
						>
							<thead className="sticky top-0 bg-[#edf2f7] z-20 shadow-xs border-b border-slate-300">
								<tr>
									<th className="bg-[#edf2f7] border-r border-slate-200 px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Weighbridge Slip
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Date & Time
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Lift Number
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										PO Reference
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Supplier Name
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Raw Material
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Truck Number
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap text-right">
										Gross Wt (MT)
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap text-right">
										Tare Wt (MT)
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap text-right font-bold">
										Factory Net Wt
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap text-right">
										Billed Qty
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap text-right">
										Shortage / Diff
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap text-center">
										Condition
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Inspector Remarks
									</th>
									<th className="px-2.5 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap text-center">
										Status
									</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100 text-slate-600">
								{filteredReceipts.length === 0 ? (
									<tr>
										<td colSpan={15} className="text-center py-16">
											<div className="flex flex-col items-center justify-center space-y-2">
												<FileText className="w-10 h-10 text-slate-300" />
												<p className="text-sm font-semibold text-slate-700">
													No Weighbridge Receipts Found
												</p>
												<p className="text-xs text-slate-400">
													Incoming truck receipts will appear here after being
													recorded.
												</p>
											</div>
										</td>
									</tr>
								) : (
									filteredReceipts.map((item, idx) => {
										const linkedDelivery = deliveryMap.get(
											String(item.liftNumber || "").trim(),
										);
										const slip = item.weighbridgeSlip || "-";
										const slipCopy = item.imageOfWeightSlip || "";
										const actualNet = Number(
											item.actualQuantity || item.netWt || 0,
										);
										const billed = Number(
											item.totalBillQuantity || linkedDelivery?.qty || 0,
										);
										const diff = Number(
											item.differenceQty !== undefined
												? item.differenceQty
												: actualNet - billed,
										);
										const isShortage = diff < -0.1;
										const condition =
											item.physicalCondition ||
											item.materialCondition ||
											"Good";
										const isBadCondition =
											condition.toLowerCase().includes("bad") ||
											condition.toLowerCase().includes("contam") ||
											condition.toLowerCase().includes("wet");

										return (
											<tr
												key={idx}
												className="hover:bg-slate-50/80 transition-colors"
											>
												<td className="bg-white group-hover:bg-slate-50 border-r border-slate-200 px-2.5 py-1.5 tabular-nums font-bold text-blue-700 whitespace-nowrap">
													<span>{slip}</span>
													{/^https?:\/\//i.test(slipCopy) && (
														<a
															href={slipCopy}
															target="_blank"
															rel="noreferrer"
															className="ml-2 inline-block text-[10px] font-bold text-emerald-700 underline underline-offset-2"
														>
															View Copy
														</a>
													)}
												</td>
												<td className="px-2.5 py-1.5 tabular-nums text-slate-500 whitespace-nowrap">
													{formatDateStr(
														item.timestamp || item.dateOfReceiving,
													)}
												</td>
												<td className="px-2.5 py-1.5 tabular-nums font-bold text-slate-800 whitespace-nowrap">
													{item.liftNumber}
												</td>
												<td className="px-2.5 py-1.5 tabular-nums text-slate-600 whitespace-nowrap">
													{item.poNumber || linkedDelivery?.poNumber || "-"}
												</td>
												<td className="px-2.5 py-1.5 font-medium text-slate-800 whitespace-nowrap">
													{item.partyName || linkedDelivery?.partyName || "-"}
												</td>
												<td className="px-2.5 py-1.5 font-semibold text-slate-700 whitespace-nowrap">
													{item.productName ||
														linkedDelivery?.productName ||
														"-"}
												</td>
												<td className="px-2.5 py-1.5 tabular-nums text-slate-600 whitespace-nowrap">
													{linkedDelivery?.truckNo || "-"}
												</td>
												<td className="px-2.5 py-1.5 tabular-nums text-right text-slate-500 whitespace-nowrap">
													{item.grossWt
														? `${formatReceiptQuantity(item.grossWt)} MT`
														: "-"}
												</td>
												<td className="px-2.5 py-1.5 tabular-nums text-right text-slate-500 whitespace-nowrap">
													{item.tareWt
														? `${formatReceiptQuantity(item.tareWt)} MT`
														: "-"}
												</td>
												<td className="px-2.5 py-1.5 tabular-nums text-right font-bold text-slate-900 whitespace-nowrap">
													{formatReceiptQuantity(actualNet)} MT
												</td>
												<td className="px-2.5 py-1.5 tabular-nums text-right text-slate-600 whitespace-nowrap">
													{formatReceiptQuantity(billed)} MT
												</td>
												<td
													className={`px-2.5 py-1.5 tabular-nums text-right font-bold whitespace-nowrap ${
														isShortage ? "text-rose-700" : "text-emerald-700"
													}`}
												>
													{diff > 0 ? `+${diff.toFixed(2)}` : diff.toFixed(2)}{" "}
													MT
												</td>
												<td className="px-2.5 py-1.5 whitespace-nowrap text-center">
													<span
														className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
															isBadCondition
																? "bg-rose-50 text-rose-700 border-rose-200 font-bold"
																: "bg-emerald-50 text-emerald-700 border-emerald-200"
														}`}
													>
														{condition}
													</span>
												</td>
												<td className="px-2.5 py-1.5 text-xs text-slate-600 max-w-sm truncate">
													{item.remarks || "-"}
												</td>
												<td className="px-2.5 py-1.5 whitespace-nowrap text-center">
													<StatusPill
														status={
															isBadCondition || isShortage
																? "Review Required"
																: "Received"
														}
													/>
												</td>
											</tr>
										);
									})
								)}
							</tbody>
						</PaginatedTable>
					</div>
				)}
			</div>

			{/* Record Weighbridge Entry Modal */}
			{showModal && (
				<div
					onClick={(event) =>
						closeOnBackdropClick(event, () => setShowModal(false))
					}
					className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-2 backdrop-blur-xs animate-in fade-in sm:p-4"
				>
					<div className="flex max-h-[calc(100dvh-1rem)] w-full max-w-[960px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:max-h-[calc(100dvh-2rem)]">
						<div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 pb-3 pt-4 sm:px-5 sm:pt-4">
							<div className="flex items-center gap-2.5">
								<div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-sm shadow-blue-200">
									<Scale className="w-4 h-4" />
								</div>
								<div>
									<h3 className="text-base font-bold text-slate-800">
										Log Weighbridge Material Receipt
									</h3>
									<p className="text-xs text-slate-500">
										Calculate gross-to-tare net weight and shortage variance for
										arriving truck
									</p>
								</div>
							</div>
							<button
								type="button"
								onClick={() => setShowModal(false)}
								className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer transition-colors"
							>
								<X className="w-5 h-5" />
							</button>
						</div>

						{errorMsg && (
							<div className="mx-4 mt-3 flex shrink-0 items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 sm:mx-6">
								<AlertTriangle className="w-4 h-4 shrink-0" />
								<span>{errorMsg}</span>
							</div>
						)}

						<form
							onSubmit={handleSubmit}
							className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 text-xs sm:px-5"
						>
							{/* Lift Selector & Slip Number */}
							<div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
								<div>
									<label className="block text-xs font-semibold text-slate-700 mb-1.5">
										Select Arrived Lift
									</label>
									<select
										value={selectedLiftNo}
										onChange={(e) => setSelectedLiftNo(e.target.value)}
										className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800 tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
									>
										<option value="">-- Select Incoming Lift --</option>
										{pendingLifts.length > 0 && (
											<optgroup label="Pending Lifts (Waiting for Receipt)">
												{pendingLifts.map((d) => (
													<option key={d.liftNumber} value={d.liftNumber}>
														{d.liftNumber} — {d.productName} (
														{d.truckNo || "No Truck No"})
													</option>
												))}
											</optgroup>
										)}
										{deliveries.filter(
											(d) =>
												!pendingLifts.some(
													(p) => p.liftNumber === d.liftNumber,
												),
										).length > 0 && (
											<optgroup label="Other Lifts">
												{deliveries
													.filter(
														(d) =>
															!pendingLifts.some(
																(p) => p.liftNumber === d.liftNumber,
															),
													)
													.map((d) => (
														<option key={d.liftNumber} value={d.liftNumber}>
															{d.liftNumber} — {d.productName} (
															{d.truckNo || "No Truck No"})
														</option>
													))}
											</optgroup>
										)}
									</select>
								</div>
								<div>
									<label className="block text-xs font-semibold text-slate-700 mb-1.5">
										Weighbridge Slip No. *
									</label>
									<input
										type="text"
										required
										placeholder="WB-9921"
										value={formData.weighbridgeSlip}
										onChange={(e) =>
											setFormData({
												...formData,
												weighbridgeSlip: e.target.value,
											})
										}
										className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg tabular-nums text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
									/>
								</div>
							</div>

							{/* Selected Lift Information Summary Box */}
							{selectedDelivery ? (
								<div className="bg-blue-50/70 border border-blue-100 rounded-xl p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
									<div>
										<span className="text-[10px] text-slate-400 uppercase font-semibold block">
											PO Ref
										</span>
										<span className="tabular-nums font-bold text-slate-800">
											{selectedDelivery.poNumber || "-"}
										</span>
									</div>
									<div>
										<span className="text-[10px] text-slate-400 uppercase font-semibold block">
											Supplier
										</span>
										<span className="font-medium text-slate-800 truncate block">
											{selectedDelivery.partyName || "-"}
										</span>
									</div>
									<div>
										<span className="text-[10px] text-slate-400 uppercase font-semibold block">
											Product
										</span>
										<span className="font-semibold text-blue-700 truncate block">
											{selectedDelivery.productName || "-"}
										</span>
									</div>
									<div>
										<span className="text-[10px] text-slate-400 uppercase font-semibold block">
											Truck / Driver
										</span>
										<span className="tabular-nums font-medium text-slate-800 block truncate">
											{selectedDelivery.truckNo || "-"}
										</span>
									</div>
								</div>
							) : (
								<div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500 text-center font-medium">
									Select an arriving lift above to view vehicle & PO details
								</div>
							)}

							<div className="grid grid-cols-1 md:grid-cols-[3fr_2fr] items-stretch gap-3">
								<div className="min-w-0 flex flex-col gap-2">
									<div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-slate-200 p-3">
										<div>
											<label className="block text-xs font-semibold text-slate-700 mb-1">
												Loaded Truck Gross Wt (MT) *
											</label>
											<input
												type="number"
												step="0.01"
												required
												placeholder="0.00"
												value={formData.grossWt}
												onChange={(e) =>
													setFormData({ ...formData, grossWt: e.target.value })
												}
												className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg tabular-nums text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:bg-white transition-all"
											/>
										</div>
										<div>
											<label className="block text-xs font-semibold text-slate-700 mb-1">
												Empty Truck Tare Wt (MT) *
											</label>
											<input
												type="number"
												step="0.01"
												required
												placeholder="0.00"
												value={formData.tareWt}
												onChange={(e) =>
													setFormData({ ...formData, tareWt: e.target.value })
												}
												className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg tabular-nums text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:bg-white transition-all"
											/>
										</div>
									</div>
									<div className="flex-1 rounded-lg border border-slate-200 p-3 space-y-3">
										<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
											<label className="block text-xs font-medium text-slate-600">
												Shortage Responsibility
												<select
													value={formData.shortageResponsibility}
													onChange={(event) =>
														setFormData({
															...formData,
															shortageResponsibility: event.target.value,
														})
													}
													className="mt-1 w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
												>
													<option value="vendor">
														Vendor (0.05 MT shortage tolerance)
													</option>
													<option value="transporter">
														Transporter (0.10 MT shortage tolerance)
													</option>
												</select>
											</label>
											<div>
												<label className="block text-xs font-medium text-slate-600 mb-1">
													Material Physical Condition
												</label>
												<select
													value={formData.materialCondition}
													onChange={(e) =>
														setFormData({
															...formData,
															materialCondition: e.target.value,
														})
													}
													className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:bg-white transition-all"
												>
													<option value="Good">Good (Dry, Pure, Intact)</option>
													<option value="Acceptable">
														Acceptable (Minor Lumps)
													</option>
													<option value="Bad">
														Bad (Visible Contamination)
													</option>
													<option value="Wet">Wet / Rain Soaked</option>
												</select>
											</div>
										</div>
										<div>
											<label className="block text-xs font-medium text-slate-600 mb-1">
												Inspector Remarks / Unloading Bay
											</label>
											<textarea
												rows={3}
												placeholder="Bay 2, sampled by QC"
												value={formData.remarks}
												onChange={(e) =>
													setFormData({ ...formData, remarks: e.target.value })
												}
												className="block w-full min-h-[80px] h-[80px] max-h-[200px] resize-y px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:bg-white transition-all"
											/>
										</div>
									</div>
								</div>
								<div className="min-w-0 flex flex-col gap-2">
									<div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
										<div className="flex flex-1 flex-col justify-center gap-3 p-3">
											<div className="flex items-center justify-between gap-2">
												<span className="text-slate-500">Billed Qty:</span>
												<span className="font-semibold tabular-nums text-sm">
													{billedQty.toFixed(2)} MT
												</span>
											</div>
											<div className="border-t border-slate-200" />
											<div className="flex items-center justify-between gap-2">
												<span className="font-medium text-slate-700">
													Factory Net Wt:
												</span>
												<span className="font-bold tabular-nums text-lg text-blue-700">
													{netWt.toFixed(2)} MT
												</span>
											</div>
										</div>
										{selectedDelivery && (
											<div
												className={`flex items-center justify-between gap-2 px-3 py-2 ${difference < -0.1 ? "bg-rose-50 text-rose-700" : difference > 0.1 ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}
											>
												<span className="font-medium">
													Shortage / Variance:
												</span>
												<span className="font-bold tabular-nums">
													{difference > 0 ? "+" : ""}
													{difference.toFixed(2)} MT
												</span>
											</div>
										)}
									</div>
									<div className="rounded-lg border border-slate-200 p-3">
										<div>
											<label className="block text-xs font-semibold text-slate-700 mb-1.5">
												Weightment Slip Copy (PDF / Image)
											</label>
											<div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
												<label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100">
													<Upload className="h-4 w-4 text-slate-600" />
													<span>
														{isUploadingSlip
															? "Uploading to Drive..."
															: weightSlipCopy
																? "Change File"
																: "Choose File"}
													</span>
													<input
														type="file"
														accept="image/*,application/pdf"
														onChange={handleWeightSlipUpload}
														className="hidden"
														disabled={isUploadingSlip || isSubmitting}
													/>
												</label>
												<div className="min-w-0 flex-1">
													{weightSlipCopy ? (
														<div className="flex flex-wrap items-center gap-2">
															<a
																href={weightSlipCopy}
																target="_blank"
																rel="noreferrer"
																className="max-w-full truncate rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
															>
																Attached:{" "}
																{weightSlipFileName || "View Weight Slip Copy"}
															</a>
															<button
																type="button"
																onClick={() => {
																	setWeightSlipCopy("");
																	setWeightSlipFileName("");
																}}
																className="text-xs font-bold text-rose-600 hover:text-rose-700"
															>
																Remove
															</button>
														</div>
													) : (
														<span
															className="flex items-center justify-end gap-1.5 text-slate-400"
															title="JPG, PNG or PDF · Max 15 MB"
															aria-label="Image or PDF, maximum 15 MB"
														>
															<ImageIcon className="h-4 w-4" />
															<FileText className="h-4 w-4" />
														</span>
													)}
												</div>
											</div>
										</div>
									</div>
								</div>
							</div>

							{/* Form Actions */}
							<div className="pt-3 border-t border-slate-100 flex justify-end gap-2.5">
								<button
									type="button"
									onClick={() => setShowModal(false)}
									className="bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-semibold px-4 py-2 cursor-pointer transition-colors"
								>
									Cancel
								</button>
								<button
									type="submit"
									disabled={isSubmitting || isUploadingSlip}
									className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm rounded-lg shadow-sm shadow-blue-200 px-4 py-2 cursor-pointer transition-colors disabled:opacity-60"
								>
									<CheckCircle2 className="w-4 h-4" />
									<span>
										{isUploadingSlip
											? "Uploading Slip..."
											: isSubmitting
												? "Recording Receipt..."
												: "Confirm Receipt & Save"}
									</span>
								</button>
							</div>
						</form>
					</div>
				</div>
			)}
		</div>
	);
};

export default MaterialReceiptPage;
