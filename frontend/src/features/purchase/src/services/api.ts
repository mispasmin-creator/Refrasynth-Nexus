async function responseError(response: Response, fallback: string): Promise<Error> {
  const detail = await response.json().catch(() => null);
  const message = typeof detail?.error === 'string' ? detail.error : typeof detail?.message === 'string' ? detail.message : fallback;
  return Object.assign(new Error(message), { status: response.status });
}

import {
  IndentRecord,
  Mgmt1Record,
  PoRecord,
  DeliveryRecord,
  LabTestingRecord,
  BiltyRecord,
  MaterialReceiptRecord,
  AccountsRecord,
  TallyRecord,
  OrderCancelRecord,
  UnifiedLifecycleItem,
  SyncStatus,
  LifecycleStage,
  DelayStatus,
  UserRecord,
  MasterData,
  MismatchRecord,
  MismatchAction,
  PurchaseReturnRecord,
  PurchaseReturnInput,
  DebitNoteRecord,
  FullkittingRecord,
  FullkittingInput,
} from '../types';
import { computeStageDelay, STAGE_SLAS } from '../utils/slaCalculator';

// Raw sheet parser helpers
export function parseIndents(rows: string[][]): IndentRecord[] {
  return (rows || []).map((r) => ({
    timestamp: r[0] || '',
    riIndentNo: r[1] || '',
    generatedBy: r[2] || '',
    vendorName: r[3] || '',
    rawMaterialName: r[4] || '',
    quantity: parseFloat(r[5]) || 0,
    currentStock: parseFloat(r[6]) || 0,
    typeOfIndent: r[7] || 'Regular',
    notes: r[8] || '',
    deliveryOrderNo: r[9] || '',
    planned: r[10] || '',
    actual: r[11] || '',
    delay: r[12] || '0',
    status: r[13] || 'Open',
    approvedQty: parseFloat(r[14]) || 0,
    planned2: r[15] || '',
    actual2: r[16] || '',
    timeDelay2: r[17] || '',
    poCopy: r[26] || r[18] || '',
    planned3: r[33] || r[19] || '',
    actual3: r[34] || r[20] || '',
    timeDelay3: r[35] || r[21] || '',
    rate: parseFloat(r[22]) || 0,
    typeOfDelivery: r[31] || r[23] || 'FOR',
  }));
}

export function parseMgmt1(rows: string[][]): Mgmt1Record[] {
  return (rows || []).map((r) => ({
    timestamp: r[0] || '',
    indentNo: r[1] || '',
    haveToPurchase: r[2] || 'Yes',
    approvedQty: parseFloat(r[3]) || 0,
  }));
}

export function parsePOs(rows: string[][]): PoRecord[] {
  return (rows || []).map((r) => ({
    timestamp: r[0] || '',
    poNumber: r[27] || `PO-${r[1] || ''}`,
    indentNumber: r[1] || '',
    haveToMakePo: r[2] || 'Yes',
    partyName: r[3] || '',
    productName: r[4] || '',
    quantity: parseFloat(r[5]) || 0,
    rate: parseFloat(r[6]) || 0,
    aluminaPercent: parseFloat(r[7]) || 0,
    ironPercent: parseFloat(r[8]) || 0,
    leadTimeToLift: parseFloat(r[9]) || 0,
    poCopy: r[10] || '',
    totalAmount: parseFloat(r[11]) || 0,
    advanceToBePaid: parseFloat(r[12]) || 0,
    toBePaidAmount: parseFloat(r[13]) || 0,
    whenToBePaid: r[14] || '',
    typeOfDelivery: r[15] || 'FOR',
    notes: r[16] || '',
    totalLifted: parseFloat(r[17]) || 0,
    pendingQty: parseFloat(r[18]) || 0,
    orderCancelQty: parseFloat(r[19]) || 0,
    status: r[20] || 'Active',
    planned: r[21] || '',
    actual: r[22] || '',
    timeDelay: r[23] || '',
    planned3: r[24] || '',
    actual3: r[25] || '',
    timeDelay3: r[26] || '',
  }));
}

