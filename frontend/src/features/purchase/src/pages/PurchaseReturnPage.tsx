import React, { useState } from "react";
import {
	PackageX,
	Plus,
	Search,
	History,
	Image,
	ExternalLink,
} from "lucide-react";
import type {
	AccountsRecord,
	PurchaseReturnRecord,
	PurchaseReturnInput,
	DeliveryRecord,
	MaterialReceiptRecord,
	PoRecord,
} from "../types";
import { PurchaseReturnModal } from "../components/PurchaseReturnModal";
import { MismatchRemark } from "../components/MismatchRemark";
import {
	DataTable,
	DataTableHeader,
	DataTableHeaderCell,
	DataTableScrollArea,
} from "../components/DataTable";
import { formatDateStr } from "../utils/slaCalculator";
import { isPurchaseReturnHistory } from "../utils/purchaseReturn";

interface PurchaseReturnPageProps {
	returns: PurchaseReturnRecord[];
	accounts?: AccountsRecord[];
	deliveries?: DeliveryRecord[];
	receipts?: MaterialReceiptRecord[];
	pos?: PoRecord[];
	transporters?: string[];
	onCreate?: (data: PurchaseReturnInput) => Promise<void>;
	onUpload?: (
		file: File,
	) => Promise<{ success: boolean; fileId?: string; fileUrl: string }>;
}

const pending = (item: PurchaseReturnRecord) =>
	["draft", "pending_approval"].includes(item.status);
const Ellipsis = ({
	value,
	width = 180,
}: {
	value?: string;
	width?: number;
}) => (
	<span
		className="inline-block truncate align-middle whitespace-nowrap"
		style={{ maxWidth: width }}
		title={value || ""}
	>
		{value || "-"}
	</span>
);

