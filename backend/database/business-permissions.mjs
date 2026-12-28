import {allowed,permissionGrants} from '../../frontend/src/workspace/shared/access.js'

export const reject=(message='This action is not permitted.',status=403)=>{throw Object.assign(Error(message),{status})}
export function businessPage(catalog,actor,module,path){
 if(!actor?.unified||actor.uiPreview||actor.businessDataAllowed===false)reject('Sign in with a Unified account to change business data.')
 const page=allowed(catalog[module]||[],module,actor).find(p=>p.path===path)
 if(!page)reject()
 return page
}
export function requireAction(catalog,actor,module,path,action='write',tabs=[]){
 const page=businessPage(catalog,actor,module,path),key=module+path
 if(actor.admin)return page
 const grants=scope=>scope.includes(action)||(action==='approve'&&scope.includes('write'))
 if(!grants(actor.rights?.[key]||[]))reject('You do not have permission for this action.')
 for(const id of tabs){
  const tab=page.tabs?.find(t=>t.id===id)
  if(!tab||!grants(permissionGrants(actor,key+'#'+id,tab)))reject('You do not have permission for this workflow tab.')
  if(tab.parentTab)requireAction(catalog,actor,module,path,action,[tab.parentTab])
 }
 return page
}
export function requireAnyAction(catalog,actor,module,path,actions=['write','approve']){
 const page=businessPage(catalog,actor,module,path)
 for(const action of actions){
  if(!page.tabs?.length){try{return requireAction(catalog,actor,module,path,action)}catch{}}
  else for(const tab of page.tabs){try{return requireAction(catalog,actor,module,path,action,[tab.id])}catch{}}
 }
 reject('You do not have permission to upload or change files on this page.')
}

const purchaseRules=[
 ['POST',/^\/api\/indents$/,'/indents','form','write'],
 ['POST',/^\/api\/approvals$/,'/approvals','pending','approve'],
 ['POST',/^\/api\/pos$/,'/pos','create','write'],
 ['PUT',/^\/api\/pos\/[^/]+$/,'/pos','revise','write'],
 ['POST',/^\/api\/order-cancel$/,'/po-history',null,'write'],
 ['POST',/^\/api\/deliveries$/,'/deliveries','orders','write'],
 ['POST',/^\/api\/material-receipt$/,'/material-receipt','pending','write'],
 ['POST',/^\/api\/lab-testing$/,'/lab-testing','pending','write'],
 ['POST',/^\/api\/bilty$/,'/bilty','pending','write'],
 ['POST',/^\/api\/mismatches\/lifts\/[^/]+\/action$/,'/mismatch','active','write'],
 ['PATCH',/^\/api\/mismatches\/[^/]+$/,'/mismatch','active','write'],
 ['POST',/^\/api\/purchase-returns$/,'/purchase-return','pending','write'],
 ['POST',/^\/api\/purchase-returns\/[^/]+\/decision$/,'/purchase-return-approval','pending','approve'],
 ['PATCH',/^\/api\/debit-notes\/[^/]+$/,'/debit-note',null,'write'],
 ['POST',/^\/api\/fullkitting\/[^/]+$/,'/fullkitting','pending','write'],
]
const accountTabs={'audit-done':'audit','audit-not-done':'audit','rectify-done':'rectify','reaudit-done':'reaudit','reaudit-not-done':'reaudit','tally-done':'tally','final-audit-done':'finalAudit','final-audit-not-done':'finalAudit'}
export function authorizePurchase(catalog,actor,input){
 const {page,method,path,payload}=input
 if(method==='GET'&&/^\/api\/purchase-returns\/lifts\/[^/]+\/documents$/.test(path)&&['/purchase-return','/purchase-return-approval','/debit-note','/mismatch'].includes(page)){businessPage(catalog,actor,'purchase',page);return}
 if(path==='/api/upload'&&method==='POST'){requireAnyAction(catalog,actor,'purchase',page);return}
 if(path==='/api/test-connection'&&method==='POST'){businessPage(catalog,actor,'purchase',page);return}
 if(method==='POST'&&/^\/api\/accounts\/[^/]+\/workflow$/.test(path)){
  const tab=accountTabs[payload?.action]
  if(page!=='/accounts-tally'||!tab)reject('Unknown Accounts workflow action.',400)
  requireAction(catalog,actor,'purchase',page,tab==='rectify'||tab==='tally'?'write':'approve',[tab]);return
 }
 const rule=purchaseRules.find(([verb,pattern])=>method===verb&&pattern.test(path))
 if(!rule||rule[2]!==page)reject('This Purchase operation is not available on this page.')
 requireAction(catalog,actor,'purchase',page,rule[4],rule[3]?[rule[3]]:[])
}