export function parseDeliveries(rows: string[][]): DeliveryRecord[] {
  return (rows || []).map((r) => ({
    timestamp: r[0] || '',
    liftNumber: r[1] || '',
    type: r[2] || '',
    poNumber: r[3] || '',
    billNo: r[4] || '',
    partyName: r[5] || '',
    productName: r[6] || '',
    areaLifting: r[7] || '',
    qty: parseFloat(r[8]) || 0,
    leadTimeToReachFactory: parseFloat(r[9]) || 0,
    truckNo: r[10] || '',
    driverNo: r[11] || '',
    transporterName: r[12] || '',
    billImage: r[13] || '',
    typeOfRate: r[14] || 'Per MT',
    rate: parseFloat(r[15]) || 0,
    truckQty: parseFloat(r[16]) || 0,
    planned1: r[17] || '',
    actual1: r[18] || '',
    timeDelay1: r[19] || '',
    moisture: r[20] || '',
    qtyDifference: parseFloat(r[21]) || 0,
    planned2: r[22] || '',
    actual2: r[23] || '',
    timeDelay2: r[24] || '',
    status2: r[25] || '',
    planned3: r[26] || '',
    actual3: r[27] || '',
    timeDelay3: r[28] || '',
    biltyCopy: r[29] || '',
  }));
}

export function parseLabTests(rows: string[][]): LabTestingRecord[] {
  return (rows || []).map((r) => {
    const hasAluminaColumn = r.length >= 17;
    const offset = hasAluminaColumn ? 1 : 0;
    return {
      timestamp: r[0] || '',
      liftNumber: r[1] || '',
      status: r[2] || 'Pass',
      dateOfTest: r[3] || '',
      moisturePercent: parseFloat(r[4]) || 0,
      bdPercent: parseFloat(r[5]) || 0,
      apPercent: parseFloat(r[6]) || 0,
      ironPercent: r[7] === '' || r[7] == null ? undefined : parseFloat(r[7]),
      aluminaPercent: !hasAluminaColumn || r[8] === '' || r[8] == null ? undefined : parseFloat(r[8]),
      sieveAnalysis: r[8 + offset] || '',
      loiPercent: parseFloat(r[9 + offset]) || 0,
      sio2Percent: parseFloat(r[10 + offset]) || 0,
      caoPercent: parseFloat(r[11 + offset]) || 0,
      mgoPercent: parseFloat(r[12 + offset]) || 0,
      tio2Percent: parseFloat(r[13 + offset]) || 0,
      k2oNa2oPercent: parseFloat(r[14 + offset]) || 0,
      freeIronPercent: parseFloat(r[15 + offset]) || 0,
    };
  });
}

export function parseMismatches(rows: string[][]): MismatchRecord[] {
  return (rows || []).map((r) => ({
    id: r[0] || '',
    timestamp: r[1] || '',
    updatedAt: r[2] || '',
    liftNumber: r[3] || '',
    poNumber: r[4] || '',
    partyName: r[5] || '',
    productName: r[6] || '',
    mismatchType: r[7] || '',
    expectedValue: r[8] || '',
    actualValue: r[9] || '',
    differenceQuantity: r[10] === '' || r[10] == null ? undefined : Number(r[10]),
    status: (r[11] || 'open') as MismatchRecord['status'],
    resolutionRemark: r[12] || '',
    sentToPrAt: r[13] || undefined,
    prRemark: r[14] || undefined,
    actionType: r[15] || undefined,
  }));
}

export function parseBilty(rows: string[][]): BiltyRecord[] {
  return (rows || []).map((r) => ({
    timestamp: r[0] || '',
    liftNumber: r[1] || '',
    biltyNo: r[2] || '',
    biltyCopy: r[3] || '',
  }));
}

export function parseMaterialReceipts(rows: string[][]): MaterialReceiptRecord[] {
  return (rows || []).map((r) => ({
    timestamp: r[0] || '',
    liftNumber: r[1] || '',
    poNumber: r[2] || '',
    billNumber: r[3] || '',
    partyName: r[4] || '',
    productName: r[5] || '',
    dateOfReceiving: r[6] || '',
    totalBillQuantity: parseFloat(r[7]) || 0,
    actualQuantity: parseFloat(r[8]) || 0,
    physicalCondition: r[9] || 'Good',
    moisture: r[10] || '',
    qtyDifferenceStatus: r[11] || 'Normal',
    differenceQty: parseFloat(r[12]) || 0,
    physicalImageOfProduct: r[13] || '',
    imageOfWeightSlip: r[15] || '',
    weighbridgeSlip: r[14] || '',
  }));
}

