import {businessPage,requireAction,requireAnyAction,reject} from './business-permissions.mjs'
import {businessModule,upstreamResult} from './business-runtime.mjs'

const vendorFields=['vendor_name','select_rate_type','rate','with_tax_or_not','tax_value','payment_term','advance_percent','whatsapp_number','email_id','quotation_no','quotation_date','delivery_time','make','transport_type'].flatMap(k=>[1,2,3].map(n=>k+n)).join(' ')
const receiptFields='actual6 receiving_status received_quantity photo_of_product damage_order quantity_as_per_bill remark location bill_received2 bill_status bill_no bill_remark bill_amount photo_of_bill hod_planned hod_status hod_actual'
// Whitelist the tables/columns each existing screen actually mutates.
const rules={
 '/master':{master:{methods:['POST','PATCH','DELETE'],fields:'item_name uom department group_name category area_of_use where vendor_name firm_name company_name'}},
 '/inventory':{inventory:{methods:['POST','PATCH'],fields:'item_name uom min_qty_req'}},
 '/store-issue':{issue:{methods:['POST'],fields:'*'}},
 '/Issue-data':{issue:{methods:['PATCH'],fields:'actual1 status given_qty',stage:'actual1'}},
 '/create-indent':{indent:{methods:['POST'],fields:'timestamp planned1 indent_number indenter_name category area_of_use group_name department product_name quantity min_stock_qty uom firm_name specifications indent_status expected_req_date attachment firm_name_match status',insertTab:'pending'}},
 '/approve-indent':{indent:{methods:['PATCH'],fields:'actual1 vendor_type approved_quantity planned2 specifications uom indent_approved_by approved_date indent_status',stage:'actual1',approve:true}},
 '/vendor-rate-update':{indent:{methods:['PATCH'],fields:'actual2 planned3 po_requred vendor_type approved_quantity uom vendor_name negotiated_rate '+vendorFields,stage:'actual2'}},
 '/technical-approval':{indent:{methods:['PATCH'],fields:'actual3 planned4 vendor1_rank vendor2_rank vendor3_rank comparative_analysis attachment3',stage:'actual3',approve:true}},
 '/management-approval':{indent:{methods:['PATCH'],fields:'po_requred approved_vendor_name approved_rate approved_payment_term approved_advance_percent with_tax_or_not4 tax_value4 approved_quotation_no approved_quotation_date vendor_rate',stage:'approved_vendor_name',approve:true}},
 '/pending-poss':{indent:{methods:['PATCH'],fields:'po_requred',stage:'actual4'}},
 '/create-po':{po_master:{methods:['POST','PATCH'],fields:'*',insertTab:'create',updateTab:'revise'},indent:{methods:['PATCH'],fields:'actual4 planned5 delivery_date po_number po_copy',updateTab:'create'}},
 '/get-lift':{store_in:{methods:['POST','PATCH'],fields:'*',stage:'actual6',insertTab:'pending'},indent:{methods:['PATCH'],fields:'actual5 cancel_qty lifting_status',updateTab:'pending'}},
 '/store-in':{store_in:{methods:['PATCH'],fields:receiptFields+' actual7 status bill_copy_attached send_debit_note reason planned7 price_as_per_po_check',stage:'actual6',approve:true}},
 '/hod-store-check':{store_in:{methods:['PATCH'],fields:'hod_actual hod_status hod_remark transportation_include transporter_name vehicle_no driver_name driver_mobile_no amount planned7',stage:'hod_actual',approve:true},payments:{methods:['POST'],fields:'*',insertTab:'pending',approve:true},fullkitting:{methods:['POST'],fields:'*',insertTab:'pending',approve:true},tally_entry:{methods:['POST'],fields:'*',insertTab:'pending',approve:true}},
 '/Full-Kiting':{fullkitting:{methods:['POST','PATCH'],fields:'*',stage:'actual',insertTab:'pending'},payments:{methods:['POST'],fields:'*',insertTab:'pending'}},
 '/Payment-Status':{payments:{methods:['POST'],fields:'*'}},
 '/Make-Payment':{payments:{methods:['PATCH'],fields:'actual status status1 payment_done',stage:'payment_done'},payment_history:{methods:['POST'],fields:'*',insertTab:'pending'}},
 '/Quality-Check-In-Received-Item':{store_in:{methods:['PATCH'],fields:'actual8 status_purchaser',stage:'actual8',approve:true}},
 '/Send-Debit-Note':{store_in:{methods:['PATCH'],fields:'actual9 debit_note_copy debit_note_number actual10 status',stage:'actual9'},tally_entry:{methods:['POST'],fields:'*',insertTab:'pending'}},
 '/Bill-Not-Received':{store_in:{methods:['PATCH'],fields:'actual11 bill_status bill_status_new bill_image_status'}},
 '/audit-data':{tally_entry:{methods:['POST','PATCH'],fields:'*',audit:true}},
}
const present=value=>value!==null&&value!==undefined&&value!==''&&value!==false
const plain=value=>value&&typeof value==='object'&&!Array.isArray(value)
export function storeRule(page,table,method){
 const rule=rules[page]?.[table]
 if(!rule?.methods.includes(method))reject('This Store operation is not available on this page.')
 return rule
}
function validateFields(rule,input,payload){
 const rows=Array.isArray(payload)?payload:[payload]
 if(input.method==='DELETE')return
 if(!rows.length||rows.length>500||rows.some(row=>!plain(row)))reject('Invalid business record.',400)
 const fields=new Set(rule.fields.split(' '))
 if(rule.fields!=='*'&&rows.some(row=>Object.keys(row).some(key=>!fields.has(key))))reject('This page cannot change those record fields.')
 if(input.page==='/get-lift'){
  const allowed=new Set(('timestamp indent_no bill_no vendor_name product_name qty lead_time_to_lift_material discount_amount type_of_bill bill_amount payment_type advance_amount_if_any photo_of_bill transportation_include transporter_name amount bill_status received_quantity quantity_as_per_bill po_number vehicle_no driver_name driver_mobile_no bill_remark firm_name_match rate indent_qty planned6 actual6 send_debit_note receiving_status photo_of_product damage_order bill_received2 location remark planned7 actual7 status reason planned9 actual9 debit_note_copy debit_note_number planned11 actual11 bill_status_new bill_image_status '+receiptFields).split(' '))
  if(rows.some(row=>Object.keys(row).some(key=>!allowed.has(key))))reject('Invalid lifting or receipt fields.')
  if(input.method==='POST'&&rows.some(row=>['actual7','actual8','actual9','actual10','actual11'].some(k=>present(row[k]))))reject('Later workflow stages cannot be completed while creating a lift.')
  if(input.method==='PATCH'&&rows.some(row=>['actual7','actual8','actual9','actual10','actual11'].some(k=>Object.hasOwn(row,k))))reject('Use the matching workflow page to complete later stages.')
 }
 if(input.method==='POST'&&input.table==='payments'&&rows.some(row=>present(row.actual)||row.payment_done===true))reject('Use Make Payment to complete a payment.')
 if(input.method==='POST'&&input.table==='issue'&&rows.some(row=>present(row.actual1)||Number(row.given_qty)>0))reject('Use Issue Data to complete an issue.')
 if(input.method==='POST'&&input.table==='tally_entry'&&rows.some(row=>[1,2,3,4,5].some(n=>present(row['actual'+n])||present(row['status'+n]))))reject('New audit entries must begin at the first audit stage.')
 if(input.page==='/store-in'&&rows.some(row=>Object.hasOwn(row,'hod_actual')&&!(row.receiving_status==='Received'&&row.hod_status==='Pending'&&row.hod_actual===null||row.receiving_status==='Not Received'&&row.hod_status==='Rejected'&&row.hod_actual===row.actual6)))reject('HOD approval must be completed from its own workflow page.')
 if(input.page==='/get-lift'&&rows.some(row=>Object.hasOwn(row,'hod_status')&&!['Pending',null,''].includes(row.hod_status)))reject('HOD approval must be completed from its own workflow page.')
}
export async function storeAction(catalog,actor,input,source){
 const url=new URL(input.path,source.base),table=url.pathname.slice('/rest/v1/'.length)
 if(!/^[a-z_0-9]+$/.test(table))reject('Invalid Store table.',400)
 input={...input,table}
 const rule=storeRule(input.page,table,input.method)
 businessPage(catalog,actor,'store',input.page)
 if(input.method==='DELETE')requireAction(catalog,actor,'store',input.page,'delete')
 else requireAnyAction(catalog,actor,'store',input.page)
 validateFields(rule,input,input.payload)
 const params=new URLSearchParams(url.search)
 if(params.getAll('select').some(value=>!/^[a-z0-9_*,\s"]*$/i.test(value)))reject('Embedded table access is not allowed.')
 if(String(input.headers?.prefer||'').includes('resolution='))reject('Upsert is not available for workflow records.')
 let rows=[]
 let poTab
 if(input.page==='/create-po'&&table==='po_master'&&input.method==='POST'){
  const items=Array.isArray(input.payload)?input.payload:[input.payload]
  const codes=[...new Set(items.map(row=>row.internal_code))]
  if(codes.some(code=>typeof code!=='string'||!code.trim()||code.length>100))reject('A purchase order must reference existing indents.',400)
  const query=new URLSearchParams({select:'id,indent_number,actual4',indent_number:'in.('+codes.map(code=>'"'+code.replaceAll('\\','\\\\').replaceAll('"','\\"')+'"').join(',')+')',limit:'1000'})
  const response=await source.request('/rest/v1/indent?'+query,{method:'GET',headers:{accept:'application/json'}})
  if(!response.ok)return upstreamResult(response)
  const indents=await response.json()
  if(!Array.isArray(indents)||codes.some(code=>!indents.some(row=>row.indent_number===code)))reject('Referenced indent was not found.',409)
  poTab=indents.some(row=>present(row.actual4))?'revise':'create'
 }
 if(['PATCH','DELETE'].includes(input.method)){
  const bounded=[...params].some(([key,value])=>['id','indent_number','indent_no','po_number','unique_no','issue_number','item_name','lift_number'].includes(key)&&/^(eq\.(?!undefined$|null$).+|in\.\(.+\))$/.test(value))
  if(!bounded)reject('Select specific records before updating or deleting.',400)
  const query=new URLSearchParams(params);query.set('select','*');query.set('limit','1000');query.delete('offset')
  const response=await source.request('/rest/v1/'+table+'?'+query,{method:'GET',headers:{accept:'application/json'}})
  if(!response.ok)return upstreamResult(response)
  rows=await response.json()
  if(!Array.isArray(rows)||!rows.length)reject('Record changed or was not found. Refresh and try again.',409)
  if(rows.length>=1000)reject('Select fewer records before saving.',400)
 }
 const action=input.method==='DELETE'?'delete':'write'
 const candidates=rows.length?rows:[null]
 for(const row of candidates){
  let tab=input.method==='POST'?rule.insertTab:rule.updateTab
  if(poTab)tab=poTab
  if(rule.stage&&row)tab=present(row[rule.stage])?'history':'pending'
  if(input.page==='/hod-store-check'&&table==='store_in'&&Object.keys(input.payload||{}).every(k=>k==='planned7'))tab='pending'
  if(input.page==='/create-po'&&table==='indent')tab=present(row?.actual4)?'revise':'create'
  let needed=rule.approve&&tab==='pending'?'approve':action
  if(rule.audit){
   if(!row)reject('Audit entries must be created by the source workflow.')
   const {auditStage,humanAuditUpdate,humanReviewUpdate}=await businessModule('../../frontend/src/features/store-and-inventory/src/lib/auditWorkflow.ts')
   tab=auditStage(row)
   const n={AUDIT:1,RECTIFY:2,REAUDIT:3,TALLY_ENTRY:4,AGAIN_AUDIT:5}[tab]
   if(!n)reject('Completed audit records cannot be changed here.')
   const allowed=new Set([`actual${n}`,`status${n}`,`remarks${n}`,`planned${n+1}`,...(tab==='RECTIFY'?['bill_no','bill_amt','qty','rate','bill_image','planned3','actual3','status3']:[]),...(tab==='AUDIT'||tab==='REAUDIT'?['planned4']:[])])
   for(const answer of ['Yes','No']){
    const patch=['AUDIT','REAUDIT'].includes(tab)?humanAuditUpdate(tab,answer,'Human review',new Date().toISOString()):['TALLY_ENTRY','AGAIN_AUDIT'].includes(tab)?humanReviewUpdate(tab,answer,'Reviewer',new Date().toISOString()):{}
    for(const key of Object.keys(patch))allowed.add(key)
   }
   if(Object.keys(input.payload).some(key=>!allowed.has(key)))reject('This audit stage cannot change those fields.')
   needed=['AUDIT','REAUDIT','AGAIN_AUDIT'].includes(tab)?'approve':'write'
  }
  requireAction(catalog,actor,'store',input.page,needed,tab?[tab]:[])
 }
 // Bind the update to the state whose tab permission was checked.
 if(rule.stage&&rows.length===1){const value=rows[0][rule.stage];params.append(rule.stage,value===null?'is.null':'eq.'+String(value))}
 const headers={}
 for(const name of ['content-type','accept','prefer'])if(input.headers?.[name])headers[name]=input.headers[name]
 headers['content-type']='application/json'
 const response=await source.request('/rest/v1/'+table+'?'+params,{method:input.method,headers,...(input.method!=='DELETE'?{body:JSON.stringify(input.payload)}:{})})
 return upstreamResult(response)
}
