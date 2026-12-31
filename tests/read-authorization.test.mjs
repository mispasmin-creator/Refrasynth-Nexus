import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import catalog from '../backend/navigation/catalog.mjs';
import {accountsApi} from '../backend/auth/accounts.mjs';
import {canReadStoreTable, storeReadTables} from '../frontend/src/workspace/shared/data-access.js';
import {canAct} from '../frontend/src/workspace/shared/action-permissions.js';
import {session} from '../frontend/src/workspace/shared/access.js';

test('bridge parses as the classic script loaded by every module', () => {
 const source = readFileSync(new URL('../frontend/src/workspace/layout/bridge.js', import.meta.url), 'utf8');
 assert.doesNotThrow(() => new vm.Script(source));
 const context = session([{path: '/inventory'}], {id: 'fixture', rights: {}}, 'store');
 assert.ok(context.pages[0].readTables.includes('inventory'));
 assert.ok(!context.pages[0].readTables.includes('user'));
});

test('all Store pages have bounded read scopes, including verified service dependencies', () => {
 for (const page of catalog.store) {
  assert.ok(storeReadTables(page.path).length, page.path);
  assert.equal(canReadStoreTable(page.path, 'user'), false);
  assert.equal(canReadStoreTable(page.path, 'master', 'select=*,user(*)'), false);
 }
 const dependencies = {
  '/create-indent': ['store_in', 'issue', 'opening_stock', 'indent'],
  '/store-issue': ['store_in', 'indent'],
  '/Issue-data': ['store_in', 'indent', 'opening_stock', 'issue'],
  '/Full-Kiting': ['store_in', 'indent'],
  '/Payment-Status': ['payments', 'po_master', 'fullkitting'],
  '/procurement-tracker': ['issue', 'fullkitting', 'tally_entry', 'payments', 'po_master'],
 };
 for (const [page, tables] of Object.entries(dependencies)) {
  for (const table of tables) assert.equal(canReadStoreTable(page, table, 'select=*'), true, `${page}: ${table}`);
 }
 assert.equal(canReadStoreTable('/master', 'payments'), false);
 assert.equal(canReadStoreTable('/not-a-page', 'master'), false);
});

async function apiRequest(auth, action, {body, cookie, origin = 'http://localhost'} = {}) {
 const req = {method: body ? 'POST' : 'GET', url: '/workspace/' + action,
  headers: {host: 'localhost', origin, cookie, 'content-type': 'application/json; charset=utf-8'},
  body, async *[Symbol.asyncIterator]() {}};
 const result = {status: 200, headers: {}};
 const res = {setHeader(name, value) {result.headers[name] = value;},
  writeHead(status, headers) {result.status = status; Object.assign(result.headers, headers);},
  end(value) {result.body = JSON.parse(value);}};
 await auth.api(req, res, action.split('?')[0]);
 return result;
}

test('Store endpoint validates session, assigned page and table before calling the database', async () => {
 const calls = [];
 const auth = accountsApi(mkdtempSync(join(tmpdir(), 'rs-read-scope-')), catalog, {
  externalAuth: {loginSource: 'store', sources: {store: 'store'},
   authenticate: async () => ({id: 'fixture', accountSource: 'store', rights: {'store/create-indent': ['read'], 'store/create-indent#pending': ['read'], 'store/Issue-data': ['read'], 'store/Issue-data#pending': ['read']}})},
  loadStoreTable: async (table, query) => {calls.push({table, query}); return Response.json([]);},
 });
 const login = await apiRequest(auth, 'login', {body: {username: 'fixture', password: 'fixture-password'}});
 assert.equal(login.status, 200, 'JSON charset remains a valid same-origin request');
 const cookie = login.headers['Set-Cookie'].split(';')[0];
 for (const table of ['store_in', 'issue', 'opening_stock', 'indent']) {
  assert.equal((await apiRequest(auth, `store-data?page=/create-indent&table=${table}`, {cookie})).status, 200);
  assert.equal((await apiRequest(auth, `store-data?page=/Issue-data&table=${table}`, {cookie})).status, 200);
 }
 const before = calls.length;
 for (const path of ['store-data?page=/master&table=master', 'store-data?page=/create-indent&table=user',
  'store-data?page=/create-indent&table=store_in&query=select%3D*%2Cuser(*)']) {
  assert.equal((await apiRequest(auth, path, {cookie})).status, 403);
 }
 assert.equal((await apiRequest(auth, 'store-data?page=/create-indent&table=indent')).status, 401);
 assert.equal((await apiRequest(auth, 'login', {body: {}, origin: 'http://evil.test'})).status, 403);
 assert.equal(calls.length, before, 'denials never reach the database');
});

