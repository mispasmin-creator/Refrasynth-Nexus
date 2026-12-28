import { closeOnBackdropClick } from "../utils/modal";
import React, { useState, useMemo } from "react";
import { PaginatedTable } from "../components/PaginatedTable";
import {
	LabTestingRecord,
	DeliveryRecord,
	MaterialReceiptRecord,
} from "../types";
import { StatusPill } from "../components/StatusPill";
import {
	FlaskConical,
	Plus,
	AlertCircle,
	CheckCircle2,
	FileText,
	X,
	Search,
	Filter,
	Clock,
} from "lucide-react";
import { formatDateStr } from "../utils/slaCalculator";

interface LabTestingPageProps {
	labTests: LabTestingRecord[];
	deliveries: DeliveryRecord[];
	receipts?: MaterialReceiptRecord[];
	searchTerm: string;
	onLogLabTest: (data: any) => Promise<void>;
}

export const LabTestingPage: React.FC<LabTestingPageProps> = ({
	labTests,
	deliveries,
	receipts = [],
	searchTerm,
	onLogLabTest,
}) => {
	const [activeTab, setActiveTab] = useState<"pending" | "history">(
		(window as any).initialTab("pending"),
	);
	const [showModal, setShowModal] = useState(false);
	const [selectedLiftNo, setSelectedLiftNo] = useState<string>("");
	const [localSearch, setLocalSearch] = useState("");
	const [statusFilter, setStatusFilter] = useState<
		"All" | "Pass" | "Fail" | "Conditional Pass"
	>("All");

	const [formData, setFormData] = useState({
		dateOfTest: new Date().toISOString().split("T")[0],
		status: "Pass",
		moisturePercent: "",
		bdPercent: "",
		apPercent: "",
		ironPercent: "",
		aluminaPercent: "",
		sieveAnalysis: "",
		loiPercent: "",
		sio2Percent: "",
		caoPercent: "",
		mgoPercent: "",
		tio2Percent: "",
		k2oNa2oPercent: "",
		freeIronPercent: "",
	});

	const [isSubmitting, setIsSubmitting] = useState(false);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);

	const testedLiftNumbers = useMemo(() => {
		const set = new Set<string>();
		(labTests || []).forEach((t) => {
			const ln = String(t.liftNumber || "").trim();
			if (ln) set.add(ln.toLowerCase());
		});
		return set;
	}, [labTests]);

	// Flow: Material Receipt -> Lab Testing. Only received lifts can be tested.
	const receivedLiftNumbers = useMemo(
		() =>
			new Set(
				(receipts || [])
					.map((r) =>
						String(r.liftNumber || "")
							.trim()
							.toLowerCase(),
					)
					.filter(Boolean),
			),
		[receipts],
	);

	const pendingLifts = useMemo(() => {
		return (deliveries || []).filter((d) => {
			const ln = String(d.liftNumber || "")
				.trim()
				.toLowerCase();
			return ln && receivedLiftNumbers.has(ln) && !testedLiftNumbers.has(ln);
		});
	}, [deliveries, testedLiftNumbers, receivedLiftNumbers]);

	const selectedDelivery = useMemo(() => {
		if (!selectedLiftNo) return null;
		return deliveries.find((d) => d.liftNumber === selectedLiftNo) || null;
	}, [selectedLiftNo, deliveries]);

	const resetForm = () => {
		setFormData({
			dateOfTest: new Date().toISOString().split("T")[0],
			status: "Pass",
			moisturePercent: "",
			bdPercent: "",
			apPercent: "",
			ironPercent: "",
			aluminaPercent: "",
			sieveAnalysis: "",
			loiPercent: "",
			sio2Percent: "",
			caoPercent: "",
			mgoPercent: "",
			tio2Percent: "",
			k2oNa2oPercent: "",
			freeIronPercent: "",
		});
		setErrorMsg(null);
	};

	const handleOpenModalForLift = (delivery: DeliveryRecord) => {
		setSelectedLiftNo(delivery.liftNumber);
		resetForm();
		setShowModal(true);
	};

	const handleCloseModal = () => {
		setShowModal(false);
		setSelectedLiftNo("");
		resetForm();
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!selectedLiftNo) {
			setErrorMsg("Please select a material lift number to test.");
			return;
		}
		setIsSubmitting(true);
		setErrorMsg(null);
		try {
			await onLogLabTest({
				liftNumber: selectedLiftNo,
				status: formData.status,
				dateOfTest: formData.dateOfTest,
				moisturePercent: parseFloat(formData.moisturePercent) || 0,
				bdPercent: parseFloat(formData.bdPercent) || 0,
				apPercent: parseFloat(formData.apPercent) || 0,
				ironPercent:
					formData.ironPercent.trim() === ""
						? null
						: Number(formData.ironPercent),
				aluminaPercent:
					formData.aluminaPercent.trim() === ""
						? null
						: Number(formData.aluminaPercent),
				sieveAnalysis: formData.sieveAnalysis,
				loiPercent: parseFloat(formData.loiPercent) || 0,
				sio2Percent: parseFloat(formData.sio2Percent) || 0,
				caoPercent: parseFloat(formData.caoPercent) || 0,
				mgoPercent: parseFloat(formData.mgoPercent) || 0,
				tio2Percent: parseFloat(formData.tio2Percent) || 0,
				k2oNa2oPercent: parseFloat(formData.k2oNa2oPercent) || 0,
				freeIronPercent: parseFloat(formData.freeIronPercent) || 0,
			});
			handleCloseModal();
		} catch (err: any) {
			setErrorMsg(err.message || "Failed to record lab test");
		} finally {
			setIsSubmitting(false);
		}
	};

	const effectiveSearch = (localSearch || searchTerm || "")
		.toLowerCase()
		.trim();

	const filteredPendingLifts = useMemo(() => {
		if (!effectiveSearch) return pendingLifts;
		return pendingLifts.filter(
			(d) =>
				(d.liftNumber || "").toLowerCase().includes(effectiveSearch) ||
				(d.poNumber || "").toLowerCase().includes(effectiveSearch) ||
				(d.partyName || "").toLowerCase().includes(effectiveSearch) ||
				(d.productName || "").toLowerCase().includes(effectiveSearch) ||
				(d.truckNo || "").toLowerCase().includes(effectiveSearch) ||
				(d.transporterName || "").toLowerCase().includes(effectiveSearch),
		);
	}, [pendingLifts, effectiveSearch]);

	const filteredHistory = useMemo(() => {
		return labTests.filter((item) => {
			if (
				statusFilter !== "All" &&
				(item.status || "").toLowerCase() !== statusFilter.toLowerCase()
			)
				return false;
			if (!effectiveSearch) return true;
			return (
				(item.liftNumber || "").toLowerCase().includes(effectiveSearch) ||
				(item.status || "").toLowerCase().includes(effectiveSearch) ||
				(item.sieveAnalysis || "").toLowerCase().includes(effectiveSearch)
			);
		});
	}, [labTests, statusFilter, effectiveSearch]);

	const inputCls =
		"w-full h-[34px] px-3 py-1 bg-slate-50 border border-slate-200 rounded-lg tabular-nums text-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:bg-white transition-all";

	return (
		<div data-workspace-tab={activeTab}
			className="flex flex-col bg-slate-50 p-3 gap-3"
			style={{ fontFamily: "Calibri, Arial, sans-serif" }}
		>
			<div className="flex items-center gap-3 shrink-0">
				<div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-800 flex items-center justify-center">
					<FlaskConical className="w-5 h-5" />
				</div>
				<h1 className="text-lg font-bold text-slate-800">
					Refractory Quality Lab Testing
				</h1>
			</div>
			<div className="bg-white rounded-xl border border-slate-200 flex flex-col min-h-0 shrink-0 overflow-hidden">
				<div className="p-2.5 border-b border-slate-200 flex items-center gap-2 min-w-0 [container-type:inline-size]">
					<div className="relative flex-1 min-w-0 max-w-[420px]">
						<Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-blue-700 pointer-events-none" />
						<input
							type="text"
							aria-label="Search records"
							placeholder="Search records..."
							value={localSearch}
							onChange={(e) => setLocalSearch(e.target.value)}
							className="w-full min-w-0 h-[34px] pl-9 pr-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-blue-500"
						/>
					</div>
					<div className="flex-1 min-w-0" />
					{activeTab === "history" && (
						<>
							<div className="hidden @[760px]:flex items-center shrink-0 h-[34px] bg-[var(--theme-wash)] border border-slate-200 rounded-lg p-0.5 gap-0.5">
								{(["All", "Pass", "Fail", "Conditional Pass"] as const).map(
									(st) => (
										<button
											key={st}
											type="button"
											onClick={() => setStatusFilter(st)}
											className={`h-full px-2 rounded-md whitespace-nowrap text-xs ${statusFilter === st ? "bg-white shadow-sm font-semibold text-slate-900" : "text-slate-600"}`}
										>
											{st}
										</button>
									),
								)}
							</div>
							<select
								aria-label="Status"
								value={statusFilter}
								onChange={(e) =>
									setStatusFilter(e.target.value as typeof statusFilter)
								}
								className="@[760px]:hidden h-[34px] min-w-0 max-w-[28%] rounded-lg border border-slate-200 text-xs bg-white"
							>
								{(["All", "Pass", "Fail", "Conditional Pass"] as const).map(
									(st) => (
										<option key={st}>{st}</option>
									),
								)}
							</select>
						</>
					)}
					<div className="hidden @[420px]:flex shrink-0 h-[34px] items-center bg-[var(--theme-wash)] border border-slate-200 rounded-lg p-0.5 gap-0.5">
						{(["pending", "history"] as const).map(
							(t) =>
								(window as any).allowedTab(t) && (
									<button
										key={t}
										type="button"
										onClick={() => setActiveTab(t)}
										className={`h-full px-2 rounded-md whitespace-nowrap text-xs ${activeTab === t ? "bg-white shadow-sm font-semibold text-slate-900" : "text-slate-600"}`}
									>
										{t === "pending"
											? `Pending Lab Test (${pendingLifts.length})`
											: `Test History (${labTests.length})`}
									</button>
								),
						)}
					</div>
					<select
						aria-label="Lab test tab"
						value={activeTab}
						onChange={(e) => setActiveTab(e.target.value as typeof activeTab)}
						className="@[420px]:hidden h-[34px] min-w-0 max-w-[45%] rounded-lg border border-slate-200 text-xs bg-white"
					>
						{(["pending", "history"] as const)
							.filter((t) => (window as any).allowedTab(t))
							.map((t) => (
								<option key={t} value={t}>
									{t === "pending"
										? `Pending Lab Test (${pendingLifts.length})`
										: `Test History (${labTests.length})`}
								</option>
							))}
					</select>
				</div>

				{/* TAB 1: PENDING */}
				{activeTab === "pending" && (
					<div className="overflow-x-auto shrink-0">
						<PaginatedTable
							paginationKey={JSON.stringify([
								activeTab,
								effectiveSearch,
								statusFilter,
							])}
							className="w-full border-collapse text-left text-xs"
						>
							<thead className="sticky top-0 bg-slate-100 z-20 shadow-xs border-b border-slate-300">
								<tr>
									<th className="sticky left-0 bg-slate-100 z-30 border-r border-slate-200 px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Action
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Lift Number
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										PO Reference
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Supplier Name
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Raw Material
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Truck Number
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										Qty (MT)
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Transporter
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Dispatch Date
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-center">
										Transit Status
									</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100 text-slate-600">
								{filteredPendingLifts.length === 0 ? (
									<tr>
										<td colSpan={10} className="text-center py-7">
											<div className="flex flex-col items-center justify-center space-y-2">
												<FlaskConical className="w-10 h-10 text-slate-300" />
												<p className="text-sm font-semibold text-slate-700">
													No Lifts Pending Lab Test
												</p>
												<p className="text-xs text-slate-400">
													All arrived material lifts have been lab-tested.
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
											<td className="sticky left-0 bg-white group-hover:bg-slate-50 z-10 border-r border-slate-200 px-3 py-1.5 whitespace-nowrap">
												<button
													type="button"
													onClick={() => handleOpenModalForLift(item)}
													className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-lg text-xs font-semibold shadow-xs hover:shadow transition-all cursor-pointer"
													title={`Log Lab Test for Lift ${item.liftNumber}`}
												>
													<Plus className="w-3.5 h-3.5" />
													<span>Log Lab Test</span>
												</button>
											</td>
											<td className="px-3 py-1.5 tabular-nums font-bold text-blue-600 whitespace-nowrap">
												{item.liftNumber}
											</td>
											<td className="px-3 py-1.5 tabular-nums font-medium text-slate-700 whitespace-nowrap">
												{item.poNumber || "-"}
											</td>
											<td className="px-3 py-1.5 font-medium text-slate-900 whitespace-nowrap">
												{item.partyName || "-"}
											</td>
											<td className="px-3 py-1.5 font-semibold text-slate-800 whitespace-nowrap">
												{item.productName || "-"}
											</td>
											<td className="px-3 py-1.5 tabular-nums text-slate-700 whitespace-nowrap">
												{item.truckNo || "-"}
											</td>
											<td className="px-3 py-1.5 tabular-nums text-right font-bold text-slate-900 whitespace-nowrap">
												{Number(item.qty || 0).toFixed(2)} MT
											</td>
											<td className="px-3 py-1.5 text-slate-600 whitespace-nowrap">
												{item.transporterName || "-"}
											</td>
											<td className="px-3 py-1.5 tabular-nums text-slate-500 whitespace-nowrap">
												{formatDateStr(item.timestamp)}
											</td>
											<td className="px-3 py-1.5 whitespace-nowrap text-center">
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

				{/* TAB 2: HISTORY */}
				{activeTab === "history" && (
					<div className="overflow-x-auto shrink-0">
						<PaginatedTable
							paginationKey={JSON.stringify([
								activeTab,
								effectiveSearch,
								statusFilter,
							])}
							className="w-full border-collapse text-left text-xs"
						>
							<thead className="sticky top-0 bg-slate-100 z-20 shadow-xs border-b border-slate-300">
								<tr>
									<th className="sticky left-0 bg-slate-100 z-30 border-r border-slate-200 px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Lift Number
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Test Date
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-center">
										Status
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										Moisture %
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										BD (g/cc)
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										AP %
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										Fe2O3 %
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										Alumina %
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										SiO2 %
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										LOI %
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										TiO2 %
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										CaO %
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										MgO %
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Sieve Grain Analysis
									</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100 text-slate-600">
								{filteredHistory.length === 0 ? (
									<tr>
										<td colSpan={14} className="text-center py-7">
											<div className="flex flex-col items-center justify-center space-y-2">
												<FileText className="w-10 h-10 text-slate-300" />
												<p className="text-sm font-semibold text-slate-700">
													No Lab Test Records Found
												</p>
												<p className="text-xs text-slate-400">
													Click "Log Lab Test" on a pending lift to record
													analysis results.
												</p>
											</div>
										</td>
									</tr>
								) : (
									filteredHistory.map((item, idx) => (
										<tr
											key={idx}
											className="hover:bg-slate-50/80 transition-colors"
										>
											<td className="sticky left-0 bg-white z-10 border-r border-slate-200 px-3 py-1.5 tabular-nums font-bold text-blue-600 whitespace-nowrap">
												{item.liftNumber}
											</td>
											<td className="px-3 py-1.5 tabular-nums text-slate-500 whitespace-nowrap">
												{formatDateStr(item.dateOfTest || item.timestamp)}
											</td>
											<td className="px-3 py-1.5 whitespace-nowrap text-center">
												<div className="flex justify-center">
													<StatusPill status={item.status} />
												</div>
											</td>
											<td className="px-3 py-1.5 tabular-nums text-right text-slate-700 whitespace-nowrap">
												{item.moisturePercent}%
											</td>
											<td className="px-3 py-1.5 tabular-nums text-right font-bold text-slate-900 whitespace-nowrap">
												{item.bdPercent}
											</td>
											<td className="px-3 py-1.5 tabular-nums text-right text-slate-700 whitespace-nowrap">
												{item.apPercent}%
											</td>
											<td
												className={`px-3 py-1.5 tabular-nums text-right font-semibold whitespace-nowrap ${item.ironPercent > 2.0 ? "text-rose-700" : "text-slate-700"}`}
											>
												{item.ironPercent}%
											</td>
											<td className="px-3 py-1.5 tabular-nums text-right font-semibold text-slate-700 whitespace-nowrap">
												{item.aluminaPercent}%
											</td>
											<td className="px-3 py-1.5 tabular-nums text-right text-slate-700 whitespace-nowrap">
												{item.sio2Percent}%
											</td>
											<td className="px-3 py-1.5 tabular-nums text-right text-slate-700 whitespace-nowrap">
												{item.loiPercent}%
											</td>
											<td className="px-3 py-1.5 tabular-nums text-right text-slate-500 whitespace-nowrap">
												{item.tio2Percent}%
											</td>
											<td className="px-3 py-1.5 tabular-nums text-right text-slate-500 whitespace-nowrap">
												{item.caoPercent}%
											</td>
											<td className="px-3 py-1.5 tabular-nums text-right text-slate-500 whitespace-nowrap">
												{item.mgoPercent}%
											</td>
											<td className="px-3 py-1.5 text-xs text-slate-500 max-w-xs truncate">
												{item.sieveAnalysis}
											</td>
										</tr>
									))
								)}
							</tbody>
						</PaginatedTable>
					</div>
				)}
			</div>

			{/* Lab Test Entry Modal */}
			{showModal && (
				<div
					onClick={(event) => closeOnBackdropClick(event, handleCloseModal)}
					className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in"
				>
					<div className="bg-white rounded-2xl border border-slate-200 max-w-[1000px] w-full p-4 shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden">
						<div className="flex shrink-0 items-center justify-between pb-3 border-b border-slate-100">
							<div className="flex items-center gap-2.5">
								<div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-sm shadow-blue-200">
									<FlaskConical className="w-4 h-4" />
								</div>
								<div>
									<h3 className="text-base font-bold text-slate-800">
										Record Sample Certificate of Analysis (COA)
									</h3>
									<p className="text-xs text-slate-500">
										Assays determine whether lift is cleared for plant unloading
									</p>
								</div>
							</div>
							<button
								type="button"
								onClick={handleCloseModal}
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
							onSubmit={handleSubmit}
							className="pt-3 space-y-3 text-xs min-h-0 overflow-y-auto"
						>
							{/* Lift & Date & Decision */}
							<div className="bg-slate-50 p-3 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
								<div>
									<label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
										Lift Number
									</label>
									<select
										value={selectedLiftNo}
										onChange={(e) => setSelectedLiftNo(e.target.value)}
										className="w-full h-[34px] px-3 py-1 bg-white border border-slate-200 rounded-lg text-slate-800 tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
									>
										<option value="">-- Select Lift Number --</option>
										{pendingLifts.length > 0 && (
											<optgroup label="Pending Lab Test">
												{pendingLifts.map((d) => (
													<option key={d.liftNumber} value={d.liftNumber}>
														{d.liftNumber} — {d.productName} (
														{d.truckNo || "No Truck"})
													</option>
												))}
											</optgroup>
										)}
									</select>
								</div>
								<div>
									<label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
										Test Execution Date
									</label>
									<input
										type="date"
										required
										value={formData.dateOfTest}
										onChange={(e) =>
											setFormData({ ...formData, dateOfTest: e.target.value })
										}
										className="w-full h-[34px] px-3 py-1 bg-white border border-slate-200 rounded-lg tabular-nums text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
									/>
								</div>
								<div>
									<label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
										Lab Decision
									</label>
									<select
										value={formData.status}
										onChange={(e) =>
											setFormData({ ...formData, status: e.target.value })
										}
										className="w-full h-[34px] px-3 py-1 bg-white border border-slate-200 rounded-lg text-slate-800 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
									>
										<option value="Pass">
											Pass (Within Plant Refractory Specs)
										</option>
										<option value="Fail">Fail (Out of Specification)</option>
										<option value="Conditional Pass">
											Conditional Pass (With Penalty)
										</option>
									</select>
								</div>
							</div>

							{/* Selected Lift Summary */}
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
											Truck / Qty
										</span>
										<span className="tabular-nums font-medium text-slate-800 block truncate">
											{selectedDelivery.truckNo || "-"} /{" "}
											{Number(selectedDelivery.qty || 0).toFixed(2)} MT
										</span>
									</div>
								</div>
							) : (
								<div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500 text-center font-medium">
									Select a lift above to view vehicle &amp; PO details
								</div>
							)}

							{/* Physical Parameters */}
							<div className="border border-slate-200 rounded-lg overflow-hidden">
								<div className="text-xs font-semibold text-blue-900 bg-[var(--theme-wash)] px-3 py-2">
									Physical &amp; Mineral Parameters
								</div>
								<div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3">
									<div>
										<label className="block text-xs font-medium text-slate-600 mb-1">
											Moisture % (Max 0.5%)
										</label>
										<input
											type="number"
											step="0.01"
											value={formData.moisturePercent}
											onChange={(e) =>
												setFormData({
													...formData,
													moisturePercent: e.target.value,
												})
											}
											className={inputCls}
										/>
									</div>
									<div>
										<label className="block text-xs font-medium text-slate-600 mb-1">
											Bulk Density (BD, g/cc)
										</label>
										<input
											type="number"
											step="0.01"
											value={formData.bdPercent}
											onChange={(e) =>
												setFormData({ ...formData, bdPercent: e.target.value })
											}
											className={inputCls}
										/>
									</div>
									<div>
										<label className="block text-xs font-medium text-slate-600 mb-1">
											Apparent Porosity (AP %)
										</label>
										<input
											type="number"
											step="0.1"
											value={formData.apPercent}
											onChange={(e) =>
												setFormData({ ...formData, apPercent: e.target.value })
											}
											className={inputCls}
										/>
									</div>
									<div>
										<label className="block text-xs font-medium text-slate-600 mb-1">
											Loss on Ignition (LOI %)
										</label>
										<input
											type="number"
											step="0.01"
											value={formData.loiPercent}
											onChange={(e) =>
												setFormData({ ...formData, loiPercent: e.target.value })
											}
											className={inputCls}
										/>
									</div>
								</div>
							</div>

							{/* Chemical Assays */}
							<div className="border border-slate-200 rounded-lg overflow-hidden">
								<div className="text-xs font-semibold text-blue-900 bg-[var(--theme-wash)] px-3 py-2">
									Chemical Assays (Oxides %)
								</div>
								<div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3">
									<div>
										<label className="block text-xs font-medium text-slate-600 mb-1">
											Fe2O3 (Iron %)
										</label>
										<input
											type="number"
											step="0.01"
											value={formData.ironPercent}
											onChange={(e) =>
												setFormData({
													...formData,
													ironPercent: e.target.value,
												})
											}
											className={inputCls}
										/>
									</div>
									<div>
										<label className="block text-xs font-medium text-slate-600 mb-1">
											Alumina (Al2O3 %)
										</label>
										<input
											type="number"
											step="0.01"
											value={formData.aluminaPercent}
											onChange={(e) =>
												setFormData({
													...formData,
													aluminaPercent: e.target.value,
												})
											}
											className={inputCls}
										/>
									</div>
									<div>
										<label className="block text-xs font-medium text-slate-600 mb-1">
											SiO2 % (Silica)
										</label>
										<input
											type="number"
											step="0.01"
											value={formData.sio2Percent}
											onChange={(e) =>
												setFormData({
													...formData,
													sio2Percent: e.target.value,
												})
											}
											className={inputCls}
										/>
									</div>
									<div>
										<label className="block text-xs font-medium text-slate-600 mb-1">
											TiO2 % (Titania)
										</label>
										<input
											type="number"
											step="0.01"
											value={formData.tio2Percent}
											onChange={(e) =>
												setFormData({
													...formData,
													tio2Percent: e.target.value,
												})
											}
											className={inputCls}
										/>
									</div>
									<div>
										<label className="block text-xs font-medium text-slate-600 mb-1">
											CaO % (Lime)
										</label>
										<input
											type="number"
											step="0.01"
											value={formData.caoPercent}
											onChange={(e) =>
												setFormData({ ...formData, caoPercent: e.target.value })
											}
											className={inputCls}
										/>
									</div>
									<div>
										<label className="block text-xs font-medium text-slate-600 mb-1">
											MgO % (Magnesia)
										</label>
										<input
											type="number"
											step="0.01"
											value={formData.mgoPercent}
											onChange={(e) =>
												setFormData({ ...formData, mgoPercent: e.target.value })
											}
											className={inputCls}
										/>
									</div>
									<div>
										<label className="block text-xs font-medium text-slate-600 mb-1">
											Alkalis (K2O+Na2O)
										</label>
										<input
											type="number"
											step="0.01"
											value={formData.k2oNa2oPercent}
											onChange={(e) =>
												setFormData({
													...formData,
													k2oNa2oPercent: e.target.value,
												})
											}
											className={inputCls}
										/>
									</div>
									<div>
										<label className="block text-xs font-medium text-slate-600 mb-1">
											Free Metallic Iron %
										</label>
										<input
											type="number"
											step="0.001"
											value={formData.freeIronPercent}
											onChange={(e) =>
												setFormData({
													...formData,
													freeIronPercent: e.target.value,
												})
											}
											className={inputCls}
										/>
									</div>
								</div>
							</div>

							<div className="border border-slate-200 rounded-lg p-3">
								<div>
									<label className="block text-xs font-medium text-slate-600 mb-1">
										Sieve Grain Analysis / Mesh
									</label>
									<textarea
										rows={2}
										value={formData.sieveAnalysis}
										onChange={(e) =>
											setFormData({
												...formData,
												sieveAnalysis: e.target.value,
											})
										}
										className="w-full min-h-[60px] max-h-[200px] resize-y px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-blue-500"
									/>
								</div>
							</div>

							{/* Actions */}
							<div className="sticky bottom-0 bg-white py-3 border-t border-slate-100 flex justify-end gap-2.5">
								<button
									type="button"
									onClick={handleCloseModal}
									className="bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-semibold px-4 py-2 cursor-pointer transition-colors"
								>
									Cancel
								</button>
								<button
									type="submit"
									disabled={isSubmitting}
									className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm rounded-lg shadow-sm shadow-blue-200 px-4 py-2 cursor-pointer transition-colors disabled:opacity-60"
								>
									<CheckCircle2 className="w-4 h-4" />
									<span>
										{isSubmitting
											? "Certifying..."
											: "Certify & Save Lab Results"}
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

export default LabTestingPage;
