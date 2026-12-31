import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {createUnifiedAccounts} from '../backend/auth/unified-accounts.mjs'
import {accountsApi} from '../backend/auth/accounts.mjs'
import {allowed,session,canOpenUserSession} from '../frontend/src/workspace/shared/access.js'
import {requireAction} from '../backend/database/business-permissions.mjs'
import {filterPurchaseData} from '../backend/database/purchase-data.mjs'
import catalog from '../backend/navigation/catalog.mjs'
import {createSessionStore} from '../backend/auth/session-store.mjs'
import {redisFixture} from './session-fixture.mjs'

const adminID='00000000-0000-4000-8000-000000000001'
const userID='00000000-0000-4000-8000-000000000002'

test('parallel module assets share only pending session lookups and revalidate after completion',async()=>{
 const f=fixture(),redis=redisFixture(),store=createSessionStore(redis.env,redis)
 let profiles=0
 const unifiedAuth={...f.unified,getAccount:async id=>{profiles++;return f.unified.getAccount(id)}}
 const auth=accountsApi('unused',catalog,{unifiedAuth,sessionStore:store})
 const login=await request(auth,'login',{body:{username:'STAFF',password:'example-password'}})
 const cookie=login.headers['Set-Cookie'].split(';')[0]
 const original=store.get.bind(store)
 let reads=0,release
 profiles=0
 store.get=async key=>{reads++;await new Promise(resolve=>{release=resolve});return original(key)}
 const requests=Array.from({length:6},()=>auth.session({headers:{cookie}},{assets:true}))
 assert.equal(reads,1)
 release()
 const actors=await Promise.all(requests)
 assert.ok(actors.every(actor=>actor.id===userID))
 assert.equal(profiles,1)
 store.get=original
 const normal=await auth.session({headers:{cookie}},{assets:true})
 const viewed=await auth.session({headers:{cookie,'x-workspace-impersonation':'unbound-view'}},{assets:true})
 assert.equal(normal.id,userID)
 assert.equal(viewed,undefined)
 f.db.workspace_profiles.find(p=>p.id===userID).is_active=false
 assert.equal(await auth.session({headers:{cookie}},{assets:true}),null)
 let fail=true
 store.get=async key=>{if(fail){fail=false;throw Error('temporary failure')}return original(key)}
 await assert.rejects(()=>auth.session({headers:{cookie}},{assets:true}),/temporary failure/)
 f.db.workspace_profiles.find(p=>p.id===userID).is_active=true
 assert.equal((await auth.session({headers:{cookie}},{assets:true})).id,userID)
})

test('session role matrix permits Super Admin to Admin/User and Admin to User only',()=>{
 const roles={super:{admin:true},admin:{systemAdmin:true},user:{}}
 for(const [owner,flags] of Object.entries(roles))for(const [target,other] of Object.entries(roles)){
  const actor={id:'owner',...flags},account={id:'target',...other}
  const expected=owner==='super'&&target!=='super'||owner==='admin'&&target==='user'
  assert.equal(canOpenUserSession(actor,account),expected,`${owner} -> ${target}`)
  for(const restricted of [{...actor,impersonation:{id:'view'}},{...actor,uiPreview:true},{...actor,disabled:true}])assert.equal(canOpenUserSession(restricted,account),false)
  assert.equal(canOpenUserSession(actor,{...account,disabled:true}),false)
  assert.equal(canOpenUserSession(actor,{...account,id:actor.id}),false)
 }
})

test('Admin user sessions and Super Admin admin sessions verify, extend and reject role escalation',async()=>{
 const f=fixture()
 f.db.workspace_profiles.find(p=>p.id===userID).is_admin=true
 const staffID=randomUUID()
 f.db.workspace_profiles.push({...f.db.workspace_profiles.find(p=>p.id===userID),id:staffID,username:'REGULAR',full_name:'Regular',email:'regular@example.test',is_admin:false})
 f.authUsers.set(staffID,{id:staffID,email:'regular@example.test',password:'example-password'})
 f.grant(staffID,'store/inventory','read')
 const superAdmin=await f.unified.getAccount(adminID),manager=await f.unified.getAccount(userID)
 const saved=structuredClone(f.db.workspace_user_permissions)
 for(const [owner,target] of [[superAdmin,userID],[manager,staffID]]){
  const issued=await f.unified.issueImpersonation(owner,target)
  const viewed=await f.unified.impersonated(owner,issued.token)
  assert.equal(viewed.id,target)
  assert.equal(viewed.impersonation.initiatorRole,owner.admin?'super-admin':'admin')
  assert.equal(viewed.admin,false)
  assert.deepEqual(allowed(catalog.store,'store',viewed).map(p=>p.path),['/inventory'])
  assert.ok(await f.unified.extendImpersonation(viewed,15,Date.now()+28800000))
  await assert.rejects(()=>f.unified.issueImpersonation(viewed,staffID),e=>e.status===403)
  await assert.rejects(()=>f.unified.mutate(viewed,'role',{}),e=>e.status===403)
 }
 assert.deepEqual(f.db.workspace_user_permissions,saved)
 await assert.rejects(()=>f.unified.issueImpersonation(manager,adminID),e=>e.status===403)
 await assert.rejects(()=>f.unified.issueImpersonation(manager,userID),e=>e.status===403)
 const issued=await f.unified.issueImpersonation(manager,staffID)
 const viewed=await f.unified.impersonated(manager,issued.token)
 f.db.workspace_profiles.find(p=>p.id===staffID).is_admin=true
 assert.equal(await f.unified.impersonated(manager,issued.token),null)
 await assert.rejects(()=>f.unified.extendImpersonation(viewed,15,Date.now()+28800000),e=>e.status===401)
 f.db.workspace_profiles.find(p=>p.id===staffID).is_admin=false
 f.db.workspace_profiles.find(p=>p.id===userID).is_admin=false
 assert.equal(await f.unified.impersonated(manager,issued.token),null)
})

test('account reads share only concurrent requests and retry after failure',async()=>{
 const source=readFileSync(new URL('../frontend/src/workspace/shared/account.js',import.meta.url),'utf8').split('export const state =')[0].replace('export function request','function request');
 let calls=0,complete;
 const context={sessionStorage:{getItem:()=>null},window:{},fetch:()=>{calls++;return new Promise(resolve=>{complete=resolve;});}};
 runInNewContext(source+'\nglobalThis.request = request;',context);
 for(const action of ['check','state']){
  const first=context.request(action),second=context.request(action);
  assert.equal(first,second);
  complete({status:200,ok:true,headers:{get:()=> 'application/json'},json:async()=>({id:'admin'})});
  await first;
  const failed=context.request(action);
  assert.notEqual(failed,first);
  complete({status:503,ok:false,headers:{get:()=> 'application/json'},json:async()=>({error:'unavailable'})});
  await assert.rejects(failed,/unavailable/);
  const retry=context.request(action);
  complete({status:200,ok:true,headers:{get:()=> 'application/json'},json:async()=>({id:'admin'})});
  await retry;
 }
 assert.equal(calls,6);
});

