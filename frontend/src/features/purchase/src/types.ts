/**
 * Refrasynth Purchase FMS - Shared Types
 * Exact 1-to-1 representation of Google Sheets Tabs & Columns
 */

export interface IndentRecord {
  timestamp: string;
  riIndentNo: string;
  generatedBy: string;
  vendorName: string;
  rawMaterialName: string;
  quantity: number;
  currentStock: number;
  typeOfIndent: string; // Fg Purchase, Raw Purchase, Regular
  priority?: string; // A, B, C
  notes: string;
  deliveryOrderNo: string;
  planned: string;
  actual: string;
  delay: string;
  status: string; // Open, Approved, Rejected, PO Raised, Closed
  approvedQty: number;
  planned2: string;
  actual2: string;
  timeDelay2: string;
  poCopy: string;
  planned3: string;
  actual3: string;
  timeDelay3: string;
  rate: number;
  typeOfDelivery: string; // FOR, Ex-Works
}

export interface MasterData {
  priorities: string[];
  vendors: string[];
  rawMaterials: string[];
  deliveryTypes: string[];
  generatedBy: string[];
  typesOfIndent: string[];
  transporters: string[];
}

export interface Mgmt1Record {
  timestamp: string;
  indentNo: string;
  haveToPurchase: string; // Yes, No, Review
  approvedQty: number;
}

export interface PoRecord {
  timestamp: string;
  poNumber?: string;
  indentNumber: string;
  haveToMakePo: string; // Yes, No
  partyName: string;
  productName: string;
  quantity: number;
  rate: number;
  aluminaPercent: number;
  ironPercent: number;
  leadTimeToLift: number; // in days
  poCopy: string;
  totalAmount: number;
  advanceToBePaid: number;
  toBePaidAmount: number;
  whenToBePaid: string;
  typeOfDelivery: string;
  notes: string;
  totalLifted: number;
  pendingQty: number;
  orderCancelQty: number;
  status: string; // Active, Partially Lifted, Completed, Cancelled
  planned: string;
  actual: string;
  timeDelay: string;
  planned3?: string;
  actual3?: string;
  timeDelay3?: string;
}

export interface DeliveryRecord {
  timestamp: string;
  liftNumber: string; // LN-Lift Number
  type: string;
  poNumber: string;
  billNo: string;
  partyName: string;
  productName: string;
  areaLifting: string;
  qty: number;
  leadTimeToReachFactory: number; // in days
  truckNo: string;
  driverNo: string;
  transporterName: string;
  billImage: string;
  typeOfRate: string;
  rate: number;
  truckQty: number;
  planned1: string;
  actual1: string;
  timeDelay1: string;
  moisture: string;
  qtyDifference: number;
  planned2: string;
  actual2: string;
  timeDelay2: string;
  status2: string;
  planned3: string;
  actual3: string;
  timeDelay3: string;
  biltyCopy: string;
}

export interface LabTestingRecord {
  timestamp: string;
  liftNumber: string;
  status: string; // Pass, Fail, Under Testing
  dateOfTest: string;
  moisturePercent: number;
  bdPercent: number; // Bulk Density
  apPercent: number; // Apparent Porosity
  ironPercent?: number;
  aluminaPercent?: number;
  sieveAnalysis: string;
  loiPercent: number; // Loss On Ignition
  sio2Percent: number;
  caoPercent: number;
  mgoPercent: number;
  tio2Percent: number;
  k2oNa2oPercent: number;
  freeIronPercent: number;
}

export type MismatchStatus = 'open' | 'under_review' | 'resolved' | 'waived' | 'acknowledged' | 'purchase_return';

export interface MismatchRecord {
  id: string;
  timestamp: string;
  updatedAt: string;
  liftNumber: string;
  poNumber: string;
  partyName: string;
  productName: string;
  mismatchType: string;
  expectedValue: string;
  actualValue: string;
  differenceQuantity?: number;
  status: MismatchStatus;
  resolutionRemark: string;
  sentToPrAt?: string;
  prRemark?: string;
  actionType?: string;
}

