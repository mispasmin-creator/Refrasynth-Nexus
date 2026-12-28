import React, { useState } from "react";
import { ReceiptIndianRupee, Search } from "lucide-react";
import type { DebitNoteInput, DebitNoteRecord } from "../types";
import { DebitNoteModal } from "../components/DebitNoteModal";
import {
	DataTable,
	DataTableHeader,
	DataTableHeaderCell,
	DataTableScrollArea,
} from "../components/DataTable";
import { MismatchRemark } from "../components/MismatchRemark";
import { formatDateStr, formatIndianCurrency } from "../utils/slaCalculator";

export const DebitNotePage: React.FC<{
	notes: DebitNoteRecord[];
	onUpdate?: (id: string, data: DebitNoteInput) => Promise<void>;
}> = ({ notes, onUpdate }) => {
	const [search, setSearch] = useState("");
	const [selected, setSelected] = useState<DebitNoteRecord | null>(null);
	const rows = [...notes]
		.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
		.filter((item) =>
			[
				item.debitNoteNumber,
				item.returnNumber,
				item.liftNumber,
				item.partyName,
				item.reason,
				item.mismatchRemark || "",
			].some((value) =>
				value.toLowerCase().includes(search.trim().toLowerCase()),
			),
		);
	const headings = [
		"Action",
		"Debit Note No.",
		"Return No.",
		"Lift / PO",
		"Party Name",
		"Amount",
		"Debit Reason",
		"Mismatch Remark",
		"Status",
		"Created",
	];
	return (
		<div
			className="min-h-full min-w-0 bg-white p-3 space-y-3"
			style={{ fontFamily: "Calibri, Arial, sans-serif" }}
		>
			<div className="flex items-center gap-3 px-1 py-2">
				<div className="rounded-lg bg-slate-100 p-2">
					<ReceiptIndianRupee className="w-6 h-6 text-[#28548e]" />
				</div>
				<div>
					<h1 className="text-lg font-bold text-slate-800">Debit Note</h1>
					<p className="text-xs text-slate-500">
						Supplier adjustments with original mismatch remarks
					</p>
				</div>
			</div>
			<div className="rounded-xl border border-slate-200 bg-white min-w-0 overflow-hidden">
				<div className="flex items-center p-2 border-b border-slate-200">
					<div className="flex items-center gap-2 h-[34px] w-full max-w-[340px] rounded-lg border border-slate-200 px-3">
						<Search className="w-4 h-4 shrink-0 text-slate-400" />
						<input
							aria-label="Search debit notes"
							placeholder="Search debit notes or remarks..."
							value={search}
							onChange={(event) => setSearch(event.target.value)}
							className="w-full min-w-0 !h-full !border-0 !rounded-none !bg-transparent !p-0 !shadow-none !ring-0 !outline-none text-xs text-slate-800 focus:!border-0 focus:!shadow-none focus:!ring-0 focus:!outline-none"
						/>
					</div>
				</div>
				<DataTableScrollArea>
					<DataTable paginationKey={search}>
						<DataTableHeader>
							<tr>
								{headings.map((heading) => (
									<DataTableHeaderCell key={heading}>
										<div
											className={`sticky top-0 whitespace-nowrap ${heading === "Status" ? "text-center" : heading === "Amount" ? "text-right" : ""}`}
										>
											{heading}
										</div>
									</DataTableHeaderCell>
								))}
							</tr>
						</DataTableHeader>
						<tbody>
							{rows.map((item) => {
								const status = String(item.status || "").toLowerCase();
								const tone = ["completed", "approved", "paid"].includes(status)
									? "bg-emerald-50 text-emerald-700"
									: ["rejected", "cancelled"].includes(status)
										? "bg-red-50 text-red-700"
										: "bg-amber-50 text-amber-700";
								return (
									<tr
										key={item.id}
										className="group h-9 hover:bg-slate-50 text-xs text-slate-600 [&_td]:px-3 [&_td]:py-1 [&_td]:border-b [&_td]:border-slate-100 [&_td]:whitespace-nowrap"
									>
										<td className="sticky left-0 z-10 bg-white group-hover:bg-slate-50">
											<button
												type="button"
												onClick={() => setSelected(item)}
												className="rounded-md bg-[var(--accent,#28548e)] px-3 h-7 text-xs font-semibold text-[var(--on-accent,#fff)] hover:opacity-90 cursor-pointer"
											>
												Update
											</button>
										</td>
										<td className="font-semibold text-[#28548e] tabular-nums">
											{item.debitNoteNumber}
										</td>
										<td>{item.returnNumber || "-"}</td>
										<td>
											{item.liftNumber || "-"}
											{item.poNumber ? (
												<span className="text-slate-500">
													{" "}
													/ {item.poNumber}
												</span>
											) : null}
										</td>
										<td>
											<span
												className="block max-w-[200px] truncate"
												title={item.partyName}
											>
												{item.partyName}
											</span>
										</td>
										<td className="text-right font-medium tabular-nums">
											{formatIndianCurrency(Number(item.amount))}
										</td>
										<td>
											<span
												className="block max-w-[220px] truncate"
												title={item.reason}
											>
												{item.reason}
											</span>
										</td>
										<td>
											<div
												title={item.mismatchRemark || ""}
												className="max-w-[240px] overflow-hidden text-ellipsis whitespace-nowrap [&_*]:!inline [&_*]:!whitespace-nowrap [&_br]:hidden"
											>
												<MismatchRemark value={item.mismatchRemark} />
											</div>
										</td>
										<td className="text-center">
											<span
												className={`inline-block rounded-full px-2 py-0.5 capitalize whitespace-nowrap ${tone}`}
											>
												{item.status}
											</span>
										</td>
										<td>{formatDateStr(item.timestamp)}</td>
									</tr>
								);
							})}
							{rows.length === 0 ? (
								<tr>
									<td colSpan={10} className="py-8 text-center">
										<div className="flex flex-col items-center gap-2">
											<ReceiptIndianRupee className="w-9 h-9 text-slate-400" />
											<span className="text-sm font-medium text-slate-600">
												No debit notes found.
											</span>
										</div>
									</td>
								</tr>
							) : null}
						</tbody>
					</DataTable>
				</DataTableScrollArea>
			</div>
			{selected ? (
				<DebitNoteModal
					note={selected}
					onClose={() => setSelected(null)}
					onSave={async (data) => {
						if (!onUpdate) throw new Error("Debit note saving is unavailable");
						await onUpdate(selected.id, data);
					}}
				/>
			) : null}
		</div>
	);
};
