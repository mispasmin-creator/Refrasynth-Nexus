import {existsSync,readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'
import {createHash,randomBytes} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'
import {validPhone,phoneError} from '../../frontend/src/workspace/shared/validation.js'
import {allowed,canOpenUserSession} from '../../frontend/src/workspace/shared/access.js'

const fields='id,username,full_name,email,phone,employee_id,department,designation,photo_url,is_super_admin,is_admin,is_active,created_at,updated_at'
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status})}
const hash=value=>createHash('sha256').update(value).digest('hex')
const phoneIdentity=value=>String(value||'').replace(/[\s()-]/g,'').replace(/^\+91(?=[0-9]{10}$)/,'')
const employeeIdentity=value=>String(value||'').trim().toLowerCase()
const check=result=>{if(result.error)fail('Unified database request failed. Check the connection and workspace tables.',503);return result.data}
const uid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value)

async function rows(query){
 const result=[]
 for(let offset=0;;offset+=1000){const page=check(await query.range(offset,offset+999));result.push(...page);if(page.length<1000)return result}
}

export function unifiedAccounts(catalog){
 const file=new URL('../../.env',import.meta.url)
 const env=existsSync(file)?parseEnv(readFileSync(file,'utf8')):{}
 const secret=(process.env.UNIFIED_SUPABASE_SECRET_KEY??env.UNIFIED_SUPABASE_SECRET_KEY)?.trim()
 if(!secret)return null
 const url=process.env.STORE_SUPABASE_URL??env.STORE_SUPABASE_URL
 const publishable=(process.env.STORE_SUPABASE_PUBLISHABLE_KEY??env.STORE_SUPABASE_PUBLISHABLE_KEY)?.trim()
 if(!url||!publishable)fail('Unified login requires STORE_SUPABASE_URL and STORE_SUPABASE_PUBLISHABLE_KEY.',503)
 const base=new URL(url)
 if(base.protocol!=='https:'||!/^[a-z0-9-]+\.supabase\.co$/.test(base.host)||base.username||base.password)fail('Invalid unified Supabase URL.',503)
 const options={auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false},global:{fetch:(url,init)=>fetch(url,{...init,signal:AbortSignal.timeout(15000)})}}
 const client=createClient(base.origin,secret,options)
 // Signing in must never replace the privileged client's authorization header.
 const signIn=async(email,password)=>createClient(base.origin,publishable,options).auth.signInWithPassword({email,password})
 return createUnifiedAccounts(catalog,{client,signIn})
}