export function parseAccounts(rows: string[][]): AccountsRecord[] {
  return (rows || []).map((r) => ({
    timestamp: r[0] || '',
    firmName: r[31] || '',
    dateOfReceiving: r[1] || '',
    liftNumber: r[2] || '',
    type: r[3] || '',
    poNumber: r[4] || '',
    billNo: r[5] || '',
    partyName: r[6] || '',
    productName: r[7] || '',
    qty: parseFloat(r[8]) || 0,
    areaLifting: r[9] || '',
    leadTimeToReachFactory: parseFloat(r[10]) || 0,
    truckNo: r[11] || '',
    driverNo: r[12] || '',
    transporterName: r[13] || '',
    billImage: r[14] || '',
    biltyNo: r[15] || '',
    typeOfRate: r[16] || '',
    rate: parseFloat(r[17]) || 0,
    truckQty: parseFloat(r[18]) || 0,
    biltyImage: r[19] || '',
    qtyDifferenceStatus: r[20] || '',
    differenceQty: parseFloat(r[21]) || 0,
    weightSlip: r[22] || '',
    weightSlipCopy: r[23] || '',
    totalFreight: parseFloat(r[24]) || 0,
    actual1: r[25] || '',
    status: r[26] || 'Pending Audit',
    remark1: r[27] || '',
    auditRemark: r[28] || '',
    rectifyRemark: r[29] || '',
    reAuditRemark: r[30] || '',
    mismatchRemark: r[32] || '',
    finalAuditRemark: r[33] || '',
  }));
}

export function parseTally(rows: string[][]): TallyRecord[] {
  return (rows || []).map((r) => ({
    dateOfReceiving: r[0] || '',
    liftNumber: r[1] || '',
    type: r[2] || '',
    poNumber: r[3] || '',
    billNo: r[4] || '',
    partyName: r[5] || '',
    productName: r[6] || '',
    qty: parseFloat(r[7]) || 0,
    areaLifting: r[8] || '',
    leadTimeToReachFactory: parseFloat(r[9]) || 0,
    truckNo: r[10] || '',
    driverNo: r[11] || '',
    transporterName: r[12] || '',
    billImage: r[13] || '',
    biltyNo: r[14] || '',
    typeOfRate: r[15] || 'Per MT',
    rate: parseFloat(r[16]) || 0,
    truckQty: parseFloat(r[17]) || 0,
    biltyImage: r[18] || '',
    qtyDifferenceStatus: r[19] || 'Normal',
    differenceQty: parseFloat(r[20]) || 0,
    weightSlip: r[21] || '',
    totalFreight: parseFloat(r[22]) || 0,
  }));
}

export function parseOrderCancel(rows: string[][]): OrderCancelRecord[] {
  return (rows || []).map((r) => ({
    indentNo: r[0] || '',
    qty: parseFloat(r[1]) || 0,
    timestamp: r[2] || '',
  }));
}

