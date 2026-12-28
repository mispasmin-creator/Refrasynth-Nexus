import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {runtimeConfig} from '../backend/runtime-config.mjs'
import {createSessionStore} from '../backend/auth/session-store.mjs'
import {sendJSON} from '../backend/http-json.mjs'
import {createUploadActions} from '../backend/database/uploads.mjs'
import {redisFixture} from './session-fixture.mjs'

test('theme switching is opt-in and only a true environment value enables it',()=>{
 for(const value of [undefined,'','false','0','1','yes'])assert.equal(runtimeConfig({env:{THEME_MODE:value}}).themeModeEnabled,false);
 for(const value of ['true','TRUE',' true '])assert.equal(runtimeConfig({env:{THEME_MODE:value}}).themeModeEnabled,true);
});

test('production trusts HTTPS deployment hosts and same-origin writes; local ports remain usable',()=>{
 const local=runtimeConfig({env:{},source:true})
 assert.equal(local.port,4179);assert.equal(local.secureCookies,false)
 assert.equal(local.allowsHost('127.0.0.1:4179'),true)
 const config=runtimeConfig({env:{VERCEL:'1',VERCEL_URL:'preview.vercel.app',APP_ORIGIN:'https://app.example.test'}})
 assert.equal(config.secureCookies,true)
 assert.equal(config.allowsHost('preview.vercel.app'),true)
 for(const origin of ['https://evil.test','http://app.example.test',undefined])assert.equal(config.allowsRequest({headers:{host:'app.example.test',origin}}),false)
 assert.equal(config.allowsRequest({headers:{host:'app.example.test',origin:'https://app.example.test'}}),true)
 assert.equal(config.allowsRequest({headers:{host:'preview.vercel.app',origin:'https://app.example.test'}}),false)
 assert.throws(()=>runtimeConfig({env:{NODE_ENV:'production'}}),/APP_ORIGIN/)
 assert.throws(()=>runtimeConfig({env:{NODE_ENV:'production',APP_ORIGIN:'http://app.example.test'}}),/HTTPS/)
})

test('independent instances share hashed sessions, view bindings, revocation and original expiry',async()=>{
 const f=redisFixture(),a=createSessionStore(f.env,f),b=createSessionStore(f.env,f)
 const until=f.now()+60000
 await a.set('cookie-secret',{id:'admin',until,views:new Set()})
 await a.addView('cookie-secret','view-secret',until)
 const restored=await b.get('cookie-secret')
 assert.equal(restored.id,'admin');assert.equal(b.hasView(restored,'view-secret'),true)
 assert.equal(b.hasView(restored,'wrong-view'),false)
 assert.equal(JSON.stringify([...f.data]).includes('cookie-secret'),false)
 assert.equal(JSON.stringify([...f.data.values()].map(v=>v instanceof Set?[...v]:v)).includes('view-secret'),false)
 await b.revokeUser('admin');assert.equal(await a.get('cookie-secret'),undefined)
 await a.set('fresh',{id:'admin',until,views:new Set()});f.advance(60001)
 assert.equal(await b.get('fresh'),undefined)
})

test('shared throttling, upload records and account locks work across instances',async()=>{
 const f=redisFixture(),a=createSessionStore(f.env,f),b=createSessionStore(f.env,f)
 for(let i=0;i<6;i++)assert.equal(await (i%2?a:b).allowAttempt('fixture-user'),true)
 assert.equal(await a.allowAttempt('fixture-user'),false)
 f.advance(60001);assert.equal(await b.allowAttempt('fixture-user'),true)
 await a.putUpload('ticket',{user:'fixture'});assert.deepEqual(await b.getUpload('ticket'),{user:'fixture'})
 await b.deleteUpload('ticket');assert.equal(await a.getUpload('ticket'),null)
 let release,entered
 const ready=new Promise(resolve=>{entered=resolve})
 const held=a.exclusive(async()=>{entered();await new Promise(resolve=>{release=resolve})})
 await ready;await assert.rejects(()=>b.exclusive(()=>assert.fail('lock bypassed')),e=>e.status===409)
 release();await held;assert.equal(await b.exclusive(()=>42),42)
})

