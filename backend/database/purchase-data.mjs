import {existsSync,readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'
import {createClient} from '@supabase/supabase-js'
import {businessModule} from './business-runtime.mjs'

const envFile=new URL('../../.env',import.meta.url)
let reader
let pending
export function clearPurchaseReadCache(){pending=undefined}

// The Purchase client hydrates once. Return the datasets needed by its permitted
// pages, including their shared workflow dependencies, rather than every page.
export function filterPurchaseData(snapshot,pages){
 const datasets={
  '/indents':['INDENT'], '/approvals':['INDENT','MGMT1'],
  '/pos':['INDENT','MGMT1','PO'], '/po-history':['INDENT','PO','DELIVERY','Order Cancel'],
  '/deliveries':['INDENT','PO','DELIVERY'], '/lab-testing':['INDENT','PO','DELIVERY','LAB TESTING'],
  '/bilty':['INDENT','PO','DELIVERY','BILTY RECEIVED'],
  '/material-receipt':['INDENT','PO','DELIVERY','LAB TESTING','BILTY RECEIVED','MATERIAL RECEIPT'],
  '/mismatch':['INDENT','PO','DELIVERY','MISMATCH','MATERIAL RECEIPT'],
  '/accounts-tally':['INDENT','PO','DELIVERY','MATERIAL RECEIPT','ACCOUNTS','TALLY','MISMATCH'],
  '/fullkitting':['INDENT','PO','DELIVERY'], '/purchase-return':['INDENT','PO','DELIVERY','MATERIAL RECEIPT'],
  '/purchase-return-approval':['INDENT','PO','DELIVERY','MATERIAL RECEIPT'], '/debit-note':['INDENT','PO','DELIVERY'],
 }
 const paths=new Set(pages.map(p=>p.path))
 const keys=new Set(paths.has('/')?Object.keys(snapshot.data||{}):pages.flatMap(p=>datasets[p.path]||[]))
 const permits=(...list)=>paths.has('/')||list.some(path=>paths.has(path))
 return {...snapshot,data:Object.fromEntries(Object.entries(snapshot.data||{}).filter(([key])=>key!=='Manage Users'&&keys.has(key))),purchaseReturns:permits('/purchase-return','/purchase-return-approval','/debit-note')?snapshot.purchaseReturns:[],debitNotes:permits('/debit-note','/purchase-return')?snapshot.debitNotes:[],fullkitting:permits('/fullkitting')?snapshot.fullkitting:[]}
}

export async function readPurchaseData(){
 const env=existsSync(envFile)?parseEnv(readFileSync(envFile,'utf8')):{}
 const url=process.env.PURCHASE_SUPABASE_URL??env.PURCHASE_SUPABASE_URL
 const key=process.env.PURCHASE_SUPABASE_SECRET_KEY??env.PURCHASE_SUPABASE_SECRET_KEY
 if(!url||!key)return null
 const base=new URL(url)
 if(base.protocol!=='https:'||!/^[a-z0-9-]+\.supabase\.co$/.test(base.host)||base.username||base.password)throw Error('Invalid Purchase Supabase URL')
 reader??=businessModule('../modules/purchase/server/supabaseRoutes.ts').catch(error=>{reader=undefined;throw error})
 const {loadSnapshot}=await reader
 const client=createClient(base.origin,key,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}})
 if(!pending){
  const request=loadSnapshot(client,false).then(snapshot=>{
   // Workspace preview needs business records, never the source user directory.
   delete snapshot.data['Manage Users']
   return snapshot
  }).finally(()=>{if(pending===request)pending=undefined})
  pending=request
 }
 return pending
}