export const PurchaseReturnPage: React.FC<PurchaseReturnPageProps> = ({
	returns,
	accounts = [],
	deliveries = [],
	receipts = [],
	pos = [],
	transporters = [],
	onCreate,
	onUpload,
}) => {
	const [search, setSearch] = useState("");
	const [showAddReturn, setShowAddReturn] = useState(false);
	const [tab, setTab] = useState<"pending" | "history">("pending");
	const [selectedReturn, setSelectedReturn] =
		useState<PurchaseReturnRecord | null>(null);
	const counts = {
		pending: returns.filter(pending).length,
		history: returns.filter((item) => isPurchaseReturnHistory(item.status))
			.length,
	};
	const rows = [...returns]
		.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
		.filter(
			(item) =>
				(tab === "pending"
					? pending(item)
					: isPurchaseReturnHistory(item.status)) &&
				[
					item.returnNumber,
					item.liftNumber,
					item.poNumber,
					item.partyName,
					item.productName,
					item.reason,
					item.mismatchRemark || "",
				].some((value) =>
					value.toLowerCase().includes(search.trim().toLowerCase()),
				),
		);
	return (
		<div data-workspace-tab={tab} className="purchase-return-page min-h-full min-w-0 bg-white p-3 flex flex-col gap-3 [font-family:Calibri,sans-serif]">
			<style>{`
        .purchase-return-page .pr-tabs { background:var(--theme-wash) !important; border:1px solid var(--theme-border) !important; }
        .purchase-return-page .pr-tabs button, .purchase-return-page .pr-tabs button:hover, .purchase-return-page .pr-tabs button:focus, .purchase-return-page .pr-tabs button:active { background:transparent !important; color:var(--theme-text) !important; border:1px solid transparent !important; box-shadow:none !important; background-image:none !important; }
        .purchase-return-page .pr-tabs button[aria-pressed="true"] { background:var(--theme-surface) !important; color:var(--theme-text) !important; border-color:var(--theme-border) !important; box-shadow:0 1px 3px #00000012 !important; }
        .purchase-return-page .pr-tabs button:focus-visible { outline:2px solid var(--theme-muted); outline-offset:1px; }
        .purchase-return-page .pr-pending-table thead th:first-child { position:sticky; left:0; z-index:30; background:var(--theme-wash); }
        .purchase-return-page .pr-data-row > td { white-space:nowrap; height:36px; padding:4px 12px; vertical-align:middle; }
        .purchase-return-page .pr-toolbar { container-type:inline-size; }
        .purchase-return-page .pr-tab-select { display:none; }
        @container (max-width: 420px) { .purchase-return-page .pr-tabs { display:none !important; } .purchase-return-page .pr-tab-select { display:block; } }
      `}</style>
			<div className="flex items-center gap-3 shrink-0 px-1 py-1">
				<div className="w-10 h-10 rounded-lg bg-slate-100 text-[var(--theme-link)] flex items-center justify-center">
					<PackageX className="w-5 h-5" />
				</div>
				<div>
					<h1 className="text-lg font-bold text-slate-800">Purchase Return</h1>
					<p className="text-xs text-slate-500">
						Supplier return entries and transport details
					</p>
				</div>
			</div>
			<div className="bg-white border border-slate-200 rounded-xl overflow-hidden shrink-0">
				<div className="pr-toolbar border-b border-slate-200 p-2 flex items-center gap-2 min-w-0 flex-nowrap">
					<label className="relative flex-1 min-w-0 max-w-[360px]">
						<Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
						<input
							aria-label="Search purchase returns"
							placeholder="Search returns..."
							value={search}
							onChange={(event) => setSearch(event.target.value)}
							className="w-full min-w-0 h-[34px] border border-slate-200 rounded-lg pl-8 pr-2 text-xs bg-white text-slate-800"
						/>
					</label>
					<div className="flex-1 min-w-0" />
					<button
						type="button"
						onClick={() => {
							setSelectedReturn(null);
							setShowAddReturn(true);
						}}
						className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] px-3 h-[34px] text-xs font-semibold text-white cursor-pointer"
					>
						<Plus className="w-4 h-4" />
						Add Return
					</button>
					<div
						className="pr-tabs flex shrink-0 items-center rounded-full p-[3px] gap-1 h-[34px]"
						role="group"
						aria-label="Purchase return records"
					>
						{(["pending", "history"] as const).map((value) => (
							<button
								key={value}
								type="button"
								onClick={() => setTab(value)}
								aria-pressed={tab === value}
								className="rounded-full px-3 h-[26px] text-xs font-semibold whitespace-nowrap cursor-pointer"
							>
								{value === "pending" ? "Pending" : "History"} ({counts[value]})
							</button>
						))}
					</div>
					<select
						aria-label="Purchase return records"
						className="pr-tab-select shrink-0 max-w-[120px] h-[34px] border border-slate-200 rounded-lg bg-white text-black text-xs"
						value={tab}
						onChange={(event) =>
							setTab(event.target.value as "pending" | "history")
						}
					>
						<option value="pending">Pending ({counts.pending})</option>
						<option value="history">History ({counts.history})</option>
					</select>
				</div>
				<DataTableScrollArea>
					<DataTable
						paginationKey={JSON.stringify([search, tab])}
						className={`${tab === "pending" ? "pr-pending-table" : ""} text-left [&_th]:whitespace-nowrap [&_th]:bg-slate-100 [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-20`}
					>
						<DataTableHeader>
							<tr>
								{[
									...(tab === "pending" ? ["Action"] : []),
									"Return No.",
									"Lift / PO",
									"Party Name",
									"Product",
									"Return Qty",
									"Return Reason",
									"Mismatch Remark",
									"Status",
									"Created",
								].map((heading) => (
									<DataTableHeaderCell
										key={heading}
										align={
											heading === "Status"
												? "center"
												: heading === "Return Qty"
													? "right"
													: undefined
										}
									>
										{heading}
									</DataTableHeaderCell>
								))}
							</tr>
						</DataTableHeader>
						<tbody>
							{rows.map((item) => (
								<tr
									key={item.id}
									className="pr-data-row group hover:bg-slate-50 text-slate-600 [&_td]:border-b [&_td]:border-slate-100"
								>
									{tab === "pending" ? (
										<td className="sticky left-0 z-10 bg-white group-hover:bg-slate-50 border-r border-slate-200">
											{item.status === "draft" ? (
												<button
													type="button"
													onClick={() => {
														setSelectedReturn(item);
														setShowAddReturn(true);
													}}
													className="rounded-md bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] px-3 h-7 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
												>
													Create Return
												</button>
											) : (
												<span className="text-xs font-semibold text-amber-700">
													Awaiting Approval
												</span>
											)}
										</td>
									) : null}
									<td className="text-[var(--theme-link)] font-semibold">
										<span className="inline-flex items-center gap-1.5 whitespace-nowrap">
											<Ellipsis value={item.returnNumber} width={110} />
											{item.creditNoteImage ? (
												<a
													href={item.creditNoteImage}
													target="_blank"
													rel="noopener noreferrer"
													title="Credit Note Image"
													aria-label="Credit Note Image"
													className="inline-flex items-center gap-0.5 text-[var(--theme-link)]"
												>
													<Image className="w-4 h-4" />
													<ExternalLink className="w-3 h-3" />
												</a>
											) : null}
										</span>
									</td>
									<td>
										<Ellipsis
											value={`${item.liftNumber} / ${item.poNumber}`}
											width={210}
										/>
									</td>
									<td>
										<Ellipsis value={item.partyName} />
									</td>
									<td>
										<Ellipsis value={item.productName} />
									</td>
									<td className="tabular-nums text-right">
										{Number(item.quantity).toLocaleString("en-IN", {
											maximumFractionDigits: 3,
										})}{" "}
										{item.unit}
									</td>
									<td>
										<Ellipsis value={item.reason} width={220} />
									</td>
									<td>
										<div
											title={item.mismatchRemark || ""}
											className="max-w-[220px] truncate whitespace-nowrap [&_*]:!whitespace-nowrap [&_p]:!inline [&_div]:!inline"
										>
											<MismatchRemark value={item.mismatchRemark} />
										</div>
									</td>
									<td className="text-center">
										<span
											className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize whitespace-nowrap ${item.status === "approved" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : item.status === "rejected" ? "bg-rose-50 text-rose-700 border-rose-200" : pending(item) ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-slate-50 text-slate-600 border-slate-200"}`}
										>
											{item.status === "draft"
												? "Pending Return"
												: item.status.replaceAll("_", " ")}
										</span>
									</td>
									<td>{formatDateStr(item.timestamp)}</td>
								</tr>
							))}
							{rows.length === 0 ? (
								<tr>
									<td
										colSpan={tab === "pending" ? 10 : 9}
										className="text-center py-8"
									>
										<div className="flex flex-col items-center justify-center gap-2">
											{tab === "pending" ? (
												<PackageX className="w-9 h-9 text-slate-300" />
											) : (
												<History className="w-9 h-9 text-slate-300" />
											)}
											<p className="text-sm font-semibold text-slate-600">
												No {tab} purchase returns found.
											</p>
										</div>
									</td>
								</tr>
							) : null}
						</tbody>
					</DataTable>
				</DataTableScrollArea>
			</div>
			{showAddReturn ? (
				<PurchaseReturnModal
					initialReturn={selectedReturn || undefined}
					accounts={accounts}
					returns={returns}
					deliveries={deliveries}
					receipts={receipts}
					pos={pos}
					transporters={transporters}
					onClose={() => {
						setShowAddReturn(false);
						setSelectedReturn(null);
					}}
					onSave={async (data) => {
						if (!onCreate) throw new Error("Return saving is unavailable");
						await onCreate(data);
						setTab("pending");
					}}
					onUpload={async (file) => {
						if (!onUpload) throw new Error("File upload is unavailable");
						return onUpload(file);
					}}
				/>
			) : null}
		</div>
	);
};
