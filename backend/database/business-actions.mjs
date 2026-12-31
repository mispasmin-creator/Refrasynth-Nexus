import {businessPage,requireAction,requireAnyAction,authorizePurchase,reject} from './business-permissions.mjs'
import {businessSource,workspaceEnvironment,inputPayload,upstreamResult} from './business-runtime.mjs'
import {purchaseAction} from './purchase-actions.mjs'
import {ordersAction} from './orders-actions.mjs'
import {storeAction} from './store-actions.mjs'
import {clearOrdersReadCache} from './orders-master.mjs'
import {clearStoreReadCache} from './store-data.mjs'
import {clearPurchaseReadCache} from './purchase-data.mjs'

function validPath(value){
 if(typeof value!=='string'||value.length>12000||!value.startsWith('/')||value.startsWith('//')||value.includes('#')||value.includes('\\'))reject('Invalid business path.',400)
 let decoded
 try{decoded=decodeURIComponent(value.split('?')[0])}catch{reject('Invalid business path.',400)}
 if(decoded.split('/').some(part=>part==='.'||part==='..')||decoded.includes('\\'))reject('Invalid business path.',400)
 return value
}
async function storageAction(catalog,actor,input,source){
 const path=new URL(input.path,source.base),parts=decodeURIComponent(path.pathname).split('/').filter(Boolean)
 const download=input.method==='GET'&&['sign','public'].includes(parts[3])
 const read=download||parts[3]==='sign'||parts[3]==='list'
 const bucket=parts[read?4:3],buckets=input.module==='orders'?['All Files']:input.module==='purchase'?['purchase-documents','return-documents','account-documents','debit-notes']:['images']
 if(!buckets.includes(bucket)||parts[2]!=='object')reject('This file bucket is not available in this system.')
 if(read){
  if(!download&&input.method!=='POST')reject('Invalid storage operation.',405)
  businessPage(catalog,actor,input.module,input.page)
  if(!download&&parts[3]==='sign'&&(!Number.isInteger(input.payload?.expiresIn)||input.payload.expiresIn<1||input.payload.expiresIn>604800))reject('Invalid file link duration.',400)
 }else if(input.method==='DELETE')requireAction(catalog,actor,input.module,input.page,'delete')
 else{
  if(!['POST','PUT'].includes(input.method)||parts.length<5)reject('Invalid file upload.',400)
  requireAnyAction(catalog,actor,input.module,input.page)
 }
 const headers={}
 for(const key of ['content-type','cache-control','x-upsert'])if(input.headers?.[key])headers[key]=input.headers[key]
 if(input.method==='DELETE'){
  if(!Array.isArray(input.payload?.prefixes)||!input.payload.prefixes.length||input.payload.prefixes.length>100||input.payload.prefixes.some(p=>typeof p!=='string'||p.split('/').some(s=>s==='..'||s==='.')||p.startsWith('/')))reject('Select valid files to remove.',400)
 }
 if(read&&parts[3]==='list'){
  if(typeof input.payload?.prefix!=='string'||input.payload.prefix.split('/').some(p=>p==='..'||p==='.')||Number(input.payload.limit)>100)reject('Invalid file list request.',400)
 }
 const payload=inputPayload(input)
 const response=await source.request(path.pathname+path.search,{method:input.method,headers,...(!download?{body:Buffer.isBuffer(payload)?payload:JSON.stringify(payload||{})}:{})})
 return upstreamResult(response)
}

export function createBusinessActions(catalog,{environment=workspaceEnvironment,fetcher=fetch,purchase=purchaseAction,orders=ordersAction,store=storeAction}={}){
 const execute=async(actor,input)=>{
  if(!input||!['purchase','orders','store'].includes(input.module)||!['GET','POST','PUT','PATCH','DELETE'].includes(input.method))reject('Unknown business action.',400)
  businessPage(catalog,actor,input.module,input.page)
  validPath(input.path)
  const source=businessSource(input.module,environment(),fetcher)
  let result
  if(input.method==='GET'&&input.path.startsWith('/api/workspace-document?')){
   const value=new URL(input.path,source.base).searchParams.get('url')
   let document
   try{document=new URL(value)}catch{reject('Invalid document link.',400)}
   if(document.origin!==source.base.origin||!/^\/storage\/v1\/object\/(sign|public)\//.test(document.pathname))reject('Invalid document origin.',400)
   const objectPath=document.pathname.replace(/^\/storage\/v1\/object\/(sign|public)\//,'')
   validPath('/'+objectPath)
   result=await storageAction(catalog,actor,{...input,method:'POST',path:'/storage/v1/object/sign/'+objectPath,headers:{'content-type':'application/json'},payload:{expiresIn:3600}},source)
  }else if(input.path.startsWith('/storage/v1/')){
   if(input.module==='purchase'&&input.method!=='GET')reject('Use the Purchase upload endpoint.')
   result=await storageAction(catalog,actor,input,source)
  }else if(input.module==='purchase'){
   authorizePurchase(catalog,actor,input)
   result=await purchase(input,source)
  }else if(input.module==='orders')result=await orders(catalog,actor,input,source)
  else if(input.path.startsWith('/rest/v1/'))result=await store(catalog,actor,input,source)
  else reject('Unknown Store action.',404)
  if(input.method!=='GET'&&result.status>=200&&result.status<300){if(input.module==='orders')clearOrdersReadCache();if(input.module==='store')clearStoreReadCache();if(input.module==='purchase')clearPurchaseReadCache()}
  return result
 }
 execute.origins=()=>{
  const result={},env=environment()
  for(const module of ['orders','store','purchase'])try{result[module]=businessSource(module,env,fetcher).base.origin}catch{}
  return result
 }
 return execute
}
