import { existsSync, readFileSync } from 'node:fs';
import { scryptSync, timingSafeEqual } from 'node:crypto';
import { parseEnv } from 'node:util';
import { ordersConnection } from '../database/orders-master.mjs';

const envFile = new URL('../../.env', import.meta.url);
const readWorkspaceEnv = () => existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {};
export const accountSources = {
  orders: 'Order to Collection',
  store: 'Store & inventory',
  purchase: 'Purchase',
};

function sourceConnection(prefix, keyName, expectedRole) {
  const env = readWorkspaceEnv();
  const url = (process.env[prefix + '_SUPABASE_URL'] ?? env[prefix + '_SUPABASE_URL'])?.trim();
  const key = (process.env[keyName] ?? env[keyName])?.trim();
  if (!url || !key) return null;
  const base = new URL(url);
  if (base.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(base.host) || base.username || base.password) {
    throw Error('Invalid account source URL');
  }
  const headers = { apikey: key };
  const prefixKey = expectedRole === 'anon' ? 'sb_publishable_' : 'sb_secret_';
  if (!key.startsWith(prefixKey)) {
    const claims = JSON.parse(Buffer.from(key.split('.')[1] || '', 'base64url').toString('utf8'));
    if (claims.role !== expectedRole) throw Error('Invalid account source key type');
    headers.authorization = 'Bearer ' + key;
  }
  return { base, headers };
}

async function request(source, route, params, body) {
  if (!source) throw Object.assign(Error('This account source is not configured.'), { status: 503 });
  const url = new URL('/rest/v1/' + route, source.base);
  url.search = new URLSearchParams(params);
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { ...source.headers, ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw Error('Account source request failed');
  return response.json();
}

const lower = value => String(value ?? '').trim().toLowerCase();
const yes = value => value === true || lower(value) === 'true';
const list = value => Array.isArray(value) ? value.map(String) : String(value ?? '').split(',');
const storeColumn = name => name.replace(/([A-Z])/g, '_$1').toLowerCase();

function passwordMatches(input, stored, hashedAllowed) {
  if (typeof stored !== 'string' || !stored) return false;
  if (hashedAllowed && stored.startsWith('scrypt$')) {
    const parts = /^scrypt\$([a-f0-9]{32})\$([a-f0-9]{128})$/i.exec(stored);
    return Boolean(parts && timingSafeEqual(
      scryptSync(input, Buffer.from(parts[1], 'hex'), 64), Buffer.from(parts[2], 'hex'),
    ));
  }
  const a = Buffer.from(input), b = Buffer.from(stored);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function mapExistingAccount(system, row, pages) {
  const username = String((system === 'store' ? row.user_name : row.username) ?? '').trim();
  if (!username) return null;
  const orderGrants = list(row.page_permissions).map(lower);
  const purchaseGrants = new Set(list(row.permissions).map(value => value.trim()).filter(Boolean));
  const systemAdmin = system === 'store' ? yes(row.administrate)
    : system === 'orders' ? lower(row.role) === 'admin' : ['admin', 'super admin'].includes(lower(row.role));
  const firm = String((system === 'store' ? row.firm_name_match : row.firm_access) ?? '').trim();
  const department = system === 'store' ? String(row.department ?? '').trim() : '';
  const departmentScoped = department !== '' && lower(department) !== 'all';
  const permissions = {};
  const rights = {};

  for (const page of pages) {
    let access, grants = ['read'];
    if (system === 'orders') {
      access = systemAdmin || orderGrants.includes('all') || orderGrants.includes(lower(page.label));
      if (systemAdmin) grants.push('write', 'approve');
    } else if (system === 'store') {
      access = page.gate ? yes(row[storeColumn(page.gate)]) : !departmentScoped;
      if (page.gate) {
        const writeGate = page.gate.replace(/View$/, 'Action');
        if (yes(row[storeColumn(writeGate)])) grants.push('write', 'approve');
      }
    } else {
      const pageGrants = (page.permissions || []).filter(permission => systemAdmin || purchaseGrants.has(permission));
      const editable = systemAdmin || (lower(row.role) !== 'viewer' && lower(row.page_access) !== 'view only');
      access = pageGrants.length > 0;
      permissions[page.path] = { view: pageGrants, act: editable ? pageGrants : [] };
      if (editable) grants.push('write');
    }
    if (!access) continue;
    const scope = system + page.path;
    rights[scope] = grants;
    for (const tab of page.tabs || []) {
      if (system === 'orders' && tab.id === 'tat' && !systemAdmin) continue;
      if (system === 'purchase' && !systemAdmin && page.path === '/accounts-tally') {
        const tabGrant = tab.id === 'tally' ? 'Tally ERP Posting' : 'Accounts Verification';
        if (!purchaseGrants.has(tabGrant)) continue;
      }
      rights[scope + '#' + tab.id] = grants;
    }
  }

  return {
    id: system + ':' + String(row.id ?? username), username,
    name: String(row.full_name || row.name || username),
    email: system === 'purchase' ? String(row.email ?? '') : '',
    accountSource: system, systemAdmin, admin: false, rights, permissions, firm, department,
    businessDataAllowed: system === 'purchase' || (lower(firm) === 'all' && !departmentScoped),
  };
}

export function existingAccounts(catalog) {
  return {
    sources: accountSources,
    loginSource: (process.env.DEV_LOGIN_SOURCE ?? readWorkspaceEnv().DEV_LOGIN_SOURCE ?? 'orders').trim().toLowerCase(),
    async authenticate(system, username, password) {
      let row;
      if (system === 'orders') {
        row = await request(ordersConnection(), 'rpc/app_login', {}, { p_username: username, p_password: password.trim() });
        if (Array.isArray(row)) row = row.length === 1 ? row[0] : null;
      } else if (system === 'store') {
        const source = sourceConnection('STORE', 'STORE_SUPABASE_PUBLISHABLE_KEY', 'anon');
        const rows = await request(source, 'user', { user_name: 'eq.' + username, select: '*', limit: '2' });
        row = rows.length === 1 && rows[0].user_name === username && passwordMatches(password, rows[0].password, false) ? rows[0] : null;
      } else if (system === 'purchase') {
        const source = sourceConnection('PURCHASE', 'PURCHASE_SUPABASE_SECRET_KEY', 'service_role');
        if (/[\\%_*]/.test(username)) {
          // Use exact matching for identifiers that contain LIKE metacharacters.
          row = await purchaseAccount(source, username, 'eq');
        } else {
          row = await purchaseAccount(source, username, 'ilike');
        }
        if (!row || !yes(row.is_active) || !passwordMatches(password, row.password, true)) row = null;
      }
      return row ? mapExistingAccount(system, row, catalog[system] || []) : null;
    },
  };
}

async function purchaseAccount(source, username, operator) {
  const columns = 'id,username,email,password,full_name,role,page_access,permissions,is_active';
  const query = { select: columns, limit: '2' };
  const filter = operator + '.' + username;
  const [byName, byEmail] = await Promise.all([
    request(source, 'users_management', { ...query, username: filter }),
    request(source, 'users_management', { ...query, email: filter }),
  ]);
  const matching = new Map([...byName, ...byEmail].filter(row =>
    lower(row.username) === lower(username) || lower(row.email) === lower(username),
  ).map(row => [row.id, row]));
  return matching.size === 1 ? matching.values().next().value : null;
}
