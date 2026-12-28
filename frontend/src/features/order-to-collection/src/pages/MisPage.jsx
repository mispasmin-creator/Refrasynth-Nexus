import React, { useState, useEffect, useMemo, useCallback } from "react";
import LoadingRows from "../components/common/LoadingRows";
import { Link } from "react-router-dom";
import { navPages } from "../config/navPages";
import { api } from "../services/api";
import { supabase } from "../services/supabaseSheets";
import { inWorkspace } from "../services/workspaceData";
import StatCard from "../components/common/StatCard";
import ExportButton from "../components/common/ExportButton";
import { formatAppDate } from "../utils/dateFormatter";
import {
	STAGES,
	DAY,
	isDone,
	loadStageData,
	buildStageRows,
} from "../utils/tatData";
import {
	BarChart3,
	RefreshCw,
	AlertCircle,
	Clock,
	CheckCircle2,
	Hourglass,
	Gauge,
	ChevronDown,
	ChevronRight,
} from "lucide-react";

// Expanded content stays in normal flow; the MIS page owns vertical scrolling.
function ExpandedTable({ children, className = "" }) {
	return <div className={`min-w-0 ${className}`}>{children}</div>;
}

const PERIODS = [
	{ key: "today", label: "Today" },
	{ key: "week", label: "Last 7 days" },
	{ key: "month", label: "Last 30 days" },
	{ key: "all", label: "All time" },
];

const periodStart = (key, now) => {
	if (key === "today")
		return new Date(now.getFullYear(), now.getMonth(), now.getDate());
	if (key === "week") return new Date(now.getTime() - 7 * DAY);
	if (key === "month") return new Date(now.getTime() - 30 * DAY);
	return null;
};

const norm = (s) =>
	String(s || "")
		.trim()
		.toLowerCase();

const permsOf = (u) => {
	const p = u.pagePermissions;
	const list = Array.isArray(p) ? p : String(p || "").split(",");
	return list.map(norm).filter(Boolean);
};

// pending / overdue / completed-in-period / on-time % / avg delay / overdue age buckets
function statsOf(entries, since, now) {
	let pending = 0,
		overdue = 0,
		completed = 0,
		onTime = 0,
		late = 0,
		lateDays = 0,
		b1 = 0,
		b2 = 0,
		b3 = 0;
	entries.forEach((e) => {
		if (!isDone(e)) {
			pending += 1;
			if (e.planned && e.planned < now) {
				overdue += 1;
				const d = (now - e.planned) / DAY;
				if (d <= 1) b1 += 1;
				else if (d <= 3) b2 += 1;
				else b3 += 1;
			}
		} else if (!since || e.actual >= since) {
			completed += 1;
			if (e.delay !== null) {
				if (e.delay <= 0) onTime += 1;
				else {
					late += 1;
					lateDays += e.delay;
				}
			}
		}
	});
	const measured = onTime + late;
	return {
		pending,
		overdue,
		completed,
		b1,
		b2,
		b3,
		onTimePct: measured ? Math.round((onTime * 100) / measured) : null,
		avgDelay: late ? lateDays / late : 0,
	};
}

const pct = (v) => (v === null ? "—" : `${v}%`);

function OnTimeBadge({ value }) {
	if (value === null) return <span className="text-slate-400">—</span>;
	const tone =
		value >= 80
			? "bg-emerald-100 text-emerald-700"
			: value >= 50
				? "bg-amber-100 text-amber-700"
				: "bg-rose-100 text-rose-700";
	return (
		<span className={`rounded px-2 py-0.5 text-xs font-semibold ${tone}`}>
			{value}%
		</span>
	);
}

