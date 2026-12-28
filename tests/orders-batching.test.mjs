import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

let fixtureId=0;
async function fixture(t,transport){
 const previousWindow=globalThis.window,previousFetch=globalThis.fetch;
 t.after(()=>{globalThis.window=previousWindow;globalThis.fetch=previousFetch;});
 globalThis.window={workspaceUser:{id:'fixture'},workspaceBusinessEnabled:true};
 globalThis.fetch=transport;
 return import(new URL(`../frontend/src/features/order-to-collection/src/services/workspaceData.js?fixture=${fixtureId++}`,import.meta.url));
}

test('concurrent Orders updates use one bounded batch and return individual row results',async t=>{
 const calls=[];
 const api=await fixture(t,async(url,options)=>{
  calls.push({url,payload:JSON.parse(options.body)});
  return Response.json({success:true,results:[{success:true,message:'saved'},{success:false,error:'denied',status:403}]});
 });
 const results=await Promise.allSettled([1,2].map(rowIndex=>api.writeWorkspaceOrders('sheet',{action:'update',sheetName:'Billing',rowIndex})));
 assert.equal(calls.length,1);assert.equal(calls[0].url,'/api/workspace-sheet-batch');
 assert.equal(calls[0].payload.stopOnError,false);
 assert.deepEqual(calls[0].payload.requests.map(row=>row.rowIndex),[1,2]);
 assert.equal(results[0].status,'fulfilled');assert.equal(results[0].value.message,'saved');
 assert.equal(results[1].status,'rejected');assert.match(results[1].reason.message,/denied/);
});

test('isolated mutations keep the original endpoint and oversized groups split at fifty',async t=>{
 const calls=[];
 const api=await fixture(t,async(url,options)=>{
  const payload=JSON.parse(options.body);calls.push({url,payload});
  return Response.json({success:true,...(payload.requests?{results:payload.requests.map(()=>({success:true}))}:{})});
 });
 await api.writeWorkspaceOrders('sheet',{action:'update',rowIndex:1});
 assert.equal(calls[0].url,'/api/workspace-sheet');
 await Promise.all(Array.from({length:51},(_,rowIndex)=>api.writeWorkspaceOrders('sheet',{action:'update',rowIndex})));
 assert.equal(calls.length,3);assert.equal(calls[1].payload.requests.length,50);
 assert.equal(calls[2].url,'/api/workspace-sheet');
});

test('failed mutations are never retried; preview still denies all writes',async t=>{
 let calls=0;
 const api=await fixture(t,async()=>{calls++;throw Error('network');});
 const results=await Promise.allSettled([1,2].map(rowIndex=>api.writeWorkspaceOrders('sheet',{action:'update',rowIndex})));
 assert.ok(results.every(result=>result.status==='rejected'));assert.equal(calls,1);
 window.workspaceBusinessEnabled=false;
 await assert.rejects(api.writeWorkspaceOrdersBatch([{action:'insert'}]),/UI testing mode/);
 assert.equal(calls,1);
});

function insertHelper(send){
 const source=readFileSync(new URL('../frontend/src/features/order-to-collection/src/services/api.js',import.meta.url),'utf8');
 const start=source.indexOf('async function insertSheetRows('),end=source.indexOf('// Admin credentials',start);
 const context={inWorkspace:true,writeWorkspaceOrdersBatch:send,readCache:{clear(){}},result:null};
 vm.runInNewContext(source.slice(start,end)+'\nglobalThis.insertRows=insertSheetRows;',context);
 return context.insertRows;
}

test('bulk insert chunks preserve row order and stop after the first failed batch',async()=>{
 const calls=[];
 const insert=insertHelper(async(requests,stopOnError)=>{
  calls.push(requests);assert.equal(stopOnError,true);
  return calls.length===1?requests.map(()=>({success:true})):[{success:true},{success:false,error:'invalid row'}];
 });
 const result=await insert('Dispatch',Array.from({length:120},(_,n)=>({n})));
 assert.equal(result.success,false);assert.equal(result.error,'invalid row');
 assert.equal(calls.length,2);assert.equal(calls[0].length,50);
 assert.equal(JSON.parse(calls[1][0].rowDataObj).n,50);
});
