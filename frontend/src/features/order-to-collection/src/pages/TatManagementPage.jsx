import React, { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "../services/supabaseSheets";
import {
	inWorkspace,
	readWorkspaceOrders,
	ORDERS_READ_ONLY,
} from "../services/workspaceData";
import { useAuth } from "../context/AuthContext";
import { formatAppDate } from "../utils/dateFormatter";
import {
	STAGES,
	MORE_STAGES,
	isDone,
	loadStageData,
	buildStageRows,
} from "../utils/tatData";
import {
	Timer,
	Save,
	RotateCcw,
	RefreshCw,
	AlertCircle,
	CheckCircle2,
} from "lucide-react";

const PAGE_SIZE = 8;

function useEightRows(rows, resetKey) {
	const [state, setState] = useState({ key: resetKey, page: 1 });
	const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
	const page = Math.min(state.key === resetKey ? state.page : 1, totalPages);
	return {
		page,
		totalPages,
		total: rows.length,
		pageItems: rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
		setPage: (next) =>
			setState({
				key: resetKey,
				page: Math.max(1, Math.min(next, totalPages)),
			}),
	};
}

function EightRowPagination({ page, totalPages, total, setPage }) {
	return (
		<div className="flex items-center justify-between gap-2 px-2 py-1 text-xs text-slate-600">
			<span>
				{total ? (page - 1) * PAGE_SIZE + 1 : 0}–
				{Math.min(page * PAGE_SIZE, total)} of {total}
			</span>
			<div className="flex items-center gap-2">
				<button
					type="button"
					disabled={page <= 1}
					onClick={() => setPage(page - 1)}
					className="h-7 px-2 rounded border border-slate-200 disabled:opacity-40"
				>
					Previous
				</button>
				<span>
					Page {page} / {totalPages}
				</span>
				<button
					type="button"
					disabled={page >= totalPages}
					onClick={() => setPage(page + 1)}
					className="h-7 px-2 rounded border border-slate-200 disabled:opacity-40"
				>
					Next
				</button>
			</div>
		</div>
	);
}

function CompactTableScroll({ children }) {
	return (
		<div
			className="min-w-0 overflow-auto"
			style={{ maxHeight: 32 + PAGE_SIZE * 28 }}
		>
			{children}
		</div>
	);
}

const UNIT_LABEL = { hours: "hours", days: "days", workdays: "working days" };
const offsetText = (c) =>
	c ? `${c.value} ${UNIT_LABEL[c.unit] || c.unit}` : "—";

// hours can be any whole number up to 720; days / working days whole 0-60
function validateOffset(value, unit) {
	const n = Number(value);
	if (value === "" || !Number.isInteger(n) || n < 0)
		return "Offset must be a whole number, 0 or more.";
	if (unit === "hours" && n > 720) return "Hours can be at most 720.";
	if (unit !== "hours" && n > 60)
		return "Days / working days can be at most 60.";
	return "";
}

// delay<=0 on time; 0-3 days amber; >3 days red
function DelayBadge({ days }) {
	if (days === null) return <span className="text-slate-400">—</span>;
	if (days <= 0)
		return (
			<span className="rounded px-2 py-0.5 text-xs font-medium bg-emerald-100 text-emerald-700">
				On time
			</span>
		);
	const tone =
		days > 3 ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700";
	return (
		<span className={`rounded px-2 py-0.5 text-xs font-medium ${tone}`}>
			{days.toFixed(1)} days late
		</span>
	);
}

export default function TatManagementPage() {
	const { user } = useAuth();
	const canEdit = inWorkspace ? Boolean(window.canWorkspaceAct?.('tat')) : user?.role === "Admin";

	const [config, setConfig] = useState({});
	const [draft, setDraft] = useState({});
	const [selected, setSelected] = useState(STAGES[0].key);
	const [statusFilter, setStatusFilter] = useState("all");
	const [section, setSection] = useState("summary");
	const [data, setData] = useState({});
	const [loading, setLoading] = useState(true);
	const [savingKey, setSavingKey] = useState(null);
	const [error, setError] = useState("");
	const [notice, setNotice] = useState("");

	const flash = (msg) => {
		setNotice(msg);
		setTimeout(() => setNotice(""), 4000);
	};

	const loadAll = useCallback(async () => {
		if (!inWorkspace && !supabase) {
			setError("Supabase is not configured (check .env).");
			setLoading(false);
			return;
		}
		setLoading(true);
		setError("");
		try {
			const [stageData, cfg] = await Promise.all([
				loadStageData(),
				inWorkspace
					? readWorkspaceOrders("tat_config").then((data) => ({ data }))
					: supabase
							.from("tat_config")
							.select(
								"stage_key, offset_value, offset_unit, default_value, default_unit",
							),
			]);
			const confMap = {};
			if (cfg.error) {
				setError(
					`Could not read tat_config (run supabase/tat_config.sql): ${cfg.error.message}`,
				);
			} else {
				cfg.data.forEach((r) => {
					confMap[r.stage_key] = {
						value: Number(r.offset_value),
						unit: r.offset_unit,
						defaultValue: Number(r.default_value),
						defaultUnit: r.default_unit,
					};
				});
			}
			setConfig(confMap);
			setData(stageData);
		} catch (err) {
			setError(err.message || "Could not load TAT data.");
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadAll();
	}, [loadAll]);

	const stageRows = useMemo(() => buildStageRows(data), [data]);

	const summary = useMemo(
		() =>
			STAGES.map((stage) => {
				const rows = stageRows[stage.key] || [];
				const delayed = rows.filter((r) => r.delay !== null && r.delay > 0);
				return {
					stage,
					offset: config[stage.key],
					pending: rows.filter((r) => !isDone(r)).length,
					complete: rows.filter(isDone).length,
					delayed: delayed.length,
					avgDelay: delayed.length
						? delayed.reduce((s, r) => s + r.delay, 0) / delayed.length
						: 0,
				};
			}),
		[stageRows, config],
	);

	const selectedStage = STAGES.find((s) => s.key === selected);
	const selectedOffset = config[selected];

	const detailRows = useMemo(
		() =>
			(stageRows[selected] || [])
				.filter((r) =>
					statusFilter === "all"
						? true
						: statusFilter === "pending"
							? !isDone(r)
							: isDone(r),
				)
				.sort(
					(a, b) => (a.planned?.getTime() ?? 0) - (b.planned?.getTime() ?? 0),
				),
		[stageRows, selected, statusFilter],
	);
	const pg = useEightRows(detailRows, `${selected}|${statusFilter}`);
	const summaryPg = useEightRows(summary, "summary");

	// Stores the offset, then recomputes planned for that stage's pending rows in the DB.
	async function applyOffset(key, value, unit) {
		if (inWorkspace && !window.workspaceBusinessEnabled) throw new Error(ORDERS_READ_ONLY);
		const { data: saved, error: err } = await supabase
			.from("tat_config")
			.update({
				offset_value: value,
				offset_unit: unit,
				updated_at: new Date().toISOString(),
			})
			.eq("stage_key", key)
			.select("stage_key");
		if (err) throw err;
		if (!saved || saved.length === 0)
			throw new Error("Stage is missing from tat_config.");
		const rpcName = MORE_STAGES.has(key)
			? "tat_apply_offset_more"
			: "tat_apply_offset";
		const { data: updated, error: rpcErr } = await supabase.rpc(rpcName, {
			p_stage_key: key,
		});
		if (rpcErr) throw rpcErr;
		return updated;
	}

	async function handleSave(key) {
		const d = draft[key];
		const cur = config[key];
		const value = d?.value ?? String(cur?.value ?? 0);
		const unit = d?.unit ?? cur?.unit ?? "days";
		const problem = validateOffset(value, unit);
		if (problem) {
			setError(problem);
			return;
		}
		const stage = STAGES.find((s) => s.key === key);
		setSavingKey(key);
		setError("");
		try {
			const updated = await applyOffset(key, Number(value), unit);
			setDraft(({ [key]: _removed, ...rest }) => rest);
			flash(
				`${stage.name}: planned = previous step + ${value} ${UNIT_LABEL[unit]}. Planned date recomputed for ${updated} row(s) (pending and complete).`,
			);
			await loadAll();
		} catch (err) {
			setError(`Save failed: ${err.message || err}`);
		} finally {
			setSavingKey(null);
		}
	}

	async function handleResetAll() {
		if (
			!window.confirm(
				"Reset every stage to its original offset? Planned dates of all rows (pending and complete) will be recomputed.",
			)
		)
			return;
		setError("");
		try {
			for (const s of STAGES) {
				const c = config[s.key];
				if (c) await applyOffset(s.key, c.defaultValue, c.defaultUnit);
			}
			setDraft({});
			flash("All stages reset to their original offsets.");
			await loadAll();
		} catch (err) {
			setError(`Reset failed: ${err.message || err}`);
		}
	}

	return (
		<div className="h-full min-w-0 overflow-y-auto space-y-3 bg-slate-50 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex items-center gap-3">
					<div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
						<Timer className="w-5 h-5" />
					</div>
					<div>
						<h1 className="text-lg font-bold text-slate-800">TAT Management</h1>
						<p className="text-xs text-slate-500">
							Planned vs actual per stage. Planned = previous step's actual +
							the offset below.
						</p>
					</div>
				</div>
			</div>

			{error && (
				<div className="flex items-center gap-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 text-sm">
					<AlertCircle className="w-4 h-4 shrink-0" /> {error}
				</div>
			)}
			{notice && (
				<div className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 text-sm">
					<CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
				</div>
			)}

			<div className="sticky top-0 z-30 flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
				{[
					["summary", "Stage Summary"],
					["details", "Stage Details"],
				].map(([key, label]) => (
					<button
						key={key}
						type="button"
						aria-pressed={section === key}
						onClick={() => setSection(key)}
						className={`h-8 px-4 rounded-lg whitespace-nowrap text-xs font-semibold transition-colors ${section === key ? "bg-indigo-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"}`}
					>
						{label}
					</button>
				))}
				{section === "summary" && (
					<div className="ml-auto flex items-center gap-2 flex-wrap">
						<button
							type="button"
							data-workspace-refresh onClick={loadAll}
							disabled={loading}
							className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 px-3 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
						>
							<RefreshCw
								className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
							/>{" "}
							Refresh
						</button>
						{(
							<button
								data-workspace-action="edit" data-workspace-tab="tat"
								type="button"
								onClick={handleResetAll}
								disabled={loading}
								className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 px-3 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
							>
								<RotateCcw className="w-3.5 h-3.5" /> Reset all to original
							</button>
						)}
					</div>
				)}
			</div>
			{section === "summary" ? (
				<div className="space-y-3">
					<div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-2 min-w-0 overflow-hidden">
						<CompactTableScroll>
							<table className="w-full text-xs border-separate border-spacing-0 leading-4">
								<thead className="sticky top-0 z-10 bg-slate-100 text-slate-600 text-[11px] uppercase tracking-wider">
									<tr>
										<th className="text-left px-1.5 !py-1 whitespace-nowrap h-8">
											Stage
										</th>
										<th className="text-left px-1.5 !py-1 whitespace-nowrap h-8">
											Planned column
										</th>
										<th className="text-right px-1.5 !py-1 whitespace-nowrap h-8">
											Pending
										</th>
										<th className="text-right px-1.5 !py-1 whitespace-nowrap h-8">
											Complete
										</th>
										<th className="text-right px-1.5 !py-1 whitespace-nowrap h-8">
											Delayed
										</th>
										<th className="text-right px-1.5 !py-1 whitespace-nowrap h-8">
											Avg delay
										</th>
										<th className="text-left px-1.5 !py-1 whitespace-nowrap h-8">
											Planned = previous step +
										</th>
									</tr>
								</thead>
								<tbody>
									{summaryPg.pageItems
										.slice(0, PAGE_SIZE)
										.map(
											(
												{ stage, offset, pending, complete, delayed, avgDelay },
												i,
											) => {
												const d = draft[stage.key];
												const valueShown =
													d?.value ?? String(offset?.value ?? "");
												const unitShown = d?.unit ?? offset?.unit ?? "days";
												const changed =
													d !== undefined &&
													offset &&
													(Number(valueShown) !== offset.value ||
														unitShown !== offset.unit);
												const editable = canEdit && !stage.noPlanned && offset;
												return (
													<tr
														key={stage.key}
														onClick={() => {
															setSelected(stage.key);
															setSection("details");
														}}
														className={`!h-[26px] cursor-pointer hover:bg-[var(--theme-wash,#EEF2F7)] transition-colors [&>td]:[box-shadow:inset_0_-0.5px_0_#DBE2EA] ${selected === stage.key ? "bg-indigo-50" : i % 2 === 0 ? "bg-white" : "bg-[var(--theme-wash,#F4F7FB)]"}`}
													>
														<td className="!px-1.5 !py-0 whitespace-nowrap align-middle font-medium text-slate-800">
															{stage.name}
														</td>
														<td className="!px-1.5 !py-0 whitespace-nowrap align-middle text-xs text-slate-400">
															{stage.noPlanned
																? "no planned date"
																: `${stage.source}.${stage.plannedCol}`}
														</td>
														<td className="!px-1.5 !py-0 whitespace-nowrap align-middle text-right font-semibold">
															{pending}
														</td>
														<td className="!px-1.5 !py-0 whitespace-nowrap align-middle text-right font-semibold text-emerald-700">
															{complete}
														</td>
														<td
															className={`!px-1.5 !py-0 whitespace-nowrap align-middle text-right ${delayed ? "text-rose-600 font-bold" : "text-emerald-600"}`}
														>
															{delayed}
														</td>
														<td className="!px-1.5 !py-0 whitespace-nowrap align-middle text-right">
															{avgDelay ? `${avgDelay.toFixed(1)} days` : "—"}
														</td>
														<td
															className="!px-1.5 !py-0 whitespace-nowrap align-middle"
															onClick={(e) => e.stopPropagation()}
														>
															<div className="flex flex-nowrap items-center gap-1.5 !h-[22px] !min-h-0 !max-h-[22px] !py-0 !leading-none !box-border !min-h-0 !leading-none">
																<input
																	style={{
																		height: 22,
																		minHeight: 0,
																		maxHeight: 22,
																		paddingTop: 0,
																		paddingBottom: 0,
																		lineHeight: "20px",
																		boxSizing: "border-box",
																	}}
																	type="number"
																	min={0}
																	max={720}
																	disabled={!editable}
																	className="!h-[22px] !min-h-0 !max-h-[22px] !py-0 !leading-none !box-border w-16 rounded-md border border-slate-200 px-2 disabled:bg-slate-50 disabled:text-slate-500"
																	value={stage.noPlanned ? "" : valueShown}
																	placeholder={stage.noPlanned ? "—" : ""}
																	onChange={(e) =>
																		setDraft((cur) => ({
																			...cur,
																			[stage.key]: {
																				value: e.target.value,
																				unit: unitShown,
																			},
																		}))
																	}
																/>
																{!stage.noPlanned && (
																	<select
																		style={{
																			height: 22,
																			minHeight: 0,
																			maxHeight: 22,
																			paddingTop: 0,
																			paddingBottom: 0,
																			lineHeight: "20px",
																			boxSizing: "border-box",
																		}}
																		disabled={!editable}
																		className="!h-[22px] !min-h-0 !max-h-[22px] !py-0 !leading-none !box-border rounded-md border border-slate-200 px-2 text-xs disabled:bg-slate-50 disabled:text-slate-500"
																		value={unitShown}
																		onChange={(e) =>
																			setDraft((cur) => ({
																				...cur,
																				[stage.key]: {
																					value: valueShown,
																					unit: e.target.value,
																				},
																			}))
																		}
																	>
																		<option value="hours">hours</option>
																		<option value="days">days</option>
																		<option value="workdays">
																			working days
																		</option>
																	</select>
																)}
																{editable && (
																	<button
																		type="button"
																		style={{
																			height: 22,
																			minHeight: 0,
																			maxHeight: 22,
																			paddingTop: 0,
																			paddingBottom: 0,
																			lineHeight: "20px",
																			boxSizing: "border-box",
																		}}
																		disabled={
																			!changed || savingKey === stage.key
																		}
																		onClick={() => handleSave(stage.key)}
																		className="inline-flex items-center gap-1 !h-[22px] !min-h-0 !max-h-[22px] !py-0 !leading-none !box-border px-2 text-xs rounded-md bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40"
																	>
																		<Save className="w-3.5 h-3.5" />{" "}
																		{savingKey === stage.key
																			? "Saving..."
																			: "Save"}
																	</button>
																)}
															</div>
														</td>
													</tr>
												);
											},
										)}
								</tbody>
							</table>
						</CompactTableScroll>
						<EightRowPagination {...summaryPg} />
					</div>
				</div>
			) : (
				<div className="space-y-3">
					<div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-xs flex items-center gap-2 flex-wrap">
						<select
							aria-label="Select stage"
							value={selected}
							onChange={(e) => setSelected(e.target.value)}
							className="h-9 min-w-[180px] max-w-full flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-300"
						>
							{STAGES.map((s) => (
								<option key={s.key} value={s.key}>
									{s.name}
								</option>
							))}
						</select>
						<div className="flex shrink-0 h-9 items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
							{["all", "pending", "complete"].map((s) => (
								<button
									key={s}
									type="button"
									aria-pressed={statusFilter === s}
									onClick={() => setStatusFilter(s)}
									className={`h-full px-3 text-xs font-semibold rounded-md whitespace-nowrap ${statusFilter === s ? (s === "pending" ? "bg-white text-amber-700 shadow-xs" : s === "complete" ? "bg-white text-emerald-700 shadow-xs" : "bg-white text-indigo-700 shadow-xs") : "text-slate-600 hover:text-slate-900"}`}
								>
									{s === "all"
										? "All"
										: s === "pending"
											? "Pending"
											: "Complete"}
								</button>
							))}
						</div>
						<button
							type="button"
							data-workspace-refresh onClick={loadAll}
							disabled={loading}
							className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 px-3 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
						>
							<RefreshCw
								className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
							/>{" "}
							Refresh
						</button>
						{!selectedStage.noPlanned && (
							<p className="w-full px-1 text-xs text-slate-500">
								Planned = previous step +{" "}
								<span className="font-semibold text-slate-700">
									{offsetText(selectedOffset)}
								</span>
							</p>
						)}
					</div>
					<div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-2 min-w-0 overflow-hidden">
						{selectedStage.note && (
							<p className="mb-3 rounded-md bg-slate-50 p-2 text-xs text-slate-500">
								{selectedStage.note}
							</p>
						)}
						<CompactTableScroll key={`${selected}|${statusFilter}`}>
							<table className="w-full text-xs border-separate border-spacing-0 leading-4">
								<thead className="sticky top-0 z-10 bg-slate-100 text-slate-600 text-[11px] uppercase tracking-wider">
									<tr style={{ height: 32 }}>
										<th className="text-left px-1.5 !py-2 whitespace-nowrap">
											Ref
										</th>
										<th className="text-left px-1.5 !py-2 whitespace-nowrap">
											Party
										</th>
										<th className="text-left px-1.5 !py-2 whitespace-nowrap">
											{selectedStage.noPlanned ? "Started at" : "Planned"}
										</th>
										<th className="text-left px-1.5 !py-2 whitespace-nowrap">
											Actual
										</th>
										<th className="text-left px-1.5 !py-2 whitespace-nowrap">
											Delay
										</th>
									</tr>
								</thead>
								<tbody>
									{pg.pageItems.slice(0, PAGE_SIZE).map((r, i) => (
										<tr
											style={{ height: 28 }}
											key={`${r.ref}-${i}`}
											className="odd:bg-white even:bg-[var(--theme-wash,#F4F7FB)] hover:bg-[var(--theme-wash,#EEF2F7)] transition-colors [&>td]:[box-shadow:inset_0_-0.5px_0_#DBE2EA]"
										>
											<td className="px-1.5 !py-1 whitespace-nowrap align-middle font-medium">
												{r.ref}
											</td>
											<td className="px-1.5 !py-1 whitespace-nowrap align-middle">
												<div
													className="max-w-[220px] truncate"
													title={String(r.party ?? "")}
												>
													{r.party}
												</div>
											</td>
											<td className="px-1.5 !py-1 whitespace-nowrap align-middle text-xs font-mono">
												{formatAppDate(
													selectedStage.noPlanned ? r.since : r.planned,
												) || "—"}
											</td>
											<td className="px-1.5 !py-1 whitespace-nowrap align-middle text-xs font-mono">
												{r.actual ? (
													formatAppDate(r.actual)
												) : (
													<span className="text-amber-600 font-medium">
														Pending
													</span>
												)}
											</td>
											<td className="px-1.5 !py-1 whitespace-nowrap align-middle">
												<DelayBadge days={r.delay} />
											</td>
										</tr>
									))}
									{detailRows.length === 0 &&
										(loading ? (
											<tr>
												<td
													colSpan={5}
													className="py-4 text-center text-slate-400"
												>
													Loading records…
												</td>
											</tr>
										) : (
											<tr>
												<td
													colSpan={5}
													className="text-center text-slate-400 py-6"
												>
													No records for this stage
												</td>
											</tr>
										))}
								</tbody>
							</table>
						</CompactTableScroll>
						<div className="pt-2">
							<EightRowPagination {...pg} />
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
