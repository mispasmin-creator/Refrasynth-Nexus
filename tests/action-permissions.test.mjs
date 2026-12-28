import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canAct, permissionMessage, controlAction, installActionPermissions} from '../frontend/src/workspace/shared/action-permissions.js';
import {session} from '../frontend/src/workspace/shared/access.js';

test('write grants approval compatibility without granting delete, export or MIS',()=>{
 const page={path:'/test'}, access={'orders/test':['read','write']};
 for (const action of ['add','edit','write','approve','reject','bulk']) assert.equal(canAct(access,'orders',page,null,action),true);
 for (const action of ['delete','export','mis']) assert.equal(canAct(access,'orders',page,null,action),false);
});
test('capture guards stop activation, emit one warning, and use updated grants',async t=>{
 const previousObserver=globalThis.MutationObserver;
 globalThis.MutationObserver=class {observe(){} disconnect(){}};
 t.after(()=>{globalThis.MutationObserver=previousObserver;});
 const listeners=new Map(), attributes=new Map([['data-workspace-action','edit']]), messages=[];
 const control={isConnected:true, dataset:{}, textContent:'Edit',
  getAttribute:name=>attributes.get(name)??null,
  hasAttribute:name=>attributes.has(name),
  setAttribute:(name,value)=>attributes.set(name,value),
  removeAttribute:name=>attributes.delete(name),
  closest:()=>null, matches:()=>false};
 const document={documentElement:{},querySelectorAll:()=>[control],querySelector:()=>null};
 const window={addEventListener:(name,handler)=>listeners.set(name,handler)};
 let allowed=false;
 installActionPermissions({document,window,current:()=>({path:'/test'}),can:()=>allowed,warn:message=>messages.push(message)});
 assert.equal(attributes.get('aria-disabled'),'true');
 function attempt(type) {
  const event={type,key:'Enter',target:{closest:()=>control},preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;}};
  listeners.get(type)(event);
  return event;
 }
 assert.equal(attempt('pointerdown').prevented,true);
 assert.equal(messages.length,0);
 assert.equal(attempt('click').stopped,true);
 assert.equal(attempt('keydown').prevented,true);
 assert.deepEqual(messages,['You are not authorized to edit this record.']);
 allowed=true;
 listeners.get('workspace:permissions-updated')();
 await Promise.resolve();
 assert.equal(attributes.has('aria-disabled'),false);
 assert.equal(attempt('click').prevented,undefined);
});
test('nested tab actions require page, child and parent grants',()=>{
 const page={path:'/test',tabs:[{id:'parent'},{id:'child',parentTab:'parent'}]};
 const access={'store/test':['approve'],'store/test#parent':['approve'],'store/test#child':['approve']};
 assert.equal(canAct(access,'store',page,'child','reject'),true);
 access['store/test#parent']=[];
 assert.equal(canAct(access,'store',page,'child','reject'),false);
});
test('Purchase gets live action maps and administrators retain every action',()=>{
 const pages=[{path:'/test',tabs:[{id:'pending'}]}];
 const admin=session(pages,{id:'admin',admin:true,rights:{}},'purchase');
 for (const action of ['write','approve','delete','export','mis']) assert.equal(canAct(admin.moduleAccess,'purchase',pages[0],'pending',action),true);
 const user=session(pages,{id:'user',rights:{'purchase/test':['read','approve'],'purchase/test#pending':['read','approve']}},'purchase');
 assert.equal(canAct(user.moduleAccess,'purchase',pages[0],'pending','approve'),true);
 assert.equal(canAct(user.moduleAccess,'purchase',pages[0],'pending','write'),false);
 user.moduleAccess['purchase/test#pending']=[];
 assert.equal(canAct(user.moduleAccess,'purchase',pages[0],'pending','approve'),false);
});
test('messages and accessible names identify restricted actions',()=>{
 const control=label=>({getAttribute:name=>name==='aria-label'?label:null,hasAttribute:()=>false,matches:()=>false,textContent:''});
 for (const action of ['add','edit','approve','reject','delete','export']) {
  assert.equal(controlAction(control(action)),action);
  assert.match(permissionMessage(action),/not authorized/);
 }
 assert.equal(controlAction(control('Cancel')),null);
 assert.equal(permissionMessage('mis'),'You do not have permission to perform this action.');
});
