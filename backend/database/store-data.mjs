import {existsSync,readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'

const envFile=new URL('../../.env',import.meta.url)
const readCache=new Map()
const cacheDuration=10000
const cacheLimit=32
const maxCachedBody=512*1024
let cacheSource
export function clearStoreReadCache(){readCache.clear()}
const tablesByPage={
 '/':'indent store_in inventory issue po_master tally_entry payments fullkitting opening_stock pc_report master',
 '/procurement-tracker':'indent po_master store_in pc_report',
 '/store-issue':'inventory issue master opening_stock store_in',
 '/Issue-data':'issue inventory master',
 '/inventory':'indent inventory opening_stock master store_in issue',
 '/master':'master',
 '/create-indent':'indent master inventory',
 '/approve-indent':'indent master',
 '/vendor-rate-update':'indent master',
 '/technical-approval':'indent master',
 '/management-approval':'indent master',
 '/pending-poss':'indent po_master master store_in',
 '/create-po':'indent po_master master',
 '/po-history':'indent po_master received store_in',
 '/get-lift':'indent po_master store_in master',
 '/store-in':'store_in indent master po_master payments',
 '/hod-store-check':'store_in indent master payments fullkitting tally_entry',
 '/Full-Kiting':'fullkitting store_in payments master',
 '/Payment-Status':'payments store_in indent master',
 '/Make-Payment':'payments payment_history store_in indent master',
 '/Quality-Check-In-Received-Item':'store_in indent master',
 '/Send-Debit-Note':'store_in indent payments master',
 '/audit-data':'tally_entry store_in indent master',
 '/Bill-Not-Received':'store_in indent master',
}

export function canReadStoreTable(page,table,query){
 if(!Object.hasOwn(tablesByPage,page)||!tablesByPage[page].split(' ').includes(table))return false
 const params=new URLSearchParams(query)
 // The Store client selects flat columns. Embedded relations would bypass the table scope.
 return params.getAll('select').every(value=>/^[a-z0-9_*,\s"]*$/i.test(value))
}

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
