import {createHash,randomBytes} from 'node:crypto'
import {createSupabaseSessionStore} from './supabase-session-store.mjs'
import {withAccountLock} from './account-lock.mjs'

export function createWorkspaceSessionStore(env,{production=false,...options}={}){
 const mode=env.SESSION_STORE||((env.SESSION_REDIS_REST_URL||env.SESSION_REDIS_REST_TOKEN)?'redis':production?'supabase':'memory')
 if(mode==='supabase')return createSupabaseSessionStore(env,options)
 if(mode==='redis'){
  const store=createSessionStore(env,options)
  if(!store)throw Error('Configure Redis credentials or set SESSION_STORE=supabase.')
  return store
 }
 if(mode==='memory'&&!production)return null
 throw Error('Use SESSION_STORE=supabase (or redis). In-memory sessions are only available locally.')
}

const digest=value=>createHash('sha256').update(value).digest('hex')
const failure=()=>Object.assign(Error('Session storage is unavailable. Please retry.'),{status:503})
export function createSessionStore(env,{fetcher=fetch,now=Date.now}={}){
 const url=env.SESSION_REDIS_REST_URL,token=env.SESSION_REDIS_REST_TOKEN
 if(!url&&!token)return null
 let base;try{base=new URL(url)}catch{throw Error('SESSION_REDIS_REST_URL must be a valid HTTPS URL.')}
 if(!token||base.protocol!=='https:'||base.username||base.password||base.search||base.hash)throw Error('Configure both SESSION_REDIS_REST_URL and SESSION_REDIS_REST_TOKEN.')
 async function command(commands,transaction=false){
  try{
   const response=await fetcher(new URL(transaction?'/multi-exec':'/',base),{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(commands),redirect:'error',signal:AbortSignal.timeout(8000)})
   if(!response.ok)throw failure()
   const payload=await response.json(),rows=transaction?payload:[payload]
   if(!Array.isArray(rows)||rows.some(row=>!row||row.error))throw failure()
   return transaction?rows.map(row=>row.result):rows[0].result
  }catch{throw failure()}
 }
 const key=value=>'rs:session:'+digest(value)
 const epoch=id=>'rs:epoch:'+id
 const ttl=until=>Math.max(1,Math.ceil((until-now())/1000))
 return {
  provider:'redis',
  async get(value){
   if(!value)return undefined
   const [raw,views]=await command([['GET',key(value)],['SMEMBERS',key(value)+':views']],true)
   if(!raw)return undefined
   let record;try{record=JSON.parse(raw)}catch{throw failure()}
   if(record.until<=now()||Number(await command(['GET',epoch(record.id)]))!==record.epoch)return undefined
   return {...record,views:new Set(views||[])}
  },
  async set(value,record){
   const version=Number(await command(['GET',epoch(record.id)]))
   const {views:_views,...safe}=record
   await command(['SET',key(value),JSON.stringify({...safe,epoch:version}),'EX',ttl(record.until)])
  },
  async delete(value){if(value)await command(['DEL',key(value),key(value)+':views'])},
  hasView(record,view){return record.views?.has(digest(view))},
  async addView(value,view,until){await command([['SADD',key(value)+':views',digest(view)],['EXPIRE',key(value)+':views',ttl(until)]],true)},
  async revokeUser(id){await command(['INCR',epoch(id)])},
  async allowAttempt(identifier){
   const name='rs:attempt:'+digest(identifier)
   const [,count]=await command([['SET',name,'0','EX',60,'NX'],['INCR',name]],true)
   return count<=6
  },
  async clearAttempts(identifier){await command(['DEL','rs:attempt:'+digest(identifier)])},
  async putUpload(id,value){await command(['SET','rs:upload:'+digest(id),JSON.stringify(value),'EX',900])},
  async getUpload(id){const value=await command(['GET','rs:upload:'+digest(id)]);return value?JSON.parse(value):null},
  async deleteUpload(id){await command(['DEL','rs:upload:'+digest(id)])},
  async exclusive(task){
   const name='rs:account-lock',owner=randomBytes(24).toString('hex')
   return withAccountLock({
    acquire:async()=>await command(['SET',name,owner,'PX',360000,'NX'])==='OK',
    release:()=>command(['EVAL',"if redis.call('GET',KEYS[1]) == ARGV[1] then return redis.call('DEL',KEYS[1]) else return 0 end",1,name,owner]),task,
   })
  },
 }
}
