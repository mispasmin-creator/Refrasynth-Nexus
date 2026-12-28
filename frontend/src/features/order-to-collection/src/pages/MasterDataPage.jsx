import React, {
	useState,
	useEffect,
	useMemo,
	useRef,
	useLayoutEffect,
} from "react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import {
	Database,
	Search,
	RefreshCw,
	Plus,
	Trash2,
	Save,
	CheckCircle2,
	AlertCircle,
	Building2,
	ListChecks,
} from "lucide-react";
import usePagination from "../hooks/usePagination";
import Pagination from "../components/common/Pagination";

// Master sheet layout: column 1-3 are the party directory (row-aligned:
// Party Name / GST Number / Delivery Address); every other column is an
// independent dropdown list.
const PARTY_COLS = [1, 2, 3];

// Category names mirror the Order form. Example values never enter the live matrix.
const PREVIEW_DROPDOWNS = [
	["Firm Name", []],
	[
		"Type of Transporting",
		["Ex Factory", "For", "Ex Factory But Paid by As", "Direct Supply"],
	],
	["Free Replacement", ["No", "Yes"]],
	["Payment To Be Taken", []],
	["Order Received From", []],
	["Type of Application", []],
	["Retention Payment", ["No", "Yes"]],
	["Customer Category", []],
	["Agent", ["No", "Yes"]],
	["Type of PI", []],
	["Marketing Sales Person", []],
	["TC Required", ["Yes", "No"]],
	["Product Name", []],
	["UOM", []],
	["In Stock Or Not", []],
	["TRANSPORTER", []],
	["TYPE OF RATE", []],
];
const PREVIEW_HEADERS = [
	PREVIEW_DROPDOWNS[0][0],
	"Party Name",
	"GST Number",
	"Delivery Address",
	...PREVIEW_DROPDOWNS.slice(1).map(([name]) => name),
];
const PREVIEW_LISTS = Object.fromEntries(
	PREVIEW_DROPDOWNS.map(([, values], index) => [
		index === 0 ? 0 : index + 3,
		values,
	]),
);

const clean = (v) => (v ?? "").toString().trim();

function parseMatrix(matrix) {
	const headers = (matrix[0] || []).map((h) => clean(h));
	const parties = [];
	const lists = {};
	for (let r = 1; r < matrix.length; r++) {
		const row = matrix[r] || [];
		if (clean(row[1])) {
			parties.push({
				name: clean(row[1]),
				gst: clean(row[2]),
				address: clean(row[3]),
			});
		}
	}
	headers.forEach((h, c) => {
		if (PARTY_COLS.includes(c) || !h) return;
		const values = [];
		for (let r = 1; r < matrix.length; r++) {
			const v = clean((matrix[r] || [])[c]);
			if (v) values.push(v);
		}
		lists[c] = values;
	});
	return { headers, parties, lists };
}

function buildMatrix(headers, parties, lists) {
	const listLens = Object.values(lists).map((l) => l.length);
	const rows = Math.max(parties.length, ...listLens, 0);
	const out = [headers];
	for (let r = 0; r < rows; r++) {
		const row = headers.map(() => "");
		const p = parties[r];
		if (p) {
			row[1] = p.name;
			row[2] = p.gst;
			row[3] = p.address;
		}
		Object.entries(lists).forEach(([c, values]) => {
			if (values[r] !== undefined) row[Number(c)] = values[r];
		});
		out.push(row);
	}
	return out;
}

