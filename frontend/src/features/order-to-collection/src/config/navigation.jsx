import React, { lazy as reactLazy } from 'react';
import { createPreloadableLazy, installRoutePreloading } from '../../../../workspace/shared/route-preload.js';
import {
  LayoutDashboard,
  ShoppingCart,
  Users,
  BarChart3,
  Package,
  FileText,
  Settings,
  HelpCircle,
  ClipboardCheck,
  IndianRupee,
  Truck,
  Boxes,
  ClipboardList,
  Scale,
  FileSpreadsheet,
  BadgeCheck,
  Inbox,
  PackageCheck,
  Ban,
  RotateCcw,
  Database,
  Timer,
} from 'lucide-react';
import { navPages } from './navPages';

const lazy = createPreloadableLazy(reactLazy);
const DashboardPage = lazy(() => import('../pages/DashboardPage'));
const OrdersPage = lazy(() => import('../pages/OrdersPage'));
const CheckPOPage = lazy(() => import('../pages/CheckPOPage'));
const ReceivedAccountsPage = lazy(() => import('../pages/ReceivedAccountsPage'));
const CheckForDeliveryPage = lazy(() => import('../pages/CheckForDeliveryPage'));
const DispatchPlanningPage = lazy(() => import('../pages/DispatchPlanningPage'));
const ArrangeLogisticsPage = lazy(() => import('../pages/ArrangeLogisticsPage'));
const LoadMaterialPage = lazy(() => import('../pages/LoadMaterialPage'));
const WeighmentEntryPage = lazy(() => import('../pages/WeighmentEntryPage'));
const MakeInvoicePage = lazy(() => import('../pages/MakeInvoicePage'));
const SalesForm3Page = lazy(() => import('../pages/SalesForm3Page'));
const EntryInBiltyPage = lazy(() => import('../pages/EntryInBiltyPage'));
const MakeSendTestCertificatePage = lazy(() => import('../pages/MakeSendTestCertificatePage'));
const PartyGetReportPage = lazy(() => import('../pages/PartyGetReportPage'));
const FullKittingPage = lazy(() => import('../pages/FullKittingPage'));
const OrderCancelPage = lazy(() => import('../pages/OrderCancelPage'));
const MaterialReturnPage = lazy(() => import('../pages/MaterialReturnPage'));
const ManageUsersPage = lazy(() => import('../pages/ManageUsersPage'));
const MasterDataPage = lazy(() => import('../pages/MasterDataPage'));
const MisReportingPage = lazy(() => import('../pages/MisReportingPage'));

/**
 * ICON REGISTRY
 * Maps icon name strings to Lucide Icon components.
 * When adding a new page, use any icon key from here (or add new ones as needed).
 */
export const iconMap = {
  LayoutDashboard,
  ShoppingCart,
  ClipboardCheck,
  IndianRupee,
  Truck,
  Boxes,
  ClipboardList,
  Users,
  BarChart3,
  Package,
  FileText,
  Settings,
  HelpCircle,
  Scale,
  FileSpreadsheet,
  BadgeCheck,
  Inbox,
  PackageCheck,
  Ban,
  RotateCcw,
  Database,
  Timer,
};

// Maps each navPages id to the component that renders it. The id/label/path/
// icon list itself lives in navPages.js (no component imports there) so
// pages like Manage Users can read the full step list without a circular
// import back into this file.
const componentMap = {
  dashboard: DashboardPage,
  orders: OrdersPage,
  'check-po': CheckPOPage,
  'received-accounts': ReceivedAccountsPage,
  'check-for-delivery': CheckForDeliveryPage,
  'dispatch-planning': DispatchPlanningPage,
  'arrange-logistics': ArrangeLogisticsPage,
  'load-material': LoadMaterialPage,
  'weighment-entry': WeighmentEntryPage,
  'make-invoice': MakeInvoicePage,
  'sales-form-3': SalesForm3Page,
  'entry-in-bilty': EntryInBiltyPage,
  'make-send-test-certificate': MakeSendTestCertificatePage,
  'party-get-report': PartyGetReportPage,
  'full-kitting': FullKittingPage,
  'order-cancel': OrderCancelPage,
  'material-return': MaterialReturnPage,
  'mis-reporting': MisReportingPage,
  'master-data': MasterDataPage,
  'manage-users': ManageUsersPage,
};

/**
 * DYNAMIC NAVIGATION & ROUTING CONFIGURATION
 * -------------------------------------------------------------
 * Adding a new page to the app takes 2 steps:
 *   1. Add its id/label/path/icon to navPages.js
 *   2. Import its component above and add it to componentMap here
 * Both the Sidebar navigation links and the React Router routes
 * will automatically update based on this array.
 */
export const navConfig = navPages.map((page) => ({
  ...page,
  component: componentMap[page.id],
}));
installRoutePreloading(navConfig.map(page => [page.path, page.component]));

/**
 * Returns only items meant for the sidebar
 */
export const getSidebarItems = () => {
  return navConfig.filter((item) => item.inSidebar);
};

/**
 * Helper to render the appropriate Lucide Icon by name
 */
export const renderNavIcon = (iconName, className = 'w-5 h-5') => {
  const IconComponent = iconMap[iconName] || LayoutDashboard;
  return <IconComponent className={className} />;
};
