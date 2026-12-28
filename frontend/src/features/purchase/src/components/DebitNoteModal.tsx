import React, { useEffect, useRef, useState } from 'react';
import { Save, ReceiptIndianRupee, X } from 'lucide-react';
import type { DebitNoteDetails, DebitNoteInput, DebitNoteRecord } from '../types';
import { closeOnBackdropClick } from '../utils/modal';
import { formatDateStr } from '../utils/slaCalculator';

const inputClass = 'w-full min-w-0 rounded-[var(--radius-control)] border border-[var(--border)] bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20';
const fields: Array<[keyof DebitNoteDetails, string, 'text' | 'number' | 'url']> = [
  ['liftNumber', 'Lift ID', 'text'], ['indentNumber', 'Indent Number', 'text'],
  ['returnNumber', 'Purchase Return No.', 'text'], ['firmName', 'Firm Name', 'text'],
  ['partyName', 'Party Name', 'text'], ['productName', 'Product Name', 'text'],
  ['quantity', 'Qty', 'number'], ['productRate', 'Product Rate', 'number'],
  ['billNumber', 'Bill No.', 'text'], ['billImageUrl', 'Bill Image URL', 'url'],
  ['creditNoteUrl', 'Credit Note URL', 'url'], ['transporterName', 'Transporter Name', 'text'],
  ['vehicleNumber', 'Vehicle No.', 'text'], ['quantityDifferenceStatus', 'Qty Diff Status', 'text'],
];

export const DebitNoteModal: React.FC<{
  note: DebitNoteRecord; onClose: () => void; onSave: (data: DebitNoteInput) => Promise<void>;
}> = ({ note, onClose, onSave }) => {
  const formRef = useRef<HTMLFormElement>(null);
  const [details, setDetails] = useState<DebitNoteDetails>(() => ({
    liftNumber: note.liftNumber, indentNumber: note.poNumber, returnNumber: note.returnNumber,
    firmName: '', partyName: note.partyName, productName: '', quantity: 0, productRate: 0,
    billNumber: '', billImageUrl: '', creditNoteUrl: '', transporterName: '', vehicleNumber: '',
    quantityDifferenceStatus: '', debitImageUrl: '', ...note.details,
  }));
  const [amount, setAmount] = useState(String(note.amount));
  const [reason, setReason] = useState(note.reason);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
      if (event.key !== 'Tab') return;
      const nodes = Array.from<HTMLElement>(formRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled)') || []);
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', keydown);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keydown); };
  }, [saving, onClose]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) { setError('Enter a positive Debit Amount.'); return; }
    if (!reason.trim()) { setError('Remarks are required.'); return; }
    setSaving(true); setError('');
    try {
      await onSave({ amount: Number(amount), reason: reason.trim(), details, expectedUpdatedAt: note.updatedAt });
      onClose();
    } catch (err: any) { setError(err.message || 'Could not save debit note'); }
    finally { setSaving(false); }
  };
  return <div onClick={(event) => closeOnBackdropClick(event, onClose, saving)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-sm p-3 sm:p-5">
    <form ref={formRef} onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="debit-edit-title"
      className="flex min-h-0 max-h-[calc(100dvh-2.5rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[var(--shadow-modal)]">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <h2 id="debit-edit-title" className="flex items-center gap-2 text-sm font-bold text-slate-800"><ReceiptIndianRupee className="h-4 w-4 text-indigo-600" />Edit Debit Note — {note.liftNumber || note.debitNoteNumber}</h2>
        <button type="button" disabled={saving} onClick={onClose} aria-label="Close debit note form" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <fieldset disabled={saving} className="min-w-0 space-y-4 p-5">
          {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p> : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-[10px] font-semibold text-slate-600">Timestamp<input readOnly value={formatDateStr(note.timestamp)} className={`${inputClass} bg-slate-50`} /></label>
            {fields.map(([key, label, type]) => <label key={key} className="space-y-1 text-[10px] font-semibold text-slate-600">{label}
              <input autoFocus={key === 'liftNumber'} type={type} min={type === 'number' ? 0 : undefined} step={type === 'number' ? key === 'quantity' ? '0.001' : '0.01' : undefined}
                value={details[key]} onChange={(event) => setDetails((current) => ({ ...current, [key]: type === 'number' ? event.target.value === '' ? '' : Number(event.target.value) : event.target.value }))} className={inputClass} />
            </label>)}
            <label className="space-y-1 text-[10px] font-semibold text-slate-600">Debit Amount<input required type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} className={inputClass} /></label>
            <label className="space-y-1 text-[10px] font-semibold text-slate-600">Debit Image URL<input type="url" value={details.debitImageUrl} onChange={(event) => setDetails((current) => ({ ...current, debitImageUrl: event.target.value }))} className={inputClass} /></label>
          </div>
          <label className="block space-y-1 text-[10px] font-semibold text-slate-600">Mismatch Remark<textarea readOnly rows={2} value={note.mismatchRemark || ''} className={`${inputClass} bg-slate-50`} /></label>
          <label className="block space-y-1 text-[10px] font-semibold text-slate-600">Remarks<textarea required rows={3} value={reason} onChange={(event) => setReason(event.target.value)} className={inputClass} /></label>
        </fieldset>
      </div>
      <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 px-5 py-4">
        <button type="button" disabled={saving} onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-xs text-slate-600 hover:bg-slate-50">Cancel</button>
        <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"><Save className="h-4 w-4" />{saving ? 'Saving...' : 'Save Changes'}</button>
      </div>
    </form>
  </div>;
};