test('version lookup matches snapshots and detects external permission changes',async()=>{
 const f=fixture();
 for(const id of [adminID,userID]){
  const actor=await f.unified.getAccount(id);
  const before=await f.unified.version(actor);
  assert.equal(before,(await f.unified.snapshot(actor)).version);
  f.grant(userID,'store/inventory','write');
  const fresh=await f.unified.getAccount(id);
  assert.notEqual(await f.unified.version(fresh),before);
  assert.equal(await f.unified.version(fresh),(await f.unified.snapshot(fresh)).version);
 }
});

test('rapid extension clicks share one request and unlock after success or failure',async()=>{
 const source=readFileSync(new URL('../frontend/src/workspace/shared/account.js',import.meta.url),'utf8').split('export const state =')[0].replace('export function request','function request')
 let calls=0,complete
 const context={sessionStorage:{getItem:()=> 'view-token'},window:{},location:{reload(){assert.fail('unexpected reload')}},fetch:()=>{calls++;return new Promise(resolve=>{complete=resolve})}}
 runInNewContext(source+'\nglobalThis.request = request;',context)
 const first=context.request('extend-impersonation',{minutes:15})
 const second=context.request('extend-impersonation',{minutes:15})
 assert.equal(first,second);assert.equal(calls,1)
 complete({status:200,ok:true,headers:{get:()=> 'application/json'},json:async()=>({expiresAt:'2030-01-01T00:45:00Z',serverNow:0})})
 assert.equal((await first).expiresAt,'2030-01-01T00:45:00Z')
 const failed=context.request('extend-impersonation',{minutes:15})
 assert.equal(calls,2)
 complete({status:409,ok:false,headers:{get:()=> 'application/json'},json:async()=>({error:'Admin expiry reached'})})
 await assert.rejects(failed,/Admin expiry reached/)
 const retry=context.request('extend-impersonation',{minutes:15})
 assert.equal(calls,3)
 complete({status:200,ok:true,headers:{get:()=> 'application/json'},json:async()=>({expiresAt:'2030-01-01T01:15:00Z'})})
 await retry
})

test('an unauthorized request reports expiry without a browser reload or clearing the Admin cookie',async()=>{
 const source=readFileSync(new URL('../frontend/src/workspace/shared/account.js',import.meta.url),'utf8').split('export const state =')[0].replace('export function request','function request');
 const events=[];
 const context={sessionStorage:{getItem:()=> 'view-token',removeItem(){assert.fail('request errors must not discard the view implicitly');}},CustomEvent:class{constructor(type){this.type=type;}},window:{dispatchEvent:event=>events.push(event.type)},location:{reload(){assert.fail('request errors must not reload the page');}},fetch:async()=>({status:401,ok:false,headers:{get:()=> 'application/json'},json:async()=>({error:'Session ended'})})};
 runInNewContext(source+'\nglobalThis.request = request;',context);
 await assert.rejects(()=>context.request('extend-impersonation',{minutes:15}),error=>error.status===401);
 assert.deepEqual(events,['workspace:session-expired']);
});

function fixture(){
 let clock=Date.now()
 const db={workspace_profiles:[],workspace_systems:[],workspace_permission_scopes:[],workspace_permission_actions:[],workspace_user_permissions:[],workspace_impersonation_sessions:[]}
 const authUsers=new Map()
 const failures=new Map()
 const date=()=>new Date(clock).toISOString()
 function addUser(id,username,admin=false){db.workspace_profiles.push({id,username,full_name:username,email:username.toLowerCase()+'@example.test',employee_id:username,phone:admin?'9876543210':'9123456780',is_super_admin:admin,is_active:true,updated_at:date()});authUsers.set(id,{id,email:username.toLowerCase()+'@example.test',password:'example-password'})}
 addUser(adminID,'SUPER_ADMIN',true);addUser(userID,'STAFF')
 for(const [m,pages]of Object.entries(catalog)){
  const systemID=randomUUID();db.workspace_systems.push({id:systemID,code:m,is_active:true})
  for(const p of pages)for(const key of [m+p.path,...(p.tabs||[]).map(t=>m+p.path+'#'+t.id)])db.workspace_permission_scopes.push({id:randomUUID(),system_id:systemID,scope_key:key,is_active:true})
 }
 for(const code of ['read','write','mis','approve','delete','export'])db.workspace_permission_actions.push({id:randomUUID(),code})
 function grant(id,key,...actions){for(const action of actions)db.workspace_user_permissions.push({user_id:id,scope_id:db.workspace_permission_scopes.find(s=>s.scope_key===key).id,action_id:db.workspace_permission_actions.find(a=>a.code===action).id})}
 grant(userID,'store/inventory','read')
 class Query{
  constructor(table){this.table=table;this.filters=[];this.operation='select';this.singleRow=false;this.offset=0;this.end=Infinity}
  select(){return this}
  eq(k,v){this.filters.push(r=>r[k]===v);return this}
  in(k,values){this.filters.push(r=>values.includes(r[k]));return this}
  is(k,v){this.filters.push(r=>(r[k]??null)===v);return this}
  ilike(k,v){this.filters.push(r=>r[k]?.toLowerCase()===v.replaceAll('\\_','_').toLowerCase());return this}
  order(){return this}
  range(a,b){this.offset=a;this.end=b;return this}
  maybeSingle(){this.singleRow=true;return this}
  single(){this.singleRow=true;return this}
  insert(value){this.operation='insert';this.value=Array.isArray(value)?value:[value];return this}
  update(value){this.operation='update';this.value=value;return this}
  delete(){this.operation='delete';return this}
  // oxlint-disable-next-line unicorn/no-thenable -- Supabase query builders are awaitable.
  then(resolve,reject){return Promise.resolve().then(()=>{
   const fault=this.table+':'+this.operation
   if(failures.get(fault)){failures.set(fault,failures.get(fault)-1);return {data:null,error:{message:'simulated failure'}}}
   let result=db[this.table].filter(r=>this.filters.every(f=>f(r)))
   if(this.operation==='insert'){result=this.value.map(r=>({id:randomUUID(),created_at:date(),updated_at:date(),...r}));db[this.table].push(...structuredClone(result))}
   if(this.operation==='update'){result.forEach(r=>Object.assign(r,this.value))}
   if(this.operation==='delete')db[this.table]=db[this.table].filter(r=>!result.includes(r))
   result=structuredClone(result.slice(this.offset,this.end+1))
   return {data:this.singleRow?result[0]||null:result,error:null}
  }).then(resolve,reject)}
 }
 const client={from:table=>new Query(table),auth:{admin:{
  async getUserById(id){const user=authUsers.get(id);return {data:{user:user?{id,email:user.email}:null},error:user?null:{message:'missing'}}},
  async createUser(input){if([...authUsers.values()].some(u=>u.email===input.email))return {error:{message:'duplicate'}};const id=randomUUID();authUsers.set(id,{id,email:input.email,password:input.password});return {data:{user:{id,email:input.email}},error:null}},
  async updateUserById(id,input){const user=authUsers.get(id);if(!user)return {error:{message:'missing'}};Object.assign(user,input);return {data:{user:{id,email:user.email}},error:null}},
  async deleteUser(id){authUsers.delete(id);db.workspace_profiles=db.workspace_profiles.filter(p=>p.id!==id);db.workspace_user_permissions=db.workspace_user_permissions.filter(p=>p.user_id!==id);db.workspace_impersonation_sessions=db.workspace_impersonation_sessions.filter(s=>s.admin_user_id!==id&&s.target_user_id!==id);return {data:{},error:null}},
 }}}
 const signIn=async(email,password)=>{const user=[...authUsers.values()].find(u=>u.email.toLowerCase()===email.toLowerCase()&&u.password===password);return {data:{user:user?{id:user.id,email:user.email}:null},error:user?null:{message:'invalid'}}}
 const unified=createUnifiedAccounts(catalog,{client,signIn,now:()=>clock})
 return {db,unified,authUsers,failures,advance:ms=>{clock+=ms},grant}
}

