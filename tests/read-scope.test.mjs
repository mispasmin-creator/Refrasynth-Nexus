import test from 'node:test';
import assert from 'node:assert/strict';
import {captureReadScope} from '../frontend/src/features/store-and-inventory/src/lib/readScope.ts';

test('a reader stops before its next request when the workspace changes pages', async () => {
 let page = '#/inventory', release;
 const check = captureReadScope(() => page);
 const calls = [];
 const reader = async () => {
  check();
  calls.push('batch-1');
  await new Promise(resolve => {release = resolve;});
  check();
  calls.push('batch-2');
 };
 const pending = reader();
 page = '#/procurement-tracker';
 release();
 await assert.rejects(pending, error => error.name === 'AbortError');
 assert.deepEqual(calls, ['batch-1']);
});

test('read scope permits pagination on the same page and leaves standalone reads unchanged', () => {
 const current = captureReadScope(() => '#/inventory');
 assert.doesNotThrow(current);
 assert.doesNotThrow(current);
 const standalone = captureReadScope(() => null);
 assert.doesNotThrow(standalone);
});
