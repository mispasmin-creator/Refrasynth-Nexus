import {
	Package2,
	Files,
	CheckCircle,
	Clock,
	FilePen,
	FileText,
	ExternalLink,
	FileX,
	Search,
	ListFilter,
	Download,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { supabase, supabaseEnabled } from "@/lib/supabase";
// import { toast } from "sonner";
import { toast } from "react-toastify";

type Status = "Revised" | "Not Received" | "Received";
interface HistoryData {
	poNumber: string;
	poCopy: string;
	vendorName: string;
	preparedBy: string;
	approvedBy: string;
	totalAmount: number;
	status: Status;
	timestamp: string;
	firmName: string;
}
const money = (n: number) =>
	n.toLocaleString("en-IN", {
		style: "currency",
		currency: "INR",
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});
const dateText = (s: string) => {
	const d = new Date(s);
	return s && !Number.isNaN(d.getTime())
		? d.toLocaleDateString("en-US", {
				month: "2-digit",
				day: "2-digit",
				year: "numeric",
			})
		: "-";
};
const dateKey = (s: string) => {
	const d = new Date(s);
	return s && !Number.isNaN(d.getTime())
		? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
		: "";
};
const statusStyle: Record<Status, string> = {
	Received: "bg-[var(--theme-success-soft,#DCFCE7)] text-[var(--theme-success,#15803D)]",
	"Not Received": "bg-[var(--theme-warning-soft,#FEF3C7)] text-[var(--theme-warning,#B45309)]",
	Revised: "bg-[var(--theme-purple-soft,#F3E8FF)] text-[var(--theme-link,#7C3AED)]",
};
const cards = [
	{ label: "Total POs", value: "All", color: "var(--theme-link, #0866DC)", Icon: Files },
	{ label: "Received", value: "Received", color: "var(--theme-success, #15803D)", Icon: CheckCircle },
	{
		label: "Not Received",
		value: "Not Received",
		color: "var(--theme-warning, #D97706)",
		Icon: Clock,
	},
	{ label: "Revised", value: "Revised", color: "var(--theme-purple, #7C3AED)", Icon: FilePen },
] as const;
const control =
	"h-[30px] min-h-0 rounded-md border border-[var(--theme-border,#D5E3F5)] bg-white px-2.5 text-xs text-[var(--theme-text,#334155)] outline-none focus:border-[#0866DC]";
const csvCell = (v: unknown) => {
	let s = String(v ?? "");
	if (typeof v === "string" && /^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
	return '"' + s.replace(/"/g, '""') + '"';
};

export default function POHistory() {
	const { user } = useAuth();
	const firmAccess = user?.firmNameMatch;
	const [historyData, setHistoryData] = useState<HistoryData[]>([]);
	const [dataLoading, setDataLoading] = useState(false);
	const [errorMessage, setErrorMessage] = useState("");
	const [statusFilter, setStatusFilter] = useState("All");
	const [search, setSearch] = useState("");
	const [firm, setFirm] = useState("");
	const [vendor, setVendor] = useState("");
	const [fromDate, setFromDate] = useState("");
	const [toDate, setToDate] = useState("");
	const [filterOpen, setFilterOpen] = useState(false);
	const filterPanelRef = useRef<HTMLDivElement>(null);
	const filterButtonRef = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		if (!filterOpen) return;
		const outside = (event: PointerEvent) => {
			const target = event.target;
			if (!(target instanceof Node)) return;
			if (
				filterPanelRef.current?.contains(target) ||
				filterButtonRef.current?.contains(target)
			)
				return;
			setFilterOpen(false);
		};
		const escape = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setFilterOpen(false);
				filterButtonRef.current?.focus();
			}
		};
		document.addEventListener("pointerdown", outside, true);
		document.addEventListener("keydown", escape);
		return () => {
			document.removeEventListener("pointerdown", outside, true);
			document.removeEventListener("keydown", escape);
		};
	}, [filterOpen]);

	useEffect(() => {
		let active = true;
		setHistoryData([]);
		setFirm("");
		setVendor("");
		setErrorMessage("");
		if (!supabaseEnabled || !firmAccess) {
			setDataLoading(false);
			return;
		}
		async function fetchPOHistory() {
			try {
				setDataLoading(true);
				// Paginate to avoid silently dropping rows at the API row limit.
				const pageSize = 500;
				const fetchPages = async (makeQuery: () => any) => {
					const rows: any[] = [];
					for (let offset = 0; ; offset += pageSize) {
						const { data, error } = await makeQuery().range(
							offset,
							offset + pageSize - 1,
						);
						if (error) throw error;
						if (!active) return [];
						rows.push(...(data || []));
						if (!data || data.length < pageSize) return rows;
					}
				};
				const [poMasterData, indentData, receivedData] = await Promise.all([
					fetchPages(() => {
						let q = supabase
							.from("po_master")
							.select(
								"po_number,pdf,party_name,prepared_by,approved_by,total_po_amount,timestamp,firm_name_match",
							)
							.order("timestamp", { ascending: false })
							.order("po_number", { ascending: true });
						if (firmAccess!.toLowerCase() !== "all")
							q = q.eq("firm_name_match", firmAccess);
						return q;
					}),
					fetchPages(() =>
						supabase
							.from("indent")
							.select("indent_number,po_number")
							.not("po_number", "is", null)
							.order("indent_number"),
					),
					fetchPages(() =>
						supabase
							.from("received")
							.select("po_number")
							.not("po_number", "is", null)
							.order("po_number"),
					),
				]);
				if (!active) return;
				const indentPoNumbers = new Set(
					indentData.map((r) => r.po_number).filter(Boolean),
				);
				const receivedPoNumbers = new Set(
					receivedData.map((r) => r.po_number).filter(Boolean),
				);
				const uniquePOMap = new Map<string, any>();
				poMasterData.forEach((sheet) => {
					if (sheet.po_number && !uniquePOMap.has(sheet.po_number))
						uniquePOMap.set(sheet.po_number, sheet);
				});
				const processed: HistoryData[] = Array.from(uniquePOMap.values()).map(
					(sheet) => ({
						poNumber: sheet.po_number,
						poCopy: sheet.pdf || "",
						vendorName: sheet.party_name || "",
						preparedBy: sheet.prepared_by || "",
						approvedBy: sheet.approved_by || "",
						totalAmount: Number(sheet.total_po_amount) || 0,
						timestamp: sheet.timestamp || "",
						firmName: sheet.firm_name_match || "",
						status: indentPoNumbers.has(sheet.po_number)
							? receivedPoNumbers.has(sheet.po_number)
								? "Received"
								: "Not Received"
							: "Revised",
					}),
				);
				processed.sort(
					(a, b) =>
						(new Date(b.timestamp).getTime() || 0) -
						(new Date(a.timestamp).getTime() || 0),
				);
				setHistoryData(processed);
			} catch (error) {
				if (!active) return;
				console.error("Error fetching PO history:", error);
				setErrorMessage("Failed to fetch PO history");
				toast.error("Failed to fetch PO history");
				setHistoryData([]);
			} finally {
				if (active) setDataLoading(false);
			}
		}
		fetchPOHistory();
		return () => {
			active = false;
		};
	}, [firmAccess]);

	const firms = useMemo(
		() =>
			Array.from(
				new Set(historyData.map((r) => r.firmName).filter(Boolean)),
			).sort(),
		[historyData],
	);
	const vendors = useMemo(
		() =>
			Array.from(
				new Set(historyData.map((r) => r.vendorName).filter(Boolean)),
			).sort(),
		[historyData],
	);
	const baseRows = useMemo(
		() =>
			historyData.filter((r) => {
				const d = dateKey(r.timestamp);
				return (
					(!firm || r.firmName === firm) &&
					(!vendor || r.vendorName === vendor) &&
					(!fromDate || (d && d >= fromDate)) &&
					(!toDate || (d && d <= toDate)) &&
					[
						r.poNumber,
						r.vendorName,
						r.preparedBy,
						r.approvedBy,
						r.firmName,
						r.status,
						dateText(r.timestamp),
						String(r.totalAmount),
					]
						.join(" ")
						.toLowerCase()
						.includes(search.trim().toLowerCase())
				);
			}),
		[historyData, firm, vendor, fromDate, toDate, search],
	);
	const filteredData = useMemo(
		() =>
			baseRows.filter(
				(r) => statusFilter === "All" || r.status === statusFilter,
			),
		[baseRows, statusFilter],
	);
	const totalAmount = filteredData.reduce((s, r) => s + r.totalAmount, 0);
	const filterCount =
		Number(!!firm) + Number(!!vendor) + Number(!!fromDate || !!toDate);
	function clearAll() {
		setFirm("");
		setVendor("");
		setFromDate("");
		setToDate("");
		setSearch("");
		setStatusFilter("All");
	}
	function exportCsv() {
		const lines = [
			[
				"PO Number",
				"PO Copy",
				"PO Date",
				"Firm Name",
				"Vendor Name",
				"Amount",
				"Status",
				"Prepared By",
				"Approved By",
			],
			...filteredData.map((r) => [
				r.poNumber,
				r.poCopy,
				dateText(r.timestamp),
				r.firmName,
				r.vendorName,
				r.totalAmount,
				r.status,
				r.preparedBy,
				r.approvedBy,
			]),
		];
		const url = URL.createObjectURL(
			new Blob(
				[
					"\uFEFF" +
						lines.map((row) => row.map(csvCell).join(",")).join("\r\n"),
				],
				{ type: "text/csv;charset=utf-8;" },
			),
		);
		const a = document.createElement("a");
		a.href = url;
		a.download = "PO_History.csv";
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}
	return (
		<div className="po-history-page w-full min-w-0 space-y-3 p-3 text-[var(--theme-text,#10243E)]">
			<style>{`
                .po-history-page button:not(:disabled), .po-history-page a, .po-history-page select, .po-history-page input[type=date] { cursor:pointer; }
                .po-history-page button:disabled { cursor:not-allowed; opacity:.55; }
                .po-history-page button:hover:not(:disabled) { color:var(--theme-text,#10243E); background:var(--theme-wash,#E8F2FF); }
                .po-history-page input, .po-history-page select { box-shadow:none; font-size:12px; }
                .po-history-page .po-control { height:30px !important; min-height:30px !important; }
                .po-history-page .po-toolbar { position:relative; z-index:30; isolation:isolate; overflow:visible !important; }
                .po-history-page .po-table-wrap { position:relative; z-index:0; isolation:isolate; }
                .po-history-page .po-search { display:flex; align-items:center; gap:7px; height:30px !important; min-height:30px !important; box-sizing:border-box; border:1px solid var(--theme-border,#D5E3F5); border-radius:6px; padding:0 9px; background:var(--theme-surface,white); flex-shrink:0; }
                .po-history-page .po-search:focus-within { border-color:#0866DC; }
                .po-history-page .po-search input { border:0 !important; border-radius:0 !important; outline:none !important; box-shadow:none !important; background:transparent !important; padding:0 !important; margin:0 !important; height:28px !important; min-height:0 !important; line-height:normal !important; width:100%; min-width:0; font-size:12px !important; }
                .po-history-page .po-control { box-sizing:border-box; border-radius:6px !important; font-size:12px !important; }
                .po-history-page .po-filter-panel { position:absolute; z-index:100; top:calc(100% + 6px); right:0; width:320px !important; max-width:100%; background:var(--theme-surface,white); box-sizing:border-box; }
                .po-history-page .po-done { height:30px !important; min-height:30px !important; border-radius:6px !important; background:#0866DC !important; color:white !important; }
                .po-history-page .po-done:hover { background:#0755B8 !important; color:white !important; }
                .po-history-page .po-grid { border-collapse:separate; border-spacing:0; width:100%; min-width:960px; font-size:12px; }
                .po-history-page .po-grid th { position:sticky; top:0; z-index:2; background:var(--theme-table-head,#EAF2FC); height:32px; padding:0 6px; white-space:nowrap; font-weight:600; text-align:left; color:var(--theme-text,#475569); box-sizing:border-box; }
                .po-history-page .po-grid td { height:30px; padding:2px 6px; box-sizing:border-box; white-space:nowrap; border-bottom:0.5px solid var(--theme-border,#E2E8F0); line-height:23px; }
                .po-history-page .po-grid tbody tr:nth-child(odd) { background:var(--theme-surface,#FFFFFF); }
                .po-history-page .po-grid tbody tr:nth-child(even) { background:var(--theme-surface,#F8FAFC); }
                .po-history-page .po-grid tbody tr:hover { background:var(--theme-wash,#E8F2FF); }
                .po-history-page .po-grid .po-amount { text-align:right; font-variant-numeric:tabular-nums; }
                .po-history-page .po-pdf { display:inline-flex; align-items:center; gap:4px; height:24px; line-height:20px; border:1px solid var(--theme-border,#BFDBFE); border-radius:4px; padding:0 7px; color:var(--theme-link,#0866DC); background:var(--theme-wash,#EFF6FF); text-decoration:none; }
                .po-history-page .po-pdf:hover { color:var(--theme-text,#10243E); background:var(--theme-wash,#DBEAFE); }
            `}</style>
			<header className="flex min-h-[76px] items-center gap-3 rounded-lg border border-[var(--theme-border,#D5E3F5)] bg-white px-4 py-3">
				<div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-md bg-[var(--theme-wash,#DBEAFE)] text-[var(--theme-link,#0866DC)]">
					<Package2 size={23} />
				</div>
				<div>
					<h1 className="text-lg font-semibold leading-tight">PO History</h1>
					<p className="mt-1 text-xs text-[var(--theme-muted,#64748B)]">
						View purchase orders and track receipt status.
					</p>
				</div>
			</header>
			<div className="grid grid-cols-2 gap-2 md:grid-cols-4">
				{cards.map(({ label, value, color, Icon }) => (
					<button
						type="button"
						key={value}
						aria-pressed={statusFilter === value}
						onClick={() => setStatusFilter(value)}
						className="min-h-[68px] rounded-md border bg-white p-2.5 text-left"
						style={{
							borderColor: statusFilter === value ? "#0866DC" : "#D5E3F5",
						}}
					>
						<div className="flex items-center justify-between gap-2">
							<span className="text-xs text-[var(--theme-muted,#64748B)]">{label}</span>
							<Icon size={16} style={{ color }} />
						</div>
						<div
							className="mt-1 text-2xl font-semibold tabular-nums"
							style={{ color }}
						>
							{value === "All"
								? baseRows.length
								: baseRows.filter((r) => r.status === value).length}
						</div>
					</button>
				))}
			</div>
			<div className="po-toolbar">
				<div className="flex items-center gap-2 overflow-x-auto pb-0.5">
					<div className="po-search w-[200px] sm:w-[230px]">
						<Search size={14} className="shrink-0 text-[var(--theme-muted,#64748B)]" />
						<input
							aria-label="Search purchase orders"
							className="w-full min-w-0 bg-transparent text-xs outline-none"
							placeholder="Search PO, vendor..."
							value={search}
							onChange={(e) => setSearch(e.target.value)}
						/>
					</div>
					<div className="flex-1" />
					<select
						aria-label="Filter by status"
						className={`${control} po-control w-[145px] shrink-0`}
						value={statusFilter}
						onChange={(e) => setStatusFilter(e.target.value)}
					>
						{cards.map((c) => (
							<option key={c.value} value={c.value}>
								{c.value === "All" ? "All Status" : c.label}
							</option>
						))}
					</select>
					<button
						ref={filterButtonRef}
						type="button"
						aria-controls="po-history-filters"
						aria-expanded={filterOpen}
						onClick={() => setFilterOpen((v) => !v)}
						className={`${control} po-control flex shrink-0 items-center gap-1.5 ${filterOpen ? "!bg-[var(--theme-wash,#DBEAFE)]" : ""}`}
					>
						<ListFilter size={14} />
						Filter{filterCount ? ` (${filterCount})` : ""}
					</button>
					<button
						type="button"
						onClick={exportCsv}
						disabled={dataLoading}
						className={`${control} po-control flex shrink-0 items-center gap-1.5`}
					>
						<Download size={14} />
						CSV
					</button>
				</div>
				{filterOpen && (
					<div
						ref={filterPanelRef}
						id="po-history-filters"
						aria-label="PO filters"
						className="po-filter-panel space-y-3 rounded-md border border-[var(--theme-border,#D5E3F5)] bg-white p-3 shadow-lg"
					>
						<div className="flex items-center justify-between border-b border-[var(--theme-border,#D5E3F5)] pb-2">
							<span className="text-sm font-semibold">Filters</span>
							<button
								type="button"
								onClick={clearAll}
								className="rounded px-1 text-xs text-[var(--theme-link,#0866DC)]"
							>
								Clear All
							</button>
						</div>
						<label className="block text-xs text-[var(--theme-text,#475569)]">
							Firm Name
							<select
								className={`${control} po-control mt-1 w-full`}
								value={firm}
								onChange={(e) => setFirm(e.target.value)}
							>
								<option value="">All Firms</option>
								{firms.map((f) => (
									<option key={f}>{f}</option>
								))}
							</select>
						</label>
						<label className="block text-xs text-[var(--theme-text,#475569)]">
							Vendor Name
							<select
								className={`${control} po-control mt-1 w-full`}
								value={vendor}
								onChange={(e) => setVendor(e.target.value)}
							>
								<option value="">All Vendors</option>
								{vendors.map((v) => (
									<option key={v}>{v}</option>
								))}
							</select>
						</label>
						<div className="grid grid-cols-2 gap-2">
							<label className="min-w-0 text-xs text-[var(--theme-text,#475569)]">
								PO Date From
								<input
									type="date"
									className={`${control} po-control mt-1 w-full`}
									value={fromDate}
									max={toDate || undefined}
									onChange={(e) => setFromDate(e.target.value)}
								/>
							</label>
							<label className="min-w-0 text-xs text-[var(--theme-text,#475569)]">
								PO Date To
								<input
									type="date"
									className={`${control} po-control mt-1 w-full`}
									value={toDate}
									min={fromDate || undefined}
									onChange={(e) => setToDate(e.target.value)}
								/>
							</label>
						</div>
						<button
							type="button"
							onClick={() => setFilterOpen(false)}
							className="po-done h-[30px] w-full rounded-md border border-[#0866DC] bg-[#0866DC] text-xs font-medium text-white"
						>
							Done
						</button>
					</div>
				)}
			</div>
			<div className="po-table-wrap overflow-hidden rounded-md border border-[var(--theme-border,#D5E3F5)] bg-white">
				<div className="overflow-auto" style={{ maxHeight: 272 }}>
					<table className="po-grid">
						<thead>
							<tr>
								{[
									"PO Number",
									"PO Copy",
									"PO Date",
									"Firm Name",
									"Vendor Name",
									"Amount",
									"Status",
								].map((h) => (
									<th key={h} className={h === "Amount" ? "po-amount" : ""}>
										{h}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{dataLoading ? (
								<tr>
									<td colSpan={7}>
										<div
											role="status"
											className="flex h-20 items-center justify-center text-[var(--theme-muted,#64748B)]"
										>
											Loading purchase orders...
										</div>
									</td>
								</tr>
							) : filteredData.length === 0 ? (
								<tr>
									<td colSpan={7}>
										<div className="flex h-20 items-center justify-center text-[var(--theme-muted,#64748B)]">
											{errorMessage || "No purchase orders found"}
										</div>
									</td>
								</tr>
							) : (
								filteredData.map((r) => (
									<tr key={r.poNumber}>
										<td className="font-medium">{r.poNumber || "-"}</td>
										<td>
											{r.poCopy ? (
												<a
													className="po-pdf"
													href={r.poCopy}
													target="_blank"
													rel="noopener noreferrer"
													aria-label={`Open PDF for ${r.poNumber}`}
												>
													<FileText size={12} />
													PDF
													<ExternalLink size={11} />
												</a>
											) : (
												<span className="inline-flex items-center gap-1 text-[var(--theme-muted,#94A3B8)]">
													<FileX size={13} />
													No PDF
												</span>
											)}
										</td>
										<td>{dateText(r.timestamp)}</td>
										<td>{r.firmName || "-"}</td>
										<td>{r.vendorName || "-"}</td>
										<td className="po-amount font-medium">
											{money(r.totalAmount)}
										</td>
										<td>
											<span
												className={`inline-flex rounded px-2 py-0.5 text-[11px] font-medium leading-4 ${statusStyle[r.status]}`}
											>
												{r.status}
											</span>
										</td>
									</tr>
								))
							)}
						</tbody>
					</table>
				</div>
				<footer className="flex min-h-[32px] flex-wrap items-center justify-between gap-2 border-t border-[var(--theme-border,#D5E3F5)] px-3 py-1.5 text-xs">
					<span className="text-[var(--theme-muted,#64748B)]">
						{filteredData.length} out of {historyData.length} records
					</span>
					<span className="text-[var(--theme-muted,#64748B)]">
						Total Amount:{" "}
						<strong className="ml-1 font-semibold tabular-nums text-[var(--theme-link,#0866DC)]">
							{money(totalAmount)}
						</strong>
					</span>
				</footer>
			</div>
		</div>
	);
}
