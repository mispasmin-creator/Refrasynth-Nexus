import React, { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Search, Eye } from "lucide-react";
import type {
	DeliveryRecord,
	LabTestingRecord,
	MaterialReceiptRecord,
	MismatchRecord,
	PoRecord,
	MismatchAction,
	PurchaseReturnRecord,
} from "../types";
import {
	DataTable,
	DataTableHeader,
	DataTableHeaderCell,
	DataTableScrollArea,
} from "../components/DataTable";
import { MismatchReviewModal } from "../components/MismatchReviewModal";
import { returnedQuantity } from "../utils/purchaseReturn";

interface MismatchPageProps {
	mismatches: MismatchRecord[];
	deliveries: DeliveryRecord[];
	receipts: MaterialReceiptRecord[];
	pos: PoRecord[];
	labTests: LabTestingRecord[];
	searchTerm: string;
	purchaseReturns?: PurchaseReturnRecord[];
	onAction: (
		liftNumber: string,
		action: MismatchAction,
		remark?: string,
		returnQty?: number,
	) => Promise<void>;
}

const normalize = (value: string) =>
	String(value || "")
		.trim()
		.toLowerCase();
const poKey = (value: string) => normalize(value).replace(/^po-/, "");

function displayNumber(value: number | undefined): string {
	return value == null || !Number.isFinite(value)
		? "-"
		: value.toLocaleString("en-IN", { maximumFractionDigits: 3 });
}

function differenceSummary(item: MismatchRecord): string {
	const numberFrom = (value: string) => {
		const match = value.match(/-?\d+(?:\.\d+)?/);
		return match ? Number(match[0]) : undefined;
	};
	const expected = numberFrom(item.expectedValue);
	const actual = numberFrom(item.actualValue);
	if (expected == null || actual == null) return item.mismatchType;
	const delta = actual - expected;
	const amount = displayNumber(Math.abs(delta));
	if (item.mismatchType.startsWith("Quantity")) {
		return `Quantity: ${amount} MT ${delta < 0 ? "shortage" : delta > 0 ? "excess" : "difference"}`;
	}
	const label = item.mismatchType === "Alumina Specification" ? "Al2O3" : "Fe";
	return `${label}: ${amount} percentage points ${delta < 0 ? "below" : delta > 0 ? "above" : "at"} PO limit`;
}

