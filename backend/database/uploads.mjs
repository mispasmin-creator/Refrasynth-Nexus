import {createClient} from '@supabase/supabase-js'
import {randomBytes,randomUUID} from 'node:crypto'
import {businessSource,workspaceEnvironment} from './business-runtime.mjs'
import {requireAnyAction,reject} from './business-permissions.mjs'

export function createUploadActions(catalog,{store,environment=workspaceEnvironment,clientFactory=createClient,now=Date.now}={}){
 const memory=new Map()
 const put=async(id,record)=>store?store.putUpload(id,record):memory.set(id,record)
 const get=async id=>store?store.getUpload(id):memory.get(id)
 return async(actor,action,input)=>{
  if(action==='upload-finish'){
   if(typeof input.id!=='string'||!/^[a-f0-9]{64}$/.test(input.id))reject('Invalid upload ticket.',400)
   const record=await get(input.id)
   if(!record||record.expires<=now()||record.user!==actor.id||record.view!==(actor.impersonation?.id||null))reject('Upload ticket expired or belongs to another session.',403)
   requireAnyAction(catalog,actor,record.module,record.page)
   const source=businessSource(record.module,environment())
   const client=clientFactory(source.base.origin,source.key,{auth:{persistSession:false,autoRefreshToken:false}})
   const result=await client.storage.from(record.bucket).createSignedUrl(record.path,604800)
   if(result.error)reject('The uploaded file could not be verified. Please retry.',502)
   if(store)await store.deleteUpload(input.id);else memory.delete(input.id)
   return {success:true,fileUrl:result.data.signedUrl,fileId:record.bucket+'/'+record.path,fileName:record.fileName}
  }
  const {module,page}=input
  requireAnyAction(catalog,actor,module,page)
  if(!Number.isInteger(input.size)||input.size<1||input.size>25*1024*1024)reject('Choose a file up to 25 MB.',400)
  const source=businessSource(module,environment())
  const client=clientFactory(source.base.origin,source.key,{auth:{persistSession:false,autoRefreshToken:false}})
  const fileName=String(input.fileName||'file').replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,160)
  let bucket=input.bucket,path=input.path
  if(module==='purchase'){
   bucket=String(input.contentType||'').includes('pdf')||String(input.contentType||'').startsWith('image/')?'purchase-documents':'account-documents'
   const firm=await client.from('firms').select('id').eq('code',source.env.SUPABASE_DEFAULT_FIRM_CODE||'REFRA').single()
   if(firm.error||!firm.data?.id)reject('The configured Purchase firm was not found.',503)
   path=firm.data.id+'/uploads/'+randomUUID()+'/'+fileName
  }else if(!['store','orders'].includes(module)||bucket!==(module==='store'?'images':'All Files'))reject('Invalid upload bucket.',400)
  if(typeof path!=='string'||path.length>1000||path.startsWith('/')||path.includes('\\')||path.split('/').some(part=>!part||part==='.'||part==='..'))reject('Invalid file path.',400)
  const result=await client.storage.from(bucket).createSignedUploadUrl(path,{upsert:input.upsert===true})
  if(result.error||!result.data?.signedUrl)reject('Could not authorize this upload. Check the storage bucket and its policies.',502)
  const url=new URL(result.data.signedUrl)
  if(url.origin!==source.base.origin)reject('Invalid storage upload destination.',502)
  for(const [id,record] of memory)if(record.expires<=now())memory.delete(id)
  if(memory.size>=512)reject('Too many pending uploads. Please retry later.',429)
  const id=randomBytes(32).toString('hex')
  await put(id,{module,page,bucket,path,fileName,user:actor.id,view:actor.impersonation?.id||null,expires:now()+900000})
  return {id,url:url.href,bucket,path,method:'PUT',expiresAt:now()+900000}
 }
}
