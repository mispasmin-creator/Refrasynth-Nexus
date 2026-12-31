import { closeOnBackdropClick } from "../utils/modal";
import { printPoDocument } from "../utils/printDocument";
import { purchaseLogoUrl } from "../utils/branding";
import React, { useState, useMemo } from "react";
import { PaginatedTable } from "../components/PaginatedTable";
import {
	PoRecord,
	IndentRecord,
	DeliveryRecord,
	OrderCancelRecord,
} from "../types";
import { StatusPill } from "../components/StatusPill";
import {
	Eye,
	Search,
	ShoppingBag,
	Ban,
	AlertCircle,
	X,
	Printer,
	Calendar,
	Filter,
	FileSpreadsheet,
	FileText,
	ExternalLink,
} from "lucide-react";
import {
	formatDateStr,
	formatIndianCurrency,
	formatQuantity,
} from "../utils/slaCalculator";

interface PoHistoryPageProps {
	pos: PoRecord[];
	indents: IndentRecord[];
	deliveries: DeliveryRecord[];
	orderCancels: OrderCancelRecord[];
	searchTerm?: string;
	onCancelOrder: (data: { indentNo: string; qty: number }) => Promise<void>;
}

export const PoHistoryPage: React.FC<PoHistoryPageProps> = ({
	pos,
	indents,
	deliveries,
	orderCancels,
	searchTerm: initialSearch = "",
	onCancelOrder,
}) => {
	const [localSearch, setLocalSearch] = useState(initialSearch);
	const [statusFilter, setStatusFilter] = useState<
		"All" | "Active" | "Partially Lifted" | "Completed" | "Cancelled"
	>("All");
	const [selectedPoForCancel, setSelectedPoForCancel] = useState<any | null>(
		null,
	);
	const [cancelQty, setCancelQty] = useState("");
	const [cancelError, setCancelError] = useState<string | null>(null);
	const [isCancelling, setIsCancelling] = useState(false);
	const [previewPo, setPreviewPo] = useState<any | null>(null);

	// Compute live lifted and cancel quantities from sheets
	const computedPos = useMemo(() => {
		return pos.map((po) => {
			const linkedDeliveries = deliveries.filter(
				(d) =>
					d.poNumber === `PO-${po.indentNumber}` ||
					d.poNumber === po.indentNumber ||
					(d.partyName === po.partyName && d.productName === po.productName),
			);
			const computedTotalLifted = linkedDeliveries.reduce(
				(acc, curr) => acc + (Number(curr.qty) || 0),
				0,
			);

			const linkedCancels = orderCancels.filter(
				(c) => c.indentNo === po.indentNumber,
			);
			const computedOrderCancelQty = linkedCancels.reduce(
				(acc, curr) => acc + (Number(curr.qty) || 0),
				0,
			);

			const computedPending = Math.max(
				0,
				po.quantity - computedTotalLifted - computedOrderCancelQty,
			);

			let computedStatus = po.status;
			if (computedOrderCancelQty >= po.quantity) {
				computedStatus = "Cancelled";
			} else if (computedTotalLifted >= po.quantity) {
				computedStatus = "Completed";
			} else if (computedTotalLifted > 0) {
				computedStatus = "Partially Lifted";
			} else {
				computedStatus = "Active";
			}

			return {
				...po,
				computedTotalLifted,
				computedOrderCancelQty,
				computedPending,
				computedStatus,
			};
		});
	}, [pos, deliveries, orderCancels]);

	// Filter list
	const filtered = useMemo(() => {
		return computedPos.filter((item) => {
			const matchesSearch =
				!localSearch ||
				`PO-${item.indentNumber}`
					.toLowerCase()
					.includes(localSearch.toLowerCase()) ||
				item.partyName.toLowerCase().includes(localSearch.toLowerCase()) ||
				item.productName.toLowerCase().includes(localSearch.toLowerCase()) ||
				item.indentNumber.toLowerCase().includes(localSearch.toLowerCase());

			const matchesStatus =
				statusFilter === "All" || item.computedStatus === statusFilter;

			return matchesSearch && matchesStatus;
		});
	}, [computedPos, localSearch, statusFilter]);

	// Summary Metrics
	const totalVolumeMT = computedPos.reduce(
		(sum, p) => sum + (Number(p.quantity) || 0),
		0,
	);
	const totalLiftedMT = computedPos.reduce(
		(sum, p) => sum + (Number(p.computedTotalLifted) || 0),
		0,
	);
	const totalPendingMT = computedPos.reduce(
		(sum, p) => sum + (Number(p.computedPending) || 0),
		0,
	);
	const totalValue = computedPos.reduce(
		(sum, p) =>
			sum + (Number(p.totalAmount) || Number(p.quantity) * Number(p.rate) || 0),
		0,
	);

	const handleCancelSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!selectedPoForCancel) return;

		const q = parseFloat(cancelQty);
		if (isNaN(q) || q <= 0 || q > selectedPoForCancel.computedPending) {
			setCancelError(
				`Please enter a quantity between 0.01 and ${selectedPoForCancel.computedPending} MT.`,
			);
			return;
		}

		setIsCancelling(true);
		setCancelError(null);

		try {
			await onCancelOrder({
				indentNo: selectedPoForCancel.indentNumber,
				qty: q,
			});
			setSelectedPoForCancel(null);
		} catch (err: any) {
			setCancelError(err.message || "Failed to cancel order.");
		} finally {
			setIsCancelling(false);
		}
	};

	// Number to Indian Words Helper
	const numToWords = (num: number): string => {
		const a = [
			"",
			"One ",
			"Two ",
			"Three ",
			"Four ",
			"Five ",
			"Six ",
			"Seven ",
			"Eight ",
			"Nine ",
			"Ten ",
			"Eleven ",
			"Twelve ",
			"Thirteen ",
			"Fourteen ",
			"Fifteen ",
			"Sixteen ",
			"Seventeen ",
			"Eighteen ",
			"Nineteen ",
		];
		const b = [
			"",
			"",
			"Twenty",
			"Thirty",
			"Forty",
			"Fifty",
			"Sixty",
			"Seventy",
			"Eighty",
			"Ninety",
		];
		const n = ("000000000" + Math.round(num)).substr(-9);
		const m = n.match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
		if (!m) return "";
		let str = "";
		str +=
			Number(m[1]) !== 0
				? (a[Number(m[1])] || b[Number(m[1][0])] + " " + a[Number(m[1][1])]) +
					"Crore "
				: "";
		str +=
			Number(m[2]) !== 0
				? (a[Number(m[2])] || b[Number(m[2][0])] + " " + a[Number(m[2][1])]) +
					"Lakh "
				: "";
		str +=
			Number(m[3]) !== 0
				? (a[Number(m[3])] || b[Number(m[3][0])] + " " + a[Number(m[3][1])]) +
					"Thousand "
				: "";
		str +=
			Number(m[4]) !== 0
				? (a[Number(m[4])] || b[Number(m[4][0])] + " " + a[Number(m[4][1])]) +
					"Hundred "
				: "";
		str +=
			Number(m[5]) !== 0
				? (str !== "" ? "and " : "") +
					(a[Number(m[5])] || b[Number(m[5][0])] + " " + a[Number(m[5][1])]) +
					"Rupees Only"
				: "Rupees Only";
		return str.trim();
	};

	return (
		<div className="min-h-screen w-full min-w-0 bg-slate-50 p-2 sm:p-3 space-y-3">
			{/* Top Header */}
			<div className="w-full space-y-3">
				<div className="flex items-center gap-3">
					<div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-sm shrink-0">
						<FileSpreadsheet className="w-5 h-5" />
					</div>
					<div>
						<h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
							PO History &amp; Register
						</h1>
						<p className="text-xs text-slate-500 font-medium">
							Comprehensive registry of all Purchase Orders, lifting progress
							&amp; contracts
						</p>
					</div>
				</div>

				{/* Quick KPI pills */}
				<div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
					<div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex flex-col gap-1 min-w-0">
						<span className="text-slate-500">Total Purchase Orders</span>
						<span className="text-xl font-semibold tabular-nums text-slate-800">
							{computedPos.length}
						</span>
					</div>
					<div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex flex-col gap-1 min-w-0">
						<span className="text-slate-500">Total Contract Qty</span>
						<span className="text-xl font-semibold tabular-nums text-indigo-700">
							{formatQuantity(totalVolumeMT)}
						</span>
					</div>
					<div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex flex-col gap-1 min-w-0">
						<span className="text-slate-500">Total Lifted Qty</span>
						<span className="text-xl font-semibold tabular-nums text-emerald-700">
							{formatQuantity(totalLiftedMT)}
						</span>
					</div>
					<div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex flex-col gap-1 min-w-0">
						<span className="text-slate-500">Pending Balance</span>
						<span className="text-xl font-semibold tabular-nums text-amber-700">
							{formatQuantity(totalPendingMT)}
						</span>
					</div>
				</div>
			</div>

			{/* Main Table Card */}
			<div className="w-full min-w-0 bg-white rounded-lg border border-slate-200 overflow-hidden">
				{/* Filters and Search Bar */}
				<div className="p-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white">
					<div className="flex items-center gap-2 flex-1 min-w-[200px] max-w-md relative">
						<Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
						<input
							type="text"
							placeholder="Search by PO No, Vendor, Material..."
							value={localSearch}
							onChange={(e) => setLocalSearch(e.target.value)}
							className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
						/>
					</div>

					<div className="ml-auto flex items-center justify-end gap-2 flex-wrap">
						<div className="flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-lg p-1 text-xs flex-wrap">
							<Filter className="w-3.5 h-3.5 text-slate-400 ml-1.5" />
							{(
								[
									"All",
									"Active",
									"Partially Lifted",
									"Completed",
									"Cancelled",
								] as const
							).map((st) => (
								<button
									key={st}
									type="button"
									onClick={() => setStatusFilter(st)}
									className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
										statusFilter === st
											? "bg-white text-slate-900 font-semibold shadow-sm"
											: "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
									}`}
								>
									{st} (
									{st === "All"
										? computedPos.length
										: computedPos.filter((p) => p.computedStatus === st).length}
									)
								</button>
							))}
						</div>

						<span className="text-xs tabular-nums font-bold text-slate-500 px-2">
							{filtered.length} of {computedPos.length}
						</span>
					</div>
				</div>

				<style>{`
                    table.po-history-register-table {
                        width: max-content !important;
                        min-width: 0 !important;
                        max-width: none !important;
                        table-layout: auto !important;
                    }
                    table.po-history-register-table th,
                    table.po-history-register-table td {
                        white-space: nowrap !important;
                        overflow-wrap: normal !important;
                        word-break: normal !important;
                    }
                    table.po-history-register-table td span {
                        white-space: nowrap !important;
                    }
                `}</style>
				{/* PO Table */}
				<div className="min-w-0 max-w-full overflow-x-auto overflow-y-auto max-h-[calc(100vh-245px)]">
					<PaginatedTable
						paginationKey={JSON.stringify([localSearch, statusFilter])}
						className="po-history-register-table border-collapse text-left text-xs"
					>
						<thead className="sticky top-0 bg-slate-100 z-20 shadow-2xs border-b border-slate-300">
							<tr>
								<th className="bg-slate-100 border-r border-slate-200 px-2.5 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap">
									PO Number
								</th>
								<th className="px-2.5 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap">
									PO Copy
								</th>
								<th className="px-2.5 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap">
									Issue Date
								</th>
								<th className="px-2.5 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap">
									Party / Supplier
								</th>
								<th className="px-2.5 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap">
									Raw Material
								</th>
								<th className="px-2.5 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap text-right">
									Contract Qty (MT)
								</th>
								<th className="px-2.5 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap text-right">
									Rate (₹/MT)
								</th>
								<th className="px-2.5 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap text-right">
									Total Value
								</th>
								<th className="px-2.5 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap text-right">
									Lifted Qty (MT)
								</th>
								<th className="px-2.5 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap text-right">
									Pending Balance
								</th>
								<th className="px-2.5 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap">
									Status
								</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-slate-100 text-slate-600 bg-white">
							{filtered.length === 0 ? (
								<tr>
									<td colSpan={11} className="text-center py-16">
										<div className="flex flex-col items-center justify-center space-y-2">
											<ShoppingBag className="w-10 h-10 text-slate-300" />
											<p className="text-sm font-semibold text-slate-700">
												No Purchase Orders Found
											</p>
											<p className="text-xs text-slate-400">
												{localSearch || statusFilter !== "All"
													? "Try adjusting your search query or status filter."
													: "Created purchase orders will display here."}
											</p>
										</div>
									</td>
								</tr>
							) : (
								filtered.map((item) => {
									return (
										<tr
											key={item.indentNumber}
											className="hover:bg-slate-50/80 transition-colors"
										>
											<td className="bg-white border-r border-slate-200 px-2.5 py-1.5 tabular-nums font-bold text-indigo-600 whitespace-nowrap">
												PO-{item.indentNumber}
											</td>
											<td className="px-2.5 py-1.5 whitespace-nowrap">
												{item.poCopy &&
												(item.poCopy.startsWith("http://") ||
													item.poCopy.startsWith("https://")) ? (
													<div className="flex items-center gap-1.5">
														<a
															href={item.poCopy}
															target="_blank"
															rel="noopener noreferrer"
															className="inline-flex items-center gap-1.5 px-1.5 py-1 text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 hover:bg-indigo-50 rounded-md transition-all group"
															title="Open PO Copy Document"
														>
															<FileText className="w-3.5 h-3.5 text-indigo-600 group-hover:scale-105 transition-transform" />
															<span>View Copy</span>
															<ExternalLink className="w-3 h-3 text-indigo-400 group-hover:text-indigo-700" />
														</a>
														<button
															type="button"
															onClick={() => setPreviewPo(item)}
															title="Preview official PO format"
															className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors cursor-pointer"
														>
															<Eye className="w-3.5 h-3.5" />
														</button>
													</div>
												) : (
													<button
														type="button"
														onClick={() => setPreviewPo(item)}
														className="inline-flex items-center gap-1.5 px-1.5 py-1 text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 hover:bg-indigo-50 rounded-md transition-all cursor-pointer group"
														title="View / Print PO Copy"
													>
														<FileText className="w-3.5 h-3.5 text-indigo-600 group-hover:scale-105 transition-transform" />
														<span className="truncate max-w-[130px] tabular-nums">
															{item.poCopy || `PO-${item.indentNumber}.pdf`}
														</span>
													</button>
												)}
											</td>
											<td className="px-2.5 py-1.5 tabular-nums text-slate-500 whitespace-nowrap">
												{formatDateStr(item.timestamp)}
											</td>
											<td className="px-2.5 py-1.5 font-medium text-slate-900 whitespace-nowrap">
												{item.partyName}
											</td>
											<td className="px-2.5 py-1.5 font-semibold text-slate-800 whitespace-nowrap">
												{item.productName}
											</td>
											<td className="px-2.5 py-1.5 tabular-nums text-right font-bold text-slate-900">
												{formatQuantity(item.quantity)}
											</td>
											<td className="px-2.5 py-1.5 tabular-nums text-right text-slate-800">
												{formatIndianCurrency(item.rate)}
											</td>
											<td className="px-2.5 py-1.5 tabular-nums text-right font-medium text-slate-900">
												{formatIndianCurrency(
													item.totalAmount || item.quantity * item.rate,
												)}
											</td>
											<td className="px-2.5 py-1.5 tabular-nums text-right font-semibold text-emerald-700">
												{formatQuantity(item.computedTotalLifted)}
											</td>
											<td className="px-2.5 py-1.5 tabular-nums text-right font-bold">
												<span
													className={
														item.computedPending === 0
															? "text-slate-400"
															: item.computedPending < item.quantity
																? "text-amber-600"
																: "text-slate-800"
													}
												>
													{formatQuantity(item.computedPending)}
												</span>
											</td>
											<td className="px-2.5 py-1.5 whitespace-nowrap">
												<StatusPill
													status={item.computedStatus}
													label={item.computedStatus}
												/>
											</td>
										</tr>
									);
								})
							)}
						</tbody>
					</PaginatedTable>
				</div>
			</div>

			{/* Modal for Short-Closing / Cancelling Remaining Balance */}
			{selectedPoForCancel && (
				<div
					onClick={(event) =>
						closeOnBackdropClick(event, () => setSelectedPoForCancel(null))
					}
					className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
				>
					<div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95">
						<div className="flex items-center justify-between p-4 border-b border-slate-100 bg-rose-50/50">
							<div className="flex items-center gap-2 text-rose-700">
								<Ban className="w-5 h-5" />
								<h3 className="font-bold text-sm">
									Cancel / Short-Close PO Balance
								</h3>
							</div>
							<button
								type="button"
								onClick={() => setSelectedPoForCancel(null)}
								className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
							>
								<X className="w-4 h-4" />
							</button>
						</div>

						<form onSubmit={handleCancelSubmit} className="p-5 space-y-4">
							{cancelError && (
								<div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-center gap-2 text-rose-700 text-xs">
									<AlertCircle className="w-4 h-4 shrink-0" />
									<span>{cancelError}</span>
								</div>
							)}

							<div className="bg-slate-50 p-3 rounded-lg border border-slate-100 text-xs space-y-1.5">
								<div className="flex justify-between">
									<span className="text-slate-500 font-medium">
										Contract Ref:
									</span>
									<span className="font-mono font-bold text-slate-800">
										PO-{selectedPoForCancel.indentNumber}
									</span>
								</div>
								<div className="flex justify-between">
									<span className="text-slate-500 font-medium">Supplier:</span>
									<span className="text-slate-800 font-medium">
										{selectedPoForCancel.partyName}
									</span>
								</div>
								<div className="flex justify-between">
									<span className="text-slate-500 font-medium">
										Pending Balance:
									</span>
									<span className="font-mono font-bold text-amber-700">
										{formatQuantity(selectedPoForCancel.computedPending)}
									</span>
								</div>
							</div>

							<div>
								<label className="block text-xs font-semibold text-slate-700 mb-1">
									Quantity to Cancel / Close (MT){" "}
									<span className="text-rose-500">*</span>
								</label>
								<input
									type="number"
									step="any"
									max={selectedPoForCancel.computedPending}
									value={cancelQty}
									onChange={(e) => setCancelQty(e.target.value)}
									className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-mono focus:ring-2 focus:ring-rose-500 focus:outline-none"
									required
								/>
							</div>

							<div className="flex items-center justify-end gap-2 pt-2">
								<button
									type="button"
									onClick={() => setSelectedPoForCancel(null)}
									className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
								>
									Close
								</button>
								<button
									type="submit"
									disabled={isCancelling}
									className="px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg cursor-pointer shadow-sm disabled:opacity-50"
								>
									{isCancelling ? "Recording..." : "Confirm Cancellation"}
								</button>
							</div>
						</form>
					</div>
				</div>
			)}

			{/* PO Document Preview Modal */}
			{previewPo &&
				(() => {
					const qty = Number(previewPo.quantity) || 0;
					const rate = Number(previewPo.rate) || 0;
					const taxable = qty * rate;
					const gst = taxable * 0.18;
					const grandTotal = taxable + gst;
					const advance = Number(previewPo.advanceToBePaid) || 0;
					const balance = Math.max(0, grandTotal - advance);

					return (
						<div
							onClick={(event) =>
								closeOnBackdropClick(event, () => setPreviewPo(null))
							}
							className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
						>
							<div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full border border-slate-200 overflow-hidden my-auto animate-in fade-in zoom-in-95 max-h-[92vh] flex flex-col">
								{/* Modal Top Bar */}
								<div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-100/80 shrink-0">
									<div className="flex items-center gap-2">
										<span className="text-xs font-bold text-slate-800">
											PO Document Preview
										</span>
										<span className="font-mono text-[11px] bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded font-bold">
											PO-{previewPo.indentNumber}
										</span>
									</div>
									<div className="flex items-center gap-2">
										<button
											type="button"
											onClick={() => void printPoDocument()}
											className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-xs transition-colors"
										>
											<Printer className="w-3.5 h-3.5" />
											<span>Print Document</span>
										</button>
										<button
											type="button"
											onClick={() => setPreviewPo(null)}
											className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 cursor-pointer transition-colors"
										>
											<X className="w-5 h-5" />
										</button>
									</div>
								</div>

								{/* Document Body */}
								<div className="p-3 sm:p-6 overflow-y-auto bg-slate-200/50 flex-1">
									<div data-po-print-document="" className="bg-white p-5 sm:p-8 border border-slate-300 shadow-sm text-slate-900 font-sans text-[11px] leading-snug max-w-[860px] mx-auto space-y-0">
										{/* HEADER */}
										<div className="border-b-2 border-indigo-700 pb-3 mb-0">
											<div className="flex items-center justify-between gap-3">
												<div className="w-14 h-14 shrink-0 flex items-center justify-center">
													<img
														src={purchaseLogoUrl}
														alt="Refrasynth Logo"
														className="w-12 h-12 object-contain"
													/>
												</div>
												<div className="flex-1 text-center space-y-0.5">
													<h1 className="text-lg sm:text-xl font-black tracking-tight uppercase text-indigo-900">
														Refrasynth Minerals &amp; Chemicals
													</h1>
													<p className="text-[10px] text-slate-600">
														Industrial Area, Phase-II, Akoli Road, Raipur,
														Chhattisgarh – 492001
													</p>
													<p className="text-[10px] text-indigo-700 font-semibold">
														Ph: +91 7223844007 &nbsp;|&nbsp; Email:
														info@refrasynth.com &nbsp;|&nbsp; GSTIN:
														22AABCR1234F1Z5
													</p>
												</div>
												<div className="w-14 shrink-0" aria-hidden="true" />
											</div>
											<div className="text-center mt-1.5">
												<span className="text-sm font-bold tracking-widest uppercase text-indigo-900 border border-indigo-300 bg-indigo-50 px-5 py-0.5 rounded inline-block">
													Purchase Order
												</span>
											</div>
										</div>

										{/* ROW 1: BILL TO + PO DETAILS */}
										<div className="grid grid-cols-2 border border-slate-400 border-t-0 divide-x divide-slate-400 text-[10px]">
											<div className="p-2.5 space-y-1">
												<p className="font-bold uppercase text-[9.5px] tracking-wide border-b border-slate-400/20 pb-0.5 mb-1">
													Bill To / Consignee
												</p>
												<p className="font-bold text-[11px]">
													Refrasynth Minerals &amp; Chemicals
												</p>
												<p>
													Industrial Area, Phase-II, Akoli Road, Raipur,
													Chhattisgarh – 492001
												</p>
												<p>
													GSTIN:{" "}
													<span className="font-mono font-semibold">
														22AABCR1234F1Z5
													</span>
												</p>
												<p>
													PAN: <span className="font-mono">AABCR1234F</span>
												</p>
												<p className="pt-0.5">
													Destination:{" "}
													<span className="font-semibold">
														Works Plant, Akoli, Raipur (C.G.)
													</span>
												</p>
											</div>
											<div className="p-2.5 space-y-1">
												<p className="font-bold uppercase text-[9.5px] tracking-wide border-b border-slate-400/20 pb-0.5 mb-1">
													Purchase Order Details
												</p>
												<div className="flex justify-between">
													<span className="text-slate-600">PO No.:</span>
													<span className="font-mono font-bold text-indigo-700">
														PO-{previewPo.indentNumber}
													</span>
												</div>
												<div className="flex justify-between">
													<span className="text-slate-600">Date:</span>
													<span className="font-mono">
														{formatDateStr(previewPo.timestamp)}
													</span>
												</div>
												<div className="flex justify-between">
													<span className="text-slate-600">
														Delivery Basis:
													</span>
													<span className="font-semibold">
														{previewPo.typeOfDelivery || "FOR"}
													</span>
												</div>
												<div className="flex justify-between">
													<span className="text-slate-600">Payment Terms:</span>
													<span>
														{previewPo.whenToBePaid || "Against Delivery"}
													</span>
												</div>
											</div>
										</div>

										{/* ROW 2: SUPPLIER */}
										<div className="grid grid-cols-2 border-x border-b border-slate-400 divide-x divide-slate-400 text-[10px]">
											<div className="p-2.5 space-y-1">
												<p className="font-bold uppercase text-[9.5px] tracking-wide border-b border-slate-400/20 pb-0.5 mb-1">
													Supplier / Vendor
												</p>
												<p className="font-bold text-[11px] text-indigo-900">
													{previewPo.partyName}
												</p>
												<p className="text-slate-600">
													Status: Registered Vendor
												</p>
											</div>
											<div className="p-2.5 space-y-1">
												<p className="font-bold uppercase text-[9.5px] tracking-wide border-b border-slate-400/20 pb-0.5 mb-1">
													Ship To / Delivery Destination
												</p>
												<p className="font-bold text-[11px]">
													Refrasynth Minerals &amp; Chemicals
												</p>
												<p>Works Plant, Akoli, Raipur (C.G.) - 492001</p>
											</div>
										</div>

										{/* ITEMS TABLE */}
										<table data-po-items="" className="w-full border-x border-b border-slate-400 border-collapse text-[10px]">
											<colgroup>
												{[4, 46, 10, 13, 7.5, 7.5, 12].map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}
											</colgroup>
											<thead>
												<tr className="bg-slate-100 border-b border-slate-400 text-center font-bold">
													<th className="py-1.5 px-2 border-r border-slate-400 w-8">
														Sl.
													</th>
													<th className="py-1.5 px-2 border-r border-slate-400 text-left">
														Description
													</th>
													<th className="py-1.5 px-2 border-r border-slate-400 w-20">
														Qty (MT)
													</th>
													<th className="py-1.5 px-2 border-r border-slate-400 w-24">
														Rate (₹/MT)
													</th>
													<th className="py-1.5 px-1 border-r border-slate-400 w-14">
														Al₂O₃%
													</th>
													<th className="py-1.5 px-1 border-r border-slate-400 w-14">
														Fe%
													</th>
													<th className="py-1.5 px-2 text-right w-28">
														Amount (₹)
													</th>
												</tr>
											</thead>
											<tbody>
												<tr className="border-b border-slate-400/30">
													<td className="py-2.5 px-2 border-r border-slate-400 text-center font-bold">
														1
													</td>
													<td className="py-2.5 px-2 border-r border-slate-400">
														<p className="font-bold text-[11px] text-slate-900">
															{previewPo.productName}
														</p>
														<p className="text-[9.5px] text-slate-500 font-mono">
															Ref Indent: {previewPo.indentNumber}
														</p>
													</td>
													<td className="py-2.5 px-2 border-r border-slate-400 text-center font-mono font-semibold">
														{formatQuantity(qty)}
													</td>
													<td className="py-2.5 px-2 border-r border-slate-400 text-center font-mono">
														{formatIndianCurrency(rate)}
													</td>
													<td className="py-2.5 px-1 border-r border-slate-400 text-center font-mono">
														{previewPo.aluminaPercent
															? `${previewPo.aluminaPercent}%`
															: "—"}
													</td>
													<td className="py-2.5 px-1 border-r border-slate-400 text-center font-mono">
														{previewPo.ironPercent
															? `${previewPo.ironPercent}%`
															: "—"}
													</td>
													<td className="py-2.5 px-2 text-right font-mono font-bold">
														{formatIndianCurrency(taxable)}
													</td>
												</tr>
											</tbody>
										</table>

										{/* TOTALS */}
										<div className="border-x border-b border-slate-400 text-[10px]">
											<div className="grid grid-cols-2 divide-x divide-slate-400 border-b border-slate-400/30">
												<div className="p-2 font-semibold">
													Subtotal (Taxable Amount):
												</div>
												<div className="p-2 text-right font-mono font-bold">
													{formatIndianCurrency(taxable)}
												</div>
											</div>
											<div className="grid grid-cols-2 divide-x divide-slate-400 border-b border-slate-400/30">
												<div className="p-2 font-semibold">
													GST (18% IGST / CGST+SGST):
												</div>
												<div className="p-2 text-right font-mono">
													{formatIndianCurrency(gst)}
												</div>
											</div>
											<div className="grid grid-cols-2 divide-x divide-slate-400 bg-slate-900 text-white font-bold border-b border-slate-400">
												<div className="p-2 text-xs uppercase tracking-wider">
													Grand Total:
												</div>
												<div className="p-2 text-right font-mono text-xs text-emerald-300">
													{formatIndianCurrency(grandTotal)}
												</div>
											</div>
											{advance > 0 && (
												<>
													<div className="grid grid-cols-2 divide-x divide-slate-400 border-b border-slate-400/30 bg-amber-50/50">
														<div className="p-2 font-semibold text-amber-900">
															Advance Amount:
														</div>
														<div className="p-2 text-right font-mono font-bold text-amber-900">
															{formatIndianCurrency(advance)}
														</div>
													</div>
													<div className="grid grid-cols-2 divide-x divide-slate-400 bg-sky-50/40">
														<div className="p-2 font-semibold text-indigo-900">
															Balance on Delivery:
														</div>
														<div className="p-2 text-right font-mono font-bold text-indigo-900">
															{formatIndianCurrency(balance)}
														</div>
													</div>
												</>
											)}
										</div>

										{/* AMOUNT IN WORDS */}
										<div className="border-x border-b border-slate-400 p-2 text-[10px] bg-slate-50">
											<span className="font-bold">Amount in Words: </span>
											<span className="font-semibold italic capitalize">
												{numToWords(grandTotal)}
											</span>
										</div>

										{/* DECLARATION & NOTES */}
										<div className="grid grid-cols-2 border-x border-b border-slate-400 divide-x divide-slate-400 text-[9.5px]">
											<div className="p-2.5 space-y-1">
												<p className="font-bold uppercase text-[9px] tracking-wider text-slate-800 border-b border-slate-400/20 pb-0.5">
													Terms &amp; Conditions
												</p>
												<ul className="list-disc list-inside space-y-0.5 text-slate-700">
													<li>
														Price basis:{" "}
														{previewPo.typeOfDelivery || "FOR Destination"}
													</li>
													<li>
														Payment terms:{" "}
														{previewPo.whenToBePaid || "Against Delivery"}
													</li>
													<li>
														Material subject to QC assay and factory weighbridge
														scale weight
													</li>
													<li>Subject to Raipur Jurisdiction</li>
												</ul>
											</div>
											<div className="p-2.5 space-y-1">
												<p className="font-bold uppercase text-[9px] tracking-wider text-slate-800 border-b border-slate-400/20 pb-0.5">
													Notes / Remarks
												</p>
												<p className="text-slate-700 leading-relaxed">
													{previewPo.notes ||
														"Goods must be dispatched strictly as per scheduled delivery timeline."}
												</p>
											</div>
										</div>

										{/* SIGNATORY BLOCK */}
										<div className="grid grid-cols-2 border-x border-b border-slate-400 divide-x divide-slate-400 text-[10px]">
											<div className="p-3 flex flex-col justify-between h-20">
												<p className="font-bold uppercase text-[9px] tracking-wider text-slate-600">
													Vendor Acceptance
												</p>
												<p className="text-[9px] text-slate-400 border-t border-dashed border-slate-300 pt-1">
													Authorized Signature &amp; Stamp
												</p>
											</div>
											<div className="p-3 flex flex-col justify-between h-20 text-right">
												<p className="font-bold text-[10px] text-indigo-900">
													For Refrasynth Minerals &amp; Chemicals
												</p>
												<p className="text-[9px] text-slate-400 border-t border-dashed border-slate-300 pt-1">
													Authorized Signatory
												</p>
											</div>
										</div>

										<div className="pt-2 text-center text-[9px] text-slate-500">
											This is a Computer Generated Purchase Order • Refrasynth
											Purchase FMS
										</div>
									</div>
								</div>
							</div>
						</div>
					);
				})()}
		</div>
	);
};
