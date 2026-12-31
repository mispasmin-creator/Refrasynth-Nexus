import {storeReadTables} from './data-access.js'

// Shared role matrix for opening another account's session.
export function canOpenUserSession(actor,target){
 if(!actor||!target||actor.disabled||target.disabled||actor.uiPreview||actor.impersonation||actor.id===target.id)return false
 if(target.admin)return false
 if(actor.admin)return true
 return Boolean(actor.systemAdmin&&!target.systemAdmin)
}

export function permissionGrants(account,key,tab){
 const rights=account.rights||{}
 if(Object.hasOwn(rights,key))return rights[key]
 if(!tab?.inheritPage)return []
 const parent=key.split('#')[0]
 const prefix=parent+'#'+(tab.parentTab?tab.parentTab+':':'')
 // Legacy accounts keep their page access until tab grants are explicitly edited.
 if(Object.keys(rights).some(scope=>scope.startsWith(prefix)))return []
 return rights[parent+(tab.parentTab?'#'+tab.parentTab:'')]||[]
}
export function allowed(pages, module, account){
 if(account.uiPreview&&account.systemAdmin)return pages
 return pages.flatMap(page=>{
  if(account.accountSource && account.accountSource!==module)return []
  const key=module+page.path
  if(!account.admin && !account.rights[key]?.includes('read'))return []
  const tabs=page.tabs?.filter(t=>account.admin||permissionGrants(account,key+'#'+t.id,t).includes('read'))
   .filter(t=>!t.parentTab||account.admin||permissionGrants(account,key+'#'+t.parentTab,page.tabs.find(parent=>parent.id===t.parentTab)).includes('read'))
  if(tabs&&!tabs.length)return []
  return [{...page,tabs}]
 })
}
export function visiblePages(pages,module,account){
 return account.uiPreview ? pages : allowed(pages,module,account)
}

export function session(pages,account,module){
 const actionPermissions=module==='purchase'?pages.flatMap(page=>{
  if(account.uiPreview)return page.permissions||[]
  if(account.accountSource)return account.permissions?.[page.path]?.act||[]
  const grants=account.rights['purchase'+page.path]||[]
  const permissions=page.permissions||[]
  if(account.admin||grants.includes('write'))return permissions
  return grants.includes('approve')?permissions.filter(name=>/approv/i.test(name)):[]
 }):undefined
 const moduleAccess=Object.fromEntries(pages.flatMap(page=>{
  const key=module+page.path
  return [key,...(page.tabs||[]).map(tab=>key+'#'+tab.id)].map(scope=>[
   scope,account.admin||account.uiPreview?['read','write','approve','delete','export','mis']:permissionGrants(account,scope,page.tabs?.find(tab=>scope===key+'#'+tab.id))
  ])
 }))
 return {pages:module==='store'?pages.map(page=>({...page,readTables:storeReadTables(page.path)})):pages,moduleAccess,storeAccess:module==='store'?moduleAccess:undefined,user:{id:account.id,name:account.name,username:account.username||account.name,
 role:actionPermissions?.length?'Operator':'Viewer',pageAccess:actionPermissions?.length?'Custom Access':'View Only',
 actionPermissions,
 ...(module==='store'?{firmNameMatch:account.accountSource&&!account.uiPreview?account.firm:'ALL'}:{}),
 ...(module==='orders'&&account.accountSource?{firmAccess:account.uiPreview?'ALL':account.firm}:{}),
 department:account.accountSource&&!account.uiPreview?account.department:'ALL',pagePermissions:pages.map(p=>p.label).join(','),
 permissions:pages.flatMap(p=>account.accountSource&&!account.uiPreview?account.permissions?.[p.path]?.view||[]:p.permissions||[]),...Object.fromEntries(pages.filter(p=>p.gate).map(p=>[p.gate,true]))}}
}
