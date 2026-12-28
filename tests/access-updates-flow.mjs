import assert from 'node:assert/strict';

// Two separate cookie stores against the isolated server; no live accounts/data.
export async function responsiveFlow({run,send,delay}) {
 const initialRights={'purchase/indents':['read','write'],'purchase/indents#form':['read','write'],'purchase/indents#history':['read']};
 await run(`window.accessUser={name:'Access Test User',username:'access.staff',password:'fixture-password-only',rights:${JSON.stringify(initialRights)}}`);
 const adminSave=async rights=>{
  const result=await run(`(async()=>{const state=await (await fetch('/workspace/state')).json();const user={...window.accessUser,rights:${JSON.stringify(rights)}};const response=await fetch('/workspace/user',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:state.version,user})});const result=await response.json();if(response.ok)window.accessUser=result.user;return {status:response.status,id:result.user?.id,error:result.error}})()`);
  assert.equal(result.status,200,result.error);
  return result.id;
 };
 const userId=await adminSave(initialRights);
 const {browserContextId}=await send('Target.createBrowserContext');
 try {
  const {targetId}=await send('Target.createTarget',{url:'http://127.0.0.1:4189/',browserContextId});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const call=(method,params={})=>send(method,params,sessionId);
  await call('Runtime.enable');await call('Page.enable');await call('Page.bringToFront');
  await call('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false});
  const userRun=async expression=>{
   const result=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
   if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
   return result.result.value;
  };
  const wait=async expression=>{
   for(let n=0;n<120;n++){if(await userRun(`Boolean(${expression})`))return;await delay(100);}
   throw Error('User context timed out: '+expression);
  };
  await wait("document.querySelector('#login form')");
  await userRun("(()=>{const form=document.querySelector('#login form');form.elements.namedItem('username').value='access.staff';form.elements.namedItem('password').value='fixture-password-only';form.requestSubmit()})()");
  await wait("document.querySelector('#systems [data-page=\"purchase/indents\"]')");
  await userRun("document.querySelector('#systems [data-page=\"purchase/indents\"]').click()");
  await wait("document.querySelector('iframe[data-module-frame=purchase]')?.contentDocument?.querySelector('#root main')");
  await userRun("window.workFrame=document.querySelector('iframe[data-module-frame=purchase]');window.workDocument=window.workFrame.contentDocument;window.unsavedDraft=window.workDocument.createElement('textarea');window.unsavedDraft.value='Unsaved purchasing draft';window.workDocument.querySelector('#root main').append(window.unsavedDraft)");
  const checkDraft=async()=>assert.equal(await userRun("window.workFrame.isConnected&&window.workFrame.contentDocument===window.workDocument&&window.unsavedDraft.value==='Unsaved purchasing draft'"),true,'the same mounted page and unsaved draft must survive permission changes');
  const update=async rights=>{await adminSave(rights);await userRun("window.dispatchEvent(new Event('focus'))");};
  await update({...initialRights,'store/inventory':['read']});
  await wait("document.querySelector('#systems [data-page=\"store/inventory\"]')");
  await checkDraft();
  assert.equal(await userRun("document.querySelector('#systems [data-page=\"purchase/indents\"]').getAttribute('aria-current')"),'page');
  await update(initialRights);
  await wait("!document.querySelector('#systems [data-page=\"store/inventory\"]')");
  await checkDraft();
  assert.equal(await userRun("Boolean(document.querySelector('[data-workspace-access-notice]'))"),false,'unrelated access edits do not pause current work');
  for(const dark of [false,true]){
   await userRun(`document.body.classList.toggle('dark',${dark})`);
   await update({});
   await wait("document.querySelector('[data-workspace-access-notice]')&&window.workFrame.hidden&&window.workFrame.inert");
   await checkDraft();
   assert.equal(await userRun("Boolean(document.querySelector('.dashboard'))"),false,'revocation must not send the user Home');
   assert.equal(await userRun("(async()=>{const state=await (await fetch('/workspace/state')).json();return state.id})()"),userId,'permission edits do not end the user session');
   await update(initialRights);
   await wait("!document.querySelector('[data-workspace-access-notice]')&&!window.workFrame.hidden&&!window.workFrame.inert");
   await checkDraft();
  }
  const readOnly={'purchase/indents':['read'],'purchase/indents#history':['read'],'store/inventory':['read'],'orders/orders':['read'],'orders/orders#Pending':['read']};
  await update(readOnly);
  await userRun('location.reload()');
  await wait("document.querySelector('#systems [data-page=\"orders/orders\"]')");
  for(const page of ['purchase/indents','store/inventory','orders/orders']){
   await userRun(`document.querySelector('#systems [data-page=${JSON.stringify(page)}]').click()`);
   await wait("document.querySelector('iframe:not([hidden])')?.contentDocument?.querySelector('#root main')?.textContent.trim().length>0");
   assert.ok(await userRun("document.querySelector('iframe:not([hidden])').contentDocument.querySelector('#root main').textContent.trim().length>0"),page+' renders for a normal read-only user');
  }
  console.log('Independent Admin/User browser contexts passed: live add/remove, session continuity, no Home redirect/remount, preserved unsaved draft, blocked/restored work in both themes and normal read-only pages in all three systems.');
 } finally {await send('Target.disposeBrowserContext',{browserContextId});}
}
