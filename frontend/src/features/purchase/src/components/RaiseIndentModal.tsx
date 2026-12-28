import { closeOnBackdropClick } from '../utils/modal';
import React, { useState } from 'react';
import { X, Plus, AlertCircle, FileText } from 'lucide-react';
import { IndentRecord, MasterData } from '../types';

interface RaiseIndentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: Partial<IndentRecord>) => Promise<void>;
  existingIndentsCount: number;
  masterData?: MasterData;
}

const DEFAULT_PRIORITIES = ['A', 'B', 'C'];
const DEFAULT_TYPES_OF_INDENT = ['Fg Purchase', 'Raw Purchase'];
const DEFAULT_DELIVERY_TYPES = ['FOR', 'Ex-Works'];

export const RaiseIndentModal: React.FC<RaiseIndentModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  existingIndentsCount,
  masterData,
}) => {
  const prioritiesList = masterData?.priorities?.length ? masterData.priorities : DEFAULT_PRIORITIES;
  const typesOfIndentList = masterData?.typesOfIndent?.length ? masterData.typesOfIndent : DEFAULT_TYPES_OF_INDENT;
  const rawMaterialsList = masterData?.rawMaterials || [];
  const vendorsList = masterData?.vendors || [];
  const deliveryTypesList = masterData?.deliveryTypes?.length ? masterData.deliveryTypes : DEFAULT_DELIVERY_TYPES;
  const generatedByList = masterData?.generatedBy || [];

  const nextNumber = `RI-${String(existingIndentsCount + 1).padStart(3, '0')}`;

  const [formData, setFormData] = useState({
    riIndentNo: nextNumber,
    generatedBy: '',
    priority: prioritiesList[0] || 'A',
    typeOfIndent: typesOfIndentList[0] || 'Fg Purchase',
    vendorName: '',
    rawMaterialName: '',
    quantity: '',
    currentStock: '',
    notes: '',
    deliveryOrderNo: '',
    rate: '',
    typeOfDelivery: deliveryTypesList[0] || 'FOR',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Reset form cleanly whenever modal opens
  React.useEffect(() => {
    if (isOpen) {
      setFormData({
        riIndentNo: `RI-${String(existingIndentsCount + 1).padStart(3, '0')}`,
        generatedBy: '',
        priority: prioritiesList[0] || 'A',
        typeOfIndent: typesOfIndentList[0] || 'Fg Purchase',
        vendorName: '',
        rawMaterialName: '',
        quantity: '',
        currentStock: '',
        notes: '',
        deliveryOrderNo: '',
        rate: '',
        typeOfDelivery: deliveryTypesList[0] || 'FOR',
      });
      setErrorMsg(null);
    }
  }, [isOpen, existingIndentsCount, masterData]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.rawMaterialName || !formData.vendorName || !formData.quantity) {
      setErrorMsg('Please fill in all mandatory fields.');
      return;
    }

    const qty = parseFloat(formData.quantity);
    if (isNaN(qty) || qty <= 0) {
      setErrorMsg('Quantity must be a positive number (MT).');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await onSubmit({
        riIndentNo: formData.riIndentNo,
        generatedBy: formData.generatedBy,
        priority: formData.priority,
        typeOfIndent: formData.typeOfIndent,
        vendorName: formData.vendorName,
        rawMaterialName: formData.rawMaterialName,
        quantity: qty,
        currentStock: parseFloat(formData.currentStock) || 0,
        notes: formData.notes,
        deliveryOrderNo: formData.deliveryOrderNo,
        rate: parseFloat(formData.rate) || 0,
        typeOfDelivery: formData.typeOfDelivery,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to raise indent');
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
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                Raise Material Indent
              </h2>
              <p className="text-xs text-slate-500">Creates a new purchase requisition</p>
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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  RI-Indent Number
                </label>
                <input
                  type="text"
                  required
                  value={formData.riIndentNo}
                  onChange={(e) => setFormData({ ...formData, riIndentNo: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Generated By
                </label>
                <select
                  required
                  value={formData.generatedBy}
                  onChange={(e) => setFormData({ ...formData, generatedBy: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                >
                  <option value="">-- Select Generated By --</option>
                  {generatedByList.map((person) => (
                    <option key={person} value={person}>
                      {person}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Priority
                </label>
                <select
                  value={formData.priority}
                  onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                >
                  {prioritiesList.map((p) => (
                    <option key={p} value={p}>
                      Priority {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Type Of Indent
                </label>
                <select
                  value={formData.typeOfIndent}
                  onChange={(e) => setFormData({ ...formData, typeOfIndent: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                >
                  {typesOfIndentList.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Raw Material Name
                </label>
                <select
                  required
                  value={formData.rawMaterialName}
                  onChange={(e) => setFormData({ ...formData, rawMaterialName: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                >
                  <option value="">-- Select Raw Material --</option>
                  {rawMaterialsList.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Target Vendor Name
                </label>
                <select
                  required
                  value={formData.vendorName}
                  onChange={(e) => setFormData({ ...formData, vendorName: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                >
                  <option value="">-- Select Vendor --</option>
                  {vendorsList.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Quantity (MT)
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
                  Current Stock (MT)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={formData.currentStock}
                  onChange={(e) => setFormData({ ...formData, currentStock: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Rate (₹/MT)
                </label>
                <input
                  type="number"
                  value={formData.rate}
                  onChange={(e) => setFormData({ ...formData, rate: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Delivery Type
                </label>
                <select
                  value={formData.typeOfDelivery}
                  onChange={(e) => setFormData({ ...formData, typeOfDelivery: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                >
                  {deliveryTypesList.map((dtype) => (
                    <option key={dtype} value={dtype}>
                      {dtype}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Delivery Order No.
                </label>
                <input
                  type="text"
                  value={formData.deliveryOrderNo}
                  onChange={(e) => setFormData({ ...formData, deliveryOrderNo: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Notes & Specification
                </label>
                <input
                  type="text"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all"
                />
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
                <span>{isSubmitting ? 'Saving...' : 'Submit Indent'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