export function createUnifiedAccounts(catalog,{client,signIn,now=()=>Date.now()}){
 const scopes=new Map(Object.entries(catalog).flatMap(([m,pages])=>pages.flatMap(p=>[[m+p.path,{page:p}],...(p.tabs||[]).map(t=>[m+p.path+'#'+t.id,{page:p,tab:t}])])))
 let references,referenceUntil=0
 let saving=Promise.resolve()
 async function serial(task){const next=saving.then(task,task);saving=next.catch(()=>{});return next}
 async function refs(){
  if(references&&now()<referenceUntil)return references
  const [systems,scopeRows,actions]=await Promise.all([
   rows(client.from('workspace_systems').select('id,code').eq('is_active',true).order('id')),
   rows(client.from('workspace_permission_scopes').select('id,scope_key,system_id').eq('is_active',true).order('id')),
   rows(client.from('workspace_permission_actions').select('id,code').order('id')),
  ])
  const activeSystems=new Set(systems.map(s=>s.id))
  references={scopes:new Map(scopeRows.filter(s=>activeSystems.has(s.system_id)&&scopes.has(s.scope_key)).map(s=>[s.id,s.scope_key])),actions:new Map(actions.map(a=>[a.id,a.code]))}
  referenceUntil=now()+60000
  return references
 }
 function account(profile,grants,reference){
  const rights={}
  for(const grant of grants){
   const key=reference.scopes.get(grant.scope_id),action=reference.actions.get(grant.action_id)
   if(key&&action)(rights[key]??=[]).push(action)
  }
  for(const key of Object.keys(rights))rights[key].sort()
  return {id:profile.id,username:profile.username,name:profile.full_name,email:profile.email||'',phone:profile.phone||'',employee:profile.employee_id||'',department:profile.department||'',designation:profile.designation||'',photo:profile.photo_url||'',admin:profile.is_super_admin===true,systemAdmin:profile.is_super_admin!==true&&profile.is_admin===true,disabled:profile.is_active!==true,rights,unified:true,businessDataAllowed:true,updatedAt:profile.updated_at}
 }
 async function getAccount(id,{login=false}={}){
  if(!uid(id))return null
  const [profile,grants,reference,auth]=await Promise.all([
   client.from('workspace_profiles').select(fields).eq('id',id).maybeSingle().then(check),
   rows(client.from('workspace_user_permissions').select('scope_id,action_id').eq('user_id',id).order('scope_id').order('action_id')),refs(),
   client.auth.admin.getUserById(id),
  ])
  if(!profile)return null
  if(!profile.is_active){
   // Only reveal inactivity after signIn has verified the supplied password.
   if(login)fail('Account deactivated. Contact administrator.',403)
   return null
  }
  if(auth.error||!auth.data.user||Date.parse(auth.data.user.banned_until)>now())return null
  return {...account(profile,grants,reference),email:auth.data.user.email||profile.email||''}
 }
 async function accountUsers(actor){
  let users
  if(actor.admin||actor.systemAdmin){
   const [profiles,grants,reference]=await Promise.all([
    rows(client.from('workspace_profiles').select(fields).order('id')),
    rows(client.from('workspace_user_permissions').select('user_id,scope_id,action_id').order('user_id').order('scope_id').order('action_id')),
    refs(),
   ])
   const byUser=new Map()
   for(const grant of grants){
    if(!byUser.has(grant.user_id))byUser.set(grant.user_id,[])
    byUser.get(grant.user_id).push(grant)
   }
   users=profiles.map(p=>account(p,byUser.get(p.id)||[],reference)).map(a=>a.id===actor.id?{...a,email:actor.email}:a)
  }else users=[actor]
  users.sort((a,b)=>a.id.localeCompare(b.id))
  return users
 }
 // Preserve the exact concurrency hash, including edits made outside this process.
 // Without a database revision counter, admin versions require fresh account rows.
 function usersVersion(users){
  return hash(JSON.stringify(users.map(({impersonation:_view,...a})=>({...a,rights:Object.fromEntries(Object.entries(a.rights).sort(([a],[b])=>a.localeCompare(b)))}))))
 }
 async function version(actor){return usersVersion(await accountUsers(actor))}
 async function snapshot(actor){
  const users=await accountUsers(actor)
  return {users,version:usersVersion(users)}
 }
 async function authenticate(identifier,password){
  let email=identifier.trim()
  if(!email.includes('@')){
   if(!/^[a-zA-Z0-9_.-]{2,48}$/.test(email))return null
   const profile=check(await client.from('workspace_profiles').select('id').ilike('username',email.replaceAll('_','\\_')).maybeSingle())
   if(!profile)return null
   const auth=await client.auth.admin.getUserById(profile.id)
   if(auth.error||!auth.data.user?.email)return null
   email=auth.data.user.email
  }
  const result=await signIn(email,password)
  if(result.error)return null
  return getAccount(result.data.user.id,{login:true})
 }
 function profileData(input){
  const result={}
  for(const [key,column]of Object.entries({name:'full_name',email:'email',phone:'phone',employee:'employee_id',department:'department',designation:'designation'}))result[column]=String(input[key]||'').trim().slice(0,key==='email'?254:80)
  if(!result.full_name)fail('Please enter a name.')
  if(!result.employee_id)fail('Employee ID is required.')
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email))fail('A valid email address is required for unified accounts.')
  if(!result.phone)fail('Mobile number is required.')
  if(!validPhone(result.phone))fail(phoneError)
  if(input.photo&&(!/^data:image\/(jpeg|png);base64,[a-zA-Z0-9+/]+=*$/.test(input.photo)||input.photo.length>2800000))fail('Choose a JPG or PNG under 2 MB.')
  result.photo_url=input.photo||''
  result.updated_at=new Date(now()).toISOString()
  return result
 }
 function validatePassword(password){if(typeof password!=='string'||password.length<10||password.length>128)fail('Use 10 to 128 characters for the password.')}
 function validateRights(rights){
  if(!rights||typeof rights!=='object'||Array.isArray(rights))fail('Invalid permissions.')
  for(const [key,list]of Object.entries(rights)){
   if(!scopes.has(key)||!Array.isArray(list)||!list.includes('read')||list.some(a=>!['read','write','mis','approve','delete','export'].includes(a)))fail('Invalid permissions.')
   const info=scopes.get(key)
   if(info.tab){
    const parent=key.split('#')[0]
    if(!rights[parent]?.includes('read')||info.tab.parentTab&&!rights[parent+'#'+info.tab.parentTab]?.includes('read'))fail('A tab requires Read access to its parent.')
   }
  }
 }
 async function grantRows(id,rights){
  const reference=await refs()
  const scopeIDs=new Map([...reference.scopes].map(([id,key])=>[key,id]))
  const actionIDs=new Map([...reference.actions].map(([id,code])=>[code,id]))
  return Object.entries(rights).flatMap(([key,actions])=>[...new Set(actions)].map(action=>{
   if(!scopeIDs.has(key)||!actionIDs.has(action))fail('The permission catalog is incomplete. Run the final setup SQL.',503)
   return {user_id:id,scope_id:scopeIDs.get(key),action_id:actionIDs.get(action)}
  }))
 }
 async function replaceGrants(id,next){
  const previous=await rows(client.from('workspace_user_permissions').select('user_id,scope_id,action_id').eq('user_id',id))
  check(await client.from('workspace_user_permissions').delete().eq('user_id',id))
  try{if(next.length)check(await client.from('workspace_user_permissions').insert(next))}
  catch(error){
   // Revocation happens first. A failed update never leaves extra grants behind.
   if(previous.length){const restored=await client.from('workspace_user_permissions').insert(previous);if(restored.error)fail('Permissions could not be saved or restored. Access remains revoked; retry Manage Access.',503)}
   throw error
  }
  return previous
 }
 async function mutate(actor,action,body){return serial(async()=>{
  if(actor.impersonation&&!['profile','password'].includes(action))fail('Exit the user view before managing other accounts.',403)
  const record=actor.impersonation?check(await client.from('workspace_impersonation_sessions').select('id,admin_user_id,target_user_id,expires_at,revoked_at').eq('id',actor.impersonation.id).maybeSingle()):null
  const fresh=actor.impersonation?await accountForView(await getAccount(actor.impersonation.adminId),record):await getAccount(actor.id)
  if(!fresh||fresh.id!==actor.id)fail('Sign in again.',401)
  const current=await snapshot(fresh)
  if(body.version!==current.version)fail('Accounts changed. Reload and try again.',409)
  if(action==='password'){
   validatePassword(body.password)
   if(!fresh.impersonation){
    if(typeof body.current!=='string'||!body.current.length||body.current.length>128)fail('Enter the current password.')
    const signed=await signIn(fresh.email,body.current)
    if(signed.error||signed.data.user?.id!==fresh.id)fail('Current password is incorrect.')
   }
   const result=await client.auth.admin.updateUserById(fresh.id,{password:body.password})
   if(result.error)fail('Password could not be updated. Check the password requirements.')
   return {user:fresh,...await snapshot(fresh),revoke:fresh.id}
  }
  const input=body.user||{}
  if(action==='profile'){
   const data=profileData(input)
   if(data.email.toLowerCase()!==fresh.email.toLowerCase())fail('Ask an administrator to change the login email through Edit User.')
   if(data.employee_id){
    const pattern=data.employee_id.replace(/[\\%_]/g,character=>'\\'+character)
    const matches=await rows(client.from('workspace_profiles').select('id,employee_id').ilike('employee_id',pattern))
    if(matches.some(profile=>profile.id!==fresh.id&&employeeIdentity(profile.employee_id)===employeeIdentity(data.employee_id)))fail('Employee ID already belongs to another user.',409)
   }
   const mobile=phoneIdentity(data.phone)
   const variants=[...new Set([data.phone,mobile,...(/^[0-9]{10}$/.test(mobile)?['+91'+mobile]:[])])]
   const matchingPhones=await rows(client.from('workspace_profiles').select('id,phone').in('phone',variants))
   if(matchingPhones.some(profile=>profile.id!==fresh.id&&phoneIdentity(profile.phone)===mobile))fail('Mobile number already belongs to another user.',409)
   check(await client.from('workspace_profiles').update(data).eq('id',fresh.id))
   const updated=await getAccount(fresh.id)
   const user=fresh.impersonation?{...updated,rights:fresh.rights,impersonation:fresh.impersonation}:updated
   return {user,...await snapshot(user)}
  }
  if(!fresh.admin&&!fresh.systemAdmin)fail('Only an Admin or Super Admin can manage users.',403)
  const previous=current.users.find(a=>a.id===input.id)
  if(action==='role'){
   if(!fresh.admin)fail('Only a directly signed-in Super Admin can change roles.',403)
   if(!previous)fail('User not found.',404)
   if(previous.id===fresh.id)fail('You cannot change your own role.',403)
   if(!['user','admin','super-admin'].includes(body.role))fail('Choose User, Admin or Super Admin.')
   const data={is_super_admin:body.role==='super-admin',is_admin:body.role==='admin',updated_at:new Date(now()).toISOString()}
   const revoked_at=new Date(now()).toISOString()
   check(await client.from('workspace_impersonation_sessions').update({revoked_at}).eq('target_user_id',previous.id))
   check(await client.from('workspace_impersonation_sessions').update({revoked_at}).eq('admin_user_id',previous.id))
   const profile=check(await client.from('workspace_profiles').update(data).eq('id',previous.id).select(fields).single())
   const user={...previous,admin:profile.is_super_admin===true,systemAdmin:profile.is_admin===true,updatedAt:profile.updated_at}
   return {user,...await snapshot(fresh),revoke:previous.id}
  }
  if(previous?.admin)fail('Super Admin accounts cannot be changed through User Management.',403)
  if(previous?.systemAdmin&&!fresh.admin)fail('Only a Super Admin can change an Admin account.',403)
  if(action==='delete'){
   if(!previous)fail('User not found.',404)
   const result=await client.auth.admin.deleteUser(previous.id)
   if(result.error)fail('User could not be deleted.',503)
   return {...await snapshot(fresh),revoke:previous.id}
  }
  if(action!=='user')fail('Unknown account action.')
  const data=profileData(input),name=String(input.username||'').trim()
  if(!/^[a-zA-Z0-9_.-]{2,48}$/.test(name))fail('Use 2–48 letters, digits, dots, underscores or hyphens for the username.')
  if(current.users.some(a=>a.id!==previous?.id&&a.username.toLowerCase()===name.toLowerCase()))fail('Username already exists.')
  if(current.users.some(a=>a.id!==previous?.id&&a.email&&a.email.toLowerCase()===data.email.toLowerCase()))fail('Email already belongs to another user.')
  if(data.employee_id&&current.users.some(a=>a.id!==previous?.id&&employeeIdentity(a.employee)===employeeIdentity(data.employee_id)))fail('Employee ID already belongs to another user.',409)
  if(data.phone&&current.users.some(a=>a.id!==previous?.id&&phoneIdentity(a.phone)===phoneIdentity(data.phone)))fail('Mobile number already belongs to another user.')
  if(input.password||!previous)validatePassword(input.password)
  const rights=input.rights||{}
  validateRights(rights)
  if(!fresh.admin&&Object.entries(rights).some(([key,actions])=>actions.some(action=>!fresh.rights[key]?.includes(action))))fail('You cannot grant permissions beyond your own assigned access.',403)
  // Resolve all requested scope/action IDs before creating or modifying anything.
  const next=await grantRows(previous?.id||'new',rights)
  let id=previous?.id
  if(!previous){
   const created=await client.auth.admin.createUser({email:data.email,password:input.password,email_confirm:true,user_metadata:{full_name:data.full_name}})
   if(created.error)fail('Could not create the Auth user. Check the email and password requirements.')
   id=created.data.user.id
   try{
    check(await client.from('workspace_profiles').insert({id,...data,username:name,is_active:!input.disabled,is_super_admin:false,is_admin:false}))
    if(next.length)check(await client.from('workspace_user_permissions').insert(next.map(g=>({...g,user_id:id}))))
   }catch(error){
    const rollback=await client.auth.admin.deleteUser(id)
    if(rollback.error)fail('Account setup was incomplete. Remove the new Auth user before retrying.',503)
    throw error
   }
  }else{
   const oldGrants=await replaceGrants(id,next)
   try{check(await client.from('workspace_profiles').update({...data,username:name,is_active:!input.disabled}).eq('id',id))}
   catch(error){await replaceGrants(id,oldGrants);throw error}
   if(input.password||data.email.toLowerCase()!==previous.email.toLowerCase()){
    const changes={...(input.password?{password:input.password}:{}),...(data.email.toLowerCase()!==previous.email.toLowerCase()?{email:data.email,email_confirm:true}:{})}
    const changed=await client.auth.admin.updateUserById(id,changes)
    if(changed.error)fail('Profile and permissions were saved, but Auth credentials could not be updated. Retry Manage Credentials.',503)
   }
  }
  const profile=check(await client.from('workspace_profiles').select(fields).eq('id',id).single())
  const user=account(profile,next.map(g=>({...g,user_id:id})),await refs())
  return {user,...await snapshot(fresh),...(input.password||input.disabled?{revoke:id}:{})}
 })}
 async function issueImpersonation(actor,targetId,adminExpiresAt=now()+15*60000){
  const admin=await getAccount(actor.id),target=await getAccount(targetId)
  if(actor.impersonation||actor.uiPreview||!canOpenUserSession(admin,target))fail('You do not have permission to open this account session.',403)
  const token=randomBytes(32).toString('hex')
  if(!Number.isFinite(adminExpiresAt)||adminExpiresAt<=now())fail('Sign in again.',401)
  const expires=new Date(Math.min(now()+15*60000,adminExpiresAt)).toISOString()
  check(await client.from('workspace_impersonation_sessions').insert({admin_user_id:admin.id,target_user_id:target.id,token_hash:hash(token),expires_at:expires}))
  return {token,expiresAt:expires,serverNow:now()}
 }
 async function impersonated(admin,token){
  if(!admin||admin.impersonation||admin.uiPreview||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return null
  admin=await getAccount(admin.id)
  const record=check(await client.from('workspace_impersonation_sessions').select('id,admin_user_id,target_user_id,expires_at,revoked_at').eq('token_hash',hash(token)).maybeSingle())
  return accountForView(admin,record)
 }
 async function accountForView(admin,record){
  if(!admin||!record||record.admin_user_id!==admin.id||record.revoked_at||!Number.isFinite(Date.parse(record.expires_at))||Date.parse(record.expires_at)<=now())return null
  const target=await getAccount(record.target_user_id)
  if(!canOpenUserSession(admin,target))return null
  // The Admin may act only within the target's currently assigned pages/tabs.
  // Effective action grants stay in memory; saved permissions are unchanged.
  const rights=Object.fromEntries(Object.entries(catalog).flatMap(([module,pages])=>allowed(pages,module,target).flatMap(page=>{
   const key=module+page.path
   return [key,...(page.tabs||[]).map(tab=>key+'#'+tab.id)].map(scope=>[scope,['read','write','mis','approve','delete','export']])
  })))
  return {...target,rights,impersonation:{id:record.id,adminId:admin.id,initiatorRole:admin.admin?'super-admin':'admin',expiresAt:record.expires_at,serverNow:now()}}
 }
 async function extendImpersonation(actor,minutes,adminExpiresAt){
  if(minutes!==15)fail('Only 15-minute extensions are supported.')
  const info=actor.impersonation
  if(!info)fail('No user session is active.',403)
  const admin=await getAccount(info.adminId),target=await getAccount(actor.id)
  if(!canOpenUserSession(admin,target)||!Number.isFinite(adminExpiresAt)||adminExpiresAt<=now())fail('Sign in again.',401)
  const record=check(await client.from('workspace_impersonation_sessions').select('id,admin_user_id,target_user_id,created_at,expires_at,revoked_at').eq('id',info.id).maybeSingle())
  if(!record||record.admin_user_id!==admin.id||record.target_user_id!==actor.id||record.revoked_at||Date.parse(record.expires_at)<=now())fail('User session expired or revoked.',401)
  if(record.expires_at!==info.expiresAt)fail('Session changed. Refresh before extending again.',409)
  const expiresAt=new Date(Math.min(Date.parse(record.expires_at)+15*60000,adminExpiresAt)).toISOString()
  if(Date.parse(expiresAt)<=Date.parse(record.expires_at))fail('The original Admin login expiry has been reached.',409)
  if(Date.parse(expiresAt)>now()+60*60000)fail('You can keep a maximum of 60 minutes remaining. Adding 15 minutes would exceed this limit. Wait until 45 minutes or less remain, then try again.',409)
  const updated=check(await client.from('workspace_impersonation_sessions').update({expires_at:expiresAt}).eq('id',record.id).eq('admin_user_id',admin.id).eq('expires_at',record.expires_at).is('revoked_at',null).select('expires_at').maybeSingle())
  if(!updated)fail('Session changed or was revoked. Refresh and try again.',409)
  return {expiresAt:updated.expires_at,serverNow:now()}
 }
 async function endImpersonation(actor){
  if(!actor.impersonation)fail('No user session is active.')
  check(await client.from('workspace_impersonation_sessions').update({revoked_at:new Date(now()).toISOString()}).eq('id',actor.impersonation.id).eq('admin_user_id',actor.impersonation.adminId))
 }
 return {authenticate,getAccount,snapshot,version,mutate,issueImpersonation,impersonated,extendImpersonation,endImpersonation}
}
