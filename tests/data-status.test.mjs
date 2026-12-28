import test from 'node:test';
import assert from 'node:assert/strict';
import {describeDataStatus,describeConnectionIndicators} from '../frontend/src/workspace/shared/data-status.js';

test('Home reports verified reads rather than assuming disconnected or connected',()=>{
 const modules=['purchase','orders'],records=new Map();
 assert.equal(describeDataStatus(records,modules).label,'Data not checked');
 records.set('purchase',{ok:true});
 assert.equal(describeDataStatus(records,modules).label,'1/2 systems connected');
 records.set('orders',{ok:false});
 assert.equal(describeDataStatus(records,modules).label,'Data unavailable');
 records.set('orders',{ok:true});
 assert.equal(describeDataStatus(records,modules).label,'Data connected');
 assert.equal(describeDataStatus(records,['purchase']).title,'purchase: last read succeeded');
 assert.equal(describeDataStatus(records,[]).label,'Data not checked');
});
test('Home dots keep Purchase, Orders, Store order and describe actual read outcomes',()=>{
 const records=new Map();
 assert.deepEqual(describeConnectionIndicators(records).systems.map(value=>value.module),['purchase','orders','store']);
 assert.ok(describeConnectionIndicators(records).systems.every(value=>value.state==='checking'));
 records.set('purchase',{ok:true});records.set('store',{ok:false});
 const partial=describeConnectionIndicators(records);
 assert.equal(partial.systems[0].state,'connected');assert.equal(partial.systems[1].state,'checking');assert.equal(partial.systems[2].state,'disconnected');
 assert.match(partial.tooltip,/Store & Inventory — Disconnected/);assert.equal(partial.fullyConnected,false);
 records.set('store',{ok:true});records.set('orders',{ok:true});
 assert.match(describeConnectionIndicators(records).tooltip,/^Fully connected\n/);
});
