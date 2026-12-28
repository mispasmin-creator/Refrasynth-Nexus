import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {accountsApi} from '../backend/auth/accounts.mjs'
import catalog from '../backend/navigation/catalog.mjs'

async function request(auth,action,{body,cookie}={}){
 const headers={host:'localhost',origin:'http://localhost','content-type':'application/json',cookie}
 const req={method:body?'POST':'GET',url:'/workspace/'+action,headers,async *[Symbol.asyncIterator](){if(body)yield JSON.stringify(body)}}
 const result={headers:{},status:200}
 const res={setHeader(name,value){result.headers[name]=value},writeHead(status,values){result.status=status;Object.assign(result.headers,values)},end(value){result.body=JSON.parse(value)}}
 await auth.api(req,res,action.split('?')[0])
 return result
}

test('public and signed-in bootstrap expose only the configured theme boolean',async()=>{
 for(const enabled of [false,true]){
  const auth=accountsApi(mkdtempSync(join(tmpdir(),'rs-theme-')),catalog,{
   requestPolicy:{themeModeEnabled:enabled,allowsRequest:req=>req.headers.origin==='http://localhost'},
   externalAuth:{loginSource:'orders',sources:{orders:'orders'},authenticate:async()=>({id:'theme-test',accountSource:'orders',rights:{}})},
  });
  assert.equal((await request(auth,'state')).body.themeModeEnabled,enabled);
  const login=await request(auth,'login',{body:{username:'fixture',password:'example-password'}});
  assert.equal(login.status,200);
  const cookie=login.headers['Set-Cookie'].split(';')[0];
  assert.equal((await request(auth,'state',{cookie})).body.themeModeEnabled,enabled);
 }
});

test('local permission edits preserve user sessions while password resets and disabling still revoke them',async()=>{
 const auth=accountsApi(mkdtempSync(join(tmpdir(),'rs-access-')),catalog)
 const setup=await request(auth,'setup',{body:{name:'Fixture Admin',username:'admin',password:'example-password'}})
 assert.equal(setup.status,200)
 const cookie=setup.headers['Set-Cookie'].split(';')[0]
 const state=await request(auth,'state',{cookie})
 const created=await request(auth,'user',{cookie,body:{version:state.body.version,user:{name:'Fixture Staff',username:'staff',password:'example-password',rights:{'store/inventory':['read']}}}})
 assert.equal(created.status,200)
 const login=await request(auth,'login',{body:{username:'staff',password:'example-password'}})
 const userCookie=login.headers['Set-Cookie'].split(';')[0]
 let result=await request(auth,'user',{cookie,body:{version:created.body.version,user:{...created.body.user,rights:{}}}})
 assert.equal(result.status,200)
 const changed=await request(auth,'state',{cookie:userCookie})
 assert.equal(changed.body.id,created.body.user.id)
 assert.deepEqual(changed.body.users[0].rights,{})
 result=await request(auth,'user',{cookie,body:{version:result.body.version,user:{...result.body.user,rights:{'store/inventory':['read','write']}}}})
 assert.equal((await request(auth,'state',{cookie:userCookie})).body.id,created.body.user.id)
 result=await request(auth,'user',{cookie,body:{version:result.body.version,user:{...result.body.user,password:'new-example-password'}}})
 assert.equal(result.status,200)
 assert.equal((await request(auth,'state',{cookie:userCookie})).body.id,undefined)
 assert.equal((await request(auth,'state',{cookie})).body.id,state.body.id)
 const next=await request(auth,'login',{body:{username:'staff',password:'new-example-password'}})
 assert.equal(next.status,200)
 const nextCookie=next.headers['Set-Cookie'].split(';')[0]
 result=await request(auth,'user',{cookie,body:{version:result.body.version,user:{...result.body.user,disabled:true}}})
 assert.equal(result.status,200)
 assert.equal((await request(auth,'state',{cookie:nextCookie})).body.id,undefined)
})

test('only development admin sessions can read all three connected systems',async()=>{
 for(const source of Object.keys(catalog))for(const mode of ['preview','production','ordinary']){
  const auth=accountsApi(mkdtempSync(join(tmpdir(),'rs-preview-')),catalog,{
   adminUiPreview:mode!=='production',
   externalAuth:{loginSource:source,sources:{[source]:source},authenticate:async()=>({id:'test',accountSource:source,systemAdmin:mode!=='ordinary',businessDataAllowed:false,rights:{}})},
   loadOrdersData:async()=>[{id:'orders-record'}],
   loadStoreTable:async()=>Response.json([{id:'store-record'}]),
   loadPurchaseData:async()=>({data:{INDENT:[['purchase-record']]}}),
  })
  const login=await request(auth,'login',{body:{username:'admin',password:'example-password'}})
  assert.equal(login.status,200)
  const cookie=login.headers['Set-Cookie'].split(';')[0]
  for(const route of ['orders-data?page=/orders&dataset=orders','store-data?page=/master&table=master','purchase-data?page=/']){
   const result=await request(auth,route,{cookie})
   assert.equal(result.status,mode==='preview'?200:403,source+' '+mode+' '+route)
  }
  assert.equal((await request(auth,'purchase-data?page=/not-a-page',{cookie})).status,403)
  assert.equal((await request(auth,'purchase-data?page=/')).status,401)
 }
})
