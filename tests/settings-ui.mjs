// Run explicitly with node tests/settings-ui.mjs. Uses an isolated mock API;
// no database or real account records are read or changed.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import {existsSync,mkdtempSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {settingsAssets} from '../scripts/settings-assets.mjs'
import catalog from '../backend/navigation/catalog.mjs'

const chrome=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
assert.ok(chrome,'A local Chrome or Edge installation is required')
const assets=await settingsAssets()
const active={id:'admin',name:'Test Admin',username:'admin',admin:true,rights:{}}
const fixture=`<!doctype html><html data-theme-mode="true"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles/theme.css"><link rel="stylesheet" href="/layout/style.css"><link rel="stylesheet" href="/layout/workspace-premium.css"><link rel="stylesheet" href="/settings.css"><aside id="sidebar"><div class="sidebar-footer"><button id="admin">Settings</button><button id="theme" aria-label="Toggle theme"><span data-theme-icon>Theme</span><span class="nav-text">Theme</span></button></div></aside><div class="workspace"><header id="workspace-toolbar"><button id="toggle" aria-label="Menu">☰</button><div class="search"><input id="query" placeholder="Search pages and systems..."></div><label><i id="avatar"></i><b id="identity">Test Admin</b></label><button id="logout">Log out</button></header><main id="settings"></main></div><script type="module">
import {renderAdmin,setupUserViewToolbar} from '/features/settings/Settings.js';
import {renderHomePage} from '/features/home/HomePage.js';
import {renderAvatar} from '/shared/avatar.js';
window.renderSettings=renderAdmin;window.installToolbar=setupUserViewToolbar;window.props={root:document.querySelector('main'),catalog:${JSON.stringify(catalog)},active:${JSON.stringify(active)},accounts:[${JSON.stringify(active)}],names:{orders:'Order to Collection',purchase:'Purchase',store:'Store & Inventory'}};
window.props.refresh=()=>renderAvatar(document.querySelector('#avatar'),window.props.active);
window.showHome=()=>renderHomePage({...window.props,all:[],groups:{},recent:new Map(),usage:new Map(),localDay:()=>new Date().toISOString().slice(0,10)});
renderAdmin(window.props);</script>`
const businessRequests=[]
const uploadRequests=[]
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost').pathname
 let body,type='text/javascript'
 if(url==='/'){body=fixture;type='text/html'}
 else if(url==='/login-fixture'){body='<!doctype html><link rel="stylesheet" href="/styles/theme.css"><link rel="stylesheet" href="/features/login/login.css"><div id="login"></div><script type="module" src="/features/login/login.js"></script>';type='text/html'}
 else if(url==='/features/login/login.js')body=readFileSync(new URL('../frontend/src/workspace/features/login/login.js',import.meta.url))
 else if(url==='/features/login/login.css'){body=readFileSync(new URL('../frontend/src/workspace/features/login/login.css',import.meta.url));type='text/css'}
 else if(url==='/bridge-frame'){body='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"><main></main></div><script type="module" src="/layout/bridge.js"></script>';type='text/html'}
 else if(url==='/workspace/orders-data'){
  const page=new URL(req.url,'http://localhost').searchParams.get('page');
  const status=page==='/fixture-unavailable'?503:page==='/fixture-restricted'?403:200;
  res.writeHead(status,{'Content-Type':'application/json'});
  return res.end(JSON.stringify({success:status===200,data:[]}));
 }
 else if(url==='/workspace/business-action'){
  let raw='';for await(const chunk of req)raw+=chunk
  const input=JSON.parse(raw);businessRequests.push({input,view:req.headers['x-workspace-impersonation']})
  const status=input.path.includes('fail')?409:input.method==='GET'?200:201
  res.writeHead(200,{'Content-Type':'application/json'})
  return res.end(JSON.stringify({status,headers:{'content-type':'application/json','content-range':'0-0/1'},body:JSON.stringify(status===409?{error:'Fixture conflict'}:{success:true})}))
 }
 else if(['/workspace/upload-ticket','/workspace/upload-finish','/signed-fixture'].includes(url)){
  const chunks=[];for await(const chunk of req)chunks.push(chunk)
  const raw=Buffer.concat(chunks)
  uploadRequests.push({url,view:req.headers['x-workspace-impersonation'],raw})
  res.writeHead(200,{'Content-Type':'application/json'})
  return res.end(JSON.stringify(url==='/workspace/upload-ticket'?{id:'fixture-ticket',url:'http://'+req.headers.host+'/signed-fixture',bucket:'images',path:'fixture.bin'}:url==='/workspace/upload-finish'?{success:true,fileUrl:'fixture-file',fileName:'fixture.bin'}:{Key:'images/fixture.bin'}))
 }
 else if(url==='/features/settings/Settings.js')body=assets.js
 else if(url==='/settings.css'){body=assets.css;type='text/css'}
 else if(url==='/shared/access.js')body=readFileSync(new URL('../frontend/src/workspace/shared/access.js',import.meta.url))
 else if(['/shared/avatar.js','/shared/icons.js','/shared/notifications.js','/shared/session-monitor.js','/features/home/HomePage.js','/layout/bridge.js','/layout/liquid-glass.js','/shared/validation.js','/shared/tables.js'].includes(url))body=readFileSync(new URL('../frontend/src/workspace'+url,import.meta.url))
 else if(url==='/shared/account.js')body="window.saved=[];export const state=window.testState={};export async function request(action,data){return window.workspaceTestRequest?.(action,data)||{}};export async function save(action,payload){window.saved.push({action,payload});const {password,...user}=payload.user||{};return {user,version:1}}"
 else if(['/styles/theme.css','/layout/style.css','/layout/workspace-premium.css','/styles/module.css','/styles/liquid-glass.css','/styles/icon-colors.css','/styles/skeleton.css','/styles/toaster.css'].includes(url)){body=readFileSync(new URL('../frontend/src/workspace'+url,import.meta.url));type='text/css'}
 else return res.writeHead(404).end()
 res.writeHead(200,{'Content-Type':type});res.end(body)
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const browser=spawn(chrome,['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+mkdtempSync(join(tmpdir(),'rs-settings-browser-')),'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']})
let socket
try{
 const endpoint=await new Promise((resolve,reject)=>{let output='';const timeout=setTimeout(()=>reject(Error('Chrome did not start')),20000);browser.once('error',reject);browser.stderr.on('data',chunk=>{output+=chunk;const match=output.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(match){clearTimeout(timeout);resolve(match[1])}})})
 socket=new WebSocket(endpoint)
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true})})
 let id=0
 const pending=new Map(),errors=[]
 socket.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);if(m.error)p.reject(Error(m.error.message));else p.resolve(m.result)}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text+': '+m.params.exceptionDetails.exception?.description)})
 const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const key=++id;pending.set(key,{resolve,reject});socket.send(JSON.stringify({id:key,method,params,sessionId}))})
 const {targetId}=await send('Target.createTarget',{url:'about:blank'})
 const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true})
 await send('Runtime.enable',{},sessionId)
 await send('Page.enable',{},sessionId)
 await send('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false},sessionId)
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},sessionId);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
 const wait=async expression=>{const end=Date.now()+7000;while(Date.now()<end){if(await evaluate('Boolean('+expression+')'))return;await new Promise(r=>setTimeout(r,40))}throw Error('Timed out: '+expression+'; '+errors.join('\n'))}
 const click=async text=>{await evaluate(`[...(document.querySelector('dialog[open]')||document).querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)})?.click()`);await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')}
 const fill=async(selector,value)=>{await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Input missing');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));})()`);await evaluate('new Promise(r=>requestAnimationFrame(r))')}
 await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'},sessionId)
 await wait("document.body?.textContent.includes('Profile Information')")
 await evaluate("import('/layout/liquid-glass.js')")
 await send('Emulation.setEmulatedMedia',{features:[{name:'hover',value:'hover'},{name:'pointer',value:'fine'}]},sessionId)
 for(const dark of [false,true]){
  await evaluate(`document.body.classList.toggle('dark',${dark})`)
  const material=await evaluate("(()=>{const e=document.querySelector('.rfs-card'),button=document.querySelector('.rfs-button[data-primary=true]'),logout=document.querySelector('#logout');return {card:getComputedStyle(e).backgroundImage,button:getComputedStyle(button).backgroundImage,text:getComputedStyle(button).color,logout:getComputedStyle(logout).backgroundImage,height:getComputedStyle(logout).height}})()")
  assert.match(material.card,/linear-gradient/);assert.match(material.button,/linear-gradient/);assert.match(material.logout,/linear-gradient/);assert.equal(material.height,'34px');assert.equal(material.text,dark?'rgb(241, 245, 249)':'rgb(16, 36, 62)')
  const backgrounds=[]
  for(const selected of [true,false]){
   const selector='.rfs-tabs [role=tab][aria-selected='+selected+']'
   const point=await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`)
   await send('Input.dispatchMouseEvent',{type:'mouseMoved',...point},sessionId)
   await wait(`document.querySelector(${JSON.stringify(selector)}).classList.contains('rfs-lg-hover')`)
   backgrounds.push(await evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).backgroundImage`))
  }
  assert.equal(backgrounds[0],backgrounds[1],'Settings active/inactive tabs share the same glass hover')
 }
 await evaluate("document.body.classList.remove('dark')")
 await evaluate(`(()=>{const file=new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1kAAAAASUVORK5CYII='),c=>c.charCodeAt(0))],'profile.png',{type:'image/png'});const transfer=new DataTransfer();transfer.items.add(file);const input=document.querySelector('input[type=file]');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`)
 await wait("document.querySelector('main img[src^=\"data:image/png\"]')")
 await click('Save Changes')
 await wait("window.props.active.photo?.startsWith('data:image/png') && document.querySelector('#avatar img')")
 await evaluate('window.showHome()')
 await wait("document.querySelector('.welcome i img') && document.querySelector('.profile-initial img')")
 assert.equal(await evaluate("document.querySelector('.welcome i img').src===window.props.active.photo"),true)
 await evaluate('window.renderSettings(window.props)')
 await wait("document.body.textContent.includes('Remove Photo')")
 await click('Remove Photo')
 await click('Save Changes')
 await wait("window.props.active.photo==='' && !document.querySelector('#avatar img')")
 await evaluate('window.showHome()')
 assert.equal(await evaluate("document.querySelector('.welcome i img')===null && document.querySelector('.profile-initial img')===null"),true)
 assert.equal(await evaluate("document.querySelector('.welcome i').textContent"),'T')
 await evaluate('window.saved=[];window.renderSettings(window.props)')
 await wait("document.body.textContent.includes('Profile Information')")
 await click('User Management')
 await wait("document.body.textContent.includes('Total Users')")
 await click('Add User')
 await wait("document.querySelector('dialog[open] input[name=name]')")
 assert.match(await evaluate("getComputedStyle(document.querySelector('dialog[open]')).backgroundImage"),/linear-gradient/,'Add User uses the shared glass material')
 assert.equal(await evaluate("getComputedStyle(document.querySelector('dialog[open]'),'::backdrop').backdropFilter"),'none')
 assert.equal(await evaluate("getComputedStyle(document.querySelector('.rfs-wizard-sidebar')).position"),'static')
 await fill('dialog input[name=name]','Settings Test User')
 assert.equal(await evaluate("document.querySelector('dialog input[name=name]').value"),'Settings Test User')
 assert.equal(await evaluate("document.querySelector('dialog form').checkValidity()"),true)
 await click('Next')
 await wait("document.querySelector('dialog input[name=username]')")
 await fill('dialog input[name=username]','settings.test')
 await fill('dialog input[name=password]','example-only-password')
 await evaluate("document.querySelector('dialog button[aria-label=\"Show password\"]').click()")
 assert.equal(await evaluate("document.querySelector('dialog input[name=password]').type"),'text')
 await click('Next')
 await wait("document.querySelector('input[aria-label=\"Search permissions\"]')")
 await fill('input[aria-label="Search permissions"]','audit-data')
 await wait("document.querySelector('input[aria-label=\"store/audit-data#AGAIN_AUDIT read\"]')")
 assert.equal(await evaluate("document.querySelector('dialog').textContent.includes('store/audit-data')"),false)
 await click('Select read')
 await evaluate("document.querySelector('input[aria-label=\"store/audit-data#AUDIT read\"]').click()")
 await evaluate('new Promise(r=>requestAnimationFrame(r))')
 assert.equal(await evaluate("document.querySelector('input[aria-label=\"store/audit-data#AUDIT read\"]').checked"),false)
 assert.equal(await evaluate("document.querySelector('input[aria-label=\"store/audit-data#REAUDIT read\"]').checked"),true)
 await click('Next')
 await wait("document.body.textContent.includes('Review User Details')")
 await click('Create User')
 await wait('window.saved.length===1 && !document.querySelector("dialog[open]")')
 const saved=await evaluate('window.saved[0]')
 assert.equal(saved.action,'user')
 assert.equal(saved.payload.user.username,'settings.test')
 assert.deepEqual(saved.payload.user.rights['store/audit-data#REAUDIT'],['read'])
 assert.equal(saved.payload.user.rights['store/audit-data#AUDIT'],undefined)
 await click('View Access')
 await wait("document.querySelector('dialog[open]')?.textContent.includes('Access Details')")
 await evaluate("[...document.querySelectorAll('dialog button')].find(b=>b.textContent.includes('Store & Inventory')).click()")
 await wait("document.querySelector('input[aria-label=\"Search access details\"]')")
 await fill('input[aria-label="Search access details"]','audit-data')
 assert.equal(await evaluate("document.querySelectorAll('dialog tbody tr').length"),8)
 const audit=await evaluate("document.querySelector('dialog tr[data-permission-key=\"store/audit-data#AUDIT\"]').textContent")
 assert.equal(await evaluate("document.querySelector('dialog').textContent.includes('store/audit-data')"),false)
 assert.ok(audit.includes('—'),'Unassigned Audit tab must remain visible')
 await evaluate("document.querySelector('dialog button[aria-label=Close]').click()")
 await wait('!document.querySelector("dialog[open]")')
 await evaluate("document.querySelector('button[aria-label=\"Actions for Settings Test User\"]').click()")
 await click('Manage Access')
 await wait("document.querySelector('input[aria-label=\"Search permissions\"]')")
 await fill('input[aria-label="Search permissions"]','audit-data')
 assert.equal(await evaluate("document.querySelector('input[aria-label=\"store/audit-data#AUDIT read\"]').checked"),false)
 assert.equal(await evaluate("document.querySelector('input[aria-label=\"store/audit-data#REAUDIT read\"]').checked"),true)
 await click('Cancel')
 await wait('!document.querySelector("dialog[open]")')
 assert.equal(await evaluate('window.saved.length'),1,'Cancelling Manage Access must not save')
 await evaluate("document.querySelector('button[aria-label=\"Actions for Settings Test User\"]').click()")
 await click('Manage Access')
 await wait("document.querySelector('input[aria-label=\"Search permissions\"]')")
 await fill('input[aria-label="Search permissions"]','audit-data')
 await evaluate("document.querySelector('input[aria-label=\"store/audit-data read\"]').click()")
 await wait("!document.querySelector('input[aria-label=\"store/audit-data read\"]').checked")
 assert.equal(await evaluate("document.querySelectorAll('dialog input[aria-label^=\"store/audit-data#\"]:checked').length"),0,'removing a page also removes its initial tab grants')
 await click('Next')
 await wait("document.body.textContent.includes('Review User Details')")
 await evaluate("(()=>{const button=[...document.querySelectorAll('dialog button')].find(e=>e.textContent.trim()==='Save Changes');button.click();button.click()})()")
 await wait('window.saved.length===2 && !document.querySelector("dialog[open]")')
 assert.deepEqual(await evaluate('window.saved[1].payload.user.rights'),{})
 await evaluate("document.querySelector('button[aria-label=\"Actions for Settings Test User\"]').click()")
 await click('Manage Access')
 await wait("document.querySelector('input[aria-label=\"Search permissions\"]')")
 await fill('input[aria-label="Search permissions"]','audit-data')
 assert.equal(await evaluate("document.querySelector('input[aria-label=\"store/audit-data read\"]').checked"),false,'saved revocation stays unchecked after reopening Manage Access')
 await click('Cancel')
 await wait('!document.querySelector("dialog[open]")')
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true},sessionId)
 await click('Add User')
 await wait("document.querySelector('dialog[open]')")
 assert.ok(await evaluate("document.querySelector('dialog').getBoundingClientRect().width<=390"))
 assert.equal(await evaluate("getComputedStyle(document.querySelector('.rfs-wizard-sidebar')).position"),'static')
 await evaluate("document.querySelector('dialog button[aria-label=Close]').click()")
 await wait('!document.querySelector("dialog[open]")')
 await evaluate("window.props.active={...window.props.active,admin:false,systemAdmin:true,uiPreview:true,accountSource:'orders'};window.renderSettings(window.props)")
 await wait("document.body.textContent.includes('Profile Information')")
 await click('User Management')
 await click('Add User')
 await fill('dialog input[name=name]','Preview Test')
 await click('Next')
 await fill('dialog input[name=username]','preview.test')
 await click('Next')
 await click('Next')
 await wait("document.body.textContent.includes('Review User Details')")
 assert.equal(await evaluate("[...document.querySelectorAll('dialog button')].find(b=>b.textContent.trim()==='Create User').disabled"),true)
 await evaluate("document.querySelector('dialog button[aria-label=Close]').click()")
 await wait('!document.querySelector("dialog[open]")')
 await evaluate("window.props.unified=true;window.props.active={...window.props.active,admin:true,uiPreview:false,accountSource:undefined};window.renderSettings(window.props)")
 await wait("document.body.textContent.includes('Profile Information')")
 await click('User Management')
 await click('Add User')
 await wait("document.querySelector('dialog input[name=email]')")
 assert.equal(await evaluate("document.querySelector('dialog input[name=email]').required"),true,'Unified Auth creation requires an email')
 await evaluate("document.querySelector('dialog button[aria-label=Close]').click()")
 await wait('!document.querySelector("dialog[open]")')
 for(const dark of [false,true])for(const width of [320,375,390,768,1366]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<901},sessionId)
  await evaluate(`document.body.classList.toggle('dark',${dark});window.renderSettings(window.props)`)
  await wait("document.body.textContent.includes('Profile Information')")
  assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),`Profile overflow at ${width}, dark=${dark}`)
  await click('User Management')
  await wait("document.querySelector('.rfs-kpis')")
  assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),`User Management overflow at ${width}, dark=${dark}`)
  assert.equal(await evaluate("getComputedStyle(document.querySelector('.rfs-kpis')).gridTemplateColumns.split(' ').length"),width<=900?2:4)
  await evaluate("document.querySelector('button[aria-label=\"Actions for Settings Test User\"]').click()")
  await click('Change Role')
  await wait("document.querySelector('dialog[data-rfs-admin-modal=compact][open]')")
  assert.ok(await evaluate("(()=>{const r=document.querySelector('dialog[open]').getBoundingClientRect();return r.width<=440&&r.height<500&&r.left>=0&&r.right<=innerWidth+1})()"),`Role popup overflow at ${width}`)
  await evaluate("document.querySelector('dialog button[aria-label=Close]').click()")
  await wait('!document.querySelector("dialog[open]")')
  await click('Add User')
  await wait("document.querySelector('dialog[open]')")
  assert.ok(await evaluate("(()=>{const r=document.querySelector('dialog[open]').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1})()"),`Dialog outside viewport at ${width}`)
  await evaluate("document.querySelector('dialog button[aria-label=Close]').click()")
  await wait('!document.querySelector("dialog[open]")')
  await evaluate('window.showHome()')
  assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),`Dashboard overflow at ${width}, dark=${dark}`)
 }
 await evaluate('window.renderSettings(window.props)')
 await wait("document.body.textContent.includes('Profile Information')")
 await click('User Management')
 await fill('input[aria-label="Search users"]','Settings Test')
 const directoryState=await evaluate("(()=>{window.directoryInput=document.querySelector('input[aria-label=\"Search users\"]');window.directoryScroll=document.querySelector('[data-rfs-admin-root]');window.directoryScroll.scrollTop=40;return {scroll:window.directoryScroll.scrollTop,tab:document.querySelector('[role=tab][aria-selected=true]')?.textContent}})()")
 await evaluate("Object.assign(window.props.accounts.find(a=>a.username==='settings.test'),{disabled:true});window.dispatchEvent(new Event('workspace:account-updated'))")
 await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
 assert.equal(await evaluate("document.querySelector('input[aria-label=\"Search users\"]')===window.directoryInput && window.directoryInput.value==='Settings Test'"),true)
 assert.equal(await evaluate('window.directoryScroll.scrollTop'),directoryState.scroll)
 assert.equal(await evaluate("document.querySelector('[role=tab][aria-selected=true]')?.textContent"),directoryState.tab)
 await evaluate("Object.assign(window.testState,{id:'staff',users:[{id:'staff',name:'Mobile Test User',photo:''}],impersonation:{expiresAt:new Date(Date.now()+900000).toISOString(),serverNow:Date.now()}});window.installToolbar()")
 await evaluate("window.saved=[];window.renderSettings({...window.props,active:{...window.props.active,id:'staff',name:'Mobile Test User',username:'staff',admin:false}})")
 await wait("document.querySelector('.rfs-password-form input[name=password]')")
 assert.equal(await evaluate("document.querySelector('.rfs-password-form input[name=current]')"),null,'Admin view resets the target password without requesting an unavailable old password')
 assert.match(await evaluate("document.querySelector('.rfs-password-form').textContent"),/Set a new password for Mobile Test User/)
 await fill('.rfs-password-form input[name=password]','new-fixture-password')
 await evaluate("document.querySelector('.rfs-password-form').requestSubmit()")
 await wait("window.saved.some(entry=>entry.action==='password')")
 assert.deepEqual(await evaluate("window.saved.find(entry=>entry.action==='password').payload"),{password:'new-fixture-password'})
 await wait("document.querySelector('.rfs-password-form input[name=password]').value===''")
 assert.equal(await evaluate("window.testState.id==='staff'&&Boolean(document.querySelector('.rfs-session-exit'))"),true,'password reset preserves the current Admin view without a page reload')
 await wait("document.querySelector('.rfs-session-exit')")
 assert.equal(await evaluate("document.querySelector('#workspace-toolbar .status')"),null,'toolbar initializes without the removed status element')
 assert.equal(await evaluate("document.querySelector('#workspace-toolbar #theme')"),null,'theme toggle stays outside the session toolbar')
 assert.equal(await evaluate("document.querySelector('#sidebar #theme').previousElementSibling.id"),'admin')
 assert.match(await evaluate("document.querySelector('.rfs-session-person').textContent"),/Viewing as.*Mobile Test User/s)
 assert.match(await evaluate("document.querySelector('.rfs-session-divider + .rfs-session-meta').textContent"),new RegExp(String(new Date().getFullYear())))
 for(const dark of [false,true])for(const width of [320,375,390,768,1024,1280,1366]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<901},sessionId)
  await evaluate(`document.body.classList.toggle('dark',${dark});new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`)
  const report=await evaluate("(()=>{const t=document.querySelector('#workspace-toolbar'),r=t.getBoundingClientRect();return {page:document.documentElement.scrollWidth,viewport:innerWidth,toolbar:t.scrollWidth,width:t.clientWidth,buttons:[...t.querySelectorAll('.rfs-session-extend,.rfs-session-exit')].map(e=>{const b=e.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom,height:b.height}}),right:r.right}})()")
  assert.ok(report.page<=report.viewport&&report.toolbar<=report.width,`Impersonation overflow at ${width}, dark=${dark}: ${JSON.stringify(report)}`)
  assert.ok(report.buttons.every(b=>b.left>=0&&b.right<=width+1&&b.height===34),`Unreachable impersonation control at ${width}`)
  assert.equal(await evaluate("document.querySelector('#logout').hidden"),true)
  assert.equal(await evaluate("document.querySelectorAll('.rfs-session-exit').length"),1)
  assert.ok(await evaluate("[...document.querySelectorAll('.rfs-session-clock,.rfs-session-extend,.rfs-session-exit')].every(e=>{const s=getComputedStyle(e);return s.height==='34px'&&s.borderRadius==='11px'&&s.backgroundImage.includes('linear-gradient')})"),'controls share compact neutral glass styling')
  assert.ok(await evaluate("document.querySelector('#workspace-toolbar > label').getBoundingClientRect().width===0"),'duplicate right-side profile stays hidden during impersonation')
  assert.ok(await evaluate("[...document.querySelectorAll('.rfs-session-meta strong')].every(e=>e.scrollWidth<=e.clientWidth+1)"),'session name and expiry are not clipped')
  if(width>=1280)assert.equal(await evaluate("new Set([...document.querySelectorAll('.rfs-session-person,.rfs-session-clock,.rfs-session-extend,.rfs-session-exit')].map(e=>Math.round(e.getBoundingClientRect().top+e.getBoundingClientRect().height/2))).size"),1,'desktop controls stay on one row')
 }
 assert.equal(await evaluate("document.querySelector('.rfs-session-extend').textContent.toLowerCase().includes('15 min')"),true)
 await evaluate("window.toolbarBefore=document.querySelector('.rfs-session-strip');window.extensionCalls=0;window.workspaceTestRequest=async(action,data)=>{if(action!=='extend-impersonation')return {};if(data.minutes!==15)throw Error('Expected 15-minute extension');window.extensionCalls++;return {expiresAt:new Date(Date.parse(window.testState.impersonation.expiresAt)+900000).toISOString(),serverNow:Date.now()}}")
 for(const minutes of [30,45,60]){
  await evaluate("document.querySelector('.rfs-session-extend').click();document.querySelector('.rfs-session-extend').click()")
  await wait(`Math.round((Date.parse(window.testState.impersonation.expiresAt)-Date.now())/60000)===${minutes} && !document.querySelector('.rfs-session-extend').disabled`)
  assert.equal(await evaluate("document.querySelector('.rfs-session-strip')===window.toolbarBefore"),true,'extension must retain the toolbar mount')
  assert.match(await evaluate("document.querySelector('.rfs-session-clock').textContent"),/^\d\d:\d\d:\d\d$/)
 }
 assert.equal(await evaluate('window.extensionCalls'),3,'duplicate extension clicks must share one request')
 await evaluate("window.workspaceTestRequest=async()=>{throw Object.assign(Error('Maximum 60 minutes remaining. Wait until 45 minutes or less remain.'),{status:409})};document.querySelector('.rfs-session-extend').click()")
 await wait("document.querySelector('.Toastify__toast--warning')?.textContent.includes('45 minutes or less')")
 assert.equal(await evaluate("document.querySelector('.Toastify__toast--warning .fms-toast-title')?.textContent"),'Session Extension Unavailable')
 // The real Toastify progress animation remains responsible for dismissal;
 // the gradient paints a child and inherits the same running/paused state.
 await wait("getComputedStyle(document.querySelector('.Toastify__toast--warning .Toastify__progress-bar')).animationPlayState==='running'")
 const toastStyle=await evaluate("(()=>{const toast=document.querySelector('.Toastify__toast--warning'),bar=toast.querySelector('.Toastify__progress-bar'),s=getComputedStyle(bar),paint=getComputedStyle(bar,'::after');window.progressFixture=bar;return {radius:getComputedStyle(toast).borderRadius,height:s.height,duration:s.animationDuration,animation:s.animationName,gradient:paint.backgroundImage,flow:paint.animationName,icon:Boolean(toast.querySelector('.Toastify__toast-icon svg'))}})()")
 assert.equal(toastStyle.radius,'12px');assert.equal(toastStyle.height,'4px');assert.equal(toastStyle.duration,'4s');assert.equal(toastStyle.animation,'Toastify__trackProgress');assert.equal(toastStyle.flow,'toast-gradient-flow');assert.match(toastStyle.gradient,/linear-gradient/);assert.equal(toastStyle.icon,true)
 await evaluate("document.querySelector('.Toastify__toast--warning').dispatchEvent(new MouseEvent('mouseover',{bubbles:true}))")
 await wait("getComputedStyle(window.progressFixture).animationPlayState==='paused'")
 assert.equal(await evaluate("getComputedStyle(window.progressFixture,'::after').animationPlayState"),'paused')
 await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
 const pausedScale=await evaluate('getComputedStyle(window.progressFixture).transform')
 await evaluate('new Promise(resolve=>setTimeout(resolve,180))')
 assert.equal(await evaluate('getComputedStyle(window.progressFixture).transform'),pausedScale)
 await evaluate("document.querySelector('.Toastify__toast--warning').dispatchEvent(new MouseEvent('mouseout',{bubbles:true}))")
 await wait("getComputedStyle(window.progressFixture).animationPlayState==='running'")
 await evaluate("window.workspaceTestRequest=async()=>{throw Object.assign(Error('Unified database request failed. Check the connection and workspace tables.'),{status:503})};document.querySelector('.rfs-session-extend').click()")
 await wait("[...document.querySelectorAll('.Toastify__toast--error')].some(el=>el.textContent.includes('try again shortly'))")
 assert.equal(await evaluate("[...document.querySelectorAll('.Toastify__toast')].some(el=>el.textContent.includes('workspace tables'))"),false)
 assert.equal(await evaluate("document.querySelector('.rfs-session-strip')===window.toolbarBefore"),true,'policy rejection must not reload or remount')
 await send('DOM.enable',{},sessionId)
 await send('CSS.enable',{},sessionId)
 const {root:domRoot}=await send('DOM.getDocument',{},sessionId)
 const {nodeId:inputNode}=await send('DOM.querySelector',{nodeId:domRoot.nodeId,selector:'#query'},sessionId)
 for(const dark of [false,true]){
  await evaluate(`document.body.classList.toggle('dark',${dark})`)
  await send('CSS.forcePseudoState',{nodeId:inputNode,forcedPseudoClasses:['autofill']},sessionId)
  const autofill=await evaluate("(()=>{const e=document.querySelector('#query'),s=getComputedStyle(e);return {clip:s.backgroundClip,shadow:s.boxShadow,text:s.webkitTextFillColor,caret:s.caretColor}})()")
  assert.equal(autofill.clip,'text');assert.doesNotMatch(autofill.shadow,/1000px/);assert.equal(autofill.text,dark?'rgb(241, 245, 249)':'rgb(16, 36, 62)');assert.equal(autofill.caret,autofill.text)
 }
 await send('CSS.forcePseudoState',{nodeId:inputNode,forcedPseudoClasses:[]},sessionId)
 async function bridgeFrame(module,page,live=true,direct=false){
  await evaluate(`(()=>{window.bridgeFrame?.remove();window.workspaceSessionHeaders={'x-workspace-impersonation':'fixture-view'};window.workspace={module:${JSON.stringify(module)}};const frame=document.createElement('iframe');frame.workspaceContext={module:${JSON.stringify(module)},storageOrigin:${direct?'location.origin':JSON.stringify('https://'+module+'-fixture.supabase.co')},directUploads:${direct},unified:true,liveBusiness:${live},liveStore:true,pages:[{path:${JSON.stringify(page)}}],user:{id:'fixture'},livePages:[${JSON.stringify(page)}]};frame.src='/bridge-frame#'+${JSON.stringify(page)};document.body.append(frame);window.bridgeFrame=frame})()`)
  await wait("window.bridgeFrame.contentDocument?.readyState==='complete' && window.bridgeFrame.contentWindow.workspaceUser")
 }
 await evaluate("window.dataStatusEvents=[];window.addEventListener('workspace:data-status',event=>window.dataStatusEvents.push(event.detail))")
 for(const [page,expected] of [['/fixture-connected',true],['/fixture-unavailable',false],['/fixture-restricted',null]]){
  await bridgeFrame('orders',page);
  const before=await evaluate('window.dataStatusEvents.length');
  await evaluate("window.bridgeFrame.contentWindow.fetch('/workspace/orders-data')");
  const events=await evaluate('window.dataStatusEvents');
  assert.equal(events.length,before+(expected===null?0:1),'authorized data-read outcomes only');
  if(expected!==null)assert.deepEqual(events.at(-1),{module:'orders',ok:expected});
 }
 for(const [module,page,path] of [['purchase','/indents','/api/indents'],['orders','/orders','/api/workspace-sheet'],['store','/inventory','https://store-fixture.supabase.co/rest/v1/inventory?id=eq.1']]){
  await bridgeFrame(module,page)
  const result=await evaluate(`(async()=>{const res=await window.bridgeFrame.contentWindow.fetch(${JSON.stringify(path)},{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fixture:true})});return {status:res.status,body:await res.json(),range:res.headers.get('content-range')}})()`)
  assert.equal(result.status,201);assert.equal(result.body.success,true);assert.equal(result.range,'0-0/1')
  const captured=businessRequests.at(-1)
  assert.equal(captured.input.module,module);assert.equal(captured.input.page,page);assert.equal(captured.view,'fixture-view')
  assert.deepEqual(captured.input.payload,{fixture:true})
 }
 await bridgeFrame('store','/inventory')
 await evaluate("window.bridgeFrame.contentWindow.fetch('https://store-fixture.supabase.co/storage/v1/object/images/fixture.bin',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:new TextEncoder().encode('file-fixture')})")
 assert.equal(Buffer.from(businessRequests.at(-1).input.body,'base64').toString(),'file-fixture')
 const conflict=await evaluate("(async()=>{const response=await window.bridgeFrame.contentWindow.fetch('/rest/v1/fail',{method:'PATCH',headers:{'Content-Type':'application/json'},body:'{}'});return {status:response.status,error:(await response.json()).error}})()")
 assert.deepEqual(conflict,{status:409,error:'Fixture conflict'})
 const before=businessRequests.length
 await bridgeFrame('purchase','/indents',false)
 assert.equal(await evaluate("(async()=>{const response=await window.bridgeFrame.contentWindow.fetch('/api/indents',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});return response.status})()"),403)
 assert.equal(businessRequests.length,before,'Preview writes must never reach the gateway')
  await bridgeFrame('purchase','/indents',true,true)
  const direct=await evaluate("(async()=>{const response=await window.bridgeFrame.contentWindow.fetch('/api/upload',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({base64Data:btoa('direct-fixture'),mimeType:'application/octet-stream',fileName:'fixture.bin'})});return {status:response.status,body:await response.json()}})()")
  assert.equal(direct.status,200);assert.equal(direct.body.success,true)
  assert.deepEqual(uploadRequests.map(r=>r.url),['/workspace/upload-ticket','/signed-fixture','/workspace/upload-finish'])
  assert.equal(uploadRequests[1].raw.toString(),'direct-fixture');assert.equal(uploadRequests[0].view,'fixture-view')
  assert.equal(uploadRequests[1].view,undefined,'workspace token must never be sent to Storage')
  for(const module of ['store','orders']){
   await bridgeFrame(module,'/inventory',true,true)
   const result=await evaluate("(async()=>{const response=await window.bridgeFrame.contentWindow.fetch('/storage/v1/object/images/fixture.bin',{method:'POST',body:new Blob(['binary-fixture'],{type:'application/octet-stream'})});return {status:response.status,body:await response.json()}})()")
   assert.equal(result.status,201);assert.equal(result.body.Key,'images/fixture.bin')
   assert.equal(uploadRequests.at(-1).raw.toString(),'binary-fixture')
  }
  await evaluate("import('/layout/liquid-glass.js')")
  await send('Emulation.setEmulatedMedia',{features:[{name:'hover',value:'hover'},{name:'pointer',value:'fine'}]},sessionId)
  for(const module of ['purchase','orders','store']){
   await bridgeFrame(module,'/inventory',true,true)
   await evaluate("(()=>{const doc=window.bridgeFrame.contentDocument;doc.querySelector('#root').innerHTML='<section class=\"bg-white rounded-xl\"><header>Header</header><input placeholder=\"Search\"><select><option>Option</option></select><input type=\"checkbox\"><div role=\"tablist\"><button role=\"tab\" aria-selected=\"true\">Active</button><button role=\"tab\" aria-selected=\"false\">Inactive</button></div><div role=\"tooltip\">Tooltip</div><div role=\"menu\">Menu</div></section>';})()")
   await evaluate("window.bridgeFrame.contentDocument.querySelector('section').insertAdjacentHTML('beforeend','<button class=\"bg-emerald-600 text-white\" id=\"semantic-action\">Save<svg class=\"lucide lucide-save\"></svg></button><div class=\"rfs-lg-switch\" id=\"motion-fixture\"></div>')")
   await evaluate("window.bridgeFrame.contentDocument.querySelector('section').insertAdjacentHTML('beforeend','<div data-slot=\"popover-content\" data-state=\"open\"><div role=\"listbox\"><div role=\"option\" aria-selected=\"true\">Selected</div><div role=\"option\">Other</div></div></div><table><thead><tr><th>Heading</th></tr></thead><tbody><tr><td class=\"bg-white\">Sticky</td></tr><tr><td class=\"bg-slate-50\">Alternate</td></tr></tbody></table>')")
   await evaluate("window.bridgeFrame.contentDocument.querySelector('select').insertAdjacentHTML('beforeend','<option value=\"second\">Second</option>')")
   for(const dark of [false,true]){
    await evaluate(`document.body.classList.toggle('dark',${dark})`)
    await wait(`window.bridgeFrame.contentDocument.documentElement.hasAttribute('data-night')===${dark}`)
    const colors=await evaluate("(()=>{const doc=window.bridgeFrame.contentDocument,win=window.bridgeFrame.contentWindow,root=getComputedStyle(doc.documentElement),card=win.getComputedStyle(doc.querySelector('section'));return {scheme:root.colorScheme,surface:root.getPropertyValue('--theme-surface').trim(),foreground:root.getPropertyValue('--foreground').trim(),ink:root.getPropertyValue('--theme-text').trim(),glass:card.backgroundImage,blur:card.backdropFilter,tooltip:win.getComputedStyle(doc.querySelector('[role=tooltip]')).color,dark:doc.documentElement.classList.contains('dark')}})()")
    assert.equal(colors.dark,dark);assert.equal(colors.scheme,dark?'dark':'light');assert.equal(colors.foreground,colors.ink)
    assert.match(colors.glass,/linear-gradient/);assert.equal(colors.blur,'none')
    assert.equal(colors.tooltip,dark?'rgb(241, 245, 249)':'rgb(16, 36, 62)')
    const action=await evaluate("(()=>{const doc=window.bridgeFrame.contentDocument,win=window.bridgeFrame.contentWindow,button=doc.querySelector('#semantic-action'),style=win.getComputedStyle(button);return {color:style.color,background:style.backgroundImage,icon:win.getComputedStyle(button.querySelector('svg')).color}})()")
    assert.equal(action.color,'rgb(255, 255, 255)');assert.equal(action.icon,action.color);assert.match(action.background,/rgb\(21, 128, 61\)/)
    const table=await evaluate("(()=>{const d=window.bridgeFrame.contentDocument,w=d.defaultView;return [...d.querySelectorAll('table td')].map(e=>({background:w.getComputedStyle(e).backgroundColor,color:w.getComputedStyle(e).color}))})()")
    assert.equal(table[0].background,dark?'rgb(28, 37, 50)':'rgb(255, 255, 255)');assert.equal(table[1].background,dark?'rgb(34, 46, 61)':'rgb(243, 248, 255)')
    const menu=await evaluate("(()=>{const d=window.bridgeFrame.contentDocument,w=d.defaultView,e=d.querySelector('[data-slot=popover-content]');return {background:w.getComputedStyle(e).backgroundImage,animation:w.getComputedStyle(e).animationName,selected:w.getComputedStyle(e.querySelector('[aria-selected=true]')).backgroundImage}})()")
    assert.match(menu.background,/linear-gradient/);assert.equal(menu.animation,'rfs-lg-menu-in');assert.match(menu.selected,/linear-gradient/)
    const picker=await evaluate("(()=>{const w=window.bridgeFrame.contentWindow,e=w.document.querySelector('select');return {supported:w.CSS.supports('appearance','base-select'),appearance:w.getComputedStyle(e).appearance,background:w.getComputedStyle(e,'::picker(select)').backgroundImage}})()")
    if(picker.supported){assert.equal(picker.appearance,'base-select');assert.match(picker.background,/linear-gradient/)}
   }
   if(await evaluate("window.bridgeFrame.contentWindow.CSS.supports('appearance','base-select')")){
    await send('Runtime.evaluate',{expression:"window.bridgeFrame.contentDocument.querySelector('select').focus();window.bridgeFrame.contentDocument.querySelector('select').showPicker()",userGesture:true},sessionId)
    await wait("window.bridgeFrame.contentDocument.querySelector('select').matches(':open')")
    for(const [key,code] of [['ArrowDown',40],['Enter',13]]){
     await send('Input.dispatchKeyEvent',{type:'keyDown',key,windowsVirtualKeyCode:code},sessionId)
     await send('Input.dispatchKeyEvent',{type:'keyUp',key,windowsVirtualKeyCode:code},sessionId)
    }
    assert.equal(await evaluate("window.bridgeFrame.contentDocument.querySelector('select').value"),'second','native glass picker keeps keyboard selection')
   }
   await send('Emulation.setEmulatedMedia',{features:[{name:'hover',value:'hover'},{name:'pointer',value:'fine'}]},sessionId)
   for(const selector of ['[role=option]','[role=tab][aria-selected=true]','[role=tab][aria-selected=false]']){
    await evaluate(`(()=>{const d=window.bridgeFrame.contentDocument,w=d.defaultView,e=d.querySelector(${JSON.stringify(selector)}),r=e.getBoundingClientRect();e.dispatchEvent(new w.PointerEvent('pointermove',{bubbles:true,pointerType:'mouse',clientX:r.left+r.width/2,clientY:r.top+r.height/2}))})()`)
    await wait(`window.bridgeFrame.contentDocument.querySelector(${JSON.stringify(selector)}).classList.contains('rfs-lg-hover')`)
    const ripple=await evaluate(`(()=>{const w=window.bridgeFrame.contentWindow,e=w.document.querySelector(${JSON.stringify(selector)}),s=w.getComputedStyle(e,e.classList.contains('rfs-lg-before')?'::before':'::after');return {animation:s.animationName,display:s.display}})()`)
    assert.equal(ripple.animation,'rfs-lg-ripple');assert.notEqual(ripple.display,'none')
   }
   await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]},sessionId)
   assert.equal(await evaluate("window.bridgeFrame.contentWindow.getComputedStyle(window.bridgeFrame.contentDocument.querySelector('#motion-fixture')).display"),'none')
   await send('Emulation.setEmulatedMedia',{features:[]},sessionId)
  }
  await evaluate("window.bridgeFrame.contentWindow.alert('Error fixture: notification');window.bridgeFrame.contentWindow.alert('Error fixture: notification')")
  await wait("[...document.querySelectorAll('.Toastify__toast')].some(el=>el.textContent.includes('Error fixture'))")
  assert.equal(await evaluate("[...document.querySelectorAll('.Toastify__toast')].filter(el=>el.textContent.includes('Error fixture')).length"),1)
  await evaluate('window.bridgeFrame.remove()')
 await send('Runtime.evaluate',{expression:"window.exitFixture=window.open('/','exit-view-fixture')",userGesture:true},sessionId)
 assert.equal(await evaluate('Boolean(window.exitFixture)'),true,'user-initiated Login as User must open a separate tab')
 await wait("window.exitFixture?.installToolbar && window.exitFixture?.testState")
 await evaluate("(()=>{const tab=window.exitFixture;Object.assign(tab.testState,{id:'staff',users:[{id:'staff',name:'Close tab fixture'}],impersonation:{expiresAt:new Date(Date.now()+900000).toISOString(),serverNow:Date.now()}});tab.sessionStorage.setItem('rs_impersonation','close-fixture');tab.workspaceTestRequest=async action=>{window.exitAction=action;return {}};tab.installToolbar()})()")
 await wait("window.exitFixture.document.querySelector('.rfs-session-exit')")
 await evaluate("window.exitFixture.document.querySelector('.rfs-session-exit').click()")
 await wait('window.exitFixture.closed')
 assert.equal(await evaluate('window.exitAction'),'end-impersonation')
 assert.equal(await evaluate("!!document.querySelector('.rfs-session-strip')"),true,'original tab must remain open')
 await evaluate("(()=>{const f=document.createElement('iframe');f.id='login-test';f.src='/login-fixture';document.body.append(f)})()")
 await wait("document.querySelector('#login-test').contentDocument?.querySelector('#ms-pass')")
 await evaluate("(()=>{const d=document.querySelector('#login-test').contentDocument;d.querySelector('#ms-user').value='autofill.fixture';d.querySelector('#ms-pass').value='fixture-password';})()")
 await wait("document.querySelector('#login-test').contentDocument.querySelectorAll('.ms-water-filled').length===2")
 const filled=await evaluate("(()=>{const d=document.querySelector('#login-test').contentDocument;return [...d.querySelectorAll('.ms-water-ready')].map(e=>({level:e.style.getPropertyValue('--ms-water-level'),canvas:Boolean(e.querySelector('canvas'))}))})()")
 assert.ok(filled.every(e=>e.level==='70%'&&e.canvas),'saved credentials without input events must trigger both water surfaces')
 const inputObject=await send('Runtime.evaluate',{expression:"document.querySelector('#login-test').contentDocument.querySelector('#ms-pass')"},sessionId)
 const {nodeId:passwordNode}=await send('DOM.requestNode',{objectId:inputObject.result.objectId},sessionId)
 await send('CSS.forcePseudoState',{nodeId:passwordNode,forcedPseudoClasses:['autofill']},sessionId)
 const credentialStyle=await evaluate("(()=>{const d=document.querySelector('#login-test').contentDocument,s=d.defaultView.getComputedStyle(d.querySelector('#ms-pass'));return {clip:s.backgroundClip,shadow:s.boxShadow,text:s.webkitTextFillColor,caret:s.caretColor}})()")
 assert.equal(credentialStyle.clip,'text');assert.doesNotMatch(credentialStyle.shadow,/1000px/);assert.equal(credentialStyle.text,'rgb(16, 36, 62)');assert.equal(credentialStyle.caret,credentialStyle.text)
 await evaluate("document.querySelector('#login-test').remove()")
 await evaluate("window.warningExpiry=Date.now()+900000;window.dispatchEvent(new CustomEvent('workspace:session-updated',{detail:{expiresAt:new Date(window.warningExpiry).toISOString(),serverNow:window.warningExpiry-300000}}))")
 await wait("document.querySelector('.rfs-session-clock').dataset.level==='warning'")
 await wait("[...document.querySelectorAll('.Toastify__toast--warning')].some(e=>e.textContent.includes('end automatically in 5 minutes or less'))")
 for(const dark of [false,true]){
  await evaluate(`document.body.classList.toggle('dark',${dark})`)
  const color=await evaluate("(()=>{const e=document.querySelector('.rfs-session-clock'),s=getComputedStyle(e);return {text:s.color,icon:getComputedStyle(e.querySelector('svg')).color,border:s.borderTopColor}})()")
  assert.equal(color.text,dark?'rgb(255, 178, 191)':'rgb(180, 35, 53)')
  assert.equal(color.icon,color.text);assert.equal(color.border,color.text)
 }
 await evaluate("window.dispatchEvent(new CustomEvent('workspace:session-updated',{detail:{expiresAt:new Date(window.warningExpiry).toISOString(),serverNow:window.warningExpiry-299000}}))")
 assert.equal(await evaluate("[...document.querySelectorAll('.Toastify__toast--warning')].filter(e=>e.textContent.includes('end automatically in 5 minutes or less')).length"),1)
 await evaluate("window.dispatchEvent(new CustomEvent('workspace:session-updated',{detail:{expiresAt:new Date(window.warningExpiry).toISOString(),serverNow:window.warningExpiry-120000}}))")
 await wait("document.querySelector('.rfs-session-clock').dataset.level==='critical'")
 await wait("[...document.querySelectorAll('.Toastify__toast--warning')].some(e=>e.textContent.includes('end automatically in 2 minutes or less'))")
 await evaluate("window.dispatchEvent(new CustomEvent('workspace:session-updated',{detail:{expiresAt:new Date(window.warningExpiry).toISOString(),serverNow:window.warningExpiry-119000}}))")
 assert.equal(await evaluate("[...document.querySelectorAll('.Toastify__toast--warning')].filter(e=>e.textContent.includes('end automatically in 2 minutes or less')).length"),1)
 await evaluate("window.dispatchEvent(new CustomEvent('workspace:session-updated',{detail:{expiresAt:new Date(window.warningExpiry).toISOString(),serverNow:window.warningExpiry}}))")
 await wait("document.querySelector('.rfs-session-clock').dataset.level==='expired'&&document.querySelector('.rfs-session-extend').disabled")
 await evaluate("window.dispatchEvent(new CustomEvent('workspace:session-updated',{detail:{expiresAt:new Date(window.warningExpiry+900001).toISOString(),serverNow:window.warningExpiry+1}}))")
 await wait("document.querySelector('.rfs-session-clock').dataset.level==='normal'&&!document.querySelector('.rfs-session-extend').disabled")
 assert.equal(await evaluate("document.querySelector('.rfs-session-strip')===window.toolbarBefore"),true,'warning and extension clock updates retain the current page')
 for(const reduced of [false,true]){
  await send('Emulation.setEmulatedMedia',{features:reduced?[{name:'prefers-reduced-motion',value:'reduce'}]:[]},sessionId)
  await evaluate("window.workspaceToast('Dismissal duration fixture','info',{autoClose:300,toastId:'duration-fixture'})")
  await wait("document.getElementById('duration-fixture')")
  await wait("!document.getElementById('duration-fixture')")
 }
 console.log('Shared UI checks passed: themed table cells and dropdowns, active/inactive glass hover, gradient toast duration/pause, forced autofill styling and login water-fill without input events.')
 assert.deepEqual(errors,[])
 console.log('Business bridge browser checks passed using a mock server only: all three modules, JSON, binary upload, impersonation headers, upstream errors and preview write blocking.')
 console.log('Responsive checks passed in Light/Dark at 320, 375, 390, 768 and 1366px: dashboard, profile, KPI cards, User Management, dialogs and impersonation controls.')
 console.log('Settings browser checks passed: profile photo upload/save/removal across Settings, Home and toolbar; create user; permission management; mobile layout; password visibility; preview save protection.')
}finally{
 socket?.close()
 browser.kill()
 server.closeAllConnections()
 await new Promise(resolve=>server.close(resolve))
}
