import {createClient} from '@supabase/supabase-js'
import {businessModule,jsonResult,upstreamResult} from './business-runtime.mjs'
import {businessPage,requireAction,reject} from './business-permissions.mjs'

const orderFields='created_at do_number party_po_no party_po_date party_names product_name quantity rate_of_material type_of_transporting upload_so_url is_through_agent order_received_from type_of_measurement contact_person_name contact_person_whatsapp alumina_pct iron_pct type_of_pi lead_time_final_payment type_of_application customer_category free_replacement_foc gst_number address firm_name total_po_basic_value payment_to_be_taken advance basic retention_payment retention_percentage lead_time_retention specific_concern reference_no adjusted_amount total_po_value sales_person_name tc_required'
const rules={
 '/orders':{table:'orders',cols:orderFields,bag:'',stage:null},
 '/check-po':{table:'orders',cols:'check_po_at check_po_remark',bag:'expecteddeliverydate status1 remark1',stage:'check_po_at'},
 '/received-accounts':{table:'orders',cols:'received_accounts_at',bag:'remark2 status2',stage:'received_accounts_at'},
 '/check-for-delivery':{table:'orders',cols:'check_for_delivery_at in_stock_or_not',bag:'remark3 status3 selfordernoindentno ordernumberoftheproduction qtytransfered batchnumberinremarks gp',stage:'check_for_delivery_at'},
 '/dispatch-planning':{table:'dispatches',cols:'created_at d_number order_id qty_to_be_dispatched type_of_transporting date_of_dispatch address tc_required',bag:'lgstno',insert:true},
 '/arrange-logistics':{table:'shipments',cols:'created_at dispatch_id lgst_no transporter_name truck_no vehicle_no_plate_image_url driver_mobile_no bilty_no actual_truck_qty type_of_rate transport_rate_per_mt fixed_amount logistics_arranged_at',bag:'',insert:true},
 '/load-material':{table:'shipments',cols:'logistics_arranged_at load_image_1_url load_image_2_url',bag:'',stage:'logistics_arranged_at'},
 '/weighment-entry':{table:'shipments',cols:'weighment_done_at weighment_image_1_url weighment_image_2_url weighment_image_3_url',bag:'',stage:'weighment_done_at'},
 '/make-invoice':{table:'shipments',cols:'invoice_done_at bill_no bill_copy_url',bag:'',stage:'invoice_done_at'},
 '/sales-form-3':{table:'shipments',cols:'sales_form3_done_at sales_form3_status',bag:'',stage:'sales_form3_done_at'},
 '/entry-in-bilty':{table:'shipments',cols:'bilty_entry_done_at bilty_entry_no bilty_entry_copy_url',bag:'',stage:'bilty_entry_done_at'},
 '/make-send-test-certificate':{table:'shipments',cols:'test_certificate_sent_at tc_copy_url',bag:'',stage:'test_certificate_sent_at'},
 '/party-get-report':{table:'shipments',cols:'party_report_received_at received_date received_copy_image_url grn_number',bag:'',stage:'party_report_received_at'},
 '/full-kitting':{table:'shipments',cols:'full_kitting_done_at kitting_status',bag:'',stage:'full_kitting_done_at'},
 '/order-cancel':{table:'order_cancellations',cols:'created_at order_id cancel_no qty reason approved_at status',bag:'',stage:'approved_at',insert:true},
 '/material-return':{table:'material_returns',cols:'created_at order_id return_no qty rate_of_material bill_no bill_copy_url transport_payment party_debit_note_copy_url reason logistics_arranged_at transporter_name bilty_no vehicle_no type_of_rate material_received_at qty_of_return_material condition_of_material photo_of_return_material_url issue_note_at credit_note_copy_url credit_note_no sent_to_party_at status',bag:'',stage:'sent_to_party_at',insert:true},
}
async function orderTab(client,row){
 if(!row)return 'Pending'
 const [dispatch,cancel]=await Promise.all([client.from('dispatches').select('qty_to_be_dispatched').eq('order_id',row.id),client.from('order_cancellations').select('qty').eq('order_id',row.id)])
 if(dispatch.error||cancel.error)reject('Could not validate the current order stage.',503)
 const used=[...(dispatch.data||[]).map(r=>r.qty_to_be_dispatched),...(cancel.data||[]).map(r=>r.qty)].reduce((sum,n)=>sum+Number(n||0),0)
 return Number(row.quantity||0)-used>1e-9?'Pending':'Complete'
}
export async function authorizeOrdersSheet(catalog,actor,input,change,client){
 const {table,action,cols,bag,target}=change
 const rule=rules[input.page]
 businessPage(catalog,actor,'orders',input.page)
 if(table==='full_kitting'&&input.page==='/full-kitting'&&action==='insert'){
  requireAction(catalog,actor,'orders',input.page,'write',['Pending']);return
 }
 if(!rule||rule.table!==table||!['insert','update','delete'].includes(action))reject('This Orders operation is not available on this page.')
 if(action==='insert'&&!rule.insert&&input.page!=='/orders')reject('Use the preceding workflow page to create this record.')
 if(action==='delete'&&input.page!=='/orders')reject('Deletion is not available on this workflow page.')
 const columns=new Set(rule.cols.split(' ')),extras=new Set(rule.bag.split(' '))
 if(Object.keys(cols).some(k=>!columns.has(k))||Object.keys(bag).some(k=>!extras.has(k)))reject('This workflow cannot change those order fields.')
 let tab=target&&rule.stage&&target[rule.stage]?'History':'Pending'
 if(input.page==='/orders')tab=await orderTab(client,target)
 const page=catalog.orders.find(p=>p.path===input.page)
 const needed=action==='delete'?'delete':'write'
 requireAction(catalog,actor,'orders',input.page,needed,page.tabs?.length?[tab]:[])
}