// Stable designation colours: the same role always gets the same style.
function DesignationBadge({ role }) {
	const label = String(role ?? "").trim();
	if (!label) return <span className="text-slate-400">—</span>;
	const tones = [
		"bg-indigo-50 text-indigo-700 border-indigo-200",
		"bg-emerald-50 text-emerald-700 border-emerald-200",
		"bg-sky-50 text-sky-700 border-sky-200",
		"bg-amber-50 text-amber-700 border-amber-200",
		"bg-violet-50 text-violet-700 border-violet-200",
		"bg-teal-50 text-teal-700 border-teal-200",
		"bg-rose-50 text-rose-700 border-rose-200",
	];
	const hash = Array.from(label.toLowerCase()).reduce(
		(h, c) => (Math.imul(h, 31) + c.codePointAt(0)) >>> 0,
		0,
	);
	return (
		<span
			title={label}
			className={`inline-block max-w-[180px] truncate align-middle rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${tones[hash % tones.length]}`}
		>
			{label}
		</span>
	);
}

export default function MisPage() {
	const [data, setData] = useState({});
	const [users, setUsers] = useState([]);
	const [usersError, setUsersError] = useState("");
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [period, setPeriod] = useState("week");
	const [now, setNow] = useState(() => new Date());
	const [openOwner, setOpenOwner] = useState(""); // owner whose stage-wise breakdown is open
	const [openStage, setOpenStage] = useState(""); // `${owner}|${stageKey}` whose task list is open
	const [taskTab, setTaskTab] = useState("Pending"); // task list tab: 'Pending' | 'History'

	const loadAll = useCallback(async () => {
		if (!inWorkspace && !supabase) {
			setError("Supabase is not configured (check .env).");
			setLoading(false);
			return;
		}
		setLoading(true);
		setError("");
		try {
			const [stageData, usersRes] = await Promise.all([
				loadStageData(),
				api.getOwners(),
			]);
			setData(stageData);
			if (usersRes.success) {
				setUsers(usersRes.data);
				setUsersError("");
			} else {
				setUsers([]);
				setUsersError(usersRes.error || "Could not load users.");
			}
			setNow(new Date());
		} catch (err) {
			setError(err.message || "Could not load MIS data.");
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadAll();
	}, [loadAll]);

	const stageRows = useMemo(() => buildStageRows(data), [data]);
	const since = useMemo(() => periodStart(period, now), [period, now]);

	// Owner of a stage = every user who has that page in Page Permissions (set in Manage Users).
	// "All" users can open every page, so they are not counted as owners.
	const { people, allAccess } = useMemo(() => {
		const everyone = users.map((u) => ({ ...u, perms: permsOf(u) }));
		const allAcc = everyone
			.filter((u) => u.perms.includes("all"))
			.map((u) => u.username);
		const ppl = everyone
			.filter((u) => !u.perms.includes("all"))
			.map((u) => ({
				...u,
				stages: STAGES.filter((s) => u.perms.includes(norm(s.page))),
			}))
			.filter((u) => u.stages.length > 0);
		return { people: ppl, allAccess: allAcc };
	}, [users]);

	const stageStats = useMemo(
		() =>
			STAGES.map((stage) => {
				const owners = people
					.filter((p) => p.stages.some((st) => st.key === stage.key))
					.map((p) => p.username);
				return {
					stage,
					owners,
					...statsOf(stageRows[stage.key] || [], since, now),
				};
			}),
		[stageRows, people, since, now],
	);

	const personStats = useMemo(
		() =>
			people
				.map((p) => {
					const entries = p.stages.flatMap((s) => stageRows[s.key] || []);
					return { person: p, ...statsOf(entries, since, now) };
				})
				.sort((a, b) => b.overdue - a.overdue || b.pending - a.pending),
		[people, stageRows, since, now],
	);

	const totals = useMemo(
		() =>
			statsOf(
				STAGES.flatMap((s) => stageRows[s.key] || []),
				since,
				now,
			),
		[stageRows, since, now],
	);
	const worstStage = stageStats.reduce(
		(best, s) => (s.overdue > (best?.overdue ?? 0) ? s : best),
		null,
	);

	// One group per owner (overall numbers + their stages). Stages nobody owns go in a "No owner" group.
	const ownerGroups = useMemo(() => {
		const groups = personStats.map((ps) => ({
			id: ps.person.username,
			name: ps.person.username,
			role: ps.person.role,
			totals: ps,
			stages: ps.person.stages
				.map((st) => stageStats.find((x) => x.stage.key === st.key))
				.filter(Boolean),
		}));
		const orphan = stageStats.filter((x) => x.owners.length === 0);
		if (orphan.length) {
			const sum = orphan.reduce(
				(a, x) => ({
					pending: a.pending + x.pending,
					overdue: a.overdue + x.overdue,
					completed: a.completed + x.completed,
				}),
				{ pending: 0, overdue: 0, completed: 0 },
			);
			groups.push({
				id: "__none",
				name: "No owner",
				role: "",
				totals: { ...sum, onTimePct: null },
				stages: orphan,
			});
		}
		return groups;
	}, [personStats, stageStats]);

	// Tasks behind the Target number: everything pending + what was completed in the chosen period.
	const tasksFor = (stage) =>
		(stageRows[stage.key] || [])
			.filter((e) => !isDone(e) || !since || e.actual >= since)
			.sort(
				(a, b) =>
					isDone(a) - isDone(b) ||
					(a.planned?.getTime() ?? Infinity) -
						(b.planned?.getTime() ?? Infinity),
			);
	const pagePath = (label) => navPages.find((p) => p.label === label)?.path;

	const exportRows = () =>
		personStats.map((s) => ({
			User: s.person.username,
			Role: s.person.role,
			Stages: s.person.stages.map((x) => x.name).join(" | "),
			Pending: s.pending,
			Overdue: s.overdue,
			[`Completed (${PERIODS.find((x) => x.key === period).label})`]:
				s.completed,
			"On-time %": s.onTimePct ?? "",
			"Avg delay (days)": s.avgDelay ? s.avgDelay.toFixed(1) : "",
		}));

	return (
		<div className="h-full min-h-0 min-w-0 overflow-auto bg-slate-50 space-y-1.5 [scrollbar-width:thin]">
			<div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
				<div className="flex items-center gap-3">
					<div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
						<BarChart3 className="w-5 h-5" />
					</div>
					<div>
						<h1 className="text-lg font-bold text-slate-800">MIS</h1>
						<p className="text-xs text-slate-500">
							Who is working on what, and how much is pending.
						</p>
					</div>
				</div>
			</div>

			{error && (
				<div className="flex items-center gap-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 text-sm">
					<AlertCircle className="w-4 h-4 shrink-0" /> {error}
				</div>
			)}

			<div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-2 [&>div]:!p-2">
				<StatCard
					title="Pending"
					value={totals.pending}
					subtitle="across all stages"
					icon={Hourglass}
					iconBg="bg-amber-50 text-amber-600"
				/>
				<StatCard
					title="Overdue"
					value={totals.overdue}
					subtitle="pending and past planned date"
					icon={Clock}
					iconBg="bg-rose-50 text-rose-600"
				/>
				<StatCard
					title="Completed"
					value={totals.completed}
					subtitle={PERIODS.find((x) => x.key === period).label}
					icon={CheckCircle2}
					iconBg="bg-emerald-50 text-emerald-600"
				/>
				<StatCard
					title="On-time"
					value={pct(totals.onTimePct)}
					subtitle="completed within planned time"
					icon={Gauge}
					iconBg="bg-indigo-50 text-indigo-600"
				/>
			</div>

			<div className="shrink-0 bg-white p-1.5 rounded-xl border border-slate-200 shadow-xs flex items-center gap-2 flex-wrap">
				<div className="flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
					{PERIODS.map((p) => (
						<button
							key={p.key}
							type="button"
							aria-pressed={period === p.key}
							onClick={() => setPeriod(p.key)}
							className={`h-full px-3 text-xs font-semibold rounded-md whitespace-nowrap ${period === p.key ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
						>
							{p.label}
						</button>
					))}
				</div>
				<div className="ml-auto flex h-9 shrink-0 items-center [&>button]:!h-9 [&>button]:!py-0">
					<ExportButton getRows={exportRows} filename="mis-person-wise" />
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
			</div>

			<section className="mis-owner-workload bg-white rounded-xl border border-slate-200/80 shadow-xs min-w-0 relative !p-2.5">
				<style>{`
          /* Fill the available card width while keeping compact cell padding. */
          .mis-owner-workload .mis-compact-table {
            width: 100% !important;
            min-width: 100% !important;
            max-width: none !important;
            table-layout: auto !important;
          }
          .mis-owner-workload .mis-compact-table > thead > tr > th,
          .mis-owner-workload .mis-compact-table > tbody > tr.mis-data-row > td {
            white-space: nowrap !important;
          }
          .mis-owner-workload .mis-owner-table > thead > tr > th:nth-child(n+3),
          .mis-owner-workload .mis-owner-table > tbody > tr.mis-data-row > td:nth-child(n+3),
          .mis-owner-workload .mis-stage-table > thead > tr > th:nth-child(n+2),
          .mis-owner-workload .mis-stage-table > tbody > tr.mis-data-row > td:nth-child(n+2) {
            text-align: center !important;
          }
          .mis-owner-workload .mis-compact-table > thead > tr > th {
            padding: 8px 6px !important;
            font-size: 11px !important;
            line-height: 16px !important;
            height: 32px !important;
            box-sizing: border-box !important;
          }
          .mis-owner-workload .mis-compact-table > tbody > tr.mis-data-row > td {
            padding: 4px 6px !important;
            font-size: 12px !important;
            line-height: 16px !important;
            height: 28px !important;
            box-sizing: border-box !important;
            vertical-align: middle !important;
          }
          .mis-owner-workload .mis-data-row > td > span.rounded,
          .mis-owner-workload .mis-data-row > td > span.rounded-md {
            padding: 1px 6px !important;
            font-size: 11px !important;
            line-height: 16px !important;
          }
          .mis-owner-workload .mis-data-row > td:first-child,
          .mis-owner-workload .mis-compact-table > thead > tr > th:first-child {
            padding-left: 6px !important;
          }
          .mis-owner-workload .mis-data-row > td:last-child,
          .mis-owner-workload .mis-compact-table > thead > tr > th:last-child {
            padding-right: 6px !important;
          }
        `}</style>
				<div className="shrink-0 !px-0 !pt-0 !pb-2">
					<h2 className="!text-sm !leading-5 !m-0 font-semibold text-slate-800">
						Owner-wise workload
					</h2>
					<p className="!text-xs !leading-4 !m-0 text-slate-400">
						<span className="block">
							Target = Pending + Completed across all owner stages in the
							selected period.
						</span>
						<span className="block">
							Click owner → stage → tasks.
							{worstStage
								? ` Biggest bottleneck: ${worstStage.stage.name} (${worstStage.overdue} overdue).`
								: ""}
						</span>
					</p>
				</div>
				<div className="min-w-0 w-full rounded-lg border border-slate-200 bg-white">
					<table className="mis-compact-table mis-owner-table w-full text-xs border-separate border-spacing-0 leading-4">
						<thead className=" bg-slate-100 text-slate-600 text-[11px] uppercase tracking-wider">
							<tr>
								<th
									style={{
										height: 32,
										paddingTop: 0,
										paddingBottom: 0,
										boxSizing: "border-box",
									}}
									className="sticky top-[0px] z-50 bg-slate-100 text-left px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
								>
									Username
								</th>
								<th
									style={{
										height: 32,
										paddingTop: 0,
										paddingBottom: 0,
										boxSizing: "border-box",
									}}
									className="sticky top-[0px] z-50 bg-slate-100 text-left px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
								>
									Designation
								</th>
								<th
									style={{
										height: 32,
										paddingTop: 0,
										paddingBottom: 0,
										boxSizing: "border-box",
									}}
									className="sticky top-[0px] z-50 bg-slate-100 text-right px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
								>
									Stages
								</th>
								<th
									style={{
										height: 32,
										paddingTop: 0,
										paddingBottom: 0,
										boxSizing: "border-box",
									}}
									className="sticky top-[0px] z-50 bg-slate-100 text-right px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
								>
									Target
								</th>
								<th
									style={{
										height: 32,
										paddingTop: 0,
										paddingBottom: 0,
										boxSizing: "border-box",
									}}
									className="sticky top-[0px] z-50 bg-slate-100 text-right px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
								>
									Pending
								</th>
								<th
									style={{
										height: 32,
										paddingTop: 0,
										paddingBottom: 0,
										boxSizing: "border-box",
									}}
									className="sticky top-[0px] z-50 bg-slate-100 text-right px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
								>
									Overdue
								</th>
								<th
									style={{
										height: 32,
										paddingTop: 0,
										paddingBottom: 0,
										boxSizing: "border-box",
									}}
									className="sticky top-[0px] z-50 bg-slate-100 text-right px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
								>
									Completed
								</th>
								<th
									style={{
										height: 32,
										paddingTop: 0,
										paddingBottom: 0,
										boxSizing: "border-box",
									}}
									className="sticky top-[0px] z-50 bg-slate-100 text-right px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
								>
									On-time
								</th>
							</tr>
						</thead>
						<tbody>
							{ownerGroups.map((g, i) => {
								const open = openOwner === g.id;
								const t = g.totals;
								return (
									<React.Fragment key={g.id}>
										<tr
											onClick={() => {
												setOpenOwner(open ? "" : g.id);
												setOpenStage("");
											}}
											className={`mis-data-row h-7 cursor-pointer hover:bg-[var(--theme-wash,#EEF2F7)] transition-colors [&>td]:[box-shadow:inset_0_-0.5px_0_#DBE2EA] ${open ? "bg-indigo-50" : i % 2 === 0 ? "bg-white" : "bg-[var(--theme-wash,#F4F7FB)]"}`}
										>
											<td className="sticky left-0 z-10 [background-color:inherit] px-1.5 py-1 whitespace-nowrap align-middle">
												<span className="inline-flex items-center gap-2 font-medium text-slate-800">
													{open ? (
														<ChevronDown className="w-4 h-4 text-indigo-600" />
													) : (
														<ChevronRight className="w-4 h-4 text-slate-400" />
													)}
													<span
														className="max-w-[190px] truncate"
														title={g.name}
													>
														{g.name}
													</span>
												</span>
											</td>
											<td className="px-1.5 py-1 whitespace-nowrap align-middle">
												<DesignationBadge role={g.role} />
											</td>
											<td className="px-1.5 py-1 whitespace-nowrap align-middle text-right text-slate-600">
												{g.stages.length}
											</td>
											<td className="px-1.5 py-1 whitespace-nowrap align-middle text-right">
												<span className="rounded-md border border-indigo-200 bg-white text-indigo-700 px-2 py-0.5 text-xs font-semibold">
													{t.pending + t.completed}
												</span>
											</td>
											<td className="px-1.5 py-1 whitespace-nowrap align-middle text-right font-semibold">
												{t.pending}
											</td>
											<td
												className={`px-1.5 py-1 whitespace-nowrap align-middle text-right ${t.overdue ? "text-rose-600 font-bold" : "text-emerald-600"}`}
											>
												{t.overdue}
											</td>
											<td className="px-1.5 py-1 whitespace-nowrap align-middle text-right text-emerald-700 font-semibold">
												{t.completed}
											</td>
											<td className="px-1.5 py-1 whitespace-nowrap align-middle text-right">
												<OnTimeBadge value={t.onTimePct} />
											</td>
										</tr>
										{open && (
											<tr data-expanded-row className="bg-slate-50/70">
												<td colSpan={8} className="px-2 py-1">
													<p className="text-xs text-slate-500 mb-1">
														Stage-wise target for <b>{g.name}</b>. Click a stage
														to see its tasks.
													</p>
													<ExpandedTable className="w-full rounded-lg border border-slate-200 bg-white !p-2.5">
														<table className="mis-compact-table mis-stage-table w-full text-xs border-separate border-spacing-0 leading-4">
															<thead className=" bg-slate-100 text-slate-600 text-[11px] uppercase tracking-wider">
																<tr>
																	<th
																		style={{
																			height: 32,
																			paddingTop: 0,
																			paddingBottom: 0,
																			boxSizing: "border-box",
																		}}
																		className="sticky top-[32px] z-40 bg-slate-100 text-left px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
																	>
																		Stage
																	</th>
																	<th
																		style={{
																			height: 32,
																			paddingTop: 0,
																			paddingBottom: 0,
																			boxSizing: "border-box",
																		}}
																		className="sticky top-[32px] z-40 bg-slate-100 text-right px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
																	>
																		Target
																	</th>
																	<th
																		style={{
																			height: 32,
																			paddingTop: 0,
																			paddingBottom: 0,
																			boxSizing: "border-box",
																		}}
																		className="sticky top-[32px] z-40 bg-slate-100 text-right px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
																	>
																		Pending
																	</th>
																	<th
																		style={{
																			height: 32,
																			paddingTop: 0,
																			paddingBottom: 0,
																			boxSizing: "border-box",
																		}}
																		className="sticky top-[32px] z-40 bg-slate-100 text-right px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
																	>
																		Overdue
																	</th>
																	<th
																		style={{
																			height: 32,
																			paddingTop: 0,
																			paddingBottom: 0,
																			boxSizing: "border-box",
																		}}
																		className="sticky top-[32px] z-40 bg-slate-100 text-right px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
																	>
																		Completed
																	</th>
																	<th
																		style={{
																			height: 32,
																			paddingTop: 0,
																			paddingBottom: 0,
																			boxSizing: "border-box",
																		}}
																		className="sticky top-[32px] z-40 bg-slate-100 text-right px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
																	>
																		On-time
																	</th>
																</tr>
															</thead>
															<tbody>
																{g.stages.map((sg, i) => {
																	const key = `${g.id}|${sg.stage.key}`;
																	const stageOpen = openStage === key;
																	const allTasks = stageOpen
																		? tasksFor(sg.stage)
																		: [];
																	const pendingTasks = allTasks.filter(
																		(e) => !isDone(e),
																	);
																	const historyTasks = allTasks.filter(isDone);
																	const tasks =
																		taskTab === "Pending"
																			? pendingTasks
																			: historyTasks;
																	const path = pagePath(sg.stage.page);
																	return (
																		<React.Fragment key={key}>
																			<tr
																				onClick={() =>
																					setOpenStage(stageOpen ? "" : key)
																				}
																				className={`mis-data-row h-7 cursor-pointer hover:bg-[var(--theme-wash,#EEF2F7)] transition-colors [&>td]:[box-shadow:inset_0_-0.5px_0_#DBE2EA] ${stageOpen ? "bg-indigo-50" : i % 2 === 0 ? "bg-white" : "bg-[var(--theme-wash,#F4F7FB)]"}`}
																			>
																				<td className="sticky left-0 z-10 [background-color:inherit] px-1.5 py-1 whitespace-nowrap align-middle font-medium text-slate-800">
																					<span className="inline-flex items-center gap-2">
																						{stageOpen ? (
																							<ChevronDown className="w-3.5 h-3.5 text-indigo-600" />
																						) : (
																							<ChevronRight className="w-3.5 h-3.5 text-slate-400" />
																						)}
																						<span
																							className="max-w-[200px] truncate"
																							title={sg.stage.name}
																						>
																							{sg.stage.name}
																						</span>
																					</span>
																				</td>
																				<td className="px-1.5 py-1 whitespace-nowrap align-middle text-right">
																					<span className="rounded-md border border-indigo-200 text-indigo-700 px-2 py-0.5 text-xs font-semibold">
																						{sg.pending + sg.completed}
																					</span>
																				</td>
																				<td className="px-1.5 py-1 whitespace-nowrap align-middle text-right font-semibold">
																					{sg.pending}
																				</td>
																				<td
																					className={`px-1.5 py-1 whitespace-nowrap align-middle text-right ${sg.overdue ? "text-rose-600 font-bold" : "text-emerald-600"}`}
																				>
																					{sg.overdue}
																				</td>
																				<td className="px-1.5 py-1 whitespace-nowrap align-middle text-right text-emerald-700 font-semibold">
																					{sg.completed}
																				</td>
																				<td className="px-1.5 py-1 whitespace-nowrap align-middle text-right">
																					<OnTimeBadge value={sg.onTimePct} />
																				</td>
																			</tr>
																			{stageOpen && (
																				<tr
																					data-expanded-row
																					className="bg-slate-50"
																				>
																					<td colSpan={6} className="px-2 py-1">
																						<div className="flex flex-wrap items-center justify-between gap-2 mb-1">
																							<div className="flex h-9 items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
																								{[
																									[
																										"Pending",
																										pendingTasks.length,
																									],
																									[
																										"History",
																										historyTasks.length,
																									],
																								].map(([tab, count]) => (
																									<button
																										key={tab}
																										type="button"
																										onClick={() =>
																											setTaskTab(tab)
																										}
																										className={`h-full px-3 text-xs rounded-md font-semibold whitespace-nowrap ${taskTab === tab ? (tab === "Pending" ? "bg-white text-amber-700 shadow-xs" : "bg-white text-emerald-700 shadow-xs") : "text-slate-600 hover:text-slate-900"}`}
																									>
																										{tab} ({count})
																									</button>
																								))}
																							</div>
																							<div className="flex items-center gap-3">
																								<p className="text-xs text-slate-500">
																									Appears on the{" "}
																									<b>{sg.stage.page}</b> page,{" "}
																									{taskTab} tab.
																								</p>
																								{path && (
																									<Link
																										to={path}
																										className="text-xs font-semibold text-indigo-600 hover:underline"
																									>
																										Open {sg.stage.page} page
																										&rarr;
																									</Link>
																								)}
																							</div>
																						</div>
																						<ExpandedTable className="w-full rounded-lg border border-slate-200 bg-white !p-2.5">
																							<table className="mis-compact-table mis-task-table w-full text-xs border-separate border-spacing-0 leading-4">
																								<thead className=" bg-slate-100 text-slate-500 text-[11px] uppercase tracking-wider">
																									<tr>
																										<th
																											style={{
																												height: 32,
																												paddingTop: 0,
																												paddingBottom: 0,
																												boxSizing: "border-box",
																											}}
																											className="sticky top-[64px] z-30 bg-slate-100 text-left px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
																										>
																											Task
																										</th>
																										<th
																											style={{
																												height: 32,
																												paddingTop: 0,
																												paddingBottom: 0,
																												boxSizing: "border-box",
																											}}
																											className="sticky top-[64px] z-30 bg-slate-100 text-left px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
																										>
																											Party
																										</th>
																										<th
																											style={{
																												height: 32,
																												paddingTop: 0,
																												paddingBottom: 0,
																												boxSizing: "border-box",
																											}}
																											className="sticky top-[64px] z-30 bg-slate-100 text-left px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
																										>
																											Appears on
																										</th>
																										<th
																											style={{
																												height: 32,
																												paddingTop: 0,
																												paddingBottom: 0,
																												boxSizing: "border-box",
																											}}
																											className="sticky top-[64px] z-30 bg-slate-100 text-left px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
																										>
																											Planned
																										</th>
																										{taskTab === "History" && (
																											<th
																												style={{
																													height: 32,
																													paddingTop: 0,
																													paddingBottom: 0,
																													boxSizing:
																														"border-box",
																												}}
																												className="sticky top-[64px] z-30 bg-slate-100 text-left px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
																											>
																												Actual
																											</th>
																										)}
																										<th
																											style={{
																												height: 32,
																												paddingTop: 0,
																												paddingBottom: 0,
																												boxSizing: "border-box",
																											}}
																											className="sticky top-[64px] z-30 bg-slate-100 text-left px-1.5 !py-0 whitespace-nowrap !h-8 !min-h-0 !leading-4"
																										>
																											{taskTab === "History"
																												? "Delay"
																												: "Status"}
																										</th>
																									</tr>
																								</thead>
																								<tbody>
																									{tasks
																										.slice(0, 200)
																										.map((e, i) => {
																											const done = isDone(e);
																											const late =
																												!done &&
																												e.planned &&
																												e.planned < now
																													? (now - e.planned) /
																														DAY
																													: 0;
																											return (
																												<tr
																													key={`${e.ref}-${i}`}
																													className="mis-data-row h-7 odd:bg-white even:bg-[var(--theme-wash,#F4F7FB)] hover:bg-[var(--theme-wash,#EEF2F7)] transition-colors [&>td]:[box-shadow:inset_0_-0.5px_0_#DBE2EA]"
																												>
																													<td className="px-1.5 py-1 whitespace-nowrap align-middle font-medium">
																														{e.ref}
																													</td>
																													<td className="px-1.5 py-1 whitespace-nowrap align-middle">
																														<div
																															className="max-w-[200px] truncate"
																															title={String(
																																e.party ?? "",
																															)}
																														>
																															{e.party}
																														</div>
																													</td>
																													<td className="px-1.5 py-1 whitespace-nowrap align-middle text-xs">
																														{path ? (
																															<Link
																																to={path}
																																className="text-indigo-600 hover:underline font-medium"
																															>
																																{sg.stage.page}
																															</Link>
																														) : (
																															sg.stage.page
																														)}
																														<span className="text-slate-400">
																															{" "}
																															·{" "}
																															{done
																																? "History tab"
																																: "Pending tab"}
																														</span>
																													</td>
																													<td className="px-1.5 py-1 whitespace-nowrap align-middle text-xs font-mono">
																														{formatAppDate(
																															e.planned,
																														) || "—"}
																													</td>
																													{taskTab ===
																														"History" && (
																														<td className="px-1.5 py-1 whitespace-nowrap align-middle text-xs font-mono">
																															{formatAppDate(
																																e.actual,
																															) || "—"}
																														</td>
																													)}
																													<td className="px-1.5 py-1 whitespace-nowrap align-middle">
																														{done ? (
																															e.delay ===
																															null ? (
																																<span className="text-slate-400">
																																	—
																																</span>
																															) : e.delay <=
																															  0 ? (
																																<span className="rounded px-2 py-0.5 text-xs font-medium bg-emerald-100 text-emerald-700">
																																	On time
																																</span>
																															) : (
																																<span
																																	className={`rounded px-2 py-0.5 text-xs font-medium ${e.delay > 3 ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700"}`}
																																>
																																	{e.delay.toFixed(
																																		1,
																																	)}{" "}
																																	days late
																																</span>
																															)
																														) : late > 0 ? (
																															<span
																																className={`rounded px-2 py-0.5 text-xs font-medium ${late > 3 ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700"}`}
																															>
																																{late.toFixed(
																																	1,
																																)}{" "}
																																days overdue
																															</span>
																														) : (
																															<span className="rounded px-2 py-0.5 text-xs font-medium bg-slate-100 text-slate-600">
																																Pending
																															</span>
																														)}
																													</td>
																												</tr>
																											);
																										})}
																								</tbody>
																							</table>
																						</ExpandedTable>
																						{tasks.length > 200 && (
																							<p className="pt-2 text-xs text-slate-400">
																								Showing the first 200 of{" "}
																								{tasks.length}.
																							</p>
																						)}
																					</td>
																				</tr>
																			)}
																		</React.Fragment>
																	);
																})}
															</tbody>
														</table>
													</ExpandedTable>
												</td>
											</tr>
										)}
									</React.Fragment>
								);
							})}
							{ownerGroups.length === 0 &&
								(loading && !usersError ? (
									<LoadingRows columns={8} />
								) : (
									<tr>
										<td colSpan={8} className="text-center text-slate-400 py-6">
											{usersError
												? `Users could not be loaded (${usersError}). Press Refresh to try again.`
												: "No owners found"}
										</td>
									</tr>
								))}
						</tbody>
					</table>
				</div>
				{allAccess.length > 0 && (
					<p className="shrink-0 !px-0 !pt-2 !pb-0 !m-0 !leading-4 text-[10px] text-slate-400">
						{allAccess.join(", ")} can open every page, so they are not counted
						as owners of any stage.
					</p>
				)}
			</section>
		</div>
	);
}