async function request(auth,action,{body,cookie,view,parsed=false}={}){
 const headers={host:'localhost',origin:'http://localhost','content-type':'application/json',cookie,...(view?{'x-workspace-impersonation':view}:{})}
 const req={method:body?'POST':'GET',url:'/workspace/'+action,headers,...(parsed?{body}:{}),async *[Symbol.asyncIterator](){if(parsed)assert.fail('parsed serverless body must not read the stream');if(body)yield JSON.stringify(body)}}
 const result={headers:{},status:200}
 const res={setHeader(k,v){result.headers[k]=v},writeHead(status,h){result.status=status;Object.assign(result.headers,h)},end(value){result.body=JSON.parse(value)}}
 await auth.api(req,res,action.split('?')[0]);return result
}

test('serverless instances preserve login, refreshed impersonation and Admin return across cold starts',async()=>{
 const f=fixture(),redis=redisFixture()
 const instance=()=>accountsApi('unused',catalog,{unifiedAuth:f.unified,sessionStore:createSessionStore(redis.env,redis),requestPolicy:{secureCookies:true,allowsRequest:()=>true}})
 const first=instance(),second=instance()
 const login=await request(first,'login',{parsed:true,body:{username:'SUPER_ADMIN',password:'example-password'}})
 assert.equal(login.status,200);assert.match(login.headers['Set-Cookie'],/; Secure/)
 const cookie=login.headers['Set-Cookie'].split(';')[0]
 assert.equal((await request(second,'state',{cookie})).body.id,adminID)
 const issued=await request(second,'impersonate',{cookie,body:{userId:userID}})
 assert.equal(issued.status,200)
 const view=issued.body.token
 const extended=await request(instance(),'extend-impersonation',{cookie,view,body:{minutes:15}})
 assert.equal(extended.status,200)
 assert.equal((await request(first,'state',{cookie,view})).body.impersonation.expiresAt,extended.body.expiresAt)
 assert.equal((await request(second,'end-impersonation',{cookie,view,body:{}})).status,200)
 assert.equal((await request(instance(),'state',{cookie,view})).body.id,undefined)
 assert.equal((await request(instance(),'state',{cookie})).body.id,adminID)
 await request(second,'logout',{cookie,body:{}})
 assert.equal((await request(first,'state',{cookie})).body.id,undefined)
 const fresh=await request(first,'login',{body:{username:'SUPER_ADMIN',password:'example-password'}})
 await createSessionStore(redis.env,redis).revokeUser(adminID)
 assert.equal((await request(instance(),'state',{cookie:fresh.headers['Set-Cookie'].split(';')[0]})).body.id,undefined)
})

test('unified login accepts case-insensitive username or Auth email and denies inactive accounts',async()=>{
 const f=fixture()
 assert.equal((await f.unified.authenticate('super_admin','example-password')).id,adminID)
 assert.equal((await f.unified.authenticate('SUPER_ADMIN@example.test','example-password')).id,adminID)
 assert.equal(await f.unified.authenticate('SUPER_ADMIN','wrong'),null)
 f.db.workspace_profiles[0].is_active=false
 await assert.rejects(()=>f.unified.authenticate('SUPER_ADMIN','example-password'),error=>error.status===403&&error.message==='Account deactivated. Contact administrator.')
 assert.equal(await f.unified.authenticate('SUPER_ADMIN','wrong'),null)
 assert.equal(await f.unified.getAccount(adminID),null)
})

test('login reports deactivation only for verified credentials and never issues an inactive session',async()=>{
 const f=fixture(),auth=accountsApi('unused',catalog,{unifiedAuth:f.unified})
 f.db.workspace_profiles[0].is_active=false
 for(const username of ['SUPER_ADMIN','SUPER_ADMIN@example.test']){
  const incorrect=await request(auth,'login',{body:{username,password:'wrong'}})
  assert.equal(incorrect.status,400)
  assert.equal(incorrect.body.error,'Username or password incorrect.')
  assert.equal(incorrect.headers['Set-Cookie'],undefined)
  const inactive=await request(auth,'login',{body:{username,password:'example-password'}})
  assert.equal(inactive.status,403)
  assert.equal(inactive.body.error,'Account deactivated. Contact administrator.')
  assert.equal(inactive.headers['Set-Cookie'],undefined)
 }
 const unknown=await request(auth,'login',{body:{username:'UNKNOWN_USER',password:'example-password'}})
 assert.equal(unknown.status,400)
 assert.equal(unknown.body.error,'Username or password incorrect.')
 assert.equal(unknown.headers['Set-Cookie'],undefined)
})

test('create user saves Auth, profile and exact grants without accepting client admin flags',async()=>{
 const f=fixture(),admin=await f.unified.getAccount(adminID)
 const result=await f.unified.mutate(admin,'user',{version:(await f.unified.snapshot(admin)).version,user:{name:'Created User',username:'CREATED_USER',email:'created@example.test',employee:'CREATED_USER',phone:'8123456780',password:'example-password',admin:true,is_super_admin:true,rights:{'store/create-po':['read'],'store/create-po#revise':['read','write']}}})
 assert.equal(result.user.username,'CREATED_USER');assert.equal(result.user.admin,false)
 assert.equal(f.authUsers.has(result.user.id),true)
 assert.deepEqual(result.user.rights['store/create-po#revise'],['read','write'])
 assert.deepEqual(allowed(catalog.store,'store',result.user)[0].tabs.map(t=>t.id),['revise'])
 assert.equal(JSON.stringify(result).includes('example-password'),false)
 await assert.rejects(()=>f.unified.mutate(admin,'user',{version:'stale',user:{}}),e=>e.status===409)
})

test('user management rejects duplicate mobile numbers across local and +91 formats while allowing own number',async()=>{
 const f=fixture()
 f.db.workspace_profiles.find(p=>p.id===adminID).phone='+919876543210'
 f.db.workspace_profiles.find(p=>p.id===userID).phone='9123456780'
 const admin=await f.unified.getAccount(adminID)
 const staff=await f.unified.getAccount(userID)
 const version=(await f.unified.snapshot(admin)).version
 const before=structuredClone(f.db.workspace_profiles)
 for(const phone of ['9876543210','+919876543210']){
  await assert.rejects(()=>f.unified.mutate(admin,'user',{version,user:{...staff,phone}}),error=>error.message==='Mobile number already belongs to another user.')
 }
 assert.deepEqual(f.db.workspace_profiles,before)
 const saved=await f.unified.mutate(admin,'user',{version,user:{...staff,phone:'+919123456780'}})
 assert.equal(saved.user.phone,'+919123456780')
 await assert.rejects(()=>f.unified.mutate(admin,'user',{version:saved.version,user:{...saved.user,phone:''}}),error=>error.message==='Mobile number is required.')
})

