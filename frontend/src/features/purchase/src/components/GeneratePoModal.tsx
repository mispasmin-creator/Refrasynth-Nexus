import { closeOnBackdropClick } from '../utils/modal';
import React, { useState } from 'react';
import { X, Plus, AlertCircle, ShoppingBag } from 'lucide-react';
import { IndentRecord } from '../types';
import { formatIndianCurrency, formatQuantity } from '../utils/slaCalculator';

interface GeneratePoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (poData: any) => Promise<void>;
  approvedIndents: IndentRecord[];
}

export const GeneratePoModal: React.FC<GeneratePoModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  approvedIndents,
}) => {
  const [selectedIndentNo, setSelectedIndentNo] = useState<string>('');

  const [formData, setFormData] = useState({
    partyName: '',
    productName: '',
    quantity: '',
    rate: '',
    aluminaPercent: '',
    ironPercent: '',
    leadTimeToLift: '',
    advanceToBePaid: '',
    whenToBePaid: '',
    typeOfDelivery: 'FOR',
    notes: '',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Reset form whenever modal opens so no previous or dummy data persists
  React.useEffect(() => {
    if (isOpen) {
      setSelectedIndentNo('');
      setFormData({
        partyName: '',
        productName: '',
        quantity: '',
        rate: '',
        aluminaPercent: '',
        ironPercent: '',
        leadTimeToLift: '',
        advanceToBePaid: '',
        whenToBePaid: '',
        typeOfDelivery: 'FOR',
        notes: '',
      });
      setErrorMsg(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleIndentChange = (indentNo: string) => {
    setSelectedIndentNo(indentNo);
    const ind = approvedIndents.find((i) => i.riIndentNo === indentNo);
    if (ind) {
      setFormData((prev) => ({
        ...prev,
        partyName: ind.vendorName || '',
        productName: ind.rawMaterialName || '',
        quantity: String(ind.approvedQty || ind.quantity || ''),
        rate: ind.rate ? String(ind.rate) : '',
        typeOfDelivery: ind.typeOfDelivery || 'FOR',
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        partyName: '',
        productName: '',
        quantity: '',
        rate: '',
      }));
    }
  };

  const qty = parseFloat(formData.quantity) || 0;
  const rate = parseFloat(formData.rate) || 0;
  const totalAmount = qty * rate;
  const advance = parseFloat(formData.advanceToBePaid) || 0;
  const remainingAmount = Math.max(0, totalAmount - advance);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIndentNo || !formData.partyName || !formData.productName) {
      setErrorMsg('Please select an indent and fill required party details.');
      return;
    }

    if (qty <= 0 || rate <= 0) {
      setErrorMsg('Quantity and rate must be greater than zero.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await onSubmit({
        indentNumber: selectedIndentNo,
        partyName: formData.partyName,
        productName: formData.productName,
        quantity: qty,
        rate: rate,
        aluminaPercent: parseFloat(formData.aluminaPercent) || 0,
        ironPercent: parseFloat(formData.ironPercent) || 0,
        leadTimeToLift: parseInt(formData.leadTimeToLift) || 5,
        advanceToBePaid: advance,
        whenToBePaid: formData.whenToBePaid,
        typeOfDelivery: formData.typeOfDelivery,
        notes: formData.notes,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to generate PO');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div onClick={(event) => closeOnBackdropClick(event, onClose)} className="fixed inset-0 bg-slate-900/45 flex items-center justify-center p-4 z-50 animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full flex flex-col max-h-[85vh] overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-sm shadow-indigo-200">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                Generate Purchase Order (PO)
              </h2>
              <p className="text-xs text-slate-500">
                Creates a binding purchase contract linked to approved Indent
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="p-6 space-y-4 overflow-y-auto flex-1">
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Approved Indent Selection */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Approved Indent
                </label>
                <select
                  value={selectedIndentNo}
                  onChange={(e) => handleIndentChange(e.target.value)}
                  className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-slate-800 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
                >
                  {approvedIndents.length === 0 ? (
                    <option value="">No approved indents in queue</option>
                  ) : (
                    <>
                      <option value="">-- Select Approved Indent --</option>
                      {approvedIndents.map((ind) => (
                        <option key={ind.riIndentNo} value={ind.riIndentNo}>
                          {ind.riIndentNo} — {ind.rawMaterialName} ({ind.vendorName})
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Party / Vendor
                </label>
                <input
                  type="text"
                  required
                  value={formData.partyName}
                  onChange={(e) => setFormData({ ...formData, partyName: e.target.value })}
                  className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Product Name
                </label>
                <input
                  type="text"
                  required
                  value={formData.productName}
                  onChange={(e) => setFormData({ ...formData, productName: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Contract Qty (MT)
                </label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={formData.quantity}
                  onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Agreed Rate (₹/MT)
                </label>
                <input
                  type="number"
                  required
                  value={formData.rate}
                  onChange={(e) => setFormData({ ...formData, rate: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                />
              </div>
            </div>

            {/* Technical Specs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Alumina % (Al2O3 Min)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={formData.aluminaPercent}
                  onChange={(e) => setFormData({ ...formData, aluminaPercent: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Iron % (Fe2O3 Max)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={formData.ironPercent}
                  onChange={(e) => setFormData({ ...formData, ironPercent: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Lead Time (Days)
                </label>
                <input
                  type="number"
                  value={formData.leadTimeToLift}
                  onChange={(e) => setFormData({ ...formData, leadTimeToLift: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                />
              </div>
            </div>

            {/* Commercial Terms */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Advance Required (₹)
                </label>
                <input
                  type="number"
                  value={formData.advanceToBePaid}
                  onChange={(e) => setFormData({ ...formData, advanceToBePaid: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Payment Terms
                </label>
                <input
                  type="text"
                  value={formData.whenToBePaid}
                  onChange={(e) => setFormData({ ...formData, whenToBePaid: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Delivery Mode
                </label>
                <select
                  value={formData.typeOfDelivery}
                  onChange={(e) => setFormData({ ...formData, typeOfDelivery: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                >
                  <option value="FOR">FOR (Freight Paid By Vendor)</option>
                  <option value="Ex-Works">Ex-Works (Plant Transporter)</option>
                </select>
              </div>
            </div>

            {/* Total Value Summary Box */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
              <div>
                <span className="text-slate-500 block text-[11px] font-semibold uppercase tracking-wider">
                  Contract Value
                </span>
                <span className="font-mono font-bold text-base text-slate-800">
                  {formatIndianCurrency(totalAmount)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px] font-semibold uppercase tracking-wider">
                  Advance Required
                </span>
                <span className="font-mono font-semibold text-slate-800 text-sm">
                  {formatIndianCurrency(advance)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px] font-semibold uppercase tracking-wider">
                  Balance Payable
                </span>
                <span className="font-mono font-bold text-emerald-700 text-sm">
                  {formatIndianCurrency(remainingAmount)}
                </span>
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-semibold px-4 py-2 cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm rounded-lg shadow-sm shadow-indigo-200 px-4 py-2 cursor-pointer transition-colors disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                <span>{isSubmitting ? 'Issuing...' : 'Issue Purchase Order'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
