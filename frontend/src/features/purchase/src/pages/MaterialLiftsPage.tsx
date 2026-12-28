import React, { useState, useMemo } from "react";
import { PaginatedTable } from "../components/PaginatedTable";
import {
	PoRecord,
	DeliveryRecord,
	LabTestingRecord,
	BiltyRecord,
	OrderCancelRecord,
	IndentRecord,
} from "../types";
import { StatusPill } from "../components/StatusPill";
import {
	Plus,
	Truck,
	FlaskConical,
	PackageCheck,
	FileText,
	Search,
	CheckCircle2,
} from "lucide-react";
import {
	formatDateStr,
	formatIndianCurrency,
	formatQuantity,
} from "../utils/slaCalculator";
import { Link } from "react-router-dom";

interface MaterialLiftsPageProps {
	pos?: PoRecord[];
	indents?: IndentRecord[];
	deliveries: DeliveryRecord[];
	labTests: LabTestingRecord[];
	biltyList: BiltyRecord[];
	orderCancels?: OrderCancelRecord[];
	searchTerm: string;
	onOpenLogLift?: (poNumber?: string) => void;
}

export const MaterialLiftsPage: React.FC<MaterialLiftsPageProps> = ({
	pos = [],
	indents = [],
	deliveries = [],
	labTests = [],
	biltyList = [],
	orderCancels = [],
	searchTerm: parentSearchTerm = "",
	onOpenLogLift,
}) => {
	// Mode: 'orders' (Active POs ready to lift with 'Create Lift' action) vs 'history' (Dispatched deliveries register)
	const [activeTab, setActiveTab] = useState<"orders" | "history">(
		(window as any).initialTab("orders"),
	);

	const [localSearch, setLocalSearch] = useState("");
	const [statusFilter, setStatusFilter] = useState<
		| "All"
		| "Lab Passed"
		| "Lab Pending"
		| "Lab Failed"
		| "Bilty Received"
		| "Bilty Pending"
	>("All");
	const [poFilter, setPoFilter] = useState<
		"All" | "Active" | "Partially Lifted"
	>("All");

	// 1. Compute live lifted & pending quantities for each PO, cross-referencing Planned 3 from Fms
	const computedPos = useMemo(() => {
		return (pos || []).map((po) => {
			const cleanIndent = String(po.indentNumber || "")
				.trim()
				.replace(/^PO-/i, "");
			const linkedIndent = (indents || []).find(
				(i) => i.riIndentNo === cleanIndent || i.riIndentNo === po.indentNumber,
			);
			const planned3 = String(
				po.planned3 || linkedIndent?.planned3 || "",
			).trim();

			const linkedDeliveries = (deliveries || []).filter(
				(d) =>
					d.poNumber === `PO-${cleanIndent}` ||
					d.poNumber === cleanIndent ||
					(d.partyName === po.partyName && d.productName === po.productName),
			);
			const computedTotalLifted = linkedDeliveries.reduce(
				(acc, curr) => acc + (Number(curr.qty) || 0),
				0,
			);

			const linkedCancels = (orderCancels || []).filter(
				(c) =>
					c.indentNo === cleanIndent ||
					c.indentNo === po.indentNumber ||
					c.indentNo === `PO-${cleanIndent}`,
			);
			const computedOrderCancelQty = linkedCancels.reduce(
				(acc, curr) => acc + (Number(curr.qty) || 0),
				0,
			);

			const computedPending = Math.max(
				0,
				Number(po.quantity || 0) - computedTotalLifted - computedOrderCancelQty,
			);

			let computedStatus = po.status || "Active";
			if (computedOrderCancelQty >= Number(po.quantity || 0)) {
				computedStatus = "Cancelled";
			} else if (computedTotalLifted >= Number(po.quantity || 0)) {
				computedStatus = "Completed";
			} else if (computedTotalLifted > 0) {
				computedStatus = "Partially Lifted";
			} else {
				computedStatus = "Active";
			}

			return {
				...po,
				cleanIndent,
				planned3,
				computedTotalLifted,
				computedOrderCancelQty,
				computedPending,
				computedStatus,
			};
		});
	}, [pos, indents, deliveries, orderCancels]);

	// Active POs with remaining quantity are ready for lifting. Supabase no
	// longer depends on the legacy Google Sheet Planned 3 formula.
	const pendingPos = useMemo(() => {
		return computedPos.filter((p) => {
			const hasPendingQty = p.computedPending > 0;
			const notCancelled = p.computedStatus !== "Cancelled";
			return hasPendingQty && notCancelled;
		});
	}, [computedPos]);

	// Filtered pending PO entries based on search & filter
	const filteredPendingPos = useMemo(() => {
		const q = (localSearch || parentSearchTerm || "").toLowerCase().trim();
		return pendingPos.filter((item) => {
			if (poFilter !== "All" && item.computedStatus !== poFilter) return false;
			if (!q) return true;
			return (
				`PO-${item.cleanIndent}`.toLowerCase().includes(q) ||
				(item.indentNumber || "").toLowerCase().includes(q) ||
				(item.partyName || "").toLowerCase().includes(q) ||
				(item.productName || "").toLowerCase().includes(q) ||
				(item.typeOfDelivery || "").toLowerCase().includes(q)
			);
		});
	}, [pendingPos, localSearch, parentSearchTerm, poFilter]);

	// 2. Cross-reference Lab Test status and Bilty status for dispatched lifts history
	const labMap = useMemo(() => {
		const m = new Map<string, LabTestingRecord>();
		labTests.forEach((l) => m.set(l.liftNumber, l));
		return m;
	}, [labTests]);

	const biltyMap = useMemo(() => {
		const m = new Map<string, BiltyRecord>();
		biltyList.forEach((b) => m.set(b.liftNumber, b));
		return m;
	}, [biltyList]);

	const enrichedDeliveries = useMemo(() => {
		return (deliveries || []).map((d) => {
			const lab = labMap.get(d.liftNumber);
			const bilty =
				biltyMap.get(d.liftNumber) ||
				(d.biltyCopy ? { biltyNo: d.biltyCopy } : null);

			return {
				...d,
				labStatus: lab ? lab.status : "Pending",
				biltyStatus: bilty ? "Received" : "Pending",
			};
		});
	}, [deliveries, labMap, biltyMap]);

	const filteredDeliveries = useMemo(() => {
		const q = (localSearch || parentSearchTerm || "").toLowerCase().trim();
		return enrichedDeliveries.filter((item) => {
			// Status Filter
			if (statusFilter === "Lab Passed" && item.labStatus !== "Pass")
				return false;
			if (statusFilter === "Lab Pending" && item.labStatus !== "Pending")
				return false;
			if (statusFilter === "Lab Failed" && item.labStatus !== "Fail")
				return false;
			if (statusFilter === "Bilty Received" && item.biltyStatus !== "Received")
				return false;
			if (statusFilter === "Bilty Pending" && item.biltyStatus !== "Pending")
				return false;

			if (!q) return true;
			return (
				(item.liftNumber || "").toLowerCase().includes(q) ||
				(item.poNumber || "").toLowerCase().includes(q) ||
				(item.partyName || "").toLowerCase().includes(q) ||
				(item.productName || "").toLowerCase().includes(q) ||
				(item.truckNo || "").toLowerCase().includes(q) ||
				(item.transporterName || "").toLowerCase().includes(q) ||
				(item.driverContact || "").toLowerCase().includes(q) ||
				(item.billNo || "").toLowerCase().includes(q) ||
				(item.areaLifting || "").toLowerCase().includes(q)
			);
		});
	}, [enrichedDeliveries, statusFilter, localSearch, parentSearchTerm]);

	const orderFilters = (["All", "Active", "Partially Lifted"] as const).map(
		(label) => ({
			label,
			count: pendingPos.filter(
				(p) => label === "All" || p.computedStatus === label,
			).length,
		}),
	);
	const historyFilters = (
		[
			"All",
			"Lab Passed",
			"Lab Pending",
			"Lab Failed",
			"Bilty Received",
			"Bilty Pending",
		] as const
	).map((label) => ({
		label,
		count: enrichedDeliveries.filter(
			(d) =>
				label === "All" ||
				(label === "Lab Passed" && d.labStatus === "Pass") ||
				(label === "Lab Pending" && d.labStatus === "Pending") ||
				(label === "Lab Failed" && d.labStatus === "Fail") ||
				(label === "Bilty Received" && d.biltyStatus === "Received") ||
				(label === "Bilty Pending" && d.biltyStatus === "Pending"),
		).length,
	}));
	const filters = activeTab === "orders" ? orderFilters : historyFilters;
	const currentFilter = activeTab === "orders" ? poFilter : statusFilter;
	const changeFilter = (value: string) => {
		if (activeTab === "orders") setPoFilter(value as typeof poFilter);
		else setStatusFilter(value as typeof statusFilter);
	};
	const allowedOrders = (window as any).allowedTab("orders");
	const allowedHistory = (window as any).allowedTab("history");
	const pill = (selected: boolean) =>
		`h-full min-w-0 truncate whitespace-nowrap rounded-full px-2 text-[11px] transition-colors ${selected ? "bg-white text-slate-900 shadow-sm font-semibold" : "text-slate-600 hover:text-slate-900"}`;

	return (
		<div data-workspace-tab={activeTab}
			className="h-full min-w-0 flex flex-col bg-white p-3 gap-3"
			style={{ fontFamily: "Calibri, Arial, sans-serif" }}
		>
			<style>{`
        .material-lifts-toolbar { container-type: inline-size; }
        .material-lifts-table-scroll table { width: max-content !important; min-width: max-content !important; table-layout: auto !important; }
        .material-lifts-table-scroll table th, .material-lifts-table-scroll table td { white-space: nowrap !important; overflow-wrap: normal !important; word-break: normal !important; }
        .material-lifts-filter-select, .material-lifts-tab-select { display: none; }
        @container (max-width: 1120px) { .material-lifts-history-filters { display: none !important; } .material-lifts-history-select { display: block; } }
        @container (max-width: 700px) { .material-lifts-filter-pills { display: none !important; } .material-lifts-filter-select { display: block; } }
        @container (max-width: 480px) { .material-lifts-tab-pills { display: none !important; } .material-lifts-tab-select { display: block; } }
      `}</style>
			<div className="flex items-center gap-2 shrink-0">
				<div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center text-blue-700 shrink-0">
					<Truck className="w-5 h-5" />
				</div>
				<h1 className="text-lg font-semibold text-slate-800 leading-tight">
					Material Lifts &amp; Dispatch Register
				</h1>
			</div>
			<div className="material-lifts-toolbar min-w-0 shrink-0 rounded-lg border border-slate-200 bg-white p-2">
				<div className="flex flex-nowrap items-center gap-2 min-w-0">
					<div className="relative flex-1 min-w-0 max-w-[420px] h-[34px]">
						<Search className="w-4 h-4 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
						<input
							aria-label="Search records"
							type="search"
							placeholder="Search..."
							value={localSearch}
							onChange={(e) => setLocalSearch(e.target.value)}
							className="w-full min-w-0 h-full pl-7 pr-1 rounded-md border border-slate-200 text-xs outline-none focus:border-blue-400"
						/>
					</div>
					<div className="flex-1 min-w-0" />
					<div
						className={`material-lifts-filter-pills ${activeTab === "history" ? "material-lifts-history-filters" : ""} flex shrink-0 h-[34px] items-center gap-0.5 rounded-full border border-slate-200 bg-slate-100 p-0.5`}
					>
						{filters.map((f) => (
							<button
								key={f.label}
								type="button"
								aria-pressed={currentFilter === f.label}
								onClick={() => changeFilter(f.label)}
								className={pill(currentFilter === f.label)}
							>
								{f.label} ({f.count})
							</button>
						))}
					</div>
					<select
						aria-label="Status filter"
						value={currentFilter}
						onChange={(e) => changeFilter(e.target.value)}
						className={`material-lifts-filter-select ${activeTab === "history" ? "material-lifts-history-select" : ""} h-[34px] min-w-0 max-w-[35%] rounded-md border border-slate-200 bg-slate-100 px-1 text-xs text-slate-700`}
					>
						{filters.map((f) => (
							<option key={f.label} value={f.label}>
								{f.label} ({f.count})
							</option>
						))}
					</select>
					<div className="material-lifts-tab-pills flex shrink-0 h-[34px] items-center gap-0.5 rounded-full border border-slate-200 bg-slate-100 p-0.5">
						{allowedOrders && (
							<button
								type="button"
								aria-pressed={activeTab === "orders"}
								onClick={() => setActiveTab("orders")}
								className={pill(activeTab === "orders")}
							>
								Orders To Lift ({pendingPos.length})
							</button>
						)}
						{allowedHistory && (
							<button
								type="button"
								aria-pressed={activeTab === "history"}
								onClick={() => setActiveTab("history")}
								className={pill(activeTab === "history")}
							>
								Dispatched Register ({deliveries.length})
							</button>
						)}
					</div>
					<select
						aria-label="Register view"
						value={activeTab}
						onChange={(e) => setActiveTab(e.target.value as typeof activeTab)}
						className="material-lifts-tab-select h-[34px] min-w-0 max-w-[40%] rounded-md border border-slate-200 bg-slate-100 px-1 text-xs text-slate-700"
					>
						{allowedOrders && (
							<option value="orders">
								Orders To Lift ({pendingPos.length})
							</option>
						)}
						{allowedHistory && (
							<option value="history">
								Dispatched Register ({deliveries.length})
							</option>
						)}
					</select>
				</div>
			</div>

			{/* Main Content Area */}
			{activeTab === "orders" ? (
				/* ========================================================================= */
				/* TAB 1: ORDERS READY TO LIFT (ENTRIES SHOW WITH "CREATE LIFT" ACTION)       */
				/* ========================================================================= */
				<div className="bg-white rounded-lg border border-slate-200 flex flex-col min-h-0 min-w-0 overflow-hidden">
					<div className="material-lifts-table-scroll overflow-x-auto overflow-y-auto flex-1 min-w-0 max-w-full">
						<PaginatedTable
							paginationKey={JSON.stringify([
								activeTab,
								localSearch,
								parentSearchTerm,
								statusFilter,
								poFilter,
							])}
							className="w-max min-w-max border-collapse text-left text-xs whitespace-nowrap"
						>
							<thead className="sticky top-0 bg-[#edf2f8] z-20 shadow-xs border-b border-slate-300">
								<tr>
									<th className="bg-[#edf2f8] border-r border-slate-200 px-3 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap">
										Action
									</th>
									<th className="px-3 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap">
										PO Number
									</th>
									<th className="px-3 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap">
										Party / Supplier
									</th>
									<th className="px-3 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap">
										Raw Material
									</th>
									<th className="px-3 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap text-right">
										PO Qty
									</th>
									<th className="px-3 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap text-right">
										Already Lifted
									</th>
									<th className="px-3 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap text-right">
										Pending To Lift
									</th>
									<th className="px-3 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap text-right">
										Rate / MT
									</th>
									<th className="px-3 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap">
										Delivery Basis
									</th>
									<th className="px-3 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap">
										Planned Date
									</th>
									<th className="px-3 py-2 font-bold text-slate-700 text-[11px] whitespace-nowrap text-center">
										Status
									</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100 text-slate-600">
								{filteredPendingPos.length === 0 ? (
									<tr>
										<td colSpan={11} className="text-center py-16">
											<div className="flex flex-col items-center justify-center space-y-2">
												<CheckCircle2 className="w-10 h-10 text-emerald-400" />
												<p className="text-sm font-semibold text-slate-700">
													All Purchase Orders Lifted
												</p>
												<p className="text-xs text-slate-400">
													No pending PO balances waiting for dispatch. Create a
													new PO to log lifts.
												</p>
											</div>
										</td>
									</tr>
								) : (
									filteredPendingPos.map((item) => (
										<tr
											key={item.indentNumber}
											className="hover:bg-slate-50/80 transition-colors group"
										>
											{/* Action Column: "Create Lift" Option */}
											<td className="bg-white group-hover:bg-slate-50 border-r border-slate-200 px-3 py-1.5 whitespace-nowrap">
												<button
													type="button"
													disabled={!onOpenLogLift}
													onClick={() =>
														onOpenLogLift?.(`PO-${item.cleanIndent}`)
													}
													className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 active:scale-95 text-white rounded-lg text-xs font-semibold shadow-xs hover:shadow transition-all cursor-pointer"
													title={
														onOpenLogLift
															? `Create Material Lift for PO-${item.cleanIndent}`
															: "Write access required"
													}
												>
													<Plus className="w-3.5 h-3.5" />
													<span>Create Lift</span>
												</button>
											</td>
											<td className="px-3 py-1.5 tabular-nums font-bold text-blue-700 whitespace-nowrap">
												PO-{item.cleanIndent}
											</td>
											<td className="px-3 py-1.5 font-medium text-slate-900 whitespace-nowrap">
												{item.partyName}
											</td>
											<td className="px-3 py-1.5 font-semibold text-slate-800 whitespace-nowrap">
												{item.productName}
											</td>
											<td className="px-3 py-1.5 tabular-nums text-right font-bold text-slate-900 whitespace-nowrap">
												{formatQuantity(item.quantity)}
											</td>
											<td className="px-3 py-1.5 tabular-nums text-right font-semibold text-emerald-700 whitespace-nowrap">
												{formatQuantity(item.computedTotalLifted)}
											</td>
											<td className="px-3 py-1.5 tabular-nums text-right font-bold text-amber-700 whitespace-nowrap">
												{formatQuantity(item.computedPending)}
											</td>
											<td className="px-3 py-1.5 tabular-nums text-right text-slate-800 whitespace-nowrap">
												{formatIndianCurrency(item.rate)}
											</td>
											<td className="px-3 py-1.5 whitespace-nowrap font-medium text-slate-700">
												{item.typeOfDelivery || "FOR"}
											</td>
											<td className="px-3 py-1.5 whitespace-nowrap tabular-nums text-slate-700">
												{formatDateStr(item.planned3) || "-"}
											</td>
											<td className="px-3 py-1.5 whitespace-nowrap text-center">
												<StatusPill
													status={item.computedStatus}
													label={item.computedStatus}
												/>
											</td>
										</tr>
									))
								)}
							</tbody>
						</PaginatedTable>
					</div>
				</div>
			) : (
				/* ========================================================================= */
				/* TAB 2: DISPATCHED SHIPMENTS REGISTER (HISTORY OF LOGGED DELIVERIES)      */
				/* ========================================================================= */
				<div className="bg-white rounded-lg border border-slate-200 flex flex-col min-h-0 min-w-0 overflow-hidden">
					<div className="material-lifts-table-scroll overflow-x-auto overflow-y-auto flex-1 min-w-0 max-w-full">
						<PaginatedTable
							paginationKey={JSON.stringify([
								activeTab,
								localSearch,
								parentSearchTerm,
								statusFilter,
								poFilter,
							])}
							className="w-max min-w-max border-collapse text-left text-xs whitespace-nowrap"
						>
							<thead className="sticky top-0 bg-[#edf2f8] z-20 shadow-xs border-b border-slate-300">
								<tr>
									<th className="bg-[#edf2f8] border-r border-slate-200 px-3 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Action
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Lift No.
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Dispatch Date
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										PO Ref
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Supplier
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Raw Material
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap text-right">
										Lifted Qty
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Truck No.
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Transporter
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap">
										Driver Contact
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap text-center">
										Transit Status
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap text-center">
										Lab Status
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 text-[11px] whitespace-nowrap text-center">
										Bilty Status
									</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100 text-slate-600">
								{filteredDeliveries.length === 0 ? (
									<tr>
										<td colSpan={13} className="text-center py-16">
											<div className="flex flex-col items-center justify-center space-y-2">
												<FileText className="w-10 h-10 text-slate-300" />
												<p className="text-sm font-semibold text-slate-700">
													No Material Lifts Logged
												</p>
												<p className="text-xs text-slate-400">
													Create a lift from the "Orders To Lift" tab to
													dispatch shipments.
												</p>
											</div>
										</td>
									</tr>
								) : (
									filteredDeliveries.map((item) => (
										<tr
											key={item.liftNumber}
											className="hover:bg-slate-50/80 transition-colors group"
										>
											{/* Action Column */}
											<td className="bg-white group-hover:bg-slate-50 border-r border-slate-200 px-3 py-1.5 whitespace-nowrap">
												<div className="flex items-center gap-1.5">
													<Link
														to="/material-receipt"
														title="Record Weighbridge Slip"
														className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg shadow-sm hover:shadow-sm transition-all bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
													>
														<PackageCheck className="w-3.5 h-3.5" />
														<span>Receipt</span>
													</Link>
													<Link
														to="/lab-testing"
														title="Submit Refractory Lab Test"
														className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg shadow-sm hover:shadow-sm transition-all bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200"
													>
														<FlaskConical className="w-3.5 h-3.5" />
														<span>Lab</span>
													</Link>
												</div>
											</td>
											<td className="px-3 py-1.5 tabular-nums font-bold text-blue-700 whitespace-nowrap">
												{item.liftNumber}
											</td>
											<td className="px-3 py-1.5 tabular-nums text-slate-500 whitespace-nowrap">
												{formatDateStr(item.timestamp)}
											</td>
											<td className="px-3 py-1.5 tabular-nums text-slate-700 whitespace-nowrap">
												{item.poNumber}
											</td>
											<td className="px-3 py-1.5 font-medium text-slate-900 whitespace-nowrap">
												{item.partyName}
											</td>
											<td className="px-3 py-1.5 font-semibold text-slate-900 whitespace-nowrap">
												{item.productName}
											</td>
											<td className="px-3 py-1.5 tabular-nums text-right font-bold text-slate-900 whitespace-nowrap">
												{formatQuantity(item.qty)}
											</td>
											<td className="px-3 py-1.5 tabular-nums font-bold text-slate-800 whitespace-nowrap">
												{item.truckNo}
											</td>
											<td className="px-3 py-1.5 text-slate-700 whitespace-nowrap">
												{item.transporterName}
											</td>
											<td className="px-3 py-1.5 tabular-nums text-slate-500 whitespace-nowrap">
												{item.driverNo || "-"}
											</td>
											<td className="px-3 py-1.5 whitespace-nowrap text-center">
												<StatusPill status={item.status2 || "In Transit"} />
											</td>
											<td className="px-3 py-1.5 whitespace-nowrap text-center">
												<StatusPill
													status={item.labStatus}
													label={
														item.labStatus === "Pass"
															? "Lab Passed"
															: item.labStatus === "Fail"
																? "Lab Failed"
																: "Pending Test"
													}
												/>
											</td>
											<td className="px-3 py-1.5 whitespace-nowrap text-center">
												<span
													className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
														item.biltyStatus === "Received"
															? "bg-emerald-50 text-emerald-700 border-emerald-200"
															: "bg-amber-50 text-amber-700 border-amber-200"
													}`}
												>
													{item.biltyStatus === "Received"
														? "Bilty Recd"
														: "Pending"}
												</span>
											</td>
										</tr>
									))
								)}
							</tbody>
						</PaginatedTable>
					</div>
				</div>
			)}
		</div>
	);
};
