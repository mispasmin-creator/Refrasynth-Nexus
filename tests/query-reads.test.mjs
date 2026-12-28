import test from 'node:test';
import assert from 'node:assert/strict';
import {createQueryReads} from '../frontend/src/workspace/shared/query-reads.js';

test('TanStack service reads deduplicate concurrent work and keep existing TTL',async()=>{
 const cache=createQueryReads({ttl:15000});let calls=0,resolve;
 const load=()=>{calls++;return new Promise(done=>{resolve=done;});};
 const first=cache.read(['page','orders'],load),second=cache.read(['page','orders'],load);
 assert.equal(calls,1);resolve({success:true,data:[1]});
 assert.deepEqual(await first,await second);
 assert.deepEqual(await cache.read(['page','orders'],()=>assert.fail('must reuse cached read')),{success:true,data:[1]});
 cache.clear();
});

test('Store reads keep zero freshness and never reuse completed results',async()=>{
 const cache=createQueryReads();let calls=0;
 const load=async()=>++calls;
 assert.equal(await cache.read(['store-in'],load),1);
 assert.equal(await cache.read(['store-in'],load),2);
 cache.clear();
});

test('a slow response does not extend the pre-existing freshness window',async t=>{
 const originalNow=Date.now;let clock=originalNow();
 Date.now=()=>clock;t.after(()=>{Date.now=originalNow;});
 const cache=createQueryReads({ttl:15000});let finish;
 const first=cache.read(['orders'],()=>new Promise(resolve=>{finish=resolve;}));
 clock+=16000;finish('old');await first;
 assert.equal(await cache.read(['orders'],async()=> 'fresh'),'fresh');
 cache.clear();
});

test('invalidation starts a fresh read without cancelling existing callers or reusing late results',async()=>{
 const cache=createQueryReads({ttl:15000});let finish;
 const old=cache.read(['page'],()=>new Promise(resolve=>{finish=resolve;}));
 cache.clear();
 assert.equal(await cache.read(['page'],async()=> 'new'),'new');
 finish('old');assert.equal(await old,'old');
 assert.equal(await cache.read(['page'],()=>assert.fail('late old response replaced new cache')),'new');
 cache.clear();
});

test('permission/page keys stay separate and failed reads do not retry or become fresh',async()=>{
 const cache=createQueryReads({ttl:15000});let calls=0;
 const load=async()=>{calls++;return {success:false};};
 await cache.read(['page-a'],load);await cache.read(['page-a'],load);
 assert.equal(calls,2);
 await assert.rejects(cache.read(['page-a'],async()=>{calls++;throw Error('denied');}),/denied/);
 assert.equal(calls,3);
 assert.equal(await cache.read(['page-b'],async()=> 'separate'),'separate');
 cache.clear();
});
