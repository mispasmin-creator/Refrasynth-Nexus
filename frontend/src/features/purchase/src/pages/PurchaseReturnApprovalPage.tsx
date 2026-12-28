import React, { useState } from "react";
import { BadgeCheck, Search, ClipboardCheck, History } from "lucide-react";
import type { PurchaseReturnRecord } from "../types";
import {
	DataTable,
	DataTableHeader,
	DataTableHeaderCell,
	DataTableScrollArea,
} from "../components/DataTable";
import { MismatchRemark } from "../components/MismatchRemark";
import { formatDateStr } from "../utils/slaCalculator";
import { isPurchaseReturnHistory } from "../utils/purchaseReturn";

export const PurchaseReturnApprovalPage: React.FC<{
	returns: PurchaseReturnRecord[];
	onDecision?: (
		returnId: string,
		decision: "approved" | "rejected",
	) => Promise<void>;
}> = ({ returns, onDecision }) => {
	const [search, setSearch] = useState("");
	const [tab, setTab] = useState<"pending" | "history">("pending");
	const [savingId, setSavingId] = useState<string | null>(null);
	const [error, setError] = useState("");
	const decide = async (
		returnId: string,
		decision: "approved" | "rejected",
	) => {
		if (savingId) return;
		setSavingId(returnId);
		setError("");
		try {
			if (!onDecision) throw new Error("Return approval is unavailable");
			await onDecision(returnId, decision);
			setTab("history");
		} catch (err: any) {
			setError(err.message || "Could not update return approval");
		} finally {
			setSavingId(null);
		}
	};
	const rows = [...returns]
		.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
		.filter(
			(item) =>
				(tab === "pending"
					? item.status === "pending_approval"
					: isPurchaseReturnHistory(item.status)) &&
				[
					item.returnNumber,
					item.liftNumber,
					item.partyName,
					item.productName,
					item.reason,
					item.mismatchRemark || "",
				].some((value) =>
					value.toLowerCase().includes(search.trim().toLowerCase()),
				),
		);
	const counts = {
		pending: returns.filter((item) => item.status === "pending_approval")
			.length,
		history: returns.filter((item) => isPurchaseReturnHistory(item.status))
			.length,
	};
	const headings = [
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
	];
	return (
		<div data-workspace-tab={tab} data-workspace-default-action="approve"
			className="purchase-return-approval min-h-full min-w-0 bg-white p-3 flex flex-col gap-3"
			style={{ fontFamily: "Calibri, Arial, sans-serif" }}
		>
			<style>{`
      .purchase-return-approval .approval-tabs button.approval-tab { background: transparent !important; color: var(--theme-text) !important; -webkit-text-fill-color: var(--theme-text) !important; border: 1px solid transparent !important; }
      .purchase-return-approval .approval-tabs button.approval-tab[aria-pressed="true"] { background: var(--theme-surface) !important; border-color: var(--theme-border) !important; box-shadow: 0 1px 3px #00000012 !important; }
      .purchase-return-approval .approval-tabs button.approval-tab span { color: var(--theme-text) !important; -webkit-text-fill-color: var(--theme-text) !important; }
      .purchase-return-approval .approval-table thead th { position: sticky; top: 0; background: var(--theme-table-head); z-index: 2; white-space: nowrap; }
      .purchase-return-approval .approval-table.approval-pending thead th:first-child { left: 0; z-index: 4; }
      .purchase-return-approval .approval-remark, .purchase-return-approval .approval-remark * { white-space: nowrap !important; }
      .purchase-return-approval .approval-remark { overflow: hidden; text-overflow: ellipsis; max-width: 220px; }
    `}</style>
			<div className="flex items-center gap-3 shrink-0 px-1 py-1">
				<BadgeCheck className="w-6 h-6 text-blue-700 shrink-0" />
				<div>
					<h1 className="text-lg font-bold text-slate-800">
						Purchase Return Approval
					</h1>
					<p className="text-xs text-slate-500">
						Return requests and original mismatch remarks
					</p>
				</div>
			</div>
			<div className="flex items-center gap-2 min-w-0 flex-nowrap shrink-0">
				<div className="relative min-w-0 flex-1 max-w-[340px]">
					<Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
					<input
						aria-label="Search return approvals"
						placeholder="Search requests or remarks..."
						value={search}
						onChange={(event) => setSearch(event.target.value)}
						className="w-full min-w-0 h-[34px] rounded-lg border border-slate-200 bg-white pl-9 pr-2 text-xs outline-none focus:border-slate-400"
					/>
				</div>
				<div className="flex-1 min-w-0" />
				<div className="approval-tabs flex items-center shrink-0 h-[34px] rounded-full border border-slate-200 bg-slate-50 p-[3px] gap-1">
					{(["pending", "history"] as const).map((value) => (
						<button
							key={value}
							type="button"
							aria-pressed={tab === value}
							onClick={() => setTab(value)}
							className="approval-tab inline-flex items-center justify-center h-full rounded-full px-2 sm:px-4 text-xs font-semibold whitespace-nowrap cursor-pointer"
						>
							<span>
								{value === "pending" ? "Pending" : "History"} ({counts[value]})
							</span>
						</button>
					))}
				</div>
			</div>
			{error ? (
				<p
					role="alert"
					className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
				>
					{error}
				</p>
			) : null}
			<div
				className={`approval-table ${tab === "pending" ? "approval-pending" : ""} shrink-0 min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white`}
			>
				<DataTableScrollArea>
					<DataTable paginationKey={JSON.stringify([search, tab])}>
						<DataTableHeader>
							<tr>
								{headings.map((heading) => (
									<DataTableHeaderCell key={heading}>
										<div
											className={`whitespace-nowrap ${heading === "Status" ? "text-center" : heading === "Return Qty" ? "text-right" : ""}`}
										>
											{heading}
										</div>
									</DataTableHeaderCell>
								))}
							</tr>
						</DataTableHeader>
						<tbody>
							{rows.map((item) => (
								<tr
									key={item.id}
									className="h-9 hover:bg-slate-50 text-xs text-slate-600 [&_td]:px-3 [&_td]:py-1 [&_td]:border-b [&_td]:border-slate-100 [&_td]:whitespace-nowrap"
								>
									{tab === "pending" ? (
										<td className="sticky left-0 z-[1] bg-white">
											<div className="flex items-center gap-1.5 whitespace-nowrap">
												<button
													type="button"
													disabled={!!savingId || !onDecision}
													onClick={() => decide(item.id, "approved")}
													className="h-7 rounded-md bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
												>
													{savingId === item.id ? "Saving..." : "Approve"}
												</button>
												<button
													type="button"
													disabled={!!savingId || !onDecision}
													onClick={() => decide(item.id, "rejected")}
													className="h-7 rounded-md bg-red-50 border border-red-200 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer disabled:opacity-50"
												>
													Reject
												</button>
											</div>
										</td>
									) : null}
									<td className="font-semibold text-blue-700 tabular-nums">
										{item.returnNumber}
									</td>
									<td>
										<span>{item.liftNumber}</span>
										<span className="text-slate-400"> / </span>
										<span>{item.poNumber}</span>
									</td>
									<td>
										<div
											className="max-w-[180px] truncate"
											title={item.partyName}
										>
											{item.partyName}
										</div>
									</td>
									<td>
										<div
											className="max-w-[150px] truncate"
											title={item.productName}
										>
											{item.productName}
										</div>
									</td>
									<td className="text-right tabular-nums">
										{item.quantity} {item.unit}
									</td>
									<td>
										<div className="max-w-[200px] truncate" title={item.reason}>
											{item.reason}
										</div>
									</td>
									<td>
										<div
											className="approval-remark"
											title={item.mismatchRemark || ""}
										>
											<MismatchRemark value={item.mismatchRemark} />
										</div>
									</td>
									<td className="text-center">
										<span
											className={`inline-flex items-center justify-center rounded-full px-2 py-0.5 text-[11px] font-medium capitalize whitespace-nowrap ${item.status === "approved" ? "bg-emerald-50 text-emerald-700" : item.status === "rejected" ? "bg-red-50 text-red-700" : item.status === "pending_approval" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-700"}`}
										>
											{item.status.replaceAll("_", " ")}
										</span>
									</td>
									<td className="tabular-nums">
										{formatDateStr(item.timestamp)}
									</td>
								</tr>
							))}
							{rows.length === 0 ? (
								<tr>
									<td colSpan={headings.length} className="text-center">
										<div className="flex flex-col items-center justify-center gap-2 py-8 text-slate-500">
											{tab === "pending" ? (
												<ClipboardCheck className="w-9 h-9 text-slate-400" />
											) : (
												<History className="w-9 h-9 text-slate-400" />
											)}
											<span className="text-sm font-medium">
												No return approval records found.
											</span>
										</div>
									</td>
								</tr>
							) : null}
						</tbody>
					</DataTable>
				</DataTableScrollArea>
			</div>
		</div>
	);
};
