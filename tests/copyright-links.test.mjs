import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('every matching copyright uses the existing Order dashboard link and behavior',()=>{
 const paths=['workspace/features/login/login.js','workspace/features/home/HomePage.js','features/store-and-inventory/src/components/views/Dashboard.tsx','features/purchase/src/pages/LoginPage.tsx','features/purchase/src/App.tsx','features/order-to-collection/src/pages/LoginPage.jsx','features/order-to-collection/src/pages/DashboardPage.jsx'];
 for(const path of paths){
  const source=readFileSync(new URL('../frontend/src/'+path,import.meta.url),'utf8');
  const position=source.indexOf('Mr. Digeshwar.');
  const opening=source.lastIndexOf('<a',position),closing=source.indexOf('</a>',position);
  assert.ok(opening>=0&&closing>position,path+' copyright must be linked');
  const tag=source.slice(opening,source.indexOf('>',opening)+1);
  assert.match(tag,/href="https:\/\/github\.com\/G1thub-05"/,path);
  assert.match(tag,/target="_blank"/,path);assert.match(tag,/rel="noopener noreferrer"/,path);
  assert.match(tag,/cursor-pointer hover:underline transition-colors/,path);
 }
});
