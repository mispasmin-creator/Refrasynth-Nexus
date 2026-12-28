import LoadingRows from "../components/common/LoadingRows";
import React, { useState, useEffect, useMemo } from "react";
import { api } from "../services/api";
import Modal from "../components/common/Modal";
import FileUploader from "../components/common/FileUploader";
import ExportButton from "../components/common/ExportButton";
import {
	Search,
	ChevronDown,
	Check,
	X,
	Plus,
	Filter,
	RefreshCw,
	Trash2,
	Eye,
	Package,
	Calendar,
	IndianRupee,
	AlertCircle,
	CheckCircle2,
	Truck,
	Building2,
	FileText,
	BadgePercent,
	Layers,
	User,
	Phone,
	HelpCircle,
	ExternalLink,
} from "lucide-react";
import usePagination from "../hooks/usePagination";
import Pagination from "../components/common/Pagination";

const DEFAULT_FIRM_OPTIONS = [
	"Refrasynth Corporate",
	"Refrasynth Manufacturing Unit 1",
	"Refrasynth Plant 2",
	"Refrasynth Refractories Ltd",
	"Refrasynth Trading Division",
];

const DEFAULT_TRANSPORT_OPTIONS = [
	"By Road",
	"Dedicated Truck",
	"Part Load / Consignment",
	"FOR Destination",
	"Ex-Works (Customer Scope)",
	"Freight to Pay",
	"Rake / Train Loading",
	"Courier / Express Cargo",
];

const CATEGORY_OPTIONS = [
	"Steel Plant",
	"Cement",
	"Foundry",
	"Power",
	"Aluminium",
	"Glass",
	"Chemical / Fertilizer",
	"Other",
];

const MEASUREMENT_OPTIONS = [
	{ value: "MT", label: "MT (Metric Ton)" },
	{ value: "Pcs", label: "Pcs (Pieces)" },
	{ value: "Bags", label: "Bags (25kg/50kg)" },
	{ value: "Kgs", label: "Kgs (Kilograms)" },
	{ value: "Tonnes", label: "Tonnes" },
	{ value: "Sqm", label: "Sqm (Square Meter)" },
];

const PI_TYPE_OPTIONS = [
	"100% Advance",
	"Against Dispatch",
	"Against Delivery",
	"30 Days Credit",
	"45 Days Credit",
	"60 Days LC",
	"90 Days LC",
	"LC at Sight",
	"PDC (Post Dated Cheque)",
];

const PAYMENT_TO_BE_TAKEN_OPTIONS = [
	"Advance + Against Dispatch",
	"100% Advance",
	"Against Dispatch",
	"Against Delivery",
	"30 Days LC / Credit",
	"60 Days LC",
	"90 Days LC",
];

const ORDER_SOURCE_OPTIONS = [
	"Email",
	"WhatsApp",
	"Direct PO Copy",
	"Agent / Broker",
	"Phone Call",
	"Tender / GeM Portal",
];

const emptyOrderForm = {
	doNumber: "",
	partyPoNo: "",
	partyPoDate: "",
	partyNames: "",
	productName: "",
	quantity: "",
	rateOfMaterial: "",
	typeOfTransporting: "",
	uploadSo: "",
	isThroughAgent: "",
	orderReceivedFrom: "",
	typeOfMeasurement: "",
	contactPersonName: "",
	contactPersonWhatsapp: "",
	aluminaPct: "",
	ironPct: "",
	typeOfPi: "",
	leadTimeFinalPayment: "",
	typeOfApplication: "",
	customerCategory: "",
	freeReplacementFoc: "",
	gstNumber: "",
	address: "",
	firmName: "",
	totalPoBasicValue: "",
	paymentToBeTaken: "",
	advance: "",
	basic: "",
	retentionPayment: "",
	retentionPercentage: "",
	leadTimeRetention: "",
	specificConcern: "",
	referenceNo: "",
	adjustedAmount: "",
	totalPoValue: "",
	salesPersonName: "",
	tcRequired: "",
};

const emptyProductRow = {
	productName: "",
	quantity: "",
	typeOfMeasurement: "",
	rateOfMaterial: "",
	totalPoBasicValue: "",
	aluminaPct: "",
	ironPct: "",
	typeOfApplication: "",
};