test('Redis misconfiguration and outages fail closed',async()=>{
 assert.equal(createSessionStore({}),null)
 assert.throws(()=>createSessionStore({SESSION_REDIS_REST_URL:'http://unsafe.test',SESSION_REDIS_REST_TOKEN:'fixture'}))
 const store=createSessionStore(redisFixture().env,{fetcher:async()=>{throw Error('private connection details')}})
 await assert.rejects(()=>store.get('fixture'),e=>e.status===503&&!e.message.includes('private'))
})

test('large JSON streams with backpressure and preserves Unicode',async()=>{
 const response=new EventEmitter(),chunks=[]
 let writes=0,ended=false
 Object.assign(response,{writeHead(status){assert.equal(status,200)},write(chunk){chunks.push(chunk);if(++writes===1){queueMicrotask(()=>response.emit('drain'));return false}return true},end(){ended=true}})
 const value={data:'हिंदी🙂'.repeat(100000)}
 await sendJSON(response,value)
 assert.equal(ended,true);assert.ok(writes>1)
 assert.deepEqual(JSON.parse(Buffer.concat(chunks).toString()),value)
})

function uploads(){
 let clock=Date.now(),calls=0
 const catalog={store:[{path:'/inventory'}],purchase:[{path:'/indents'}]}
 const actor={id:'fixture-user',unified:true,rights:{'store/inventory':['read','write'],'purchase/indents':['read','write']}}
 const environment=()=>({STORE_SUPABASE_URL:'https://fixture.supabase.co',STORE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',PURCHASE_SUPABASE_URL:'https://fixture.supabase.co',PURCHASE_SUPABASE_SECRET_KEY:'sb_secret_fixture'})
 const clientFactory=()=>({from:()=>({select(){return this},eq(){return this},single:async()=>({data:{id:'fixture-firm'}})}),storage:{from:bucket=>({
  createSignedUploadUrl:async path=>{calls++;return {data:{signedUrl:'https://fixture.supabase.co/storage/v1/object/upload/sign/'+bucket+'/'+path+'?token=fixture'}}},
  createSignedUrl:async path=>({data:{signedUrl:'https://fixture.supabase.co/storage/v1/object/sign/'+bucket+'/'+path+'?token=fixture'}}),
 })}})
 return {actor,action:createUploadActions(catalog,{environment,clientFactory,now:()=>clock}),advance:ms=>{clock+=ms},calls:()=>calls}
}

test('signed upload tickets enforce permissions, destination, ownership, expiry and single completion',async()=>{
 const f=uploads(),input={module:'store',page:'/inventory',bucket:'images',path:'folder/file.bin',fileName:'file.bin',size:8}
 const ticket=await f.action(f.actor,'upload-ticket',input)
 assert.equal(ticket.method,'PUT');assert.equal(ticket.bucket,'images')
 await assert.rejects(()=>f.action({...f.actor,id:'other'},'upload-finish',{id:ticket.id}),e=>e.status===403)
 const result=await f.action(f.actor,'upload-finish',{id:ticket.id})
 assert.equal(result.success,true);assert.equal(result.fileId,'images/folder/file.bin')
 await assert.rejects(()=>f.action(f.actor,'upload-finish',{id:ticket.id}),e=>e.status===403)
 const pending=await f.action(f.actor,'upload-ticket',input);f.advance(900001)
 await assert.rejects(()=>f.action(f.actor,'upload-finish',{id:pending.id}),e=>e.status===403)
 const before=f.calls()
 for(const actor of [{...f.actor,rights:{'store/inventory':['read']}},{...f.actor,uiPreview:true}])await assert.rejects(()=>f.action(actor,'upload-ticket',input),e=>e.status===403)
 for(const bad of [{path:'../escape'},{bucket:'private'},{size:26*1024*1024}])await assert.rejects(()=>f.action(f.actor,'upload-ticket',{...input,...bad}),e=>e.status===400)
 assert.equal(f.calls(),before)
 const purchase=await f.action(f.actor,'upload-ticket',{...input,module:'purchase',page:'/indents',contentType:'application/pdf'})
 assert.equal(purchase.bucket,'purchase-documents');assert.ok(purchase.path.startsWith('fixture-firm/uploads/'))
})