export function parseUsers(rows: string[][]): UserRecord[] {
  return (rows || []).map((r, idx) => {
    // Exact mapping for Google Sheet tab 'Manage Users':
    // Col A (0): Full Name
    // Col B (1): User Name
    // Col C (2): Password
    // Col D (3): Page Access
    // Col E (4): Role
    if (r.length <= 6) {
      const name = r[0] || '';
      const username = r[1] || (name ? name.toLowerCase().replace(/\s+/g, '.') : `user_${idx + 1}`);
      const password = r[2] || '••••••••';
      const pageAccess = r[3] || 'All Pages';
      const role = r[4] || 'Staff';
      const isAll = pageAccess.toLowerCase() === 'all' || pageAccess.toLowerCase() === 'all pages';
      const permissions = isAll
        ? [
            'Raise Indents',
            'View Indents',
            'Approve Indents',
            'Generate PO',
            'Material Lifts',
            'Lab Test Entry',
            'Bilty Received',
            'Weighbridge Scale',
            'Material Receipt',
            'Accounts Verification',
            'Tally ERP Posting',
            'System Settings',
          ]
        : ['Raise Indents', 'View Indents'];

      return {
        id: username || `USR-${idx + 1}`,
        name,
        username,
        password,
        role,
        pageAccess: pageAccess === 'All' ? 'All Pages' : pageAccess,
        permissions,
        status: 'Active',
        lastActive: 'Synced',
      };
    }

    // Extended format fallback (if 8-9 cols present)
    const rawPermissions = r[6] || r[7] || '';
    const permissions = rawPermissions ? rawPermissions.split(',').map((p) => p.trim()).filter(Boolean) : [];
    return {
      id: r[0] || `USR-${idx + 1}`,
      name: r[1] || '',
      username: r[2] || (r[1] ? r[1].toLowerCase().replace(/\s+/g, '.') : 'user'),
      password: r[3] || '••••••••',
      role: r[4] || 'Staff',
      pageAccess: r[5] || 'Custom Access',
      permissions: permissions.length > 0 ? permissions : ['Raise Indents', 'View Indents'],
      status: (r[7] === 'Inactive' || r[6] === 'Inactive' ? 'Inactive' : 'Active') as 'Active' | 'Inactive',
      lastActive: r[8] || 'Recently',
    };
  });
}

/**
 * Cross-sheet linking engine
 * Replicates Google array formulas:
 * INDENT.RI-Indent No. -> PO.Indent Number -> DELIVERY.Po Number -> DELIVERY.LN-Lift Number
 * -> LAB TESTING / BILTY RECEIVED / MATERIAL RECEIPT.Lift Number -> ACCOUNTS/TALLY.Lift Number
 */
