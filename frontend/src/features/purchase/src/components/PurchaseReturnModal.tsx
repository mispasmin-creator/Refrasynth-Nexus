import { closeOnBackdropClick } from "../utils/modal";
import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, ExternalLink, X } from "lucide-react";
import type {
	AccountsRecord,
	DeliveryRecord,
	MaterialReceiptRecord,
	PoRecord,
	PurchaseReturnInput,
	PurchaseReturnRecord,
} from "../types";
import {
	nextReturnNumber,
	purchaseReturnLiftOptions,
	returnedQuantity,
} from "../utils/purchaseReturn";
import { apiClient } from "../services/api";
import { MismatchRemark } from "./MismatchRemark";

interface PurchaseReturnModalProps {
	initialReturn?: PurchaseReturnRecord;
	accounts?: AccountsRecord[];
	returns: PurchaseReturnRecord[];
	deliveries: DeliveryRecord[];
	receipts: MaterialReceiptRecord[];
	pos: PoRecord[];
	transporters?: string[];
	onClose: () => void;
	onSave: (data: PurchaseReturnInput) => Promise<void>;
	onUpload: (
		file: File,
	) => Promise<{ success: boolean; fileId?: string; fileUrl: string }>;
}

const inputClass =
	"w-full min-w-0 rounded-[var(--radius-control)] border border-slate-200 bg-white h-[34px] px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20";
const normalize = (value: string) =>
	String(value || "")
		.trim()
		.toLowerCase();

function Field({
	label,
	children,
}: {
	label: string;
	children: React.ReactNode;
}) {
	return (
		<label className="block min-w-0 space-y-1">
			<span className="block text-xs font-semibold text-slate-700">
				{label}
			</span>
			{children}
		</label>
	);
}

function ReadOnlyField({
	label,
	value,
}: {
	label: string;
	value: string | number;
}) {
	return (
		<Field label={label}>
			<input readOnly value={value} className={`${inputClass} bg-slate-50`} />
		</Field>
	);
}

function DocumentField({
	label,
	url,
	empty,
}: {
	label: string;
	url: string;
	empty: string;
}) {
	return (
		<div className="min-w-0 space-y-1">
			<p className="text-xs font-semibold text-slate-700">{label}</p>
			{url ? (
				<a
					href={url}
					target="_blank"
					rel="noopener noreferrer"
					className={`${inputClass} flex items-center justify-between gap-2 bg-slate-50 text-blue-700`}
				>
					View {label}
					<ExternalLink className="w-3.5 h-3.5 shrink-0" />
				</a>
			) : (
				<input
					aria-label={label}
					readOnly
					placeholder={empty}
					className={`${inputClass} bg-slate-50 italic`}
				/>
			)}
		</div>
	);
}

