import { closeOnBackdropClick } from "../utils/modal";
import React, { useState } from "react";
import { PaginatedCollection } from "./PaginatedTable";
import { UnifiedLifecycleItem, LifecycleStage } from "../types";
import { StatusPill } from "./StatusPill";
import { WorkflowStepTracker } from "./WorkflowStepTracker";
import {
	Truck,
	CheckCircle2,
	ChevronRight,
	X,
	FileText,
	ClipboardCheck,
	ShoppingBag,
	PackageCheck,
	FlaskConical,
	BookOpenCheck,
	type LucideIcon,
} from "lucide-react";
import { formatDateStr, formatQuantity } from "../utils/slaCalculator";

interface KanbanBoardProps {
	items: UnifiedLifecycleItem[];
	searchTerm?: string;
}

const COLUMNS: {
	stage: LifecycleStage;
	label: string;
	desc: string;
	accent: string;
	badge: string;
	icon: LucideIcon;
}[] = [
	{
		stage: "Indent",
		label: "Indent Raised",
		desc: "Requisition initiated",
		accent: "bg-slate-400",
		badge: "bg-slate-100 text-slate-700",
		icon: FileText,
	},
	{
		stage: "Approved",
		label: "MGMT Approved",
		desc: "Commercial clearance",
		accent: "bg-amber-400",
		badge: "bg-amber-100 text-amber-700",
		icon: ClipboardCheck,
	},
	{
		stage: "PO raised",
		label: "PO Issued",
		desc: "Supplier order placed",
		accent: "bg-indigo-500",
		badge: "bg-indigo-100 text-indigo-700",
		icon: ShoppingBag,
	},
	{
		stage: "In transit",
		label: "In Transit",
		desc: "Lifting & road transport",
		accent: "bg-sky-500",
		badge: "bg-sky-100 text-sky-700",
		icon: Truck,
	},
	{
		stage: "Received",
		label: "Material Receipt",
		desc: "Weighbridge & yard",
		accent: "bg-violet-500",
		badge: "bg-violet-100 text-violet-700",
		icon: PackageCheck,
	},
	{
		stage: "Quality check",
		label: "Lab Testing",
		desc: "Refractory chemistry",
		accent: "bg-fuchsia-500",
		badge: "bg-fuchsia-100 text-fuchsia-700",
		icon: FlaskConical,
	},
	{
		stage: "Posted to Tally",
		label: "Tally Ledger",
		desc: "Consolidated & booked",
		accent: "bg-emerald-500",
		badge: "bg-emerald-100 text-emerald-700",
		icon: BookOpenCheck,
	},
];

