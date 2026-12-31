import { closeOnBackdropClick } from "../utils/modal";
import { printPoDocument } from "../utils/printDocument";
import { purchaseLogoUrl } from "../utils/branding";
import React, { useState, useMemo } from "react";
import { PaginatedTable } from "../components/PaginatedTable";
import {
	PoRecord,
	IndentRecord,
	DeliveryRecord,
	OrderCancelRecord,
} from "../types";
import { StatusPill } from "../components/StatusPill";
import {
	Pencil,
	Save,
	Trash,
	Eye,
	ShieldCheck,
	Search,
	ShoppingBag,
	Plus,
	Ban,
	AlertCircle,
	Truck,
	X,
	FileText,
	CheckCircle2,
	Clock,
	Sparkles,
	ArrowRight,
	Package,
	TrendingUp,
	Printer,
	Building2,
	Phone,
	Mail,
	MapPin,
	Calendar,
} from "lucide-react";
import {
	formatDateStr,
	formatIndianCurrency,
	formatQuantity,
} from "../utils/slaCalculator";
import { Link } from "react-router-dom";

interface PurchaseOrdersPageProps {
	pos: PoRecord[];
	indents: IndentRecord[];
	deliveries: DeliveryRecord[];
	orderCancels: OrderCancelRecord[];
	searchTerm: string;
	onOpenGeneratePo?: () => void;
	onGeneratePo?: (poData: any) => Promise<void>;
	onRevisePo?: (indentNumber: string, poData: any) => Promise<void>;
	onCancelOrder: (data: { indentNo: string; qty: number }) => Promise<void>;
}

const DEFAULT_TERMS = [
	"Price is FOR Raipur Works Plant",
	"Subject to Raipur (C.G.) Jurisdiction",
	"Payment: 1 Day / As specified in purchase order",
	"Material must strictly conform to agreed technical specifications",
];

const TRANSPORT_TYPE_OPTIONS = ["FOR", "Ex-Factory"];

function numberToWordsINR(num: number): string {
	if (!num || num <= 0) return "ZERO RUPEES ONLY";
	const a = [
		"",
		"ONE",
		"TWO",
		"THREE",
		"FOUR",
		"FIVE",
		"SIX",
		"SEVEN",
		"EIGHT",
		"NINE",
		"TEN",
		"ELEVEN",
		"TWELVE",
		"THIRTEEN",
		"FOURTEEN",
		"FIFTEEN",
		"SIXTEEN",
		"SEVENTEEN",
		"EIGHTEEN",
		"NINETEEN",
	];
	const b = [
		"",
		"",
		"TWENTY",
		"THIRTY",
		"FORTY",
		"FIFTY",
		"SIXTY",
		"SEVENTY",
		"EIGHTY",
		"NINETY",
	];

	function inWords(n: number): string {
		if (n === 0) return "";
		if (n < 20) return a[n] + " ";
		if (n < 100) return b[Math.floor(n / 10)] + " " + a[n % 10] + " ";
		if (n < 1000)
			return a[Math.floor(n / 100)] + " HUNDRED " + inWords(n % 100);
		if (n < 100000)
			return inWords(Math.floor(n / 1000)) + "THOUSAND " + inWords(n % 1000);
		if (n < 10000000)
			return inWords(Math.floor(n / 100000)) + "LAKH " + inWords(n % 100000);
		return inWords(Math.floor(n / 10000000)) + "CRORE " + inWords(n % 10000000);
	}

	const rounded = Math.round(num);
	return (inWords(rounded).trim() + " RUPEES ONLY").replace(/\s+/g, " ");
}