export const PurchaseReturnModal: React.FC<PurchaseReturnModalProps> = ({
	initialReturn,
	accounts = [],
	returns,
	deliveries,
	receipts,
	pos,
	transporters = [],
	onClose,
	onSave,
	onUpload,
}) => {
	const formRef = useRef<HTMLFormElement>(null);
	const [requestId] = useState(() => crypto.randomUUID());
	const eligibleLifts = purchaseReturnLiftOptions(accounts, deliveries);
	// An incoming PR keeps its own lift even when Mismatch routing hides it from Accounts.
	const incomingDelivery = initialReturn
		? deliveries.find(
				(item) =>
					normalize(item.liftNumber) === normalize(initialReturn.liftNumber),
			)
		: undefined;
	const initialDelivery =
		eligibleLifts.find(
			(item) =>
				normalize(item.liftNumber) ===
				normalize(initialReturn?.liftNumber || ""),
		) || incomingDelivery;
	const initialPo = pos.find(
		(item) =>
			normalize(item.poNumber || `PO-${item.indentNumber}`) ===
				normalize(initialDelivery?.poNumber || "") ||
			normalize(item.indentNumber) ===
				normalize(initialDelivery?.poNumber || "").replace(/^po-/, ""),
	);
	const [liftNumber, setLiftNumber] = useState(initialReturn?.liftNumber || "");
	const [rate, setRate] = useState(
		initialReturn
			? String(
					initialReturn.productRate ??
						initialPo?.rate ??
						initialDelivery?.rate ??
						0,
				)
			: "",
	);
	const [quantity, setQuantity] = useState(
		initialReturn ? String(initialReturn.quantity) : "",
	);
	const [reason, setReason] = useState(initialReturn?.reason || "");
	const [billNumber, setBillNumber] = useState(
		initialReturn?.billNumber || initialDelivery?.billNo || "",
	);
	const [transporter, setTransporter] = useState(
		initialReturn?.transporterName || initialDelivery?.transporterName || "",
	);
	const [vehicle, setVehicle] = useState(
		initialReturn?.vehicleNumber || initialDelivery?.truckNo || "",
	);
	const [creditFile, setCreditFile] = useState<File | null>(null);
	const [uploadedPath, setUploadedPath] = useState("");
	const [documents, setDocuments] = useState({
		billImage: initialReturn?.billImage || "",
		weightSlip: initialReturn?.weightSlip || "",
		mismatchRemark: initialReturn?.mismatchRemark || "",
	});
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");

	const delivery =
		eligibleLifts.find(
			(item) => normalize(item.liftNumber) === normalize(liftNumber),
		) || incomingDelivery;
	const receipt = receipts.find(
		(item) => normalize(item.liftNumber) === normalize(liftNumber),
	);
	const po = delivery
		? pos.find(
				(item) =>
					normalize(item.poNumber || `PO-${item.indentNumber}`) ===
						normalize(delivery.poNumber) ||
					normalize(item.indentNumber) ===
						normalize(delivery.poNumber).replace(/^po-/, ""),
			)
		: undefined;
	const totalQty = receipt?.actualQuantity ?? 0;
	const totalReturned = delivery
		? returnedQuantity(
				returns.filter((item) => item.id !== initialReturn?.id),
				delivery.liftNumber,
			)
		: 0;
	const remaining = Math.max(0, Number((totalQty - totalReturned).toFixed(3)));

	const selectLift = (value: string) => {
		setLiftNumber(value);
		const selected = eligibleLifts.find(
			(item) => normalize(item.liftNumber) === normalize(value),
		);
		const selectedPo = pos.find(
			(item) =>
				normalize(item.poNumber || `PO-${item.indentNumber}`) ===
					normalize(selected?.poNumber || "") ||
				normalize(item.indentNumber) ===
					normalize(selected?.poNumber || "").replace(/^po-/, ""),
		);
		const selectedReceipt = receipts.find(
			(item) => normalize(item.liftNumber) === normalize(value),
		);
		setRate(selected ? String(selectedPo?.rate ?? selected.rate ?? 0) : "");
		setBillNumber(selected?.billNo || selectedReceipt?.billNumber || "");
		setTransporter(selected?.transporterName || "");
		setVehicle(selected?.truckNo || "");
		setQuantity("");
		setReason("");
		setError("");
		setCreditFile(null);
		setUploadedPath("");
		setDocuments({
			billImage: /^https?:\/\//.test(selected?.billImage || "")
				? selected!.billImage
				: "",
			weightSlip: /^https?:\/\//.test(selected?.weightSlip || "")
				? selected!.weightSlip
				: "",
			mismatchRemark: selected?.mismatchRemark || "",
		});
	};

	useEffect(() => {
		if (!delivery) return;
		let cancelled = false;
		apiClient
			.getPurchaseReturnDocuments(delivery.liftNumber)
			.then((result) => {
				if (!cancelled)
					setDocuments((current) => ({
						billImage: result.billImage || current.billImage,
						weightSlip: result.weightSlip || current.weightSlip,
						mismatchRemark: result.mismatchRemark || current.mismatchRemark,
					}));
			})
			.catch(() => {
				/* Document links do not block the return form. */
			});
		return () => {
			cancelled = true;
		};
	}, [delivery?.liftNumber]);

	useEffect(() => {
		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		const handleKey = (event: KeyboardEvent) => {
			if (event.key === "Escape" && !saving) onClose();
			if (event.key !== "Tab") return;
			const nodes = Array.from<HTMLElement>(
				formRef.current?.querySelectorAll<HTMLElement>(
					"button:not(:disabled), input:not(:disabled):not([readonly]), select:not(:disabled), a[href]",
				) || [],
			);
			const first = nodes[0];
			const last = nodes[nodes.length - 1];
			if (event.shiftKey && document.activeElement === first) {
				event.preventDefault();
				last?.focus();
			} else if (!event.shiftKey && document.activeElement === last) {
				event.preventDefault();
				first?.focus();
			}
		};
		document.addEventListener("keydown", handleKey);
		return () => {
			document.body.style.overflow = previousOverflow;
			document.removeEventListener("keydown", handleKey);
		};
	}, [onClose, saving]);

	const submit = async (event: React.FormEvent) => {
		event.preventDefault();
		const qty = Number(quantity);
		const productRate = Number(rate);
		if (!delivery || !receipt || !delivery.poNumber) {
			setError("Select a valid received Lift No.");
			return;
		}
		if (!Number.isFinite(qty) || qty <= 0 || qty > remaining) {
			setError(`Return quantity must be between 0.001 and ${remaining} MT.`);
			return;
		}
		if (!reason) {
			setError("Select a return reason.");
			return;
		}
		if (!Number.isFinite(productRate) || productRate < 0) {
			setError("Enter a valid product rate.");
			return;
		}
		setSaving(true);
		setError("");
		try {
			let creditNoteImagePath = uploadedPath;
			if (creditFile && !creditNoteImagePath) {
				const uploaded = await onUpload(creditFile);
				if (!uploaded.success || !uploaded.fileId)
					throw new Error("Credit note image upload failed. Please retry.");
				creditNoteImagePath = uploaded.fileId;
				setUploadedPath(creditNoteImagePath);
			}
			await onSave({
				returnId: initialReturn?.id,
				requestId,
				liftNumber: delivery.liftNumber,
				quantity: qty,
				reason,
				productRate,
				billNumber,
				transporterName: transporter,
				vehicleNumber: vehicle,
				creditNoteImagePath,
			});
			onClose();
		} catch (err: any) {
			setError(err.message || "Could not finalize purchase return");
		} finally {
			setSaving(false);
		}
	};

	return (
		<div
			onClick={(event) => closeOnBackdropClick(event, onClose, saving)}
			className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/45 backdrop-blur-sm p-3 sm:p-5"
		>
			<form
				ref={formRef}
				role="dialog"
				aria-modal="true"
				aria-labelledby="purchase-return-title"
				onSubmit={submit}
				className="flex w-full min-h-0 [font-family:Calibri,Arial,sans-serif] max-w-[1000px] max-h-[calc(100dvh-2.5rem)] flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--border)] bg-white shadow-[var(--shadow-modal)]"
			>
				<div className="flex shrink-0 items-start justify-between gap-4 px-5 sm:px-6 pt-4 pb-3 border-b border-slate-100">
					<div>
						<h2
							id="purchase-return-title"
							className="text-lg font-bold text-slate-900"
						>
							Purchase Return Details
						</h2>
						<p className="mt-1 text-xs text-slate-500">
							Finalize return and transport info
						</p>
					</div>
					<button
						type="button"
						disabled={saving}
						aria-label="Close purchase return form"
						onClick={onClose}
						className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer disabled:opacity-40"
					>
						<X className="w-5 h-5" />
					</button>
				</div>
				<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]">
					<fieldset disabled={saving} className="min-w-0 px-5 sm:px-6 py-4">
						{error ? (
							<p
								role="alert"
								className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
							>
								{error}
							</p>
						) : null}
						<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-3 gap-y-3">
							<ReadOnlyField
								label="PR Number"
								value={initialReturn?.returnNumber || nextReturnNumber(returns)}
							/>
							<Field label="Lift No. *">
								<input
									autoFocus
									required
									readOnly={!!initialReturn}
									list="return-lifts"
									value={liftNumber}
									autoComplete="off"
									aria-describedby="return-lift-hint"
									onChange={(event) => selectLift(event.target.value)}
									placeholder="Type or select Lift No."
									className={inputClass}
								/>
								<datalist id="return-lifts">
									{eligibleLifts.map((item) => (
										<option key={item.liftNumber} value={item.liftNumber}>
											{item.partyName} — {item.productName}
										</option>
									))}
								</datalist>
								{!initialReturn ? (
									<span
										id="return-lift-hint"
										className="block text-[10px] text-slate-500"
									>
										Search lifts in Accounts Audit, Rectify or Re-Audit.
									</span>
								) : null}
							</Field>
							<ReadOnlyField
								label="PO / Indent No. *"
								value={delivery?.poNumber || ""}
							/>
							<ReadOnlyField
								label="Party Name"
								value={delivery?.partyName || po?.partyName || ""}
							/>
							<ReadOnlyField
								label="Product Name"
								value={delivery?.productName || po?.productName || ""}
							/>
							<Field label="Product Rate">
								<input
									type="number"
									min="0"
									step="0.01"
									value={rate}
									onChange={(event) => setRate(event.target.value)}
									placeholder="₹ Rate per unit"
									className={inputClass}
								/>
							</Field>
							<ReadOnlyField
								label="Total Qty"
								value={delivery ? totalQty : ""}
							/>
							<ReadOnlyField
								label="Total Return Qty"
								value={delivery ? totalReturned : ""}
							/>
							<Field label="Return This Time *">
								<input
									required
									type="number"
									min="0.001"
									max={remaining}
									step="0.001"
									value={quantity}
									onChange={(event) => setQuantity(event.target.value)}
									placeholder="e.g. 2.5"
									className={inputClass}
								/>
								{delivery ? (
									<span className="text-[10px] text-slate-500">
										Available: {remaining} MT
									</span>
								) : null}
							</Field>
							<Field label="Return Reason *">
								<select
									required
									value={reason}
									onChange={(event) => setReason(event.target.value)}
									className={inputClass}
								>
									<option value="">Reason for return</option>
									{initialReturn?.reason &&
									![
										"Quality Rejection",
										"Wrong Material",
										"Damaged Material",
										"Excess Supply",
										"Other",
									].includes(initialReturn.reason) ? (
										<option value={initialReturn.reason}>
											{initialReturn.reason}
										</option>
									) : null}
									{[
										"Quality Rejection",
										"Wrong Material",
										"Damaged Material",
										"Excess Supply",
										"Other",
									].map((value) => (
										<option key={value}>{value}</option>
									))}
								</select>
							</Field>
							<Field label="Bill Number">
								<input
									value={billNumber}
									onChange={(event) => setBillNumber(event.target.value)}
									placeholder="Bill No."
									className={inputClass}
								/>
							</Field>
							<Field label="Transporter Name">
								<input
									list="return-transporters"
									value={transporter}
									onChange={(event) => setTransporter(event.target.value)}
									placeholder="Enter transporter"
									className={inputClass}
								/>
								<datalist id="return-transporters">
									{transporters.map((name) => (
										<option key={name} value={name} />
									))}
								</datalist>
							</Field>
							<Field label="Vehicle Number">
								<input
									value={vehicle}
									onChange={(event) =>
										setVehicle(event.target.value.toUpperCase())
									}
									placeholder="e.g. WB 12 XX XXXX"
									className={inputClass}
								/>
							</Field>
							<DocumentField
								label="Bill Image"
								url={documents.billImage}
								empty="No Bill Image available"
							/>
							<DocumentField
								label="Weight Slip"
								url={documents.weightSlip}
								empty="No Weight Slip available"
							/>
							<div className="min-w-0">
								<Field label="Credit Note Image">
									<input
										key={liftNumber}
										type="file"
										accept="image/*"
										onChange={(event) => {
											const file = event.target.files?.[0] || null;
											if (
												file &&
												(!file.type.startsWith("image/") ||
													file.size > 10 * 1024 * 1024)
											) {
												setError("Select an image up to 10 MB.");
												event.target.value = "";
												setCreditFile(null);
												setUploadedPath("");
												return;
											}
											setCreditFile(file);
											setUploadedPath("");
											setError("");
										}}
										className={`${inputClass} file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-0.5 file:text-xs file:text-blue-700`}
									/>
								</Field>
							</div>
							{documents.mismatchRemark ? (
								<div className="col-span-full rounded-lg border border-slate-200 bg-slate-50 p-3">
									<p className="mb-1 text-[10px] font-bold uppercase text-blue-700">
										Mismatch Remark
									</p>
									<MismatchRemark value={documents.mismatchRemark} />
								</div>
							) : null}
						</div>
					</fieldset>
				</div>
				<div className="flex shrink-0 justify-end gap-2 border-t border-slate-100 bg-white px-5 sm:px-6 py-4">
					<button
						type="button"
						disabled={saving}
						onClick={onClose}
						className="min-w-[100px] rounded-[var(--radius-control)] border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
					>
						Cancel
					</button>
					<button
						type="submit"
						disabled={saving || !delivery || !receipt || remaining <= 0}
						className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] px-4 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
					>
						<CheckCircle2 className="w-4 h-4 shrink-0" />
						{saving ? "Saving..." : "Finalize Purchase Return"}
					</button>
				</div>
			</form>
		</div>
	);
};
