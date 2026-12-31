import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transform} from 'esbuild';
import {scriptPolicy} from '../backend/script-policy.mjs';

test('only Store permits WebAssembly; JavaScript eval remains blocked', () => {
 for (const source of [true, false]) {
  const store = scriptPolicy({source,nonce:'test-nonce',path:'/store/'});
  assert.ok(store.includes("'wasm-unsafe-eval'"));
  assert.ok(!store.includes("'unsafe-eval'"));
  assert.ok(!store.includes("'unsafe-inline'"));
  assert.equal(store.includes("'nonce-test-nonce'"), source);
  for (const path of ['/', '/purchase/', '/orders/', '/storehouse/']) {
   assert.ok(!scriptPolicy({source,nonce:'test-nonce',path}).includes('wasm-unsafe-eval'));
  }
 }
});

test('Store date parser reads the saved PO format without swapping day and month', async () => {
 const code = readFileSync('frontend/src/features/store-and-inventory/src/lib/utils.ts','utf8');
 const {code:js} = await transform(code.replace(/^import .*;\r?\n/gm,''),{loader:'ts',format:'esm'});
 const {parseCustomDate,formatDateTime} = await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
 const expected = new Date(2026,11,31,15,9,8);
 for (const value of ['31-12-2026 03:09:08 PM','31/12/2026 15:09:08']) {
  assert.equal(parseCustomDate(value).getTime(),expected.getTime());
 }
 assert.equal(parseCustomDate(formatDateTime(expected)).getTime(),expected.getTime());
 assert.equal(parseCustomDate('05/06/26').getMonth(),5);
 assert.equal(parseCustomDate('05/06/26').getDate(),5);
 assert.equal(parseCustomDate('31-12-2026 12:00:00 AM').getHours(),0);
 assert.equal(parseCustomDate('31-12-2026 12:00:00 PM').getHours(),12);
 assert.equal(parseCustomDate('2026-12-31T10:00:00Z').toISOString(),'2026-12-31T10:00:00.000Z');
 for (const value of ['',null,'31-02-2026','31-12-2026 13:00:00 PM']) {
  assert.ok(Number.isNaN(parseCustomDate(value).getTime()));
 }
});
