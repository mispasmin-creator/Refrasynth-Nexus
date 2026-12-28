import React, { useState } from "react";
import { ExternalLink, PackageCheck, Search, History } from "lucide-react";
import type { FullkittingInput, FullkittingRecord } from "../types";
import {
	DataTable,
	DataTableHeader,
	DataTableHeaderCell,
	DataTableScrollArea,
} from "../components/DataTable";
import { CreateKittingModal } from "../components/CreateKittingModal";
import { MismatchRemark } from "../components/MismatchRemark";
import { formatDateStr, formatIndianCurrency } from "../utils/slaCalculator";

interface FullkittingPageProps {
	records?: FullkittingRecord[];
	onCreate?: (liftNumber: string, data: FullkittingInput) => Promise<void>;
	onUpload?: (
		file: File,
	) => Promise<{ success: boolean; fileId?: string; fileUrl: string }>;
}
const singleLine = (value: React.ReactNode, width = "max-w-[180px]") => (
	<div
		className={`${width} truncate whitespace-nowrap`}
		title={String(value ?? "")}
	>
		{value}
	</div>
);

export const FullkittingPage: React.FC<FullkittingPageProps> = ({
	records = [],
	onCreate,
	onUpload,
}) => {
	const [tab, setTab] = useState<"pending" | "history">("pending");
	const [search, setSearch] = useState("");
	const [selected, setSelected] = useState<FullkittingRecord | null>(null);
	const countFor = (status: "Pending" | "Done") =>
		records.filter((item) => item.status === status).length;
	const query = search.trim().toLowerCase();
	const rows = [...records]
		.filter((item) => item.status === (tab === "pending" ? "Pending" : "Done"))
		.filter(
			(item) =>
				!query ||
				[
					item.liftNumber,
					item.indentNo,
					item.poNumber,
					item.partyName,
					item.productName,
					item.billNo,
					item.kitting?.transporterName,
					item.kitting?.biltyNumber,
					item.kitting?.vehicleNumber,
				].some((value) =>
					String(value || "")
						.toLowerCase()
						.includes(query),
				),
		)
		.sort((a, b) =>
			String(
				tab === "pending" ? b.completedAt : b.kitting?.createdAt || "",
			).localeCompare(
				String(tab === "pending" ? a.completedAt : a.kitting?.createdAt || ""),
			),
		);
	const headings =
		tab === "pending"
			? [
					"Action",
					"Lift No.",
					"Indent No.",
					"Party Name",
					"Product",
					"Qty",
					"Bill No.",
					"Transporter",
					"Truck No.",
					"Accounts Completed",
					"Mismatch Remark",
				]
			: [
					"Lift No.",
					"Indent No.",
					"Party Name",
					"Product",
					"Kitting Status",
					"Transporter",
					"Vehicle",
					"Bilty No.",
					"Amount",
					"Remarks",
					"Created",
				];
	return (
		<div data-workspace-tab={tab}
			className="fullkitting-page min-h-full min-w-0 bg-white p-3 flex flex-col gap-3"
			style={{ fontFamily: "Calibri, Arial, sans-serif" }}
		>
			<style>{`
      .fullkitting-page .fk-search input { border:0 !important; border-radius:0 !important; box-shadow:none !important; background:transparent !important; outline:none !important; padding:0 !important; height:100% !important; min-width:0; }
      .fullkitting-page .fk-tabs { background:var(--theme-wash) !important; }
      .fullkitting-page .fk-tabs button.fk-tab { background:transparent !important; color:var(--theme-text) !important; -webkit-text-fill-color:var(--theme-text) !important; border:1px solid transparent !important; box-shadow:none !important; }
      .fullkitting-page .fk-tabs button.fk-tab[aria-pressed="true"] { background:var(--theme-surface) !important; border-color:var(--theme-border) !important; box-shadow:0 1px 3px #00000012 !important; }
      .fullkitting-page .fk-tab span { color:var(--theme-text) !important; -webkit-text-fill-color:var(--theme-text) !important; }
      .fullkitting-page .fk-table thead th { position:sticky; top:0; background:var(--theme-table-head); z-index:2; white-space:nowrap; }
      .fullkitting-page .fk-pending thead th:first-child { left:0; z-index:4; }
      .fullkitting-page .fk-remark, .fullkitting-page .fk-remark * { white-space:nowrap !important; }
      .fullkitting-page .fk-remark { max-width:220px; overflow:hidden; text-overflow:ellipsis; }
      .fullkitting-page .fk-toolbar { container-type:inline-size; }
      .fullkitting-page .fk-short-tabs { display:none; }
      @container (max-width: 440px) { .fullkitting-page .fk-long-tabs { display:none; } .fullkitting-page .fk-short-tabs { display:inline; } }
    `}</style>
			<div className="flex items-center gap-3 shrink-0 px-1 py-1">
				<PackageCheck className="w-6 h-6 text-blue-700 shrink-0" />
				<div>
					<h1 className="text-lg font-bold text-slate-800">Fullkitting</h1>
					<p className="text-xs text-slate-500">
						Entries that completed Accounts Final Audit
					</p>
				</div>
			</div>
			<div className="fk-toolbar flex items-center gap-2 min-w-0 flex-nowrap shrink-0">
				<div className="fk-search flex items-center gap-2 min-w-0 flex-1 max-w-[340px] h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 focus-within:border-slate-400">
					<Search className="w-4 h-4 shrink-0 text-slate-400 pointer-events-none" />
					<input
						aria-label="Search fullkitting"
						placeholder="Search lift, indent, party..."
						value={search}
						onChange={(event) => setSearch(event.target.value)}
						className="w-full min-w-0 text-xs text-slate-800"
					/>
				</div>
				<div className="flex-1 min-w-0" />
				<div className="fk-tabs flex items-center shrink-0 h-[34px] rounded-full border border-slate-200 p-[3px] gap-1">
					{(["pending", "history"] as const).map((value) => (
						<button
							key={value}
							type="button"
							aria-pressed={tab === value}
							onClick={() => setTab(value)}
							className="fk-tab inline-flex items-center justify-center h-full rounded-full px-2 sm:px-4 text-xs font-semibold whitespace-nowrap cursor-pointer"
						>
							<span className="fk-long-tabs">
								{value === "pending" ? "Pending Kitting" : "Kitting History"}
							</span>
							<span className="fk-short-tabs">
								{value === "pending" ? "Pending" : "History"}
							</span>
							<span className="ml-1">
								({countFor(value === "pending" ? "Pending" : "Done")})
							</span>
						</button>
					))}
				</div>
			</div>
			<div
				className={`fk-table ${tab === "pending" ? "fk-pending" : ""} shrink-0 min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white`}
			>
				<DataTableScrollArea>
					<DataTable paginationKey={JSON.stringify([search, tab])}>
						<DataTableHeader>
							<tr>
								{headings.map((heading) => (
									<DataTableHeaderCell key={heading}>
										<div
											className={`whitespace-nowrap ${heading === "Kitting Status" ? "text-center" : heading === "Qty" || heading === "Amount" ? "text-right" : ""}`}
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
									key={item.liftNumber}
									className="h-9 hover:bg-slate-50 text-xs text-slate-600 [&_td]:px-3 [&_td]:py-1 [&_td]:border-b [&_td]:border-slate-100 [&_td]:whitespace-nowrap"
								>
									{tab === "pending" ? (
										<>
											<td className="sticky left-0 z-[1] bg-white">
												<button
													type="button"
													disabled={!onCreate}
													onClick={() => setSelected(item)}
													className="inline-flex items-center gap-1.5 h-7 rounded-md bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50 whitespace-nowrap"
												>
													<ExternalLink className="w-3.5 h-3.5" />
													Create Kitting
												</button>
											</td>
											<td className="font-semibold text-blue-700 tabular-nums">
												{item.liftNumber}
											</td>
											<td className="tabular-nums">{item.indentNo || "-"}</td>
											<td>{singleLine(item.partyName || "-")}</td>
											<td>{singleLine(item.productName || "-")}</td>
											<td className="text-right tabular-nums">
												{item.quantity}
											</td>
											<td className="tabular-nums">{item.billNo || "-"}</td>
											<td>{singleLine(item.transporterName || "-")}</td>
											<td className="tabular-nums">{item.truckNo || "-"}</td>
											<td>{formatDateStr(item.completedAt) || "-"}</td>
											<td>
												<div
													className="fk-remark"
													title={item.mismatchRemark || ""}
												>
													<MismatchRemark value={item.mismatchRemark} />
												</div>
											</td>
										</>
									) : (
										<>
											<td className="font-semibold text-blue-700 tabular-nums">
												{item.liftNumber}
											</td>
											<td className="tabular-nums">{item.indentNo || "-"}</td>
											<td>{singleLine(item.partyName || "-")}</td>
											<td>{singleLine(item.productName || "-")}</td>
											<td className="text-center">
												<span
													className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${/^(done|completed)$/i.test(String(item.kitting?.status || "")) ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-700"}`}
												>
													{item.kitting?.status || "-"}
												</span>
											</td>
											<td>
												{singleLine(item.kitting?.transporterName || "-")}
											</td>
											<td className="tabular-nums">
												{item.kitting?.vehicleNumber || "-"}
											</td>
											<td className="tabular-nums">
												{item.kitting?.biltyNumber || "-"}
											</td>
											<td className="text-right tabular-nums">
												{item.kitting?.amount == null
													? "-"
													: formatIndianCurrency(Number(item.kitting.amount))}
											</td>
											<td>
												{singleLine(
													item.kitting?.remarks || "-",
													"max-w-[220px]",
												)}
											</td>
											<td>
												{formatDateStr(item.kitting?.createdAt || "") || "-"}
											</td>
										</>
									)}
								</tr>
							))}
							{rows.length === 0 ? (
								<tr>
									<td colSpan={headings.length} className="text-center">
										<div className="flex flex-col items-center justify-center gap-2 py-8 text-slate-500">
											{tab === "pending" ? (
												<PackageCheck className="w-9 h-9 text-slate-400" />
											) : (
												<History className="w-9 h-9 text-slate-400" />
											)}
											<span className="text-sm font-medium">
												No fullkitting records found.
											</span>
										</div>
									</td>
								</tr>
							) : null}
						</tbody>
					</DataTable>
				</DataTableScrollArea>
			</div>
			{selected && onCreate && (
				<CreateKittingModal
					record={selected}
					onClose={() => setSelected(null)}
					onUpload={onUpload}
					onSubmit={async (data) => {
						await onCreate(selected.liftNumber, data);
						setTab("history");
					}}
				/>
			)}
		</div>
	);
};