test('Employee ID uniqueness blocks assigning an existing ID to a previously blank user through user and profile updates',async()=>{
 const f=fixture()
 f.db.workspace_profiles.find(p=>p.id===adminID).employee_id='001'
 f.db.workspace_profiles.find(p=>p.id===userID).employee_id=''
 const admin=await f.unified.getAccount(adminID),staff=await f.unified.getAccount(userID)
 const beforeVersion=(await f.unified.snapshot(admin)).version
 const before=structuredClone(f.db.workspace_profiles)
 for(const employee of ['001',' 001 ']){
  await assert.rejects(()=>f.unified.mutate(admin,'user',{version:beforeVersion,user:{...staff,employee}}),error=>error.status===409&&error.message==='Employee ID already belongs to another user.')
 }
 async function updateProfile(employee){
  const actor=await f.unified.getAccount(userID)
  return f.unified.mutate(actor,'profile',{version:(await f.unified.snapshot(actor)).version,user:{...actor,employee}})
 }
 await assert.rejects(()=>updateProfile('001'),error=>error.status===409&&error.message==='Employee ID already belongs to another user.')
 assert.deepEqual(f.db.workspace_profiles,before)
 const saved=await updateProfile('002')
 assert.equal(saved.user.employee,'002')
 const own=await updateProfile('002')
 assert.equal(own.user.employee,'002')
 for(const employee of ['', '   ']) await assert.rejects(()=>updateProfile(employee),error=>error.message==='Employee ID is required.')
})

test('profile mobile edits reject another user number in either +91 format and allow own number',async()=>{
 const f=fixture()
 f.db.workspace_profiles.find(p=>p.id===adminID).phone='+919876543210'
 async function update(phone){
  const actor=await f.unified.getAccount(userID)
  return f.unified.mutate(actor,'profile',{version:(await f.unified.snapshot(actor)).version,user:{...actor,phone}})
 }
 const before=structuredClone(f.db.workspace_profiles)
 for(const phone of ['9876543210','+919876543210']){
  await assert.rejects(()=>update(phone),error=>error.status===409&&error.message==='Mobile number already belongs to another user.')
 }
 assert.deepEqual(f.db.workspace_profiles,before)
 assert.equal((await update('9123456780')).user.phone,'9123456780')
 assert.equal((await update('+919123456780')).user.phone,'+919123456780')
 assert.equal((await update('8123456780')).user.phone,'8123456780')
})

test('Employee ID and mobile number cannot be blank during account creation, editing or profile updates',async()=>{
 const f=fixture(),admin=await f.unified.getAccount(adminID),staff=await f.unified.getAccount(userID)
 const adminVersion=(await f.unified.snapshot(admin)).version,staffVersion=(await f.unified.snapshot(staff)).version
 const before=structuredClone(f.db.workspace_profiles)
 for(const [key,message] of [['employee','Employee ID is required.'],['phone','Mobile number is required.']]){
  for(const value of ['', '   ']){
   for(const [actor,action,user] of [
    [admin,'user',{...staff,[key]:value}],
    [staff,'profile',{...staff,[key]:value}],
    [admin,'user',{name:'New',username:'NEW',email:'new@example.test',employee:'NEW',phone:'8123456780',password:'example-password',rights:{},[key]:value}],
   ]) await assert.rejects(()=>f.unified.mutate(actor,action,{version:actor===admin?adminVersion:staffVersion,user}),error=>error.status===400&&error.message===message)
  }
 }
 assert.deepEqual(f.db.workspace_profiles,before)
 assert.equal(f.authUsers.size,2)
})

test('removing initial account grants persists and immediately denies the normal user session',async()=>{
 const f=fixture(),auth=accountsApi('unused',catalog,{unifiedAuth:f.unified,loadStoreTable:async()=>Response.json([])})
 const login=await request(auth,'login',{body:{username:'SUPER_ADMIN',password:'example-password'}})
 const cookie=login.headers['Set-Cookie'].split(';')[0]
 const state=await request(auth,'state',{cookie})
 const created=await request(auth,'user',{cookie,body:{version:state.body.version,user:{name:'Created User',username:'CREATED_USER',email:'created@example.test',employee:'CREATED_USER',phone:'8123456780',password:'example-password',rights:{'store/inventory':['read']}}}})
 assert.equal(created.status,200)
 const userLogin=await request(auth,'login',{body:{username:'CREATED_USER',password:'example-password'}})
 const userCookie=userLogin.headers['Set-Cookie'].split(';')[0]
 assert.equal((await request(auth,'store-data?page=/inventory&table=inventory',{cookie:userCookie})).status,200)
 const before=await request(auth,'state',{cookie:userCookie})
 const removed=await request(auth,'user',{cookie,body:{version:created.body.version,user:{...created.body.user,rights:{}}}})
 assert.equal(removed.status,200);assert.deepEqual(removed.body.user.rights,{})
 const after=await request(auth,'state',{cookie:userCookie})
 assert.equal(after.body.id,created.body.user.id,'permission edits preserve the active user login')
 assert.notEqual(after.body.version,before.body.version)
 assert.deepEqual(after.body.users[0].rights,{})
 assert.deepEqual((await f.unified.getAccount(created.body.user.id)).rights,{})
 assert.equal((await request(auth,'store-data?page=/inventory&table=inventory',{cookie:userCookie})).status,403)
})

test('module assets follow current grants across shared sessions instead of the login snapshot',async()=>{
 const f=fixture(),redis=redisFixture()
 const instance=()=>accountsApi('unused',catalog,{unifiedAuth:f.unified,sessionStore:createSessionStore(redis.env,redis)})
 const first=instance(),second=instance()
 const login=await request(first,'login',{body:{username:'STAFF',password:'example-password'}})
 const cookie=login.headers['Set-Cookie'].split(';')[0]
 const admin=await f.unified.getAccount(adminID),target=await f.unified.getAccount(userID)
 await f.unified.mutate(admin,'user',{version:(await f.unified.snapshot(admin)).version,user:{...target,rights:{'purchase/indents':['read'],'purchase/indents#history':['read']}}})
 const current=await request(second,'state',{cookie})
 assert.equal(allowed(catalog.purchase,'purchase',current.body.users[0]).length,1,'sidebar receives the new access')
 const assets=await first.session({headers:{cookie}},{assets:true})
 assert.equal(allowed(catalog.purchase,'purchase',assets).length,1,'module HTML/chunks must receive the same access as the sidebar')
 assert.equal(allowed(catalog.store,'store',assets).length,0,'revoked modules must not use stale login grants')
 for(const [module,pages] of Object.entries(catalog)){
  const page=pages.find(page=>page.tabs?.length)
  const rights=Object.fromEntries([module+page.path,...page.tabs.map(tab=>module+page.path+'#'+tab.id)].map(scope=>[scope,['read']]))
  const target=await f.unified.getAccount(userID)
  await f.unified.mutate(admin,'user',{version:(await f.unified.snapshot(admin)).version,user:{...target,rights}})
  const sidebar=(await request(second,'state',{cookie})).body.users[0]
  const assetActor=await first.session({headers:{cookie}},{assets:true})
  assert.deepEqual(allowed(pages,module,assetActor),allowed(pages,module,sidebar),module+' read-only page/tab grants match for assets and sidebar')
  assert.equal(allowed(pages,module,assetActor).length,1)
 }
 f.db.workspace_profiles.find(profile=>profile.id===userID).is_active=false
 assert.equal(await second.session({headers:{cookie}},{assets:true}),null,'disabled accounts cannot load protected module assets')
})

