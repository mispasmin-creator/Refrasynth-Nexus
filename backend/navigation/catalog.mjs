import {readFileSync} from 'node:fs'
import {featureRoot} from '../../scripts/feature-paths.mjs'
const read = (module, file) => readFileSync(featureRoot(module) + '/' + file, 'utf8').replace(/\/\/.*$/gm,'')
const list=(module,file,re,fn)=>Array.from(read(module,file).matchAll(re),fn)
const labels=Object.fromEntries(list('purchase','src/utils/access.ts',/(\w+): '([^']+)',/g,m=>m.slice(1)))
const purchaseLabels={
 '/indents':'View / Raise Indent',
 '/purchase-return-approval':'Purchase Return Approval',
}
const catalog={
 orders:list('orders','src/config/navPages.js',/label: '([^']+)',\s*path: '([^']+)'/g,([,label,path])=>({label,path})).filter(p=>p.path!='/manage-users'),
 purchase:list('purchase','src/utils/access.ts',/path: '([^']+)', any: \[([^\]]+)\]/g,([,path,keys])=>{
 const permissions=keys.split(', ').map(k=>labels[k.slice(2)])
 const label=purchaseLabels[path]??permissions.join(' / ')
 return {path,label,permissions,...(path==='/accounts-tally'?{tabs:list('purchase','src/pages/AccountsTallyPage.tsx',/id: ["'](\w+)["'],\s*label: ["']([^"']+)["'],\s*description:/g,([,id,label])=>({id,label}))}:{})}
 }).filter(p=>!['/users','/settings'].includes(p.path)),
 store:list('store','src/main.tsx',/path: '([^']*)',([^]*?)element:/g,([,slug,fields])=>({path:'/'+slug,gate:fields.match(/gateKey: '([^']+)'/)?.[1],label:fields.match(/name: '([^']+)'/)?.[1]?.trim()})).filter(p=>p.path!='/administration')
}


const tabs=JSON.parse(readFileSync(new URL('./tabs.json',import.meta.url),'utf8'))
for(const [m,pages] of Object.entries(catalog))for(const p of pages){
 const ids=tabs[m+p.path]
 if(ids)p.tabs=ids.map(id=>({id,label:id[0].toUpperCase()+id.slice(1)}))
}
catalog.orders.find(p=>p.path==='/mis-reporting').tabs=[
 {id:'mis',label:'MIS'},{id:'tat',label:'TAT Management'}
]
// Orders renders the legacy "Complete" state as a History tab.
catalog.orders.find(p=>p.path==='/orders').tabs.find(t=>t.id==='Complete').label='History'
// Existing routes remain the page source of truth. These are the UI tabs that
// were absent from the permission catalog. IDs match the page component state.
const additionalTabs={
 'orders/dashboard':[['Pending','Pending Orders'],['Recent','Recent Orders']],
 'orders/master-data':[['parties','Parties'],['lists','Lists']],
 'orders/mis-reporting':[['mis:Pending','Pending Tasks','mis'],['mis:History','History Tasks','mis']],
 'purchase/indents':[['form','Raise Indent'],['history','History']],
 'purchase/pos':[['create','Create'],['revise','Revise']],
 'purchase/mismatch':[['active','Active'],['history','History']],
 'purchase/purchase-return':[['pending','Pending'],['history','History']],
 'purchase/purchase-return-approval':[['pending','Pending'],['history','History']],
 'purchase/fullkitting':[['pending','Pending'],['history','History']],
 'store/':[['overview','Overview'],['financial','Financial'],['lifting','Lifting'],['pending','Pending Work'],['analytics','Analytics'],['analytics:trend','Monthly Business Trend','analytics'],['analytics:department','Department Indenting','analytics'],['analytics:activities','Recent Activities','analytics'],['analytics:pc','PC Report Summary','analytics']],
 'store/procurement-tracker':[['overview','Overview & Analytics'],['pipeline','Pipeline Dashboard'],['report','Lifecycle Report'],['pending','Pending Report']],
 'store/create-po':[['create','Create'],['revise','Revise']],
 'store/get-lift':[['history:lifting','Lifting History','history'],['history:receipt','Receipt History','history']],
 'store/Make-Payment':[['pending','Pending Payments'],['history','Payment History']],
 'store/audit-data':[['ALL','All Pending'],['AUDIT','Audit'],['RECTIFY','Rectify'],['REAUDIT','Reaudit'],['TALLY_ENTRY','Tally Entry'],['AGAIN_AUDIT','Again Audit'],['COMPLETED','Completed']],
}
for(const [module,pages] of Object.entries(catalog))for(const page of pages){
 const additions=additionalTabs[module+page.path]
 if(additions)page.tabs=[...(page.tabs||[]),...additions.map(([id,label,parentTab])=>({id,label,inheritPage:true,...(parentTab?{parentTab}:{})}))]
}
export default catalog

