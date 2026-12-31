import LoadingRows from "../components/common/LoadingRows";
import React, {
	useState,
	useEffect,
	useMemo,
	useRef,
	useLayoutEffect,
} from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { hasPagePermission } from "../utils/permissions";
import StatCard from "../components/common/StatCard";
import "./quick-navigation.css";
import { toast } from "react-toastify";
import {
	LayoutDashboard,
	ShoppingCart,
	IndianRupee,
	Clock,
	TrendingUp,
	ArrowRight,
	RefreshCw,
	ClipboardCheck,
	Truck,
	Boxes,
	FileText,
	PackageCheck,
	BarChart3,
	Trophy,
	AlertCircle,
	CalendarDays,
	Ban,
	RotateCcw,
	Percent,
} from "lucide-react";

const fmtQty = (n) => {
	const num = Number(n) || 0;
	return Number.isInteger(num) ? num.toLocaleString("en-IN") : num.toFixed(2);
};

// Parses the app's "dd/MM/yyyy HH:mm:ss" timestamp format into a Date, or null
const parseTimestamp = (ts) => {
	if (!ts) return null;
	const m = String(ts).match(/^(\d{2})\/(\d{2})\/(\d{4})/);
	if (!m) return null;
	return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
};

const isSameDay = (a, b) =>
	a &&
	b &&
	a.getFullYear() === b.getFullYear() &&
	a.getMonth() === b.getMonth() &&
	a.getDate() === b.getDate();

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const skeletonValue = (
	<span className="loading-block" role="status" aria-label="Loading value" />
);

