const context=window.frameElement?.workspaceContext
if(parent===window || !context) throw Error('Open from workspace')
// This bootstrap is a parser-blocking classic script in every module. Reuse
// the shell's loaded helpers so user/session setup completes before React starts.
const {canAct,installActionPermissions}=context.actionPermissions
const {pages,user,moduleAccess,module:system,liveStore,livePages,uiPreview}=context
window.workspaceStorageOrigin=context.storageOrigin
window.workspaceBusinessEnabled=Boolean(context.liveBusiness)
document.documentElement.dataset.system=system
const shared=document.createElement('link')
shared.rel='stylesheet'
shared.href='/styles/module.css'
function syncTheme(){
 const dark=parent.document.documentElement.dataset.themeMode==='true'&&parent.document.body.classList.contains('dark')
 if(document.documentElement.hasAttribute('data-night')!==dark)document.documentElement.toggleAttribute('data-night',dark)
 if(document.documentElement.classList.contains('dark')!==dark)document.documentElement.classList.toggle('dark',dark)
 if(!dark&&document.body?.classList.contains('dark'))document.body.classList.remove('dark')
}
syncTheme()
const themeObserver=new MutationObserver(syncTheme)
themeObserver.observe(parent.document.body,{attributes:true,attributeFilter:['class']})
if(parent.document.documentElement.dataset.themeMode!=='true'){
 themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['class','data-night']})
 if(document.body)themeObserver.observe(document.body,{attributes:true,attributeFilter:['class']})
 else document.addEventListener('DOMContentLoaded',()=>{syncTheme();themeObserver.observe(document.body,{attributes:true,attributeFilter:['class']})},{once:true})
}
addEventListener('pagehide',()=>themeObserver.disconnect(),{once:true})
// Existing module alert callers become application notifications; confirm stays native.
window.alert=message=>parent.workspaceToast?.(String(message),/error|fail|unable|invalid|denied|cannot/i.test(String(message))?'error':'info')
const sessionExpired=()=>parent.dispatchEvent(new CustomEvent('workspace:session-expired'))
document.head.append(shared)
import('/shared/validation.js').then(({installValidation})=>installValidation(document))
import('/shared/tables.js')
window.workspaceUser=user
window.canVisit=path=>pages.some(p=>p.path===path)
const current=()=>pages.find(p=>p.path===(location.hash.slice(1).split('?')[0]||'/'))
window.canReadWorkspaceTable=table=>system==='store'&&Boolean(current()?.readTables?.includes(table))
const previewOnly=()=>uiPreview&&!livePages.includes(current()?.path)
window.allowedTab=id=>!current()?.tabs||current().tabs.some(t=>t.id===id)
window.initialTab=id=>allowedTab(id)?id:current()?.tabs?.[0]?.id
window.canWorkspaceAct=(tab,permission='write')=>canAct(moduleAccess,system,current(),tab,permission)
window.canStoreAct=window.canWorkspaceAct
const refreshActionPermissions=installActionPermissions({document,window,current,can:window.canWorkspaceAct,warn:message=>parent.workspaceToast?.(message,'warning')})
function checkRoute(){
 refreshActionPermissions()
 const path=location.hash.slice(1).split('?')[0]||'/'
 if(!canVisit(path)){
  if(parent.workspace?.module===system){
   if(parent.updateWorkspacePageAccess)parent.updateWorkspacePageAccess(system,false)
   else parent.closePage()
  }
 }
 else {
  parent.updateWorkspacePageAccess?.(system,true)
  parent.updateWorkspacePage?.(system,path)
 }
}
addEventListener('hashchange',checkRoute)
addEventListener('workspace:permissions-updated',checkRoute)
for(const method of ['pushState','replaceState']){
 const navigate=history[method]
 history[method]=function(...args){
  const result=navigate.apply(this,args)
  queueMicrotask(checkRoute)
  return result
 }
}
checkRoute()
// No browser storage shared with any existing application.
for(const key of ['localStorage','sessionStorage']){
 const memory=new Map()
 Object.defineProperty(window,key,{value:{
 getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,String(v)),removeItem:k=>memory.delete(k),
 clear:()=>memory.clear(),key:i=>[...memory.keys()][i],get length(){return memory.size}
 }})
}
const transport=window.fetch.bind(window)
// One shared viewer for anchors and imperative opens in every live module.
const nativeOpen=window.open.bind(window)
const documentRequests=new Map()
function protectedDocument(value){
 try{const url=new URL(String(value),location.href);return context.liveBusiness&&!previewOnly()&&url.origin===context.storageOrigin&&/^\/storage\/v1\/object\/(sign|public)\//.test(url.pathname)?url:null}catch{return null}
}
function openDocument(url,target='_blank'){
 const key=current()?.path+'|'+url.origin+url.pathname
 if(documentRequests.has(key))return null
 const tab=nativeOpen('about:blank',target)
 if(!tab){parent.workspaceToast?.('Allow pop-ups to view this document.','error');return null}
 tab.opener=null
 const pending=(async()=>{
  try{
   const endpoint=new URL('/api/workspace-document',location.origin)
   endpoint.searchParams.set('url',url.href)
   const response=await sendBusinessAction(endpoint.href,{},endpoint)
   const result=await response.json()
   if(!response.ok||!result.signedURL&&!result.signedUrl)throw Error('Document unavailable')
   const signed=result.signedURL||result.signedUrl
   const destination=new URL(signed.startsWith('/')?'/storage/v1'+signed:signed,context.storageOrigin)
   if(destination.origin!==context.storageOrigin)throw Error('Invalid document destination')
   if(!tab.closed)tab.location.replace(destination.href)
  }catch{
   tab.close()
   parent.workspaceToast?.('Unable to load this document. Please try again later.','error')
  }finally{documentRequests.delete(key)}
 })()
 documentRequests.set(key,pending)
 return tab
}
window.open=function(value,target,...rest){const url=protectedDocument(value);return url?openDocument(url,target):nativeOpen(value,target,...rest)}
document.addEventListener('click',event=>{
 const anchor=event.target.closest?.('a[href]')
 const url=anchor&&protectedDocument(anchor.href)
 if(!url||event.defaultPrevented)return
 event.preventDefault();event.stopImmediatePropagation()
 openDocument(url)
},true)
const refreshInterval=30*60*1000
const tableReads=new Map()
addEventListener('workspace:permissions-updated',()=>tableReads.clear())
const maxTableReads=32
const reloaded=parent.performance.getEntriesByType('navigation')[0]?.type==='reload'
let forceReadsUntil=0
let tableRefreshPage
document.addEventListener('click',event=>{
 const button=event.target.closest?.('button[data-workspace-refresh]:not(:disabled)')
 if(!button)return
 forceReadsUntil=Date.now()+30000
 for(const [key,entry] of tableReads)if(entry.denial)tableReads.delete(key)
 tableRefreshPage=button.dataset.workspaceRefresh==='table'?current()?.path:undefined
 if(!tableRefreshPage)tableReads.clear()
 window.dispatchEvent(new Event('workspace:refresh-data'))
},true)
function refreshTable(entry){
 if(entry.pending)return entry.pending
 const headers={...entry.options.headers,...parent.workspaceSessionHeaders}
 if(!entry.snapshot&&(reloaded||Date.now()<forceReadsUntil))headers['x-workspace-refresh']='1'
 entry.pending=transport(entry.url,{headers,credentials:'same-origin'}).then(async response=>{
  const snapshot={body:await response.text(),status:response.status,headers:[...response.headers]}
  if(context.unified&&!uiPreview&&!previewOnly()&&response.status!==401&&response.status!==403){
   const ok=response.ok&&!/^\s*\{\s*"success"\s*:\s*false\b/.test(snapshot.body)
   parent.dispatchEvent(new CustomEvent('workspace:data-status',{detail:{module:system,ok}}))
  }
  if(response.ok&&snapshot.body.length<=512*1024)entry.snapshot=snapshot
  // Keep the actual denial response until a deliberate refresh, session change
  // or permission update. Pollers must not retry terminal authorization errors.
  if(response.status===401||response.status===403){entry.snapshot=null;entry.denial=snapshot}
  else entry.denial=null
  return snapshot
 }).catch(error=>{
  if(context.unified&&!uiPreview&&!previewOnly())parent.dispatchEvent(new CustomEvent('workspace:data-status',{detail:{module:system,ok:false}}))
  throw error
 }).finally(()=>{entry.pending=null})
 return entry.pending
}
async function readTable(url,headers){
 // Cache only response-shaping headers. The server still checks access on each upstream read.
 const requestHeaders=new Headers(headers)
 const options={headers:Object.fromEntries(['accept','range','range-unit','prefer']
  .filter(name=>requestHeaders.has(name)).map(name=>[name,requestHeaders.get(name)]))}
 const key=JSON.stringify([String(url),options.headers,parent.workspaceSessionHeaders])
 let entry=tableReads.get(key)
 if(entry&&tableRefreshPage===current()?.path&&Date.now()<forceReadsUntil&&entry.manualRefresh!==forceReadsUntil){
  entry={url,options,manualRefresh:forceReadsUntil}
 }
 if(!entry)entry={url,options,manualRefresh:forceReadsUntil}
 tableReads.delete(key)
 tableReads.set(key,entry)
 if(tableReads.size>maxTableReads)tableReads.delete(tableReads.keys().next().value)
 const snapshot=entry.denial||entry.snapshot||await refreshTable(entry)
 return new Response([204,205,304].includes(snapshot.status)?null:snapshot.body,snapshot)
}
if(system==='orders'||system==='store'&&liveStore){
 setInterval(()=>{
  if(parent.workspace?.module!==system)return
  for(const entry of tableReads.values()){
   const page=new URL(entry.url,location.href).searchParams.get('page')
   if(entry.snapshot&&(!page||page===current()?.path))refreshTable(entry).catch(()=>{})
  }
 },refreshInterval)
}
function showBusinessNotice(message){
 let notice=document.querySelector('#business-data-notice')
 if(!notice){
  notice=document.createElement('div')
  notice.id='business-data-notice'
  notice.setAttribute('role','alert')
  document.body.append(notice)
 }
 notice.textContent=message
 clearTimeout(notice.dismiss)
 notice.dismiss=setTimeout(()=>notice.remove(),6000)
}
async function sendBusinessAction(url,init,requestUrl){
 const request=new Request(url instanceof Request?url:requestUrl,init)
 if(context.directUploads&&(requestUrl.pathname==='/api/upload'||/^\/storage\/v1\/object\/(?!sign\/|list\/|public\/|upload\/)/.test(requestUrl.pathname))&&['POST','PUT'].includes(request.method))return directUpload(request,requestUrl)
 const headers=Object.fromEntries(request.headers)
 const input={module:system,page:current()?.path||'/',path:requestUrl.pathname+requestUrl.search,method:request.method,headers}
 if(request.body){
  if(request.headers.get('content-type')?.includes('application/json'))input.payload=await request.json()
  else{
   const bytes=new Uint8Array(await request.arrayBuffer())
   let binary=''
   for(let offset=0;offset<bytes.length;offset+=32768)binary+=String.fromCharCode(...bytes.subarray(offset,offset+32768))
   input.body=btoa(binary);input.encoding='base64'
  }
 }
 const response=await transport('/workspace/business-action',{method:'POST',headers:{...parent.workspaceSessionHeaders,'Content-Type':'application/json'},body:JSON.stringify(input)})
 if(response.status===401)sessionExpired()
 if(!response.ok){const result=await response.json();return Response.json({error:result.error,message:result.error},{status:response.status})}
 const result=await response.json()
 if(request.method!=='GET'&&result.status>=200&&result.status<300){
  tableReads.clear();forceReadsUntil=Date.now()+30000
  window.dispatchEvent(new Event('workspace:refresh-data'))
 }
 const body=[204,205,304].includes(result.status)?null:result.encoding==='base64'?Uint8Array.from(atob(result.body),c=>c.charCodeAt(0)):result.body
 return new Response(body,{status:result.status,headers:result.headers})
}
async function uploadControl(action,payload){
 const response=await transport('/workspace/'+action,{method:'POST',headers:{...parent.workspaceSessionHeaders,'Content-Type':'application/json'},body:JSON.stringify(payload)})
 if(response.status===401)sessionExpired()
 const result=await response.json()
 if(!response.ok)throw Error(result.error||'Upload authorization failed.')
 return result
}
async function directUpload(request,url){
 try{
  const purchase=url.pathname==='/api/upload'
  let file,contentType,fileName,bucket,path,cacheControl='3600'
  if(purchase){
   const payload=await request.json(),raw=String(payload.base64Data||'').split(',').at(-1)
   const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0))
   contentType=payload.mimeType||'application/octet-stream';fileName=payload.fileName||'file';file=new Blob([bytes],{type:contentType})
  }else{
   const parts=url.pathname.split('/');bucket=decodeURIComponent(parts[4]);path=parts.slice(5).map(decodeURIComponent).join('/')
   if(request.headers.get('content-type')?.startsWith('multipart/form-data')){
    const form=await request.formData();file=[...form.values()].find(value=>value instanceof Blob);cacheControl=String(form.get('cacheControl')||'3600')
   }else file=await request.blob()
   contentType=file?.type||request.headers.get('content-type')||'application/octet-stream';fileName=file?.name||path.split('/').at(-1)
  }
  if(!file)throw Error('No file was selected.')
  const ticket=await uploadControl('upload-ticket',{module:system,page:current()?.path||'/',bucket,path,fileName,contentType,size:file.size,upsert:request.method==='PUT'||request.headers.get('x-upsert')==='true'})
  if(new URL(ticket.url).origin!==context.storageOrigin)throw Error('Invalid upload destination.')
  const uploaded=await transport(ticket.url,{method:'PUT',headers:{'Content-Type':contentType,'cache-control':'max-age='+cacheControl},body:file})
  if(!uploaded.ok){const error=await uploaded.json().catch(()=>({}));throw Error(error.message||error.error||'Storage upload failed.')}
  const result=purchase?await uploadControl('upload-finish',{id:ticket.id}):{Key:ticket.bucket+'/'+ticket.path}
  tableReads.clear();forceReadsUntil=Date.now()+30000;window.dispatchEvent(new Event('workspace:refresh-data'))
  return Response.json(result,{status:purchase?200:201})
 }catch(error){return Response.json({error:error.message,message:error.message},{status:400})}
}
window.fetch=async (url,init={})=>{
 const requestUrl=new URL(url.url||url,location.href)
 const path=requestUrl.pathname
 const method=(init.method||url.method||'GET').toUpperCase()
 const sourceOrigin=requestUrl.origin===location.origin||requestUrl.origin===context.storageOrigin
 if(method==='GET'&&context.liveBusiness&&!previewOnly()&&sourceOrigin&&/^\/storage\/v1\/object\/(?:public|sign)\//.test(path))return sendBusinessAction(url,init,requestUrl)
 if(method==='GET'&&requestUrl.origin===location.origin&&path==='/workspace/orders-master'){
  if(previewOnly())return Response.json({success:true,readOnly:true,data:[]})
  const response=await readTable('/workspace/orders-master')
  if(response.status===401)sessionExpired()
  return response
 }
 if(method==='GET'&&system==='orders'&&requestUrl.origin===location.origin&&path==='/workspace/orders-data'){
  if(previewOnly())return Response.json({success:true,data:[]})
  requestUrl.searchParams.set('page',current()?.path||'')
  const response=await readTable(requestUrl)
  if(response.status===502)showBusinessNotice('Could not load live Orders data. Please retry.')
  if(response.status===401)sessionExpired()
  return response
 }
 if(method==='GET'&&system==='store'&&liveStore&&!previewOnly()&&sourceOrigin&&/^\/rest\/v1\/[a-z_0-9]+$/.test(path)){
  const params=new URLSearchParams({page:current()?.path||'',table:path.split('/').at(-1),query:requestUrl.search})
  const response=await readTable('/workspace/store-data?'+params,init.headers||url.headers)
  if(response.status===401)sessionExpired()
  if(response.status>=500)showBusinessNotice('Could not load Store data. Check the Supabase connection and retry.')
  return response
 }
 if(method==='GET'&&system==='orders'&&sourceOrigin&&path==='/rest/v1/tat_config'){
  return readTable('/workspace/orders-data?'+new URLSearchParams({dataset:'tat_config',page:current()?.path||''})).then(async response=>response.ok?Response.json((await response.json()).data):response)
 }
 if(method==='GET'&&system==='purchase'&&(uiPreview||context.unified)&&!previewOnly()&&requestUrl.origin===location.origin&&['/api/sheets-data','/api/master','/api/sync-status'].includes(path)){
  const response=await readTable('/workspace/purchase-data?'+new URLSearchParams({page:current()?.path||''}))
  if(response.status===401)sessionExpired()
  if(!response.ok){showBusinessNotice('Could not load Purchase data. Check the Supabase connection and retry.');return response}
  const snapshot=await response.json()
  return Response.json(path==='/api/master'?snapshot.master:path==='/api/sync-status'?{connected:true,source:snapshot.source,lastSyncedAt:snapshot.lastSynced}:snapshot)
 }
 if(method==='GET'&&system==='purchase'&&context.liveBusiness&&!previewOnly()&&sourceOrigin&&/^\/api\/purchase-returns\/lifts\/[^/]+\/documents$/.test(path))return sendBusinessAction(url,init,requestUrl)
 if(method!=='GET'){
  if(context.liveBusiness&&!previewOnly()&&sourceOrigin&&/^\/(?:api\/|rest\/v1\/|storage\/v1\/)/.test(path))return sendBusinessAction(url,init,requestUrl)
  const message=system==='orders'||system==='store'&&liveStore?'UI testing mode. No changes were saved.':'Business data is not connected. No changes were saved.'
  showBusinessNotice(message)
  return Response.json({error:message},{status:403})
 }
 if(!path.startsWith('/rest/')&&!path.startsWith('/api/'))return Response.error()
 const params=new URLSearchParams({module:system,page:current()?.path||'',type:path.startsWith('/rest/')?'store':'purchase'})
 const result=await transport('/workspace/empty?'+params,{headers:parent.workspaceSessionHeaders})
 if(result.status===401)sessionExpired()
 if(!result.ok)return result
 return Response.json(await result.json(),{headers:{'Content-Range':'*/0'}})
}