export const KanbanBoard: React.FC<KanbanBoardProps> = ({
	items,
	searchTerm = "",
}) => {
	const [selectedItem, setSelectedItem] = useState<UnifiedLifecycleItem | null>(
		null,
	);

	// Filter items by search
	const filtered = items.filter((item) => {
		if (!searchTerm) return true;
		const s = searchTerm.toLowerCase();
		return (
			item.riIndentNo.toLowerCase().includes(s) ||
			(item.liftNumber && item.liftNumber.toLowerCase().includes(s)) ||
			(item.poNumber && item.poNumber.toLowerCase().includes(s)) ||
			item.vendorName.toLowerCase().includes(s) ||
			item.productName.toLowerCase().includes(s) ||
			(item.truckNo && item.truckNo.toLowerCase().includes(s))
		);
	});

	return (
		<div className="w-full">
			{/* Compact seven-stage pipeline; existing stage widths and data are retained. */}
			<section
				aria-label="Material lifecycle stages"
				className="flex min-w-0 items-stretch gap-2.5 overflow-x-auto pb-2 pt-1"
			>
				{COLUMNS.map(
					({ stage, label, desc, accent, badge, icon: Icon }, idx) => {
						const stageItems = filtered.filter((i) => i.currentStage === stage);

						return (
							<div
								key={stage}
								className="relative flex w-[288px] shrink-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-sm"
							>
								<span
									aria-hidden="true"
									className={`absolute inset-x-0 top-0 h-0.5 ${accent}`}
								/>
								{/* Fixed stage heading and total */}
								<div className="flex min-h-[56px] shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-2.5 py-2 pt-3">
									<div className="flex min-w-0 flex-1 items-center gap-2">
										<span
											className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${badge}`}
										>
											<Icon className="h-4 w-4" aria-hidden="true" />
										</span>
										<div className="min-w-0 flex-1">
											<h3
												className="truncate text-xs font-bold text-slate-800"
												title={label}
											>
												{idx + 1}. {label}
											</h3>
											<p
												className="truncate text-[10px] leading-4 text-slate-500"
												title={desc}
											>
												{desc}
											</p>
										</div>
									</div>
									<span
										className={`shrink-0 rounded-md px-2 py-1 text-xs font-bold tabular-nums ${badge}`}
									>
										{stageItems.length}
									</span>
								</div>

								{/* Exactly two 96px cards, one 6px gap and 8px padding.
                  Additional records on the selected page scroll vertically. */}
								<PaginatedCollection<UnifiedLifecycleItem>
									items={stageItems}
									paginationKey={searchTerm}
									label={label}
									dense
								>
									{(pageItems) => (
										<div
											key={pageItems[0]?.id ?? "empty"}
											className="flex h-[206px] shrink-0 flex-col gap-1.5 overflow-y-auto overscroll-y-contain p-1 [scrollbar-width:thin] [scrollbar-color:#cbd5e1_transparent]"
										>
											{stageItems.length === 0 ? (
												<div className="flex h-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-200 bg-white/70 text-xs text-slate-500">
													<CheckCircle2 className="h-5 w-5 text-slate-300" />
													No active items
												</div>
											) : (
												pageItems.map((item) => (
													<button
														key={item.id}
														type="button"
														onClick={() => setSelectedItem(item)}
														className={`group box-border flex h-[96px] w-full shrink-0 cursor-pointer flex-col justify-between gap-0.5 rounded-lg border border-slate-200 border-l-[3px] bg-white px-2 py-1.5 text-left shadow-sm transition-colors hover:bg-blue-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
															item.statusPill === "delayed"
																? "border-l-rose-500"
																: item.statusPill === "pending"
																	? "border-l-amber-400"
																	: "border-l-emerald-500"
														}`}
													>
														{/* ID and original SLA pill */}
														<div className="flex min-w-0 items-center justify-between gap-1.5">
															<span
																className="min-w-0 flex-1 truncate font-mono text-[11px] font-bold leading-4 text-blue-700"
																title={item.liftNumber || item.riIndentNo}
															>
																{item.liftNumber || item.riIndentNo}
															</span>
															<span
																className="min-w-0 max-w-[65%] shrink-0 overflow-hidden whitespace-nowrap text-ellipsis"
																title={item.statusText}
															>
																<StatusPill
																	status={item.statusPill}
																	label={item.statusText}
																/>
															</span>
														</div>
														<div
															className="truncate text-[11px] font-semibold leading-4 text-slate-800"
															title={item.vendorName || "Pending Vendor"}
														>
															{item.vendorName || "Pending Vendor"}
														</div>
														<div
															className="truncate text-[11px] leading-4 text-slate-500"
															title={item.productName}
														>
															{item.productName}
														</div>
														{/* Existing quantity, truck registration and Transit indicator */}
														<div className="flex min-w-0 items-center gap-1.5 border-t border-slate-100 pt-1">
															<span className="shrink-0 whitespace-nowrap rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-3 text-slate-600">
																{formatQuantity(item.qty)}
															</span>
															{item.truckNo && (
																<>
																	<span
																		className="min-w-0 flex-1 truncate text-right font-mono text-[10px] leading-3 text-slate-500"
																		title={item.truckNo}
																	>
																		{item.truckNo}
																	</span>
																	<span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded border border-amber-200 bg-amber-50 px-1 py-0.5 text-[10px] font-semibold leading-3 text-amber-700">
																		<Truck className="h-2.5 w-2.5" /> Transit
																	</span>
																</>
															)}
														</div>
													</button>
												))
											)}
										</div>
									)}
								</PaginatedCollection>
							</div>
						);
					},
				)}
			</section>

			{/* Ticket Detail Modal */}
			{selectedItem && (
				<div
					onClick={(event) =>
						closeOnBackdropClick(event, () => setSelectedItem(null))
					}
					className="fixed inset-0 bg-slate-900/45 flex items-center justify-center p-4 z-50"
				>
					<div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 overflow-hidden">
						{/* Modal Header */}
						<div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
							<div>
								<span className="text-[11px] font-semibold text-indigo-600 uppercase tracking-wider">
									Lifecycle Record Details
								</span>
								<h3 className="text-lg font-bold text-slate-800 font-mono">
									{selectedItem.liftNumber || selectedItem.riIndentNo}
								</h3>
							</div>
							<button
								onClick={() => setSelectedItem(null)}
								className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer transition-colors"
							>
								<X className="w-5 h-5" />
							</button>
						</div>

						{/* Modal Body */}
						<div className="p-6 space-y-4 overflow-y-auto">
							{/* Horizontal Step Tracker */}
							<div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
								<WorkflowStepTracker currentStage={selectedItem.currentStage} />
							</div>

							{/* Status and Summary Cards */}
							<div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
								<div>
									<div className="text-[11px] text-slate-500 font-medium">
										Current Stage
									</div>
									<div className="font-bold text-slate-800 text-sm mt-0.5">
										{selectedItem.currentStage}
									</div>
								</div>
								<div>
									<div className="text-[11px] text-slate-500 font-medium">
										SLA Health
									</div>
									<div className="mt-1">
										<StatusPill
											status={selectedItem.statusPill}
											label={selectedItem.statusText}
										/>
									</div>
								</div>
							</div>

							{/* Attributes Grid */}
							<div className="grid grid-cols-2 gap-3 text-xs">
								<div className="p-3 bg-slate-50/50 rounded-lg border border-slate-100">
									<div className="text-slate-400 text-[11px]">Raw Material</div>
									<div className="font-bold text-slate-800 mt-0.5">
										{selectedItem.productName}
									</div>
								</div>
								<div className="p-3 bg-slate-50/50 rounded-lg border border-slate-100">
									<div className="text-slate-400 text-[11px]">
										Vendor / Party
									</div>
									<div className="font-semibold text-slate-800 mt-0.5">
										{selectedItem.vendorName}
									</div>
								</div>
								<div className="p-3 bg-slate-50/50 rounded-lg border border-slate-100">
									<div className="text-slate-400 text-[11px]">
										Ordered Quantity
									</div>
									<div className="font-mono font-bold text-slate-800 mt-0.5">
										{formatQuantity(selectedItem.qty)}
									</div>
								</div>
								<div className="p-3 bg-slate-50/50 rounded-lg border border-slate-100">
									<div className="text-slate-400 text-[11px]">Planned Date</div>
									<div className="font-mono text-slate-800 mt-0.5">
										{formatDateStr(selectedItem.plannedDate)}
									</div>
								</div>
								{selectedItem.actualDate && (
									<div className="p-3 bg-slate-50/50 rounded-lg border border-slate-100">
										<div className="text-slate-400 text-[11px]">
											Actual Date
										</div>
										<div className="font-mono text-emerald-700 font-semibold mt-0.5">
											{formatDateStr(selectedItem.actualDate)}
										</div>
									</div>
								)}
								{selectedItem.truckNo && (
									<div className="p-3 bg-slate-50/50 rounded-lg border border-slate-100">
										<div className="text-slate-400 text-[11px]">
											Truck Registration
										</div>
										<div className="font-mono font-semibold text-slate-800 mt-0.5">
											{selectedItem.truckNo}
										</div>
									</div>
								)}
								{selectedItem.poNumber && (
									<div className="p-3 bg-slate-50/50 rounded-lg border border-slate-100">
										<div className="text-slate-400 text-[11px]">
											PO Reference
										</div>
										<div className="font-mono font-semibold text-indigo-600 mt-0.5">
											{selectedItem.poNumber}
										</div>
									</div>
								)}
							</div>

							{/* Workflow linking trace */}
							<div className="pt-3 border-t border-slate-100">
								<div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
									Workflow Linking Trace:
								</div>
								<div className="flex items-center gap-2 overflow-x-auto text-xs font-mono">
									<span className="px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-slate-700 font-bold">
										{selectedItem.riIndentNo}
									</span>
									<ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
									<span className="px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-slate-700 font-bold">
										{selectedItem.poNumber || "PO-Pending"}
									</span>
									<ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
									<span className="px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-slate-700 font-bold">
										{selectedItem.liftNumber || "LN-Pending"}
									</span>
									<ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
									<span className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg font-bold">
										{selectedItem.currentStage === "Posted to Tally"
											? "Tally OK"
											: "In Transit"}
									</span>
								</div>
							</div>
						</div>

						{/* Modal Footer */}
						<div className="px-6 py-3.5 border-t border-slate-100 flex justify-end bg-slate-50/50">
							<button
								onClick={() => setSelectedItem(null)}
								className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm rounded-lg shadow-sm px-4 py-2 cursor-pointer transition-colors"
							>
								Done
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
};