export type MismatchAction = 'acknowledge' | 'resolve' | 'purchase_return';

export interface PurchaseReturnRecord {
  id: string;
  returnNumber: string;
  liftNumber: string;
  poNumber: string;
  partyName: string;
  productName: string;
  quantity: number;
  unit: string;
  reason: string;
  status: string;
  timestamp: string;
  productRate?: number;
  totalQuantity?: number;
  previousReturnQuantity?: number;
  billNumber?: string;
  billImage?: string;
  weightSlip?: string;
  transporterName?: string;
  vehicleNumber?: string;
  creditNoteImage?: string;
  mismatchRemark?: string;
}

export interface FullkittingReference {
  date: string; firmName: string; billingQuantity: number; areaLifting: string; type: string;
  poRate: number; transportRate: number; truckQty: number; billImage: string; weightSlip: string;
  driverNo: string; leadTime: string; dateReceived: string; billQty: number; actualQty: number; moisture: string;
  poDate: string; generatedBy: string; indentQuantity: number; priority: string; deliveryOrderNo: string;
  indentRemark: string; approvedQty: number; approvalStatus: string; approvalRemark: string;
  totalAmount: number; poCopy: string; advanceAmount: number; balanceAmount: number; poNotes: string;
}

export interface FullkittingDetails {
  createdAt: string; fmsName: string; status: string; transporterName: string; vehicleNumber: string;
  fromLocation: string; toLocation: string; materialLoadDetails: string; biltyNumber: string;
  rateType: string; amount: number | null; transporterBillImage: string; remarks: string;
}

export interface FullkittingInput {
  indentNo: string; fmsName: string; status: 'Yes' | 'No'; transporterName: string; vehicleNumber: string;
  fromLocation: string; toLocation: string; materialLoadDetails: string; biltyNumber: string;
  rateType: string; amount: string; transporterBillImagePath: string; fullkittingRemarks: string;
}

export interface FullkittingRecord {
  liftNumber: string;
  status: 'Pending' | 'Done';
  completedAt: string;
  mismatchRemark?: string;
  indentNo: string;
  poNumber: string;
  partyName: string;
  productName: string;
  quantity: number;
  billNo: string;
  transporterName: string;
  truckNo: string;
  biltyNo: string;
  rateType: string;
  transportRate: number;
  biltyImage: string;
  reference: FullkittingReference;
  kitting: FullkittingDetails | null;
}

export interface DebitNoteRecord {
  id: string;
  debitNoteNumber: string;
  returnNumber: string;
  liftNumber: string;
  poNumber: string;
  partyName: string;
  amount: number;
  reason: string;
  status: string;
  timestamp: string;
  mismatchRemark?: string;
  details?: DebitNoteDetails;
  updatedAt?: string;
}

export interface DebitNoteDetails {
  liftNumber: string;
  indentNumber: string;
  returnNumber: string;
  firmName: string;
  partyName: string;
  productName: string;
  quantity: number;
  productRate: number;
  billNumber: string;
  billImageUrl: string;
  creditNoteUrl: string;
  transporterName: string;
  vehicleNumber: string;
  quantityDifferenceStatus: string;
  debitImageUrl: string;
}

export interface DebitNoteInput {
  amount: number;
  reason: string;
  details: DebitNoteDetails;
  expectedUpdatedAt?: string;
}

export interface PurchaseReturnInput {
  returnId?: string;
  requestId: string;
  liftNumber: string;
  quantity: number;
  reason: string;
  productRate: number;
  billNumber: string;
  transporterName: string;
  vehicleNumber: string;
  creditNoteImagePath?: string;
}

export interface BiltyRecord {
  timestamp: string;
  liftNumber: string;
  biltyNo: string;
  biltyCopy: string;
  biltyDate?: string;
  transporterName?: string;
  truckNo?: string;
  freightAmount?: number;
}