function bridgeFixture() {
 const listeners = new Map(), clicks = new Map(), calls = [], timers = [];
 const element = () => ({dataset: {}, classList: {contains: () => false, toggle() {}, remove() {}},
  hasAttribute: () => false, toggleAttribute() {}});
 const document = {documentElement: element(), body: element(), head: {append() {}},
  createElement: element, addEventListener: (name, fn) => clicks.set(name, fn)};
 const context = {module: 'store', unified: true, liveBusiness: true, liveStore: true,
  actionPermissions: {canAct, installActionPermissions: () => () => {}},
  pages: ['/inventory', '/master'].map(path => ({path, readTables: storeReadTables(path)})), user: {}, livePages: ['/inventory', '/master']};
 const parent = {document, workspace: {module: 'store'}, workspaceSessionHeaders: {'x-workspace-impersonation': 'fixture'},
  performance: {getEntriesByType: () => []}, dispatchEvent() {}};
 const sandbox = {document, parent, frameElement: {workspaceContext: context}, location: {href: 'http://localhost/store/', origin: 'http://localhost', hash: '#/inventory'},
  open() { return null; },
  history: {pushState() {}, replaceState() {}}, URL, URLSearchParams, Headers, Request, Response, Event, CustomEvent, storeReadTables,
  MutationObserver: class {observe() {} disconnect() {}},
  addEventListener(name, fn) {const list = listeners.get(name) || []; list.push(fn); listeners.set(name, list);},
  setInterval(fn) {timers.push(fn);}, setTimeout() {}, clearTimeout() {}, queueMicrotask, dispatchEvent() {},
  responseStatus: 403,
  fetch: async (url, init) => {calls.push({url: String(url), init}); return Response.json({message: 'Forbidden'}, {status: sandbox.responseStatus});}};
 sandbox.window = sandbox;
 // Run only the bridge with a fake DOM/transport; no browser, credentials or DB.
 const source = readFileSync(new URL('../frontend/src/workspace/layout/bridge.js', import.meta.url), 'utf8')
  .replace(/^import\('\/shared\/[^\n]+/gm, '');
 vm.runInNewContext(source, sandbox);
 return {sandbox, calls, clicks, listeners, timers};
}

test('bridge coalesces denied reads, preserves errors/headers and rechecks after refresh or permission changes', async () => {
 const {sandbox: w, calls, clicks, listeners, timers} = bridgeFixture();
 const url = '/rest/v1/inventory?select=item_name&limit=10&offset=20';
 const responses = await Promise.all([w.fetch(url, {headers: new Headers({Range: '20-29', Prefer: 'count=exact'})}),
  w.fetch(url, {headers: {Range: '20-29', Prefer: 'count=exact'}})]);
 assert.equal(calls.length, 1);
 assert.equal(responses[0].status, 403);
 assert.equal((await responses[1].json()).message, 'Forbidden');
 const params = new URL(calls[0].url, w.location.href).searchParams;
 assert.equal(params.get('page'), '/inventory');
 assert.equal(params.get('query'), '?select=item_name&limit=10&offset=20');
 assert.equal(calls[0].init.headers.range, '20-29');
 assert.equal(calls[0].init.headers.prefer, 'count=exact');
 assert.equal(calls[0].init.headers['x-workspace-impersonation'], 'fixture');
 assert.equal(calls[0].init.credentials, 'same-origin');
 await w.fetch(url, {headers: {Range: '20-29', Prefer: 'count=exact'}});
 timers.forEach(fn => fn());
 assert.equal(calls.length, 1, 'failed reads are not automatically retried');
 clicks.get('click')({target: {closest: () => ({dataset: {workspaceRefresh: 'table'}})}});
 await w.fetch(url, {headers: {Range: '20-29', Prefer: 'count=exact'}});
 assert.equal(calls.length, 2);
 for (const fn of listeners.get('workspace:permissions-updated')) fn();
 await w.fetch(url, {headers: {Range: '20-29', Prefer: 'count=exact'}});
 assert.equal(calls.length, 3);
 w.location.hash = '#/master';
 assert.equal(w.canReadWorkspaceTable('inventory'), false);
 assert.equal(w.canReadWorkspaceTable('master'), true);
});

test('background bridge refreshes use only the active page and current session cache', async () => {
 const {sandbox: w, calls, timers} = bridgeFixture();
 w.responseStatus = 200;
 await w.fetch('/rest/v1/inventory?select=*');
 w.location.hash = '#/master';
 await w.fetch('/rest/v1/master?select=*');
 const before = calls.length;
 timers.forEach(fn => fn());
 assert.equal(calls.length, before + 1);
 assert.equal(new URL(calls.at(-1).url, w.location.href).searchParams.get('page'), '/master');
 w.parent.workspace.module = 'purchase';
 timers.forEach(fn => fn());
 assert.equal(calls.length, before + 1, 'hidden modules do not poll');
 w.parent.workspaceSessionHeaders = {'x-workspace-impersonation': 'different-fixture'};
 await w.fetch('/rest/v1/master?select=*');
 assert.equal(calls.length, before + 2, 'session changes do not reuse old responses');
});
