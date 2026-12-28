import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';

test('the module bridge parses as the blocking classic script used by all three apps',()=>{
 const bridge=readFileSync(new URL('../frontend/src/workspace/layout/bridge.js',import.meta.url),'utf8');
 for (const module of ['purchase','order-to-collection','store-and-inventory']) {
  const html=readFileSync(new URL(`../frontend/src/features/${module}/index.html`,import.meta.url),'utf8');
  assert.match(html,/<script src="\/bridge\.js"><\/script>/);
 }
 assert.doesNotThrow(()=>new Script(bridge,{filename:'bridge.js'}));
});
