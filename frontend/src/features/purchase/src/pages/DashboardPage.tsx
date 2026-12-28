import React, { useMemo } from "react";
import {
	ScanSearch,
	PackageCheck,
	Undo2,
	PartyPopper,
	Scale,
	BookOpenCheck,
	type LucideIcon,
	FileText,
	ShoppingBag,
	Truck,
	AlertTriangle,
	FlaskConical,
	Plus,
	ArrowUpRight,
	Activity,
	Layers,
	ClipboardCheck,
	Landmark,
} from "lucide-react";
import { KpiCard } from "../components/KpiCard";
import { KanbanBoard } from "../components/KanbanBoard";
import {
	PipelineBars,
	SlaSplit,
	WeeklyLifts,
	STATUS,
	type StageBar,
	type WeekBar,
} from "../components/DashboardCharts";
import {
	IndentRecord,
	PoRecord,
	DeliveryRecord,
	LabTestingRecord,
	UnifiedLifecycleItem,
	AccountsRecord,
	MismatchRecord,
	FullkittingRecord,
	PurchaseReturnRecord,
	LifecycleStage,
} from "../types";
import { formatIndianCurrency, formatQuantity } from "../utils/slaCalculator";
import { Link } from "react-router-dom";

interface DashboardProps {
	indents: IndentRecord[];
	pos: PoRecord[];
	deliveries: DeliveryRecord[];
	labTests: LabTestingRecord[];
	lifecycleItems: UnifiedLifecycleItem[];
	accounts?: AccountsRecord[];
	mismatches?: MismatchRecord[];
	fullkitting?: FullkittingRecord[];
	purchaseReturns?: PurchaseReturnRecord[];
	searchTerm: string;
	/** Omit to hide the button (user lacks the permission). */
	onOpenRaiseIndent?: () => void;
	onOpenLogLift?: () => void;
}

const STAGES: Array<{ stage: LifecycleStage; label: string }> = [
	{ stage: "Indent", label: "Indent raised" },
	{ stage: "Approved", label: "MGMT approved" },
	{ stage: "PO raised", label: "PO issued" },
	{ stage: "In transit", label: "In transit" },
	{ stage: "Received", label: "Material receipt" },
	{ stage: "Quality check", label: "Lab testing" },
	{ stage: "Posted to Tally", label: "Tally ledger" },
];

const WEEKS = 8;

function startOfWeek(date: Date): Date {
	const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
	copy.setDate(copy.getDate() - ((copy.getDay() + 6) % 7)); // Monday as week start
	return copy;
}

function accountStage(
	status: string,
): "audit" | "rectify" | "reaudit" | "tally" | "finalAudit" | "done" {
	const value = String(status || "")
		.trim()
		.toLowerCase();
	if (
		["pending rectification", "audit not done", "reaudit not done"].includes(
			value,
		)
	)
		return "rectify";
	if (["pending re-audit", "rectified"].includes(value)) return "reaudit";
	if (["pending tally", "audit done", "reaudit done"].includes(value))
		return "tally";
	if (["pending final audit", "tally done"].includes(value))
		return "finalAudit";
	if (value === "completed") return "done";
	return "audit";
}

const QUEUE_TONES: Record<string, string> = {
	indigo: "bg-indigo-50 text-indigo-600 ring-indigo-100",
	rose: "bg-rose-50 text-rose-600 ring-rose-100",
	amber: "bg-amber-50 text-amber-600 ring-amber-100",
	sky: "bg-sky-50 text-sky-600 ring-sky-100",
	emerald: "bg-emerald-50 text-emerald-600 ring-emerald-100",
};

interface Queue {
	label: string;
	hint: string;
	count: number;
	to: string;
	icon: LucideIcon;
	tone: keyof typeof QUEUE_TONES;
}