export interface MaterialReceiptRecord {
  timestamp: string;
  liftNumber: string;
  poNumber: string;
  billNumber: string;
  partyName: string;
  productName: string;
  dateOfReceiving: string;
  totalBillQuantity: number;
  actualQuantity: number;
  physicalCondition: string; // Good, Moisture Detected, Clumpy, Contaminated, Bad
  moisture: string;
  qtyDifferenceStatus: string; // Normal, Shortage, Excess
  differenceQty: number;
  physicalImageOfProduct: string;
  imageOfWeightSlip: string;
  weighbridgeSlip?: string;
  grossWt?: number;
  tareWt?: number;
  netWt?: number;
  difference?: number;
  materialCondition?: string;
  remarks?: string;
}

export interface AccountsRecord {
  timestamp: string;
  firmName: string;
  dateOfReceiving: string;
  liftNumber: string;
  type: string;
  poNumber: string;
  billNo: string;
  partyName: string;
  productName: string;
  qty: number;
  areaLifting: string;
  leadTimeToReachFactory: number;
  truckNo: string;
  driverNo: string;
  transporterName: string;
  billImage: string;
  biltyNo: string;
  typeOfRate: string;
  rate: number;
  truckQty: number;
  biltyImage: string;
  qtyDifferenceStatus: string;
  differenceQty: number;
  weightSlip: string;
  weightSlipCopy: string;
  totalFreight: number;
  actual1: string;
  status: string;
  remark1: string;
  auditRemark: string;
  rectifyRemark: string;
  reAuditRemark: string;
  mismatchRemark?: string;
  finalAuditRemark?: string;
}

export interface TallyRecord {
  dateOfReceiving: string;
  liftNumber: string;
  type: string;
  poNumber: string;
  billNo: string;
  partyName: string;
  productName: string;
  qty: number;
  areaLifting: string;
  leadTimeToReachFactory: number;
  truckNo: string;
  driverNo: string;
  transporterName: string;
  billImage: string;
  biltyNo: string;
  typeOfRate: string;
  rate: number;
  truckQty: number;
  biltyImage: string;
  qtyDifferenceStatus: string;
  differenceQty: number;
  weightSlip: string;
  totalFreight: number;
}

export interface OrderCancelRecord {
  indentNo: string;
  qty: number;
  timestamp: string;
}

export type LifecycleStage =
  | 'Indent'
  | 'Approved'
  | 'PO raised'
  | 'In transit'
  | 'Quality check'
  | 'Received'
  | 'Posted to Tally';

export type DelayStatus = 'on_time' | 'pending' | 'delayed';

export interface UnifiedLifecycleItem {
  id: string; // RI-2026-001 or LN-2026-001
  riIndentNo: string;
  poNumber?: string;
  liftNumber?: string;
  vendorName: string;
  productName: string;
  qty: number;
  currentStage: LifecycleStage;
  statusPill: DelayStatus;
  statusText: string;
  delayDays: number;
  plannedDate: string;
  actualDate?: string;
  truckNo?: string;
  approvedQty?: number;
  actualQtyReceived?: number;
  labStatus?: 'Pass' | 'Fail' | 'Pending';
  lastUpdated: string;
}

export interface UserRecord {
  id: string; // Col A: User ID
  name: string; // Col B: Full Name
  username: string; // Col C: User Name
  password?: string; // Col D: Password
  role: string; // Col E: Role
  pageAccess?: string; // Col F: Page Access
  permissions: string[]; // Col G: Allowed Module Access
  email?: string;
  phone?: string;
  department?: string;
  status: 'Active' | 'Inactive'; // Col H: Status
  lastActive: string; // Col I: Last Active
}

export interface SyncStatus {
  connected?: boolean;
  connectedToGoogleSheets: boolean;
  connectedToSupabase?: boolean;
  connectionMode?: string;
  usingSeedFallback: boolean;
  sheetId?: string;
  serviceAccountEmail?: string;
  lastSyncedAt: string;
  counts: {
    indents: number;
    approvals: number;
    pos: number;
    deliveries: number;
    labTests: number;
    biltyReceived: number;
    receipts: number;
    accounts: number;
    tally: number;
    orderCancels: number;
    users?: number;
  };
}
