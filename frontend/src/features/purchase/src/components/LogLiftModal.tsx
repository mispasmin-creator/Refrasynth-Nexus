import { closeOnBackdropClick } from '../utils/modal';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Truck,
  AlertCircle,
  Plus,
  UploadCloud,
  FileCheck,
  Loader2,
  ExternalLink,
  Calendar,
  Trash2,
} from 'lucide-react';
import { PoRecord, MasterData, DeliveryRecord } from '../types';
import { apiClient } from '../services/api';

interface LogLiftModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (liftData: any) => Promise<void>;
  activePos: PoRecord[];
  deliveries?: DeliveryRecord[];
  deliveriesCount: number;
  initialPoNumber?: string;
  masterData?: MasterData;
  transporters?: string[];
}

const LIFTING_AREAS = [
  'Quarry Site-A',
  'Quarry Site-B',
  'Factory Works, Akoli',
  'Raipur Industrial Area Phase-II',
  'Mine Area Site-1',
  'Ex-Works Supplier Yard',
  'Warehouse Central Yard',
];

export const LogLiftModal: React.FC<LogLiftModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  activePos,
  deliveries = [],
  deliveriesCount,
  initialPoNumber,
  masterData,
  transporters,
}) => {
  // LF-001 unique sequence generation
  const nextLiftNo = useMemo(() => {
    let maxSeq = 0;
    if (deliveries && deliveries.length > 0) {
      deliveries.forEach((d) => {
        const val = String(d.liftNumber || '').trim();
        const m = val.match(/LF[-_]?(\d+)/i);
        if (m) {
          const num = parseInt(m[1], 10);
          if (num > maxSeq) maxSeq = num;
        } else {
          const anyNum = val.match(/(\d+)$/);
          if (anyNum) {
            const num = parseInt(anyNum[1], 10);
            if (num > maxSeq) maxSeq = num;
          }
        }
      });
    }
    if (maxSeq === 0 && deliveriesCount > 0) {
      maxSeq = deliveriesCount;
    }
    return `LF-${String(maxSeq + 1).padStart(3, '0')}`;
  }, [deliveries, deliveriesCount]);

  // Dynamically load transporters from the database master table
  const [liveTransporters, setLiveTransporters] = useState<string[]>([]);

  useEffect(() => {
    if (transporters && transporters.length > 0) {
      setLiveTransporters(transporters);
      return;
    }
    if (masterData?.transporters && masterData.transporters.length > 0) {
      setLiveTransporters(masterData.transporters);
      return;
    }

    if (isOpen) {
      apiClient
        .getMasterData()
        .then((m) => {
          if (m?.transporters && m.transporters.length > 0) {
            setLiveTransporters(m.transporters);
          }
        })
        .catch(() => {});
    }
  }, [isOpen, masterData?.transporters, transporters]);

  const transportersList = useMemo(() => {
    if (transporters && transporters.length > 0) return transporters;
    if (masterData?.transporters && masterData.transporters.length > 0) return masterData.transporters;
    if (liveTransporters.length > 0) return liveTransporters;
    return [];
  }, [transporters, masterData?.transporters, liveTransporters]);

  // All available POs (if activePos is empty, fallback to empty array)
  const availablePos = activePos && activePos.length > 0 ? activePos : [];

  // Currently selected PO
  const [selectedPoRef, setSelectedPoRef] = useState<string>('');

  // Selected PO object
  const selectedPo = useMemo(() => {
    if (!selectedPoRef) return availablePos[0] || null;
    return (
      availablePos.find(
        (p) =>
          `PO-${p.indentNumber}` === selectedPoRef ||
          p.indentNumber === selectedPoRef ||
          `PO-${p.indentNumber.replace(/^PO-/i, '')}` === selectedPoRef
      ) || null
    );
  }, [selectedPoRef, availablePos]);

  // Product lift row state
  const [isProductIncluded, setIsProductIncluded] = useState<boolean>(true);
  const [billRate, setBillRate] = useState<string>('');
  const [liftQty, setLiftQty] = useState<string>('');

  // Logistics form fields (exactly matching the 3-column reference design)
  const [billNo, setBillNo] = useState<string>('');
  const [dateOfBill, setDateOfBill] = useState<string>('');
  const [areaLifting, setAreaLifting] = useState<string>('');
  const [leadTimeDays, setLeadTimeDays] = useState<string>('');
  const [truckNo, setTruckNo] = useState<string>('');
  const [driverNo, setDriverNo] = useState<string>('');
  const [transporterName, setTransporterName] = useState<string>('');
  const [typeOfTransportingRate, setTypeOfTransportingRate] = useState<string>('Per MT');
  const [transportingPerMtRate, setTransportingPerMtRate] = useState<string>('');
  const [transportationTotalAmount, setTransportationTotalAmount] = useState<string>('');
  const [materialBillingQuantity, setMaterialBillingQuantity] = useState<string>('');

  // Bill Document Upload (Always Visible)
  const [billImage, setBillImage] = useState<string>('');
  const [isUploadingBill, setIsUploadingBill] = useState(false);
  const [dragOverBill, setDragOverBill] = useState(false);

  // Has Bilty & Bilty Document (Conditional)
  const [hasBilty, setHasBilty] = useState<'No' | 'Yes'>('No');
  const [biltyNo, setBiltyNo] = useState<string>('');
  const [biltyCopy, setBiltyCopy] = useState<string>('');
  const [isUploadingBilty, setIsUploadingBilty] = useState(false);
  const [dragOverBilty, setDragOverBilty] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Guard to ensure modal state is only reset on initial open or explicit PO change, NOT on background polling syncs
  const prevIsOpenRef = useRef(false);
  const prevInitialPoRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const isTransitionToOpen = isOpen && !prevIsOpenRef.current;
    const isPoChanged = isOpen && Boolean(initialPoNumber && initialPoNumber !== prevInitialPoRef.current);

    if (isTransitionToOpen || isPoChanged) {
      prevIsOpenRef.current = true;
      prevInitialPoRef.current = initialPoNumber;

      const initial =
        initialPoNumber ||
        (availablePos.length > 0 ? `PO-${availablePos[0].indentNumber}` : '');

      setSelectedPoRef(initial);
      const curPo = availablePos.find(
        (p) =>
          `PO-${p.indentNumber}` === initial ||
          p.indentNumber === initial ||
          `PO-${p.indentNumber.replace(/^PO-/i, '')}` === initial
      ) || availablePos[0];

      const initialRate = curPo ? String(curPo.rate || '') : '';

      setIsProductIncluded(true);
      setBillRate(initialRate);
      setLiftQty('');
      setMaterialBillingQuantity('');

      setBillNo('');
      setDateOfBill(new Date().toISOString().split('T')[0]);
      setAreaLifting('');
      setLeadTimeDays(curPo?.leadTimeToLift ? String(curPo.leadTimeToLift) : '');
      setTruckNo('');
      setDriverNo('');
      setTransporterName('');
      setTypeOfTransportingRate('Per MT');
      setTransportingPerMtRate('');
      setTransportationTotalAmount('');

      // Reset Bill & Bilty fields
      setBillImage('');
      setHasBilty('No');
      setBiltyNo('');
      setBiltyCopy('');
      setIsUploadingBill(false);
      setIsUploadingBilty(false);
      setDragOverBill(false);
      setDragOverBilty(false);

      setErrorMsg(null);
    } else if (!isOpen) {
      prevIsOpenRef.current = false;
      prevInitialPoRef.current = undefined;
    }
  }, [isOpen, initialPoNumber]);

  // Handle PO selector change
  const handlePoSelectionChange = (poRef: string) => {
    setSelectedPoRef(poRef);
    const p = availablePos.find(
      (item) =>
        `PO-${item.indentNumber}` === poRef ||
        item.indentNumber === poRef ||
        `PO-${item.indentNumber.replace(/^PO-/i, '')}` === poRef
    );

    if (p) {
      setIsProductIncluded(true);
      setBillRate(String(p.rate || ''));
      setLiftQty('');
      setMaterialBillingQuantity('');
      setLeadTimeDays(p.leadTimeToLift ? String(p.leadTimeToLift) : '');
      setTransportingPerMtRate('');
      setTransportationTotalAmount('');
    }
  };

  // Auto-compute transportation total amount whenever lift qty or transporting rate changes
  useEffect(() => {
    const q = parseFloat(materialBillingQuantity || liftQty) || 0;
    const trRate = parseFloat(transportingPerMtRate) || 0;
    if (typeOfTransportingRate === 'Per MT') {
      if (q > 0 && trRate > 0) {
        setTransportationTotalAmount((q * trRate).toFixed(2));
      } else {
        setTransportationTotalAmount('');
      }
    }
  }, [liftQty, materialBillingQuantity, transportingPerMtRate, typeOfTransportingRate]);

  // Calculations for Products to Lift card
  const numLiftQty = isProductIncluded ? parseFloat(liftQty) || 0 : 0;
  const numBillRate = parseFloat(billRate) || 0;
  const productAmount = (numLiftQty * numBillRate).toFixed(2);

  // File upload to Supabase Storage for Bill Document
  const handleBillUpload = async (file: File) => {
    setIsUploadingBill(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.uploadFile(file);
      if (res && res.fileUrl) {
        setBillImage(res.fileUrl);
      }
    } catch (err: any) {
      setErrorMsg(`Bill upload failed: ${err.message}.`);
      setBillImage('');
    } finally {
      setIsUploadingBill(false);
    }
  };

  // File upload to Supabase Storage for Bilty Document
  const handleBiltyUpload = async (file: File) => {
    setIsUploadingBilty(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.uploadFile(file);
      if (res && res.fileUrl) {
        setBiltyCopy(res.fileUrl);
      }
    } catch (err: any) {
      setErrorMsg(`Bilty upload failed: ${err.message}.`);
      setBiltyCopy('');
    } finally {
      setIsUploadingBilty(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isProductIncluded || numLiftQty <= 0) {
      setErrorMsg('Please include at least 1 product with a valid Lift Qty greater than zero.');
      return;
    }

    if (!billNo.trim()) {
      setErrorMsg('Please enter Bill No.');
      return;
    }

    if (!truckNo.trim()) {
      setErrorMsg('Please enter Truck Registration No.');
      return;
    }

    if (!areaLifting) {
      setErrorMsg('Please select Area Lifting.');
      return;
    }

    if (hasBilty === 'Yes' && !biltyNo.trim()) {
      setErrorMsg('Please enter Bilty No. as "Has Bilty" is selected as Yes.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    const cleanIndent = selectedPo?.indentNumber ? String(selectedPo.indentNumber).trim() : '';

    try {
      await onSubmit({
        liftNumber: nextLiftNo,
        type: numLiftQty >= (selectedPo?.quantity || numLiftQty) ? 'Full Lift' : 'Partial Lift',
        poNumber: cleanIndent ? `PO-${cleanIndent}` : selectedPoRef,
        billNo: billNo.trim(),
        dateOfBill: dateOfBill || new Date().toISOString().split('T')[0],
        partyName: selectedPo?.partyName || '',
        productName: selectedPo?.productName || '',
        areaLifting: areaLifting,
        qty: numLiftQty,
        leadTimeToReachFactory: parseInt(leadTimeDays) || 3,
        truckNo: truckNo.trim().toUpperCase(),
        driverNo: driverNo.trim(),
        transporterName: transporterName,
        typeOfRate: typeOfTransportingRate,
        rate: parseFloat(transportingPerMtRate) || numBillRate,
        truckQty: parseFloat(materialBillingQuantity) || numLiftQty,
        transportationTotalAmount: transportationTotalAmount || (numLiftQty * (parseFloat(transportingPerMtRate) || 0)),
        materialBillingQuantity: materialBillingQuantity || numLiftQty,
        moisture: '0.2%',
        billImage: billImage,
        hasBilty: hasBilty,
        biltyNo: hasBilty === 'Yes' ? biltyNo.trim() : '',
        biltyCopy: hasBilty === 'Yes' ? biltyCopy : '',
        transitStatus: 'In Transit',
      });

      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to record material lift.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  if (!availablePos.length) {
    return (
      <div
        className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4"
        onClick={(event) => closeOnBackdropClick(event, onClose)}
      >
        <section role="dialog" aria-modal="true" aria-labelledby="lift-empty-title" className="w-full max-w-md rounded-2xl bg-white p-6">
          <h2 id="lift-empty-title" className="mb-2 font-bold">Log Material Lift</h2>
          <p className="text-sm text-slate-600">There are no purchase orders available for lifting.</p>
          <button type="button" autoFocus className="mt-5 bg-indigo-600 px-4 py-2 text-sm text-white" onClick={onClose}>Close</button>
        </section>
      </div>
    );
  }

  const currentIndentNo = selectedPo ? selectedPo.indentNumber : 'N/A';
  const currentVendor = selectedPo ? selectedPo.partyName : 'N/A';
  const currentMaterial = selectedPo ? selectedPo.productName : '1 product';
  const currentPoQty = selectedPo ? `${selectedPo.quantity} MT` : '0 units';
  const currentLifted = selectedPo?.totalLifted || 0;
  const currentPending = selectedPo?.pendingQty !== undefined ? selectedPo.pendingQty : (selectedPo?.quantity || 0);

  return (
    <div onClick={(event) => closeOnBackdropClick(event, onClose)} className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full flex flex-col max-h-[92vh] overflow-hidden my-auto">
        {/* Modal Top Header (Matching Image: "Record Lift for RI-058" + X) */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-white shrink-0">
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              Record Lift for{' '}
              <span className="text-indigo-700 font-extrabold">{currentIndentNo}</span>
            </h2>
            {availablePos.length > 1 && (
              <select
                value={selectedPoRef}
                onChange={(e) => handlePoSelectionChange(e.target.value)}
                className="ml-2 px-2.5 py-1 text-xs font-mono font-bold bg-slate-100 border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                title="Switch Active Indent / PO"
              >
                {availablePos.map((p) => (
                  <option key={p.indentNumber} value={`PO-${p.indentNumber}`}>
                    Indent {p.indentNumber} ({p.partyName})
                  </option>
                ))}
              </select>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
            {errorMsg && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* 1. Selected Purchase Order Details Card (Light Green Theme as in reference) */}
            <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 sm:p-5 shadow-2xs">
              <h3 className="text-xs font-bold text-indigo-700 uppercase tracking-wider mb-2.5">
                Selected Purchase Order Details
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <span className="text-slate-400 block text-[11px] mb-0.5">Indent No.</span>
                  <span className="font-bold text-slate-800 font-mono text-sm">{currentIndentNo}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px] mb-0.5">Vendor</span>
                  <span className="font-semibold text-slate-800 truncate block text-xs" title={currentVendor}>
                    {currentVendor}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px] mb-0.5">Material</span>
                  <span className="font-semibold text-slate-800 truncate block text-xs" title={currentMaterial}>
                    {currentMaterial}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px] mb-0.5">PO Quantity</span>
                  <span className="font-bold text-slate-800 font-mono text-sm">{currentPoQty}</span>
                </div>
              </div>
            </div>

            {/* 2. Products To Lift Card (Table card matching reference) */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 shadow-2xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div>
                  <h4 className="text-sm font-bold text-slate-800">Products To Lift</h4>
                  <p className="text-[11px] text-slate-500">
                    Edit quantities per product. Removed products will not be included in this lift.
                  </p>
                </div>
                <div className="text-right text-xs">
                  <span className="font-bold text-slate-700 mr-3">
                    Total lift qty: <span className="font-mono text-slate-900">{numLiftQty}</span>
                  </span>
                  <span className="font-bold text-slate-700">
                    Material amount:{' '}
                    <span className="font-mono text-indigo-700">Rs. {Number(productAmount).toLocaleString('en-IN')}</span>
                  </span>
                </div>
              </div>

              {/* Products Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                      <th className="py-2 px-2">NUMBER</th>
                      <th className="py-2 px-2 text-center">INDENT QTY</th>
                      <th className="py-2 px-2 text-center">LIFTED</th>
                      <th className="py-2 px-2 text-center">PENDING</th>
                      <th className="py-2 px-2 text-center">BILL RATE</th>
                      <th className="py-2 px-2 text-center">
                        LIFT QTY <span className="text-rose-500">*</span>
                      </th>
                      <th className="py-2 px-2 text-right">AMOUNT</th>
                      <th className="py-2 px-2 text-center">REMOVE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isProductIncluded ? (
                      <tr className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-2">
                          <span className="font-semibold text-slate-800 block text-xs truncate max-w-[160px]" title={currentMaterial}>
                            {currentMaterial}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">PO-{currentIndentNo}</span>
                        </td>
                        <td className="py-3 px-2 text-center font-mono font-medium text-slate-700">
                          {selectedPo?.quantity || 0}
                        </td>
                        <td className="py-3 px-2 text-center font-mono font-medium text-slate-500">
                          {currentLifted}
                        </td>
                        <td className="py-3 px-2 text-center font-mono font-bold text-amber-700">
                          {currentPending}
                        </td>
                        <td className="py-3 px-2 text-center">
                          <input
                            type="number"
                            step="any"
                            value={billRate}
                            onChange={(e) => setBillRate(e.target.value)}
                            className="w-24 px-2 py-1.5 text-center font-mono text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 shadow-2xs"
                            placeholder="0.00"
                          />
                        </td>
                        <td className="py-3 px-2 text-center">
                          <input
                            type="number"
                            step="any"
                            required
                            max={currentPending > 0 ? currentPending : undefined}
                            value={liftQty}
                            onChange={(e) => {
                              setLiftQty(e.target.value);
                              setMaterialBillingQuantity(e.target.value);
                            }}
                            className="w-24 px-2 py-1.5 text-center font-mono font-bold text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 shadow-2xs"
                            placeholder="0"
                          />
                        </td>
                        <td className="py-3 px-2 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                          Rs. {Number(productAmount).toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => setIsProductIncluded(false)}
                            title="Remove from this lift"
                            className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 p-1.5 rounded-lg cursor-pointer transition-colors"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ) : (
                      <tr>
                        <td colSpan={8} className="py-4 text-center text-xs text-slate-400">
                          Product removed from this lift.{' '}
                          <button
                            type="button"
                            onClick={() => setIsProductIncluded(true)}
                            className="text-indigo-600 font-bold underline ml-1 cursor-pointer"
                          >
                            Restore Product
                          </button>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 3. Three-Column Responsive Form Fields (Exact Layout as Reference Image) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
              {/* Row 1 */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bill No. <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Bill No."
                  value={billNo}
                  onChange={(e) => setBillNo(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm font-mono text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Date Of Bill</label>
                <div className="relative">
                  <input
                    type="date"
                    value={dateOfBill}
                    onChange={(e) => setDateOfBill(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Area Lifting <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={areaLifting}
                  onChange={(e) => setAreaLifting(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                >
                  <option value="">Select area</option>
                  {LIFTING_AREAS.map((area) => (
                    <option key={area} value={area}>
                      {area}
                    </option>
                  ))}
                </select>
              </div>

              {/* Row 2 */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Lead Time (Days) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  placeholder="Lead Time (Days)"
                  value={leadTimeDays}
                  onChange={(e) => setLeadTimeDays(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm font-mono text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Truck No. <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Truck No."
                  value={truckNo}
                  onChange={(e) => setTruckNo(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm font-mono uppercase text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Driver No. <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Driver No."
                  value={driverNo}
                  onChange={(e) => setDriverNo(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm font-mono text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                />
              </div>

              {/* Row 3 */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Transporter Name <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={transporterName}
                  onChange={(e) => setTransporterName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                >
                  <option value="">Select transporter</option>
                  {transportersList.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Type Of Transporting Rate <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={typeOfTransportingRate}
                  onChange={(e) => setTypeOfTransportingRate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                >
                  <option value="Per MT">Per MT</option>
                  <option value="Fixed Rate">Fixed Rate</option>
                  <option value="Per KM">Per KM</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Transporting Per MT Rate <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  placeholder="Transporting Per MT Rate"
                  value={transportingPerMtRate}
                  onChange={(e) => setTransportingPerMtRate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm font-mono text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                />
              </div>


              {/* Row 4: Transportation Total Amount, Material Billing Quantity & Has Builty */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Transportation Total Amount <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  placeholder="0.00"
                  value={transportationTotalAmount}
                  onChange={(e) => setTransportationTotalAmount(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm font-mono text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Material Billing Quantity <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  placeholder="Material Billing Quantity"
                  value={materialBillingQuantity}
                  onChange={(e) => setMaterialBillingQuantity(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm font-mono text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Has Builty? <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={hasBilty}
                  onChange={(e) => setHasBilty(e.target.value as 'No' | 'Yes')}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs cursor-pointer"
                >
                  <option value="No">No</option>
                  <option value="Yes">Yes</option>
                </select>
              </div>

              {/* Row 5: Conditional Builty No when Has Builty === Yes */}
              {hasBilty === 'Yes' && (
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Builty No. <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Enter Builty / LR No."
                    value={biltyNo}
                    onChange={(e) => setBiltyNo(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-xs sm:text-sm font-mono text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all shadow-2xs"
                  />
                </div>
              )}
            </div>

            {/* 1. Bill / Invoice Document Upload Box (Always Visible) */}
            <div className="pt-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Bill / Invoice Copy Document (Supabase Upload)
              </label>

              <div
                onClick={() => {
                  if (!isUploadingBill) {
                    document.getElementById('bill-lift-file-input')?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverBill(true);
                }}
                onDragLeave={() => setDragOverBill(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverBill(false);
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    handleBillUpload(e.dataTransfer.files[0]);
                  }
                }}
                className={`border-2 border-dashed rounded-xl p-3.5 text-center transition-all cursor-pointer ${
                  dragOverBill
                    ? 'border-indigo-500 bg-indigo-50/50'
                    : 'border-slate-300 hover:border-indigo-400 bg-slate-50/60'
                }`}
              >
                {isUploadingBill ? (
                  <div className="py-2 flex flex-col items-center justify-center space-y-1 text-indigo-600">
                    <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
                    <p className="text-xs font-semibold">Uploading Bill copy to Supabase...</p>
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-3">
                    <UploadCloud className="w-5 h-5 text-slate-400 shrink-0" />
                    <span className="text-xs text-slate-600">
                      Drag & drop Bill copy here, or{' '}
                    </span>
                    <label
                      htmlFor="bill-lift-file-input"
                      onClick={(e) => e.stopPropagation()}
                      className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shadow-2xs"
                    >
                      Browse
                    </label>
                    <input
                      type="file"
                      className="hidden"
                      id="bill-lift-file-input"
                      disabled={isUploadingBill}
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          handleBillUpload(e.target.files[0]);
                        }
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Bill Upload Success Badge */}
              {billImage && (
                <div className="mt-2 p-2 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 text-emerald-800 font-medium">
                    <FileCheck className="w-4 h-4 text-emerald-600" />
                    <span>Bill copy uploaded to Supabase</span>
                  </div>
                  <a
                    href={billImage}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-900 hover:underline"
                  >
                    <span>View Bill</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>

            {/* 2. Builty Document Upload Box (Visible ONLY when Has Builty === 'Yes') */}
            {hasBilty === 'Yes' && (
              <div className="pt-2 animate-in fade-in duration-200">
                <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-amber-600" />
                  <span>Builty / LR Consignment Document (Supabase Upload)</span>
                </label>

                <div
                  onClick={() => {
                    if (!isUploadingBilty) {
                      document.getElementById('bilty-lift-file-input')?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverBilty(true);
                  }}
                  onDragLeave={() => setDragOverBilty(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverBilty(false);
                    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                      handleBiltyUpload(e.dataTransfer.files[0]);
                    }
                  }}
                  className={`border-2 border-dashed rounded-xl p-3.5 text-center transition-all cursor-pointer ${
                    dragOverBilty
                      ? 'border-amber-500 bg-amber-50/50'
                      : 'border-slate-300 hover:border-amber-400 bg-slate-50/60'
                  }`}
                >
                  {isUploadingBilty ? (
                    <div className="py-2 flex flex-col items-center justify-center space-y-1 text-amber-600">
                      <Loader2 className="w-5 h-5 animate-spin text-amber-600" />
                      <p className="text-xs font-semibold">Uploading Builty copy to Supabase...</p>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-3">
                      <UploadCloud className="w-5 h-5 text-slate-400 shrink-0" />
                      <span className="text-xs text-slate-600">
                        Drag & drop Builty copy here, or{' '}
                      </span>
                      <label
                        htmlFor="bilty-lift-file-input"
                        onClick={(e) => e.stopPropagation()}
                        className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shadow-2xs"
                      >
                        Browse
                      </label>
                      <input
                        type="file"
                        className="hidden"
                        id="bilty-lift-file-input"
                        disabled={isUploadingBilty}
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) {
                            handleBiltyUpload(e.target.files[0]);
                          }
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* Builty Upload Success Badge */}
                {biltyCopy && (
                  <div className="mt-2 p-2 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 text-emerald-800 font-medium">
                      <FileCheck className="w-4 h-4 text-emerald-600" />
                      <span>Builty copy uploaded to Supabase</span>
                    </div>
                    <a
                      href={biltyCopy}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-900 hover:underline"
                    >
                      <span>View Builty</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-between bg-slate-50/60 shrink-0">
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-semibold px-4 py-2 cursor-pointer transition-colors shadow-2xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs sm:text-sm rounded-lg shadow-sm shadow-indigo-200 px-5 py-2 cursor-pointer transition-colors disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                <span>{isSubmitting ? 'Recording...' : 'Record Material Lift'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