// Scoped adapters: preserve shared select and upload implementations.
function OrderSelect({
	label,
	required,
	options = [],
	value,
	onChange,
	placeholder = "Select...",
	searchPlaceholder = "Search...",
	allowCustom = false,
}) {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [active, setActive] = useState(-1);
	const root = React.useRef(null);
	const trigger = React.useRef(null);
	const search = React.useRef(null);
	const listId = React.useId();
	const items = options
		.filter((o) => o != null)
		.map((o) =>
			typeof o === "object"
				? { value: o.value ?? o.label, label: String(o.label ?? o.value ?? "") }
				: { value: o, label: String(o) },
		);
	const selected = items.find((o) => String(o.value) === String(value));
	const q = query.trim().toLowerCase();
	const filtered = items.filter((o) => o.label.toLowerCase().includes(q));
	if (
		allowCustom &&
		q &&
		!items.some(
			(o) => o.label.toLowerCase() === q || String(o.value).toLowerCase() === q,
		)
	)
		filtered.push({
			value: query.trim(),
			label: `Add "${query.trim()}"`,
			custom: true,
		});
	const close = () => {
		setOpen(false);
		setQuery("");
		setActive(-1);
	};
	const choose = (v) => {
		onChange(v);
		close();
		trigger.current?.focus();
	};
	useEffect(() => {
		if (!open) return;
		search.current?.focus();
		const outside = (e) => {
			if (!root.current?.contains(e.target)) close();
		};
		document.addEventListener("pointerdown", outside);
		return () => document.removeEventListener("pointerdown", outside);
	}, [open]);
	useEffect(() => {
		if (open && active >= 0)
			document
				.getElementById(`${listId}-${active}`)
				?.scrollIntoView({ block: "nearest" });
	}, [active, open, listId]);
	const keys = (e) => {
		if (e.key === "Escape" && open) {
			e.preventDefault();
			e.stopPropagation();
			close();
			trigger.current?.focus();
		} else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
			e.preventDefault();
			if (!open) {
				setOpen(true);
				setActive(0);
			} else
				setActive((i) =>
					Math.max(
						0,
						Math.min(filtered.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)),
					),
				);
		} else if (e.key === "Enter" && open) {
			e.preventDefault();
			if (filtered[active]) choose(filtered[active].value);
		} else if (e.key === "Tab") close();
	};
	return (
		<div className="compact-order-select" ref={root} onKeyDown={keys}>
			<label
				title={label}
				className="order-field-label"
				htmlFor={`${listId}-trigger`}
			>
				{label}
				{required && <span className="text-red-500"> *</span>}
			</label>
			<div className="cos-control">
				<button
					id={`${listId}-trigger`}
					ref={trigger}
					type="button"
					className="cos-trigger"
					aria-expanded={open}
					aria-haspopup="listbox"
					aria-controls={open ? listId : undefined}
					onClick={() => (open ? close() : setOpen(true))}
					title={selected?.label || String(value || placeholder)}
				>
					<span className={value ? "" : "cos-placeholder"}>
						{selected?.label || value || placeholder}
					</span>
					<ChevronDown
						className={open ? "cos-chevron cos-up" : "cos-chevron"}
					/>
				</button>
				{value !== "" && value != null && (
					<button
						type="button"
						className="cos-clear"
						aria-label={`Clear ${label}`}
						onClick={() => choose("")}
					>
						<X size={14} />
					</button>
				)}
			</div>
			{open && (
				<div className="cos-menu" data-rfs-glass-menu="">
					<div className="cos-search">
						<Search size={14} />
						<input
							ref={search}
							value={query}
							onChange={(e) => {
								setQuery(e.target.value);
								setActive(-1);
							}}
							placeholder={searchPlaceholder}
							aria-label={searchPlaceholder}
							role="combobox"
							aria-expanded="true"
							aria-controls={listId}
							aria-autocomplete="list"
							aria-activedescendant={
								active >= 0 ? `${listId}-${active}` : undefined
							}
						/>
					</div>
					<div
						className="cos-list"
						id={listId}
						role="listbox"
						aria-label={label}
					>
						{filtered.map((o, i) => {
							const checked = String(o.value) === String(value);
							return (
								<button
									key={`${String(o.value)}-${i}`}
									id={`${listId}-${i}`}
									type="button"
									role="option"
									aria-selected={checked}
									tabIndex={-1}
									title={o.label}
									className={`cos-option${checked ? " cos-selected" : ""}${active === i ? " cos-active" : ""}`}
									onMouseEnter={() => setActive(i)}
									onClick={() => choose(o.value)}
								>
									<span>{o.label}</span>
									{checked && <Check size={14} />}
								</button>
							);
						})}
						{!filtered.length && (
							<div className="cos-empty">No options found</div>
						)}
					</div>
				</div>
			)}
		</div>
	);
}
function OrderCompactUpload({ value, onChange }) {
	const host = React.useRef(null);
	const [name, setName] = useState("");
	const [fallback, setFallback] = useState(false);
	const [uploadKey, setUploadKey] = useState(0);
	const generation = React.useRef(0);
	const clear = () => {
		generation.current++;
		setName("");
		setFallback(false);
		setUploadKey((k) => k + 1);
		onChange("");
	};
	const currentGeneration = generation.current;
	useEffect(() => {
		if (!value) {
			setName("");
			const file = host.current?.querySelector('input[type="file"]');
			if (file) file.value = "";
		}
	}, [value]);
	return (
		<div className="min-w-0 order-upload">
			<label
				className="order-field-label"
				title="Upload SO (Sales Order Document)"
			>
				Upload SO (Sales Order Document)
			</label>
			<div className="order-upload-control">
				<button
					type="button"
					className="order-upload-button"
					onClick={() => {
						const file = host.current?.querySelector('input[type="file"]');
						if (file) file.click();
						else setFallback(true);
					}}
				>
					<span className="flex items-center gap-2 shrink-0">
						<FileText className="w-4 h-4" />
						Choose File
					</span>
					<span
						className="truncate text-slate-500"
						title={name || value || "No file chosen"}
					>
						{name || (value ? "Document linked" : "No file chosen")}
					</span>
				</button>
				{(name || value) && (
					<button
						type="button"
						className="order-clear"
						aria-label="Remove document"
						title="Remove document"
						onClick={clear}
					>
						×
					</button>
				)}
			</div>
			<div
				ref={host}
				className={
					fallback
						? "order-upload-host order-upload-fallback"
						: "order-upload-host"
				}
				onChangeCapture={(e) => {
					if (e.target.type === "file")
						setName(e.target.files?.[0]?.name || "");
				}}
			>
				<FileUploader
					key={uploadKey}
					label=""
					value={value}
					onChange={(url) => {
						if (generation.current === currentGeneration) onChange(url);
					}}
					accept="application/pdf,image/*,.doc,.docx,.xls,.xlsx"
				/>
			</div>
		</div>
	);
}
const ORDER_FORM_CSS = `
.order-entry-form .order-select [role="option"], .order-entry-form .order-select [role="listbox"] button, .order-entry-form .order-select button:not(:first-child) {border:0!important; box-shadow:none!important; outline:none!important;}
.order-entry-form .order-select [role="option"]:focus-visible, .order-entry-form .order-select [role="listbox"] button:focus-visible {background:var(--theme-wash,#e2e8f0)!important;}

.order-entry-form .order-upload-control {display:flex; align-items:center; position:relative; min-width:0;}
.order-entry-form .order-upload-control:has(.order-clear) .order-upload-button {padding-right:34px!important;}
.order-entry-form .order-clear {position:absolute; right:6px; top:4px; width:24px; height:24px; border:0; background:var(--theme-surface,white); color:var(--theme-muted,#64748b); font-size:20px; line-height:24px; cursor:pointer; border-radius:4px;}
.order-entry-form .order-clear:hover {color:var(--theme-danger,#dc2626); background:var(--theme-danger-soft,#fef2f2);}
.order-entry-form .order-direct-wrap {position:relative;}
.order-entry-form .order-direct-wrap:has(.order-clear) input {padding-right:34px!important;}
.order-entry-form .order-upload-host:not(.order-upload-fallback) {position:absolute!important; width:1px!important; height:1px!important; overflow:hidden!important; clip-path:inset(50%);}

.order-entry-form {font-family: Calibri, Arial, sans-serif; min-width:0; max-width:100%;}
.order-entry-form .grid > * {min-width:0;}
.order-entry-form label, .order-entry-form .order-field-label {display:block; font-size:12px!important; line-height:16px!important; height:16px!important; margin:0 0 4px!important; padding:0!important; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-weight:600; letter-spacing:normal!important;}
.order-entry-form input:not([type=file]):not([type=checkbox]):not([type=radio]), .order-entry-form select, .order-entry-form .order-select button[aria-haspopup], .order-entry-form .order-select [role=combobox] , .order-entry-form .order-select > div > button:first-child, .order-entry-form .order-upload-button {box-sizing:border-box!important; width:100%!important; min-width:0!important; height:32px!important; min-height:32px!important; max-height:32px!important; padding:0 10px!important; border:1px solid var(--theme-border,#cbd5e1)!important; border-radius:8px!important; font-size:12px!important; line-height:normal!important; font-family:inherit!important; box-shadow:none!important;}
.order-entry-form .order-select > div > button:first-child, .order-entry-form .order-upload-button {display:flex; align-items:center; justify-content:space-between; background:var(--theme-surface,white); gap:8px;}
.order-entry-form .order-select {min-width:0; width:100%;}
.order-entry-form textarea {box-sizing:border-box; width:100%; min-height:48px; font-size:12px; border-radius:8px; padding:6px 10px;}
.order-entry-form .order-upload-host input:not([type=file]) {display:none!important;}
.order-entry-form .order-upload-host label {display:none!important;}
.order-entry-form .order-upload-host:not(.order-upload-fallback) [class*="border-dashed"] {position:absolute!important; width:1px!important; height:1px!important; min-height:0!important; padding:0!important; margin:0!important; overflow:hidden!important; clip-path:inset(50%);}
.order-entry-form .order-upload-host:not(.order-upload-fallback) input[type=file] {position:absolute; width:1px; height:1px; opacity:0;}
.order-entry-form .order-upload-host > * {margin-top:0!important;}
/* Final control sizing: keep these rules after the generic input rules. */
.order-entry-form .order-select, .order-entry-form .order-select > div {width:100%; min-width:0; max-width:100%;}
.order-entry-form .order-select > div > label + button,
.order-entry-form .order-select > div > button:first-of-type,
.order-entry-form .order-select button[aria-expanded],
.order-entry-form .order-select [role="combobox"] {
 box-sizing:border-box!important; width:100%!important; height:32px!important; min-height:32px!important; max-height:32px!important;
 padding:0 10px!important; margin:0!important; border:1px solid var(--theme-border,#cbd5e1)!important; border-radius:8px!important;
 display:flex!important; align-items:center!important; gap:8px; font-size:12px!important; line-height:16px!important; box-shadow:none!important;
}
.order-entry-form input:not([type=file]):not([type=checkbox]):not([type=radio]), .order-entry-form select, .order-entry-form .order-upload-button {margin:0!important; line-height:16px!important;}
.order-entry-form .order-select input:not([type=file]):not([type=checkbox]):not([type=radio]) {padding:0 10px 0 36px!important; text-indent:0!important;}
.order-entry-form .order-select :is(div, label):has(> svg.lucide-search):has(> input) {position:relative!important;}
.order-entry-form .order-select svg.lucide-search {position:absolute!important; left:10px!important; top:50%!important; transform:translateY(-50%)!important; width:14px!important; height:14px!important; pointer-events:none!important; z-index:1;}
.order-entry-form .order-select [role="option"], .order-entry-form .order-select [role="listbox"] button {border:0!important; outline:none!important; box-shadow:none!important;}
.order-entry-form .order-select [role="option"]:focus-visible, .order-entry-form .order-select [role="listbox"] button:focus-visible {background:var(--theme-wash,#e2e8f0)!important;}

.order-entry-form .compact-order-select {position:relative; width:100%; min-width:0; font:12px Calibri,Arial,sans-serif;}
.order-entry-form .cos-control {position:relative; width:100%;}
.order-entry-form .cos-trigger {box-sizing:border-box; width:100%; height:32px; min-height:32px; max-height:32px; display:flex; align-items:center; justify-content:space-between; gap:6px; padding:0 8px; border:1px solid var(--theme-border,#cbd5e1); border-radius:8px; background:var(--theme-surface,#fff); color:var(--theme-text,#334155); font:inherit; cursor:pointer; text-align:left;}
.order-entry-form .cos-trigger span,.order-entry-form .cos-option span {overflow:hidden; text-overflow:ellipsis; white-space:nowrap; min-width:0;}
.order-entry-form .cos-placeholder {color:var(--theme-muted,#94a3b8);}
.order-entry-form .cos-chevron {width:14px;height:14px;flex-shrink:0;color:var(--theme-muted,#64748b);}
.order-entry-form .cos-up {transform:rotate(180deg);}
.order-entry-form .cos-control:has(.cos-clear) .cos-trigger {padding-right:8px;}
.order-entry-form .cos-control:has(.cos-clear) .cos-trigger span {margin-right:22px;}
.order-entry-form .cos-clear {position:absolute;right:25px;top:5px;width:22px;height:22px;display:grid;place-items:center;border:0;background:transparent;color:var(--theme-muted,#94a3b8);cursor:pointer;}
.order-entry-form .cos-menu {position:absolute;top:calc(100% + 4px);left:0;right:0;z-index:100;box-sizing:border-box;padding:4px;border:1px solid var(--theme-border,#e2e8f0);border-radius:8px;background:var(--theme-surface,#fff);box-shadow:0 4px 12px #0f172a14;max-height:240px;display:flex;flex-direction:column;gap:4px;}
 .order-entry-form .compact-order-select .cos-search {box-sizing:border-box;display:flex!important;align-items:center!important;gap:6px!important;height:28px!important;min-height:28px!important;padding:0 6px!important;border:1px solid var(--theme-border,#cbd5e1);border-radius:4px;background:var(--theme-surface,#fff);flex-shrink:0;}
.order-entry-form .compact-order-select .cos-search > svg {position:static!important;transform:none!important;flex:0 0 14px!important;width:14px!important;height:14px!important;color:var(--theme-muted,#64748b);pointer-events:none;}
.order-entry-form .compact-order-select .cos-search > input[role="combobox"] {flex:1 1 0!important;width:0!important;min-width:0!important;height:26px!important;min-height:0!important;max-height:26px!important;padding:0!important;margin:0!important;border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;outline:none!important;font-size:12px!important;text-align:left!important;text-indent:0!important;}
.order-entry-form .compact-order-select .cos-search:focus-within {border-color:var(--theme-border,#94a3b8);}
.order-entry-form .cos-list {display:flex;flex-direction:column;gap:2px;overflow-y:auto;min-height:0;scrollbar-width:thin;}
.order-entry-form .cos-option {box-sizing:border-box;flex:0 0 26px;height:26px;min-height:26px;max-height:26px;width:100%;display:flex;align-items:center;justify-content:space-between;gap:4px;padding:0 8px;border:0!important;outline:none!important;box-shadow:none!important;border-radius:4px;background:var(--theme-surface,#fff);color:var(--theme-text,#334155);font:inherit;text-align:left;cursor:pointer;}
.order-entry-form .cos-option svg {flex-shrink:0;}
.order-entry-form .cos-option:hover,.order-entry-form .cos-option.cos-active {background:var(--theme-wash,#f1f5f9);}
.order-entry-form .cos-option.cos-selected {background:var(--theme-wash,#eaf1fb);color:var(--theme-link,#1e40af);font-weight:600;}
.order-entry-form .cos-empty {padding:6px 8px;color:var(--theme-muted,#64748b);}
.order-entry-form .cos-trigger:focus-visible,.order-entry-form .cos-clear:focus-visible {outline:2px solid var(--theme-border,#94a3b8);outline-offset:1px;}
`;

