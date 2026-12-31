import {createBackend} from './app.mjs'
import {visiblePages} from '../frontend/src/workspace/shared/access.js'
import {accountsApi} from './auth/accounts.mjs'
import {existingAccounts} from './auth/existing-accounts.mjs'
import {unifiedAccounts} from './auth/unified-accounts.mjs'
import {ordersAssetOrigin,readOrdersDataset,readOrdersMaster} from './database/orders-master.mjs'
import {readStoreTable} from './database/store-data.mjs'
import {readPurchaseData} from './database/purchase-data.mjs'
import {createBusinessActions} from './database/business-actions.mjs'
import {workspaceEnvironment} from './database/business-runtime.mjs'
import {runtimeConfig} from './runtime-config.mjs'
import {scriptPolicy as createScriptPolicy} from './script-policy.mjs'
import {createWorkspaceSessionStore} from './auth/session-store.mjs'
import {createUploadActions} from './database/uploads.mjs'
import {mkdtempSync,readFileSync,watch} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {tmpdir} from 'node:os'
import {setTimeout as delay} from 'node:timers/promises'
const test=process.argv.includes('--isolated')
const slowPreview=test&&process.argv.includes('--skeletons')
const source=process.argv.includes('--source')
const env=test?{THEME_MODE:process.argv.includes('--theme-mode')?'true':'false'}:workspaceEnvironment()
const config=runtimeConfig({env,source,test})
const {port}=config
const catalog=source?(await import('./navigation/catalog.mjs')).default:JSON.parse(readFileSync('dist/catalog.json','utf8'))
const ordersLive=!test||process.argv.includes('--live-orders-master')
const unifiedAuth=!test?unifiedAccounts(catalog):null
const sessionStore=unifiedAuth?createWorkspaceSessionStore(env,{production:config.production}):null
if(config.production&&(!unifiedAuth||!sessionStore))throw Error('Production requires Unified authentication and shared session storage. Configure Supabase sessions using supabase/workspace-session-store.sql.')
const executeBusinessAction=!test?createBusinessActions(catalog):undefined
const executeUploadAction=!test?createUploadActions(catalog,{store:sessionStore}):undefined
const auth=accountsApi(test?mkdtempSync(resolve(tmpdir(),'rs-test-')):resolve('.local'),catalog,{
 ...(ordersLive?{loadOrdersMaster:readOrdersMaster,loadOrdersData:readOrdersDataset}:{}),
 requestPolicy:config,
 ...(!test?{loadStoreTable:readStoreTable,loadPurchaseData:readPurchaseData,executeBusinessAction,executeUploadAction,sessionStore,unifiedAuth,externalAuth:unifiedAuth?undefined:existingAccounts(catalog),adminUiPreview:source}:{}),
})
const ordersImages=ordersLive?ordersAssetOrigin():undefined
﻿import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {resolve,sep,extname} from 'node:path'
const root=resolve(source?'frontend/src/workspace':'dist')
const nonce=randomBytes(24).toString('base64')
const modules=new Map()
let revision=0
let reloadTimer
const revisionId=randomBytes(8).toString('hex')
const currentRevision=()=>revisionId+'-'+revision
const reloadScript=`
const loadedRevision=new URL(document.currentScript.src).searchParams.get('revision');
async function check(){
 try{
  const response=await fetch('/__dev_revision',{cache:'no-store'});
  if(response.ok&&await response.text()!==loadedRevision){location.reload();return;}
 }catch{}
 setTimeout(check,700);
}
check();`
function scheduleReload(){
 clearTimeout(reloadTimer)
 reloadTimer=setTimeout(()=>revision++,250)
}
if(source){
 watch(root,{recursive:true},scheduleReload)
 const {createServer}=await import('vite')
 const {featureViteConfig}=await import('../vite.config.js')
 for(const name of Object.keys(catalog)){
  const config=featureViteConfig(name,{compileReact:false})
  const vite=await createServer({
   ...config,
   configFile:false,
   ...(test?{cacheDir:mkdtempSync(resolve(tmpdir(),'rs-vite-'+name+'-'))}:{}),
   base:'/'+name+'/',
   html:{cspNonce:nonce},
   server:{...config.server,middlewareMode:true,hmr:false,ws:false,fs:{allow:[config.root,resolve('node_modules')]}},
  })
  for(const event of ['add','change','unlink'])vite.watcher.on(event,scheduleReload)
  modules.set(name,vite)
 }
}
const types={'.css':'text/css','.js':'text/javascript','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpeg':'image/jpeg'}
export const app=createBackend(async(req,res)=>{
 try{
  if(!config.allowsHost(req.headers.host))return res.writeHead(421).end()
  const requestUrl=new URL(req.url,'http://localhost')
  const url=requestUrl.pathname
  if(url==='/healthz'&&['GET','HEAD'].includes(req.method)){
   res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
   return res.end(req.method==='HEAD'?undefined:JSON.stringify({status:'ok',mode:config.production?'production':'local',sessions:sessionStore?.provider||'memory'}))
  }
  if(url.startsWith('/workspace/')){
   if(slowPreview&&req.method==='GET'&&['/workspace/empty','/workspace/orders-data'].includes(url)){
    await delay(requestUrl.searchParams.get('module')==='store'?260:1600)
   }
   return auth.api(req,res,url.slice(11))
  }
  if(req.method!=='GET')throw Error()
  if(source&&url==='/__dev_revision'){
   res.setHeader('Cache-Control','no-store')
   return res.end(currentRevision())
  }
  if(source&&url==='/__dev_reload.js'){
   res.setHeader('Content-Type','text/javascript')
   return res.end(reloadScript)
  }
  const imageSource=' '+[ordersImages,...Object.values(executeBusinessAction?.origins()||{})].filter(Boolean).filter((value,i,list)=>list.indexOf(value)===i).join(' ')
  const scriptPolicy=createScriptPolicy({source,nonce,path:url})
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self';"+scriptPolicy+" connect-src 'self'"+imageSource+"; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:"+imageSource+"; frame-src 'self' blob:"+imageSource+"; form-action 'none'; object-src 'none'; frame-ancestors 'self'")
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin')
  if(config.production)res.setHeader('Strict-Transport-Security','max-age=31536000')
  if(source&&url==='/catalog.json'){
   res.setHeader('Content-Type','application/json')
   return res.end(JSON.stringify(catalog))
  }
  if(source&&['/features/settings/Settings.js','/features/settings/settings-tailwind.css'].includes(url)){
   const {settingsAssets}=await import('../scripts/settings-assets.mjs')
   const assets=await settingsAssets()
   const css=url.endsWith('.css')
   res.writeHead(200,{'Content-Type':css?'text/css':'text/javascript'})
   return res.end(css?assets.css:assets.js)
  }
  if(/^\/(purchase|orders|store)\//.test(url)){
   const actor=await auth.session(req,{assets:true})
   const module=url.split('/')[1]
   if(!actor||!visiblePages(catalog[module],module,actor).length)return res.writeHead(403).end()
   if(source){
    if(url==='/'+module+'/bridge.js'){
     return res.writeHead(302,{Location:'/bridge.js'}).end()
    }
    return modules.get(module).middlewares(req,res,()=>res.writeHead(404).end())
   }
  }
  if(['/check.html','/browser.js'].includes(url))throw Error()
  const publicPath=url==='/bridge.js'?'/layout/bridge.js':url
  const file=resolve(root,'.'+publicPath+(url.endsWith('/')?'index.html':''))
  if(!file.startsWith(root+sep))throw Error()
  const body=source&&(url==='/'||url==='/index.html')
   ?(await readFile(file,'utf8')).replace('</body>','<script src="/__dev_reload.js?revision='+currentRevision()+'" defer></script></body>')
   :await readFile(file)
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'})
  res.end(body)
 }catch(error){if(!res.headersSent)res.writeHead(error.status||404);res.end()}
})

export default app
if(process.env.VERCEL!=='1'){
const server=http.createServer(app)
const address='http://127.0.0.1:'+port
server.once('error',async error=>{
 if(error.code!=='EADDRINUSE')throw error
 if(source){
  console.error('Development port '+port+' is already in use.')
  process.exit(1)
 }
 try{
  const response=await fetch(address,{redirect:'error',signal:AbortSignal.timeout(2000)})
  if(response.ok && await response.text()===await readFile(resolve(root,'index.html'),'utf8')){
   console.log('Refrasynth Unified is already running. Open '+address)
   return
  }
 }catch{}
 console.error('Port '+port+' is busy. Could not verify Refrasynth Unified on this port.')
 process.exitCode=1
})
server.listen(port,config.host,()=>console.log(address))
}
