// Single source of truth for "who can open which page / call which action".
// Used by the browser (sidebar, route guard, buttons) AND the server (API guard).
// Permission names are the ones configured in User Management.

export interface AccessUser {
  role?: string;
  pageAccess?: string;
  permissions?: string[];
  actionPermissions?: string[];
}

export const PERMISSIONS = {
  dashboard: 'Dashboard',
  raiseIndents: 'Raise Indents',
  viewIndents: 'View Indents',
  approveIndents: 'Approve Indents',
  generatePo: 'Generate PO',
  poHistory: 'PO History',
  materialLifts: 'Material Lifts',
  materialReceipt: 'Material Receipt',
  labTest: 'Lab Test Entry',
  bilty: 'Bilty Received',
  mismatch: 'Mismatch',
  accounts: 'Accounts Verification',
  tally: 'Tally ERP Posting',
  fullkitting: 'Fullkitting',
  purchaseReturn: 'Purchase Return',
  returnApproval: 'Return Approval',
  debitNote: 'Debit Note',
  userManagement: 'User Management',
} as const;

const P = PERMISSIONS;

/** Page path -> any one of these permissions opens it. */
export const PAGE_RULES: Array<{ path: string; any: string[] }> = [
  { path: '/', any: [P.dashboard] },
  { path: '/indents', any: [P.viewIndents, P.raiseIndents] },
  { path: '/approvals', any: [P.approveIndents] },
  { path: '/pos', any: [P.generatePo] },
  { path: '/po-history', any: [P.poHistory] },
  { path: '/deliveries', any: [P.materialLifts] },
  { path: '/material-receipt', any: [P.materialReceipt] },
  { path: '/lab-testing', any: [P.labTest] },
  { path: '/bilty', any: [P.bilty] },
  { path: '/mismatch', any: [P.mismatch] },
  { path: '/purchase-return', any: [P.purchaseReturn] },
  { path: '/purchase-return-approval', any: [P.returnApproval] },
  { path: '/debit-note', any: [P.debitNote] },
  { path: '/accounts-tally', any: [P.accounts, P.tally] },
  { path: '/fullkitting', any: [P.fullkitting] },
  { path: '/users', any: [P.userManagement] },
  { path: '/settings', any: [P.userManagement] },
];

/** Admin is the only full-access role. "Super Admin" remains supported for legacy rows. */
export function isAdmin(user: AccessUser | null | undefined): boolean {
  const role = String(user?.role || '').trim().toLowerCase();
  return role === 'admin' || role === 'super admin';
}

export function hasFullAccess(user: AccessUser | null | undefined): boolean {
  return isAdmin(user);
}

/** Viewer role and the "View Only" preset can look but never change anything, whatever pages are ticked. */
export function isReadOnly(user: AccessUser | null | undefined): boolean {
  if (!user) return true;
  if (isAdmin(user)) return false;
  return String(user.role || '').trim().toLowerCase() === 'viewer' || user.pageAccess === 'View Only';
}

/** Permission to DO something (button / action): read-only users never pass. */
export function canAct(user: AccessUser | null | undefined, ...anyOf: string[]): boolean {
  if (isReadOnly(user)) return false;
  const actions = user?.actionPermissions;
  return actions ? anyOf.some(permission => actions.includes(permission)) : can(user, ...anyOf);
}

export function can(user: AccessUser | null | undefined, ...anyOf: string[]): boolean {
  if (!user) return false;
  if (hasFullAccess(user)) return true;
  // User Management is an admin-only capability, even if a legacy row still
  // contains the old permission string.
  if (anyOf.includes(P.userManagement)) return false;
  const granted = user.permissions || [];
  return anyOf.some((permission) => granted.includes(permission));
}

function ruleFor(path: string) {
  const clean = path.split('?')[0].replace(/\/+$/, '') || '/';
  return PAGE_RULES.find((rule) => (rule.path === '/' ? clean === '/' : clean === rule.path || clean.startsWith(`${rule.path}/`)));
}

export function canOpenPath(user: AccessUser | null | undefined, path: string): boolean {
  const rule = ruleFor(path);
  return rule ? can(user, ...rule.any) : hasFullAccess(user); // unknown routes: admins only
}

export function firstAllowedPath(user: AccessUser | null | undefined): string | null {
  return PAGE_RULES.find((rule) => canOpenPath(user, rule.path))?.path ?? null;
}

/** API write rules, checked on the server on every request. `any` is the permission list. */
export const API_RULES: Array<{ method: string; pattern: RegExp; any: (body: any) => string[] }> = [
  { method: 'POST', pattern: /^\/indents$/, any: () => [P.raiseIndents] },
  { method: 'POST', pattern: /^\/approvals$/, any: () => [P.approveIndents] },
  { method: 'POST', pattern: /^\/pos$/, any: () => [P.generatePo] },
  { method: 'PUT', pattern: /^\/pos\/[^/]+$/, any: () => [P.generatePo] },
  { method: 'POST', pattern: /^\/order-cancel$/, any: () => [P.generatePo] },
  { method: 'POST', pattern: /^\/deliveries$/, any: () => [P.materialLifts] },
  { method: 'POST', pattern: /^\/material-receipt$/, any: () => [P.materialReceipt] },
  { method: 'POST', pattern: /^\/lab-testing$/, any: () => [P.labTest] },
  { method: 'POST', pattern: /^\/bilty$/, any: () => [P.bilty] },
  { method: 'POST', pattern: /^\/mismatches\/lifts\/[^/]+\/action$/, any: () => [P.mismatch] },
  { method: 'PATCH', pattern: /^\/mismatches\/[^/]+$/, any: () => [P.mismatch] },
  { method: 'POST', pattern: /^\/purchase-returns$/, any: () => [P.purchaseReturn] },
  { method: 'POST', pattern: /^\/purchase-returns\/[^/]+\/decision$/, any: () => [P.returnApproval] },
  { method: 'PATCH', pattern: /^\/debit-notes\/[^/]+$/, any: () => [P.debitNote] },
  {
    method: 'POST', pattern: /^\/accounts\/[^/]+\/workflow$/,
    any: (body) => (body?.action === 'tally-done' ? [P.tally] : [P.accounts]),
  },
  { method: 'POST', pattern: /^\/fullkitting\/[^/]+$/, any: () => [P.fullkitting] },
  { method: 'GET', pattern: /^\/users$/, any: () => [P.userManagement] },
  { method: 'POST', pattern: /^\/users$/, any: () => [P.userManagement] },
  { method: 'PUT', pattern: /^\/users\/[^/]+$/, any: () => [P.userManagement] },
  { method: 'DELETE', pattern: /^\/users\/[^/]+$/, any: () => [P.userManagement] },
];

/** Returns the permission list required for this API call, or null if any signed-in user may call it. */
export function requiredPermissions(method: string, path: string, body: unknown): string[] | null {
  const rule = API_RULES.find((candidate) => candidate.method === method.toUpperCase() && candidate.pattern.test(path));
  return rule ? rule.any(body) : null;
}