export default function OrdersPage() {
	const [orders, setOrders] = useState([]);
	const [loading, setLoading] = useState(true);
	const [syncing, setSyncing] = useState(false);
	const [error, setError] = useState("");
	const [successNotice, setSuccessNotice] = useState("");

	// Search & Filter
	const [searchQuery, setSearchQuery] = useState("");
	const [categoryFilter, setCategoryFilter] = useState("All");
	const [statusTab, setStatusTab] = useState(window.initialTab("Pending")); // 'Pending' | 'Complete'

	// Modals state — Edit/Delete are intentionally not offered from the app;
	// changes to existing rows are made directly in the Google Sheet.
	const [isAddModalOpen, setIsAddModalOpen] = useState(false);
	const [isViewModalOpen, setIsViewModalOpen] = useState(false);

	const [formData, setFormData] = useState(emptyOrderForm);
	const [viewGroup, setViewGroup] = useState([]);
	const [submitting, setSubmitting] = useState(false);

	// Multiple product line items for the "Add New Order" flow (each becomes its own
	// Delivery Order row in the sheet, sharing the rest of the PO/party/commercial data)
	const [products, setProducts] = useState([{ ...emptyProductRow }]);

	// Dynamic Master Tab Data from Google Sheets
	const [masterData, setMasterData] = useState({});

	// Dispatch Tab Entries — used to show Dispatched/Pending Qty per order
	const [dispatchEntries, setDispatchEntries] = useState([]);

	// Order Cancel Tab Entries — used to show Order Cancel Qty per order
	const [cancelEntries, setCancelEntries] = useState([]);

	const fetchMasterData = async () => {
		try {
			const res = await api.getMasterData();
			if (res && res.success && res.data) {
				setMasterData(res.data);
			}
		} catch (err) {
			console.warn("Failed to load Master tab data:", err);
		}
	};

	// Fetch orders from Google Sheet (Orders tab)
	const fetchOrders = async (showSync = false) => {
		if (showSync) setSyncing(true);
		else setLoading(true);
		setError("");

		try {
			const [res, dispatchRes, cancelRes] = await Promise.all([
				api.getOrders(),
				api.getDispatchEntries(),
				api.getOrderCancelEntries(),
			]);
			if (res && res.success && Array.isArray(res.data)) {
				setOrders(res.data);
			} else {
				setError(res?.error || "Failed to fetch orders from Google Sheets.");
			}
			if (
				dispatchRes &&
				dispatchRes.success &&
				Array.isArray(dispatchRes.data)
			) {
				setDispatchEntries(dispatchRes.data);
			}
			if (cancelRes && cancelRes.success && Array.isArray(cancelRes.data)) {
				setCancelEntries(cancelRes.data);
			}
		} catch (err) {
			setError(err.message || "Error fetching orders.");
		} finally {
			setLoading(false);
			setSyncing(false);
		}
	};

	useEffect(() => {
		fetchOrders();
		fetchMasterData();
	}, []);

	const notifySuccess = (msg) => {
		setSuccessNotice(msg);
		setTimeout(() => setSuccessNotice(""), 4500);
	};

	// Helper to extract options from Google Sheet Master tab by alias
	const getMasterOptions = (aliases, defaultList = []) => {
		if (!masterData || typeof masterData !== "object") return defaultList;
		for (const alias of aliases) {
			const direct = masterData[alias];
			if (Array.isArray(direct) && direct.length > 0) return direct;

			// Case-insensitive & symbol-insensitive matching
			const cleanAlias = alias.toLowerCase().replace(/[^a-z0-9]/g, "");
			const foundKey = Object.keys(masterData).find(
				(k) => k.toLowerCase().replace(/[^a-z0-9]/g, "") === cleanAlias,
			);
			if (
				foundKey &&
				Array.isArray(masterData[foundKey]) &&
				masterData[foundKey].length > 0
			) {
				return masterData[foundKey];
			}
		}
		return defaultList;
	};

	// Add a new blank product line (max 20 products per PO submission)
	const handleAddProductRow = () => {
		if (products.length >= 20) return;
		setProducts((prev) => [...prev, { ...emptyProductRow }]);
	};

	// Remove a product line
	const handleRemoveProductRow = (idx) => {
		if (products.length <= 1) return;
		setProducts((prev) => prev.filter((_, i) => i !== idx));
	};

	// Update a field on a specific product line, auto-computing its Basic Value (Qty × Rate)
	const handleProductFieldChange = (idx, field, value) => {
		setProducts((prev) => {
			const updated = [...prev];
			const row = { ...updated[idx], [field]: value };
			if (field === "quantity" || field === "rateOfMaterial") {
				const q = parseFloat(field === "quantity" ? value : row.quantity) || 0;
				const r =
					parseFloat(field === "rateOfMaterial" ? value : row.rateOfMaterial) ||
					0;
				row.totalPoBasicValue = q * r ? Math.round(q * r) : "";
			}
			updated[idx] = row;
			return updated;
		});
	};

	// Filtered orders list
	const filteredOrders = useMemo(() => {
		return orders.filter((order) => {
			const matchesCategory =
				categoryFilter === "All" ||
				(order.customerCategory && order.customerCategory === categoryFilter);

			const q = searchQuery.toLowerCase();
			const matchesSearch =
				(order.doNumber && order.doNumber.toLowerCase().includes(q)) ||
				(order.partyPoNo && order.partyPoNo.toLowerCase().includes(q)) ||
				(order.partyNames && order.partyNames.toLowerCase().includes(q)) ||
				(order.productName && order.productName.toLowerCase().includes(q)) ||
				(order.salesPersonName &&
					order.salesPersonName.toLowerCase().includes(q));

			return matchesCategory && matchesSearch;
		});
	}, [orders, searchQuery, categoryFilter]);

	// Group multi-product submissions (same Party PO, same Party, same PO date) into
	// a single row so one PO with several products reads as one order in the table
	const groupedOrders = useMemo(() => {
		const groups = [];
		const indexByKey = {};
		filteredOrders.forEach((order) => {
			// Sheet values can come back as numbers (e.g. a purely numeric PO No.), so
			// coerce to string before calling string methods.
			const key = [
				String(order.partyPoNo ?? "")
					.trim()
					.toLowerCase(),
				String(order.partyPoDate ?? "").trim(),
				String(order.partyNames ?? "")
					.trim()
					.toLowerCase(),
			].join("|");
			if (!order.partyPoNo || indexByKey[key] === undefined) {
				indexByKey[key] = groups.length;
				groups.push({ key: `${key}-${groups.length}`, orders: [order] });
			} else {
				groups[indexByKey[key]].orders.push(order);
			}
		});
		return groups;
	}, [filteredOrders]);

	// Total qty already dispatched per DO number (sums every Dispatch sheet row)
	const dispatchedByDo = useMemo(() => {
		const map = {};
		dispatchEntries.forEach((e) => {
			const key = (e.doNumber || "").trim().toLowerCase();
			if (!key) return;
			map[key] = (map[key] || 0) + (parseFloat(e.qtyToBeDispatched) || 0);
		});
		return map;
	}, [dispatchEntries]);

	const getDispatchedQty = (order) =>
		dispatchedByDo[(order.doNumber || "").trim().toLowerCase()] || 0;

	// Approved cancellation qty per DO number (Pending/Rejected requests don't count)
	const cancelledByDo = useMemo(() => {
		const map = {};
		cancelEntries.forEach((e) => {
			if (e.status !== "Approved") return;
			const key = (e.doNumber || "").trim().toLowerCase();
			if (!key) return;
			map[key] = (map[key] || 0) + (parseFloat(e.qty) || 0);
		});
		return map;
	}, [cancelEntries]);

	const getCancelledQty = (order) =>
		cancelledByDo[(order.doNumber || "").trim().toLowerCase()] || 0;
	const getPendingQty = (order) => {
		const rawPendingQty =
			(Number(order.quantity) || 0) -
			getDispatchedQty(order) -
			getCancelledQty(order);

		// Decimal quantities can leave a microscopic floating-point residue in JS
		// (e.g. 400 - 399.99999999999994). Treat only that calculation noise as zero;
		// real pending quantities remain unchanged.
		return rawPendingQty > 0 && rawPendingQty < 1e-9
			? 0
			: Math.max(0, rawPendingQty);
	};

	const getGroupPendingQty = (group) =>
		group.orders.reduce((sum, o) => sum + getPendingQty(o), 0);

	// Pending = still has qty left to dispatch; Complete = fully dispatched/cancelled
	const pendingGroups = useMemo(
		() => groupedOrders.filter((g) => getGroupPendingQty(g) > 0),
		[groupedOrders, dispatchedByDo, cancelledByDo],
	);
	const completeGroups = useMemo(
		() => groupedOrders.filter((g) => getGroupPendingQty(g) === 0),
		[groupedOrders, dispatchedByDo, cancelledByDo],
	);
	const visibleGroups =
		statusTab === "Pending" ? pendingGroups : completeGroups;

	const pg = usePagination(
		visibleGroups,
		`${statusTab}|${searchQuery}|${categoryFilter}`,
	);

	// Export respects whatever search/category/tab filter is currently applied
	const buildExportRows = () =>
		visibleGroups
			.flatMap((g) => g.orders)
			.map((o) => ({
				Timestamp: api.formatDate(o.timestamp),
				"DO-Delivery Order No.": o.doNumber,
				"Party PO No": o.partyPoNo,
				"Party PO Date": api.formatDate(o.partyPoDate),
				"Party Names": o.partyNames,
				"Product Name": o.productName,
				"Order Qty": o.quantity,
				"Dispatched Qty": Math.round(getDispatchedQty(o) * 100) / 100,
				"Pending Qty": Math.round(getPendingQty(o) * 100) / 100,
				"Order Cancel Qty": Math.round(getCancelledQty(o) * 100) / 100,
				"Total PO Value": o.totalPoValue,
				"Sales Person": o.salesPersonName,
			}));

	// Dropdown Options strictly synchronized with Google Sheet Master tab
	const firmOptions = useMemo(() => {
		const masterFirms = getMasterOptions(["Firm Name", "FirmName", "Firm"], []);
		const existing = orders.map((o) => o.firmName).filter(Boolean);
		return Array.from(new Set([...masterFirms, ...existing]));
	}, [masterData, orders]);

	const transportOptions = useMemo(() => {
		const masterTransport = getMasterOptions(
			["Type Of Transporting", "Transporting", "Transportation", "Transport"],
			[],
		);
		const existing = orders.map((o) => o.typeOfTransporting).filter(Boolean);
		return Array.from(new Set([...masterTransport, ...existing]));
	}, [masterData, orders]);

	const categoryOptions = useMemo(() => {
		return getMasterOptions(
			["Customer Category", "Category", "CustomerCategory"],
			[],
		);
	}, [masterData]);

	const measurementOptions = useMemo(() => {
		const fromMaster = getMasterOptions(
			["Type Of Measurement", "Measurement", "Unit", "UOM"],
			[],
		);
		if (fromMaster.length > 0) return fromMaster;
		return ["MT", "Pcs", "Bags", "Kgs", "Tonnes", "Sqm"];
	}, [masterData]);

	const piTypeOptions = useMemo(() => {
		return getMasterOptions(["Type Of PI", "PI Type", "PI"], []);
	}, [masterData]);

	const paymentToBeTakenOptions = useMemo(() => {
		return getMasterOptions(
			["Payment to Be Taken", "Payment Term", "Payment Terms", "Payment"],
			[],
		);
	}, [masterData]);

	const orderSourceOptions = useMemo(() => {
		return getMasterOptions(
			["Order Received From", "Received From", "Order Source"],
			[],
		);
	}, [masterData]);

	const salesPersonOptions = useMemo(() => {
		const fromMaster = getMasterOptions(
			[
				"Marketing Sales Person",
				"Marketing Sales Person",
				"Marketing Salesperson",
			],
			[],
		);
		const fromOrders = orders.map((o) => o.salesPersonName).filter(Boolean);
		return Array.from(new Set([...fromMaster, ...fromOrders]));
	}, [masterData, orders]);

	const productOptions = useMemo(() => {
		const fromMaster = getMasterOptions(
			["Product Name", "Product", "Products"],
			[],
		);
		const fromOrders = orders.map((o) => o.productName).filter(Boolean);
		return Array.from(new Set([...fromMaster, ...fromOrders]));
	}, [masterData, orders]);

	const partyNamesOptions = useMemo(() => {
		const fromMaster = getMasterOptions(
			[
				"Party Names",
				"Party Name",
				"Customer Name",
				"Party",
				"Parties",
				"Customer",
				"Customers",
			],
			[],
		);
		const fromDirectory = Object.values(masterData?._partyDirectory || {}).map(
			(p) => p.partyName,
		);
		const fromOrders = orders.map((o) => o.partyNames).filter(Boolean);
		return Array.from(
			new Set([...fromMaster, ...fromDirectory, ...fromOrders]),
		);
	}, [masterData, orders]);

	// Auto-fill GST Number and Delivery Address when Party Name is selected from Master tab
	const handlePartyNameChange = (selectedParty) => {
		const updated = {
			...formData,
			partyNames: selectedParty,
		};

		if (selectedParty) {
			const cleanKey = selectedParty.trim().toLowerCase();
			// 1. Check Master sheet directory (Party Name -> GST Number, Delivery Address)
			const directory = masterData?._partyDirectory || {};
			const fromMaster = directory[cleanKey];
			if (fromMaster) {
				if (fromMaster.gstNumber) updated.gstNumber = fromMaster.gstNumber;
				if (fromMaster.address) updated.address = fromMaster.address;
			} else {
				// Check partial match in case of minor casing/spacing differences
				const matchedKey = Object.keys(directory).find(
					(k) =>
						k === cleanKey ||
						(k.length > 3 && cleanKey.includes(k)) ||
						(cleanKey.length > 3 && k.includes(cleanKey)),
				);
				if (matchedKey && directory[matchedKey]) {
					if (directory[matchedKey].gstNumber)
						updated.gstNumber = directory[matchedKey].gstNumber;
					if (directory[matchedKey].address)
						updated.address = directory[matchedKey].address;
				} else {
					// 2. Fallback to existing orders in case entered previously
					const pastOrder = orders.find(
						(o) =>
							(o.partyNames || "").trim().toLowerCase() === cleanKey &&
							(o.gstNumber || o.address),
					);
					if (pastOrder) {
						if (pastOrder.gstNumber) updated.gstNumber = pastOrder.gstNumber;
						if (pastOrder.address) updated.address = pastOrder.address;
					}
				}
			}
		}

		setFormData(updated);
	};

	const tcRequiredOptions = useMemo(() => {
		return getMasterOptions(
			["TC Required", "TC", "Test Certificate"],
			["Yes", "No"],
		);
	}, [masterData]);

	const freeReplacementOptions = useMemo(() => {
		return getMasterOptions(
			["Free Replacement (FOC)", "Free Replacement", "FOC"],
			["No", "Yes"],
		);
	}, [masterData]);

	const agentOptions = useMemo(() => {
		return getMasterOptions(
			["Is This Order Through Some Agent", "Through Agent", "Agent"],
			["No", "Yes"],
		);
	}, [masterData]);

	const retentionPaymentOptions = useMemo(() => {
		return getMasterOptions(["Retention Payment", "Retention"], ["No", "Yes"]);
	}, [masterData]);

	// Generate next sequential DO Number starting from DO-001
	const generateNextDoNumber = (existingOrders = []) => {
		if (!Array.isArray(existingOrders) || existingOrders.length === 0) {
			return "DO-001";
		}

		let maxNum = 0;
		existingOrders.forEach((o) => {
			const doStr = (o.doNumber || "").toString().trim();
			// Matches DO-001, DO-002, etc.
			const match =
				doStr.match(/DO-(?:[0-9]+-)?([0-9]+)/i) || doStr.match(/([0-9]+)$/);
			if (match && match[1]) {
				const num = parseInt(match[1], 10);
				if (!isNaN(num) && num > maxNum) {
					maxNum = num;
				}
			}
		});

		const nextNum = maxNum > 0 ? maxNum + 1 : existingOrders.length + 1;
		return `DO-${String(nextNum).padStart(3, "0")}`;
	};

	// Open Add Modal with Auto-generated DO Number (Series: DO-001, DO-002...)
	const handleOpenAdd = () => {
		const autoDo = generateNextDoNumber(orders);

		setFormData({
			...emptyOrderForm,
			doNumber: autoDo,
		});
		setProducts([{ ...emptyProductRow }]);
		setIsAddModalOpen(true);
	};

	// Submit Add Order — inserts ONE Delivery Order row per product line, all sharing
	// the same party/commercial/logistics data, with sequential auto-generated DO numbers
	const handleAddSubmit = async (e) => {
		e.preventDefault();
		setSubmitting(true);
		setError("");

		try {
			const validProducts = products.filter(
				(p) => p.productName && p.quantity && p.rateOfMaterial,
			);

			if (validProducts.length === 0) {
				setError(
					"Please add at least one product with Product Name, Quantity, and Rate Of Material.",
				);
				setSubmitting(false);
				return;
			}

			const adj = parseFloat(formData.adjustedAmount) || 0;
			let workingOrders = [...orders];
			const optimisticOrders = [];
			const assignedDoNumbers = [];

			for (const p of validProducts) {
				const nextDo = generateNextDoNumber(workingOrders);
				const q = parseFloat(p.quantity) || 0;
				const r = parseFloat(p.rateOfMaterial) || 0;
				const basicVal = Math.round(q * r);
				const totalVal =
					basicVal > 0
						? Math.round(basicVal * 1.18) + adj
						: Number(formData.totalPoValue) || 0;

				const orderData = {
					...formData,
					doNumber: nextDo,
					productName: p.productName,
					quantity: p.quantity,
					typeOfMeasurement: p.typeOfMeasurement,
					rateOfMaterial: p.rateOfMaterial,
					totalPoBasicValue: basicVal || p.totalPoBasicValue,
					basic: basicVal || p.totalPoBasicValue,
					aluminaPct: p.aluminaPct,
					ironPct: p.ironPct,
					typeOfApplication: p.typeOfApplication,
					totalPoValue: totalVal,
				};

				const res = await api.addOrder(orderData);
				if (!res || !res.success) {
					setError(
						res?.error || `Failed to add order ${nextDo} to Google Sheet.`,
					);
					setSubmitting(false);
					return;
				}

				assignedDoNumbers.push(nextDo);
				workingOrders = [...workingOrders, { doNumber: nextDo }];
				optimisticOrders.push({
					...orderData,
					orderId: nextDo,
					customerName: orderData.partyNames,
					product: orderData.productName,
					amount:
						Number(orderData.totalPoValue) ||
						Number(orderData.totalPoBasicValue) ||
						0,
					orderDate: orderData.partyPoDate,
					rowIndex: orders.length + optimisticOrders.length + 2,
				});
			}

			// Optimistically add all new rows to UI
			setOrders((prev) => [...optimisticOrders, ...prev]);

			setIsAddModalOpen(false);
			notifySuccess(
				assignedDoNumbers.length > 1
					? `${assignedDoNumbers.length} Delivery Orders added successfully: ${assignedDoNumbers.join(", ")}!`
					: `Delivery Order ${assignedDoNumbers[0]} added successfully!`,
			);

			setTimeout(() => {
				fetchOrders(false);
			}, 1500);
		} catch (err) {
			setError(err.message || "Error adding order.");
		} finally {
			setSubmitting(false);
		}
	};

	// Open View Details Modal — accepts either a single order or a group of orders
	// (multiple products submitted under the same PO) that share one Delivery Order row
	const handleOpenView = (orderOrGroup) => {
		setViewGroup(Array.isArray(orderOrGroup) ? orderOrGroup : [orderOrGroup]);
		setIsViewModalOpen(true);
	};

	return (
		<div data-workspace-tab={statusTab} className="h-full flex flex-col space-y-4 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
			{/* Sticky Page Header + Alerts + Filters (stays fixed while table scrolls) */}
			<div className="shrink-0 space-y-4">
				{/* Page Header */}
				<div className="flex items-center justify-between">
					<h1 className="text-2xl font-bold text-slate-800 m-0 flex items-center gap-2.5">
						<Package className="w-7 h-7 text-indigo-600" />
						<span>Orders Management</span>
					</h1>
				</div>

				{/* Success Notification */}
				{successNotice && (
					<div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 text-sm text-emerald-800 flex items-center gap-2">
						<CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
						<span>{successNotice}</span>
					</div>
				)}

				{/* Error Alert */}
				{error && (
					<div className="rounded-lg bg-rose-50 border border-rose-200 p-3.5 text-sm text-rose-800 flex items-center gap-2">
						<AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
						<span>{error}</span>
					</div>
				)}

				{/* Combined Search, Filter, Tabs & Actions Toolbar */}
				<div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-2xs flex items-center flex-nowrap overflow-x-auto gap-2.5">
					{/* Search */}
					<div className="relative flex-1 min-w-[180px] shrink-0">
						<div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
							<Search className="w-4 h-4" />
						</div>

						<input
							type="text"
							value={searchQuery}
							onChange={(e) => setSearchQuery(e.target.value)}
							placeholder="Search DO, PO, Party, Product..."
							className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
						/>
					</div>

					{/* Pending / History Tabs */}
					<div className="flex items-center gap-1 h-9 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs font-semibold shrink-0">
						<button
							type="button"
							hidden={!window.allowedTab("Pending")}
							onClick={() => setStatusTab("Pending")}
							className={`cursor-pointer px-3 py-1 rounded-md whitespace-nowrap transition-all outline-none focus:outline-none focus:ring-0 focus-visible:ring-0 ${
								statusTab === "Pending"
									? "bg-white text-slate-800 shadow-sm font-semibold"
									: "text-slate-600 hover:text-slate-900"
							}`}
						>
							Pending ({pendingGroups.length})
						</button>

						<button
							type="button"
							hidden={!window.allowedTab("Complete")}
							onClick={() => setStatusTab("Complete")}
							className={`cursor-pointer px-3 py-1 rounded-md whitespace-nowrap transition-all outline-none focus:outline-none focus:ring-0 focus-visible:ring-0 ${
								statusTab === "Complete"
									? "bg-white text-slate-800 shadow-sm font-semibold"
									: "text-slate-600 hover:text-slate-900"
							}`}
						>
							History ({completeGroups.length})
						</button>
					</div>

					{/* Category Filter */}
					<div className="flex items-center gap-1.5 shrink-0">
						<Filter className="w-4 h-4 text-slate-400" />

						<select
							value={categoryFilter}
							onChange={(e) => setCategoryFilter(e.target.value)}
							className="h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
						>
							<option value="All">All Categories</option>
							<option value="Steel Plant">Steel Plant</option>
							<option value="Cement">Cement</option>
							<option value="Foundry">Foundry</option>
							<option value="Power">Power</option>
							<option value="Aluminium">Aluminium</option>
							<option value="Glass">Glass</option>
						</select>
					</div>

					{/* Export, Sync & Add Order Buttons */}
					<div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
						{/* Sync Sheet */}
						<button
							type="button"
							data-workspace-refresh
							onClick={() => fetchOrders(true)}
							disabled={syncing || loading}
							className="cursor-pointer inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-white shadow-2xs transition-colors disabled:opacity-50 whitespace-nowrap"
						>
							<RefreshCw
								className={`w-3.5 h-3.5 ${
									syncing ? "animate-spin text-indigo-600" : "text-slate-500"
								}`}
							/>
							<span>{syncing ? "Refreshing..." : "Refresh"}</span>
						</button>

						{/* Export */}
						<div className="flex items-center [&_button]:h-9 [&_button]:px-3 [&_button]:py-1.5 [&_button]:text-xs [&_button]:font-medium [&_button]:rounded-lg [&_button]:whitespace-nowrap [&_svg]:w-3.5 [&_svg]:h-3.5">
							<ExportButton getRows={buildExportRows} filename="Orders" />
						</div>

						{/* Add New Order */}
						<button
							type="button"
							onClick={handleOpenAdd}
							className="cursor-pointer inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 shadow-sm transition-all whitespace-nowrap"
						>
							<Plus className="w-3.5 h-3.5" />
							<span>Add New Order</span>
						</button>
					</div>
				</div>
			</div>

			{/* Orders Table */}
			<div className="flex-1 min-h-0 min-w-0 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col p-2">
				<div className="flex-1 min-h-0 min-w-0 max-h-[290px] overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
					<table className="w-full text-left text-xs text-slate-600 border-collapse [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap [&_td]:!px-1.5 [&_th]:!px-1.5 [&_td]:!py-0 [&_th]:!py-0 [&_th]:h-[34px] [&_td]:h-[32px] [&_th]:border-r [&_td]:border-r [&_th]:border-slate-200 [&_td]:border-slate-200 [&_td]:align-middle">
						<thead className="sticky top-0 z-20 bg-slate-100 border-b border-slate-200 font-semibold text-slate-700 uppercase tracking-wider text-[11px]">
							<tr>
								<th className="sticky left-0 bg-slate-100 z-30 px-3.5 py-3 text-center whitespace-nowrap border-r border-slate-200 shadow-xs">
									Actions
								</th>
								<th className="px-3.5 py-3 whitespace-nowrap">Timestamp</th>
								<th className="px-3.5 py-3 whitespace-nowrap">
									DO-Delivery Order No.
								</th>
								<th className="px-3.5 py-3 whitespace-nowrap">
									PARTY PO NO (As Per Po Exact)
								</th>
								<th className="px-3.5 py-3 whitespace-nowrap">Party PO Date</th>
								<th className="px-3.5 py-3 whitespace-nowrap">Party Names</th>
								<th className="px-3.5 py-3 whitespace-nowrap w-[120px] min-w-[120px]">
									Product Name
								</th>
								<th className="px-3.5 py-3 whitespace-nowrap text-right">
									Order Qty
								</th>
								<th className="px-3.5 py-3 whitespace-nowrap text-right">
									Dispatched Qty
								</th>
								<th className="px-3.5 py-3 whitespace-nowrap text-right">
									Pending Qty
								</th>
								<th className="px-3.5 py-3 whitespace-nowrap text-right">
									Order Cancel Qty
								</th>
								<th className="px-3.5 py-3 whitespace-nowrap text-right">
									Total PO Value
								</th>
							</tr>
						</thead>
						<tbody className="bg-white">
							{loading ? (
								<LoadingRows columns={12} />
							) : visibleGroups.length === 0 ? (
								<tr>
									<td colSpan="12" className="py-16 text-center text-slate-400">
										<Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
										<h3 className="text-sm font-semibold text-slate-700">
											{groupedOrders.length === 0
												? "No orders recorded yet"
												: statusTab === "Pending"
													? "No pending orders"
													: "No completed orders yet"}
										</h3>
										<p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
											{searchQuery || categoryFilter !== "All"
												? "Try adjusting your search query or filters."
												: groupedOrders.length === 0
													? 'Click "+ Add New Order" above to create your first delivery order.'
													: statusTab === "Pending"
														? "Every order has been fully dispatched or cancelled."
														: "No order has reached zero pending quantity yet."}
										</p>
									</td>
								</tr>
							) : (
								pg.pageItems.map((group) => {
									const orderRows = group.orders;
									const order = orderRows[0]; // shared PO/party/commercial fields
									const isGroup = orderRows.length > 1;

									// Aggregate product-specific values across the group
									const doNumbers = orderRows
										.map((o) => o.doNumber)
										.filter(Boolean)
										.join(", ");
									const productNames = orderRows
										.map((o) => o.productName)
										.filter(Boolean);
									const sameMeasurement = orderRows.every(
										(o) => o.typeOfMeasurement === order.typeOfMeasurement,
									);
									const totalQuantity = orderRows.reduce(
										(sum, o) => sum + (Number(o.quantity) || 0),
										0,
									);
									const totalPoValueSum = orderRows.reduce(
										(sum, o) => sum + (Number(o.totalPoValue) || 0),
										0,
									);
									const dispatchedQtySum = orderRows.reduce(
										(sum, o) => sum + getDispatchedQty(o),
										0,
									);
									const pendingQtySum = orderRows.reduce(
										(sum, o) => sum + getPendingQty(o),
										0,
									);
									const cancelledQtySum = orderRows.reduce(
										(sum, o) => sum + getCancelledQty(o),
										0,
									);

									return (
										<tr
											key={group.key}
											className="group odd:bg-white even:bg-[var(--theme-wash,#F4F7FB)] hover:bg-[var(--theme-wash,#EEF2F7)] transition-colors [&>td]:shadow-[inset_0_-0.5px_0_#DBE2EA]"
										>
											{/* Sticky Actions — view only; edits happen directly in the Google Sheet */}
											<td className="sticky left-0 bg-white group-even:bg-[var(--theme-wash,#F4F7FB)] group-hover:bg-[var(--theme-wash,#EEF2F7)] z-10 px-3 py-2 text-center whitespace-nowrap border-r border-slate-200 shadow-xs">
												<button
													type="button"
													onClick={() => handleOpenView(orderRows)}
													title={
														isGroup
															? `View all ${orderRows.length} products`
															: "View Full Details"
													}
													className="cursor-pointer p-0.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors relative"
												>
													<Eye className="w-4 h-4" />
													{isGroup && (
														<span className="absolute -top-1 -right-1 flex items-center justify-center w-3.5 h-3.5 bg-indigo-600 text-white text-[9px] font-bold rounded-full">
															{orderRows.length}
														</span>
													)}
												</button>
											</td>

											{/* 0. Timestamp */}
											<td className="px-3.5 py-2 text-slate-500 text-[11px] font-mono">
												<div
													className="max-w-[160px] truncate whitespace-nowrap"
													title={api.formatDate(order.timestamp) || "—"}
												>
													{api.formatDate(order.timestamp) || "—"}
												</div>
											</td>

											{/* 1. DO-Delivery Order No. */}
											<td
												className="px-3.5 py-3 font-mono font-bold text-indigo-600 whitespace-nowrap"
												title={isGroup ? doNumbers : undefined}
											>
												{isGroup
													? `${order.doNumber} +${orderRows.length - 1}`
													: order.doNumber || "—"}
											</td>

											{/* 2. PARTY PO NO (As Per Po Exact) */}
											<td className="px-3.5 py-2 font-semibold text-slate-800">
												<div
													className="max-w-[180px] truncate whitespace-nowrap"
													title={order.partyPoNo || "—"}
												>
													{order.partyPoNo || "—"}
												</div>
											</td>

											{/* 3. Party PO Date */}
											<td className="px-3.5 py-2 text-slate-600">
												<div
													className="max-w-[130px] truncate whitespace-nowrap"
													title={api.formatDate(order.partyPoDate) || "—"}
												>
													{api.formatDate(order.partyPoDate) || "—"}
												</div>
											</td>

											{/* 4. Party Names */}
											<td className="px-3.5 py-2 font-semibold text-slate-800">
												<div
													className="max-w-[220px] truncate whitespace-nowrap"
													title={order.partyNames || "—"}
												>
													{order.partyNames || "—"}
												</div>
											</td>

											{/* 5. Product Name */}
											<td className="px-3.5 py-2 text-slate-800">
												<div
													className="w-[120px] max-w-[120px] truncate whitespace-nowrap"
													title={
														isGroup
															? productNames.join(", ")
															: order.productName || "—"
													}
												>
													{isGroup
														? `${orderRows.length} products`
														: order.productName || "—"}
												</div>
											</td>

											{/* 6. Order Qty */}
											<td className="px-3.5 py-2 text-right font-medium text-slate-800 whitespace-nowrap">
												{totalQuantity.toLocaleString("en-IN")}
												{sameMeasurement && order.typeOfMeasurement
													? ` ${order.typeOfMeasurement}`
													: ""}
											</td>

											{/* Dispatched Qty */}
											<td className="px-3.5 py-2 text-right text-slate-700 whitespace-nowrap">
												{dispatchedQtySum.toLocaleString("en-IN")}
											</td>

											{/* Pending Qty */}
											<td className="px-3.5 py-2 text-right font-semibold text-amber-600 whitespace-nowrap">
												{pendingQtySum.toLocaleString("en-IN")}
											</td>

											{/* Order Cancel Qty */}
											<td className="px-3.5 py-2 text-right font-semibold text-rose-600 whitespace-nowrap">
												{cancelledQtySum
													? cancelledQtySum.toLocaleString("en-IN")
													: "—"}
											</td>

											{/* Total PO Value */}
											<td className="px-3.5 py-3 text-right font-bold text-slate-900 whitespace-nowrap">
												{totalPoValueSum
													? `₹${totalPoValueSum.toLocaleString("en-IN")}`
													: "—"}
											</td>
										</tr>
									);
								})
							)}
						</tbody>
					</table>
				</div>

				<div className="shrink-0 bg-white pt-2">
					<Pagination {...pg} />
				</div>
			</div>

			{/* =========================================================================
          ADD ORDER MODAL (37 Fields organized in 5 logical tabs)
          Add-only — existing rows are changed directly in the Google Sheet.
      ========================================================================= */}
			{isAddModalOpen && (
				<Modal
					isOpen={isAddModalOpen}
					onClose={() => setIsAddModalOpen(false)}
					title="Order Receipt Form"
					maxWidth="max-w-[95vw]"
				>
					<form
						onSubmit={handleAddSubmit}
						className="order-entry-form space-y-2 min-w-0 max-w-full [&_label]:whitespace-nowrap [&_label]:overflow-hidden [&_label]:text-ellipsis [&_label]:text-xs [&_input]:min-w-0 [&_input]:max-w-full"
					>
						<style>{ORDER_FORM_CSS}</style>
						{/* SECTION 1: PO & GENERAL INFO */}
						<div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200 space-y-2">
							<h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700 pb-2 border-b border-slate-200 flex items-center gap-2">
								<FileText className="w-4 h-4 text-indigo-600" />
								<span>1. PO & General Information</span>
							</h4>
							<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
								<div>
									<label
										title="PARTY PO NO (As Per Po Exact) *"
										className="block text-xs font-semibold text-slate-700 mb-1 whitespace-nowrap overflow-hidden text-ellipsis"
									>
										PARTY PO NO (As Per Po Exact) *
									</label>
									<input
										type="text"
										required
										value={formData.partyPoNo}
										onChange={(e) =>
											setFormData({ ...formData, partyPoNo: e.target.value })
										}
										className="w-full px-2.5 py-1.5 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
									/>
								</div>

								<div>
									<label
										title="Party PO Date *"
										className="block text-xs font-semibold text-slate-700 mb-1 whitespace-nowrap overflow-hidden text-ellipsis"
									>
										Party PO Date *
									</label>
									<input
										type="date"
										required
										value={formData.partyPoDate}
										onChange={(e) =>
											setFormData({ ...formData, partyPoDate: e.target.value })
										}
										className="w-full px-2.5 py-1.5 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
									/>
								</div>

								<div>
									<label
										title="Reference No."
										className="block text-xs font-semibold text-slate-700 mb-1 whitespace-nowrap overflow-hidden text-ellipsis"
									>
										Reference No.
									</label>
									<input
										type="text"
										value={formData.referenceNo}
										onChange={(e) =>
											setFormData({ ...formData, referenceNo: e.target.value })
										}
										className="w-full px-2.5 py-1.5 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
									/>
								</div>

								<div>
									<OrderSelect
										label="Marketing Sales Person"
										required
										options={salesPersonOptions}
										value={formData.salesPersonName}
										onChange={(val) =>
											setFormData({ ...formData, salesPersonName: val })
										}
										placeholder="Select or search Sales Person..."
										searchPlaceholder="Type to search sales person..."
										allowCustom={true}
									/>
								</div>

								<div>
									<OrderSelect
										label="Firm Name"
										required
										options={firmOptions}
										value={formData.firmName}
										onChange={(val) =>
											setFormData({ ...formData, firmName: val })
										}
										placeholder="Select or search Firm Name..."
										searchPlaceholder="Type to search firm name..."
										allowCustom={true}
									/>
								</div>
							</div>
						</div>

						{/* SECTION 2: CUSTOMER / PARTY DETAILS */}
						<div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200 space-y-2">
							<h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700 pb-2 border-b border-slate-200 flex items-center gap-2">
								<Building2 className="w-4 h-4 text-indigo-600" />
								<span>2. Customer / Party Details</span>
							</h4>
							<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
								<div>
									<OrderSelect
										label="Party Names"
										required
										options={partyNamesOptions}
										value={formData.partyNames}
										onChange={handlePartyNameChange}
										placeholder="Select or search Party Name..."
										searchPlaceholder="Type to search party / customer name..."
										allowCustom={true}
									/>
								</div>

								<div>
									<OrderSelect
										label="Customer Category"
										options={categoryOptions}
										value={formData.customerCategory}
										onChange={(val) =>
											setFormData({ ...formData, customerCategory: val })
										}
										placeholder="Select Customer Category..."
										searchPlaceholder="Type to search category..."
										allowCustom={true}
									/>
								</div>

								<div>
									<label
										title="GST Number"
										className="block text-xs font-semibold text-slate-700 mb-1 whitespace-nowrap overflow-hidden text-ellipsis"
									>
										GST Number
									</label>
									<input
										type="text"
										value={formData.gstNumber}
										onChange={(e) =>
											setFormData({ ...formData, gstNumber: e.target.value })
										}
										placeholder="20AAACT2727Q1ZM"
										className="w-full px-2.5 py-1.5 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
									/>
								</div>

								<div>
									<label
										title="Contact Person Name"
										className="block text-xs font-semibold text-slate-700 mb-1 whitespace-nowrap overflow-hidden text-ellipsis"
									>
										Contact Person Name
									</label>
									<input
										type="text"
										value={formData.contactPersonName}
										onChange={(e) =>
											setFormData({
												...formData,
												contactPersonName: e.target.value,
											})
										}
										className="w-full px-2.5 py-1.5 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
									/>
								</div>

								<div>
									<label
										title="Contact Person WhatsApp No."
										className="block text-xs font-semibold text-slate-700 mb-1 whitespace-nowrap overflow-hidden text-ellipsis"
									>
										Contact Person WhatsApp No.
									</label>
									<input
										type="text"
										value={formData.contactPersonWhatsapp}
										onChange={(e) =>
											setFormData({
												...formData,
												contactPersonWhatsapp: e.target.value,
											})
										}
										className="w-full px-2.5 py-1.5 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
									/>
								</div>

								<div>
									<OrderSelect
										label="Order Received From"
										options={orderSourceOptions}
										value={formData.orderReceivedFrom}
										onChange={(val) =>
											setFormData({ ...formData, orderReceivedFrom: val })
										}
										placeholder="Select or search source..."
										searchPlaceholder="Type to search source..."
										allowCustom={true}
									/>
								</div>

								<div>
									<OrderSelect
										label="Is This Order Through Some Agent"
										options={agentOptions}
										value={formData.isThroughAgent}
										onChange={(val) =>
											setFormData({ ...formData, isThroughAgent: val })
										}
										placeholder="Select Yes/No..."
										searchPlaceholder="Search..."
										allowCustom={false}
									/>
								</div>

								<div>
									<label
										title="Delivery Address"
										className="block text-xs font-semibold text-slate-700 mb-1 whitespace-nowrap overflow-hidden text-ellipsis"
									>
										Delivery Address
									</label>
									<textarea
										rows="1"
										value={formData.address}
										onChange={(e) =>
											setFormData({ ...formData, address: e.target.value })
										}
										placeholder="Full plant/site address..."
										className="w-full px-2.5 py-1.5 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
									/>
								</div>
							</div>
						</div>

						{/* SECTION 3: PRODUCT & TECHNICAL SPECS */}
						<div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200 space-y-2">
							<div className="flex items-center justify-between pb-2 border-b border-slate-200">
								<h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700 flex items-center gap-2">
									<Layers className="w-4 h-4 text-indigo-600" />
									<span>3. Product & Technical Specifications</span>
								</h4>
								<button
									type="button"
									onClick={handleAddProductRow}
									disabled={products.length >= 20}
									className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-indigo-700 hover:bg-indigo-50 shadow-2xs disabled:opacity-50"
								>
									<Plus className="w-3.5 h-3.5" />
									Add Product
								</button>
							</div>

							<div className="space-y-4">
								{products.map((p, idx) => (
									<div
										key={idx}
										className="p-3.5 bg-white border border-slate-200 rounded-xl shadow-2xs space-y-3 relative"
									>
										<div className="flex items-center justify-between">
											<span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
												Product {idx + 1}
											</span>
											{products.length > 1 && (
												<button
													type="button"
													onClick={() => handleRemoveProductRow(idx)}
													className="text-rose-400 hover:text-rose-600 transition-colors p-0.5 rounded"
													title="Remove Product"
												>
													<Trash2 className="w-3.5 h-3.5" />
												</button>
											)}
										</div>

										<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
											<div>
												<OrderSelect
													label="Product Name"
													required
													options={productOptions}
													value={p.productName}
													onChange={(val) =>
														handleProductFieldChange(idx, "productName", val)
													}
													placeholder="Select or search Product Name..."
													searchPlaceholder="Type to search product..."
													allowCustom={true}
												/>
											</div>

											<div>
												<label
													title="Quantity *"
													className="block text-xs font-semibold text-slate-700 mb-1 whitespace-nowrap overflow-hidden text-ellipsis"
												>
													Quantity *
												</label>
												<input
													type="number"
													min="1"
													required
													value={p.quantity}
													onChange={(e) =>
														handleProductFieldChange(
															idx,
															"quantity",
															e.target.value,
														)
													}
													placeholder="1200"
													className="w-full px-2.5 py-1.5 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
												/>
											</div>

											<div>
												<OrderSelect
													label="Type Of Measurement"
													required
													options={measurementOptions}
													value={p.typeOfMeasurement}
													onChange={(val) =>
														handleProductFieldChange(
															idx,
															"typeOfMeasurement",
															val,
														)
													}
													placeholder="Select measurement unit..."
													searchPlaceholder="Type to search unit..."
													allowCustom={true}
												/>
											</div>

											<div>
												<label
													title="Rate Of Material (₹) *"
													className="block text-xs font-semibold text-slate-700 mb-1 whitespace-nowrap overflow-hidden text-ellipsis"
												>
													Rate Of Material (₹) *
												</label>
												<input
													type="number"
													min="0"
													required
													value={p.rateOfMaterial}
													onChange={(e) =>
														handleProductFieldChange(
															idx,
															"rateOfMaterial",
															e.target.value,
														)
													}
													placeholder="300"
													className="w-full px-2.5 py-1.5 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
												/>
											</div>

											<div>
												<label
													title="Total PO Basic Value (Auto: Qty × Rate)"
													className="block text-xs font-semibold text-slate-700 mb-1 whitespace-nowrap overflow-hidden text-ellipsis"
												>
													Total PO Basic Value (Auto: Qty × Rate)
												</label>
												<input
													type="number"
													readOnly
													value={p.totalPoBasicValue}
													className="w-full px-2.5 py-1.5 text-xs h-8 bg-slate-100 border border-slate-300 rounded-lg font-bold text-slate-800"
												/>
											</div>

											<div>
												<label
													title="Alumina%"
													className="block text-xs font-semibold text-slate-700 mb-1 whitespace-nowrap overflow-hidden text-ellipsis"
												>
													Alumina%
												</label>
												<input
													type="text"
													value={p.aluminaPct}
													onChange={(e) =>
														handleProductFieldChange(
															idx,
															"aluminaPct",
															e.target.value,
														)
													}
													className="w-full px-2.5 py-1.5 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
												/>
											</div>

											<div>
												<label
													title="Iron%"
													className="block text-xs font-semibold text-slate-700 mb-1 whitespace-nowrap overflow-hidden text-ellipsis"
												>
													Iron%
												</label>
												<input
													type="text"
													value={p.ironPct}
													onChange={(e) =>
														handleProductFieldChange(
															idx,
															"ironPct",
															e.target.value,
														)
													}
													className="w-full px-2.5 py-1.5 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
												/>
											</div>

											<div>
												<label
													title="Type Of Application"
													className="block text-xs font-semibold text-slate-700 mb-1 whitespace-nowrap overflow-hidden text-ellipsis"
												>
													Type Of Application
												</label>
												<input
													type="text"
													value={p.typeOfApplication}
													onChange={(e) =>
														handleProductFieldChange(
															idx,
															"typeOfApplication",
															e.target.value,
														)
													}
													className="w-full px-2.5 py-1.5 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
												/>
											</div>
											<div>
												<OrderSelect
													label="TC Required"
													options={tcRequiredOptions}
													value={formData.tcRequired}
													onChange={(val) =>
														setFormData({ ...formData, tcRequired: val })
													}
													placeholder="Select..."
													searchPlaceholder="Search..."
													allowCustom={false}
												/>
											</div>
											<div>
												<OrderSelect
													label="Free Replacement (FOC)"
													options={freeReplacementOptions}
													value={formData.freeReplacementFoc}
													onChange={(val) =>
														setFormData({
															...formData,
															freeReplacementFoc: val,
														})
													}
													placeholder="Select..."
													searchPlaceholder="Search..."
													allowCustom={false}
												/>
											</div>
										</div>
									</div>
								))}
							</div>
						</div>

						{/* SECTION 4: COMMERCIAL & PAYMENT TERMS */}
						<div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200 space-y-2">
							<h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700 pb-2 border-b border-slate-200 flex items-center gap-2">
								<IndianRupee className="w-4 h-4 text-indigo-600" />
								<span>4. Commercial & Payment Terms</span>
							</h4>
							<div className="grid grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-start gap-3">
								<div className="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
									<div>
										<OrderSelect
											label="Type Of PI"
											required
											options={piTypeOptions}
											value={formData.typeOfPi}
											onChange={(val) =>
												setFormData({ ...formData, typeOfPi: val })
											}
											placeholder="Select or search PI Type..."
											searchPlaceholder="Type to search PI type..."
											allowCustom={true}
										/>
									</div>

									<div>
										<OrderSelect
											label="Payment to Be Taken"
											required
											options={paymentToBeTakenOptions}
											value={formData.paymentToBeTaken}
											onChange={(val) =>
												setFormData({ ...formData, paymentToBeTaken: val })
											}
											placeholder="Select or search payment term..."
											searchPlaceholder="Type to search term..."
											allowCustom={true}
										/>
									</div>

									<div>
										<label
											title="Advance Amount (₹)"
											className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1"
										>
											Advance Amount (₹)
										</label>
										<input
											type="number"
											value={formData.advance}
											onChange={(e) =>
												setFormData({ ...formData, advance: e.target.value })
											}
											placeholder="0"
											className="w-full px-2.5 py-1 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
										/>
									</div>

									<div>
										<label
											title="Lead Time For Collection Of Final Payment"
											className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1"
										>
											Lead Time For Collection Of Final Payment
										</label>
										<input
											type="text"
											value={formData.leadTimeFinalPayment}
											onChange={(e) =>
												setFormData({
													...formData,
													leadTimeFinalPayment: e.target.value,
												})
											}
											className="w-full px-2.5 py-1 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
										/>
									</div>

									<div>
										<OrderSelect
											label="Retention Payment (Yes / No)"
											options={retentionPaymentOptions}
											value={formData.retentionPayment}
											onChange={(val) =>
												setFormData({ ...formData, retentionPayment: val })
											}
											placeholder="Select..."
											searchPlaceholder="Search..."
											allowCustom={false}
										/>
									</div>

									<div>
										<label
											title="Retention Percentage (%)"
											className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1"
										>
											Retention Percentage (%)
										</label>
										<input
											type="text"
											value={formData.retentionPercentage}
											onChange={(e) =>
												setFormData({
													...formData,
													retentionPercentage: e.target.value,
												})
											}
											className="w-full px-2.5 py-1 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
										/>
									</div>

									<div>
										<label
											title="Lead Time for Retention"
											className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1"
										>
											Lead Time for Retention
										</label>
										<input
											type="text"
											value={formData.leadTimeRetention}
											onChange={(e) =>
												setFormData({
													...formData,
													leadTimeRetention: e.target.value,
												})
											}
											className="w-full px-2.5 py-1 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
										/>
									</div>
								</div>
								<div className="min-w-0 bg-white border border-slate-200 rounded-lg p-2 space-y-2">
									<h5 className="text-xs font-bold text-slate-700 border-b border-slate-200 pb-2">
										Amount Summary
									</h5>
									<div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2">
										<label
											title="Basic Amount (₹)"
											className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-0"
										>
											Basic Amount (₹)
										</label>
										<input
											type="number"
											value={formData.basic}
											onChange={(e) =>
												setFormData({ ...formData, basic: e.target.value })
											}
											placeholder="0"
											className="w-full min-w-0 text-left px-2.5 py-1 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
										/>
									</div>
									<div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2">
										<label
											className="text-xs font-semibold text-slate-700"
											title="GST (18%)"
										>
											GST (18%)
										</label>
										<input
											aria-label="GST (18%)"
											readOnly
											value={Math.round((Number(formData.basic) || 0) * 0.18)}
											className="w-full min-w-0 h-8 px-2 text-xs text-left bg-slate-100 border border-slate-300 rounded-lg"
										/>
									</div>
									<div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2">
										<label
											title="Adjusted Amount (₹)"
											className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-0"
										>
											Adjusted Amount (₹)
										</label>
										<input
											type="number"
											value={formData.adjustedAmount}
											onChange={(e) =>
												setFormData({
													...formData,
													adjustedAmount: e.target.value,
												})
											}
											placeholder="0"
											className="w-full min-w-0 text-left px-2.5 py-1 text-xs h-8 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
										/>
									</div>
									<div className="border-t border-slate-200 pt-2">
										<div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2">
											<label
												title="Total PO Value (₹) *"
												className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-0"
											>
												Total PO Value (₹) *
											</label>
											<input
												type="number"
												required
												value={formData.totalPoValue}
												onChange={(e) =>
													setFormData({
														...formData,
														totalPoValue: e.target.value,
													})
												}
												placeholder="Total invoice amount"
												className="w-full min-w-0 text-left px-2.5 py-1 text-xs h-8 bg-white border border-indigo-300 rounded-lg font-bold text-indigo-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
											/>
										</div>
									</div>
								</div>
							</div>
						</div>

						{/* SECTION 5: LOGISTICS & SPECIAL NOTES */}
						<div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200 space-y-2">
							<h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700 pb-2 border-b border-slate-200 flex items-center gap-2">
								<Truck className="w-4 h-4 text-indigo-600" />
								<span>5. Logistics & Special Notes</span>
							</h4>
							<div className="grid grid-cols-1 md:grid-cols-3 gap-2 items-start">
								<div>
									<OrderSelect
										label="Type Of Transporting"
										options={transportOptions}
										value={formData.typeOfTransporting}
										onChange={(val) =>
											setFormData({ ...formData, typeOfTransporting: val })
										}
										placeholder="Select or search transport mode..."
										searchPlaceholder="Type to search transporting..."
										allowCustom={true}
									/>
								</div>

								<div>
									<OrderCompactUpload
										value={formData.uploadSo}
										onChange={(url) =>
											setFormData((prev) => ({ ...prev, uploadSo: url }))
										}
									/>
								</div>
								<div className="min-w-0">
									<label
										htmlFor="order-direct-link"
										className="block text-xs font-semibold text-slate-700 mb-1"
									>
										or Paste Direct Link (URL)
									</label>
									<div className="order-direct-wrap">
										<input
											id="order-direct-link"
											type="text"
											inputMode="url"
											placeholder="https://..."
											value={formData.uploadSo || ""}
											onChange={(e) =>
												setFormData((prev) => ({
													...prev,
													uploadSo: e.target.value,
												}))
											}
											className="w-full min-w-0 h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
										/>
										{formData.uploadSo && (
											<button
												type="button"
												className="order-clear"
												aria-label="Clear document link"
												onClick={() =>
													setFormData((prev) => ({ ...prev, uploadSo: "" }))
												}
											>
												×
											</button>
										)}
									</div>
								</div>

								<div className="md:col-span-3">
									<label
										title="Specific Concern / Special Instructions"
										className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1"
									>
										Specific Concern / Special Instructions
									</label>
									<textarea
										rows="2"
										value={formData.specificConcern}
										onChange={(e) =>
											setFormData({
												...formData,
												specificConcern: e.target.value,
											})
										}
										placeholder="Special packing instructions, moisture protection, delivery time window, etc."
										className="w-full px-2.5 py-1 text-xs min-h-12 bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
									/>
								</div>
							</div>
						</div>

						{/* Bottom Sticky Action Bar */}

						<div
							className="sticky bottom-0 flex items-center justify-end gap-3 bg-white border-t border-slate-200 px-6 py-4"
							style={{
								position: "sticky",
								bottom: "-24px",
								background: "var(--theme-surface)",
								zIndex: 50,
								marginLeft: "-24px",
								marginRight: "-24px",
								marginBottom: "-24px",
								boxShadow: "0 -5px 15px rgba(0,0,0,0.04)",
							}}
						>
							<button
								type="button"
								onClick={() => setIsAddModalOpen(false)}
								className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
							>
								Cancel
							</button>
							<button
								type="submit"
								disabled={submitting}
								className="px-6 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm shadow-indigo-200 disabled:opacity-50 transition-colors"
							>
								{submitting ? "Saving..." : "Save Order to Sheet"}
							</button>
						</div>
					</form>
				</Modal>
			)}

			{/* =========================================================================
          VIEW FULL DETAILS MODAL (Read-Only Summary of all 37 Fields)
      ========================================================================= */}
			<Modal
				isOpen={isViewModalOpen}
				onClose={() => setIsViewModalOpen(false)}
				title={`Delivery Order Details: ${viewGroup[0]?.doNumber}${viewGroup.length > 1 ? ` + ${viewGroup.length - 1} more` : ""}`}
				maxWidth="max-w-[95vw]"
			>
				{viewGroup.length > 0 &&
					(() => {
						const primary = viewGroup[0];
						const isGroup = viewGroup.length > 1;
						const totalPoValueSum = viewGroup.reduce(
							(sum, o) => sum + (Number(o.totalPoValue) || 0),
							0,
						);
						const basicSum = viewGroup.reduce(
							(sum, o) => sum + (Number(o.basic) || 0),
							0,
						);

						return (
							<div className="space-y-6 text-sm text-slate-700">
								{/* Section 1 */}
								<div>
									<h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-lg mb-3">
										1. Order & PO Identification
									</h4>
									<div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
										<div>
											<span className="text-slate-400">
												DO Number{isGroup ? "s" : ""}:
											</span>{" "}
											<strong className="font-mono text-indigo-600 block text-sm">
												{viewGroup.map((o) => o.doNumber).join(", ")}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">Party PO No:</span>{" "}
											<strong className="text-slate-800 block text-sm">
												{primary.partyPoNo || "—"}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">Party PO Date:</span>{" "}
											<strong className="text-slate-800 block">
												{api.formatDate(primary.partyPoDate) || "—"}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">Reference No:</span>{" "}
											<strong className="text-slate-800 block">
												{primary.referenceNo || "—"}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">Firm Name:</span>{" "}
											<strong className="text-slate-800 block">
												{primary.firmName || "—"}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">Sales Person:</span>{" "}
											<strong className="text-slate-800 block">
												{primary.salesPersonName || "—"}
											</strong>
										</div>
									</div>
								</div>

								{/* Section 2 */}
								<div>
									<h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-lg mb-3">
										2. Customer / Party Information
									</h4>
									<div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
										<div className="sm:col-span-2">
											<span className="text-slate-400">Party Name:</span>{" "}
											<strong className="text-slate-800 block text-sm">
												{primary.partyNames}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">Category:</span>{" "}
											<strong className="text-slate-800 block">
												{primary.customerCategory || "—"}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">Contact Person:</span>{" "}
											<strong className="text-slate-800 block">
												{primary.contactPersonName || "—"}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">WhatsApp No:</span>{" "}
											<strong className="text-slate-800 block">
												{primary.contactPersonWhatsapp || "—"}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">GST Number:</span>{" "}
											<strong className="text-slate-800 font-mono block">
												{primary.gstNumber || "—"}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">
												Order Received From:
											</span>{" "}
											<strong className="text-slate-800 block">
												{primary.orderReceivedFrom || "—"}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">Through Agent:</span>{" "}
											<strong className="text-slate-800 block">
												{primary.isThroughAgent || "No"}
											</strong>
										</div>
										<div className="sm:col-span-3">
											<span className="text-slate-400">Delivery Address:</span>{" "}
											<span className="text-slate-800 block">
												{primary.address || "—"}
											</span>
										</div>
									</div>
								</div>

								{/* Section 3 */}
								<div>
									<h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-lg mb-3">
										3. Product{isGroup ? `s (${viewGroup.length})` : ""} &
										Specifications
									</h4>
									<div className="space-y-2.5">
										{viewGroup.map((p, idx) => (
											<div
												key={p.rowIndex ?? idx}
												className="border border-slate-200 rounded-lg p-3 bg-slate-50/50"
											>
												{isGroup && (
													<div className="mb-2">
														<span className="font-mono font-bold text-indigo-600 text-xs">
															{p.doNumber}
														</span>
													</div>
												)}
												<div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
													<div className="sm:col-span-2">
														<span className="text-slate-400">Product:</span>{" "}
														<strong className="text-slate-800 block text-sm">
															{p.productName}
														</strong>
													</div>
													<div>
														<span className="text-slate-400">Quantity:</span>{" "}
														<strong className="text-slate-800 block">
															{p.quantity} {p.typeOfMeasurement || "MT"}
														</strong>
													</div>
													<div>
														<span className="text-slate-400">
															Rate of Material:
														</span>{" "}
														<strong className="text-slate-800 block">
															₹{p.rateOfMaterial}
														</strong>
													</div>
													<div>
														<span className="text-slate-400">Alumina%:</span>{" "}
														<strong className="text-slate-800 block">
															{p.aluminaPct || "—"}
														</strong>
													</div>
													<div>
														<span className="text-slate-400">Iron%:</span>{" "}
														<strong className="text-slate-800 block">
															{p.ironPct || "—"}
														</strong>
													</div>
													<div>
														<span className="text-slate-400">Application:</span>{" "}
														<strong className="text-slate-800 block">
															{p.typeOfApplication || "—"}
														</strong>
													</div>
													<div>
														<span className="text-slate-400">Basic Value:</span>{" "}
														<strong className="text-slate-800 block">
															₹
															{Number(p.totalPoBasicValue || 0).toLocaleString(
																"en-IN",
															)}
														</strong>
													</div>
												</div>
											</div>
										))}
									</div>
									<div className="grid grid-cols-2 gap-3 text-xs mt-3">
										<div>
											<span className="text-slate-400">TC Required:</span>{" "}
											<strong className="text-slate-800 block">
												{primary.tcRequired || "No"}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">
												Free Replacement (FOC):
											</span>{" "}
											<strong className="text-slate-800 block">
												{primary.freeReplacementFoc || "No"}
											</strong>
										</div>
									</div>
								</div>

								{/* Section 4 */}
								<div>
									<h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-lg mb-3">
										4. Commercial & Payment Terms
									</h4>
									<div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
										<div>
											<span className="text-slate-400">
												Total PO Value{isGroup ? " (All Products)" : ""}:
											</span>{" "}
											<strong className="text-indigo-900 block text-base font-bold">
												₹{totalPoValueSum.toLocaleString("en-IN")}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">Type Of PI:</span>{" "}
											<strong className="text-slate-800 block">
												{primary.typeOfPi || "—"}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">
												Payment to Be Taken:
											</span>{" "}
											<strong className="text-slate-800 block">
												{primary.paymentToBeTaken || "—"}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">Advance:</span>{" "}
											<strong className="text-emerald-700 block">
												₹{Number(primary.advance || 0).toLocaleString("en-IN")}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">
												Basic{isGroup ? " (Sum)" : ""}:
											</span>{" "}
											<strong className="text-slate-800 block">
												₹{basicSum.toLocaleString("en-IN")}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">Adjusted Amount:</span>{" "}
											<strong className="text-slate-800 block">
												₹
												{Number(primary.adjustedAmount || 0).toLocaleString(
													"en-IN",
												)}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">
												Lead Time for Final Payment:
											</span>{" "}
											<strong className="text-slate-800 block">
												{primary.leadTimeFinalPayment || "—"}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">Retention:</span>{" "}
											<strong className="text-slate-800 block">
												{primary.retentionPayment || "No"} (
												{primary.retentionPercentage || "0%"})
											</strong>
										</div>
										<div>
											<span className="text-slate-400">
												Lead Time for Retention:
											</span>{" "}
											<strong className="text-slate-800 block">
												{primary.leadTimeRetention || "—"}
											</strong>
										</div>
									</div>
								</div>

								{/* Section 5 */}
								<div>
									<h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-lg mb-3">
										5. Logistics & Special Notes
									</h4>
									<div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
										<div>
											<span className="text-slate-400">Transporting:</span>{" "}
											<strong className="text-slate-800 block">
												{primary.typeOfTransporting || "—"}
											</strong>
										</div>
										<div>
											<span className="text-slate-400">SO Document:</span>
											{primary.uploadSo ? (
												<a
													href={primary.uploadSo}
													target="_blank"
													rel="noreferrer"
													className="text-indigo-600 hover:underline flex items-center gap-1 mt-0.5"
												>
													<span>View Attached SO</span>
													<ExternalLink className="w-3 h-3" />
												</a>
											) : (
												<span className="text-slate-400 block">
													No SO uploaded
												</span>
											)}
										</div>
										<div className="sm:col-span-2">
											<span className="text-slate-400">Specific Concern:</span>{" "}
											<p className="text-slate-700 bg-slate-50 p-2 rounded mt-0.5">
												{primary.specificConcern || "None"}
											</p>
										</div>
									</div>
								</div>

								<div className="flex justify-end pt-3 border-t border-slate-100">
									<button
										type="button"
										onClick={() => setIsViewModalOpen(false)}
										className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
									>
										Close
									</button>
								</div>
							</div>
						);
					})()}
			</Modal>
		</div>
	);
}