export function buildUnifiedLifecycle(
  indents: IndentRecord[],
  mgmt1: Mgmt1Record[],
  pos: PoRecord[],
  deliveries: DeliveryRecord[],
  labTests: LabTestingRecord[],
  receipts: MaterialReceiptRecord[],
  tally: TallyRecord[]
): UnifiedLifecycleItem[] {
  const items: UnifiedLifecycleItem[] = [];

  // Indexing maps for fast lookup
  const mgmtMap = new Map<string, Mgmt1Record>();
  mgmt1.forEach((m) => mgmtMap.set(m.indentNo, m));

  const poByIndentMap = new Map<string, PoRecord>();
  const poByNameMap = new Map<string, PoRecord>();
  pos.forEach((p) => {
    poByIndentMap.set(p.indentNumber, p);
    // synthesize poNumber if not explicit
    poByNameMap.set(`PO-${p.indentNumber}`, p);
  });

  const deliveriesByPoMap = new Map<string, DeliveryRecord[]>();
  deliveries.forEach((d) => {
    const key = d.poNumber;
    const list = deliveriesByPoMap.get(key) || [];
    list.push(d);
    deliveriesByPoMap.set(key, list);
  });

  const labByLiftMap = new Map<string, LabTestingRecord>();
  labTests.forEach((l) => labByLiftMap.set(l.liftNumber, l));

  const receiptByLiftMap = new Map<string, MaterialReceiptRecord>();
  receipts.forEach((r) => receiptByLiftMap.set(r.liftNumber, r));

  const tallyByLiftMap = new Map<string, TallyRecord>();
  tally.forEach((t) => tallyByLiftMap.set(t.liftNumber, t));

  // Process each Indent as primary flow origin
  indents.forEach((indent) => {
    const mgmt = mgmtMap.get(indent.riIndentNo);
    const po = poByIndentMap.get(indent.riIndentNo);
    const linkedDeliveries = po
      ? deliveriesByPoMap.get(`PO-${indent.riIndentNo}`) ||
        deliveriesByPoMap.get(indent.riIndentNo) ||
        []
      : [];

    if (linkedDeliveries.length > 0) {
      // Create lifecycle item for each lift under this indent/PO
      linkedDeliveries.forEach((deliv) => {
        const lab = labByLiftMap.get(deliv.liftNumber);
        const receipt = receiptByLiftMap.get(deliv.liftNumber);
        const tallyRec = tallyByLiftMap.get(deliv.liftNumber);

        let stage: LifecycleStage = 'In transit';
        if (tallyRec) {
          stage = 'Posted to Tally';
        } else if (lab) {
          stage = 'Quality check';
        } else if (receipt) {
          stage = 'Received';
        }

        // Calculate SLA delay
        let delayRes = computeStageDelay(
          deliv.timestamp,
          STAGE_SLAS[stage],
          lab?.dateOfTest || receipt?.dateOfReceiving || deliv.actual1
        );

        items.push({
          id: deliv.liftNumber,
          riIndentNo: indent.riIndentNo,
          poNumber: deliv.poNumber,
          liftNumber: deliv.liftNumber,
          vendorName: deliv.partyName || indent.vendorName,
          productName: deliv.productName || indent.rawMaterialName,
          qty: deliv.qty || indent.quantity,
          currentStage: stage,
          statusPill: delayRes.status,
          statusText: delayRes.statusLabel,
          delayDays: delayRes.delayDays,
          plannedDate: delayRes.plannedDate,
          actualDate: delayRes.actualDate,
          truckNo: deliv.truckNo,
          approvedQty: indent.approvedQty,
          actualQtyReceived: receipt?.actualQuantity,
          labStatus: (lab?.status as any) || 'Pending',
          lastUpdated:
            tallyRec?.dateOfReceiving ||
            receipt?.timestamp ||
            lab?.timestamp ||
            deliv.timestamp,
        });
      });
    } else {
      // Indent is before lifting stage
      let stage: LifecycleStage = 'Indent';
      let prevDate = indent.timestamp;
      let actualDate: string | undefined = undefined;

      if (po) {
        stage = 'PO raised';
        prevDate = mgmt?.timestamp || indent.timestamp;
        actualDate = po.timestamp;
      } else if (mgmt || indent.status === 'Approved') {
        stage = 'Approved';
        prevDate = indent.timestamp;
        actualDate = mgmt?.timestamp;
      }

      const delayRes = computeStageDelay(prevDate, STAGE_SLAS[stage], actualDate);

      items.push({
        id: indent.riIndentNo,
        riIndentNo: indent.riIndentNo,
        poNumber: po ? `PO-${indent.riIndentNo}` : undefined,
        vendorName: indent.vendorName,
        productName: indent.rawMaterialName,
        qty: indent.quantity,
        currentStage: stage,
        statusPill: delayRes.status,
        statusText: delayRes.statusLabel,
        delayDays: delayRes.delayDays,
        plannedDate: delayRes.plannedDate,
        actualDate: delayRes.actualDate,
        approvedQty: indent.approvedQty,
        lastUpdated: po?.timestamp || mgmt?.timestamp || indent.timestamp,
      });
    }
  });

  return items;
}

// REST API calls
export async function fetchAllData(signal?: AbortSignal) {
  const res = await fetch('/api/sheets-data', { signal });
  if (!res.ok) throw await responseError(res, 'Failed to fetch Supabase data');
  const json = await res.json();
  const raw = json.data || {};

  // Indent rows are stored either under 'INDENT' or 'Fms'
  const indentRows = raw['INDENT']?.length ? raw['INDENT'] : raw['Fms'] || [];
  const mgmt1Rows = raw['MGMT1'] || [];
  const poRows = raw['PO'] || [];
  const deliveryRows = raw['DELIVERY'] || [];
  const labRows = raw['LAB TESTING'] || [];
  const biltyRows = raw['BILTY RECEIVED'] || [];
  const receiptRows = raw['MATERIAL RECEIPT'] || [];
  const accountRows = raw['ACCOUNTS'] || [];
  const tallyRows = raw['TALLY'] || [];
  const cancelRows = raw['Order Cancel'] || [];
  const mismatchRows = raw['MISMATCH'] || [];

  const masterData: MasterData = json.master || {
    priorities: ['A', 'B', 'C'],
    vendors: [],
    rawMaterials: [],
    deliveryTypes: ['FOR', 'Ex-Works'],
    generatedBy: [],
    typesOfIndent: ['Fg Purchase', 'Raw Purchase'],
    transporters: [],
  };

  return {
    indents: parseIndents(indentRows),
    mgmt1: [],
    pos: parsePOs(poRows),
    deliveries: parseDeliveries(deliveryRows),
    labTests: parseLabTests(labRows),
    biltyList: parseBilty(biltyRows),
    receipts: parseMaterialReceipts(receiptRows),
    accounts: parseAccounts(accountRows),
    tally: parseTally(tallyRows),
    orderCancels: parseOrderCancel(cancelRows),
    mismatches: parseMismatches(mismatchRows),
    purchaseReturns: (json.purchaseReturns || []) as PurchaseReturnRecord[],
    debitNotes: (json.debitNotes || []) as DebitNoteRecord[],
    fullkitting: (json.fullkitting || []) as FullkittingRecord[],
    master: masterData,
    syncStatus: {
      connected: json.source !== 'seed-fallback',
      lastSyncedAt: json.lastSynced || new Date().toISOString(),
      source: json.source,
    },
  };
}

