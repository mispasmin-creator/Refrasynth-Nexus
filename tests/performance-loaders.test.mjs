import test from 'node:test';
import assert from 'node:assert/strict';
import {createDocumentUrls} from '../backend/database/document-urls.mjs';
import {createRefreshQueue} from '../frontend/src/workspace/shared/refresh-queue.js';

test('snapshot signing batches unique paths per bucket and keeps caches request scoped',async()=>{
 const calls=[];
 const client={storage:{from:bucket=>({async createSignedUrls(paths,expiry){
  calls.push({bucket,paths,expiry});
  return {data:[...paths].reverse().map(path=>({path,signedUrl:`signed:${bucket}/${path}`}))};
 }})}};
 const load=createDocumentUrls(client);
 const results=await Promise.all([load('bill.pdf'),load('purchase-documents/bill.pdf'),load('return-documents/credit.pdf'),load('https://example.test/file'),load('')]);
 assert.deepEqual(results,['signed:purchase-documents/bill.pdf','signed:purchase-documents/bill.pdf','signed:return-documents/credit.pdf','https://example.test/file','']);
 assert.equal(calls.length,2);
 assert.ok(calls.every(call=>call.expiry===3600));
 await load('bill.pdf');assert.equal(calls.length,2);
 await createDocumentUrls(client)('bill.pdf');assert.equal(calls.length,3);
});

test('signing bounds batches and preserves missing-object and fallback behavior',async()=>{
 const sizes=[],singles=[];
 const load=createDocumentUrls({storage:{from:()=>({
  async createSignedUrls(paths){sizes.push(paths.length);return {error:Error('unavailable')};},
  async createSignedUrl(path,expiry){singles.push(path);assert.equal(expiry,3600);return path==='missing'?{error:Error('missing')}:{data:{signedUrl:path}};},
 })}});
 const paths=[...Array.from({length:205},(_,i)=>`file-${i}`),'missing'];
 const urls=await Promise.all(paths.map(load));
 assert.deepEqual(sizes,[100,100,6]);
 assert.equal(singles.length,206);
 assert.deepEqual(urls,[...paths.slice(0,-1),'']);
});

test('individual batch failures stay empty without mismatching returned paths',async()=>{
 const load=createDocumentUrls({storage:{from:()=>({async createSignedUrls(){return {data:[{path:'good',signedUrl:'signed'},{path:'bad',error:'missing',signedUrl:null}]};}})}});
 assert.deepEqual(await Promise.all([load('bad'),load('good')]),['','signed']);
});

test('storage initialization failures reject callers rather than leaving a pending snapshot',async()=>{
 const load=createDocumentUrls({storage:{from(){throw Error('storage unavailable');}}});
 await assert.rejects(load('bill.pdf'),/storage unavailable/);
});

test('overlapping refreshes share one trailing read; writes during it trigger another fresh read',async()=>{
 const complete=[];let calls=0;
 const refresh=createRefreshQueue(()=>{calls++;return new Promise(resolve=>complete.push(resolve));});
 const initial=refresh();await Promise.resolve();
 const next=refresh();assert.equal(refresh(),next);assert.equal(calls,1);
 complete.shift()();await initial;await Promise.resolve();
 assert.equal(calls,2);
 const afterWrite=refresh();assert.notEqual(afterWrite,next);assert.equal(refresh(),afterWrite);
 complete.shift()();await next;await Promise.resolve();
 assert.equal(calls,3);complete.shift()();await afterWrite;
});

test('a failed refresh does not discard a queued fresh read',async()=>{
 let reject,calls=0;
 const refresh=createRefreshQueue(()=>++calls===1?new Promise((_,fail)=>{reject=fail;}):Promise.resolve());
 const first=refresh();await Promise.resolve();const queued=refresh();
 reject(Error('network'));await assert.rejects(first,/network/);await queued;
 assert.equal(calls,2);
});