export const PurchaseOrdersPage: React.FC<PurchaseOrdersPageProps> = ({
	pos,
	indents,
	deliveries,
	orderCancels,
	onGeneratePo,
	onRevisePo,
	onCancelOrder,
}) => {
	// Mode: create (Make PO) vs revise (Revise PO)
	const [activeTab, setActiveTab] = useState<"create" | "revise">("create");
	const [selectedPoToRevise, setSelectedPoToRevise] = useState<string>("");

	// Cancel order modal state
	const [selectedPoForCancel, setSelectedPoForCancel] =
		useState<PoRecord | null>(null);
	const [cancelQty, setCancelQty] = useState<string>("");
	const [isCancelling, setIsCancelling] = useState(false);
	const [cancelError, setCancelError] = useState<string | null>(null);

	// Make PO Form State
	const defaultForm = () => ({
		indentNumber: "",
		partyName: "",
		productName: "",
		quantity: "",
		rate: "",
		aluminaPercent: "",
		ironPercent: "",
		leadTimeToLift: "5",
		advanceToBePaid: "no",
		toBePaidAmount: "",
		whenToBePaid: "On Dispatch",
		typeOfDelivery: "FOR",
		notes: "",
		description: "",
		poDate: new Date().toISOString().split("T")[0],
		deliveryDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)
			.toISOString()
			.split("T")[0],
		quotationNumber: "",
		quotationDate: new Date().toISOString().split("T")[0],
		supplierAddress: "",
		supplierGstin: "",
		companyEmail: "",
		paymentTerms: "1 DAY",
		destination: "Works Plant, Akoli, Raipur (C.G.) - 492001",
		terms: [...DEFAULT_TERMS],
	});

	const [formData, setFormData] = useState(defaultForm());
	const [termEditIndex, setTermEditIndex] = useState<number>(-1);
	const [editDestination, setEditDestination] = useState<boolean>(false);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [formError, setFormError] = useState<string | null>(null);
	const [successPoNo, setSuccessPoNo] = useState<string | null>(null);
	const [isPreviewOpen, setIsPreviewOpen] = useState(false);

	// Approved indents eligible for Make PO. Supabase purchase_orders is the
	// source of truth for whether a PO has already been created.
	const approvedIndents = useMemo(() => {
		return indents.filter((i) => {
			const isApproved =
				i.status === "Approved" || (i.approvedQty && i.approvedQty > 0);
			const indentNo = String(i.riIndentNo || "")
				.trim()
				.replace(/^PO-/i, "");
			const poAlreadyCreated = pos.some(
				(po) =>
					String(po.indentNumber || "")
						.trim()
						.replace(/^PO-/i, "") === indentNo,
			);
			return Boolean(isApproved) && !poAlreadyCreated;
		});
	}, [indents, pos]);

	// Handle indent selection in form to auto-populate fields
	const handleIndentSelect = (indentNo: string) => {
		const ind = indents.find((i) => i.riIndentNo === indentNo);
		if (ind) {
			setFormData((prev) => ({
				...prev,
				indentNumber: ind.riIndentNo,
				partyName: ind.vendorName || prev.partyName,
				productName: ind.rawMaterialName || prev.productName,
				quantity: ind.approvedQty
					? String(ind.approvedQty)
					: ind.quantity
						? String(ind.quantity)
						: prev.quantity,
				rate: ind.rate ? String(ind.rate) : prev.rate,
				typeOfDelivery: ind.typeOfDelivery || prev.typeOfDelivery,
			}));
		}
	};

	// Handle PO selection for revising
	const handleSelectPoToRevise = (indentNo: string) => {
		setSelectedPoToRevise(indentNo);
		const po = pos.find((p) => p.indentNumber === indentNo);
		if (!po) return;

		setFormData({
			...defaultForm(),
			indentNumber: po.indentNumber,
			partyName: po.partyName || "",
			productName: po.productName || "",
			quantity: po.quantity ? String(po.quantity) : "",
			rate: po.rate ? String(po.rate) : "",
			aluminaPercent: po.aluminaPercent || "",
			ironPercent: po.ironPercent || "",
			leadTimeToLift: po.leadTimeToLift || "5",
			advanceToBePaid: po.advanceToBePaid || "no",
			toBePaidAmount: po.toBePaidAmount ? String(po.toBePaidAmount) : "",
			whenToBePaid: po.whenToBePaid || "On Dispatch",
			typeOfDelivery: po.typeOfDelivery || "FOR",
			notes: po.notes || "",
			description: po.description || "",
			poDate: po.poDate
				? po.poDate.split("T")[0]
				: new Date().toISOString().split("T")[0],
			deliveryDate: po.deliveryDate
				? po.deliveryDate.split("T")[0]
				: new Date().toISOString().split("T")[0],
			quotationNumber: po.quotationNumber || "",
			quotationDate: po.quotationDate
				? po.quotationDate.split("T")[0]
				: new Date().toISOString().split("T")[0],
			supplierAddress: po.supplierAddress || "",
			supplierGstin: po.supplierGstin || "",
			companyEmail: po.companyEmail || "",
			paymentTerms: po.paymentTerms || "1 DAY",
			destination:
				po.destination || "Works Plant, Akoli, Raipur (C.G.) - 492001",
			terms:
				po.terms && po.terms.length > 0 ? [...po.terms] : [...DEFAULT_TERMS],
		});
		setFormError(null);
	};

	// Calculations for live summary
	const numQty = parseFloat(formData.quantity) || 0;
	const numRate = parseFloat(formData.rate) || 0;
	const lineBaseAmount = numQty * numRate;
	const gstPercent = 18;
	const discountPercent = 0;
	const taxableAmount =
		lineBaseAmount - (lineBaseAmount * discountPercent) / 100;
	const gstAmount = (taxableAmount * gstPercent) / 100;
	const grandTotal = taxableAmount + gstAmount;

	const advanceAmount =
		formData.advanceToBePaid === "yes"
			? parseFloat(formData.toBePaidAmount) || 0
			: 0;
	const balanceOnDelivery = Math.max(0, grandTotal - advanceAmount);

	// Handlers for dynamic terms
	const updateTerm = (index: number, val: string) => {
		setFormData((prev) => ({
			...prev,
			terms: prev.terms.map((t, i) => (i === index ? val : t)),
		}));
	};

	const removeTerm = (index: number) => {
		setFormData((prev) => ({
			...prev,
			terms: prev.terms.filter((_, i) => i !== index),
		}));
	};

	const addTerm = () => {
		if (formData.terms.length >= 10) return;
		setFormData((prev) => ({
			...prev,
			terms: [...prev.terms, "New term & condition"],
		}));
		setTermEditIndex(formData.terms.length);
	};

	const handleResetForm = () => {
		setFormData(defaultForm());
		setFormError(null);
		setSuccessPoNo(null);
		setTermEditIndex(-1);
		setEditDestination(false);
	};

	const handleFormSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (
			!formData.indentNumber ||
			!formData.partyName ||
			!formData.productName
		) {
			setFormError(
				"Please select or enter Indent Number, Vendor Name, and Raw Material Name.",
			);
			return;
		}

		if (numQty <= 0 || numRate <= 0) {
			setFormError("Quantity and Rate must be greater than zero.");
			return;
		}

		if (
			formData.advanceToBePaid === "yes" &&
			(!formData.toBePaidAmount || advanceAmount <= 0)
		) {
			setFormError(
				"Please specify a valid advance amount since Advance To Be Paid is set to Yes.",
			);
			return;
		}

		setIsSubmitting(true);
		setFormError(null);

		const payload = {
			indentNumber: formData.indentNumber,
			partyName: formData.partyName,
			productName: formData.productName,
			quantity: numQty,
			rate: numRate,
			aluminaPercent: parseFloat(formData.aluminaPercent) || 0,
			ironPercent: parseFloat(formData.ironPercent) || 0,
			leadTimeToLift: parseInt(formData.leadTimeToLift) || 5,
			advanceToBePaid: advanceAmount,
			whenToBePaid:
				formData.advanceToBePaid === "yes"
					? formData.whenToBePaid || "On Dispatch"
					: "Against Delivery",
			typeOfDelivery: formData.typeOfDelivery,
			notes: formData.notes || formData.description,
		};

		try {
			if (activeTab === "revise") {
				if (onRevisePo) {
					await onRevisePo(formData.indentNumber, payload);
				} else if (onGeneratePo) {
					await onGeneratePo(payload);
				}
				setSuccessPoNo(`PO-${formData.indentNumber} (Revised)`);
			} else {
				if (onGeneratePo) {
					await onGeneratePo(payload);
				}
				setSuccessPoNo(`PO-${formData.indentNumber}`);
				setFormData(defaultForm());
			}
		} catch (err: any) {
			setFormError(err.message || "Failed to process Purchase Order.");
		} finally {
			setIsSubmitting(false);
		}
	};

	// Compute live lifted and cancel quantities from sheets
	const computedPos = pos.map((po) => {
		const linkedDeliveries = deliveries.filter(
			(d) =>
				d.poNumber === `PO-${po.indentNumber}` ||
				d.poNumber === po.indentNumber,
		);
		const computedTotalLifted = linkedDeliveries.reduce(
			(sum, d) => sum + d.qty,
			0,
		);

		const linkedCancels = orderCancels.filter(
			(c) => c.indentNo === po.indentNumber,
		);
		const computedCancelQty = linkedCancels.reduce((sum, c) => sum + c.qty, 0);

		const computedPending = Math.max(
			0,
			po.quantity -
				(po.totalLifted || computedTotalLifted) -
				(po.orderCancelQty || computedCancelQty),
		);

		let status = po.status;
		if (computedPending <= 0 && po.quantity > 0) {
			status = "Completed";
		} else if (computedTotalLifted > 0) {
			status = "Partially Lifted";
		}

		return {
			...po,
			computedTotalLifted: po.totalLifted || computedTotalLifted,
			computedCancelQty: po.orderCancelQty || computedCancelQty,
			computedPending,
			computedStatus: status,
		};
	});

	const handleCancelSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!selectedPoForCancel) return;

		const q = parseFloat(cancelQty);
		if (isNaN(q) || q <= 0) {
			setCancelError("Please enter a valid cancellation quantity.");
			return;
		}

		setIsCancelling(true);
		setCancelError(null);

		try {
			await onCancelOrder({
				indentNo: selectedPoForCancel.indentNumber,
				qty: q,
			});
			setSelectedPoForCancel(null);
		} catch (err: any) {
			setCancelError(err.message || "Failed to cancel order.");
		} finally {
			setIsCancelling(false);
		}
	};

	return (
		<div data-workspace-tab={activeTab} className="min-h-full w-full bg-slate-50 p-3 sm:p-4 space-y-3 font-[Calibri,Arial,sans-serif]">
			{/* Success Notification Banner */}
			{successPoNo && (
				<div className="max-w-6xl mx-auto bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-3 animate-in fade-in">
					<div className="flex items-center gap-2.5">
						<CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
						<span className="text-xs sm:text-sm text-emerald-900 font-medium">
							Purchase Order <strong>{successPoNo}</strong>{" "}
							{activeTab === "revise" ? "revised & updated" : "generated"}{" "}
							successfully!
						</span>
					</div>
					<div className="flex items-center gap-2">
						<button
							onClick={() => setIsPreviewOpen(true)}
							className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer"
						>
							<Eye className="w-3.5 h-3.5" />
							<span>Preview Document</span>
							<ArrowRight className="w-3 h-3" />
						</button>
						<Link
							to="/po-history"
							className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 font-semibold text-xs rounded-lg transition-colors"
						>
							<Clock className="w-3.5 h-3.5" />
							<span>View in PO History</span>
						</Link>
						<button
							onClick={() => setSuccessPoNo(null)}
							className="text-emerald-600 hover:text-emerald-800 text-xs px-2 font-bold cursor-pointer"
						>
							×
						</button>
					</div>
				</div>
			)}

			{/* Main Content Area */}
			<div className="max-w-[1600px] mx-auto w-full">
				{/* Navigation Tabs (Create PO vs Revise PO) */}
				<div className="bg-slate-100 p-1 rounded-lg border border-slate-200 w-fit mb-3 flex items-center justify-start gap-1">
					<button
						type="button"
						onClick={() => {
							setActiveTab("create");
							setSuccessPoNo(null);
							setFormData(defaultForm());
						}}
						className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-bold rounded-lg transition-all cursor-pointer ${
							activeTab === "create"
								? "bg-white text-slate-900 shadow-sm"
								: "text-slate-600 hover:text-slate-900"
						}`}
					>
						<Plus className="w-3.5 h-3.5" />
						<span>Create PO</span>
					</button>
					<button
						type="button"
						onClick={() => {
							setActiveTab("revise");
							setSuccessPoNo(null);
							setFormData(defaultForm());
						}}
						className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-bold rounded-lg transition-all cursor-pointer ${
							activeTab === "revise"
								? "bg-white text-slate-900 shadow-sm"
								: "text-slate-600 hover:text-slate-900"
						}`}
					>
						<Pencil className="w-3.5 h-3.5" />
						<span>Revise PO</span>
						{pos.length > 0 ? (
							<span
								className={`text-xs ${
									activeTab === "revise"
										? "bg-amber-100 text-amber-800 font-bold"
										: "bg-slate-300 text-slate-700"
								}`}
							>
								({pos.length})
							</span>
						) : null}
					</button>
				</div>

				{/* PO Form (Used for both Create and Revise) */}
				<form
					onSubmit={handleFormSubmit}
					className="@container flex flex-col items-center w-full"
				>
					<div className="w-full p-3 sm:p-4 space-y-3 bg-white rounded-xl shadow-2xs border border-slate-200">
						{formError && (
							<div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
								<AlertCircle className="w-4 h-4 shrink-0" />
								<span>{formError}</span>
							</div>
						)}

						{/* In Revise Mode: Prominent PO Selection Banner */}
						{activeTab === "revise" && (
							<div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-lg space-y-1.5">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<label className="text-xs font-bold text-amber-950 uppercase tracking-wide flex items-center gap-1.5">
										<Pencil className="w-4 h-4 text-amber-700" />
										<span>Select Purchase Order to Revise</span>
									</label>
									<span className="text-[11px] text-amber-700 font-medium">
										{pos.length} contracts available
									</span>
								</div>
								<select
									value={formData.indentNumber}
									onChange={(e) => handleSelectPoToRevise(e.target.value)}
									className="w-full h-9 px-3 bg-white border border-amber-200 rounded-lg text-xs sm:text-sm font-semibold text-slate-800 shadow-2xs focus:ring-2 focus:ring-amber-500 focus:outline-none cursor-pointer"
								>
									<option value="">
										-- Choose a Purchase Order to Revise ({pos.length}{" "}
										contracts) --
									</option>
									{pos.map((p) => (
										<option key={p.indentNumber} value={p.indentNumber}>
											PO-{p.indentNumber} • {p.partyName} • {p.productName} (
											{formatQuantity(p.quantity)} MT @{" "}
											{formatIndianCurrency(p.rate)})
										</option>
									))}
								</select>
								{formData.indentNumber && (
									<p className="text-[11px] text-emerald-700 font-medium pt-0.5">
										✓ Loaded PO-{formData.indentNumber}. You can now modify any
										fields below and click &quot;Update &amp; Revise PO&quot;.
									</p>
								)}
							</div>
						)}

						{/* Company Branding Letterhead Banner */}
						<div className="flex flex-col sm:flex-row items-center justify-center gap-4 py-2 px-4 rounded-lg bg-slate-50/60 border border-slate-100">
							<div className="w-14 h-14 rounded-2xl bg-white border border-slate-200 flex items-center justify-center p-2 shadow-sm shrink-0">
								<img
									src={purchaseLogoUrl}
									alt="Refrasynth Minerals & Chemicals Logo"
									className="w-full h-full object-contain"
								/>
							</div>
							<div className="text-center sm:text-left">
								<h1 className="text-xl sm:text-2xl font-black tracking-tight uppercase text-indigo-900">
									REFRASYNTH MINERALS & CHEMICALS
								</h1>
								<p className="text-xs font-medium text-slate-500">
									Industrial Area, Phase-II, Akoli Road, Raipur, Chhattisgarh -
									492001
								</p>
								<p className="text-xs font-semibold text-indigo-700/90 mt-0.5">
									Phone No: +91 7223844007 | Email: info@refrasynth.com | GSTIN:
									22AABCR1234F1Z5
								</p>
							</div>
						</div>

						<hr className="border-slate-200" />
						<div className="flex items-center justify-between">
							<h2 className="text-base sm:text-lg font-bold text-center text-slate-800 tracking-wide uppercase mx-auto">
								Purchase Order
							</h2>
						</div>
						<hr className="border-slate-200" />

						{/* PO Meta Fields Grid */}
						<div className="grid grid-cols-1 @min-[30rem]:grid-cols-2 @min-[52rem]:grid-cols-4 gap-3 text-slate-700 text-xs sm:text-sm">
							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									PO Number
								</label>
								<input
									className="w-full h-9 px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-indigo-700 font-mono font-bold text-xs sm:text-sm cursor-not-allowed"
									value={
										formData.indentNumber
											? `PO-${formData.indentNumber}`
											: "PO-Auto"
									}
									readOnly
								/>
								<p className="text-[10px] text-slate-400 italic mt-1">
									*Final PO number will be assigned on save
								</p>
							</div>

							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									PO Date
								</label>
								<input
									type="date"
									className="w-full h-9 px-3 py-2 bg-slate-50/70 border border-slate-200 rounded-lg text-slate-800 text-xs sm:text-sm font-medium focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
									value={formData.poDate}
									onChange={(e) =>
										setFormData({ ...formData, poDate: e.target.value })
									}
								/>
							</div>
							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									Indent Ref <span className="text-rose-500">*</span>
								</label>
								<select
									value={formData.indentNumber}
									onChange={(e) => handleIndentSelect(e.target.value)}
									className="w-full h-9 px-3 py-2 bg-slate-50/70 border border-slate-200 rounded-lg text-slate-800 text-xs sm:text-sm font-medium focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all cursor-pointer"
								>
									<option value="">-- Choose Approved Indent --</option>
									{approvedIndents.map((ind) => (
										<option key={ind.riIndentNo} value={ind.riIndentNo}>
											{ind.riIndentNo} — {ind.rawMaterialName} •{" "}
											{ind.vendorName} (
											{formatQuantity(ind.approvedQty || ind.quantity)} MT)
										</option>
									))}
									{formData.indentNumber &&
										!approvedIndents.some(
											(ind) => ind.riIndentNo === formData.indentNumber,
										) && (
											<option value={formData.indentNumber}>
												{formData.indentNumber}
											</option>
										)}
								</select>
							</div>

							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									Supplier / Vendor Name{" "}
									<span className="text-rose-500">*</span>
								</label>
								<input
									type="text"
									required
									placeholder="Vendor / Party Name"
									value={formData.partyName}
									onChange={(e) =>
										setFormData({ ...formData, partyName: e.target.value })
									}
									className="w-full h-9 px-3 py-2 bg-slate-50/70 border border-slate-200 rounded-lg text-slate-800 text-xs sm:text-sm font-semibold focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
								/>
							</div>
							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									Quotation Number
								</label>
								<input
									type="text"
									placeholder="QT-2026-882"
									value={formData.quotationNumber}
									onChange={(e) =>
										setFormData({
											...formData,
											quotationNumber: e.target.value,
										})
									}
									className="w-full h-9 px-3 py-2 bg-slate-50/70 border border-slate-200 rounded-lg text-slate-800 text-xs sm:text-sm font-medium focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
								/>
							</div>

							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									Quotation Date
								</label>
								<input
									type="date"
									value={formData.quotationDate}
									onChange={(e) =>
										setFormData({ ...formData, quotationDate: e.target.value })
									}
									className="w-full h-9 px-3 py-2 bg-slate-50/70 border border-slate-200 rounded-lg text-slate-800 text-xs sm:text-sm font-medium focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
								/>
							</div>

							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									Supplier Address
								</label>
								<input
									type="text"
									placeholder="Plot 12, Industrial Area, Katni"
									value={formData.supplierAddress}
									onChange={(e) =>
										setFormData({
											...formData,
											supplierAddress: e.target.value,
										})
									}
									className="w-full h-9 px-3 py-2 bg-slate-50/70 border border-slate-200 rounded-lg text-slate-800 text-xs sm:text-sm font-medium focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
								/>
							</div>

							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									Supplier GSTIN
								</label>
								<input
									type="text"
									placeholder="23AAECB4821D1ZO"
									value={formData.supplierGstin}
									onChange={(e) =>
										setFormData({ ...formData, supplierGstin: e.target.value })
									}
									className="w-full h-9 px-3 py-2 bg-slate-50/70 border border-slate-200 rounded-lg text-slate-800 text-xs sm:text-sm font-mono font-medium focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
								/>
							</div>

							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									Company Email
								</label>
								<input
									type="email"
									placeholder="sales@vendor.com"
									value={formData.companyEmail}
									onChange={(e) =>
										setFormData({ ...formData, companyEmail: e.target.value })
									}
									className="w-full h-9 px-3 py-2 bg-slate-50/70 border border-slate-200 rounded-lg text-slate-800 text-xs sm:text-sm font-medium focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
								/>
							</div>

							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									Delivery Date
								</label>

								<input
									type="date"
									value={formData.deliveryDate}
									onChange={(e) =>
										setFormData({ ...formData, deliveryDate: e.target.value })
									}
									className="w-full min-w-0 h-9 px-2.5 py-2 bg-slate-50/70 border border-slate-200 rounded-lg text-slate-800 text-xs font-medium focus:bg-white focus:ring-2 focus:ring-indigo-500 transition-all"
								/>
							</div>
							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									Lead Time (Days)
								</label>
								<input
									type="number"
									placeholder="Lead Days"
									value={formData.leadTimeToLift}
									onChange={(e) =>
										setFormData({ ...formData, leadTimeToLift: e.target.value })
									}
									className="w-full h-9 px-2.5 py-2 bg-slate-50/70 border border-slate-200 rounded-lg text-slate-800 text-xs font-mono font-bold focus:bg-white focus:ring-2 focus:ring-indigo-500 transition-all"
								/>
							</div>

							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									Payment Terms
								</label>
								<input
									type="text"
									placeholder="1 DAY / On Dispatch"
									value={formData.paymentTerms}
									onChange={(e) =>
										setFormData({ ...formData, paymentTerms: e.target.value })
									}
									className="w-full h-9 px-3 py-2 bg-slate-50/70 border border-slate-200 rounded-lg text-slate-800 text-xs sm:text-sm font-medium focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
								/>
							</div>

							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									Transport Type <span className="text-rose-500">*</span>
								</label>
								<select
									value={formData.typeOfDelivery}
									onChange={(e) =>
										setFormData({ ...formData, typeOfDelivery: e.target.value })
									}
									className="w-full h-9 px-3 py-2 bg-slate-50/70 border border-slate-200 rounded-lg text-slate-800 text-xs sm:text-sm font-medium focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all cursor-pointer"
								>
									{TRANSPORT_TYPE_OPTIONS.map((opt) => (
										<option key={opt} value={opt}>
											{opt}
										</option>
									))}
								</select>
							</div>

							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									Advance To Be Paid?
								</label>
								<select
									value={formData.advanceToBePaid}
									onChange={(e) =>
										setFormData({
											...formData,
											advanceToBePaid: e.target.value,
										})
									}
									className="w-full h-9 px-3 py-2 bg-slate-50/70 border border-slate-200 rounded-lg text-slate-800 text-xs sm:text-sm font-medium focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all cursor-pointer"
								>
									<option value="no">No</option>
									<option value="yes">Yes</option>
								</select>
							</div>

							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									Advance Amount (₹)
								</label>
								<input
									type="number"
									step="0.01"
									disabled={formData.advanceToBePaid !== "yes"}
									placeholder="50000"
									value={formData.toBePaidAmount}
									onChange={(e) =>
										setFormData({ ...formData, toBePaidAmount: e.target.value })
									}
									className={`w-full h-9 px-3 py-2 border border-slate-200 rounded-lg text-slate-900 text-xs sm:text-sm font-mono font-bold transition-all ${
										formData.advanceToBePaid === "yes"
											? "bg-slate-50/70 focus:bg-white focus:ring-2 focus:ring-indigo-500"
											: "bg-slate-100/80 cursor-not-allowed text-slate-400"
									}`}
								/>
							</div>

							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									Advance Payment Stage / Date
								</label>
								<input
									type="text"
									disabled={formData.advanceToBePaid !== "yes"}
									placeholder="On Dispatch / Against Bilty"
									value={formData.whenToBePaid}
									onChange={(e) =>
										setFormData({ ...formData, whenToBePaid: e.target.value })
									}
									className={`w-full h-9 px-3 py-2 border border-slate-200 rounded-lg text-slate-800 text-xs sm:text-sm font-medium transition-all ${
										formData.advanceToBePaid === "yes"
											? "bg-slate-50/70 focus:bg-white focus:ring-2 focus:ring-indigo-500"
											: "bg-slate-100/80 cursor-not-allowed text-slate-400"
									}`}
								/>
							</div>
						</div>

						<hr className="border-slate-200" />

						{/* 3 Commercial Details Cards Grid */}
						<div className="grid gap-3 @min-[34rem]:grid-cols-3">
							{/* Card 1: Our Commercial Details */}
							<div className="border border-slate-200 rounded-lg overflow-hidden shadow-2xs bg-white">
								<div className="px-4 py-2.5 bg-slate-100/80 border-b border-slate-200 font-bold text-xs uppercase tracking-wider text-slate-700 text-center">
									Our Commercial Details
								</div>
								<div className="p-3 text-xs space-y-1.5 text-slate-600">
									<p className="flex items-center justify-between">
										<span className="font-semibold text-slate-800">GSTIN:</span>
										<span className="font-mono text-slate-700">
											22AABCR1234F1Z5
										</span>
									</p>
									<p className="flex items-center justify-between">
										<span className="font-semibold text-slate-800">
											PAN No:
										</span>
										<span className="font-mono text-slate-700">AABCR1234F</span>
									</p>
									<p className="flex items-center justify-between">
										<span className="font-semibold text-slate-800">
											Jurisdiction:
										</span>
										<span>Raipur, Chhattisgarh</span>
									</p>
								</div>
							</div>

							{/* Card 2: Billing Address */}
							<div className="border border-slate-200 rounded-lg overflow-hidden shadow-2xs bg-white">
								<div className="px-4 py-2.5 bg-slate-100/80 border-b border-slate-200 font-bold text-xs uppercase tracking-wider text-slate-700 text-center">
									Billing Address
								</div>
								<div className="p-3 text-xs text-slate-600 leading-relaxed">
									<p className="font-semibold text-slate-900 mb-0.5">
										Refrasynth Minerals & Chemicals
									</p>
									Industrial Area, Phase-II, Akoli Road, Raipur, Chhattisgarh -
									492001
								</div>
							</div>

							{/* Card 3: Destination Address */}
							<div className="border border-slate-200 rounded-lg overflow-hidden shadow-2xs bg-white">
								<div className="px-4 py-2 bg-slate-100/80 border-b border-slate-200 font-bold text-xs uppercase tracking-wider text-slate-700 flex items-center justify-between">
									<span>Destination Address</span>
									<button
										type="button"
										onClick={() => setEditDestination((prev) => !prev)}
										className="w-7 h-7 inline-flex items-center justify-center rounded hover:bg-slate-200 text-slate-600 cursor-pointer transition-colors"
										title={
											editDestination ? "Save Destination" : "Edit Destination"
										}
									>
										{editDestination ? (
											<Save size={15} className="text-emerald-600" />
										) : (
											<Pencil size={15} className="text-slate-600" />
										)}
									</button>
								</div>
								<div className="p-3 text-xs text-slate-600">
									{editDestination ? (
										<div className="flex items-center gap-2">
											<input
												value={formData.destination}
												onChange={(e) =>
													setFormData({
														...formData,
														destination: e.target.value,
													})
												}
												className="w-full text-xs h-8 px-2 bg-slate-50 border border-slate-300 rounded focus:bg-white focus:ring-1 focus:ring-indigo-500"
												placeholder="Enter destination delivery address"
											/>
											<button
												type="button"
												onClick={() =>
													setFormData({ ...formData, destination: "" })
												}
												className="p-1 hover:bg-rose-50 text-rose-500 rounded cursor-pointer"
											>
												<Trash size={14} />
											</button>
										</div>
									) : (
										<p className="leading-relaxed">
											{formData.destination || "Destination not set"}
										</p>
									)}
								</div>
							</div>
						</div>

						<hr className="border-slate-200" />

						{/* Description and PO Notes Textareas */}
						<div className="grid grid-cols-1 gap-3 @min-[34rem]:grid-cols-3">
							<div>
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									Description
								</label>
								<textarea
									rows={2}
									placeholder="Enter message or consignment details"
									value={formData.description}
									onChange={(e) =>
										setFormData({ ...formData, description: e.target.value })
									}
									className="w-full px-3 py-2 bg-slate-50/70 border border-slate-200 rounded-lg text-slate-800 text-xs sm:text-sm focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all resize-y"
								/>
							</div>

							<div className="@min-[34rem]:col-span-2">
								<label className="block mb-1.5 font-bold text-slate-700 text-xs uppercase tracking-wider">
									PO Notes / Quality Remarks
								</label>
								<textarea
									rows={2}
									placeholder="Describe goods / remarks / specifications"
									value={formData.notes}
									onChange={(e) =>
										setFormData({ ...formData, notes: e.target.value })
									}
									className="w-full px-3 py-2 bg-slate-50/70 border border-slate-200 rounded-lg text-slate-800 text-xs sm:text-sm focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all resize-y"
								/>
							</div>
						</div>

						<hr className="border-slate-200" />

						{/* Indent / Line Items Table with Sticky Header & Live Math */}
						<div className="space-y-3">
							<div className="flex items-center justify-between">
								<h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
									Purchase Order Line Items
								</h3>
								<span className="text-[11px] font-mono text-slate-400">
									1 Line Item Configured
								</span>
							</div>

							<div className="min-w-full w-full overflow-x-auto overflow-y-auto max-h-[55vh] rounded-xl border border-slate-200 shadow-2xs">
								<PaginatedTable
									paginationKey={JSON.stringify([
										activeTab,
										formData.indentNumber,
									])}
									className="w-full text-xs sm:text-sm border-collapse text-left"
								>
									<thead className="sticky top-0 z-20 bg-slate-100 border-b border-slate-300 shadow-xs">
										<tr className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
											<th className="px-3 py-2.5 text-center">S/N</th>
											<th className="px-3 py-2.5">Internal Code</th>
											<th className="px-3 py-2.5">Product</th>
											<th className="px-3 py-2.5">Description / Specs</th>
											<th className="px-3 py-2.5 text-center">Qty</th>
											<th className="px-3 py-2.5 text-center">Unit</th>
											<th className="px-3 py-2.5 text-center">Rate (₹)</th>
											<th className="px-3 py-2.5 text-center">GST (%)</th>
											<th className="px-3 py-2.5 text-center">Discount (%)</th>
											<th className="px-3 py-2.5 text-right">Amount (₹)</th>
											<th className="px-3 py-2.5 text-center">Action</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-slate-100 bg-white">
										<tr className="hover:bg-slate-50/80 transition-colors">
											<td className="px-3 py-3 text-center font-mono text-slate-400">
												1
											</td>
											<td className="px-3 py-3 font-mono font-bold text-indigo-700">
												{formData.indentNumber || "N/A"}
											</td>
											<td className="px-3 py-3">
												<input
													type="text"
													required
													placeholder="Product Name"
													value={formData.productName}
													onChange={(e) =>
														setFormData({
															...formData,
															productName: e.target.value,
														})
													}
													className="w-36 sm:w-44 px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs font-semibold focus:bg-white focus:ring-1 focus:ring-indigo-500"
												/>
											</td>
											<td className="px-3 py-3">
												<div className="flex items-center gap-1.5">
													<input
														type="number"
														step="0.1"
														placeholder="Al₂O₃ %"
														title="Alumina Percent"
														value={formData.aluminaPercent}
														onChange={(e) =>
															setFormData({
																...formData,
																aluminaPercent: e.target.value,
															})
														}
														className="w-16 px-1.5 py-1 bg-slate-50 border border-slate-200 rounded text-xs font-mono"
													/>
													<input
														type="number"
														step="0.1"
														placeholder="Fe₂O₃ %"
														title="Iron Percent"
														value={formData.ironPercent}
														onChange={(e) =>
															setFormData({
																...formData,
																ironPercent: e.target.value,
															})
														}
														className="w-16 px-1.5 py-1 bg-slate-50 border border-slate-200 rounded text-xs font-mono"
													/>
												</div>
											</td>
											<td className="px-3 py-3 text-center">
												<input
													type="number"
													step="0.01"
													required
													value={formData.quantity}
													onChange={(e) =>
														setFormData({
															...formData,
															quantity: e.target.value,
														})
													}
													className="w-20 text-center px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs font-mono font-bold focus:bg-white focus:ring-1 focus:ring-indigo-500"
													placeholder="50"
												/>
											</td>
											<td className="px-3 py-3 text-center">
												<span className="inline-block w-14 py-1 text-center bg-slate-100 border border-slate-200 rounded text-xs font-bold text-slate-700">
													MT
												</span>
											</td>
											<td className="px-3 py-3 text-center">
												<input
													type="number"
													step="0.01"
													required
													value={formData.rate}
													onChange={(e) =>
														setFormData({ ...formData, rate: e.target.value })
													}
													className="w-24 text-center px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs font-mono font-bold focus:bg-white focus:ring-1 focus:ring-indigo-500"
													placeholder="28500"
												/>
											</td>
											<td className="px-3 py-3 text-center">
												<span className="inline-block w-14 py-1 text-center bg-slate-100 border border-slate-200 rounded text-xs font-mono text-slate-700">
													18%
												</span>
											</td>
											<td className="px-3 py-3 text-center">
												<span className="inline-block w-14 py-1 text-center bg-slate-100 border border-slate-200 rounded text-xs font-mono text-slate-700">
													0%
												</span>
											</td>
											<td className="px-3 py-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
												{formatIndianCurrency(grandTotal)}
											</td>
											<td className="px-3 py-3 text-center">
												<button
													type="button"
													onClick={() =>
														setFormData({
															...formData,
															quantity: "",
															rate: "",
															aluminaPercent: "",
															ironPercent: "",
														})
													}
													className="w-7 h-7 inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
													title="Clear line values"
												>
													<Trash size={14} />
												</button>
											</td>
										</tr>
									</tbody>
								</PaginatedTable>
							</div>
						</div>
						<hr className="border-slate-200" />

						{/* Terms & Conditions Section matching reference */}
						<div className="grid grid-cols-1 @min-[52rem]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
							<section className="h-[168px] min-w-0 flex flex-col gap-1 rounded-md border border-slate-200 p-2 bg-white">
								<div className="flex items-center justify-between shrink-0">
									<p className="text-xs font-bold uppercase tracking-wider text-slate-700">
										Terms and Conditions
									</p>
									<span className="text-[11px] text-slate-400">
										{formData.terms.length} of 10 Terms Active
									</span>
								</div>

								<div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden divide-y divide-slate-100 border-y border-slate-100">
									{formData.terms.map((term, index) => {
										const isWritable = termEditIndex === index;
										return (
											<div
												key={index}
												className="flex items-center gap-2 min-w-0 !h-[22px] !min-h-0 shrink-0 hover:bg-slate-50"
											>
												<span className="w-6 text-center font-mono text-xs font-bold text-slate-400 shrink-0">
													{index + 1}.
												</span>
												{isWritable ? (
													<input
														autoFocus
														title={term}
														style={{
															border: 0,
															borderRadius: 0,
															boxShadow: "none",
															background: "transparent",
															padding: 0,
															height: "20px",
															minHeight: 0,
															outline: "none",
														}}
														className="flex-1 min-w-0 text-xs text-slate-800 border-b-0"
														value={term}
														onChange={(e) => updateTerm(index, e.target.value)}
														onKeyDown={(e) => {
															if (e.key === "Enter") {
																e.preventDefault();
																setTermEditIndex(-1);
															}
														}}
													/>
												) : (
													<span
														title={term}
														className="flex-1 min-w-0 truncate whitespace-nowrap text-xs text-slate-700"
													>
														{term}
													</span>
												)}
												<button
													type="button"
													onClick={() => {
														if (isWritable) setTermEditIndex(-1);
														else setTermEditIndex(index);
													}}
													className="!p-0.5 !min-h-0 !h-5 !w-5 !border-0 !shadow-none !bg-transparent text-slate-500 hover:text-indigo-600 rounded hover:bg-slate-100 cursor-pointer transition-colors"
													title={isWritable ? "Save Term" : "Edit Term"}
												>
													{isWritable ? (
														<Save size={13} className="text-emerald-600" />
													) : (
														<Pencil size={13} />
													)}
												</button>
												<button
													type="button"
													onClick={() => removeTerm(index)}
													className="!p-0.5 !min-h-0 !h-5 !w-5 !border-0 !shadow-none !bg-transparent text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50 cursor-pointer transition-colors"
													title="Delete Term"
												>
													<Trash size={13} />
												</button>
											</div>
										);
									})}
								</div>

								<div className="flex justify-end shrink-0">
									<button
										type="button"
										onClick={addTerm}
										disabled={formData.terms.length >= 10}
										className="inline-flex items-center gap-1 !px-1 !py-0 !h-5 !min-h-0 !border-0 !shadow-none !bg-transparent text-indigo-700 font-semibold text-xs cursor-pointer disabled:opacity-40"
									>
										<Plus size={14} />
										<span>Add Term</span>
									</button>
								</div>
							</section>
							<section className="h-[168px] min-w-0 flex flex-col gap-0 rounded-md border border-slate-200 overflow-hidden bg-white text-xs">
								<h3 className="px-2 py-1.5 font-bold uppercase tracking-wider text-slate-700">
									Amount Summary
								</h3>
								<div className="flex-1 min-h-0 flex flex-col justify-between gap-0 border-t border-slate-100 tabular-nums">
									<div className="flex items-center justify-between gap-2 px-2 py-0.5 text-slate-600">
										<span>Total (Taxable)</span>
										<strong className="text-slate-800 whitespace-nowrap">
											{formatIndianCurrency(taxableAmount)}
										</strong>
									</div>
									<div className="flex items-center justify-between gap-2 px-2 py-0.5 text-slate-600">
										<span>GST Amount (18%)</span>
										<strong className="text-slate-800 whitespace-nowrap">
											{formatIndianCurrency(gstAmount)}
										</strong>
									</div>
									<div className="flex items-center justify-between gap-x-2 w-full rounded-none bg-indigo-50 px-2 py-1.5 text-indigo-800">
										<span className="font-bold">Grand Total</span>
										<strong className="text-sm tabular-nums">
											{formatIndianCurrency(grandTotal)}
										</strong>
									</div>
									<div className="flex items-center justify-between gap-2 px-2 py-0.5 text-slate-600">
										<span>Advance Payment</span>
										<strong className="text-slate-800 whitespace-nowrap">
											{formatIndianCurrency(advanceAmount)}
										</strong>
									</div>
									<div className="flex items-center justify-between gap-2 px-2 py-0.5 text-slate-600 border-t border-slate-100 pt-1">
										<span>Balance on Delivery</span>
										<strong className="text-emerald-700">
											{formatIndianCurrency(balanceOnDelivery)}
										</strong>
									</div>
								</div>
							</section>
						</div>
					</div>

					{/* Bottom 3-Button Action Grid matching the user's reference */}
					<div className="grid w-full max-w-[1600px] grid-cols-1 sm:grid-cols-3 gap-3 p-2.5 my-3 rounded-xl shadow-sm bg-white border border-slate-200">
						<button
							type="button"
							onClick={handleResetForm}
							className="w-full py-2.5 px-4 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs sm:text-sm cursor-pointer transition-colors"
						>
							Reset
						</button>
						<button
							type="button"
							onClick={() => setIsPreviewOpen(true)}
							disabled={!formData.partyName || numQty <= 0}
							className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs sm:text-sm border border-slate-300 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
						>
							<Eye size={18} className="text-slate-700" />
							<span>Preview PO</span>
						</button>
						<button
							type="submit"
							disabled={
								isSubmitting ||
								(activeTab === "revise" && !formData.indentNumber)
							}
							className={`w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-white font-bold text-xs sm:text-sm shadow-sm transition-all cursor-pointer disabled:opacity-50 ${
								activeTab === "revise"
									? "bg-amber-600 hover:bg-amber-700"
									: "bg-indigo-600 hover:bg-indigo-700"
							}`}
						>
							{activeTab === "revise" ? (
								<>
									<Save size={18} />
									<span>
										{isSubmitting
											? "Updating & Revising PO..."
											: "Update & Revise PO"}
									</span>
								</>
							) : (
								<>
									<Plus size={18} />
									<span>
										{isSubmitting ? "Saving PO..." : "Save And Send PO"}
									</span>
								</>
							)}
						</button>
					</div>
				</form>
			</div>

			{/* Modal for Short-Closing / Cancelling Remaining Balance */}
			{selectedPoForCancel && (
				<div
					onClick={(event) =>
						closeOnBackdropClick(event, () => setSelectedPoForCancel(null))
					}
					className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
				>
					<div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95">
						<div className="flex items-center justify-between p-4 border-b border-slate-100 bg-rose-50/50">
							<div className="flex items-center gap-2 text-rose-700">
								<Ban className="w-5 h-5" />
								<h3 className="font-bold text-sm">
									Cancel / Short-Close PO Balance
								</h3>
							</div>
							<button
								onClick={() => setSelectedPoForCancel(null)}
								className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
							>
								<X className="w-4 h-4" />
							</button>
						</div>

						<form onSubmit={handleCancelSubmit} className="p-5 space-y-4">
							{cancelError && (
								<div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-center gap-2 text-rose-700 text-xs">
									<AlertCircle className="w-4 h-4 shrink-0" />
									<span>{cancelError}</span>
								</div>
							)}

							<div className="bg-slate-50 p-3 rounded-lg border border-slate-100 text-xs space-y-1.5">
								<div className="flex justify-between">
									<span className="text-slate-500 font-medium">
										Contract Ref:
									</span>
									<span className="font-mono font-bold text-slate-800">
										PO-{selectedPoForCancel.indentNumber}
									</span>
								</div>
								<div className="flex justify-between">
									<span className="text-slate-500 font-medium">Supplier:</span>
									<span className="text-slate-800 font-medium">
										{selectedPoForCancel.partyName}
									</span>
								</div>
								<div className="flex justify-between">
									<span className="text-slate-500 font-medium">
										Pending Balance:
									</span>
									<span className="font-mono font-bold text-amber-700">
										{formatQuantity(selectedPoForCancel.computedPending)} MT
									</span>
								</div>
							</div>

							<div>
								<div className="flex items-center justify-between mb-1.5">
									<label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
										Quantity To Cancel (MT)
									</label>
									<button
										type="button"
										onClick={() =>
											setCancelQty(String(selectedPoForCancel.computedPending))
										}
										className="text-[11px] text-rose-600 hover:text-rose-800 font-semibold cursor-pointer"
									>
										Cancel Entire Balance (
										{formatQuantity(selectedPoForCancel.computedPending)})
									</button>
								</div>
								<input
									type="number"
									step="0.1"
									required
									placeholder={formatQuantity(
										selectedPoForCancel.computedPending,
									)}
									value={cancelQty}
									onChange={(e) => setCancelQty(e.target.value)}
									className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500 focus:bg-white transition-all"
								/>
								<span className="text-[11px] text-slate-500 mt-1 block">
									Short-closes the selected pending contract quantity.
								</span>
							</div>

							<div className="pt-3 border-t border-slate-100 flex justify-end gap-2.5">
								<button
									type="button"
									onClick={() => setSelectedPoForCancel(null)}
									className="bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-semibold px-4 py-2 cursor-pointer transition-colors"
								>
									Back
								</button>
								<button
									type="submit"
									disabled={isCancelling}
									className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs sm:text-sm rounded-lg shadow-sm shadow-rose-200 px-4 py-2 cursor-pointer transition-colors disabled:opacity-60"
								>
									<Ban className="w-4 h-4" />
									<span>
										{isCancelling ? "Recording..." : "Confirm Cancellation"}
									</span>
								</button>
							</div>
						</form>
					</div>
				</div>
			)}

			{/* PO Document / PDF Preview Modal - Clean & Minimal */}
			{isPreviewOpen && (
				<div
					onClick={(event) =>
						closeOnBackdropClick(event, () => setIsPreviewOpen(false))
					}
					className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
				>
					<div className="bg-white rounded-xl shadow-2xl max-w-5xl w-full border border-slate-300 overflow-hidden my-auto max-h-[94vh] flex flex-col">
						{/* Modal Top Bar (Screen only) */}
						<div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-100/90 shrink-0 print:hidden">
							<div className="flex items-center gap-2.5">
								<div className="w-8 h-8 rounded-lg bg-indigo-700 flex items-center justify-center text-white shadow-xs">
									<FileText className="w-4 h-4" />
								</div>
								<div>
									<h3 className="font-bold text-sm text-slate-900">
										Purchase Order Document Preview
									</h3>
									<p className="text-[11px] text-slate-500 font-mono">
										{formData.indentNumber
											? `PO-${formData.indentNumber}`
											: "PO-Draft"}
									</p>
								</div>
							</div>

							<div className="flex items-center gap-2">
								<button
									type="button"
									onClick={() => void printPoDocument()}
									className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-xs transition-colors"
								>
									<Printer className="w-3.5 h-3.5" />
									<span>Print Document</span>
								</button>
								<button
									type="button"
									onClick={() => setIsPreviewOpen(false)}
									className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 cursor-pointer transition-colors"
								>
									<X className="w-5 h-5" />
								</button>
							</div>
						</div>

						{/* Document Body */}
						<div className="p-3 sm:p-6 overflow-y-auto bg-slate-200/50">
							<div data-po-print-document="" className="bg-white p-5 sm:p-8 border border-slate-300 shadow-sm text-slate-900 font-sans text-[11px] leading-snug max-w-[860px] mx-auto space-y-0">
								{/* ── HEADER (with logo on left, heading centered) ── */}
								<div className="border-b-2 border-indigo-700 pb-3 mb-0">
									<div className="flex items-center justify-between gap-3">
										<div className="w-14 h-14 shrink-0 flex items-center justify-center">
											<img
												src={purchaseLogoUrl}
												alt="Refrasynth Logo"
												className="w-12 h-12 object-contain"
											/>
										</div>
										<div className="flex-1 text-center space-y-0.5">
											<h1 className="text-lg sm:text-xl font-black tracking-tight uppercase text-indigo-900">
												Refrasynth Minerals &amp; Chemicals
											</h1>
											<p className="text-[10px] text-slate-600">
												Industrial Area, Phase-II, Akoli Road, Raipur,
												Chhattisgarh – 492001
											</p>
											<p className="text-[10px] text-indigo-700 font-semibold">
												Ph: +91 7223844007 &nbsp;|&nbsp; Email:
												info@refrasynth.com &nbsp;|&nbsp; GSTIN: 22AABCR1234F1Z5
											</p>
										</div>
										<div className="w-14 shrink-0" aria-hidden="true" />
									</div>
									<div className="text-center mt-1.5">
										<span className="text-sm font-bold tracking-widest uppercase text-indigo-900 border border-indigo-300 bg-indigo-50 px-5 py-0.5 rounded inline-block">
											Purchase Order
										</span>
									</div>
								</div>

								{/* ── ROW 1: BILL TO / CONSIGNEE  +  PO META ── */}
								<div className="grid grid-cols-2 border border-slate-400 border-t-0 divide-x divide-slate-400 text-[10px]">
									{/* Left: Bill To */}
									<div className="p-2.5 space-y-1">
										<p className="font-bold uppercase text-[9.5px] tracking-wide border-b border-slate-400/20 pb-0.5 mb-1">
											Bill To / Consignee
										</p>
										<p className="font-bold text-[11px]">
											Refrasynth Minerals &amp; Chemicals
										</p>
										<p>
											Industrial Area, Phase-II, Akoli Road, Raipur,
											Chhattisgarh – 492001
										</p>
										<p>
											GSTIN:{" "}
											<span className="font-mono font-semibold">
												22AABCR1234F1Z5
											</span>
										</p>
										<p>
											PAN: <span className="font-mono">AABCR1234F</span>
										</p>
										<p className="pt-0.5">
											Destination:{" "}
											<span className="font-semibold">
												{formData.destination || "Raipur Works"}
											</span>
										</p>
									</div>

									{/* Right: PO Meta */}
									<div className="p-2.5 space-y-1">
										<p className="font-bold uppercase text-[9.5px] tracking-wide border-b border-slate-400/20 pb-0.5 mb-1">
											Purchase Order Details
										</p>
										<div className="flex justify-between">
											<span className="text-slate-600">PO No.:</span>
											<span className="font-mono font-bold text-indigo-700">
												{formData.indentNumber
													? `PO-${formData.indentNumber}`
													: "—"}
											</span>
										</div>
										<div className="flex justify-between">
											<span className="text-slate-600">Date:</span>
											<span className="font-mono">
												{formData.poDate ? formatDateStr(formData.poDate) : "—"}
											</span>
										</div>
										<div className="flex justify-between">
											<span className="text-slate-600">Delivery Date:</span>
											<span className="font-mono">
												{formData.deliveryDate
													? formatDateStr(formData.deliveryDate)
													: "—"}
											</span>
										</div>
										<div className="flex justify-between">
											<span className="text-slate-600">Payment Terms:</span>
											<span className="font-semibold text-right">
												{formData.paymentTerms || "—"}
											</span>
										</div>
										{formData.quotationNumber && (
											<div className="flex justify-between">
												<span className="text-slate-600">Ref. Quotation:</span>
												<span className="font-mono">
													{formData.quotationNumber}
												</span>
											</div>
										)}
										<div className="flex justify-between">
											<span className="text-slate-600">Supply Basis:</span>
											<span className="font-semibold">
												{formData.typeOfDelivery === "Ex-Factory"
													? "Ex-Factory"
													: "FOR Destination"}
											</span>
										</div>
									</div>
								</div>

								{/* ── ROW 2: SUPPLIER / VENDOR  +  DESTINATION ── */}
								<div className="grid grid-cols-2 border-x border-b border-slate-400 divide-x divide-slate-400 text-[10px]">
									{/* Left: Supplier */}
									<div className="p-2.5 space-y-1">
										<p className="font-bold uppercase text-[9.5px] tracking-wide border-b border-slate-400/20 pb-0.5 mb-1">
											Supplier / Vendor
										</p>
										<p className="font-bold text-[11px] uppercase">
											{formData.partyName || "—"}
										</p>
										{formData.supplierAddress && (
											<p>{formData.supplierAddress}</p>
										)}
										{formData.supplierGstin && (
											<p>
												GSTIN:{" "}
												<span className="font-mono font-semibold">
													{formData.supplierGstin}
												</span>
											</p>
										)}
										{formData.companyEmail && (
											<p>Email: {formData.companyEmail}</p>
										)}
									</div>

									{/* Right: Destination */}
									<div className="p-2.5 space-y-1">
										<p className="font-bold uppercase text-[9.5px] tracking-wide border-b border-slate-400/20 pb-0.5 mb-1">
											Ship To / Destination
										</p>
										<p className="font-bold text-[11px]">
											Refrasynth Minerals &amp; Chemicals
										</p>
										<p>
											{formData.destination ||
												"Works Plant, Akoli Road, Raipur, Chhattisgarh – 492001"}
										</p>
										<p>
											GSTIN:{" "}
											<span className="font-mono font-semibold">
												22AABCR1234F1Z5
											</span>
										</p>
										<p>
											State:{" "}
											<span className="font-semibold">
												Chhattisgarh (Code: 22)
											</span>
										</p>
									</div>
								</div>

								{/* ── LINE ITEMS TABLE ── */}
								<div className="border-x border-b border-slate-400 text-[10px] overflow-x-auto">
									<table className="w-full border-collapse text-left">
										<thead className="bg-slate-100 border-b border-slate-400">
											<tr className="font-bold text-[9.5px] uppercase tracking-wide text-center">
												<th className="px-2 py-2 border-r border-slate-400 w-6">
													Sl.
												</th>
												<th className="px-2 py-2 border-r border-slate-400 text-left">
													Description
												</th>
												<th className="px-2 py-2 border-r border-slate-400 w-14">
													Qty
												</th>
												<th className="px-2 py-2 border-r border-slate-400 w-10">
													Dis%
												</th>
												<th className="px-2 py-2 border-r border-slate-400 w-20">
													Rate (₹)
												</th>
												<th className="px-2 py-2 border-r border-slate-400 w-12">
													Al₂O₃%
												</th>
												<th className="px-2 py-2 border-r border-slate-400 w-10">
													Fe%
												</th>
												<th className="px-2 py-2 border-r border-slate-400 w-10">
													SiO%
												</th>
												<th className="px-2 py-2 border-r border-slate-400 w-10">
													CaO%
												</th>
												<th className="px-2 py-2 text-right w-24">
													Amount (₹)
												</th>
											</tr>
										</thead>
										<tbody className="divide-y divide-slate-400/20">
											<tr className="align-top">
												<td className="px-2 py-2.5 text-center font-mono text-slate-500 border-r border-slate-400">
													1
												</td>
												<td className="px-2 py-2.5 border-r border-slate-400">
													<p className="font-bold uppercase text-[10.5px]">
														{formData.productName || "—"}
													</p>
													{formData.description && (
														<p className="text-[9px] text-slate-600 mt-0.5">
															{formData.description}
														</p>
													)}
													{formData.notes && (
														<p className="text-[9px] text-slate-500 mt-0.5 italic">
															{formData.notes}
														</p>
													)}
												</td>
												<td className="px-2 py-2.5 text-center font-mono font-bold border-r border-slate-400">
													{numQty ? `${numQty.toFixed(2)} MT` : "—"}
												</td>
												<td className="px-2 py-2.5 text-center border-r border-slate-400 text-slate-500">
													0%
												</td>
												<td className="px-2 py-2.5 text-right font-mono font-bold border-r border-slate-400">
													{numRate
														? numRate.toLocaleString("en-IN", {
																minimumFractionDigits: 2,
															})
														: "—"}
												</td>
												<td className="px-2 py-2.5 text-center font-mono border-r border-slate-400">
													{formData.aluminaPercent
														? `${formData.aluminaPercent}%`
														: "—"}
												</td>
												<td className="px-2 py-2.5 text-center font-mono border-r border-slate-400">
													{formData.ironPercent
														? `${formData.ironPercent}%`
														: "—"}
												</td>
												<td className="px-2 py-2.5 text-center border-r border-slate-400 text-slate-400">
													—
												</td>
												<td className="px-2 py-2.5 text-center border-r border-slate-400 text-slate-400">
													—
												</td>
												<td className="px-2 py-2.5 text-right font-mono font-bold">
													{taxableAmount
														? taxableAmount.toLocaleString("en-IN", {
																minimumFractionDigits: 2,
															})
														: "—"}
												</td>
											</tr>
											{/* Empty padding rows */}
											<tr className="h-6">
												<td
													colSpan={10}
													className="border-t border-slate-400/10"
												/>
											</tr>
										</tbody>
									</table>
								</div>

								{/* ── TOTALS SECTION ── */}
								<div className="border-x border-b border-slate-400 text-[10px]">
									<div className="grid grid-cols-2 border-b border-slate-400/30 divide-x divide-slate-400/30">
										<div className="px-3 py-1 font-semibold text-slate-600">
											GST Rate
										</div>
										<div className="px-3 py-1 text-right font-mono">18%</div>
									</div>
									<div className="grid grid-cols-2 border-b border-slate-400/30 divide-x divide-slate-400/30">
										<div className="px-3 py-1 text-slate-700">
											Subtotal (Taxable Value)
										</div>
										<div className="px-3 py-1 text-right font-mono font-semibold">
											{taxableAmount.toLocaleString("en-IN", {
												minimumFractionDigits: 2,
											})}
										</div>
									</div>
									<div className="grid grid-cols-2 border-b border-slate-400/30 divide-x divide-slate-400/30">
										<div className="px-3 py-1 text-slate-700">
											GST (18%): CGST{" "}
											{(gstAmount / 2).toLocaleString("en-IN", {
												minimumFractionDigits: 2,
											})}{" "}
											+ SGST{" "}
											{(gstAmount / 2).toLocaleString("en-IN", {
												minimumFractionDigits: 2,
											})}
										</div>
										<div className="px-3 py-1 text-right font-mono">
											{gstAmount.toLocaleString("en-IN", {
												minimumFractionDigits: 2,
											})}
										</div>
									</div>
									<div className="grid grid-cols-2 divide-x divide-slate-400 bg-slate-800 text-white font-bold">
										<div className="px-3 py-2 text-[11px] tracking-wide">
											GRAND TOTAL
										</div>
										<div className="px-3 py-2 text-right font-mono text-[12px]">
											{grandTotal.toLocaleString("en-IN", {
												minimumFractionDigits: 2,
											})}
										</div>
									</div>
								</div>

								{/* ── ADVANCE AMOUNT ── */}
								<div className="border-x border-b border-slate-400 text-[10px]">
									<div className="grid grid-cols-2 border-b border-slate-400/20 divide-x divide-slate-400/20">
										<div className="px-3 py-1.5 text-slate-700">
											Advance Amount
										</div>
										<div className="px-3 py-1.5 text-right font-mono font-bold text-amber-700">
											{advanceAmount > 0
												? advanceAmount.toLocaleString("en-IN", {
														minimumFractionDigits: 2,
													})
												: "—"}
										</div>
									</div>
									<div className="grid grid-cols-2 divide-x divide-slate-400/20">
										<div className="px-3 py-1.5 text-slate-700">
											Balance After Advance
										</div>
										<div className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700">
											{advanceAmount > 0
												? balanceOnDelivery.toLocaleString("en-IN", {
														minimumFractionDigits: 2,
													})
												: grandTotal.toLocaleString("en-IN", {
														minimumFractionDigits: 2,
													})}
										</div>
									</div>
								</div>

								{/* ── MATERIAL SPECIFICATIONS ── */}
								<div className="border-x border-b border-slate-400 text-[10px] p-2.5 space-y-1">
									<p className="font-bold text-[10px] uppercase tracking-wide">
										Material Specifications
									</p>
									<div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[9.5px] mt-1">
										<div>
											<span className="text-slate-500">Al₂O₃ (%): </span>
											<span className="font-mono font-bold">
												{formData.aluminaPercent
													? `${formData.aluminaPercent}%`
													: "As per order"}
											</span>
										</div>
										<div>
											<span className="text-slate-500">Fe₂O₃ (%): </span>
											<span className="font-mono font-bold">
												{formData.ironPercent
													? `< ${formData.ironPercent}%`
													: "As per order"}
											</span>
										</div>
										<div>
											<span className="text-slate-500">Packing: </span>
											<span className="font-mono">Pkg 50 kg</span>
										</div>
										<div>
											<span className="text-slate-500">Lead Time: </span>
											<span className="font-mono">
												{formData.leadTimeToLift || "5"} Days
											</span>
										</div>
									</div>
								</div>

								{/* ── AMOUNT IN WORDS ── */}
								<div className="border-x border-b border-slate-400 text-[10px] px-3 py-2 bg-slate-50">
									<span className="font-bold">Amount in Words: </span>
									<span className="font-semibold uppercase">
										{numberToWordsINR(grandTotal)}
									</span>
								</div>

								{/* ── DECLARATION + NOTES ── */}
								<div className="border-x border-b border-slate-400 grid grid-cols-2 divide-x divide-slate-400 text-[9.5px]">
									<div className="p-2.5 space-y-1.5">
										<p className="font-bold text-[10px]">Declaration</p>
										<p className="text-justify text-slate-700 leading-relaxed">
											We declare that this purchase order is issued in
											accordance with our requirements and that all particulars
											are true and correct. The purchase order is subject to
											Raipur (C.G.) Jurisdiction.
										</p>
										{formData.terms.length > 0 && (
											<ul className="space-y-0.5 text-slate-700 mt-1">
												{formData.terms.slice(0, 4).map((t, i) => (
													<li key={i}>• {t}</li>
												))}
											</ul>
										)}
									</div>
									<div className="p-2.5 space-y-1.5">
										<p className="font-bold text-[10px]">Notes</p>
										<ul className="space-y-0.5 text-slate-700 leading-relaxed">
											<li>• Price is FOR Raipur Works Plant</li>
											<li>• GST as applicable ({gstPercent}%)</li>
											<li>• Subject to Raipur (C.G.) Jurisdiction</li>
											{formData.notes && <li>• {formData.notes}</li>}
											{formData.advanceToBePaid === "yes" &&
												advanceAmount > 0 && (
													<li>
														• Advance: {formatIndianCurrency(advanceAmount)} —{" "}
														{formData.whenToBePaid}
													</li>
												)}
										</ul>
									</div>
								</div>

								{/* ── SIGNATURE BLOCK ── */}
								<div className="border-x border-b border-slate-400 grid grid-cols-2 divide-x divide-slate-400 text-[10px]">
									<div className="p-4 text-center">
										<div className="h-10" />
										<div className="border-t border-slate-400 pt-1.5 mt-1">
											<p className="font-bold">
												For {formData.partyName || "Supplier"}
											</p>
											<p className="text-slate-500 text-[9px]">
												PAN:{" "}
												{formData.supplierGstin
													? formData.supplierGstin.substring(2, 12)
													: "—"}
											</p>
											<p className="text-slate-500 text-[9px]">
												Name &amp; Designation
											</p>
											<p className="text-slate-500 text-[9px]">
												Authorised Signatory
											</p>
										</div>
									</div>
									<div className="p-4 text-center">
										<div className="h-10" />
										<div className="border-t border-slate-400 pt-1.5 mt-1">
											<p className="font-bold">
												For Refrasynth Minerals &amp; Chemicals
											</p>
											<p className="text-slate-500 text-[9px]">
												PAN: AABCR1234F
											</p>
											<p className="text-slate-500 text-[9px]">
												Name &amp; Designation
											</p>
											<p className="text-slate-500 text-[9px]">
												Authorised Signatory
											</p>
										</div>
									</div>
								</div>

								{/* ── FOOTER ── */}
								<div className="border-x border-b border-slate-400 px-3 py-1.5 flex justify-between items-center text-[9px] text-slate-500 bg-slate-50">
									<span>
										This is a Computer Generated Document. No Signature is
										Required.
									</span>
									<span className="font-mono">Page 1 of 1</span>
								</div>
							</div>
						</div>

						{/* Modal Footer (Screen only) */}
						<div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between bg-slate-100 shrink-0 print:hidden">
							<span className="text-xs text-slate-500 font-mono">
								Refrasynth Purchase FMS • Official PO Template
							</span>
							<button
								type="button"
								onClick={() => setIsPreviewOpen(false)}
								className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer shadow-xs"
							>
								Close Preview
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
};