export default function MasterDataPage() {
 useAuth(); // Subscribe to permission updates without refetching business data.
	const [headers, setHeaders] = useState([]);
	const [parties, setParties] = useState([]);
	const [lists, setLists] = useState({});
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [dirty, setDirty] = useState(false);
	const [source, setSource] = useState(null);
	const [error, setError] = useState("");
	const [notice, setNotice] = useState("");
	const [tab, setTab] = useState("parties");
	const [search, setSearch] = useState("");
	const [activeList, setActiveList] = useState(null);
	const [newValue, setNewValue] = useState("");
	const canUseEditor = !loading && ["live", "live-readonly"].includes(source);
	const canEdit = canUseEditor &&
		(!window.workspaceUser || Boolean(window.canWorkspaceAct?.(tab)));

	const load = async () => {
		setLoading(true);
		setError("");
		setNotice("");
		try {
			const res = await api.getMasterMatrix();
			if (res.success && Array.isArray(res.data) && res.data.length > 0) {
				const parsed = parseMatrix(res.data);
				setSource(res.readOnly ? "live-readonly" : "live");
				setHeaders(parsed.headers);
				setParties(parsed.parties);
				setLists(parsed.lists);
				setDirty(false);
				setActiveList((prev) =>
					Object.hasOwn(parsed.lists, prev)
						? prev
						: Number(Object.keys(parsed.lists)[0] ?? -1),
				);
			} else if (res.code === "NOT_CONFIGURED") {
				setSource("preview");
				setHeaders(PREVIEW_HEADERS);
				setParties([]);
				setLists(PREVIEW_LISTS);
				setActiveList((prev) =>
					Object.hasOwn(PREVIEW_LISTS, prev)
						? prev
						: PREVIEW_HEADERS.indexOf("Type of Transporting"),
				);
				setDirty(false);
			} else {
				setSource(null);
				setError(res.error || "Master data not found.");
			}
		} catch (err) {
			setSource(null);
			setError(err.message || "Could not load master data.");
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		load();
	}, []);

	const filteredParties = useMemo(() => {
		const q = search.trim().toLowerCase();
		return parties
			.map((p, idx) => ({ ...p, idx }))
			.filter(
				(p) =>
					!q || `${p.name} ${p.gst} ${p.address}`.toLowerCase().includes(q),
			);
	}, [parties, search]);

	const pg = usePagination(filteredParties, `${search}`);

	const updateParty = (idx, field, value) => {
		setParties((prev) =>
			prev.map((p, i) => (i === idx ? { ...p, [field]: value } : p)),
		);
		setDirty(true);
	};
	const addParty = () => {
		setParties((prev) => [{ name: "", gst: "", address: "" }, ...prev]);
		setSearch("");
		setDirty(true);
	};
	const deleteParty = (idx) => {
		setParties((prev) => prev.filter((_, i) => i !== idx));
		setDirty(true);
	};

	const updateListValue = (c, i, value) => {
		setLists((prev) => ({
			...prev,
			[c]: prev[c].map((v, k) => (k === i ? value : v)),
		}));
		setDirty(true);
	};
	const deleteListValue = (c, i) => {
		setLists((prev) => ({ ...prev, [c]: prev[c].filter((_, k) => k !== i) }));
		setDirty(true);
	};
	const addListValue = () => {
		const v = newValue.trim();
		if (!canEdit || !v || !lists[activeList]) return;
		if (lists[activeList].some((x) => x.toLowerCase() === v.toLowerCase())) {
			setError(`"${v}" is already in ${headers[activeList]}.`);
			return;
		}
		setError("");
		setLists((prev) => ({ ...prev, [activeList]: [...prev[activeList], v] }));
		setNewValue("");
		setDirty(true);
	};

	const handleSave = async () => {
		if (!canEdit || !dirty || saving) return;
		setError("");
		const names = new Set();
		for (const p of parties) {
			if (!clean(p.name)) {
				setError("Every party needs a Party Name (remove empty rows).");
				return;
			}
			const key = clean(p.name).toLowerCase();
			if (names.has(key)) {
				setError(`Duplicate party: "${clean(p.name)}".`);
				return;
			}
			names.add(key);
		}
		const cleanedParties = parties.map((p) => ({
			name: clean(p.name),
			gst: clean(p.gst),
			address: clean(p.address),
		}));
		const cleanedLists = {};
		Object.entries(lists).forEach(([c, values]) => {
			cleanedLists[c] = values.map(clean).filter(Boolean);
		});

		setSaving(true);
		try {
			const res = await api.saveMasterData(
				buildMatrix(headers, cleanedParties, cleanedLists),
			);
			if (res.success) {
				setParties(cleanedParties);
				setLists(cleanedLists);
				setDirty(false);
				setNotice("Master data saved. New values are available in all forms.");
				setTimeout(() => setNotice(""), 4000);
			} else {
				setError(res.error || "Failed to save master data.");
			}
		} catch (err) {
			setError(err.message || "Failed to save master data.");
		} finally {
			setSaving(false);
		}
	};

	const listEntries = Object.keys(lists).map((c) => ({
		c: Number(c),
		name: headers[Number(c)],
		count: lists[c].length,
	}));
	const inputCls =
		"box-border !h-[26px] !min-h-0 !max-h-[26px] w-full !px-1.5 !py-0 text-xs bg-white border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400";
	const toolbarInput =
		"box-border !h-9 !min-h-0 w-full !py-0 px-3 text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-300";
	const actionCls =
		"inline-flex items-center justify-center gap-1.5 !h-9 !min-h-0 !py-0 px-3 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed";
	const deleteCls =
		"inline-flex items-center justify-center !h-[26px] !w-[26px] !min-h-0 !p-0 text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-md disabled:opacity-40 disabled:cursor-not-allowed";
	const tableCls =
		"w-full text-left text-xs text-slate-600 border-separate border-spacing-0";
	const headCls =
		"sticky top-0 bg-slate-100 z-10 font-semibold text-slate-700 uppercase tracking-wider text-[11px] [&_th]:!px-1.5 [&_th]:!py-2 [&_th]:border-b [&_th]:border-slate-200 [&_th]:whitespace-nowrap";
	const rowCls =
		"odd:bg-white even:bg-[var(--theme-wash,#F4F7FB)] hover:bg-[var(--theme-wash,#EEF2F7)] [&>td]:!px-1.5 [&>td]:!py-1 [&>td]:[box-shadow:inset_0_-0.5px_0_#DBE2EA]";
	// Measure the real table geometry rather than assuming global CSS row heights.
	const partyRef = useRef(null);
	const listRef = useRef(null);
	useLayoutEffect(() => {
		const container = tab === "parties" ? partyRef.current : listRef.current;
		const table = container?.querySelector("table");
		if (!container || !table) return;
		const measure = () => {
			const rows = Array.from(
				table.querySelectorAll("tbody > tr[data-record]"),
			);
			if (rows.length <= 8) {
				container.style.removeProperty("max-height");
				return;
			}
			const height =
				rows[7].getBoundingClientRect().bottom -
				table.getBoundingClientRect().top;
			if (height > 0)
				container.style.setProperty("max-height", `${Math.ceil(height)}px`);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(table);
		return () => observer.disconnect();
	}, [tab, loading, pg.pageItems, activeList, lists]);

	return (
		<div data-workspace-tab={tab} className="h-full min-w-0 flex flex-col gap-3 bg-slate-50 overflow-y-auto">
			<div className="shrink-0 space-y-3">
				<div className="flex items-center gap-3">
					<div className="p-2 rounded-xl bg-indigo-700 text-white shadow-sm">
						<Database className="w-5 h-5" />
					</div>
					<div>
						<h1 className="text-lg font-bold text-slate-800">Master Data</h1>
						<p className="text-xs text-slate-500">
							Party directory and dropdown options used across the Order form
						</p>
					</div>
				</div>
				{notice && (
					<div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800 flex items-center gap-2">
						<CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
						<span>{notice}</span>
					</div>
				)}
				{error && (
					<div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-sm text-rose-800 flex items-center gap-2">
						<AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
						<span>{error}</span>
					</div>
				)}
				{source === "preview" && (
					<div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-sm text-slate-700 flex items-center gap-2">
						<AlertCircle className="w-4 h-4 shrink-0" />
						<span>
							Preview options only. Connect the Orders database to load real
							parties and dropdown values, and enable editing.
						</span>
					</div>
				)}
				{source === "live-readonly" && (
					<div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-sm text-slate-700">
						Live Orders Master Data · Read only
					</div>
				)}

				<div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap xl:flex-nowrap items-center gap-2 min-w-0">
					<div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold shrink-0 h-9">
						<button
							type="button"
							onClick={() => setTab("parties")}
							className={`inline-flex items-center gap-1.5 px-2.5 !py-0 h-full whitespace-nowrap rounded-lg transition-all ${
								tab === "parties"
									? "bg-white text-indigo-600 shadow-xs font-bold"
									: "text-slate-600 hover:text-slate-900"
							}`}
						>
							<Building2 className="w-3.5 h-3.5" /> Parties ({parties.length})
						</button>
						<button
							type="button"
							onClick={() => setTab("lists")}
							className={`inline-flex items-center gap-1.5 px-2.5 !py-0 h-full whitespace-nowrap rounded-lg transition-all ${
								tab === "lists"
									? "bg-white text-indigo-600 shadow-xs font-bold"
									: "text-slate-600 hover:text-slate-900"
							}`}
						>
							<ListChecks className="w-3.5 h-3.5" /> Dropdown Lists (
							{listEntries.length})
						</button>
					</div>
					{tab === "parties" ? (
						<>
							<div className="relative flex-1 min-w-[160px]">
								<Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
								<input
									className={`${toolbarInput} !pl-8`}
									type="text"
									value={search}
									onChange={(e) => setSearch(e.target.value)}
									placeholder="Search party, GST or address..."
									aria-label="Search parties"
								/>
							</div>
							<button
								type="button"
								onClick={addParty}
								disabled={!canUseEditor}
								className={`${actionCls} bg-indigo-600 hover:bg-indigo-700 text-white`}
							>
								<Plus className="w-3.5 h-3.5" /> Add Party
							</button>
						</>
					) : (
						<>
							<div className="flex-1 min-w-[160px]">
								<input
									className={toolbarInput}
									value={newValue}
									disabled={!canEdit || !lists[activeList]}
									onChange={(e) => setNewValue(e.target.value)}
									onKeyDown={(e) => {
										if (e.key === "Enter") addListValue();
									}}
									placeholder={`Add a new value to "${headers[activeList] || "list"}"`}
									aria-label="New dropdown value"
								/>
							</div>
							<button
								type="button"
								onClick={addListValue}
								disabled={!canUseEditor || !lists[activeList]}
								className={`${actionCls} bg-indigo-600 hover:bg-indigo-700 text-white`}
							>
								<Plus className="w-3.5 h-3.5" /> Add
							</button>
						</>
					)}
					<button
						type="button"
						data-workspace-refresh onClick={load}
						disabled={loading || saving}
						className={`${actionCls} bg-white border border-slate-200 text-slate-700 hover:bg-slate-50`}
					>
						<RefreshCw
							className={`w-3.5 h-3.5 ${loading ? "animate-spin text-indigo-600" : "text-slate-500"}`}
						/>{" "}
						Reload
					</button>
					<button
						type="button"
						onClick={handleSave}
						data-workspace-action="edit"
						disabled={!canUseEditor || !dirty || saving}
						className={`${actionCls} bg-indigo-600 hover:bg-indigo-700 text-white`}
					>
						<Save className="w-3.5 h-3.5" />{" "}
						{saving
							? "Saving..."
							: canEdit
								? dirty
									? "Save Changes"
									: "Saved"
								: "Read only"}
					</button>
				</div>
			</div>
			<div className="shrink-0 min-w-0 bg-white rounded-xl border border-slate-200 shadow-sm p-2">
				{loading ? (
					<div
						className="loading-layout"
						role="status"
						aria-label="Loading master data"
					/>
				) : tab === "parties" ? (
					<>
						<div ref={partyRef} className="overflow-auto min-w-0">
							<table className={`${tableCls} min-w-[680px] table-fixed`}>
								<thead className={headCls}>
									<tr>
										<th className="w-[28%]">Party Name</th>
										<th className="w-[20%]">GST Number</th>
										<th>Delivery Address</th>
										<th className="w-16 text-center">Action</th>
									</tr>
								</thead>
								<tbody>
									{filteredParties.length === 0 ? (
										<tr>
											<td
												colSpan={4}
												className="py-14 text-center text-slate-400"
											>
												{source === "preview"
													? "Party records will appear after the Orders database is connected."
													: "No parties found."}
											</td>
										</tr>
									) : (
										pg.pageItems.map((p) => (
											<tr key={p.idx} data-record className={rowCls}>
												<td>
													<input
														className={inputCls}
														value={p.name}
														title={p.name}
														readOnly={!canEdit}
														onChange={(e) =>
															updateParty(p.idx, "name", e.target.value)
														}
														placeholder="Party name"
													/>
												</td>
												<td>
													<input
														className={inputCls}
														value={p.gst}
														title={p.gst}
														readOnly={!canEdit}
														onChange={(e) =>
															updateParty(p.idx, "gst", e.target.value)
														}
														placeholder="GST number"
													/>
												</td>
												<td>
													<input
														className={inputCls}
														value={p.address}
														title={p.address}
														readOnly={!canEdit}
														onChange={(e) =>
															updateParty(p.idx, "address", e.target.value)
														}
														placeholder="Delivery address"
													/>
												</td>
												<td className="text-center">
													<button
														type="button"
														onClick={() => deleteParty(p.idx)}
														disabled={!canEdit}
														className={deleteCls}
														title="Delete party"
														aria-label="Delete party"
													>
														<Trash2 className="w-3.5 h-3.5" />
													</button>
												</td>
											</tr>
										))
									)}
								</tbody>
							</table>
						</div>
						<div className="pt-2">
							<Pagination {...pg} />
						</div>
					</>
				) : (
					<div className="flex flex-col md:flex-row min-w-0 gap-2">
						<div
							role="group"
							aria-label="Master dropdown categories"
							className="md:w-60 shrink-0 rounded-lg border border-slate-200 overflow-hidden"
						>
							<div className="bg-slate-100 px-2 py-2 text-[11px] font-semibold uppercase text-slate-700">
								Dropdown Categories
							</div>
							<div className="max-h-[340px] overflow-auto p-1 space-y-1">
								{listEntries.map((l) => (
									<button
										key={l.c}
										type="button"
										onClick={() => setActiveList(l.c)}
										title={l.name}
										aria-pressed={activeList === l.c}
										className={`w-full flex items-center justify-between gap-2 px-2 !py-0 !h-8 !min-h-0 rounded-md text-xs font-semibold text-left transition-colors ${activeList === l.c ? "bg-indigo-50 text-indigo-700 border border-indigo-200" : "text-slate-600 hover:bg-slate-50 border border-transparent"}`}
									>
										<span className="truncate">{l.name}</span>
										<span
											className="text-[10px] text-slate-500 font-medium tabular-nums"
											title={
												source === "preview"
													? "Live count unavailable"
													: undefined
											}
										>
											{source === "preview" ? "—" : l.count}
										</span>
									</button>
								))}
							</div>
						</div>
						<div className="flex-1 min-w-0 rounded-lg border border-slate-200 overflow-hidden">
							{lists[activeList] ? (
								<>
									<div className="px-2 py-2 text-xs font-semibold text-slate-800 flex items-center gap-1.5">
										<ListChecks className="w-3.5 h-3.5 text-indigo-600" />{" "}
										{headers[activeList]}
									</div>
									<div ref={listRef} className="overflow-auto min-w-0">
										<table className={tableCls}>
											<thead className={headCls}>
												<tr>
													<th className="w-12">Sr.</th>
													<th>Value</th>
													<th className="w-16 text-center">Action</th>
												</tr>
											</thead>
											<tbody>
												{lists[activeList].length === 0 ? (
													<tr>
														<td
															colSpan={3}
															className="py-14 text-center text-slate-400"
														>
															{source === "preview"
																? "Values for this list will appear after the Orders database is connected."
																: "No values yet."}
														</td>
													</tr>
												) : (
													lists[activeList].map((v, i) => (
														<tr key={i} data-record className={rowCls}>
															<td className="text-slate-500 tabular-nums">
																{i + 1}
															</td>
															<td>
																<input
																	className={inputCls}
																	value={v}
																	title={v}
																	readOnly={!canEdit}
																	onChange={(e) =>
																		updateListValue(
																			activeList,
																			i,
																			e.target.value,
																		)
																	}
																/>
															</td>
															<td className="text-center">
																<button
																	type="button"
																	onClick={() => deleteListValue(activeList, i)}
																	disabled={!canEdit}
																	className={deleteCls}
																	title="Remove"
																	aria-label="Remove value"
																>
																	<Trash2 className="w-3.5 h-3.5" />
																</button>
															</td>
														</tr>
													))
												)}
											</tbody>
										</table>
									</div>
								</>
							) : (
								<p className="p-6 text-sm text-slate-500">
									No dropdown lists available.
								</p>
							)}
						</div>
					</div>
				)}
			</div>
		</div>
	);
}