test('ordinary accounts cannot manage users or read another user directory',async()=>{
 const f=fixture(),user=await f.unified.getAccount(userID)
 const snapshot=await f.unified.snapshot(user)
 assert.deepEqual(snapshot.users.map(u=>u.id),[userID])
 await assert.rejects(()=>f.unified.mutate({...user,admin:true},'user',{version:snapshot.version,user:{}}),e=>e.status===403)
 assert.deepEqual(allowed(catalog.orders,'orders',user),[])
})

test('permission failures restore prior grants and rejected child grants do not change accounts',async()=>{
 const f=fixture(),admin=await f.unified.getAccount(adminID)
 const version=(await f.unified.snapshot(admin)).version
 const previous=structuredClone(f.db.workspace_user_permissions)
 const user={id:userID,name:'Staff',username:'STAFF',email:'staff@example.test',employee:'STAFF',phone:'9123456780',rights:{'store/master':['read']}}
 f.failures.set('workspace_user_permissions:insert',1)
 await assert.rejects(()=>f.unified.mutate(admin,'user',{version,user}),e=>e.status===503)
 assert.deepEqual(f.db.workspace_user_permissions.map(({user_id,scope_id,action_id})=>({user_id,scope_id,action_id})),previous)
 await assert.rejects(()=>f.unified.mutate(admin,'user',{version,user:{...user,rights:{'store/create-po#revise':['read']}}}),e=>e.status===400)
 assert.equal(f.authUsers.size,2)
})

test('failed new account setup removes its Auth user and never leaves partial grants',async()=>{
 const f=fixture(),admin=await f.unified.getAccount(adminID)
 f.failures.set('workspace_user_permissions:insert',1)
 await assert.rejects(async()=>f.unified.mutate(admin,'user',{version:(await f.unified.snapshot(admin)).version,user:{name:'New',username:'NEW',email:'new@example.test',employee:'NEW',phone:'8123456780',password:'example-password',rights:{'store/inventory':['read']}}}))
 assert.equal(f.authUsers.size,2);assert.equal(f.db.workspace_profiles.length,2);assert.equal(f.db.workspace_user_permissions.length,1)
})

test('self-service password changes verify the current password',async()=>{
 const f=fixture(),user=await f.unified.getAccount(userID),version=(await f.unified.snapshot(user)).version
 await assert.rejects(()=>f.unified.mutate(user,'password',{version,current:'wrong',password:'new-example-password'}),e=>e.status===400)
 const result=await f.unified.mutate(user,'password',{version,current:'example-password',password:'new-example-password'})
 assert.equal(result.revoke,userID)
 assert.equal((await f.unified.authenticate('STAFF','new-example-password')).id,userID)
})

test('Admin view updates only the viewed profile and password, revokes target logins and preserves the Admin session',async()=>{
 for(const shared of [false,true]){
  const f=fixture(),redis=redisFixture()
  const auth=accountsApi('unused',catalog,{unifiedAuth:f.unified,...(shared?{sessionStore:createSessionStore(redis.env,redis)}:{})})
  const targetLogin=await request(auth,'login',{body:{username:'STAFF',password:'example-password'}})
  const targetCookie=targetLogin.headers['Set-Cookie'].split(';')[0]
  const login=await request(auth,'login',{body:{username:'SUPER_ADMIN',password:'example-password'}})
  const cookie=login.headers['Set-Cookie'].split(';')[0]
  const issued=await request(auth,'impersonate',{cookie,body:{userId:userID}}),view=issued.body.token
  const state=await request(auth,'state',{cookie,view})
  const changed=await request(auth,'password',{cookie,view,body:{version:state.body.version,password:'new-example-password',user:{id:adminID}}})
  assert.equal(changed.status,200);assert.equal(changed.body.user.id,userID)
  assert.equal((await f.unified.authenticate('STAFF','new-example-password')).id,userID)
  assert.equal((await f.unified.authenticate('SUPER_ADMIN','example-password')).id,adminID)
  assert.equal((await request(auth,'state',{cookie:targetCookie})).body.id,undefined)
  assert.equal((await request(auth,'state',{cookie})).body.id,adminID)
  assert.equal((await request(auth,'state',{cookie,view})).body.id,userID)
  const profile=await request(auth,'profile',{cookie,view,body:{version:changed.body.version,user:{...changed.body.user,id:adminID,name:'Updated Staff'}}})
  assert.equal(profile.status,200);assert.equal(profile.body.user.id,userID)
  assert.equal((await f.unified.getAccount(userID)).name,'Updated Staff')
  assert.equal((await f.unified.getAccount(adminID)).name,'SUPER_ADMIN')
  assert.deepEqual((await f.unified.getAccount(userID)).rights,{'store/inventory':['read']})
  assert.ok(!JSON.stringify(changed.body).includes('new-example-password'))
  assert.ok(!JSON.stringify(profile.body).includes('example-password'))
  assert.equal((await request(auth,'end-impersonation',{cookie,view,body:{}})).status,200)
  assert.equal((await request(auth,'state',{cookie})).body.id,adminID)
 }
})

test('Admin view password reset revalidates expiry, revocation, live Admin authority and target binding',async()=>{
 for(const mode of ['expired','revoked','inactive-admin','demoted-admin','inactive-target','wrong-target']){
  const f=fixture(),admin=await f.unified.getAccount(adminID)
  const issued=await f.unified.issueImpersonation(admin,userID)
  const actor=await f.unified.impersonated(admin,issued.token)
  const version=(await f.unified.snapshot(actor)).version
  if(mode==='expired')f.advance(16*60000)
  if(mode==='revoked')f.db.workspace_impersonation_sessions[0].revoked_at=new Date().toISOString()
  if(mode==='inactive-admin')f.db.workspace_profiles.find(p=>p.id===adminID).is_active=false
  if(mode==='demoted-admin')f.db.workspace_profiles.find(p=>p.id===adminID).is_super_admin=false
  if(mode==='inactive-target')f.db.workspace_profiles.find(p=>p.id===userID).is_active=false
  if(mode==='wrong-target')actor.id=adminID
  await assert.rejects(()=>f.unified.mutate(actor,'password',{version,password:'new-example-password'}),e=>e.status===401)
  assert.equal(f.authUsers.get(userID).password,'example-password')
  assert.equal(f.authUsers.get(adminID).password,'example-password')
 }
})

