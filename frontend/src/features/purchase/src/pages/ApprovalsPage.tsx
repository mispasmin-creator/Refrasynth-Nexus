import { closeOnBackdropClick } from "../utils/modal";
import React, { useState } from "react";
import { PaginatedTable } from "../components/PaginatedTable";
import { IndentRecord, Mgmt1Record } from "../types";
import { StatusPill } from "../components/StatusPill";
import {
	Check,
	X,
	AlertCircle,
	ShieldCheck,
	CheckCircle2,
	FileText,
	Search,
	Filter,
	Clock,
	History,
} from "lucide-react";
import {
	formatDateStr,
	formatIndianCurrency,
	formatQuantity,
} from "../utils/slaCalculator";

interface ApprovalsPageProps {
	indents: IndentRecord[];
	mgmt1: Mgmt1Record[];
	searchTerm: string;
	onApproveReject: (data: {
		indentNo: string;
		haveToPurchase: string;
		approvedQty: number;
	}) => Promise<void>;
}

export const ApprovalsPage: React.FC<ApprovalsPageProps> = ({
	indents,
	mgmt1,
	searchTerm,
	onApproveReject,
}) => {
	const [activeTab, setActiveTab] = useState<"pending" | "history">(
		(window as any).initialTab("pending"),
	);
	const [selectedIndent, setSelectedIndent] = useState<IndentRecord | null>(
		null,
	);
	const [approvedQtyInput, setApprovedQtyInput] = useState<string>("");
	const [decision, setDecision] = useState<"Yes" | "No">("Yes");
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);

	const [localSearch, setLocalSearch] = useState("");
	const [pendingPriorityFilter, setPendingPriorityFilter] = useState<
		"All" | "A" | "B" | "C"
	>("All");
	const [historyStatusFilter, setHistoryStatusFilter] = useState<
		"All" | "Approved" | "Rejected"
	>("All");

	const pendingIndents = indents.filter((i) => {
		// Every undecided indent must reach Management Approval; a planned date is optional.
		const isPending =
			i.status !== "Approved" &&
			i.status !== "Rejected" &&
			i.status !== "PO Raised" &&
			i.status !== "Closed" &&
			i.status !== "Cancelled" &&
			(!i.actual || String(i.actual).trim() === "");
		return isPending;
	});

	const decidedIndents = indents.filter((i) => {
		const isDecided = i.status === "Approved" || i.status === "Rejected";
		const hasActual = Boolean(i.actual && String(i.actual).trim() !== "");
		return isDecided || hasActual;
	});

	const effectiveSearch = (localSearch || searchTerm || "")
		.toLowerCase()
		.trim();

	const filteredPending = pendingIndents.filter((item) => {
		if (
			pendingPriorityFilter !== "All" &&
			(item.priority || "").toUpperCase() !== pendingPriorityFilter
		)
			return false;
		if (!effectiveSearch) return true;
		return (
			(item.riIndentNo || "").toLowerCase().includes(effectiveSearch) ||
			(item.vendorName || "").toLowerCase().includes(effectiveSearch) ||
			(item.rawMaterialName || "").toLowerCase().includes(effectiveSearch) ||
			(item.generatedBy || "").toLowerCase().includes(effectiveSearch)
		);
	});

	const filteredDecided = decidedIndents.filter((item) => {
		if (historyStatusFilter !== "All" && item.status !== historyStatusFilter)
			return false;
		if (!effectiveSearch) return true;
		return (
			(item.riIndentNo || "").toLowerCase().includes(effectiveSearch) ||
			(item.vendorName || "").toLowerCase().includes(effectiveSearch) ||
			(item.rawMaterialName || "").toLowerCase().includes(effectiveSearch) ||
			(item.generatedBy || "").toLowerCase().includes(effectiveSearch)
		);
	});

	const openDecisionModal = (indent: IndentRecord, dec: "Yes" | "No") => {
		setSelectedIndent(indent);
		setDecision(dec);
		setApprovedQtyInput(String(indent.quantity));
		setErrorMsg(null);
	};

	const handleDecisionSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!selectedIndent) return;

		const qty = decision === "Yes" ? parseFloat(approvedQtyInput) : 0;
		if (decision === "Yes" && (isNaN(qty) || qty <= 0)) {
			setErrorMsg("Approved quantity must be greater than zero.");
			return;
		}

		setIsSubmitting(true);
		setErrorMsg(null);

		try {
			await onApproveReject({
				indentNo: selectedIndent.riIndentNo,
				haveToPurchase: decision,
				approvedQty: qty,
			});
			setSelectedIndent(null);
		} catch (err: any) {
			setErrorMsg(err.message || "Failed to submit approval.");
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<div data-workspace-tab={activeTab} data-workspace-default-action="approve"
			style={{ fontFamily: "Calibri, Arial, sans-serif" }}
			className="approval-workspace min-w-0 w-full h-full flex flex-col bg-slate-50 p-4 gap-3"
		>
			<style>{`
                .approval-workspace .approval-table-scroll table {
                    width: max-content !important;
                    min-width: 100% !important;
                    table-layout: auto !important;
                }
                .approval-workspace .approval-table-scroll table th,
                .approval-workspace .approval-table-scroll table td,
                .approval-workspace .approval-table-scroll table td span,
                .approval-workspace .approval-table-scroll table td button {
                    white-space: nowrap !important;
                    overflow-wrap: normal !important;
                    word-break: normal !important;
                }
            `}</style>
			{/* Sticky Page Header Block */}
			<div className="flex flex-wrap items-center justify-between gap-4 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs shrink-0">
				<div className="flex items-center gap-3">
					<div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-sm shadow-blue-200">
						<ShieldCheck className="w-5 h-5" />
					</div>
					<div>
						<div className="flex items-center gap-2">
							<h1 className="text-lg font-bold text-slate-800 leading-tight">
								Management Approval
							</h1>
							{pendingIndents.length > 0 ? (
								<span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-amber-50 text-amber-700 border border-amber-200">
									{pendingIndents.length} pending
								</span>
							) : null}
						</div>
					</div>
				</div>

				{/* Tab switcher */}
				<div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
					<button
						hidden={!(window as any).allowedTab("pending")}
						onClick={() => setActiveTab("pending")}
						className={`inline-flex items-center gap-1.5 h-[30px] px-3 rounded-md transition-all cursor-pointer ${
							activeTab === "pending"
								? "bg-blue-600 text-white font-bold"
								: "text-slate-600 hover:text-slate-900"
						}`}
					>
						<Clock className="w-3.5 h-3.5" /> Pending Review
						{pendingIndents.length > 0 ? ` (${pendingIndents.length})` : ""}
					</button>
					<button
						hidden={!(window as any).allowedTab("history")}
						onClick={() => setActiveTab("history")}
						className={`inline-flex items-center gap-1.5 h-[30px] px-3 rounded-md transition-all cursor-pointer ${
							activeTab === "history"
								? "bg-blue-600 text-white font-bold"
								: "text-slate-600 hover:text-slate-900"
						}`}
					>
						<History className="w-3.5 h-3.5" /> Decision History
						{decidedIndents.length > 0 ? ` (${decidedIndents.length})` : ""}
					</button>
				</div>
			</div>

			<div className="grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
				{[
					{
						label: "Total Indents",
						count: indents.length,
						Icon: FileText,
						tone: "bg-blue-50 text-blue-700",
					},
					{
						label: "Pending Review",
						count: pendingIndents.length,
						Icon: Clock,
						tone: "bg-amber-50 text-amber-700",
					},
					{
						label: "Approved",
						count: decidedIndents.filter((i) => i.status === "Approved").length,
						Icon: CheckCircle2,
						tone: "bg-emerald-50 text-emerald-700",
					},
					{
						label: "Rejected",
						count: decidedIndents.filter((i) => i.status === "Rejected").length,
						Icon: X,
						tone: "bg-rose-50 text-rose-700",
					},
				].map(({ label, count, Icon, tone }) => (
					<div
						key={label}
						className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3"
					>
						<div
							className={`w-9 h-9 rounded-md flex items-center justify-center ${tone}`}
						>
							<Icon className="w-4 h-4" />
						</div>
						<div>
							<div className="text-xs text-slate-500">{label}</div>
							<div className="text-xl font-bold text-slate-900 tabular-nums">
								{count}
							</div>
						</div>
					</div>
				))}
			</div>
			{activeTab === "pending" ? (
				/* Dense Table: Pending Items */
				<div className="bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-col min-h-0 overflow-hidden">
					{/* Pending Search & Filter Toolbar */}
					<div className="p-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white shrink-0">
						<div className="flex items-center gap-2 flex-1 min-w-[180px] relative">
							<Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
							<input
								type="text"
								placeholder="Search pending by Indent No, Vendor, Material, Initiator..."
								value={localSearch}
								onChange={(e) => setLocalSearch(e.target.value)}
								className="w-full pl-9 pr-3 h-[30px] py-0 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
							/>
						</div>

						<div className="flex items-center gap-2 flex-wrap">
							<div className="flex items-center gap-1 bg-white border border-slate-200 rounded-md p-0.5 text-xs">
								<Filter className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-0.5" />
								<span className="text-[11px] text-slate-400 font-semibold px-1">
									Priority:
								</span>
								{(["All", "A", "B", "C"] as const).map((p) => (
									<button
										key={p}
										type="button"
										onClick={() => setPendingPriorityFilter(p)}
										className={`px-2.5 h-[28px] rounded-md text-xs font-medium transition-all cursor-pointer ${
											pendingPriorityFilter === p
												? "bg-blue-600 text-white font-semibold shadow-2xs"
												: "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
										}`}
									>
										{p} ·{" "}
										{
											pendingIndents.filter(
												(i) =>
													p === "All" || (i.priority || "").toUpperCase() === p,
											).length
										}
									</button>
								))}
							</div>

							{pendingIndents.length > 0 ? (
								<span className="text-xs font-mono font-bold text-slate-500 px-2">
									{filteredPending.length} of {pendingIndents.length}
								</span>
							) : null}
						</div>
					</div>

					<div className="approval-table-scroll min-w-0 max-w-full overflow-x-auto overflow-y-auto flex-1">
						<PaginatedTable
							paginationKey={JSON.stringify([
								activeTab,
								effectiveSearch,
								pendingPriorityFilter,
								historyStatusFilter,
							])}
							className="w-max min-w-full border-collapse text-left text-xs whitespace-nowrap"
						>
							<thead className="sticky top-0 bg-[#eaf1fb] z-20 shadow-xs border-b border-slate-300">
								<tr>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Indent No.
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Requested Date
									</th>
									<th className="px-3 py-2 font-semibold text-blue-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Planned Date
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Department / Initiator
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Vendor
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Raw Material
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										Req. Qty
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										Plant Stock
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Priority
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										Est. Rate
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Notes
									</th>
									<th className="sticky right-0 bg-[#eaf1fb] z-30 border-l border-slate-200 px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Management Decision
									</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100 text-slate-600">
								{filteredPending.length === 0 ? (
									<tr>
										<td colSpan={12} className="text-center py-16">
											<div className="flex flex-col items-center justify-center space-y-2">
												<CheckCircle2 className="w-10 h-10 text-emerald-500" />
												<p className="text-sm font-semibold text-slate-700">
													All Requisitions Reviewed
												</p>
												<p className="text-xs text-slate-400">
													There are no pending purchase indents awaiting
													management action
												</p>
												<p className="text-[11px] text-amber-600 font-medium">
													Note: Only indents with a date in "Planned Date" (Fms
													tab) appear here.
												</p>
											</div>
										</td>
									</tr>
								) : (
									filteredPending.map((item) => (
										<tr
											key={item.riIndentNo}
											className="even:bg-[#f7faff] hover:bg-blue-50 transition-colors"
										>
											<td className="px-3 py-1.5 font-mono font-bold text-blue-600 whitespace-nowrap">
												{item.riIndentNo}
											</td>
											<td className="px-3 py-1.5 font-mono text-slate-500 whitespace-nowrap">
												{formatDateStr(item.timestamp)}
											</td>
											<td className="px-3 py-1.5 font-mono text-blue-600 font-semibold whitespace-nowrap">
												{formatDateStr(item.planned)}
											</td>
											<td className="px-3 py-1.5 text-slate-700 whitespace-nowrap">
												{item.generatedBy}
											</td>
											<td className="px-3 py-1.5 font-medium text-slate-900 whitespace-nowrap">
												{item.vendorName}
											</td>
											<td className="px-3 py-1.5 font-semibold text-slate-900 whitespace-nowrap">
												{item.rawMaterialName}
											</td>
											<td className="px-3 py-1.5 font-mono text-right font-bold text-slate-900 whitespace-nowrap">
												{formatQuantity(item.quantity)}
											</td>
											<td className="px-3 py-1.5 font-mono text-right text-slate-500 whitespace-nowrap">
												{formatQuantity(item.currentStock)}
											</td>
											<td className="px-3 py-1.5 whitespace-nowrap">
												<span
													className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
														item.typeOfIndent === "Emergency"
															? "bg-rose-50 text-rose-700 border-rose-200"
															: item.typeOfIndent === "Project"
																? "bg-amber-50 text-amber-700 border-amber-200"
																: "bg-slate-50 text-slate-700 border-slate-200"
													}`}
												>
													{item.typeOfIndent}
												</span>
											</td>
											<td className="px-3 py-1.5 font-mono text-right text-slate-800 whitespace-nowrap">
												{formatIndianCurrency(item.rate)}
											</td>
											<td className="px-3 py-1.5 text-slate-500 text-xs max-w-xs truncate">
												{item.notes || "-"}
											</td>
											{/* Sticky Right Action Column */}
											<td className="sticky right-0 bg-inherit z-10 border-l border-slate-200 px-3 py-1.5 whitespace-nowrap">
												<div className="inline-flex items-center gap-1.5">
													<button
														onClick={() => openDecisionModal(item, "Yes")}
														className="inline-flex items-center gap-1 px-2 h-[28px] text-[11px] font-semibold rounded-lg shadow-sm hover:shadow-sm transition-all bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-pointer"
													>
														<Check className="w-3.5 h-3.5" />
														<span>Approve</span>
													</button>
													<button
														onClick={() => openDecisionModal(item, "No")}
														className="inline-flex items-center gap-1 px-2 h-[28px] text-[11px] font-semibold rounded-lg shadow-sm hover:shadow-sm transition-all bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
													>
														<X className="w-3.5 h-3.5" />
														<span>Reject</span>
													</button>
												</div>
											</td>
										</tr>
									))
								)}
							</tbody>
						</PaginatedTable>
					</div>
				</div>
			) : (
				/* History of decisions */
				<div className="bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-col min-h-0 overflow-hidden">
					{/* Decision History Search & Filter Toolbar */}
					<div className="p-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white shrink-0">
						<div className="flex items-center gap-2 flex-1 min-w-[180px] relative">
							<Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
							<input
								type="text"
								placeholder="Search history by Indent No, Vendor, Material, Initiator..."
								value={localSearch}
								onChange={(e) => setLocalSearch(e.target.value)}
								className="w-full pl-9 pr-3 h-[30px] py-0 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
							/>
						</div>

						<div className="flex items-center gap-2 flex-wrap">
							<div className="flex items-center gap-1 bg-white border border-slate-200 rounded-md p-0.5 text-xs">
								<Filter className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-0.5" />
								{(["All", "Approved", "Rejected"] as const).map((st) => (
									<button
										key={st}
										type="button"
										onClick={() => setHistoryStatusFilter(st)}
										className={`px-2.5 h-[28px] rounded-md text-xs font-medium transition-all cursor-pointer ${
											historyStatusFilter === st
												? "bg-blue-600 text-white font-semibold shadow-2xs"
												: "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
										}`}
									>
										{st} ·{" "}
										{
											decidedIndents.filter(
												(i) => st === "All" || i.status === st,
											).length
										}
									</button>
								))}
							</div>

							{decidedIndents.length > 0 ? (
								<span className="text-xs font-mono font-bold text-slate-500 px-2">
									{filteredDecided.length} of {decidedIndents.length}
								</span>
							) : null}
						</div>
					</div>

					<div className="approval-table-scroll min-w-0 max-w-full overflow-x-auto overflow-y-auto flex-1">
						<PaginatedTable
							paginationKey={JSON.stringify([
								activeTab,
								effectiveSearch,
								pendingPriorityFilter,
								historyStatusFilter,
							])}
							className="w-max min-w-full border-collapse text-left text-xs whitespace-nowrap"
						>
							<thead className="sticky top-0 bg-[#eaf1fb] z-20 shadow-xs border-b border-slate-300">
								<tr>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Indent No.
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Requested Date
									</th>
									<th className="px-3 py-2 font-semibold text-blue-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Planned Date
									</th>
									<th className="px-3 py-2 font-semibold text-emerald-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Actual Date
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Initiator
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Vendor
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Raw Material
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										Req. Qty
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										Approved Qty (MT)
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										Rate (₹/MT)
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Notes
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Decision (Status 1)
									</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100 text-slate-600">
								{filteredDecided.length === 0 ? (
									<tr>
										<td colSpan={12} className="text-center py-16">
											<div className="flex flex-col items-center justify-center space-y-2">
												<FileText className="w-10 h-10 text-slate-300" />
												<p className="text-sm font-semibold text-slate-700">
													No Indent Decisions Yet
												</p>
												<p className="text-xs text-slate-400">
													When an indent is approved or rejected in Pending
													Review, it will appear here.
												</p>
											</div>
										</td>
									</tr>
								) : (
									filteredDecided.map((item) => (
										<tr
											key={item.riIndentNo}
											className="even:bg-[#f7faff] hover:bg-blue-50 transition-colors"
										>
											<td className="px-3 py-1.5 font-mono font-bold text-blue-600 whitespace-nowrap">
												{item.riIndentNo}
											</td>
											<td className="px-3 py-1.5 font-mono text-slate-500 whitespace-nowrap">
												{formatDateStr(item.timestamp)}
											</td>
											<td className="px-3 py-1.5 font-mono text-blue-600 whitespace-nowrap">
												{item.planned ? formatDateStr(item.planned) : "-"}
											</td>
											<td className="px-3 py-1.5 font-mono text-emerald-700 whitespace-nowrap">
												{item.actual ? formatDateStr(item.actual) : "-"}
											</td>
											<td className="px-3 py-1.5 text-slate-700 whitespace-nowrap font-medium">
												{item.generatedBy}
											</td>
											<td className="px-3 py-1.5 text-slate-900 whitespace-nowrap">
												{item.vendorName}
											</td>
											<td className="px-3 py-1.5 text-slate-800 whitespace-nowrap">
												{item.rawMaterialName}
											</td>
											<td className="px-3 py-1.5 font-mono text-right text-slate-700">
												{formatQuantity(item.quantity)}
											</td>
											<td className="px-3 py-1.5 font-mono text-right font-bold text-emerald-700">
												{item.approvedQty > 0
													? formatQuantity(item.approvedQty)
													: "-"}
											</td>
											<td className="px-3 py-1.5 font-mono text-right text-slate-700">
												{item.rate ? formatIndianCurrency(item.rate) : "-"}
											</td>
											<td className="px-3 py-1.5 text-slate-500 max-w-xs truncate">
												{item.notes || "-"}
											</td>
											<td className="px-3 py-1.5">
												<StatusPill status={item.status} label={item.status} />
											</td>
										</tr>
									))
								)}
							</tbody>
						</PaginatedTable>
					</div>
				</div>
			)}

			{/* Decision Modal */}
			{selectedIndent && (
				<div
					onClick={(event) =>
						closeOnBackdropClick(event, () => setSelectedIndent(null))
					}
					className="fixed inset-0 bg-slate-900/45 flex items-center justify-center p-4 z-50 animate-in fade-in"
				>
					<div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-4 shadow-2xl">
						<div className="flex items-center justify-between pb-3 border-b border-slate-100">
							<div className="flex items-center gap-2.5">
								<div
									className={`w-8 h-8 rounded-xl flex items-center justify-center text-white ${
										decision === "Yes" ? "bg-emerald-600" : "bg-rose-600"
									}`}
								>
									{decision === "Yes" ? (
										<Check className="w-4 h-4" />
									) : (
										<X className="w-4 h-4" />
									)}
								</div>
								<div>
									<h3 className="text-base font-bold text-slate-800">
										{decision === "Yes"
											? "Approve Purchase Indent"
											: "Reject Purchase Indent"}
									</h3>
									<p className="text-xs text-slate-500">
										Commercial authorization gate for procurement
									</p>
								</div>
							</div>
							<button
								onClick={() => setSelectedIndent(null)}
								className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer transition-colors"
							>
								<X className="w-5 h-5" />
							</button>
						</div>

						{errorMsg && (
							<div className="mt-3 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-center gap-2">
								<AlertCircle className="w-4 h-4 shrink-0" />
								<span>{errorMsg}</span>
							</div>
						)}

						<form
							onSubmit={handleDecisionSubmit}
							className="pt-3 space-y-3 text-xs"
						>
							<div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
								<div className="flex justify-between">
									<span className="text-slate-500 font-medium">Indent No:</span>
									<span className="font-mono font-bold text-blue-600">
										{selectedIndent.riIndentNo}
									</span>
								</div>
								<div className="flex justify-between">
									<span className="text-slate-500 font-medium">
										Raw Material:
									</span>
									<span className="font-semibold text-slate-900">
										{selectedIndent.rawMaterialName}
									</span>
								</div>
								<div className="flex justify-between">
									<span className="text-slate-500 font-medium">
										Target Vendor:
									</span>
									<span className="text-slate-800">
										{selectedIndent.vendorName}
									</span>
								</div>
								<div className="flex justify-between">
									<span className="text-slate-500 font-medium">
										Requisition Qty:
									</span>
									<span className="font-mono font-bold text-slate-900">
										{formatQuantity(selectedIndent.quantity)}
									</span>
								</div>
							</div>

							{decision === "Yes" ? (
								<div>
									<label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
										Authorized Quantity (MT)
									</label>
									<input
										type="number"
										step="0.1"
										required
										value={approvedQtyInput}
										onChange={(e) => setApprovedQtyInput(e.target.value)}
										className="w-full px-3 h-[34px] bg-slate-50 border border-slate-200 rounded-lg font-mono text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 focus:bg-white transition-all"
									/>
									<span className="text-[11px] text-slate-500 mt-1 block">
										Management can adjust quantity before authorizing PO
										creation
									</span>
								</div>
							) : (
								<div className="text-xs text-rose-700 p-3 bg-rose-50 rounded-xl border border-rose-200 leading-relaxed">
									Rejecting this requisition will mark its status as{" "}
									<strong>Rejected</strong>.
								</div>
							)}

							<div className="pt-3 border-t border-slate-100 flex justify-end gap-2.5">
								<button
									type="button"
									onClick={() => setSelectedIndent(null)}
									disabled={isSubmitting}
									className="bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-semibold px-3 h-[32px] cursor-pointer transition-colors"
								>
									Cancel
								</button>
								<button
									type="submit"
									disabled={isSubmitting}
									className={`inline-flex items-center gap-1.5 text-white font-semibold text-xs sm:text-sm rounded-lg shadow-sm px-3 h-[32px] cursor-pointer transition-colors disabled:opacity-60 ${
										decision === "Yes"
											? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200"
											: "bg-rose-600 hover:bg-rose-700 shadow-rose-200"
									}`}
								>
									{decision === "Yes" ? (
										<Check className="w-4 h-4" />
									) : (
										<X className="w-4 h-4" />
									)}
									<span>
										{isSubmitting
											? "Saving..."
											: decision === "Yes"
												? "Confirm Approval"
												: "Confirm Rejection"}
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
