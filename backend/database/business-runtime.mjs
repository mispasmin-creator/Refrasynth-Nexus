import {existsSync,readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {reject} from './business-permissions.mjs'

const compiled=new Map()
const prebuilt={
 '../modules/purchase/server/supabaseRoutes.ts':()=>import('../generated/purchase.cjs'),
 '../../frontend/src/features/order-to-collection/src/services/supabaseSheets.js':()=>import('../generated/orders.cjs'),
 '../../frontend/src/features/store-and-inventory/src/lib/auditWorkflow.ts':()=>import('../generated/store-audit.cjs'),
}
export function businessModule(relative){
 if(process.env.VERCEL==='1'||process.env.NODE_ENV==='production'){
  if(!prebuilt[relative])throw Error('Unknown production business module.')
  return prebuilt[relative]().then(module=>module.default||module).catch(()=>{throw Error('Compiled backend assets are missing. Run npm run build.')})
 }
 if(!compiled.has(relative))compiled.set(relative,import('esbuild').then(({build})=>build({entryPoints:[fileURLToPath(new URL(relative,import.meta.url))],bundle:true,write:false,platform:'node',format:'cjs',packages:'external',logLevel:'silent'})).then(result=>{
  const module={exports:{}}
  new Function('require','module','exports',result.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports)
  return module.exports
 }).catch(error=>{compiled.delete(relative);throw error}))
 return compiled.get(relative)
}
export function workspaceEnvironment(){
 const file=new URL('../../.env',import.meta.url)
 return {...(existsSync(file)?parseEnv(readFileSync(file,'utf8')):{}),...process.env}
}
export function businessSource(module,env,fetcher=fetch){
 if(!['orders','store','purchase'].includes(module))reject('Unknown business system.',400)
 const prefix=module.toUpperCase(),url=env[prefix+'_SUPABASE_URL'],key=env[prefix+(module==='purchase'?'_SUPABASE_SECRET_KEY':'_SUPABASE_PUBLISHABLE_KEY')]
 if(!url||!key)reject('The '+module+' database connection is not configured.',503)
 let base
 try{base=new URL(url)}catch{reject('Invalid business database URL.',503)}
 if(base.protocol!=='https:'||!/^[a-z0-9-]+\.supabase\.co$/.test(base.host)||base.username||base.password)reject('Invalid business database URL.',503)
 const headers={apikey:key}
 if(module!=='purchase'){
  if(key.startsWith('sb_')&&!key.startsWith('sb_publishable_'))reject('Expected a publishable key for '+module+'.',503)
  if(!key.startsWith('sb_')){let role;try{role=JSON.parse(Buffer.from(key.split('.')[1]||'','base64url').toString()).role}catch{}if(role!=='anon')reject('Expected a publishable key for '+module+'.',503)}
 }
 if(!key.startsWith('sb_'))headers.authorization='Bearer '+key
 return {base,key,env,async request(path,options={}){
  const endpoint=new URL(path,base)
  if(endpoint.origin!==base.origin)reject('Invalid business request.',400)
  return fetcher(endpoint,{...options,headers:{...headers,...options.headers},redirect:'error',signal:AbortSignal.timeout(20000)})
 }}
}
export async function upstreamResult(response){
 return {status:response.status,headers:Object.fromEntries([...response.headers].filter(([name])=>['content-type','content-range','range-unit'].includes(name))),body:Buffer.from(await response.arrayBuffer()).toString('base64'),encoding:'base64'}
}
export function jsonResult(body,status=200){return {status,headers:{'content-type':'application/json'},body:JSON.stringify(body)}}
export function inputPayload(input){
 if(input.encoding==='base64'){
  if(typeof input.body!=='string'||!/^[A-Za-z0-9+/]*={0,2}$/.test(input.body))reject('Invalid upload.',400)
  return Buffer.from(input.body,'base64')
 }
 return input.payload
}
