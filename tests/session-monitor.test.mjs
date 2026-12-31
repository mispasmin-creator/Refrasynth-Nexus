import test from 'node:test';
import assert from 'node:assert/strict';
import {startSessionMonitor, mergeSessionState, closeUserViewTab, createViewExpiryWarnings, userViewReturnLabel} from '../frontend/src/workspace/shared/session-monitor.js';

test('return label follows the session initiator rather than the viewed account role',()=>{
 assert.equal(userViewReturnLabel({initiatorRole:'super-admin'}),'Back to Super Admin');
 assert.equal(userViewReturnLabel({initiatorRole:'admin'}),'Back to Admin');
 assert.equal(userViewReturnLabel({}),'Back to Admin');
});

test('view expiry warns once at five and two minutes, including across refresh',()=>{
 const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
 const warning=createViewExpiryWarnings(storage,'view-1'),expiry=900000;
 assert.equal(warning(301,expiry),undefined);
 assert.match(warning(300,expiry),/end automatically in 5 minutes or less/);
 assert.equal(warning(299,expiry),undefined);
 const refreshed=createViewExpiryWarnings(storage,'view-1');
 assert.equal(refreshed(250,expiry),undefined);
 assert.match(refreshed(120,expiry),/end automatically in 2 minutes or less/);
 assert.equal(refreshed(119,expiry),undefined);
 assert.equal(createViewExpiryWarnings(storage,'view-1')(60,expiry),undefined);
 assert.equal(refreshed(200,expiry),undefined,'clock correction cannot repeat an earlier warning');
 assert.equal(refreshed(0,expiry),undefined);
 assert.equal(refreshed(-1,expiry),undefined);
 assert.equal(refreshed(NaN,expiry),undefined);
 assert.equal(refreshed(100,NaN),undefined);
 assert.equal(refreshed(1000,expiry+900000),undefined);
 assert.match(refreshed(300,expiry+900000),/5 minutes/,'a server extension allows the next expiry warnings');
 assert.match(createViewExpiryWarnings(storage,'view-2')(100,expiry),/2 minutes/,'a new view never inherits another view warning');
});

test('returning near expiry shows only the urgent warning and unavailable storage does not repeat it',()=>{
 const storage={getItem(){throw Error('unavailable');},setItem(){throw Error('unavailable');}};
 const warning=createViewExpiryWarnings(storage,'view-1');
 assert.match(warning(90,900000),/2 minutes/);
 assert.equal(warning(89,900000),undefined);
 assert.equal(warning(290,900000),undefined);
});

function fixture() {
 const target = new EventTarget(), document = new EventTarget(), timers = new Map();
 let id = 0;
 Object.assign(target, {setTimeout(fn){timers.set(++id, fn);return id;}, clearTimeout(key){timers.delete(key);}});
 document.hidden = false;
 return {target, document, timers};
}

test('frame navigation does not verify again; tab visibility and polling still verify', async () => {
 const f=fixture(),state={id:'admin',version:'v1'};
 let calls=0;
 const monitor=startSessionMonitor({...f,state,request:async()=>{calls++;return {...state};},update(){assert.fail('unexpected update');},expired(){assert.fail('unexpected expiry');}});
 f.document.activeElement={tagName:'IFRAME'};
 f.target.dispatchEvent(new Event('focus'));
 assert.equal(calls,0);
 f.document.dispatchEvent(new Event('visibilitychange'));
 await monitor.verify();
 assert.equal(calls,1);
 await monitor.verify();
 assert.equal(calls,2);
 monitor.stop();
});

test('Back to Admin closes only the user-view tab and clears only its impersonation token',()=>{
 const removed=[],events=[];
 const target={closed:false,opener:{focus(){events.push('focus Admin');}},close(){this.closed=true;events.push('close view');},setTimeout(fn){fn();},location:{replace(){assert.fail('a closed tab must not navigate');}}};
 closeUserViewTab(target,{removeItem:key=>removed.push(key)});
 assert.deepEqual(removed,['rs_impersonation']);assert.deepEqual(events,['focus Admin','close view']);
});

