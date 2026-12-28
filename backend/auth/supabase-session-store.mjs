import {createHash,randomBytes} from 'node:crypto'
import {withAccountLock} from './account-lock.mjs'

const digest=value=>createHash('sha256').update(value).digest('hex')
const failure=()=>Object.assign(Error('Session storage is unavailable. Verify the Supabase session-store setup and retry.'),{status:503})

export function createSupabaseSessionStore(env,{fetcher=fetch,now=Date.now}={}){
 const url=env.STORE_SUPABASE_URL,secret=env.UNIFIED_SUPABASE_SECRET_KEY?.trim()
 if(!url||!secret)throw Error('Supabase sessions require STORE_SUPABASE_URL and UNIFIED_SUPABASE_SECRET_KEY.')
 let base;try{base=new URL(url)}catch{throw Error('Invalid Unified Supabase URL.')}
 if(base.protocol!=='https:'||!/^[a-z0-9-]+\.supabase\.co$/.test(base.host)||base.username||base.password)throw Error('Invalid Unified Supabase URL.')
 let serviceKey=secret.startsWith('sb_secret_')
 if(!secret.startsWith('sb_')){try{serviceKey=JSON.parse(Buffer.from(secret.split('.')[1]||'','base64url').toString()).role==='service_role'}catch{}}
 if(!serviceKey)throw Error('Supabase session storage requires a backend secret/service-role key.')
 const key=(kind,value)=>kind+':'+digest(value)
 const headers={'content-type':'application/json',apikey:secret,...(!secret.startsWith('sb_')?{authorization:'Bearer '+secret}:{})}
 async function action(name,storeKey,payload={}){
  try{
   const response=await fetcher(new URL('/rest/v1/rpc/workspace_session_store_action',base),{method:'POST',headers,body:JSON.stringify({p_action:name,p_key:storeKey,p_payload:payload}),redirect:'error',signal:AbortSignal.timeout(8000)})
   if(!response.ok)throw failure()
   return await response.json()
  }catch{throw failure()}
 }
 async function required(name,storeKey,payload){if(await action(name,storeKey,payload)!==true)throw failure()}
 return {
  provider:'supabase',
  async get(value){
   if(!value)return undefined
   const record=await action('get',key('session',value))
   if(record===null)return undefined
   if(!record||typeof record.id!=='string'||!Number.isFinite(record.until)||!Array.isArray(record.views))throw failure()
   if(record.until<=now())return undefined
   return {...record,views:new Set(record.views)}
  },
  async set(value,record){
   const {views:_views,epoch:_epoch,epochKey:_epochKey,...safe}=record
   await required('set',key('session',value),{record:safe,epochKey:key('epoch',record.id)})
  },
  async delete(value){if(value)await required('remove',key('session',value))},
  hasView(record,view){return record.views?.has(digest(view))},
  async addView(value,view){await required('view',key('session',value),{view:digest(view)})},
  async revokeUser(id){await required('revoke',key('epoch',id))},
  async allowAttempt(identifier){const allowed=await action('attempt',key('attempt',identifier));if(typeof allowed!=='boolean')throw failure();return allowed},
  async clearAttempts(identifier){await required('remove',key('attempt',identifier))},
  async putUpload(id,record){await required('put-upload',key('upload',id),{record})},
  async getUpload(id){return action('get-upload',key('upload',id))},
  async deleteUpload(id){await required('remove',key('upload',id))},
  async exclusive(task){
   const owner=randomBytes(24).toString('hex')
   return withAccountLock({
    acquire:async()=>{const acquired=await action('lock','lock:accounts',{owner});if(typeof acquired!=='boolean')throw failure();return acquired},
    release:()=>required('unlock','lock:accounts',{owner}),task,
   })
  },
 }
}
