import test from 'node:test'
import assert from 'node:assert/strict'
import {createBusinessActions} from '../backend/database/business-actions.mjs'
import {purchaseAction} from '../backend/database/purchase-actions.mjs'
import {ordersAction,authorizeOrdersSheet} from '../backend/database/orders-actions.mjs'
import {authorizePurchase} from '../backend/database/business-permissions.mjs'
import {businessModule} from '../backend/database/business-runtime.mjs'
import catalog from '../backend/navigation/catalog.mjs'

// All credentials, records and transports below are fixtures. Never use the live .env.
const env={PURCHASE_SUPABASE_URL:'https://purchase-fixture.supabase.co',PURCHASE_SUPABASE_SECRET_KEY:'sb_secret_fixture',ORDERS_SUPABASE_URL:'https://orders-fixture.supabase.co',ORDERS_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',STORE_SUPABASE_URL:'https://store-fixture.supabase.co',STORE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture'}
const admin={id:'admin',admin:true,unified:true,businessDataAllowed:true,rights:{}}
const user=rights=>({id:'staff',unified:true,businessDataAllowed:true,rights})
const source=module=>({base:new URL(env[module.toUpperCase()+'_SUPABASE_URL']),key:'fixture',env})
test('document renewal sends JSON to Storage and does not reuse expired credentials',async()=>{
 let calls=0
 const execute=createBusinessActions(catalog,{environment:()=>env,fetcher:async(url,options)=>{
  calls++
  assert.equal(options.method,'POST')
  assert.equal(options.headers['content-type'],'application/json')
  assert.deepEqual(JSON.parse(options.body),{expiresIn:3600})
  assert.equal(url.pathname,'/storage/v1/object/sign/purchase-documents/firm/bill.pdf')
  assert.equal(url.search,'')
  return Response.json({signedURL:'/object/sign/purchase-documents/firm/bill.pdf?token=fresh'})
 }})
 const input={module:'purchase',page:'/material-receipt',method:'GET',path:'/api/workspace-document?'+new URLSearchParams({url:env.PURCHASE_SUPABASE_URL+'/storage/v1/object/sign/purchase-documents/firm/bill.pdf?token=expired'})}
 const result=await execute(admin,input)
 assert.equal(result.status,200)
 assert.match(Buffer.from(result.body,'base64').toString(),/token=fresh/)
 await assert.rejects(execute({...admin,businessDataAllowed:false},input),e=>e.status===403)
 await assert.rejects(execute(admin,{...input,path:input.path.replace('purchase-fixture.supabase.co','foreign.supabase.co')}),e=>e.status===400)
 assert.equal(calls,1)
})
function memoryClient(seed={}){
 const db=structuredClone(seed),writes=[]
 let next=1
 class Query{
  constructor(table){this.table=table;this.filters=[];this.operation='select';this.one=false;this.start=0;this.end=Infinity}
  select(){return this} eq(k,v){this.filters.push(row=>row[k]===v);return this} in(k,v){this.filters.push(row=>v.includes(row[k]));return this} order(){return this} limit(n){this.end=n;return this} range(a,b){this.start=a;this.end=b+1;return this} single(){this.one=true;return this} maybeSingle(){this.one=true;return this}
  insert(data){this.operation='insert';this.data=Array.isArray(data)?data:[data];return this} update(data){this.operation='update';this.data=data;return this} delete(){this.operation='delete';return this}
  // oxlint-disable-next-line unicorn/no-thenable -- Supabase builders are awaitable.
  then(resolve,reject){return Promise.resolve().then(()=>{
   const table=db[this.table]??=([])
   let rows=table.filter(row=>this.filters.every(f=>f(row)))
   if(this.operation!=='select')writes.push({table:this.table,method:this.operation,data:structuredClone(this.data)})
   if(this.operation==='insert'){rows=this.data.map(row=>({id:'row-'+next++,seq:next,...row}));table.push(...rows)}
   if(this.operation==='update')for(const row of rows)Object.assign(row,this.data)
   if(this.operation==='delete')db[this.table]=table.filter(row=>!rows.includes(row))
   rows=structuredClone(rows.slice(this.start,this.end))
   return {data:this.one?rows[0]||null:rows,error:null,count:table.length}
  }).then(resolve,reject)}
 }
 return {db,writes,from:table=>new Query(table)}
}

test('Purchase allowlist applies the existing page/tab write and approval grants',()=>{
 const input={module:'purchase',method:'POST',path:'/api/indents',page:'/indents',payload:{}}
 assert.throws(()=>authorizePurchase(catalog,user({'purchase/indents':['read']}),input),e=>e.status===403)
 authorizePurchase(catalog,user({'purchase/indents':['read','write'],'purchase/indents#form':['read','write']}),input)
 assert.throws(()=>authorizePurchase(catalog,user({'purchase/indents':['read','write'],'purchase/indents#history':['read','write'],'purchase/indents#form':['read']}),input),e=>e.status===403)
 for(const path of ['/api/users','/api/login','/api/accounts/x/workflow'])assert.throws(()=>authorizePurchase(catalog,admin,{...input,path}),e=>e.status>=400)
 assert.throws(()=>authorizePurchase(catalog,admin,{...input,page:'/fullkitting'}),e=>e.status===403)
})

test('Purchase Fullkitting dispatches the original handler against an in-memory client only',async()=>{
 const client=memoryClient({material_lifts:[{id:'lift-id',lift_number:'LIFT-1',firm_id:'firm-id'}],account_entries:[{id:'account-id',lift_id:'lift-id',current_stage:'completed'}]})
 const execute=createBusinessActions(catalog,{environment:()=>env,fetcher:()=>assert.fail('No real transport allowed'),purchase:(input,connection)=>purchaseAction(input,connection,{clientFactory:()=>client})})
 const result=await execute(admin,{module:'purchase',page:'/fullkitting',path:'/api/fullkitting/LIFT-1',method:'POST',payload:{fmsName:'Purchase',status:'Yes',fullkittingRemarks:'Fixture'}})
 assert.equal(result.status,201)
 assert.equal(client.db.fullkitting_records.length,1)
 assert.equal(client.db.fullkitting_records[0].lift_id,'lift-id')
 assert.deepEqual(client.writes.map(w=>w.table),['fullkitting_records'])
})

test('Purchase document loading preserves file selection and batches duplicate signing paths',async()=>{
 const client=memoryClient({
  material_lifts:[{id:'lift-id',lift_number:'LIFT-1',bill_image_path:'fallback.pdf'}],
  material_receipts:[{lift_id:'lift-id',weight_slip_copy_path:'receipt.pdf'}],
  account_entries:[{lift_id:'lift-id',bill_image_path:'account-documents/shared.pdf',weight_slip_copy_path:'account-documents/shared.pdf'}],
  purchase_mismatches:[],
 })
 const signed=[]
 client.storage={from:bucket=>({async createSignedUrls(paths,expiry){
  signed.push({bucket,paths,expiry});return {data:paths.map(path=>({path,signedUrl:`signed:${path}`}))}
 }})}
 const result=await purchaseAction({method:'GET',path:'/api/purchase-returns/lifts/LIFT-1/documents'},source('purchase'),{clientFactory:()=>client})
 assert.equal(result.status,200)
 assert.deepEqual(JSON.parse(result.body),{billImage:'signed:shared.pdf',weightSlip:'signed:shared.pdf',mismatchRemark:''})
 assert.deepEqual(signed,[{bucket:'account-documents',paths:['shared.pdf'],expiry:3600}])
 assert.equal(client.writes.length,0)
})

test('gateway rejects preview, legacy, missing access, cross-system and unknown Purchase routes before mutation',async()=>{
 let writes=0
 const execute=createBusinessActions(catalog,{environment:()=>env,fetcher:()=>assert.fail('No transport expected'),purchase:async()=>{writes++;return {status:200}}})
 const input={module:'purchase',page:'/indents',method:'POST',path:'/api/indents',payload:{}}
 for(const actor of [undefined,{...admin,unified:false},{...admin,uiPreview:true},{...admin,businessDataAllowed:false},user({})])await assert.rejects(()=>execute(actor,input))
 for(const path of ['/api/users','/api/../users','//external.invalid/api','/api/login'])await assert.rejects(()=>execute(admin,{...input,path}))
 assert.equal(writes,0)
 const actor=user({'purchase/indents':['read','write'],'purchase/indents#form':['read','write']})
 await execute(actor,input)
 assert.equal(writes,1)
})

test('Store writes use only configured credentials, preserve response headers and reject unbounded or unrelated mutations',async()=>{
 const calls=[]
 const fetcher=async(url,options)=>{calls.push({url:new URL(url),...options});return Response.json([{id:1}],{status:201,headers:{'Content-Range':'0-0/1'}})}
 const execute=createBusinessActions(catalog,{environment:()=>env,fetcher})
 const input={module:'store',page:'/inventory',method:'POST',path:'/rest/v1/inventory?select=*',headers:{authorization:'Bearer hostile',apikey:'hostile'},payload:{item_name:'Fixture',uom:'Nos',min_qty_req:1}}
 const actor=user({'store/inventory':['read','write']})
 const result=await execute(actor,input)
 assert.equal(result.status,201);assert.equal(result.headers['content-range'],'0-0/1')
 assert.equal(calls[0].headers.apikey,'sb_publishable_fixture');assert.equal(calls[0].headers.authorization,undefined)
 assert.equal(calls[0].url.origin,'https://store-fixture.supabase.co')
 await assert.rejects(()=>execute(actor,{...input,path:'/rest/v1/user'}))
 await assert.rejects(()=>execute(actor,{...input,method:'PATCH',path:'/rest/v1/inventory'}))
 await assert.rejects(()=>execute(actor,{...input,payload:{is_super_admin:true}}))
 await assert.rejects(()=>execute(user({'store/inventory':['read']}),input))
 assert.equal(calls.length,1)
})

test('Store tab authorization comes from the saved workflow stage, not a caller-provided tab',async()=>{
 const calls=[]
 const fetcher=async(url,options)=>{calls.push(options.method);return Response.json(options.method==='GET'?[{id:7,actual1:'2026-01-01T00:00:00Z'}]:[{id:7}])}
 const execute=createBusinessActions(catalog,{environment:()=>env,fetcher})
 const actor=user({'store/approve-indent':['read','write'],'store/approve-indent#pending':['read','write'],'store/approve-indent#history':['read']})
 const input={module:'store',page:'/approve-indent',path:'/rest/v1/indent?id=eq.7',method:'PATCH',tab:'pending',payload:{approved_quantity:4}}
 await assert.rejects(()=>execute(actor,input),e=>e.status===403)
 assert.deepEqual(calls,['GET'])
 actor.rights['store/approve-indent#history']=['read','write']
 await execute(actor,input)
 assert.deepEqual(calls,['GET','GET','PATCH'])
})

test('Orders reuses the original header/column translation and blocks unrelated stage fields',async()=>{
 const client=memoryClient({orders:[{id:'order-id',seq:1,do_number:'DO-1',quantity:10,check_po_at:null,extra:{}}]})
 const {createOrdersSheetAdapter}=await businessModule('../../frontend/src/features/order-to-collection/src/services/supabaseSheets.js')
 const actor=user({'orders/check-po':['read','write']})
 const input={module:'orders',page:'/check-po'}
 const adapter=createOrdersSheetAdapter(client,change=>authorizeOrdersSheet(catalog,actor,input,change,client))
 const result=await adapter.sheetRequest({action:'update',sheetName:'FMS',rowIndex:7,rowDataObj:JSON.stringify({'Actual 1':'2026-01-01T10:00:00Z','Status 1':'Done'})})
 assert.equal(result.success,true)
 assert.equal(client.db.orders[0].check_po_at,'2026-01-01T10:00:00Z')
 assert.equal(client.db.orders[0].extra.status1,'Done')
 const blocked=await adapter.sheetRequest({action:'update',sheetName:'FMS',rowIndex:7,rowDataObj:JSON.stringify({'Actual 2':'2026-01-01T10:00:00Z'})})
 assert.equal(blocked.success,false);assert.equal(client.writes.length,1)
})

test('Orders Master Data changes preserve tab permissions and use optimistic concurrency',async()=>{
 const client=memoryClient({master_sheet:[{id:'master-id',updated_at:'old',data:[['Party Names','Product Name'],['Party A','Item A']]}]})
 const actor=user({'orders/master-data':['read','write'],'orders/master-data#parties':['read','write'],'orders/master-data#lists':['read']})
 const input={page:'/master-data',method:'POST',path:'/api/workspace-master',payload:{matrix:[['Party Names','Product Name'],['Party B','Item A']]}}
 const result=await ordersAction(catalog,actor,input,source('orders'),{clientFactory:()=>client})
 assert.equal(result.status,200)
 await assert.rejects(()=>ordersAction(catalog,actor,{...input,payload:{matrix:[['Party Names','Product Name'],['Party B','Item B']]}},source('orders'),{clientFactory:()=>client}),e=>e.status===403)
 assert.equal(client.writes.length,1)
})

test('Orders batches authorize every row and preserve stop-on-error partial saves',async()=>{
 const client=memoryClient({orders:[{id:'order-id',seq:1,check_po_at:null,extra:{}}]})
 const actor=user({'orders/check-po':['read','write']})
 const input={page:'/check-po',method:'POST',path:'/api/workspace-sheet-batch',payload:{stopOnError:true,requests:[
  {action:'update',sheetName:'FMS',rowIndex:7,rowDataObj:{'Status 1':'Done'}},
  {action:'update',sheetName:'FMS',rowIndex:7,rowDataObj:{'Actual 2':'2026-01-01T10:00:00Z'}},
  {action:'update',sheetName:'FMS',rowIndex:7,rowDataObj:{'Remark 1':'must not run'}},
 ]}}
 const response=await ordersAction(catalog,actor,input,source('orders'),{clientFactory:()=>client})
 assert.equal(response.status,200)
 const result=JSON.parse(response.body)
 assert.deepEqual(result.results.map(row=>row.success),[true,false])
 assert.equal(result.results[1].status,403)
 assert.equal(client.writes.length,1)
 assert.equal(client.db.orders[0].extra.status1,'Done')
})

test('independent Orders batch updates continue after a denied row without merging fields',async()=>{
 const client=memoryClient({orders:[{id:'order-id',seq:1,check_po_at:null,extra:{existing:'kept'}}]})
 const actor=user({'orders/check-po':['read','write']})
 const input={page:'/check-po',method:'POST',path:'/api/workspace-sheet-batch',payload:{stopOnError:false,requests:[
  {action:'update',sheetName:'FMS',rowIndex:7,rowDataObj:{'Actual 2':'2026-01-01T10:00:00Z'}},
  {action:'update',sheetName:'FMS',rowIndex:7,rowDataObj:{'Status 1':'Done'}},
  {action:'update',sheetName:'FMS',rowIndex:7,rowDataObj:{'Remark 1':'reviewed'}},
 ]}}
 const response=await ordersAction(catalog,actor,input,source('orders'),{clientFactory:()=>client})
 assert.deepEqual(JSON.parse(response.body).results.map(row=>row.success),[false,true,true])
 assert.equal(client.writes.length,2)
 assert.deepEqual(client.db.orders[0].extra,{existing:'kept',status1:'Done'})
 assert.equal(client.db.orders[0].check_po_remark,'reviewed')
})

test('Orders batch link prefetch replaces repeated foreign-key lookups and stays request scoped',async t=>{
 t.mock.method(console,'error',()=>{})
 const client=memoryClient({orders:[{id:'order-id',do_number:'DO-1'}]})
 const queries=[];const from=client.from
 client.from=table=>{queries.push(table);return from(table)}
 const actor=user({'orders/dispatch-planning':['read','write'],'orders/dispatch-planning#Pending':['read','write']})
 const requests=[1,2,3].map(n=>({action:'insert',sheetName:'Dispatch',rowDataObj:{'D Number':`D-${n}`,'Delivery Order No.':'DO-1','Qty To Be Dispatched':1}}))
 const input={page:'/dispatch-planning',method:'POST',path:'/api/workspace-sheet-batch',payload:{stopOnError:true,requests}}
 const response=await ordersAction(catalog,actor,input,source('orders'),{clientFactory:()=>client})
 assert.ok(JSON.parse(response.body).results.every(row=>row.success),response.body)
 assert.equal(queries.filter(table=>table==='orders').length,1)
 assert.equal(client.db.dispatches.length,3)
 client.db.orders[0].do_number='changed'
 const next=await ordersAction(catalog,actor,{...input,payload:{stopOnError:true,requests:[requests[0]]}},source('orders'),{clientFactory:()=>client})
 assert.equal(JSON.parse(next.body).results[0].success,false)
 assert.equal(client.db.dispatches.length,3)
})

test('malformed or oversized Orders batches never execute writes',async()=>{
 const client=memoryClient()
 const input={page:'/check-po',method:'POST',path:'/api/workspace-sheet-batch'}
 for(const payload of [{requests:[],stopOnError:true},{requests:Array(51).fill({action:'update'}),stopOnError:false},{requests:[{action:'read'}],stopOnError:true},{requests:[{action:'update'}]}]){
  await assert.rejects(()=>ordersAction(catalog,admin,{...input,payload},source('orders'),{clientFactory:()=>client}),error=>error.status===400)
 }
 assert.equal(client.writes.length,0)
})

test('file proxy permits the configured bucket and rejects cross-bucket or traversal uploads',async()=>{
 const calls=[]
 const execute=createBusinessActions(catalog,{environment:()=>env,fetcher:async(url,options)=>{calls.push({url,options});return Response.json({Key:'images/fixture.png'})}})
 const actor=user({'store/create-indent':['read','write'],'store/create-indent#pending':['read','write']})
 const input={module:'store',page:'/create-indent',path:'/storage/v1/object/images/fixture.png',method:'POST',encoding:'base64',body:Buffer.from('fixture').toString('base64'),headers:{'content-type':'image/png'}}
 assert.equal((await execute(actor,input)).status,200)
 await assert.rejects(()=>execute(actor,{...input,path:'/storage/v1/object/private/fixture.png'}))
 await assert.rejects(()=>execute(actor,{...input,path:'/storage/v1/object/images/%2e%2e/fixture.png'}))
 assert.equal(calls.length,1)
})

test('Store receipt and HOD workflow side effects keep their original permission boundary',async()=>{
 const calls=[]
 const execute=createBusinessActions(catalog,{environment:()=>env,fetcher:async(url,options)=>{calls.push(options.method);return Response.json(options.method==='GET'?[{id:1,actual6:null,hod_actual:null}]:[{id:1}],{status:200})}})
 const actor=user({'store/store-in':['read','approve'],'store/store-in#pending':['read','approve']})
 const input={module:'store',page:'/store-in',method:'PATCH',path:'/rest/v1/store_in?id=eq.1',payload:{actual6:'2026-01-01',receiving_status:'Received',remark:'',planned7:null,hod_planned:'2026-01-01',hod_status:'Pending',hod_actual:null}}
 assert.equal((await execute(actor,input)).status,200)
 await assert.rejects(()=>execute(actor,{...input,payload:{...input.payload,hod_status:'Approved',hod_actual:'2026-01-01'}}),e=>e.status===403)
 const hod=user({'store/hod-store-check':['read','approve'],'store/hod-store-check#pending':['read','approve']})
 const sideEffect={module:'store',page:'/hod-store-check',method:'POST',path:'/rest/v1/tally_entry',payload:{lift_number:'L1',bill_no:'Fixture',planned1:'2026-01-01'}}
 assert.equal((await execute(hod,sideEffect)).status,200)
 await assert.rejects(()=>execute(hod,{...sideEffect,payload:{...sideEffect.payload,status5:'Done'}}),e=>e.status===403)
})