export const DashboardPage: React.FC<DashboardProps> = ({
	indents,
	pos,
	deliveries,
	labTests,
	lifecycleItems,
	accounts = [],
	mismatches = [],
	fullkitting = [],
	purchaseReturns = [],
	searchTerm,
	onOpenRaiseIndent,
	onOpenLogLift,
}) => {
	// KPI Calculations
	const openIndents = indents.filter((i) => i.status === "Open");
	const openIndentQty = openIndents.reduce((sum, i) => sum + i.quantity, 0);

	const activePos = pos.filter(
		(p) => p.status === "Active" || p.status === "Partially Lifted",
	);
	const totalPoValue = activePos.reduce((sum, p) => sum + p.totalAmount, 0);
	const pendingPoQty = activePos.reduce((sum, p) => sum + p.pendingQty, 0);

	const inTransitLifts = deliveries.filter((d) => d.status2 === "In Transit");
	const inTransitQty = inTransitLifts.reduce((sum, d) => sum + d.qty, 0);

	const delayedItems = lifecycleItems.filter((i) => i.statusPill === "delayed");

	const passedTests = labTests.filter((l) => l.status === "Pass").length;
	const labPassRate =
		labTests.length > 0
			? Math.round((passedTests / labTests.length) * 100)
			: 100;

	const onTimeCount = lifecycleItems.filter(
		(i) => i.statusPill === "on_time",
	).length;
	const healthPct =
		lifecycleItems.length > 0
			? Math.round(
					((lifecycleItems.length - delayedItems.length) /
						lifecycleItems.length) *
						100,
				)
			: 100;

	// ---- Chart data ----
	const stageBars = useMemo<StageBar[]>(
		() =>
			STAGES.map(({ stage, label }) => {
				const inStage = lifecycleItems.filter(
					(item) => item.currentStage === stage,
				);
				return {
					stage: label,
					count: inStage.length,
					delayed: inStage.filter((i) => i.statusPill === "delayed").length,
				};
			}),
		[lifecycleItems],
	);

	const slaCounts = useMemo(
		() => ({
			on_time: lifecycleItems.filter((i) => i.statusPill === "on_time").length,
			pending: lifecycleItems.filter((i) => i.statusPill === "pending").length,
			delayed: lifecycleItems.filter((i) => i.statusPill === "delayed").length,
		}),
		[lifecycleItems],
	);

	const weeklyLifts = useMemo<WeekBar[]>(() => {
		const thisWeek = startOfWeek(new Date());
		const buckets = Array.from({ length: WEEKS }, (_, index) => {
			const start = new Date(thisWeek);
			start.setDate(start.getDate() - (WEEKS - 1 - index) * 7);
			return { start, qty: 0, lifts: 0 };
		});
		deliveries.forEach((delivery) => {
			const when = new Date(delivery.timestamp);
			if (Number.isNaN(when.getTime())) return;
			const weekStart = startOfWeek(when).getTime();
			const bucket = buckets.find(
				(candidate) => candidate.start.getTime() === weekStart,
			);
			if (bucket) {
				bucket.qty += delivery.qty || 0;
				bucket.lifts += 1;
			}
		});
		return buckets.map((bucket) => ({
			label: bucket.start.toLocaleDateString("en-IN", {
				day: "2-digit",
				month: "short",
			}),
			qty: Math.round(bucket.qty * 100) / 100,
			lifts: bucket.lifts,
		}));
	}, [deliveries]);

	const attention = useMemo(
		() =>
			[...delayedItems]
				.sort((a, b) => (b.delayDays || 0) - (a.delayDays || 0))
				.slice(0, 5),
		[delayedItems],
	);

	// ---- Work queues: what needs someone's action ----
	const pendingKitting = fullkitting.filter(
		(item) => item.status === "Pending",
	).length;
	const queues = useMemo<Queue[]>(() => {
		const stageCount = (stage: ReturnType<typeof accountStage>) =>
			accounts.filter((row) => accountStage(row.status) === stage).length;
		const mismatchLifts = new Set(
			mismatches
				.filter((m) => m.status === "open" || m.status === "under_review")
				.map((m) => m.liftNumber),
		).size;
		return [
			{
				label: "Mismatch review",
				hint: "Lifts to resolve",
				count: mismatchLifts,
				to: "/mismatch",
				icon: ScanSearch,
				tone: "rose",
			},
			{
				label: "Accounts audit",
				hint: "Audit, rectify, re-audit",
				count:
					stageCount("audit") + stageCount("rectify") + stageCount("reaudit"),
				to: "/accounts-tally",
				icon: Scale,
				tone: "amber",
			},
			{
				label: "Tally entry",
				hint: "Ledger posting",
				count: stageCount("tally"),
				to: "/accounts-tally",
				icon: BookOpenCheck,
				tone: "sky",
			},
			{
				label: "Final audit",
				hint: "Audit after tally",
				count: stageCount("finalAudit"),
				to: "/accounts-tally",
				icon: ClipboardCheck,
				tone: "indigo",
			},
			{
				label: "Pending kitting",
				hint: "Create kitting",
				count: pendingKitting,
				to: "/fullkitting",
				icon: PackageCheck,
				tone: "emerald",
			},
			{
				label: "Return approvals",
				hint: "Purchase returns",
				count: purchaseReturns.filter(
					(item) => item.status === "pending_approval",
				).length,
				to: "/purchase-return-approval",
				icon: Undo2,
				tone: "amber",
			},
		];
	}, [accounts, mismatches, purchaseReturns, pendingKitting]);

	const cardClass =
		"min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-[var(--shadow-card)]";

	const quickLinks = [
		{
			to: "/approvals",
			eyebrow: "Management Gate",
			title: "Review Pending Approvals",
			icon: ClipboardCheck,
			text:
				openIndents.length > 0
					? `${openIndents.length} indents pending purchase authorization`
					: "No indents waiting for approval",
			tile: "bg-amber-50 text-amber-600 ring-amber-100",
			badge: openIndents.length,
		},
		{
			to: "/lab-testing",
			eyebrow: "Plant Quality Lab",
			title: "Refractory Chemistry Testing",
			icon: FlaskConical,
			text: "Log BD, AP, LOI, Alumina & Iron percentages",
			tile: "bg-sky-50 text-sky-600 ring-sky-100",
			badge: 0,
		},
		{
			to: "/accounts-tally",
			eyebrow: "Factory Accounts",
			title: "Accounts & Tally Ledger",
			icon: Landmark,
			text: "Audit, tally entry and final audit of freight bills",
			tile: "bg-emerald-50 text-emerald-600 ring-emerald-100",
			badge: 0,
		},
	];

	return (
		<div className="@container flex min-h-full flex-col gap-5 bg-slate-50 p-4 sm:p-6 [&>*]:shrink-0">
			<div className="rounded-2xl border border-slate-200 bg-[var(--accent-soft)] p-4 sm:p-5">
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div className="flex min-w-0 items-center gap-3">
						<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[color:var(--deep,var(--accent-ink))]">
							<Activity className="h-6 w-6" />
						</div>
						<div>
							<h1 className="text-xl font-bold leading-tight tracking-tight text-slate-900">
								Plant Operations & Inbound Dispatch Control
							</h1>
							<p className="mt-1 text-xs font-medium text-slate-600 sm:text-sm">
								{lifecycleItems.length} entries in pipeline · {healthPct}% on
								schedule · {delayedItems.length} delayed
							</p>
						</div>
					</div>

					<div className="flex flex-wrap items-center gap-2">
						{onOpenRaiseIndent && (
							<button
								type="button"
								onClick={onOpenRaiseIndent}
								className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
							>
								<Plus className="h-3.5 w-3.5" />
								<span>Raise Indent</span>
							</button>
						)}
						{onOpenLogLift && (
							<button
								type="button"
								onClick={onOpenLogLift}
								className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
							>
								<Truck className="h-3.5 w-3.5" />
								<span>Log Material Lift</span>
							</button>
						)}
					</div>
				</div>
			</div>

			<section
				aria-label="Purchase metrics"
				className="grid grid-cols-1 gap-3 @min-[24rem]:grid-cols-2 @min-[39rem]:grid-cols-3 @min-[54rem]:grid-cols-5"
			>
				<KpiCard
					title="Open Indents"
					value={openIndents.length}
					unit="requisitions"
					note={
						openIndentQty > 0
							? `${formatQuantity(openIndentQty)} awaiting MGMT approval`
							: "Nothing awaiting approval"
					}
					ticketColor="amber"
					icon={<FileText className="h-5 w-5" />}
					to="/approvals"
				/>

				<KpiCard
					title="Active POs"
					value={formatIndianCurrency(totalPoValue)}
					note={
						pendingPoQty > 0
							? `${formatQuantity(pendingPoQty)} pending to lift`
							: `${activePos.length} active orders`
					}
					ticketColor="indigo"
					icon={<ShoppingBag className="h-5 w-5" />}
					to="/pos"
				/>

				<KpiCard
					title="In Transit"
					value={inTransitLifts.length}
					unit="trucks"
					note={`${formatQuantity(inTransitQty)} on the road`}
					ticketColor="teal"
					icon={<Truck className="h-5 w-5" />}
					to="/deliveries"
				/>

				<KpiCard
					title="Delayed Steps"
					value={delayedItems.length}
					unit="items"
					note={
						delayedItems.length > 0
							? "Exceeded stage SLA timeline"
							: "All stages on schedule"
					}
					ticketColor={delayedItems.length > 0 ? "rose" : "emerald"}
					progress={healthPct}
					icon={<AlertTriangle className="h-5 w-5" />}
				/>

				<KpiCard
					title="Lab Pass Rate"
					value={`${labPassRate}%`}
					note={`${passedTests} of ${labTests.length} tests cleared`}
					ticketColor="emerald"
					progress={labPassRate}
					icon={<FlaskConical className="h-5 w-5" />}
					to="/lab-testing"
				/>
			</section>

			{/* Charts */}
			<section
				aria-label="Purchase charts"
				className="grid grid-cols-1 gap-3 @min-[50rem]:grid-cols-3"
			>
				<section className={cardClass} aria-labelledby="pipeline-title">
					<h2 id="pipeline-title" className="text-sm font-bold text-slate-800">
						Where everything sits
					</h2>
					<p className="mt-0.5 text-xs text-slate-500">
						Items in each lifecycle stage right now
					</p>
					<div className="mt-2">
						<PipelineBars data={stageBars} />
					</div>
				</section>

				<section className={cardClass} aria-labelledby="weekly-title">
					<h2 id="weekly-title" className="text-sm font-bold text-slate-800">
						Inbound lifts · last {WEEKS} weeks
					</h2>
					<p className="mt-0.5 text-xs text-slate-500">
						Quantity lifted per week · latest week highlighted
					</p>
					<div className="mt-2">
						<WeeklyLifts data={weeklyLifts} />
					</div>
				</section>

				<section className={cardClass} aria-labelledby="sla-title">
					<h2 id="sla-title" className="text-sm font-bold text-slate-800">
						SLA health
					</h2>
					<p className="mt-0.5 text-xs text-slate-500">
						All {lifecycleItems.length} tracked items by schedule status
					</p>
					<div className="mt-2">
						<SlaSplit counts={slaCounts} />
					</div>

					<div className="mt-3 border-t border-slate-100 pt-2">
						<h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
							Needs attention
						</h3>
						{attention.length === 0 ? (
							<div className="mt-2 flex items-center gap-2 text-xs font-semibold text-emerald-700">
								<PartyPopper className="h-4 w-4" aria-hidden="true" /> All
								stages on schedule
							</div>
						) : (
							<ul className="mt-1.5 space-y-1.5">
								{attention.map((item) => (
									<li key={item.id} className="flex items-center gap-2 text-xs">
										<AlertTriangle
											className="h-3.5 w-3.5 shrink-0"
											style={{ color: STATUS.delayed.color }}
											aria-hidden="true"
										/>
										<span className="font-mono font-bold text-indigo-600">
											{item.liftNumber || item.riIndentNo}
										</span>
										<span
											className="min-w-0 flex-1 truncate text-slate-500"
											title={`${item.vendorName} · ${item.currentStage}`}
										>
											{item.vendorName || item.productName}
										</span>
										<span className="shrink-0 font-semibold text-rose-600">
											{item.statusText}
										</span>
									</li>
								))}
							</ul>
						)}
					</div>
				</section>
			</section>

			{/* Work queues */}
			<section aria-labelledby="queues-title">
				<h2
					id="queues-title"
					className="mb-2.5 text-sm font-bold text-slate-800"
				>
					Work queues
				</h2>
				<div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
					{queues.map((queue) => {
						const Icon = queue.icon;
						return (
							<Link
								key={queue.label}
								to={queue.to}
								className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-indigo-300"
							>
								<div
									className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${QUEUE_TONES[queue.tone]}`}
								>
									<Icon className="h-5 w-5" />
								</div>
								<div className="min-w-0 flex-1">
									<div className="truncate text-xs font-bold text-slate-800 group-hover:text-indigo-600">
										{queue.label}
									</div>
									<div className="truncate text-[11px] text-slate-500">
										{queue.hint}
									</div>
								</div>
								<span
									className={`text-xl font-extrabold ${queue.count > 0 ? "text-slate-900" : "text-slate-300"}`}
								>
									{queue.count}
								</span>
							</Link>
						);
					})}
				</div>
			</section>

			{/* Kanban Section Header */}
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex items-center gap-2.5">
					<div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
						<Layers className="h-4 w-4" />
					</div>
					<div>
						<h2 className="text-sm font-bold text-slate-800">
							End-to-End Material Lifecycle Pipeline
						</h2>
						<p className="hidden text-xs font-medium text-slate-500 sm:block">
							Trace each indent from purchase to ledger booking
						</p>
					</div>
				</div>
				<div className="flex items-center gap-2 text-xs">
					<span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
						<span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
						On Time · {onTimeCount}
					</span>
					<span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700">
						<span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
						In Progress
					</span>
					<span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700">
						<span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
						Delayed · {delayedItems.length}
					</span>
				</div>
			</div>

			{/* 7-Stage Kanban Board */}
			<div className="w-full">
				<KanbanBoard items={lifecycleItems} searchTerm={searchTerm} />
			</div>

			{/* Quick Access Module Cards */}
			<div className="grid grid-cols-1 gap-4 md:grid-cols-3">
				{quickLinks.map(
					({ to, eyebrow, title, text, icon: Icon, tile, badge }) => (
						<Link
							key={to}
							to={to}
							className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-[var(--shadow-sm)] transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-lg"
						>
							<div
								className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ring-1 ${tile}`}
							>
								<Icon className="h-6 w-6" />
							</div>
							<div className="min-w-0 flex-1">
								<div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
									{eyebrow}
								</div>
								<div className="mt-0.5 truncate text-sm font-bold text-slate-800 transition-colors group-hover:text-indigo-600">
									{title}
								</div>
								<div className="mt-0.5 truncate text-xs text-slate-500">
									{text}
								</div>
							</div>
							{badge > 0 && (
								<span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-700">
									{badge}
								</span>
							)}
							<ArrowUpRight className="h-4 w-4 shrink-0 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-indigo-600" />
						</Link>
					),
				)}
			</div>
		</div>
	);
};
