import test from 'node:test';
import assert from 'node:assert/strict';
import {deduplicateToasts,sessionExtensionNotice} from '../frontend/src/workspace/shared/notifications.js';

test('toast subscriptions and repeated visible messages are deduplicated without suppressing later notices',()=>{
 let listener,subscriptions=0;
 const active=new Set(),dismissed=[];
 const toast={onChange(fn){subscriptions++;listener=fn;},isActive:id=>active.has(id),dismiss(id){dismissed.push(id);active.delete(id);}};
 deduplicateToasts(toast);deduplicateToasts(toast);assert.equal(subscriptions,1);
 active.add(1);listener({id:1,status:'added',content:'Saved',type:'success'});
 active.add(2);listener({id:2,status:'added',content:'Saved',type:'success'});
 assert.deepEqual(dismissed,[2]);assert.equal(active.has(1),true);
 active.delete(1);listener({id:1,status:'removed',content:'Saved',type:'success'});
 active.add(3);listener({id:3,status:'added',content:'Saved',type:'success'});
 assert.equal(active.has(3),true);
});

test('session notices distinguish the time limit from service and authorization failures',()=>{
 const limit=sessionExtensionNotice({status:409,message:'You can keep a maximum of 60 minutes remaining.'});
 assert.equal(limit.type,'warning');assert.equal(limit.title,'Session Extension Unavailable');
 assert.equal(limit.message,'Adding 15 minutes would exceed the 1-hour session limit. Please try again when 45 minutes or less remain.');
 const service=sessionExtensionNotice({status:503,message:'Unified database request failed. Check the connection and workspace tables.'});
 assert.equal(service.type,'error');assert.match(service.message,/try again shortly/);assert.doesNotMatch(service.message,/database|workspace tables|60 min/i);
 assert.match(sessionExtensionNotice({status:401}).message,/Back to Admin/);
 assert.match(sessionExtensionNotice({status:403}).message,/not authorized/);
});