test('impersonation grants actions only on assigned pages/tabs and follows live access removal',async()=>{
 const f=fixture(),admin=await f.unified.getAccount(adminID)
 const result=await f.unified.issueImpersonation(admin,userID)
 assert.notEqual(f.db.workspace_impersonation_sessions[0].token_hash,result.token)
 assert.equal(f.db.workspace_impersonation_sessions[0].token_hash.length,64)
 assert.equal(await f.unified.impersonated(await f.unified.getAccount(userID),result.token),null)
 const viewed=await f.unified.impersonated(admin,result.token)
 assert.equal(viewed.admin,false);assert.equal(viewed.id,userID)
 assert.equal(viewed.systemAdmin,false)
 const saved=structuredClone(f.db.workspace_user_permissions)
 assert.deepEqual(allowed(catalog.store,'store',viewed).map(page=>page.path),['/inventory'])
 assert.deepEqual(allowed(catalog.purchase,'purchase',viewed),[])
 assert.deepEqual(allowed(catalog.orders,'orders',viewed),[])
 for(const action of ['write','mis','approve','delete','export'])requireAction(catalog,viewed,'store','/inventory',action)
 assert.throws(()=>requireAction(catalog,viewed,'store','/master'),e=>e.status===403)
 assert.deepEqual(f.db.workspace_user_permissions,saved)
 const normal=await f.unified.getAccount(userID)
 assert.deepEqual(normal.rights,{'store/inventory':['read']})
 assert.throws(()=>requireAction(catalog,normal,'store','/inventory'),e=>e.status===403)
 f.db.workspace_user_permissions=[]
 assert.throws(()=>requireAction(catalog,{...viewed,rights:{}},'store','/inventory'),e=>e.status===403)
 assert.deepEqual((await f.unified.impersonated(admin,result.token)).rights,{})
 assert.deepEqual((await f.unified.getAccount(userID)).rights,{})
 f.advance(16*60000)
 assert.equal(await f.unified.impersonated(admin,result.token),null)
 await assert.rejects(()=>f.unified.issueImpersonation(viewed,adminID),e=>e.status===403)
})

test('Admin actions and live tab removal stay within assigned scope in all three systems',async()=>{
 const f=fixture(),admin=await f.unified.getAccount(adminID)
 for(const [module,pages] of Object.entries(catalog)){
  const page=pages.find(p=>p.tabs?.filter(t=>!t.parentTab).length>=2)
  const tabs=page.tabs.filter(tab=>!tab.parentTab).slice(0,2)
  const key=module+page.path
  f.grant(userID,key,'read')
  for(const tab of tabs)f.grant(userID,key+'#'+tab.id,'read')
  const issued=await f.unified.issueImpersonation(admin,userID)
  const viewed=await f.unified.impersonated(admin,issued.token)
  const normal=await f.unified.getAccount(userID)
  assert.deepEqual(allowed(pages,module,viewed),allowed(pages,module,normal))
  const visible=allowed(pages,module,viewed)
  const context=session(visible,viewed,module)
  for(const tab of tabs){
   for(const action of ['write','approve','delete','mis','export'])requireAction(catalog,viewed,module,page.path,action,[tab.id])
   assert.throws(()=>requireAction(catalog,normal,module,page.path,'write',[tab.id]),e=>e.status===403)
  }
  if(module==='purchase')for(const permission of page.permissions||[])assert.ok(context.user.actionPermissions.includes(permission))
  else assert.ok(context.moduleAccess[key+'#'+tabs[0].id].includes('write'))
  const removed=key+'#'+tabs[0].id
  const scopeId=f.db.workspace_permission_scopes.find(scope=>scope.scope_key===removed).id
  f.db.workspace_user_permissions=f.db.workspace_user_permissions.filter(grant=>grant.scope_id!==scopeId)
  const refreshed=await f.unified.impersonated(admin,issued.token)
  assert.equal(refreshed.rights[removed],undefined)
  assert.throws(()=>requireAction(catalog,refreshed,module,page.path,'write',[tabs[0].id]),e=>e.status===403)
  requireAction(catalog,refreshed,module,page.path,'write',[tabs[1].id])
 }
})

test('API keeps the admin cookie separate from user views and immediately blocks revoked access',async()=>{
 const f=fixture(),auth=accountsApi('unused',catalog,{unifiedAuth:f.unified,loadStoreTable:async()=>Response.json([{id:1}])})
 const login=await request(auth,'login',{body:{username:'SUPER_ADMIN',password:'example-password'}})
 assert.equal(login.status,200)
 const cookie=login.headers['Set-Cookie'].split(';')[0]
 const state=await request(auth,'state',{cookie})
 assert.equal(state.body.unifiedLogin,true);assert.equal(state.body.users.length,2)
 const issued=await request(auth,'impersonate',{cookie,body:{userId:userID}})
 assert.equal(issued.status,200)
 const view=issued.body.token
 const viewState=await request(auth,'state',{cookie,view})
 assert.equal(viewState.body.id,userID);assert.equal(viewState.body.users.length,1)
 assert.equal((await request(auth,'user',{cookie,view,body:{version:viewState.body.version,user:{}}})).status,403)
 assert.equal((await request(auth,'store-data?page=/inventory&table=inventory',{cookie,view})).status,200)
 assert.equal((await request(auth,'store-data?page=/master&table=master',{cookie,view})).status,403)
 f.db.workspace_user_permissions=[]
 const updated=await request(auth,'state',{cookie,view})
 assert.notEqual(updated.body.version,viewState.body.version)
 assert.deepEqual(updated.body.users[0].rights,{})
 assert.equal((await request(auth,'store-data?page=/inventory&table=inventory',{cookie,view})).status,403)
 assert.equal((await request(auth,'end-impersonation',{cookie,view,body:{}})).status,200)
 assert.equal((await request(auth,'state',{cookie,view})).body.id,undefined)
 assert.equal((await request(auth,'state',{cookie})).body.id,adminID)
 f.db.workspace_profiles[0].is_active=false
 assert.equal((await request(auth,'state',{cookie})).body.id,undefined)
})

test('Purchase hydration omits unrelated datasets and source user directories',()=>{
 const data={INDENT:[1],ACCOUNTS:[2],'Manage Users':[['private']]}
 const snapshot={data,purchaseReturns:[3],debitNotes:[4],fullkitting:[5]}
 const filtered=filterPurchaseData(snapshot,[{path:'/indents'}])
 assert.deepEqual(filtered.data,{INDENT:[1]});assert.deepEqual(filtered.purchaseReturns,[])
 assert.equal('Manage Users' in filterPurchaseData(snapshot,[{path:'/'}]).data,false)
})

test('extension updates the same row, survives refresh, caps at Admin expiry and rejects stale duplicates',async()=>{
 const f=fixture(),admin=await f.unified.getAccount(adminID)
 const issued=await f.unified.issueImpersonation(admin,userID)
 const initial=Date.parse(issued.expiresAt),limit=initial+20*60000
 const actor=await f.unified.impersonated(admin,issued.token)
 const results=await Promise.allSettled([f.unified.extendImpersonation(actor,15,limit),f.unified.extendImpersonation(actor,15,limit)])
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
 assert.equal(results.find(r=>r.status==='fulfilled').value.expiresAt,new Date(initial+15*60000).toISOString())
 assert.equal(f.db.workspace_impersonation_sessions.length,1)
 const refreshed=await f.unified.impersonated(admin,issued.token)
 assert.equal(refreshed.impersonation.expiresAt,new Date(initial+15*60000).toISOString())
 assert.equal(typeof refreshed.impersonation.serverNow,'number')
 const capped=await f.unified.extendImpersonation(refreshed,15,limit)
 assert.equal(Date.parse(capped.expiresAt),limit)
 await assert.rejects(()=>f.unified.extendImpersonation({...refreshed,impersonation:{...refreshed.impersonation,expiresAt:capped.expiresAt}},15,limit),e=>e.status===409)
})

