import {existsSync,readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'
export {canReadStoreTable} from '../../frontend/src/workspace/shared/data-access.js'

const envFile=new URL('../../.env',import.meta.url)
const readCache=new Map()
const cacheDuration=10000
const cacheLimit=32
const maxCachedBody=512*1024
let cacheSource
export function clearStoreReadCache(){readCache.clear()}
export async function readStoreTable(table,query,requestHeaders){
 const env=existsSync(envFile)?parseEnv(readFileSync(envFile,'utf8')):{}
 const url=process.env.STORE_SUPABASE_URL??env.STORE_SUPABASE_URL
 const key=(process.env.STORE_SUPABASE_PUBLISHABLE_KEY??env.STORE_SUPABASE_PUBLISHABLE_KEY)?.trim()
 if(!url||!key)return null
 const base=new URL(url)
 if(base.protocol!=='https:'||!/^[a-z0-9-]+\.supabase\.co$/.test(base.host)||base.username||base.password){
  throw Error('Invalid Store Supabase URL')
 }
 const headers={apikey:key}
 if(!key.startsWith('sb_publishable_')){
  const claims=JSON.parse(Buffer.from(key.split('.')[1]||'','base64url').toString('utf8'))
  if(claims.role!=='anon')throw Error('Expected a Store publishable key')
  headers.authorization='Bearer '+key
 }
 for(const name of ['accept','range','range-unit'])if(requestHeaders[name])headers[name]=requestHeaders[name]
 const count=requestHeaders.prefer?.match(/(?:^|,\s*)count=(exact|planned|estimated)(?:,|$)/)
 if(count)headers.prefer='count='+count[1]
 const endpoint=new URL('/rest/v1/'+table,base)
 endpoint.search=query
 const source=base.origin+'\n'+key
 if(source!==cacheSource){
  readCache.clear()
  cacheSource=source
 }
 const cacheKey=JSON.stringify([endpoint.href,headers.accept,headers.range,headers['range-unit'],headers.prefer])
 let entry=readCache.get(cacheKey)
 if(!entry||entry.until<=Date.now()||requestHeaders['x-workspace-refresh']==='1'){
  entry={until:Infinity,promise:fetch(endpoint,{
   method:'GET',headers,redirect:'error',signal:AbortSignal.timeout(12000),
  }).then(async response=>({
   body:await response.arrayBuffer(),
   status:response.status,
   headers:[...response.headers].filter(([name])=>name==='content-type'||name==='content-range'),
  }))}
  readCache.delete(cacheKey)
  readCache.set(cacheKey,entry)
  if(readCache.size>cacheLimit)readCache.delete(readCache.keys().next().value)
  const pending=entry
  const discard=()=>{if(readCache.get(cacheKey)===pending)readCache.delete(cacheKey)}
  pending.promise.then(result=>{
   if(result.status<200||result.status>=300||result.body.byteLength>maxCachedBody)discard()
   else pending.until=Date.now()+cacheDuration
  },discard)
 }
 const {body,status,headers:responseHeaders}=await entry.promise
 return new Response([204,205,304].includes(status)?null:body,{status,headers:responseHeaders})
}
