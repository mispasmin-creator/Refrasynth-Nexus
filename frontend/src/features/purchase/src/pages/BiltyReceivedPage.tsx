import { closeOnBackdropClick } from "../utils/modal";
import React, { useState, useMemo } from "react";
import { PaginatedTable } from "../components/PaginatedTable";
import { BiltyRecord, DeliveryRecord, LabTestingRecord } from "../types";
import {
	FileCheck2,
	Plus,
	AlertCircle,
	CheckCircle2,
	FileText,
	FileImage,
	X,
	Search,
	ExternalLink,
	Upload,
} from "lucide-react";
import { formatDateStr } from "../utils/slaCalculator";

interface BiltyReceivedPageProps {
	biltyList: BiltyRecord[];
	deliveries: DeliveryRecord[];
	labTests: LabTestingRecord[];
	searchTerm: string;
	onLogBilty: (data: any) => Promise<void>;
	onUploadFile?: (file: File) => Promise<{ success: boolean; fileUrl: string }>;
}

export const BiltyReceivedPage: React.FC<BiltyReceivedPageProps> = ({
	biltyList,
	deliveries,
	labTests,
	searchTerm,
	onLogBilty,
	onUploadFile,
}) => {
	const [activeTab, setActiveTab] = useState<"pending" | "history">(
		(window as any).initialTab("pending"),
	);
	const [showModal, setShowModal] = useState(false);
	const [selectedLiftNo, setSelectedLiftNo] = useState<string>("");
	const [localSearch, setLocalSearch] = useState("");

	const [formData, setFormData] = useState({
		biltyNo: "",
		biltyDate: new Date().toISOString().split("T")[0],
		biltyCopy: "",
		freightAmount: "",
		notes: "",
	});

	const [uploadingFile, setUploadingFile] = useState(false);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);

	// Map of logged Bilty records by lift number
	const loggedBiltyLifts = useMemo(() => {
		const set = new Set<string>();
		(biltyList || []).forEach((b) => {
			const ln = String(b.liftNumber || "").trim();
			if (ln) set.add(ln.toLowerCase());
		});
		return set;
	}, [biltyList]);

	// Flow: Material Receipt -> Lab Testing -> Bilty. Only lab-tested lifts need a Bilty copy.
	const testedLiftNumbers = useMemo(
		() =>
			new Set(
				(labTests || [])
					.map((l) =>
						String(l.liftNumber || "")
							.trim()
							.toLowerCase(),
					)
					.filter(Boolean),
			),
		[labTests],
	);

	const pendingLiftsForBilty = useMemo(() => {
		return (deliveries || []).filter((d) => {
			const ln = String(d.liftNumber || "")
				.trim()
				.toLowerCase();
			if (!ln) return false;
			if (!testedLiftNumbers.has(ln)) return false;
			// Exclude if bilty is already logged
			if (loggedBiltyLifts.has(ln)) return false;
			return true;
		});
	}, [deliveries, loggedBiltyLifts, testedLiftNumbers]);

	// Currently selected delivery record
	const selectedDelivery = useMemo(() => {
		if (!selectedLiftNo) return null;
		return deliveries.find((d) => d.liftNumber === selectedLiftNo) || null;
	}, [selectedLiftNo, deliveries]);

	// Selected lift's lab test result (if available)
	const selectedLabTest = useMemo(() => {
		if (!selectedLiftNo) return null;
		return labTests.find((l) => l.liftNumber === selectedLiftNo) || null;
	}, [selectedLiftNo, labTests]);

	const resetForm = () => {
		setFormData({
			biltyNo: "",
			biltyDate: new Date().toISOString().split("T")[0],
			biltyCopy: "",
			freightAmount: "",
			notes: "",
		});
		setErrorMsg(null);
	};

	const handleOpenModalForLift = (delivery: DeliveryRecord) => {
		setSelectedLiftNo(delivery.liftNumber);
		// Pre-fill biltyCopy if present on delivery record
		setFormData({
			biltyNo: delivery.billNo || "",
			biltyDate: new Date().toISOString().split("T")[0],
			biltyCopy: delivery.biltyCopy || "",
			freightAmount: "",
			notes: "",
		});
		setErrorMsg(null);
		setShowModal(true);
	};

	const handleCloseModal = () => {
		setShowModal(false);
		setSelectedLiftNo("");
		resetForm();
	};

	const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		if (!file) return;

		if (onUploadFile) {
			setUploadingFile(true);
			try {
				const res = await onUploadFile(file);
				if (res.success && res.fileUrl) {
					setFormData((prev) => ({ ...prev, biltyCopy: res.fileUrl }));
				}
			} catch (err: any) {
				setErrorMsg(`Drive upload failed: ${err.message}`);
			} finally {
				setUploadingFile(false);
			}
		} else {
			// Mock / fallback preview
			setFormData((prev) => ({ ...prev, biltyCopy: file.name }));
		}
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!selectedLiftNo) {
			setErrorMsg("Please select a material lift number.");
			return;
		}
		if (!formData.biltyNo.trim()) {
			setErrorMsg("Please enter the Bilty / Lorry Receipt (LR) Number.");
			return;
		}

		setIsSubmitting(true);
		setErrorMsg(null);

		try {
			await onLogBilty({
				liftNumber: selectedLiftNo,
				biltyNo: formData.biltyNo,
				biltyCopy: formData.biltyCopy,
				biltyDate: formData.biltyDate,
				freightAmount: parseFloat(formData.freightAmount) || 0,
				transporterName: selectedDelivery?.transporterName || "",
				truckNo: selectedDelivery?.truckNo || "",
			});
			handleCloseModal();
		} catch (err: any) {
			setErrorMsg(err.message || "Failed to record Bilty LR details");
		} finally {
			setIsSubmitting(false);
		}
	};

	const effectiveSearch = (localSearch || searchTerm || "")
		.toLowerCase()
		.trim();

	const filteredPendingLifts = useMemo(() => {
		if (!effectiveSearch) return pendingLiftsForBilty;
		return pendingLiftsForBilty.filter(
			(d) =>
				(d.liftNumber || "").toLowerCase().includes(effectiveSearch) ||
				(d.poNumber || "").toLowerCase().includes(effectiveSearch) ||
				(d.partyName || "").toLowerCase().includes(effectiveSearch) ||
				(d.productName || "").toLowerCase().includes(effectiveSearch) ||
				(d.truckNo || "").toLowerCase().includes(effectiveSearch) ||
				(d.transporterName || "").toLowerCase().includes(effectiveSearch),
		);
	}, [pendingLiftsForBilty, effectiveSearch]);

	const filteredHistory = useMemo(() => {
		return biltyList.filter((item) => {
			if (!effectiveSearch) return true;
			return (
				(item.liftNumber || "").toLowerCase().includes(effectiveSearch) ||
				(item.biltyNo || "").toLowerCase().includes(effectiveSearch) ||
				(item.biltyCopy || "").toLowerCase().includes(effectiveSearch)
			);
		});
	}, [biltyList, effectiveSearch]);

	return (
		<div data-workspace-tab={activeTab}
			style={{ fontFamily: "Calibri, Arial, sans-serif" }}
			className="flex flex-col bg-[var(--theme-wash)] p-3 gap-3 min-w-0 w-full"
		>
			<style>{`
                .bilty-table-scroll table { width: max-content !important; min-width: max-content !important; table-layout: auto !important; }
                .bilty-table-scroll th, .bilty-table-scroll td, .bilty-table-scroll td span, .bilty-table-scroll td a, .bilty-table-scroll td button { white-space: nowrap !important; overflow-wrap: normal !important; word-break: normal !important; }
                .bilty-table-scroll th:first-child, .bilty-table-scroll td:first-child { position: static !important; left: auto !important; }
            `}</style>
			<div className="flex items-center gap-3 shrink-0 px-1 py-2">
				<div className="w-9 h-9 rounded-lg bg-[var(--theme-tint)] flex items-center justify-center text-[var(--theme-link)]">
					<FileCheck2 className="w-5 h-5" />
				</div>
				<h1 className="text-lg font-bold text-slate-800">
					Bilty Received &amp; LR Registry
				</h1>
			</div>
			<div className="bg-white rounded-lg border border-slate-200 flex flex-col min-h-0 min-w-0 w-full shrink-0 overflow-hidden">
				<div className="p-2 border-b border-slate-200 flex items-center gap-2 min-w-0">
					<div className="relative flex-1 min-w-0 max-w-md">
						<Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
						<input
							type="text"
							placeholder={
								activeTab === "pending"
									? "Search pending lifts by Lift No, PO, Vendor, Truck, Transporter..."
									: "Search bilty history by Lift No, Bilty No..."
							}
							value={localSearch}
							onChange={(e) => setLocalSearch(e.target.value)}
							className="w-full min-w-0 h-[34px] pl-8 pr-2 border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-[#28548e]"
						/>
					</div>
					<div className="flex-1" />
					<div className="hidden lg:flex shrink-0 items-center h-[34px] bg-[var(--theme-wash)] border border-slate-200 rounded-lg p-0.5 gap-0.5 text-xs">
						{(
							[
								{
									key: "pending",
									label: "Pending Bilty",
									count: pendingLiftsForBilty.length,
								},
								{
									key: "history",
									label: "Bilty Register History",
									count: biltyList.length,
								},
							] as const
						)
							.filter((t) => (window as any).allowedTab(t.key))
							.map((t) => (
								<button
									key={t.key}
									type="button"
									onClick={() => setActiveTab(t.key)}
									className={`h-full px-3 whitespace-nowrap rounded-md cursor-pointer ${activeTab === t.key ? "bg-white text-slate-800 shadow-sm font-semibold" : "text-slate-600"}`}
								>
									{t.label} ({t.count})
								</button>
							))}
					</div>
					<select
						aria-label="Bilty register tab"
						value={activeTab}
						onChange={(e) =>
							setActiveTab(e.target.value as "pending" | "history")
						}
						className="lg:hidden h-[34px] max-w-[65%] min-w-0 rounded-md border border-slate-200 bg-[var(--theme-wash)] text-xs px-1"
					>
						{(window as any).allowedTab("pending") && (
							<option value="pending">
								Pending Bilty ({pendingLiftsForBilty.length})
							</option>
						)}
						{(window as any).allowedTab("history") && (
							<option value="history">
								Bilty Register History ({biltyList.length})
							</option>
						)}
					</select>
				</div>

				{/* TAB 1: PENDING BILTY */}
				{activeTab === "pending" && (
					<div className="bilty-table-scroll overflow-x-auto shrink-0 min-w-0 w-full">
						<PaginatedTable
							paginationKey={JSON.stringify([activeTab, effectiveSearch])}
							className="w-max border-collapse text-left text-xs whitespace-nowrap"
						>
							<thead className="sticky top-0 bg-slate-100 z-20 shadow-xs border-b border-slate-300">
								<tr>
									<th className="bg-slate-100 border-r border-slate-200 px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Action
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Lift Number
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										PO Reference
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Vendor / Party Name
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Raw Material
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Truck Number
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-right">
										Quantity (MT)
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Transporter
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap text-center">
										Lab Test Result
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Dispatch Date
									</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100 text-slate-600">
								{filteredPendingLifts.length === 0 ? (
									<tr>
										<td colSpan={10} className="text-center py-8">
											<div className="flex flex-col items-center justify-center space-y-2">
												<FileCheck2 className="w-10 h-10 text-slate-300" />
												<p className="text-sm font-semibold text-slate-700">
													No Pending Bilty Uploads
												</p>
												<p className="text-xs text-slate-400">
													All arrived material lifts have Bilty copies logged.
												</p>
											</div>
										</td>
									</tr>
								) : (
									filteredPendingLifts.map((item) => {
										const lab = labTests.find(
											(l) => l.liftNumber === item.liftNumber,
										);
										return (
											<tr
												key={item.liftNumber}
												className="hover:bg-slate-50/80 transition-colors group"
											>
												<td className="bg-white group-hover:bg-slate-50 border-r border-slate-200 px-3 py-1.5 whitespace-nowrap">
													<button
														type="button"
														onClick={() => handleOpenModalForLift(item)}
														className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] active:scale-95 text-white rounded-lg text-xs font-semibold shadow-xs hover:shadow transition-all cursor-pointer"
														title={`Log Bilty for Lift ${item.liftNumber}`}
													>
														<Plus className="w-3.5 h-3.5" />
														<span>Upload Bilty LR</span>
													</button>
												</td>
												<td className="px-3 py-1.5 font-bold text-[var(--theme-link)] whitespace-nowrap">
													{item.liftNumber}
												</td>
												<td className="px-3 py-1.5 font-medium text-slate-700 whitespace-nowrap">
													{item.poNumber || "-"}
												</td>
												<td className="px-3 py-1.5 font-medium text-slate-900 whitespace-nowrap">
													{item.partyName || "-"}
												</td>
												<td className="px-3 py-1.5 font-semibold text-slate-800 whitespace-nowrap">
													{item.productName || "-"}
												</td>
												<td className="px-3 py-1.5 text-slate-700 whitespace-nowrap">
													{item.truckNo || "-"}
												</td>
												<td className="px-3 py-1.5 text-right font-bold text-slate-900 whitespace-nowrap">
													{Number(item.qty || 0).toFixed(2)} MT
												</td>
												<td className="px-3 py-1.5 text-slate-600 whitespace-nowrap">
													{item.transporterName || "-"}
												</td>
												<td className="px-3 py-1.5 whitespace-nowrap text-center">
													{lab ? (
														<span
															className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
																lab.status === "Pass"
																	? "bg-emerald-50 text-emerald-700 border border-emerald-200"
																	: lab.status === "Fail"
																		? "bg-rose-50 text-rose-700 border border-rose-200"
																		: "bg-amber-50 text-amber-700 border border-amber-200"
															}`}
														>
															Lab: {lab.status}
														</span>
													) : (
														<span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
															Lab Pending
														</span>
													)}
												</td>
												<td className="px-3 py-1.5 text-slate-500 whitespace-nowrap">
													{formatDateStr(item.timestamp)}
												</td>
											</tr>
										);
									})
								)}
							</tbody>
						</PaginatedTable>
					</div>
				)}

				{/* TAB 2: HISTORY */}
				{activeTab === "history" && (
					<div className="bilty-table-scroll overflow-x-auto shrink-0 min-w-0 w-full">
						<PaginatedTable
							paginationKey={JSON.stringify([activeTab, effectiveSearch])}
							className="w-max border-collapse text-left text-xs whitespace-nowrap"
						>
							<thead className="sticky top-0 bg-slate-100 z-20 shadow-xs border-b border-slate-300">
								<tr>
									<th className="bg-slate-100 border-r border-slate-200 px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Lift Number
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Bilty / LR Number
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Bilty Document Copy
									</th>
									<th className="px-3 py-2 font-semibold text-slate-700 uppercase tracking-wider text-[11px] whitespace-nowrap">
										Logging Timestamp
									</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100 text-slate-600">
								{filteredHistory.length === 0 ? (
									<tr>
										<td colSpan={4} className="text-center py-8">
											<div className="flex flex-col items-center justify-center space-y-2">
												<FileText className="w-10 h-10 text-slate-300" />
												<p className="text-sm font-semibold text-slate-700">
													No Bilty Records Found
												</p>
												<p className="text-xs text-slate-400">
													Click "Upload Bilty LR" on a pending lift to record
													transport documents.
												</p>
											</div>
										</td>
									</tr>
								) : (
									filteredHistory.map((item, idx) => {
										const hasCopy = Boolean(
											item.biltyCopy && item.biltyCopy.trim() !== "",
										);
										const isUrl =
											hasCopy &&
											(item.biltyCopy.startsWith("http") ||
												item.biltyCopy.startsWith("/"));

										return (
											<tr
												key={idx}
												className="hover:bg-slate-50/80 transition-colors"
											>
												<td className="bg-white border-r border-slate-200 px-3 py-2 font-bold text-[var(--theme-link)] whitespace-nowrap">
													{item.liftNumber}
												</td>
												<td className="px-3 py-2 font-bold text-slate-900 whitespace-nowrap">
													{item.biltyNo || "-"}
												</td>
												<td className="px-3 py-2 whitespace-nowrap">
													{hasCopy ? (
														isUrl ? (
															<a
																href={item.biltyCopy}
																target="_blank"
																rel="noreferrer"
																className="inline-flex items-center gap-1.5 text-indigo-600 hover:text-indigo-800 font-medium hover:underline"
															>
																<FileText className="w-4 h-4 text-indigo-500" />
																<span>View Bilty Copy</span>
																<ExternalLink className="w-3 h-3 ml-0.5" />
															</a>
														) : (
															<span className="inline-flex items-center gap-1.5 text-slate-700 bg-slate-100 px-2 py-1 rounded border border-slate-200">
																<FileText className="w-3.5 h-3.5 text-slate-500" />
																<span>{item.biltyCopy}</span>
															</span>
														)
													) : (
														<span className="text-slate-400 italic">
															No file attached
														</span>
													)}
												</td>
												<td className="px-3 py-2 text-slate-500 whitespace-nowrap">
													{formatDateStr(item.timestamp)}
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

			{/* Upload Bilty Modal */}
			{showModal && (
				<div
					onClick={(event) => closeOnBackdropClick(event, handleCloseModal)}
					className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in"
				>
					<div className="bg-white rounded-2xl border border-slate-200 max-w-[760px] w-full p-4 shadow-2xl max-h-[90vh] overflow-y-auto">
						<div className="flex items-center justify-between pb-3 border-b border-slate-100">
							<div className="flex items-center gap-2.5">
								<div className="w-8 h-8 rounded-xl bg-[var(--theme-tint)] flex items-center justify-center text-[var(--theme-link)]">
									<FileCheck2 className="w-4 h-4" />
								</div>
								<div>
									<h3 className="text-base font-bold text-slate-800">
										Record Bilty / Transport Lorry Receipt (LR)
									</h3>
									<p className="text-xs text-slate-500">
										Upload physical transport bill copy &amp; LR details to
										unlock Accounts &amp; Tally posting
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

						<form onSubmit={handleSubmit} className="py-3 space-y-3 text-xs">
							<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
								{/* Lift Selection */}
								<div className="min-w-0">
									<label className="block text-xs font-semibold text-slate-700 mb-1">
										Select Material Lift No *
									</label>
									<select
										value={selectedLiftNo}
										onChange={(e) => setSelectedLiftNo(e.target.value)}
										className="w-full h-[34px] px-3 bg-white border border-slate-200 rounded-lg text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500 transition-all"
									>
										<option value="">-- Select Lift Number --</option>
										{pendingLiftsForBilty.map((d) => (
											<option key={d.liftNumber} value={d.liftNumber}>
												{d.liftNumber} — {d.productName} (
												{d.truckNo || "No Truck"})
											</option>
										))}
									</select>
								</div>

								{/* Bilty No */}
								<div>
									<label className="block text-xs font-semibold text-slate-700 mb-1">
										Bilty / LR Number *
									</label>
									<input
										type="text"
										required
										placeholder="BLT-88491 / LR-2026-09"
										value={formData.biltyNo}
										onChange={(e) =>
											setFormData({ ...formData, biltyNo: e.target.value })
										}
										className="w-full h-[34px] px-3 bg-white border border-slate-200 rounded-lg text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500 focus:bg-white transition-all"
									/>
								</div>
							</div>

							{/* Lift details preview card */}
							{selectedDelivery ? (
								<div className="bg-[var(--theme-wash)] border border-[var(--theme-border)] rounded-md p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
									<div>
										<span className="text-[10px] text-slate-400 uppercase font-semibold block">
											PO Number
										</span>
										<span className="font-bold text-slate-800">
											{selectedDelivery.poNumber || "-"}
										</span>
									</div>
									<div>
										<span className="text-[10px] text-slate-400 uppercase font-semibold block">
											Supplier / Party
										</span>
										<span className="font-medium text-slate-800 truncate block">
											{selectedDelivery.partyName || "-"}
										</span>
									</div>
									<div>
										<span className="text-[10px] text-slate-400 uppercase font-semibold block">
											Transporter
										</span>
										<span className="font-medium text-slate-800 truncate block">
											{selectedDelivery.transporterName || "-"}
										</span>
									</div>
									<div>
										<span className="text-[10px] text-slate-400 uppercase font-semibold block">
											Vehicle / Qty
										</span>
										<span className="font-medium text-slate-800 block truncate">
											{selectedDelivery.truckNo || "-"} /{" "}
											{Number(selectedDelivery.qty || 0).toFixed(2)} MT
										</span>
									</div>
								</div>
							) : (
								<div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500 text-center font-medium">
									Select a lift number to auto-fill transport &amp; PO metadata
								</div>
							)}

							{/* Upload Copy Attachment */}
							<div>
								<label className="block text-xs font-semibold text-slate-700 mb-1">
									Bilty Scan Copy (PDF / Image)
								</label>
								<div className="flex items-center gap-2 border border-slate-200 rounded-md bg-slate-50 p-2 min-w-0">
									<label className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer transition-colors">
										<Upload className="w-4 h-4 text-slate-600" />
										<span>
											{uploadingFile ? "Uploading to Drive..." : "Choose File"}
										</span>
										<input
											type="file"
											accept="image/*,application/pdf"
											onChange={handleFileUpload}
											className="hidden"
											disabled={uploadingFile}
										/>
									</label>
									<div className="flex-1 truncate">
										{formData.biltyCopy ? (
											<span className="text-xs text-emerald-700 font-semibold bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200 truncate block">
												Attached: {formData.biltyCopy.split("/").pop()}
											</span>
										) : (
											<span className="text-xs text-slate-400 italic">
												No file selected
											</span>
										)}
									</div>
									<div
										className="flex items-center gap-2 shrink-0"
										aria-label="PDF or image"
									>
										<FileText className="w-4 h-4 text-rose-600" />
										<FileImage className="w-4 h-4 text-slate-500" />
									</div>
								</div>
							</div>

							{/* Actions */}
							<div className="pt-3 border-t border-slate-100 flex justify-end gap-2.5">
								<button
									type="button"
									onClick={handleCloseModal}
									className="bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-semibold px-4 py-2 cursor-pointer transition-colors"
								>
									Cancel
								</button>
								<button
									type="submit"
									disabled={isSubmitting || uploadingFile}
									className="inline-flex items-center gap-1.5 bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-white font-semibold text-xs sm:text-sm rounded-lg shadow-sm shadow-sky-200 px-4 py-2 cursor-pointer transition-colors disabled:opacity-60"
								>
									<CheckCircle2 className="w-4 h-4" />
									<span>
										{isSubmitting ? "Saving..." : "Save & Register Bilty LR"}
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

export default BiltyReceivedPage;
