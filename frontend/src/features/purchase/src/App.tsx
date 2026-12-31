import React, { lazy as reactLazy, Suspense, useState, useEffect, useMemo } from 'react';
import { createPreloadableLazy, installRoutePreloading } from '../../../workspace/shared/route-preload.js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { HashRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from './components/Sidebar';
import { RaiseIndentModal } from './components/RaiseIndentModal';
import { GeneratePoModal } from './components/GeneratePoModal';
import { LogLiftModal } from './components/LogLiftModal';
import { apiClient, buildUnifiedLifecycle } from './services/api';
import type { AccountsWorkflowAction } from './services/api';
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
  SyncStatus,
  UnifiedLifecycleItem,
  MasterData,
  MismatchRecord,
  MismatchAction,
  PurchaseReturnRecord,
  PurchaseReturnInput,
  DebitNoteRecord,
  FullkittingRecord,
} from './types';
import { ShieldAlert } from 'lucide-react';
import { toast } from 'react-toastify';
import { canAct, canOpenPath, firstAllowedPath, PERMISSIONS } from './utils/access';
import {
  AUTH_EXPIRED_EVENT,
  getStoredUser,
  requestWorkspaceSignIn,
  logoutWorkspace,
  type AuthUser,
} from './services/auth';

const lazy = createPreloadableLazy(reactLazy);
const DashboardPage = lazy(() => import('./pages/DashboardPage').then(module => ({ default: module.DashboardPage })));
const IndentsPage = lazy(() => import('./pages/IndentsPage').then(module => ({ default: module.IndentsPage })));
const ApprovalsPage = lazy(() => import('./pages/ApprovalsPage').then(module => ({ default: module.ApprovalsPage })));
const PurchaseOrdersPage = lazy(() => import('./pages/PurchaseOrdersPage').then(module => ({ default: module.PurchaseOrdersPage })));
const PoHistoryPage = lazy(() => import('./pages/PoHistoryPage').then(module => ({ default: module.PoHistoryPage })));
const MaterialLiftsPage = lazy(() => import('./pages/MaterialLiftsPage').then(module => ({ default: module.MaterialLiftsPage })));
const LabTestingPage = lazy(() => import('./pages/LabTestingPage').then(module => ({ default: module.LabTestingPage })));
const BiltyReceivedPage = lazy(() => import('./pages/BiltyReceivedPage').then(module => ({ default: module.BiltyReceivedPage })));
const MaterialReceiptPage = lazy(() => import('./pages/MaterialReceiptPage').then(module => ({ default: module.MaterialReceiptPage })));
const AccountsTallyPage = lazy(() => import('./pages/AccountsTallyPage').then(module => ({ default: module.AccountsTallyPage })));
const UserManagementPage = lazy(() => import('./pages/UserManagementPage').then(module => ({ default: module.UserManagementPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then(module => ({ default: module.SettingsPage })));
const MismatchPage = lazy(() => import('./pages/MismatchPage').then(module => ({ default: module.MismatchPage })));
const FullkittingPage = lazy(() => import('./pages/FullkittingPage').then(module => ({ default: module.FullkittingPage })));
const PurchaseReturnPage = lazy(() => import('./pages/PurchaseReturnPage').then(module => ({ default: module.PurchaseReturnPage })));
const PurchaseReturnApprovalPage = lazy(() => import('./pages/PurchaseReturnApprovalPage').then(module => ({ default: module.PurchaseReturnApprovalPage })));
const DebitNotePage = lazy(() => import('./pages/DebitNotePage').then(module => ({ default: module.DebitNotePage })));

installRoutePreloading([
 ['/', DashboardPage], ['/indents', IndentsPage], ['/approvals', ApprovalsPage],
 ['/pos', PurchaseOrdersPage], ['/po-history', PoHistoryPage], ['/deliveries', MaterialLiftsPage],
 ['/material-receipt', MaterialReceiptPage], ['/lab-testing', LabTestingPage], ['/bilty', BiltyReceivedPage],
 ['/accounts-tally', AccountsTallyPage], ['/mismatch', MismatchPage], ['/fullkitting', FullkittingPage],
 ['/purchase-return', PurchaseReturnPage], ['/purchase-return-approval', PurchaseReturnApprovalPage], ['/debit-note', DebitNotePage],
]);
const FMS_CACHE_STORAGE_KEY = 'refra_fms_client_cache_v3';
const purchaseScope = (user: AuthUser) => JSON.stringify([user.id, user.role, user.pageAccess, [...user.permissions].sort()]);

function getInitialClientCache(cacheKey: string): any {
  try {
    // Clear deprecated cache keys
    localStorage.removeItem('refra_fms_client_cache_v1');
    localStorage.removeItem('refra_fms_client_cache_v2');
    const raw = localStorage.getItem(cacheKey);
    if (raw) return JSON.parse(raw);
  } catch (err) {
    console.warn('Failed to parse local FMS cache', err);
  }
  return null;
}

const AppContent: React.FC<{ user: AuthUser; onLogout: () => void }> = ({ user, onLogout }) => {
  const location = useLocation();
  const navigate = useNavigate();

  const scope = purchaseScope(user);
  const cacheStorageKey = `${FMS_CACHE_STORAGE_KEY}:${scope}`;
  const purchaseDataKey = ['purchase', 'workspace-data', scope, location.pathname] as const;
  const initialCache = useMemo(() => getInitialClientCache(cacheStorageKey), [cacheStorageKey]);

  // Primary Data State (Hydrated immediately from local storage for 0ms initial paint!)
  const [indents, setIndents] = useState<IndentRecord[]>(initialCache?.indents || []);
  const [mgmt1, setMgmt1] = useState<Mgmt1Record[]>([]);
  const [pos, setPos] = useState<PoRecord[]>(initialCache?.pos || []);
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>(initialCache?.deliveries || []);
  const [labTests, setLabTests] = useState<LabTestingRecord[]>(initialCache?.labTests || []);
  const [biltyList, setBiltyList] = useState<BiltyRecord[]>(initialCache?.biltyList || []);
  const [receipts, setReceipts] = useState<MaterialReceiptRecord[]>(initialCache?.receipts || []);
  const [accounts, setAccounts] = useState<AccountsRecord[]>(initialCache?.accounts || []);
  const [tally, setTally] = useState<TallyRecord[]>(initialCache?.tally || []);
  const [orderCancels, setOrderCancels] = useState<OrderCancelRecord[]>(initialCache?.orderCancels || []);
  const [mismatches, setMismatches] = useState<MismatchRecord[]>(initialCache?.mismatches || []);
  const [purchaseReturns, setPurchaseReturns] = useState<PurchaseReturnRecord[]>(initialCache?.purchaseReturns || []);
  const [debitNotes, setDebitNotes] = useState<DebitNoteRecord[]>(initialCache?.debitNotes || []);
  const [fullkitting, setFullkitting] = useState<FullkittingRecord[]>(initialCache?.fullkitting || []);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | undefined>(initialCache?.syncStatus);
  const [masterData, setMasterData] = useState<MasterData>(
    initialCache?.master || {
      priorities: ['A', 'B', 'C'],
      vendors: [],
      rawMaterials: [],
      deliveryTypes: ['FOR', 'Ex-Works'],
      generatedBy: [],
      typesOfIndent: ['Fg Purchase', 'Raw Purchase'],
      transporters: [],
    }
  );

  // UI States: if cached data already exists, UI is immediately visible (0s delay!)
  const queryClient = useQueryClient();
  const purchaseData = useQuery({
    queryKey: purchaseDataKey,
    queryFn: ({ signal }) => apiClient.getAllData(signal),
    staleTime: 30 * 60 * 1000,
    refetchInterval: 30 * 60 * 1000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
  const isLoading = !initialCache && purchaseData.isPending;
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Modals
  const [isRaiseIndentOpen, setIsRaiseIndentOpen] = useState(false);
  const [isGeneratePoOpen, setIsGeneratePoOpen] = useState(false);
  const [isLogLiftOpen, setIsLogLiftOpen] = useState(false);
  const [selectedPoForLift, setSelectedPoForLift] = useState<string | undefined>(undefined);

  const showNotification = (type: 'success' | 'error', message: string) => {
    toast[type](message);
  };

  useEffect(() => {
      const data = purchaseData.data;
      if (!data) return;
      setIndents(data.indents || []);
      setMgmt1(data.mgmt1 || []);
      setPos(data.pos || []);
      setDeliveries(data.deliveries || []);
      setLabTests(data.labTests || []);
      setBiltyList(data.biltyList || []);
      setReceipts(data.receipts || []);
      setAccounts(data.accounts || []);
      setTally(data.tally || []);
      setOrderCancels(data.orderCancels || []);
      setMismatches(data.mismatches || []);
      setPurchaseReturns(data.purchaseReturns || []);
      setDebitNotes(data.debitNotes || []);
      setFullkitting(data.fullkitting || []);
      setSyncStatus(data.syncStatus);
      if (data.master) {
        setMasterData(data.master);
      }
      try {
        localStorage.setItem(cacheStorageKey, JSON.stringify(data));
      } catch (e) {
        // ignore localStorage quota warnings
      }
  }, [purchaseData.data, purchaseData.dataUpdatedAt, cacheStorageKey]);

  const fetchData = async (isManual = false) => {
    if (isManual) setIsRefreshing(true);
    try {
      // A refresh after a write must not reuse a read started before that write.
      await queryClient.cancelQueries({ queryKey: purchaseDataKey, exact: true });
      await purchaseData.refetch({ throwOnError: true });
      if (isManual) {
        showNotification('success', 'Synchronized latest changes from Supabase.');
      }
    } catch (err: any) {
      console.error('Error fetching application data:', err);
      if (isManual) {
        showNotification('error', `Failed to sync: ${err.message}`);
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  // Derived lifecycle items
  const lifecycleItems: UnifiedLifecycleItem[] = useMemo(() => buildUnifiedLifecycle(
    indents,
    mgmt1,
    pos,
    deliveries,
    labTests,
    receipts,
    tally
  ), [indents, mgmt1, pos, deliveries, labTests, receipts, tally]);

  // Memoized active POs with Planned 3 for LogLiftModal
  const activePosForLift = useMemo(() => {
    return pos.filter((p) => {
      const isActive = p.status === 'Active' || p.status === 'Partially Lifted';
      return isActive;
    });
  }, [pos]);

  // Action handlers
  const handleRaiseIndent = async (data: Partial<IndentRecord>) => {
    try {
      await apiClient.createIndent(data);
      showNotification('success', `Indent ${data.riIndentNo} saved successfully.`);
      await fetchData();
    } catch (err: any) {
      showNotification('error', `Failed to raise indent: ${err.message}`);
      throw err;
    }
  };

  const handleApproveReject = async (data: {
    indentNo: string;
    haveToPurchase: string;
    approvedQty: number;
  }) => {
    try {
      const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
      const isApproved = data.haveToPurchase === 'Yes';

      // 1. Optimistic UI update: instantly update list in 0ms so modal dismisses without delay
      setIndents((prev) =>
        prev.map((ind) => {
          if (ind.riIndentNo === data.indentNo) {
            return {
              ...ind,
              status: isApproved ? 'Approved' : 'Rejected',
              approvedQty: data.approvedQty,
              actual: nowStr,
            };
          }
          return ind;
        })
      );

      // 2. Fast API call
      await apiClient.approveRejectIndent(data);
      showNotification(
        'success',
        `Indent ${data.indentNo} marked as ${isApproved ? 'Approved' : 'Rejected'}.`
      );

      // 3. Background refresh to stay in sync
      fetchData(false).catch(() => {});
    } catch (err: any) {
      showNotification('error', `Approval failed: ${err.message}`);
      throw err;
    }
  };

  const handleGeneratePo = async (poData: any) => {
    try {
      await apiClient.createPo(poData);
      showNotification('success', `PO created and linked to Indent ${poData.indentNumber}.`);
      await fetchData();
    } catch (err: any) {
      showNotification('error', `Failed to generate PO: ${err.message}`);
      throw err;
    }
  };

  const handleRevisePo = async (indentNumber: string, poData: any) => {
    try {
      await apiClient.updatePo(indentNumber, poData);
      showNotification('success', `Purchase Order PO-${indentNumber} revised & updated successfully.`);
      await fetchData();
    } catch (err: any) {
      showNotification('error', `Failed to revise PO: ${err.message}`);
      throw err;
    }
  };

  const handleLogLift = async (liftData: any) => {
    try {
      await apiClient.createDelivery(liftData);
      showNotification('success', `Lift ${liftData.liftNumber} logged in DELIVERY tab.`);
      await fetchData();
    } catch (err: any) {
      showNotification('error', `Failed to log lift: ${err.message}`);
      throw err;
    }
  };

  const handleLogLabTest = async (labData: any) => {
    try {
      await apiClient.createLabTest(labData);
      showNotification(
        'success',
        `Lab Certificate of Analysis recorded for ${labData.liftNumber} (${labData.status}).`
      );
      await fetchData();
    } catch (err: any) {
      showNotification('error', `Failed to record lab test: ${err.message}`);
      throw err;
    }
  };

  const handleLogBilty = async (biltyData: any) => {
    try {
      const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
      const targetLift = String(biltyData.liftNumber || '').trim().toLowerCase();
      // Optimistic UI update in 0ms so lift immediately moves from Pending to History
      setBiltyList((prev) => [
        {
          timestamp: biltyData.biltyDate || nowStr,
          liftNumber: biltyData.liftNumber,
          biltyNo: biltyData.biltyNo || '',
          biltyCopy: biltyData.biltyCopy || '',
        },
        ...prev.filter(
          (b) => String(b.liftNumber || '').trim().toLowerCase() !== targetLift
        ),
      ]);

      await apiClient.createBilty(biltyData);
      showNotification(
        'success',
        `Bilty / LR ${biltyData.biltyNo || ''} logged successfully for Lift ${biltyData.liftNumber}.`
      );
      fetchData(false).catch(() => {});
    } catch (err: any) {
      showNotification('error', `Failed to record Bilty LR: ${err.message}`);
      throw err;
    }
  };

  const handleLogReceipt = async (receiptData: any) => {
    try {
      await apiClient.createMaterialReceipt(receiptData);
      showNotification(
        'success',
        `Weighbridge slip ${receiptData.weighbridgeSlip} logged and cascaded to Accounts & Tally.`
      );
      await fetchData();
    } catch (err: any) {
      showNotification('error', `Failed to log receipt: ${err.message}`);
      throw err;
    }
  };

  const handleAccountsWorkflow = async (
    liftNumber: string,
    action: AccountsWorkflowAction,
    remark?: string
  ) => {
    try {
      const result = await apiClient.updateAccountsWorkflow(liftNumber, { action, remark });
      showNotification('success', `Lift ${liftNumber} moved to ${result.status}.`);
      await fetchData();
    } catch (err: any) {
      showNotification('error', `Accounts update failed: ${err.message}`);
      throw err;
    }
  };

  const handleMismatchAction = async (
    liftNumber: string,
    action: MismatchAction,
    remark?: string,
    returnQty?: number,
  ) => {
    try {
      await apiClient.actOnMismatch(liftNumber, action, remark, returnQty);
      showNotification('success', action === 'purchase_return' ? 'Entry sent to Purchase Return.' : 'Mismatch resolved and sent to Accounts Audit.');
      await fetchData();
    } catch (err: any) {
      showNotification('error', `Mismatch update failed: ${err.message}`);
      throw err;
    }
  };

  const handleCreatePurchaseReturn = async (data: PurchaseReturnInput) => {
    const result = await apiClient.createPurchaseReturn(data);
    showNotification('success', `Purchase Return ${result.returnNumber} saved successfully.`);
    await fetchData();
  };

  const handlePurchaseReturnDecision = async (returnId: string, decision: 'approved' | 'rejected') => {
    const result = await apiClient.decidePurchaseReturn(returnId, decision);
    showNotification('success', `Purchase Return ${result.returnNumber} ${decision}.`);
    await fetchData();
  };

  const handleCancelOrder = async (cancelData: { indentNo: string; qty: number }) => {
    try {
      await apiClient.cancelOrder(cancelData);
      showNotification('success', `Recorded order cancellation for Indent ${cancelData.indentNo}.`);
      await fetchData();
    } catch (err: any) {
      showNotification('error', `Failed to cancel order: ${err.message}`);
      throw err;
    }
  };

  // Compute page title based on path
  const getPageTitle = (path: string) => {
    switch (path) {
      case '/':
        return {
          title: 'Plant Operations Overview',
          sub: 'Live refractory purchase, lifting & kiln supply monitor',
        };
      case '/indents':
        return {
          title: 'Purchase Requisitions',
          sub: 'Raw material requisition register (INDENT tab)',
        };
      case '/approvals':
        return {
          title: 'Management Approval',
          sub: 'Purchase commercial authorization desk (MGMT1 tab)',
        };
      case '/pos':
        return {
          title: 'Make PO',
          sub: 'Supplier contracts, chemistry limits & balances (PO tab)',
        };
      case '/po-history':
        return {
          title: 'PO History',
          sub: 'Historical purchase orders registry & lifting status',
        };
      case '/deliveries':
        return {
          title: 'Material Lifts & Dispatch',
          sub: 'Truck transit, transporters & road logistics (DELIVERY tab)',
        };
      case '/material-receipt':
        return {
          title: 'Weighbridge & Receipt',
          sub: 'Gross/Tare weighbridge scale & inspection (MATERIAL RECEIPT tab)',
        };
      case '/lab-testing':
        return {
          title: 'Refractory Lab Testing',
          sub: 'Physical BD/AP & chemical oxide assay (LAB TESTING tab)',
        };
      case '/bilty':
        return {
          title: 'Bilty Received & LR Registry',
          sub: 'Transport consignment documents & Lorry Receipts (BILTY RECEIVED tab)',
        };
      case '/mismatch':
        return {
          title: 'Mismatch Review',
          sub: 'Material, quantity, document and billing discrepancy review',
        };
      case '/accounts-tally':
        return {
          title: 'Accounts & Tally Ledger',
          sub: 'Inbound vouchers and posted ERP books (ACCOUNTS & TALLY tabs)',
        };
      case '/fullkitting':
        return {
          title: 'Fullkitting',
          sub: 'Purchase material readiness and completion tracking',
        };
      case '/purchase-return':
        return {
          title: 'Purchase Return',
          sub: 'Supplier return entries and returned-material tracking',
        };
      case '/purchase-return-approval':
        return {
          title: 'Purchase Return Approval',
          sub: 'Approval stage for submitted purchase returns',
        };
      case '/debit-note':
        return {
          title: 'Debit Note',
          sub: 'Supplier debit-note and commercial adjustment tracking',
        };
      case '/users':
        return {
          title: 'User Management',
          sub: 'Role-based access control, departmental privileges & team accounts',
        };
      case '/settings':
        return {
          title: 'Supabase Integration',
          sub: 'Supabase database and storage connection status',
        };
      default:
        return { title: 'Purchase FMS', sub: 'Refractory raw-material manufacturing tracker' };
    }
  };

  const pageInfo = getPageTitle(location.pathname);

  // Stable lists for modals to prevent unnecessary re-renders & re-mounts
  const approvedIndentsForPo = useMemo(() => {
    return indents.filter((i) => {
      const isApproved = i.status === 'Approved' || (i.approvedQty && i.approvedQty > 0);
      const indentNo = String(i.riIndentNo || '').trim().replace(/^PO-/i, '');
      const poAlreadyCreated = pos.some(
        (po) => String(po.indentNumber || '').trim().replace(/^PO-/i, '') === indentNo,
      );
      return Boolean(isApproved) && !poAlreadyCreated;
    });
  }, [indents, pos]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--bg)] text-[var(--text)] font-sans">
      {/* Navigation Sidebar */}
      <Sidebar
        userName={user.name || user.username}
        userRole={user.role}
        canAccess={(path) => canOpenPath(user, path)}
        onLogout={onLogout}
      />

      {/* Main App Workspace */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[var(--bg)]">
        {/* Non-intrusive Top Progress Bar during Background Sync */}
        {isRefreshing && (
          <div className="w-full h-0.5 bg-indigo-100 overflow-hidden shrink-0">
            <div className="h-full bg-indigo-600 animate-pulse w-full" />
          </div>
        )}


        {/* Page Container */}
        <main className="flex-1 min-h-0 overflow-y-auto bg-[var(--bg)]">
          <Suspense key={location.pathname} fallback={<div className="loading-layout" role="status" aria-label="Loading page" />}>
          {isLoading && indents.length === 0 && pos.length === 0 ? (
            <div className="loading-layout" role="status" aria-label="Loading purchase data" />
          ) : !canOpenPath(user, location.pathname) ? (
            firstAllowedPath(user) && location.pathname !== firstAllowedPath(user) && location.pathname !== '/' ? (
              <Navigate to={firstAllowedPath(user)!} replace />
            ) : (
              <div className="flex h-80 flex-col items-center justify-center gap-2 text-center">
                <ShieldAlert className="h-10 w-10 text-slate-300" />
                <p className="text-sm font-bold text-slate-700">No access to this page</p>
                <p className="max-w-xs text-xs text-slate-500">
                  Your account has no pages assigned yet. Ask an administrator to grant access in User Management.
                </p>
              </div>
            )
          ) : (
            <Routes>
              <Route
                path="/"
                element={
                  <DashboardPage
                    indents={indents}
                    pos={pos}
                    deliveries={deliveries}
                    labTests={labTests}
                    lifecycleItems={lifecycleItems}
                    accounts={accounts}
                    mismatches={mismatches}
                    fullkitting={fullkitting}
                    purchaseReturns={purchaseReturns}
                    searchTerm={searchTerm}
                    onOpenRaiseIndent={canAct(user, PERMISSIONS.raiseIndents) && canOpenPath(user, '/indents') ? () => navigate('/indents') : undefined}
                    onOpenLogLift={canAct(user, PERMISSIONS.materialLifts) && canOpenPath(user, '/deliveries') ? () => setIsLogLiftOpen(true) : undefined}
                  />
                }
              />
              <Route
                path="/indents"
                element={
                  <IndentsPage
                    indents={indents}
                    searchTerm={searchTerm}
                    onRaiseIndent={handleRaiseIndent}
                    canRaise={canAct(user, PERMISSIONS.raiseIndents)}
                    masterData={masterData}
                  />
                }
              />
              <Route
                path="/approvals"
                element={
                  <ApprovalsPage
                    indents={indents}
                    mgmt1={mgmt1}
                    searchTerm={searchTerm}
                    onApproveReject={handleApproveReject}
                  />
                }
              />
              <Route
                path="/pos"
                element={
                  <PurchaseOrdersPage
                    pos={pos}
                    indents={indents}
                    deliveries={deliveries}
                    orderCancels={orderCancels}
                    searchTerm={searchTerm}
                    onOpenGeneratePo={() => setIsGeneratePoOpen(true)}
                    onGeneratePo={handleGeneratePo}
                    onRevisePo={handleRevisePo}
                    onCancelOrder={handleCancelOrder}
                  />
                }
              />
              <Route
                path="/po-history"
                element={
                  <PoHistoryPage
                    pos={pos}
                    indents={indents}
                    deliveries={deliveries}
                    orderCancels={orderCancels}
                    searchTerm={searchTerm}
                    onCancelOrder={handleCancelOrder}
                  />
                }
              />
              <Route
                path="/deliveries"
                element={
                  <MaterialLiftsPage
                    pos={pos}
                    indents={indents}
                    deliveries={deliveries}
                    labTests={labTests}
                    biltyList={biltyList}
                    orderCancels={orderCancels}
                    searchTerm={searchTerm}
                    onOpenLogLift={canAct(user, PERMISSIONS.materialLifts) ? (poRef) => {
                      setSelectedPoForLift(poRef);
                      setIsLogLiftOpen(true);
                    } : undefined}
                  />
                }
              />
              <Route
                path="/material-receipt"
                element={
                  <MaterialReceiptPage
                    receipts={receipts}
                    deliveries={deliveries}
                    searchTerm={searchTerm}
                    onLogReceipt={handleLogReceipt}
                    onUploadFile={(file) => apiClient.uploadFile(file)}
                  />
                }
              />
              <Route
                path="/lab-testing"
                element={
                  <LabTestingPage
                    labTests={labTests}
                    deliveries={deliveries}
                    receipts={receipts}
                    searchTerm={searchTerm}
                    onLogLabTest={handleLogLabTest}
                  />
                }
              />
              <Route
                path="/bilty"
                element={
                  <BiltyReceivedPage
                    biltyList={biltyList}
                    deliveries={deliveries}
                    labTests={labTests}
                    searchTerm={searchTerm}
                    onLogBilty={handleLogBilty}
                    onUploadFile={(file) => apiClient.uploadFile(file)}
                  />
                }
              />
              <Route
                path="/accounts-tally"
                element={
                  <AccountsTallyPage
                    accounts={accounts}
                    searchTerm={searchTerm}
                    onRefresh={() => fetchData(true)}
                    onWorkflowAction={handleAccountsWorkflow}
                  />
                }
              />
              <Route
                path="/mismatch"
                element={
                  <MismatchPage
                    mismatches={mismatches}
                    deliveries={deliveries}
                    receipts={receipts}
                    pos={pos}
                    labTests={labTests}
                    searchTerm={searchTerm}
                    purchaseReturns={purchaseReturns}
                    onAction={handleMismatchAction}
                  />
                }
              />
              <Route path="/fullkitting" element={<FullkittingPage records={fullkitting}
                onUpload={(file) => apiClient.uploadFile(file)}
                onCreate={async (liftNumber, data) => {
                  try {
                    await apiClient.createFullkitting(liftNumber, data);
                  } catch (err: any) {
                    showNotification('error', `Failed to create kitting: ${err.message}`);
                    throw err;
                  }
                  showNotification('success', 'Kitting created successfully.');
                  await fetchData();
                }} />} />
              <Route path="/purchase-return" element={<PurchaseReturnPage returns={purchaseReturns} accounts={accounts}
                deliveries={deliveries} receipts={receipts} pos={pos} transporters={masterData.transporters}
                onCreate={handleCreatePurchaseReturn} onUpload={(file) => apiClient.uploadFile(file)} />} />
              <Route
                path="/purchase-return-approval"
                element={<PurchaseReturnApprovalPage returns={purchaseReturns} onDecision={handlePurchaseReturnDecision} />}
              />
              <Route path="/debit-note" element={<DebitNotePage notes={debitNotes} onUpdate={async (id, data) => {
                const result = await apiClient.updateDebitNote(id, data);
                showNotification('success', `Debit Note ${result.debitNoteNumber} updated.`);
                await fetchData();
              }} />} />
              <Route
                path="/users"
                element={
                  <UserManagementPage
                    searchTerm={searchTerm}
                    syncStatus={syncStatus}
                  />
                }
              />
              <Route
                path="/settings"
                element={
                  <SettingsPage
                    syncStatus={syncStatus}
                    onRefresh={() => fetchData(true)}
                    isRefreshing={isRefreshing}
                  />
                }
              />
            </Routes>
          )}
          </Suspense>
        </main>

        {/* Footer Meta from Professional Polish */}
        <footer className="h-10 shrink-0 select-none border-t border-slate-200 bg-white px-6 text-[9px] font-normal text-slate-500 [font-family:Calibri,sans-serif] flex items-center justify-center">
          <span><a href="https://github.com/G1thub-05" target="_blank" rel="noopener noreferrer" className="cursor-pointer hover:underline transition-colors" data-rfs-copyright="">&copy; 2026 Mr. Digeshwar. All Rights Reserved.</a></span>
        </footer>
      </div>

      {/* Global Modals */}
      <RaiseIndentModal
        isOpen={isRaiseIndentOpen}
        onClose={() => setIsRaiseIndentOpen(false)}
        onSubmit={handleRaiseIndent}
        existingIndentsCount={indents.length}
        masterData={masterData}
      />

      <GeneratePoModal
        isOpen={isGeneratePoOpen}
        onClose={() => setIsGeneratePoOpen(false)}
        onSubmit={handleGeneratePo}
        approvedIndents={approvedIndentsForPo}
      />

      <LogLiftModal
        isOpen={isLogLiftOpen}
        onClose={() => {
          setIsLogLiftOpen(false);
          setSelectedPoForLift(undefined);
        }}
        onSubmit={handleLogLift}
        activePos={activePosForLift}
        deliveries={deliveries}
        deliveriesCount={deliveries.length}
        initialPoNumber={selectedPoForLift}
        masterData={masterData}
      />
    </div>
  );
};

export default function App() {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser());
  useEffect(() => {
    const syncPermissions = () => {
      const current = getStoredUser();
      setUser(current ? {...current} : null);
    };
    window.addEventListener('workspace:permissions-updated', syncPermissions);
    return () => window.removeEventListener('workspace:permissions-updated', syncPermissions);
  }, []);
  // The workspace owns sign-in and session validation for embedded modules.
  useEffect(() => {
    if (!user) requestWorkspaceSignIn();
  }, [user]);

  // Any 401 from the API (expired token, deactivated user) sends the person back to Login.
  useEffect(() => {
    const expired = () => {
      queryClient.clear();
      setUser(null);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, expired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, expired);
  }, [queryClient]);

  if (!user) return <div className="loading-layout" role="status" aria-label="Returning to workspace sign-in" />;

  return (
    <HashRouter>
      <AppContent key={purchaseScope(user)} user={user} onLogout={logoutWorkspace} />
    </HashRouter>
  );
}