export default function DashboardPage() {
	const { user } = useAuth();
	const [orders, setOrders] = useState([]);
	const [dispatchEntries, setDispatchEntries] = useState([]);
	const [billingEntries, setBillingEntries] = useState([]);
	const [orderCancelEntries, setOrderCancelEntries] = useState([]);
	const [materialReturnEntries, setMaterialReturnEntries] = useState([]);
	const [loading, setLoading] = useState(true);
	const [syncing, setSyncing] = useState(false);
	const [orderTab, setOrderTab] = useState("Pending");
	const loadData = async (isSync = false) => {
		if (isSync) setSyncing(true);
		else setLoading(true);

		try {
			const [ordersRes, dispatchRes, billingRes, cancelRes, returnRes] =
				await Promise.all([
					api.getOrders(),
					api.getDispatchEntries(),
					api.getLogisticsEntries(),
					api.getOrderCancelEntries(),
					api.getMaterialReturnEntries(),
				]);
			if (ordersRes && ordersRes.success && Array.isArray(ordersRes.data)) {
				setOrders(ordersRes.data);
			}
			if (
				dispatchRes &&
				dispatchRes.success &&
				Array.isArray(dispatchRes.data)
			) {
				setDispatchEntries(dispatchRes.data);
			}
			if (billingRes && billingRes.success && Array.isArray(billingRes.data)) {
				setBillingEntries(billingRes.data);
			}
			if (cancelRes && cancelRes.success && Array.isArray(cancelRes.data)) {
				setOrderCancelEntries(cancelRes.data);
			}
			if (returnRes && returnRes.success && Array.isArray(returnRes.data)) {
				setMaterialReturnEntries(returnRes.data);
			}
			if (isSync) {
				if (
					[ordersRes, dispatchRes, billingRes, cancelRes, returnRes].every(
						(result) => result?.success,
					)
				)
					toast.success("Data refreshed successfully!");
				else toast.error("Could not refresh all dashboard data.");
			}
		} catch (err) {
			console.error("Error loading dashboard data", err);
			if (isSync) toast.error("Could not refresh the dashboard.");
		} finally {
			setLoading(false);
			setSyncing(false);
		}
	};

	useEffect(() => {
		loadData();
	}, []);

	// ── Core metrics, derived from the real FMS/Dispatch/Billing sheet fields ──
	const totalOrders = orders.length;
	const totalPoValue = useMemo(
		() => orders.reduce((sum, o) => sum + (Number(o.totalPoValue) || 0), 0),
		[orders],
	);

	const dispatchedDoSet = useMemo(() => {
		const set = new Set();
		dispatchEntries.forEach((e) => {
			const key = (e.doNumber || "").trim().toLowerCase();
			if (key) set.add(key);
		});
		return set;
	}, [dispatchEntries]);

	const arrangedCount = useMemo(
		() => billingEntries.filter((e) => e.lgstNo).length,
		[billingEntries],
	);
	const loadDoneCount = useMemo(
		() => billingEntries.filter((e) => e.loadActual).length,
		[billingEntries],
	);
	const weighmentDoneCount = useMemo(
		() => billingEntries.filter((e) => e.weighmentActual).length,
		[billingEntries],
	);
	const invoicedCount = useMemo(
		() => billingEntries.filter((e) => e.invoiceActual).length,
		[billingEntries],
	);
	const salesForm3Count = useMemo(
		() => billingEntries.filter((e) => e.salesFormActual).length,
		[billingEntries],
	);
	const biltyEntryCount = useMemo(
		() => billingEntries.filter((e) => e.biltyEntryActual).length,
		[billingEntries],
	);
	const tcSentCount = useMemo(
		() => billingEntries.filter((e) => e.tcActual).length,
		[billingEntries],
	);
	const partyReportCount = useMemo(
		() => billingEntries.filter((e) => e.reportActual).length,
		[billingEntries],
	);
	const kittingDoneCount = useMemo(
		() => billingEntries.filter((e) => e.kittingActual).length,
		[billingEntries],
	);

	// Whole order-to-collection pipeline, in the real sequence this app implements —
	// every stage from order creation through Full Kitting, so a Boss can see
	// exactly where every order currently stands, not just a simplified summary.
	const pipeline = useMemo(() => {
		const checkPoApproved = orders.filter(
			(o) => o.status1 === "Approved",
		).length;
		const accountsReceived = orders.filter((o) => Boolean(o.actual2)).length;
		const deliveryChecked = orders.filter((o) => Boolean(o.actual3)).length;
		const dispatched = orders.filter((o) =>
			dispatchedDoSet.has((o.doNumber || "").trim().toLowerCase()),
		).length;

		return [
			{
				label: "Orders Created",
				count: totalOrders,
				color: "bg-slate-400",
				to: "/orders",
			},
			{
				label: "Check PO Approved",
				count: checkPoApproved,
				color: "bg-indigo-500",
				to: "/check-po",
			},
			{
				label: "Accounts Received",
				count: accountsReceived,
				color: "bg-violet-500",
				to: "/received-accounts",
			},
			{
				label: "Delivery Checked",
				count: deliveryChecked,
				color: "bg-blue-500",
				to: "/check-for-delivery",
			},
			{
				label: "Dispatched",
				count: dispatched,
				color: "bg-sky-500",
				to: "/dispatch-planning",
			},
			{
				label: "Logistics Arranged",
				count: arrangedCount,
				color: "bg-orange-500",
				to: "/arrange-logistics",
			},
			{
				label: "Load Material Done",
				count: loadDoneCount,
				color: "bg-amber-500",
				to: "/load-material",
			},
			{
				label: "Weighment Done",
				count: weighmentDoneCount,
				color: "bg-yellow-500",
				to: "/weighment-entry",
			},
			{
				label: "Invoiced",
				count: invoicedCount,
				color: "bg-teal-500",
				to: "/make-invoice",
			},
			{
				label: "Sales Form 3 Done",
				count: salesForm3Count,
				color: "bg-cyan-500",
				to: "/sales-form-3",
			},
			{
				label: "Bilty Entry Done",
				count: biltyEntryCount,
				color: "bg-purple-500",
				to: "/entry-in-bilty",
			},
			{
				label: "Test Certificate Sent",
				count: tcSentCount,
				color: "bg-fuchsia-500",
				to: "/make-send-test-certificate",
			},
			{
				label: "Party Report Received",
				count: partyReportCount,
				color: "bg-pink-500",
				to: "/party-get-report",
			},
			{
				label: "Full Kitting Done",
				count: kittingDoneCount,
				color: "bg-emerald-500",
				to: "/full-kitting",
			},
		];
	}, [
		orders,
		dispatchedDoSet,
		arrangedCount,
		loadDoneCount,
		weighmentDoneCount,
		invoicedCount,
		salesForm3Count,
		biltyEntryCount,
		tcSentCount,
		partyReportCount,
		kittingDoneCount,
		totalOrders,
	]);

	const checkPoPendingCount = useMemo(
		() => orders.filter((o) => !o.status1).length,
		[orders],
	);
	const maxPipelineCount = Math.max(1, ...pipeline.map((p) => p.count));

	// Which DO numbers have fully finished the pipeline (Full Kitting done)
	const kittingDoneDoSet = useMemo(() => {
		const set = new Set();
		billingEntries.forEach((e) => {
			if (e.kittingActual) {
				const key = (e.doNumber || "").trim().toLowerCase();
				if (key) set.add(key);
			}
		});
		return set;
	}, [billingEntries]);

	// Today's Sales — sum of Total PO Value for orders placed today
	const todaysSales = useMemo(() => {
		const today = new Date();
		return orders.reduce((sum, o) => {
			const d = parseTimestamp(o.timestamp);
			return isSameDay(d, today) ? sum + (Number(o.totalPoValue) || 0) : sum;
		}, 0);
	}, [orders]);

	// 7-day Sales Trend — PO value received each of the last 7 days
	const salesTrend = useMemo(() => {
		const days = [];
		for (let i = 6; i >= 0; i--) {
			const d = new Date();
			d.setDate(d.getDate() - i);
			days.push({
				date: d,
				label: WEEKDAY_LABELS[d.getDay()],
				dateLabel: `${d.getDate()}/${d.getMonth() + 1}`,
				value: 0,
			});
		}
		orders.forEach((o) => {
			const d = parseTimestamp(o.timestamp);
			if (!d) return;
			const bucket = days.find((day) => isSameDay(day.date, d));
			if (bucket) bucket.value += Number(o.totalPoValue) || 0;
		});
		return days;
	}, [orders]);
	const maxTrendValue = Math.max(1, ...salesTrend.map((d) => d.value));

	// Best / Top Parties — ranked by total PO value across all their orders
	const topParties = useMemo(() => {
		const map = {};
		orders.forEach((o) => {
			const name = (o.partyNames || "").trim();
			if (!name) return;
			if (!map[name]) map[name] = { name, value: 0, orderCount: 0 };
			map[name].value += Number(o.totalPoValue) || 0;
			map[name].orderCount += 1;
		});
		return Object.values(map)
			.sort((a, b) => b.value - a.value)
			.slice(0, 5);
	}, [orders]);
	const maxPartyValue = Math.max(1, ...topParties.map((p) => p.value));

	// Pending Orders — haven't finished Full Kitting yet, oldest first
	const pendingOrdersList = useMemo(() => {
		return orders
			.filter(
				(o) => !kittingDoneDoSet.has((o.doNumber || "").trim().toLowerCase()),
			)
			.sort(
				(a, b) =>
					new Date(parseTimestamp(a.timestamp) || 0) -
					new Date(parseTimestamp(b.timestamp) || 0),
			)
			.slice(0, 12);
	}, [orders, kittingDoneDoSet]);
	const pendingOrdersCount = useMemo(
		() =>
			orders.filter(
				(o) => !kittingDoneDoSet.has((o.doNumber || "").trim().toLowerCase()),
			).length,
		[orders, kittingDoneDoSet],
	);

	// Order Cancel — Approved cancellations reduce the business's realizable
	// value; value estimated via the cancelled qty against the order's own rate.
	const orderByDoNumber = useMemo(() => {
		const map = {};
		orders.forEach((o) => {
			const key = (o.doNumber || "").trim().toLowerCase();
			if (key) map[key] = o;
		});
		return map;
	}, [orders]);

	const approvedCancellations = useMemo(
		() => orderCancelEntries.filter((e) => e.status === "Approved"),
		[orderCancelEntries],
	);
	const cancelledValue = useMemo(
		() =>
			approvedCancellations.reduce((sum, e) => {
				const order = orderByDoNumber[(e.doNumber || "").trim().toLowerCase()];
				return (
					sum + (Number(e.qty) || 0) * (Number(order?.rateOfMaterial) || 0)
				);
			}, 0),
		[approvedCancellations, orderByDoNumber],
	);
	const pendingCancelCount = useMemo(
		() => orderCancelEntries.filter((e) => !e.actual && !e.status).length,
		[orderCancelEntries],
	);

	// Material Return — every request's own Rate Of Material is captured at
	// request time, so its value doesn't need an order cross-reference.
	const materialReturnValue = useMemo(
		() =>
			materialReturnEntries.reduce(
				(sum, e) =>
					sum + (Number(e.qty) || 0) * (Number(e.rateOfMaterial) || 0),
				0,
			),
		[materialReturnEntries],
	);
	const materialReturnInProgressCount = useMemo(
		() => materialReturnEntries.filter((e) => !e.actual4).length,
		[materialReturnEntries],
	);

	const netRealizableValue =
		totalPoValue - cancelledValue - materialReturnValue;
	const kittingCompletionPct = totalOrders
		? Math.round((kittingDoneCount / totalOrders) * 100)
		: 0;

	const recentOrders = useMemo(() => {
		return [...orders]
			.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))
			.slice(0, 12);
	}, [orders]);

	const visibleOrders =
		orderTab === "Pending" ? pendingOrdersList : recentOrders;

	const ordersTableRef = useRef(null);

	useLayoutEffect(() => {
		const container = ordersTableRef.current;
		if (!container) return;

		const table = container.querySelector("table");
		if (!table) return;

		const updateHeight = () => {
			const rows = Array.from(table.querySelectorAll("tbody > tr"));
			if (!rows.length) return;
			const lastRow = rows[Math.min(6, rows.length) - 1];
			const height =
				lastRow.getBoundingClientRect().bottom -
				table.getBoundingClientRect().top;
			container.style.setProperty(
				"max-height",
				`${Math.ceil(height)}px`,
				"important",
			);

			container.style.setProperty("overflow-y", "auto", "important");
		};

		updateHeight();
		const observer = new ResizeObserver(updateHeight);
		observer.observe(table);
		table.querySelectorAll("thead, tbody > tr").forEach((row) => {
			observer.observe(row);
		});
		return () => observer.disconnect();
	}, [orderTab, visibleOrders, loading]);

	const stageBadge = (order) => {
		if (!order.status1)
			return { label: "Awaiting Check PO", cls: "bg-slate-100 text-slate-700" };
		if (order.status1 !== "Approved")
			return {
				label: order.status1,
				cls: "bg-rose-50 text-rose-700 border border-rose-200",
			};
		if (!order.actual2)
			return {
				label: "Accounts Pending",
				cls: "bg-amber-50 text-amber-700 border border-amber-200",
			};
		if (!order.actual3)
			return {
				label: "Delivery Check Pending",
				cls: "bg-blue-50 text-blue-700 border border-blue-200",
			};
		if (!dispatchedDoSet.has((order.doNumber || "").trim().toLowerCase()))
			return {
				label: "Ready To Dispatch",
				cls: "bg-violet-50 text-violet-700 border border-violet-200",
			};
		return {
			label: "Dispatched",
			cls: "bg-emerald-50 text-emerald-700 border border-emerald-200",
		};
	};

	return (
		<div className="h-full overflow-y-auto space-y-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
				<div>
					<h1 className="text-2xl font-bold text-slate-800 m-0 flex items-center gap-2.5">
						<LayoutDashboard className="w-7 h-7 shrink-0 text-indigo-600" aria-hidden="true" />
						Executive Dashboard.
					</h1>
					<p className="text-sm text-slate-500 mt-1">
						Live overview of the Order-to-Collection pipeline
					</p>
				</div>

				<div className="flex items-center gap-3">
					<button
						type="button"
						data-workspace-refresh
						onClick={() => loadData(true)}
						disabled={syncing || loading}
						className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 shadow-2xs transition-colors disabled:opacity-50"
					>
						<RefreshCw
							className={`w-4 h-4 ${syncing ? "animate-spin text-indigo-600" : "text-slate-500"}`}
						/>
						<span>{syncing ? "Refreshing..." : "Refresh"}</span>
					</button>

					<Link
						to="/orders"
						className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 shadow-sm shadow-indigo-200 transition-all"
					>
						<span>Manage All Orders</span>
						<ArrowRight className="w-3.5 h-3.5" />
					</Link>
				</div>
			</div>

			{/* KPI Cards Grid */}
			<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
				<StatCard
					title="Total Orders"
					value={loading ? skeletonValue : totalOrders}
					subtitle="Products received from customers"
					icon={ShoppingCart}
					iconBg="bg-indigo-50 text-indigo-600"
				/>

				<StatCard
					title="Total PO Value"
					value={
						loading ? skeletonValue : `₹${(totalPoValue / 100000).toFixed(2)} L`
					}
					subtitle={`₹${totalPoValue.toLocaleString("en-IN")}`}
					icon={IndianRupee}
					iconBg="bg-emerald-50 text-emerald-600"
				/>

				<StatCard
					title="Today's Sales"
					value={
						loading ? skeletonValue : `₹${todaysSales.toLocaleString("en-IN")}`
					}
					subtitle="Total PO Value received today"
					icon={CalendarDays}
					iconBg="bg-sky-50 text-sky-600"
				/>

				<StatCard
					title="Pending Orders"
					value={loading ? skeletonValue : pendingOrdersCount}
					subtitle="Not yet through Full Kitting"
					icon={Clock}
					iconBg="bg-amber-50 text-amber-600"
				/>

				<StatCard
					title="Full Kitting Done"
					value={loading ? skeletonValue : kittingDoneCount}
					subtitle={`${arrangedCount ? Math.round((kittingDoneCount / arrangedCount) * 100) : 0}% of arranged shipments`}
					icon={PackageCheck}
					iconBg="bg-emerald-50 text-emerald-600"
				/>
			</div>

			{/* Business Health — Cancellations, Returns, Net Value, Completion Rate */}
			<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
				<StatCard
					title="Order Cancellations"
					value={loading ? skeletonValue : approvedCancellations.length}
					subtitle={`₹${cancelledValue.toLocaleString("en-IN")} value${pendingCancelCount ? ` • ${pendingCancelCount} pending approval` : ""}`}
					icon={Ban}
					iconBg="bg-rose-50 text-rose-600"
				/>

				<StatCard
					title="Material Returns"
					value={loading ? skeletonValue : materialReturnEntries.length}
					subtitle={`₹${materialReturnValue.toLocaleString("en-IN")} value${materialReturnInProgressCount ? ` • ${materialReturnInProgressCount} in progress` : ""}`}
					icon={RotateCcw}
					iconBg="bg-orange-50 text-orange-600"
				/>

				<StatCard
					title="Net Realizable Value"
					value={
						loading
							? skeletonValue
							: `₹${(netRealizableValue / 100000).toFixed(2)} L`
					}
					subtitle="PO Value − Cancelled − Returned"
					icon={IndianRupee}
					iconBg="bg-emerald-50 text-emerald-600"
				/>

				<StatCard
					title="Kitting Completion"
					value={loading ? skeletonValue : `${kittingCompletionPct}%`}
					subtitle={`${kittingDoneCount} of ${totalOrders} orders fully closed`}
					icon={Percent}
					iconBg="bg-indigo-50 text-indigo-600"
				/>
			</div>

			{/* Quick Navigation — jump straight into whichever stage needs attention */}
			<section aria-label="Quick Navigation" className="orders-shortcuts">
				<div className="orders-shortcuts__heading">
					<TrendingUp className="w-4 h-4" aria-hidden="true" />
					<h3 className="text-sm font-semibold">Quick Navigation</h3>
				</div>
				<div className="orders-shortcuts__grid">
					{[
						{
							to: "/check-po",
							label: "Check PO",
							desc: `${checkPoPendingCount} pending`,
							count: checkPoPendingCount,
							icon: ClipboardCheck,
							tone: "review",
						},
						{
							to: "/check-for-delivery",
							label: "Check for Delivery",
							desc: "Confirm stock",
							icon: Truck,
							tone: "transport",
						},
						{
							to: "/arrange-logistics",
							label: "Arrange Logistics",
							desc: `${arrangedCount} arranged`,
							count: arrangedCount,
							icon: Boxes,
							tone: "transport",
						},
						{
							to: "/make-invoice",
							label: "Make Invoice",
							desc: `${invoicedCount} invoiced`,
							count: invoicedCount,
							icon: FileText,
							tone: "invoice",
						},
						{
							to: "/full-kitting",
							label: "Full Kitting",
							desc: `${kittingDoneCount} done`,
							count: kittingDoneCount,
							icon: PackageCheck,
						},
						{
							to: "/order-cancel",
							label: "Order Cancel",
							desc: `${pendingCancelCount} pending`,
							count: pendingCancelCount,
							icon: Ban,
							tone: "cancel",
						},
					]
						.filter((item) => hasPagePermission(user, item.label))
						.map((item) => (
							<Link
								key={item.to}
								to={item.to}
								className="orders-shortcut"
								data-tone={item.tone}
								data-positive={(item.count ?? 0) > 0}
							>
								<div className="orders-shortcut__top">
									<span className="orders-shortcut__icon">
										<item.icon className="w-4 h-4" aria-hidden="true" />
									</span>
									<ArrowRight
										className="orders-shortcut__arrow w-3.5 h-3.5"
										aria-hidden="true"
									/>
								</div>
								<strong className="orders-shortcut__title">{item.label}</strong>
								<p className="orders-shortcut__detail">
									{loading && item.count !== undefined
										? skeletonValue
										: item.desc}
								</p>
							</Link>
						))}
				</div>
			</section>

			{/* Sales Trend + Top Parties + Pending Orders */}
			<div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
				{/* Sales Trend Chart */}
				<div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 shadow-2xs">
					<div className="flex items-center justify-between mb-6">
						<div className="flex items-center gap-2">
							<BarChart3 className="w-5 h-5 text-indigo-600" />
							<div>
								<h3 className="text-base font-semibold text-slate-800">
									Sales Trend
								</h3>
								<p className="text-xs text-slate-500 mt-0.5">
									Total PO Value received — last 7 days
								</p>
							</div>
						</div>
					</div>

					<div
						className="flex items-end justify-between gap-2 h-40"
						aria-busy={loading}
					>
						{salesTrend.map((day) => {
							const heightPct = Math.max(
								4,
								Math.round((day.value / maxTrendValue) * 100),
							);
							const isToday = isSameDay(day.date, new Date());
							return (
								<div
									key={day.dateLabel}
									className="flex-1 flex flex-col items-center justify-end h-full gap-2"
								>
									<div
										title={
											loading
												? undefined
												: `₹${day.value.toLocaleString("en-IN")}`
										}
										className={`w-full max-w-10 rounded-t-md transition-all duration-500 ${
											loading
												? "loading-block"
												: isToday
													? "bg-indigo-600"
													: "bg-indigo-200 hover:bg-indigo-300"
										}`}
										style={{
											height: `${loading ? [42, 63, 51, 76, 53, 68, 59][day.date.getDay()] : heightPct}%`,
										}}
									/>
									<span
										className={`text-[10px] font-semibold ${isToday ? "text-indigo-600" : "text-slate-400"}`}
									>
										{day.label}
									</span>
								</div>
							);
						})}
					</div>
				</div>

				{/* Top Parties */}
				<div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
					<div className="flex items-center gap-2 mb-5">
						<Trophy className="w-5 h-5 text-amber-500" />
						<div>
							<h3 className="text-base font-semibold text-slate-800">
								Top Parties
							</h3>
							<p className="text-xs text-slate-500 mt-0.5">
								Ranked by total PO value
							</p>
						</div>
					</div>

					{loading ? (
						<div
							className="space-y-4"
							role="status"
							aria-label="Loading top parties"
						>
							{Array.from({ length: 4 }, (_, index) => (
								<div key={index}>{skeletonValue}</div>
							))}
						</div>
					) : topParties.length === 0 ? (
						<p className="text-xs text-slate-400 text-center py-6">
							No party data yet.
						</p>
					) : (
						<div className="space-y-3.5">
							{topParties.map((party, idx) => {
								const pct = Math.round((party.value / maxPartyValue) * 100);
								return (
									<div key={party.name}>
										<div className="flex items-center justify-between text-xs mb-1">
											<span className="flex items-center gap-1.5 min-w-0 text-slate-700 font-medium">
												<span
													className={`shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${
														idx === 0
															? "bg-amber-100 text-amber-700"
															: "bg-slate-100 text-slate-500"
													}`}
												>
													{idx + 1}
												</span>
												<span className="truncate">{party.name}</span>
											</span>
											<span className="text-slate-500 shrink-0 ml-2">
												₹{(party.value / 100000).toFixed(1)}L
											</span>
										</div>
										<div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
											<div
												className={`h-full rounded-full ${idx === 0 ? "bg-amber-500" : "bg-indigo-400"}`}
												style={{ width: `${pct}%` }}
											/>
										</div>
									</div>
								);
							})}
						</div>
					)}
				</div>
			</div>

			{/* Pending & Recent Orders Tabs */}
			<div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
				{/* Header and Tabs */}
				<div className="px-6 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
					<div>
						<h3 className="text-base font-semibold text-slate-800">
							{orderTab === "Pending" ? "Pending Orders" : "Recent Orders"}
						</h3>

						<p className="text-xs text-slate-500 mt-0.5">
							{orderTab === "Pending"
								? "Oldest orders still awaiting Full Kitting"
								: "Latest orders synchronized from the FMS sheet"}
						</p>
					</div>

					<div className="flex items-center gap-3">
						{orderTab === "Recent" && (
							<Link
								to="/orders"
								className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 whitespace-nowrap"
							>
								View All
								<ArrowRight className="w-3.5 h-3.5" />
							</Link>
						)}
						<div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
							<button
								type="button"
								onClick={() => setOrderTab("Pending")}
								className={`cursor-pointer px-3 py-1.5 rounded-lg transition-all ${
									orderTab === "Pending"
										? "bg-white text-indigo-600 shadow-sm font-bold"
										: "text-slate-600 hover:text-slate-900"
								}`}
							>
								Pending ({loading ? "..." : pendingOrdersCount})
							</button>

							<button
								type="button"
								onClick={() => setOrderTab("Recent")}
								className={`cursor-pointer px-3 py-1.5 rounded-lg transition-all ${
									orderTab === "Recent"
										? "bg-white text-indigo-600 shadow-sm font-bold"
										: "text-slate-600 hover:text-slate-900"
								}`}
							>
								Recent ({loading ? "..." : recentOrders.length})
							</button>
						</div>
					</div>
				</div>

				{/* Orders Table */}
				<div
					key={orderTab}
					ref={ordersTableRef}
					className="min-w-0 overflow-auto px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
				>
					<table className="w-full text-left text-xs text-slate-600 border-collapse [&_td]:px-3 [&_th]:px-3 [&_td]:py-1.5 [&_th]:py-2 [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap [&_td]:align-middle">
						<thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
							<tr>
								<th>DO Number</th>
								<th>Party PO No.</th>
								<th>Party Name</th>
								<th>Product</th>
								<th className="text-right">Qty</th>
								<th className="text-right">Total PO Value</th>
								<th>Stage</th>
							</tr>
						</thead>

						<tbody className="bg-white">
							{loading ? (
								<LoadingRows columns={7} />
							) : visibleOrders.length === 0 ? (
								<tr>
									<td colSpan={7} className="py-8 text-center text-slate-400">
										{orderTab === "Pending"
											? "No pending orders — everything is through Full Kitting."
											: "No orders recorded yet."}
									</td>
								</tr>
							) : (
								visibleOrders.map((order, idx) => {
									const badge = stageBadge(order);

									return (
										<tr
											key={order.rowIndex ?? idx}
											className="odd:bg-white even:bg-[var(--theme-wash,#F4F7FB)] hover:bg-slate-100 transition-colors [&>td]:shadow-[inset_0_-0.5px_0_#DBE2EA]"
										>
											<td className="font-mono font-semibold text-indigo-600">
												{order.doNumber || "—"}
											</td>

											<td className="text-slate-700">
												<div
													className="max-w-[160px] truncate"
													title={order.partyPoNo || "—"}
												>
													{order.partyPoNo || "—"}
												</div>
											</td>

											<td className="font-medium text-slate-800">
												<div
													className="max-w-[220px] truncate"
													title={order.partyNames || "—"}
												>
													{order.partyNames || "—"}
												</div>
											</td>

											<td className="text-slate-600">
												<div
													className="max-w-[200px] truncate"
													title={order.productName || "—"}
												>
													{order.productName || "—"}
												</div>
											</td>

											<td className="text-right text-slate-700">
												{fmtQty(order.quantity)}
											</td>

											<td className="text-right font-semibold text-slate-800">
												₹
												{Number(order.totalPoValue || 0).toLocaleString(
													"en-IN",
												)}
											</td>

											<td>
												<span
													className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full whitespace-nowrap ${badge.cls}`}
												>
													{badge.label}
												</span>
											</td>
										</tr>
									);
								})
							)}
						</tbody>
					</table>
				</div>
			</div>

			{/* Order-to-Collection Pipeline — every stage, full width */}
			<div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs">
				<div className="flex items-center justify-between mb-3">
					<div>
						<h3 className="text-base font-semibold text-slate-800">
							Order-to-Collection Pipeline
						</h3>
						<p className="text-xs text-slate-500 mt-0.5">
							How many orders have reached each stage — click any stage to jump
							straight in
						</p>
					</div>
					<span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
						Live Tracker
					</span>
				</div>

				{/* <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-3"> */}
				<div className="grid grid-cols-2 gap-x-8 gap-y-3">
					{pipeline.map((stage) => {
						const pct = Math.round((stage.count / maxPipelineCount) * 100);

						return (
							<Link
								key={stage.label}
								to={stage.to}
								className="flex items-center gap-3 group min-w-0"
							>
								{/* Label */}
								<div className="flex items-center gap-2 w-[170px] shrink-0">
									<span
										className={`w-2.5 h-2.5 rounded-full shrink-0 ${stage.color}`}
									/>

									<span className="text-xs font-medium text-slate-700 whitespace-nowrap group-hover:text-indigo-600 transition-colors">
										{stage.label}
									</span>
								</div>

								{/* Progress Bar */}
								<div className="flex-1 min-w-0 h-2.5 bg-slate-100 rounded-full overflow-hidden">
									<div
										className={`h-full rounded-full transition-all duration-500 ${stage.color}`}
										style={{ width: `${pct}%` }}
									/>
								</div>

								{/* Count */}
								<span className="w-10 shrink-0 text-right text-xs font-bold text-slate-800 tabular-nums">
									{stage.count}
								</span>
							</Link>
						);
					})}
				</div>

				{/* Quick summary highlights */}
				<div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-5 gap-4 text-center">
					<div className="p-3 rounded-lg bg-slate-50">
						<div className="text-xs text-slate-500 font-medium">
							Avg PO Value
						</div>
						<div className="text-sm font-bold text-slate-800 mt-0.5">
							₹
							{totalOrders
								? Math.round(totalPoValue / totalOrders).toLocaleString("en-IN")
								: 0}
						</div>
					</div>
					<div className="p-3 rounded-lg bg-slate-50">
						<div className="text-xs text-slate-500 font-medium">
							Logistics Arranged
						</div>
						<div className="text-sm font-bold text-orange-600 mt-0.5">
							{arrangedCount} shipments
						</div>
					</div>
					<div className="p-3 rounded-lg bg-slate-50">
						<div className="text-xs text-slate-500 font-medium">Invoiced</div>
						<div className="text-sm font-bold text-teal-600 mt-0.5">
							{invoicedCount} shipments
						</div>
					</div>
					<div className="p-3 rounded-lg bg-slate-50">
						<div className="text-xs text-slate-500 font-medium">Cancelled</div>
						<div className="text-sm font-bold text-rose-600 mt-0.5">
							{approvedCancellations.length} orders
						</div>
					</div>
					<div className="p-3 rounded-lg bg-slate-50">
						<div className="text-xs text-slate-500 font-medium">Returned</div>
						<div className="text-sm font-bold text-orange-600 mt-0.5">
							{materialReturnEntries.length} requests
						</div>
					</div>
				</div>
			</div>

			{/* Recent Orders Preview */}
			<footer className="h-10 shrink-0 select-none border-t border-slate-200 bg-white text-xs text-slate-500 [font-family:Calibri,sans-serif] flex items-center justify-center">
				<span>
				<a
					href="https://github.com/G1thub-05"
					target="_blank"
					rel="noopener noreferrer"
					className="cursor-pointer hover:underline transition-colors"
				>
					© 2026 Mr. Digeshwar. All Rights Reserved.
				</a>
				</span>
			</footer>
		</div>
	);
}