export async function fetchMasterData(): Promise<MasterData> {
  const res = await fetch('/api/master');
  if (!res.ok) throw await responseError(res, 'Failed to fetch master data');
  return res.json();
}

export async function fetchSyncStatus(): Promise<SyncStatus> {
  const res = await fetch('/api/sync-status');
  if (!res.ok) throw await responseError(res, 'Failed to fetch sync status');
  return res.json();
}

export async function testConnection() {
  const res = await fetch('/api/test-connection', { method: 'POST' });
  return res.json();
}


export async function postIndent(data: any) {
  const res = await fetch('/api/indents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await responseError(res, 'Failed to raise indent');
  return res.json();
}

export async function postApproval(data: { indentNo: string; haveToPurchase: string; approvedQty: number }) {
  const res = await fetch('/api/approvals', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await responseError(res, 'Failed to submit approval');
  return res.json();
}

export async function postPO(data: any) {
  const res = await fetch('/api/pos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await responseError(res, 'Failed to generate PO');
  return res.json();
}

export async function putPO(indentNumber: string, data: any) {
  const res = await fetch(`/api/pos/${encodeURIComponent(indentNumber)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await responseError(res, 'Failed to revise / update PO');
  return res.json();
}

export async function postDelivery(data: any) {
  const res = await fetch('/api/deliveries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await responseError(res, 'Failed to log delivery lift');
  return res.json();
}

export async function postLabTest(data: any) {
  const res = await fetch('/api/lab-testing', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await responseError(res, 'Failed to log lab test result');
  return res.json();
}

export async function postMaterialReceipt(data: any) {
  const res = await fetch('/api/material-receipt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await responseError(res, 'Failed to log material receipt');
  return res.json();
}

export async function patchMismatch(
  id: string,
  data: { status: MismatchRecord['status']; resolutionRemark?: string },
) {
  const res = await fetch(`/api/mismatches/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const result = await res.json().catch(() => ({}));
    throw new Error(result.error || 'Failed to update mismatch');
  }
  return res.json();
}

export async function actOnMismatch(liftNumber: string, action: MismatchAction, remark?: string, returnQty?: number) {
  const res = await fetch(`/api/mismatches/lifts/${encodeURIComponent(liftNumber)}/action`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, remark, returnQty }),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Mismatch action failed');
  return result;
}

export async function updateDebitNote(id: string, data: import('../types').DebitNoteInput): Promise<{ success: boolean; debitNoteNumber: string }> {
  const res = await fetch(`/api/debit-notes/${encodeURIComponent(id)}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Failed to update debit note');
  return result;
}

export async function createFullkitting(liftNumber: string, data: FullkittingInput): Promise<{ success: boolean }> {
  const res = await fetch(`/api/fullkitting/${encodeURIComponent(liftNumber)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Failed to create kitting');
  return result;
}

export async function decidePurchaseReturn(returnId: string, decision: 'approved' | 'rejected'): Promise<{ success: boolean; returnNumber: string }> {
  const res = await fetch(`/api/purchase-returns/${encodeURIComponent(returnId)}/decision`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision }),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Failed to update purchase return approval');
  return result;
}

export async function postPurchaseReturn(data: PurchaseReturnInput): Promise<{ success: boolean; returnNumber: string }> {
  const res = await fetch('/api/purchase-returns', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Failed to save purchase return');
  return result;
}

export async function fetchPurchaseReturnDocuments(liftNumber: string): Promise<{ billImage: string; weightSlip: string; mismatchRemark: string }> {
  const res = await fetch(`/api/purchase-returns/lifts/${encodeURIComponent(liftNumber)}/documents`);
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Failed to load return documents');
  return result;
}

export async function postBilty(data: any) {
  const res = await fetch('/api/bilty', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await responseError(res, 'Failed to record Bilty LR details');
  return res.json();
}

export type AccountsWorkflowAction =
  | 'audit-done'
  | 'audit-not-done'
  | 'rectify-done'
  | 'reaudit-done'
  | 'reaudit-not-done'
  | 'tally-done'
  | 'final-audit-done'
  | 'final-audit-not-done';

export async function postAccountsWorkflow(
  liftNumber: string,
  data: { action: AccountsWorkflowAction; remark?: string }
) {
  const res = await fetch(`/api/accounts/${encodeURIComponent(liftNumber)}/workflow`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const response = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(response.error || 'Failed to update Accounts workflow');
  return response;
}

export async function postOrderCancel(data: { indentNo: string; qty: number }) {
  const res = await fetch('/api/order-cancel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await responseError(res, 'Failed to cancel order');
  return res.json();
}

export async function fetchUsers(): Promise<UserRecord[]> {
  const res = await fetch('/api/users');
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok || !contentType.includes('application/json')) {
    throw new Error(
      `Server returned ${res.status} (${contentType || 'non-JSON'}). Backend server may need restart.`
    );
  }
  const rows = await res.json();
  return parseUsers(rows);
}

export async function postUser(data: Partial<UserRecord>) {
  const res = await fetch('/api/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok || !contentType.includes('application/json')) {
    throw new Error(
      `Server returned ${res.status}. Please restart backend server with: npm run dev`
    );
  }
  return res.json();
}

export async function putUser(id: string, data: Partial<UserRecord>) {
  const res = await fetch(`/api/users/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok || !contentType.includes('application/json')) {
    throw new Error(
      `Server returned ${res.status}. Please restart backend server with: npm run dev`
    );
  }
  return res.json();
}

export async function deleteUser(id: string) {
  const res = await fetch(`/api/users/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok || !contentType.includes('application/json')) {
    throw new Error(
      `Server returned ${res.status}. Please restart backend server with: npm run dev`
    );
  }
  return res.json();
}

/**
 * Upload any file through the backend storage endpoint.
 */
export async function uploadFileToDrive(
  file: File,
  folderId?: string
): Promise<{ success: boolean; fileUrl: string; fileId?: string; fileName: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const base64Data = reader.result as string;
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            base64Data,
            folderId: folderId || '1YACXtwhmExx0bojVEpSF1ZQ9BU9FA8KM',
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `Upload failed with status ${res.status}`);
        }
        const data = await res.json();
        resolve(data);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

export const apiClient = {
  getAllData: fetchAllData,
  getSyncStatus: fetchSyncStatus,
  testConnection,
  createIndent: postIndent,
  approveRejectIndent: postApproval,
  createPo: postPO,
  updatePo: putPO,
  createDelivery: postDelivery,
  createLabTest: postLabTest,
  createMaterialReceipt: postMaterialReceipt,
  updateMismatch: patchMismatch,
  actOnMismatch,
  createPurchaseReturn: postPurchaseReturn,
  updateDebitNote,
  decidePurchaseReturn,
  createFullkitting,
  getPurchaseReturnDocuments: fetchPurchaseReturnDocuments,
  createBilty: postBilty,
  updateAccountsWorkflow: postAccountsWorkflow,
  cancelOrder: postOrderCancel,
  getUsers: fetchUsers,
  createUser: postUser,
  updateUser: putUser,
  deleteUser: deleteUser,
  getMasterData: fetchMasterData,
  uploadFile: uploadFileToDrive,
};