export const MismatchPage: React.FC<MismatchPageProps> = ({
	mismatches,
	deliveries,
	receipts,
	pos,
	labTests,
	searchTerm,
	onAction,
	purchaseReturns = [],
}) => {
	const [localSearch, setLocalSearch] = useState("");
	const [tab, setTab] = useState<"active" | "history">("active");
	const [selectedLift, setSelectedLift] = useState<string | null>(null);
	const effectiveSearch = normalize(localSearch || searchTerm);
	const isActive = (item: MismatchRecord) =>
		item.status === "open" || item.status === "under_review";
	const counts = {
		active: new Set(
			mismatches.filter(isActive).map((item) => normalize(item.liftNumber)),
		).size,
		history: new Set(
			mismatches
				.filter((item) => !isActive(item))
				.map((item) => normalize(item.liftNumber)),
		).size,
	};
	const rows = useMemo(() => {
		const deliveryByLift = new Map<string, DeliveryRecord>(
			deliveries.map((item) => [normalize(item.liftNumber), item]),
		);
		const receiptByLift = new Map<string, MaterialReceiptRecord>(
			receipts.map((item) => [normalize(item.liftNumber), item]),
		);
		const poByReference = new Map<string, PoRecord>();
		pos.forEach((item) => {
			poByReference.set(poKey(item.indentNumber), item);
			if (item.poNumber) poByReference.set(poKey(item.poNumber), item);
		});
		const labByLift = new Map<string, LabTestingRecord>();
		for (const lab of labTests) {
			const key = normalize(lab.liftNumber);
			const previous = labByLift.get(key);
			if (
				!previous ||
				String(lab.timestamp).localeCompare(String(previous.timestamp)) > 0
			) {
				labByLift.set(key, lab);
			}
		}
		const grouped = new Map<string, MismatchRecord[]>();
		for (const mismatch of [...mismatches].sort((a, b) =>
			b.timestamp.localeCompare(a.timestamp),
		)) {
			if ((tab === "active") !== isActive(mismatch)) continue;
			const key = normalize(mismatch.liftNumber);
			const group = grouped.get(key) || [];
			group.push(mismatch);
			grouped.set(key, group);
		}
		return [...grouped.entries()]
			.map(([key, differences]) => {
				const first = differences[0];
				const delivery = deliveryByLift.get(key);
				const receipt = receiptByLift.get(key);
				const po = poByReference.get(
					poKey(first.poNumber || delivery?.poNumber || ""),
				);
				const lab = labByLift.get(key);
				const billQty = receipt?.totalBillQuantity ?? delivery?.qty;
				const receiveQty = receipt?.actualQuantity;
				return {
					key,
					liftNumber: first.liftNumber,
					poNumber: first.poNumber,
					receiveQty,
					availableReturnQty: Math.max(
						0,
						Number(
							(
								(receiveQty ?? 0) -
								returnedQuantity(purchaseReturns, first.liftNumber)
							).toFixed(3),
						),
					),
					historyLabel:
						first.status === "acknowledged"
							? "Resolved → Accounts Audit"
							: first.status === "purchase_return"
								? "Purchase Return"
								: first.status === "waived"
									? "Waived"
									: "Resolved",
					remark: first.prRemark || first.resolutionRemark,
					partyName:
						first.partyName || delivery?.partyName || receipt?.partyName || "-",
					product:
						first.productName ||
						delivery?.productName ||
						receipt?.productName ||
						"-",
					summary: [
						differences.some((item) => item.mismatchType.startsWith("Quantity"))
							? "Qty"
							: "",
						differences.some((item) =>
							item.mismatchType.includes("Specification"),
						)
							? "Lab"
							: "",
					]
						.filter(Boolean)
						.join(", "),
					details: [...new Set(differences.map(differenceSummary))].join("; "),
					values: [
						delivery?.rate ?? po?.rate,
						billQty,
						receiveQty,
						billQty != null && receiveQty != null
							? Number((receiveQty - billQty).toFixed(3))
							: undefined,
						po && po.aluminaPercent > 0 ? po.aluminaPercent : undefined,
						po && po.ironPercent > 0 ? po.ironPercent : undefined,
						lab?.aluminaPercent,
						lab?.ironPercent,
					],
					searchReferences: `${first.liftNumber} ${first.poNumber}`,
				};
			})
			.filter(
				(row) =>
					!effectiveSearch ||
					normalize(
						`${row.partyName} ${row.product} ${row.summary} ${row.details} ${row.searchReferences}`,
					).includes(effectiveSearch),
			);
	}, [
		deliveries,
		effectiveSearch,
		labTests,
		mismatches,
		pos,
		receipts,
		tab,
		purchaseReturns,
	]);

	const selectedRow = rows.find((row) => row.liftNumber === selectedLift);

	return (
		<div data-workspace-tab={tab} className="w-full min-w-0 bg-white p-3 space-y-3 [font-family:Calibri,sans-serif]">
			<section className="bg-white border border-slate-200 rounded-xl p-3">
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div className="flex items-center gap-3">
						<div className="w-10 h-10 rounded-xl bg-[var(--theme-tint)] text-[var(--theme-link)] flex items-center justify-center">
							<AlertTriangle className="w-5 h-5" />
						</div>
						<div>
							<h1 className="text-lg font-bold text-slate-800">Mismatch</h1>
							<p className="text-xs text-slate-500 mt-1">
								Quantity, Alumina and Iron comparison per lift
							</p>
						</div>
					</div>
				</div>
			</section>
			<section className="mismatch-table-section w-full min-w-0 bg-white border border-slate-200 rounded-xl overflow-hidden">
				<div className="flex items-center justify-between gap-2 p-2 border-b border-slate-200 flex-nowrap">
					<label className="relative flex-1 min-w-0 max-w-[360px]">
						<span className="sr-only">Search mismatches</span>
						<Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
						<input
							value={localSearch}
							onChange={(event) => setLocalSearch(event.target.value)}
							placeholder="Search party, product, lift or PO..."
							className="w-full h-[34px] pl-9 pr-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 truncate focus:outline-none focus:border-[var(--theme-border)]"
						/>
					</label>
					<div
						className="mismatch-neutral-tabs flex shrink-0 items-center gap-1 h-[34px] p-1 rounded-full border"
						role="tablist"
						aria-label="Mismatch records"
					>
						<style>{`
              .mismatch-neutral-tabs { background: var(--theme-wash) !important; border-color: var(--theme-border) !important; }
              .mismatch-neutral-tabs > button.mismatch-neutral-tab,
              .mismatch-neutral-tabs > button.mismatch-neutral-tab:hover,
              .mismatch-neutral-tabs > button.mismatch-neutral-tab:focus,
              .mismatch-neutral-tabs > button.mismatch-neutral-tab:active {
                background: var(--theme-wash) !important; color: var(--theme-text) !important;
                -webkit-text-fill-color: var(--theme-text) !important; border: 1px solid transparent !important;
                box-shadow: none !important; background-image: none !important;
              }
              .mismatch-neutral-tabs > button.mismatch-neutral-tab[data-selected="true"] {
                background: var(--theme-surface) !important; color: var(--theme-text) !important;
                border-color: var(--theme-border) !important; box-shadow: 0 1px 3px #00000012 !important;
              }
              .mismatch-neutral-tabs > button.mismatch-neutral-tab span { color: var(--theme-text) !important; -webkit-text-fill-color: var(--theme-text) !important; }
              .mismatch-neutral-tabs > button.mismatch-neutral-tab::before,
              .mismatch-neutral-tabs > button.mismatch-neutral-tab::after { content: none !important; }
              .mismatch-neutral-tabs > button.mismatch-neutral-tab:focus-visible { outline: 2px solid var(--theme-muted) !important; outline-offset: 1px; }
            `}</style>
						{(["active", "history"] as const).map((value) => (
							<button
								key={value}
								type="button"
								role="tab"
								aria-selected={tab === value}
								data-selected={tab === value}
								onClick={() => {
									setTab(value);
									setSelectedLift(null);
								}}
								className={`mismatch-neutral-tab inline-flex items-center justify-center shrink-0 h-full px-3 sm:px-4 text-xs whitespace-nowrap rounded-full cursor-pointer ${tab === value ? "font-semibold" : "font-medium"}`}
							>
								<span>
									{value === "active" ? "Pending" : "History"} ({counts[value]})
								</span>
							</button>
						))}
					</div>
				</div>
				<style>{`
                  .mismatch-table-section .mismatch-table-scroll { width: 100%; min-width: 0; max-width: 100%; overflow-x: auto; }
                  .mismatch-table-section table.mismatch-record-table { width: max-content !important; min-width: 0 !important; max-width: none !important; table-layout: auto !important; }
                  .mismatch-table-section table.mismatch-record-table th,
                  .mismatch-table-section table.mismatch-record-table td,
                  .mismatch-table-section table.mismatch-record-table td span,
                  .mismatch-table-section table.mismatch-record-table td button { white-space: nowrap !important; overflow-wrap: normal !important; word-break: normal !important; }
                  .mismatch-table-section table.mismatch-record-table th { left: auto !important; right: auto !important; }
                  .mismatch-table-section table.mismatch-record-table td:first-child { position: static !important; left: auto !important; }
                `}</style>
				<div className="mismatch-table-scroll">
					<DataTableScrollArea>
						<DataTable
							paginationKey={JSON.stringify([tab, effectiveSearch])}
							className="mismatch-record-table text-left text-xs [&_thead_th]:whitespace-nowrap [&_thead_th]:bg-[var(--theme-wash)] [&_thead_th]:sticky [&_thead_th]:top-0 [&_tbody_td]:border-b [&_tbody_td]:border-slate-100 [&_tbody_td]:px-3 [&_tbody_td]:py-0 [&_tbody_td]:align-middle [&_tbody_td]:whitespace-nowrap [&_tbody_tr]:h-9"
						>
							<DataTableHeader>
								<tr>
									{tab === "active" ? (
										<DataTableHeaderCell>Action</DataTableHeaderCell>
									) : null}
									<DataTableHeaderCell>Party Name</DataTableHeaderCell>
									<DataTableHeaderCell>Product</DataTableHeaderCell>
									<DataTableHeaderCell>Difference Summary</DataTableHeaderCell>
									{[
										"Bill Rate",
										"Bill Qty",
										"Receive Qty",
										"Diff(Rec-Bill)",
										"PO Al2O3%",
										"PO Fe%",
										"Lab Al2O3%",
										"Lab Fe%",
									].map((heading) => (
										<DataTableHeaderCell key={heading} align="right">
											{heading}
										</DataTableHeaderCell>
									))}
								</tr>
							</DataTableHeader>
							<tbody>
								{rows.map((row) => (
									<tr
										key={row.key}
										className="hover:bg-slate-50/80 text-slate-600"
									>
										{tab === "active" ? (
											<td className="bg-white whitespace-nowrap">
												<button
													type="button"
													onClick={() => setSelectedLift(row.liftNumber)}
													aria-label={`Review mismatch ${row.liftNumber}`}
													className="inline-flex items-center gap-1.5 rounded-md px-3 h-7 bg-[var(--theme-primary)] text-white text-xs font-semibold cursor-pointer hover:bg-[var(--theme-primary-hover)] whitespace-nowrap"
												>
													<Eye className="w-3.5 h-3.5" />
													Review
												</button>
											</td>
										) : null}
										<td className="font-semibold text-slate-800">
											<span
												className="block max-w-[170px] truncate"
												title={row.partyName}
											>
												{row.partyName}
											</span>
										</td>
										<td>
											<span
												className="block max-w-[160px] truncate"
												title={row.product}
											>
												{row.product}
											</span>
										</td>
										<td className="font-medium">
											<div
												className="flex items-center gap-2 whitespace-nowrap max-w-[380px]"
												title={[
													row.summary,
													row.liftNumber,
													row.details,
													tab === "history"
														? `${row.historyLabel}${row.remark ? `: ${row.remark}` : ""}`
														: "",
												]
													.filter(Boolean)
													.join(" | ")}
											>
												<span className="shrink-0 rounded bg-rose-50 px-1.5 text-rose-700">
													{row.summary}
												</span>
												<span className="shrink-0 text-[var(--theme-link)]">
													{row.liftNumber}
												</span>
												<span className="min-w-0 truncate text-slate-500">
													{row.details}
													{tab === "history"
														? ` | ${row.historyLabel}${row.remark ? `: ${row.remark}` : ""}`
														: ""}
												</span>
											</div>
										</td>
										{row.values.map((value, index) => (
											<td
												key={index}
												className={`text-right tabular-nums whitespace-nowrap ${index === 3 ? (value != null && value < 0 ? "font-bold text-[var(--red-ink)]" : value != null && value > 0 ? "font-bold text-[var(--green-ink)]" : "") : ""}`}
											>
												{displayNumber(value)}
											</td>
										))}
									</tr>
								))}
								{rows.length === 0 ? (
									<tr>
										<td
											colSpan={tab === "active" ? 12 : 11}
											className="text-center !py-10"
										>
											<CheckCircle2 className="w-9 h-9 mx-auto mb-3 text-[var(--green)]" />
											<p className="font-semibold text-slate-700">
												No mismatches found
											</p>
											<p className="text-xs text-slate-400 mt-1">
												No records match the current search.
											</p>
										</td>
									</tr>
								) : null}
							</tbody>
						</DataTable>
					</DataTableScrollArea>
				</div>
			</section>
			{selectedRow && tab === "active" ? (
				<MismatchReviewModal
					entry={selectedRow}
					onClose={() => setSelectedLift(null)}
					onAction={(action, remark, quantity) =>
						onAction(selectedRow.liftNumber, action, remark, quantity)
					}
				/>
			) : null}
		</div>
	);
};