test('manually opened tabs fall back to the Admin page when the browser blocks closing',()=>{
 let destination;
 closeUserViewTab({closed:false,close(){},setTimeout(fn){fn();},location:{replace:path=>{destination=path;}}},{removeItem(){}});
 assert.equal(destination,'/');
});

test('directory changes update in place; overlapping focus/poll checks share one request', async () => {
 const f = fixture(), user = {id:'admin',name:'Admin'}, users = [user], state = {id:'admin',version:'old',users};
 let resolve, requests = 0, updates = 0;
 const monitor = startSessionMonitor({...f,state,request:action=>{
  requests++;
  return action === 'check' ? new Promise(done=>{resolve=done;}) : Promise.resolve({id:'admin',version:'new',users:[{id:'admin',name:'Updated'},{id:'other',name:'Other user'}]});
 },update(next){updates++;mergeSessionState(state,next);},expired(){assert.fail('another account update must not expire the Admin');}});
 const first = monitor.verify(), duplicate = monitor.verify();
 f.target.dispatchEvent(new Event('focus'));
 assert.equal(first,duplicate);assert.equal(requests,1);
 resolve({id:'admin',version:'new'});await first;
 assert.equal(updates,1);assert.equal(requests,2);assert.equal(state.users,users);assert.equal(state.users[0],user);assert.equal(user.name,'Updated');
 assert.equal(f.timers.size,1);
 monitor.stop();assert.equal(f.timers.size,0);
});

test('network errors retry, genuine expiry stops once, reinstallation removes old listeners', async () => {
 const f=fixture(),state={id:'admin',version:'v1'};
 let calls=0,expired=0;
 const options={...f,state,update(){assert.fail('unexpected update');},expired(){expired++;},request:async()=>{calls++;throw Error('temporary connection failure');}};
 const first=startSessionMonitor(options);
 await first.verify();assert.equal(expired,0);assert.equal(f.timers.size,1);
 const second=startSessionMonitor({...options,request:async()=>{calls++;return {id:undefined};}});
 assert.equal(f.timers.size,1);
 await second.verify();assert.equal(expired,1);assert.equal(f.timers.size,0);
 f.target.dispatchEvent(new Event('focus'));
 assert.equal(calls,2);
});

test('server clock updates below and above an hour do not fetch directory or remount', async () => {
 const f=fixture(),state={id:'user',version:'v1',impersonation:{expiresAt:0}};
 let minutes=45,updates=0;
 f.target.addEventListener('workspace:session-updated',()=>updates++);
 const monitor=startSessionMonitor({...f,state,request:async()=>({id:'user',version:'v1',impersonation:{expiresAt:minutes*60000,serverNow:0}}),update(){assert.fail('clock changes must not remount the directory');},expired(){assert.fail('remaining time must not invalidate the session');}});
 await monitor.verify();assert.equal(state.impersonation.expiresAt,45*60000);
 minutes=75;await monitor.verify();assert.equal(state.impersonation.expiresAt,75*60000);
 minutes=105;await monitor.verify();assert.equal(state.impersonation.expiresAt,105*60000);
 assert.equal(updates,3);monitor.stop();
});

test('a delayed poll cannot overwrite a newer extension response', async () => {
 const f=fixture(),state={id:'user',version:'v1',impersonation:{expiresAt:4500000,serverNow:2000}};
 const monitor=startSessionMonitor({...f,state,request:async()=>({id:'user',version:'v1',impersonation:{expiresAt:900000,serverNow:1000}}),update(){assert.fail('unexpected directory update');},expired(){assert.fail('unexpected expiry');}});
 await monitor.verify();assert.equal(state.impersonation.expiresAt,4500000);
 mergeSessionState(state,{id:'user',version:'v2',impersonation:{expiresAt:900000,serverNow:1000}});
 assert.equal(state.version,'v2');assert.equal(state.impersonation.expiresAt,4500000);
 monitor.stop();
});