test('extension rejects expired, revoked, inactive, invalid and unauthorized sessions',async()=>{
 for(const mode of ['expired','revoked','inactive','admin-expired','minutes']){
  const f=fixture(),admin=await f.unified.getAccount(adminID)
  const issued=await f.unified.issueImpersonation(admin,userID)
  const actor=await f.unified.impersonated(admin,issued.token)
  if(mode==='expired')f.advance(16*60000)
  if(mode==='revoked')await f.unified.endImpersonation(actor)
  if(mode==='inactive')f.db.workspace_profiles[0].is_active=false
  await assert.rejects(()=>f.unified.extendImpersonation(actor,mode==='minutes'?30:15,mode==='admin-expired'?0:Date.now()+28800000))
 }
 const f=fixture(),auth=accountsApi('unused',catalog,{unifiedAuth:f.unified})
 const login=await request(auth,'login',{body:{username:'SUPER_ADMIN',password:'example-password'}})
 const cookie=login.headers['Set-Cookie'].split(';')[0]
 const issued=await request(auth,'impersonate',{cookie,body:{userId:userID}}),view=issued.body.token
 assert.equal(Date.parse(issued.body.expiresAt)-issued.body.serverNow,15*60000)
 for(const opts of [{},{cookie},{cookie,view:'a'.repeat(64)},{view}])assert.ok((await request(auth,'extend-impersonation',{...opts,body:{minutes:15}})).status>=400)
 const extended=await request(auth,'extend-impersonation',{cookie,view,body:{minutes:15}})
 assert.equal(extended.status,200)
 assert.equal(Date.parse(extended.body.expiresAt)-Date.parse(issued.body.expiresAt),15*60000)
 assert.equal((await request(auth,'state',{cookie,view})).body.impersonation.expiresAt,extended.body.expiresAt)
 const otherLogin=await request(auth,'login',{body:{username:'SUPER_ADMIN',password:'example-password'}})
 assert.equal((await request(auth,'extend-impersonation',{cookie:otherLogin.headers['Set-Cookie'].split(';')[0],view,body:{minutes:15}})).status,401)
 assert.equal((await request(auth,'end-impersonation',{cookie,view,body:{}})).status,200)
 assert.equal((await request(auth,'extend-impersonation',{cookie,view,body:{minutes:15}})).status,401)
 assert.equal((await request(auth,'state',{cookie})).body.id,adminID)
})

test('50 minutes plus 15 warns; after countdown reaches 45 minutes the same session extends',async()=>{
 const f=fixture(),auth=accountsApi('unused',catalog,{unifiedAuth:f.unified})
 const login=await request(auth,'login',{body:{username:'SUPER_ADMIN',password:'example-password'}})
 const cookie=login.headers['Set-Cookie'].split(';')[0]
 const issued=await request(auth,'impersonate',{cookie,body:{userId:userID}})
 const view=issued.body.token
 let first
 for(let i=0;i<3;i++){
  first=await request(auth,'extend-impersonation',{cookie,view,body:{minutes:15}})
  assert.equal(first.status,200)
 }
 f.advance(10*60000)
 const second=await request(auth,'extend-impersonation',{cookie,view,body:{minutes:15}})
 assert.equal(second.status,409)
 assert.match(second.body.error,/maximum of 60 minutes remaining/)
 assert.equal(f.db.workspace_impersonation_sessions[0].expires_at,first.body.expiresAt)
 assert.equal(f.db.workspace_impersonation_sessions.length,1)
 f.advance(5*60000)
 const allowed=await request(auth,'extend-impersonation',{cookie,view,body:{minutes:15}})
 assert.equal(allowed.status,200)
 assert.equal(Date.parse(allowed.body.expiresAt)-allowed.body.serverNow,60*60000)
 assert.equal(Date.parse(allowed.body.expiresAt)-Date.parse(first.body.expiresAt),15*60000)
 assert.equal(f.db.workspace_impersonation_sessions.length,1)
 assert.equal((await request(auth,'state',{cookie})).body.id,adminID)
})

test('account versions ignore view clocks and expiry; other user logins preserve existing sessions',async()=>{
 const f=fixture(),auth=accountsApi('unused',catalog,{unifiedAuth:f.unified});
 const login=await request(auth,'login',{body:{username:'SUPER_ADMIN',password:'example-password'}});
 const cookie=login.headers['Set-Cookie'].split(';')[0];
 const adminVersion=(await request(auth,'check',{cookie})).body.version;
 await request(auth,'login',{body:{username:'STAFF',password:'example-password'}});
 assert.equal((await request(auth,'check',{cookie})).body.id,adminID);
 assert.equal((await request(auth,'check',{cookie})).body.version,adminVersion);
 const issued=await request(auth,'impersonate',{cookie,body:{userId:userID}}),view=issued.body.token;
 const first=(await request(auth,'check',{cookie,view})).body;
 f.advance(1000);
 const next=(await request(auth,'check',{cookie,view})).body;
 assert.equal(next.version,first.version);
 assert.notEqual(next.impersonation.serverNow,first.impersonation.serverNow);
 await request(auth,'extend-impersonation',{cookie,view,body:{minutes:15}});
 assert.equal((await request(auth,'check',{cookie,view})).body.version,first.version);
})

test('Super Admin can promote and demote both administrator roles without changing grants',async()=>{
 const f=fixture(),admin=await f.unified.getAccount(adminID)
 const grants=structuredClone(f.db.workspace_user_permissions)
 for(const role of ['admin','super-admin','user']){
  const result=await f.unified.mutate(admin,'role',{version:(await f.unified.snapshot(admin)).version,user:{id:userID},role})
  assert.equal(result.user.admin,role==='super-admin')
  assert.equal(result.user.systemAdmin,role==='admin')
  assert.equal(result.revoke,userID)
  const fresh=await f.unified.getAccount(userID)
  assert.equal(fresh.admin,role==='super-admin');assert.equal(fresh.systemAdmin,role==='admin')
  assert.deepEqual(f.db.workspace_user_permissions,grants)
 }
})

test('role changes reject ordinary users, Admins, forged roles, self-demotion and impersonation',async()=>{
 const f=fixture(),admin=await f.unified.getAccount(adminID),user=await f.unified.getAccount(userID)
 const body={version:(await f.unified.snapshot(user)).version,user:{id:adminID},role:'user'}
 await assert.rejects(()=>f.unified.mutate({...user,admin:true,systemAdmin:true},'role',body),e=>e.status===403)
 f.db.workspace_profiles[1].is_admin=true
 const manager=await f.unified.getAccount(userID)
 await assert.rejects(async()=>f.unified.mutate(manager,'role',{...body,version:(await f.unified.snapshot(manager)).version}),e=>e.status===403)
 for(const [id,role] of [[adminID,'user'],[userID,'owner']])await assert.rejects(async()=>f.unified.mutate(admin,'role',{version:(await f.unified.snapshot(admin)).version,user:{id},role}))
 await assert.rejects(async()=>f.unified.mutate({...admin,impersonation:{id:'view'}},'role',{...body,version:(await f.unified.snapshot(admin)).version}),e=>e.status===403)
 assert.equal(f.db.workspace_profiles[0].is_super_admin,true)
})

