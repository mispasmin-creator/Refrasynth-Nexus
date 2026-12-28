import { closeOnBackdropClick } from '../utils/modal';
import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, PackageX, X } from 'lucide-react';
import type { MismatchAction } from '../types';

export interface MismatchReviewDetails {
  liftNumber: string;
  poNumber: string;
  partyName: string;
  product: string;
  summary: string;
  details: string;
  values: Array<number | undefined>;
  availableReturnQty: number;
}

export const MismatchReviewModal: React.FC<{
  entry: MismatchReviewDetails;
  initialAction?: 'resolve' | 'purchase_return';
  onClose: () => void;
  onAction: (action: MismatchAction, remark?: string, quantity?: number) => Promise<void>;
}> = ({ entry, initialAction, onClose, onAction }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [remark, setRemark] = useState('');
  const [selectedAction, setSelectedAction] = useState<'resolve' | 'purchase_return' | null>(initialAction || null);
  const [quantity, setQuantity] = useState(String(entry.availableReturnQty));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const format = (value: number | undefined) => value == null ? '-' : value.toLocaleString('en-IN', { maximumFractionDigits: 3 });

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
      if (event.key !== 'Tab') return;
      const nodes = Array.from<HTMLElement>(dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), textarea:not(:disabled)',
      ) || []);
      const first = nodes[0]; const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', handleKey);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener('keydown', handleKey); };
  }, [onClose, saving]);

  const submit = async (action: 'resolve' | 'purchase_return') => {
    const qty = Number(quantity);
    if (action === 'purchase_return' && !remark.trim()) { setError('Please fill the Mismatch Remark before submitting PR.'); return; }
    if (action === 'purchase_return' && (!Number.isFinite(qty) || qty <= 0 || qty > entry.availableReturnQty)) {
      setError(`For PR, enter a return quantity within ${entry.availableReturnQty} MT.`);
      return;
    }
    setSaving(true); setError('');
    try {
      await onAction(action, remark.trim(), action === 'purchase_return' ? qty : undefined);
      onClose();
    } catch (err: any) { setError(err.message || 'Could not process mismatch'); }
    finally { setSaving(false); }
  };

  return <div onClick={(event) => closeOnBackdropClick(event, onClose, saving)} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-sm">
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="mismatch-review-title"
      className="flex flex-col max-h-[90vh] w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-modal overflow-hidden">
      <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
        <div><h2 id="mismatch-review-title" className="text-lg font-bold text-slate-800">Mismatch Entry Details</h2>
          <p className="mt-1 text-xs text-slate-500">{entry.liftNumber} · {entry.poNumber}</p></div>
        <button type="button" disabled={saving} onClick={onClose} aria-label="Close mismatch review"
          className="p-1.5 text-slate-400 rounded-lg hover:bg-slate-100 cursor-pointer"><X className="w-5 h-5" /></button>
      </div>
      <div className="overflow-y-auto px-5 py-4 space-y-4">
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {[
            ['Party Name', entry.partyName], ['Product', entry.product],
            ...['Bill Rate', 'Bill Qty', 'Receive Qty', 'Diff(Rec-Bill)', 'PO Al2O3%', 'PO Fe%', 'Lab Al2O3%', 'Lab Fe%']
              .map((label, index) => [label, format(entry.values[index])]),
          ].map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2.5">
            <dt className="text-[10px] uppercase font-semibold text-slate-500">{label}</dt>
            <dd className="mt-1 font-semibold text-slate-800">{value}</dd>
          </div>)}
        </dl>
        <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
          <p className="font-bold">{entry.summary}</p><p className="mt-1">{entry.details}</p>
        </div>
        {selectedAction ? <div className="space-y-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3">
          <p className="text-xs font-bold text-indigo-700">{selectedAction === 'resolve' ? 'Resolve → Accounts Audit' : 'PR → Purchase Return'}</p>
          {selectedAction === 'purchase_return' ? (
          <label className="text-xs font-semibold text-slate-600">Return quantity (for PR)
            <input type="number" min="0.001" step="0.001" max={entry.availableReturnQty} disabled={saving}
              value={quantity} onChange={(event) => setQuantity(event.target.value)}
              className="mt-1 w-full px-3 py-2.5 border border-slate-200 rounded-lg bg-white" />
            <span className="block mt-1 text-[10px] font-normal text-slate-500">Available for return: {format(entry.availableReturnQty)} MT</span>
          </label>
          ) : null}
          <label className="block text-xs font-semibold text-slate-600">Mismatch Remark{selectedAction === 'purchase_return' ? ' *' : ''}
            <textarea autoFocus required={selectedAction === 'purchase_return'} rows={3} disabled={saving} value={remark} onChange={(event) => setRemark(event.target.value)}
              placeholder={selectedAction === 'resolve' ? 'Explain why this mismatch is being resolved...' : 'Enter the reason for sending this entry to Purchase Return...'}
              className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-lg resize-none" />
          </label>
        </div> : null}
        {error ? <p role="alert" className="text-xs text-rose-700">{error}</p> : null}
      </div>
      <div className="grid grid-cols-2 gap-3 px-5 py-4 border-t border-slate-100">
        {selectedAction ? <>
          <button type="button" disabled={saving} onClick={() => { setSelectedAction(null); setError(''); }}
            className="rounded-lg border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 cursor-pointer">Back</button>
          <button type="button" disabled={saving} onClick={() => selectedAction && submit(selectedAction)}
            className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50">
            {saving ? 'Submitting...' : selectedAction === 'resolve' ? 'Submit Resolve' : 'Submit PR'}
          </button>
        </> : <>
        <button type="button" disabled={saving} onClick={() => { setSelectedAction('resolve'); setError(''); }}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50">
          <CheckCircle2 className="w-4 h-4" />{saving ? 'Saving...' : 'Resolve'}
        </button>
        <button type="button" disabled={saving || entry.availableReturnQty <= 0} onClick={() => { setSelectedAction('purchase_return'); setError(''); }}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50">
          <PackageX className="w-4 h-4" />PR
        </button>
        <p className="text-[10px] text-center text-slate-500">Send entry to Accounts Audit</p>
        <p className="text-[10px] text-center text-slate-500">Send entry to Purchase Return</p>
        </>}
      </div>
    </div>
  </div>;
};