export async function ordersAction(catalog,actor,input,source,{clientFactory=createClient}={}){
 const client=clientFactory(source.base.origin,source.key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(url,init)=>{const u=new URL(url);return source.request(u.pathname+u.search,init)}}})
 if(['/api/workspace-sheet','/api/workspace-sheet-batch'].includes(input.path)&&input.method==='POST'){
  const payload=input.payload
  const batch=input.path==='/api/workspace-sheet-batch'
  const requests=batch?payload?.requests:[payload]
  if(!Array.isArray(requests)||!requests.length||requests.length>50||requests.some(item=>!item||!['insert','update','delete'].includes(item.action)))reject('Unknown Orders action.',400)
  if(batch&&typeof payload.stopOnError!=='boolean')reject('Invalid Orders batch.',400)
  if(!rules[input.page])reject('This page cannot change Orders records.')
  const {createOrdersSheetAdapter}=await businessModule('../../frontend/src/features/order-to-collection/src/services/supabaseSheets.js')
  const adapter=createOrdersSheetAdapter(client,change=>authorizeOrdersSheet(catalog,actor,input,change,client))
  if(batch){
   await adapter.prepareBatch(requests)
   const results=[]
   // Preserve per-row authorization, ordering and the existing partial-save contract.
   for(const item of requests){
    const result=await adapter.sheetRequest(item)
    results.push(result)
    if(!result.success&&payload.stopOnError)break
   }
   // A successful envelope also invalidates caches after any partially saved batch.
   return jsonResult({success:true,results})
  }
  const result=await adapter.sheetRequest(payload)
  return jsonResult(result,result.success?200:result.status>=400&&result.status<=599?result.status:400)
 }
 if(input.path==='/api/workspace-master'&&input.method==='POST'){
  if(input.page!=='/master-data')reject()
  const matrix=input.payload?.matrix
  if(!Array.isArray(matrix)||matrix.length>10000||!matrix.every(row=>Array.isArray(row)&&row.length<=100))reject('Invalid master data.',400)
  const current=await client.from('master_sheet').select('id,data,updated_at').order('updated_at',{ascending:false}).limit(1)
  if(current.error)reject('Could not load current Master Data.',503)
  const row=current.data?.[0],old=row?.data||[],tabs=new Set()
  if(JSON.stringify(matrix[0])!==JSON.stringify(old[0])){tabs.add('parties');tabs.add('lists')}
  else for(let r=1;r<Math.max(old.length,matrix.length);r++)for(let c=0;c<(matrix[0]?.length||0);c++)if(String(old[r]?.[c]??'')!==String(matrix[r]?.[c]??''))tabs.add(/party|gst|address|customer/i.test(String(matrix[0][c]))?'parties':'lists')
  requireAction(catalog,actor,'orders',input.page,'write',[...tabs])
  const data={data:matrix,updated_at:new Date().toISOString()}
  const result=row?await client.from('master_sheet').update(data).eq('id',row.id).eq('updated_at',row.updated_at).select('id'):await client.from('master_sheet').insert(data).select('id')
  if(result.error)reject('Master Data could not be saved.',502)
  if(!result.data?.length)reject('Master Data changed. Refresh before saving again.',409)
  return jsonResult({success:true})
 }
 const path=new URL(input.path,source.base)
 if(input.page==='/mis-reporting'&&path.pathname==='/rest/v1/tat_config'&&input.method==='PATCH'){
  requireAction(catalog,actor,'orders',input.page,'write',['tat'])
  if(Object.keys(input.payload||{}).some(k=>!['offset_value','offset_unit','updated_at'].includes(k))||!/^eq\.[a-z_]+$/.test(path.searchParams.get('stage_key')||''))reject('Invalid TAT stage update.',400)
  const {offset_value:value,offset_unit:unit}=input.payload
  if(!Number.isFinite(value)||value<0||!['minutes','hours','days'].includes(unit))reject('Invalid TAT offset.',400)
  return upstreamResult(await source.request(path.pathname+path.search,{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify(input.payload)}))
 }
 if(input.page==='/mis-reporting'&&/^\/rest\/v1\/rpc\/tat_apply_offset(?:_more)?$/.test(path.pathname)&&input.method==='POST'){
  requireAction(catalog,actor,'orders',input.page,'write',['tat'])
  if(typeof input.payload?.p_stage_key!=='string'||!/^[a-z_]+$/.test(input.payload.p_stage_key)||Object.keys(input.payload).length!==1)reject('Invalid TAT stage.',400)
  return upstreamResult(await source.request(path.pathname,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input.payload)}))
 }
 reject('Unknown Orders operation.',404)
}