test('Admin uses assigned system access and manages regular users without granting excess permissions',async()=>{
 const f=fixture()
 f.db.workspace_profiles[1].is_admin=true
 const manager=await f.unified.getAccount(userID)
 assert.equal((await f.unified.snapshot(manager)).users.length,2)
 assert.deepEqual(allowed(catalog.orders,'orders',manager),[])
 assert.deepEqual(allowed(catalog.store,'store',manager).map(p=>p.path),['/inventory'])
 const version=()=>f.unified.snapshot(manager).then(s=>s.version)
 const input={name:'New User',username:'NEW_USER',email:'new@example.test',employee:'NEW_USER',phone:'8123456780',password:'example-password',rights:{'store/inventory':['read']},admin:true,systemAdmin:true}
 const created=await f.unified.mutate(manager,'user',{version:await version(),user:input})
 assert.equal(created.user.admin,false);assert.equal(created.user.systemAdmin,false)
 await assert.rejects(async()=>f.unified.mutate(manager,'user',{version:await version(),user:{...input,id:created.user.id,rights:{'store/master':['read']}}}),e=>e.status===403)
 await assert.rejects(async()=>f.unified.mutate(manager,'delete',{version:await version(),user:{id:adminID}}),e=>e.status===403)
 await assert.rejects(async()=>f.unified.mutate(manager,'delete',{version:await version(),user:{id:userID}}),e=>e.status===403)
 const admin=await f.unified.getAccount(adminID)
 const issued=await f.unified.issueImpersonation(admin,userID)
 assert.equal((await f.unified.impersonated(admin,issued.token)).id,userID)
})

test('role API invalidates target logins and user-view tokens while preserving the acting Super Admin',async()=>{
 const f=fixture(),auth=accountsApi('unused',catalog,{unifiedAuth:f.unified})
 const login=await request(auth,'login',{body:{username:'SUPER_ADMIN',password:'example-password'}})
 const cookie=login.headers['Set-Cookie'].split(';')[0]
 const targetLogin=await request(auth,'login',{body:{username:'STAFF',password:'example-password'}})
 const targetCookie=targetLogin.headers['Set-Cookie'].split(';')[0]
 const issued=await request(auth,'impersonate',{cookie,body:{userId:userID}})
 const version=(await request(auth,'state',{cookie})).body.version
 assert.equal((await request(auth,'role',{cookie,view:issued.body.token,body:{version,user:{id:userID},role:'super-admin'}})).status,403)
 const changed=await request(auth,'role',{cookie,body:{version,user:{id:userID},role:'admin'}})
 assert.equal(changed.status,200);assert.equal(changed.body.user.systemAdmin,true)
 assert.equal((await request(auth,'state',{cookie:targetCookie})).body.id,undefined)
 assert.equal((await request(auth,'state',{cookie,view:issued.body.token})).body.id,undefined)
 assert.equal((await request(auth,'state',{cookie})).body.id,adminID)
 assert.ok(f.db.workspace_impersonation_sessions[0].revoked_at)
 const stale=await request(auth,'role',{cookie,body:{version,user:{id:userID},role:'super-admin'}})
 assert.equal(stale.status,409)
})

test('temporary business access cannot be forged by a normal user and ends when the original Admin loses authority',async()=>{
 const f=fixture()
 let writes=0
 const executeBusinessAction=async(actor,input)=>{requireAction(catalog,actor,input.module,input.page);writes++;return {status:200,headers:{},body:'{}'}}
 const auth=accountsApi('unused',catalog,{unifiedAuth:f.unified,executeBusinessAction})
 const body={module:'store',page:'/inventory',path:'/rest/v1/inventory',method:'POST',payload:{item_name:'Fixture'},admin:true,rights:{'store/inventory':['read','write']},impersonation:{adminId:adminID}}
 const userLogin=await request(auth,'login',{body:{username:'STAFF',password:'example-password'}})
 const userCookie=userLogin.headers['Set-Cookie'].split(';')[0]
 assert.equal((await request(auth,'business-action',{cookie:userCookie,body})).status,403)
 const login=await request(auth,'login',{body:{username:'SUPER_ADMIN',password:'example-password'}})
 const cookie=login.headers['Set-Cookie'].split(';')[0]
 const issued=await request(auth,'impersonate',{cookie,body:{userId:userID}})
 assert.equal((await request(auth,'business-action',{cookie:userCookie,view:issued.body.token,body})).status,401)
 assert.equal((await request(auth,'business-action',{cookie,view:issued.body.token,body})).status,200)
 f.db.workspace_profiles.find(profile=>profile.id===adminID).is_super_admin=false
 assert.equal((await request(auth,'business-action',{cookie,view:issued.body.token,body})).status,401)
 assert.equal(writes,1)
 assert.deepEqual((await f.unified.getAccount(userID)).rights,{'store/inventory':['read']})
})

test('business actions use the live Unified actor and reject expired impersonation or missing login',async()=>{
 const f=fixture(),actors=[]
 const executeBusinessAction=async(actor,input)=>{requireAction(catalog,actor,input.module,input.page);actors.push({id:actor.id,rights:structuredClone(actor.rights),module:input.module});return {status:201,headers:{'content-type':'application/json'},body:'{"success":true}'}}
 executeBusinessAction.origins=()=>({store:'https://store-fixture.supabase.co'})
 const auth=accountsApi('unused',catalog,{unifiedAuth:f.unified,executeBusinessAction})
 const body={module:'store',page:'/inventory',path:'/rest/v1/inventory',method:'POST',payload:{item_name:'Fixture'}}
 assert.equal((await request(auth,'business-action',{body})).status,401)
 const login=await request(auth,'login',{body:{username:'SUPER_ADMIN',password:'example-password'}})
 const cookie=login.headers['Set-Cookie'].split(';')[0]
 assert.equal((await request(auth,'state',{cookie})).body.liveBusiness,true)
 const issued=await request(auth,'impersonate',{cookie,body:{userId:userID}}),view=issued.body.token
 assert.equal((await request(auth,'business-action',{cookie,view,body})).status,200)
 assert.equal(actors[0].id,userID)
 assert.deepEqual(actors[0].rights['store/inventory'],['read','write','mis','approve','delete','export'])
 f.db.workspace_user_permissions=[]
 assert.equal((await request(auth,'business-action',{cookie,view,body})).status,403)
 await request(auth,'end-impersonation',{cookie,view,body:{}})
 assert.equal((await request(auth,'business-action',{cookie,view,body})).status,401)
 const fresh=await request(auth,'impersonate',{cookie,body:{userId:userID}})
 f.advance(16*60000)
 assert.equal((await request(auth,'business-action',{cookie,view:fresh.body.token,body})).status,401)
 assert.equal(actors.length,1)
})
