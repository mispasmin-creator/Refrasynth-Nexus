import test from 'node:test'
import assert from 'node:assert/strict'
import {createSupabaseSessionStore} from '../backend/auth/supabase-session-store.mjs'
import {createWorkspaceSessionStore} from '../backend/auth/session-store.mjs'

const env={STORE_SUPABASE_URL:'https://fixture.supabase.co',UNIFIED_SUPABASE_SECRET_KEY:'sb_secret_fixture'}
test('production defaults to Supabase, Redis stays opt-in/compatible, local memory is preserved',()=>{
 assert.equal(createWorkspaceSessionStore(env,{production:true}).provider,'supabase')
 assert.equal(createWorkspaceSessionStore(env),null)
 assert.equal(createWorkspaceSessionStore({...env,SESSION_STORE:'supabase'}).provider,'supabase')
 assert.equal(createWorkspaceSessionStore({SESSION_REDIS_REST_URL:'https://redis.example.test',SESSION_REDIS_REST_TOKEN:'fixture'},{production:true}).provider,'redis')
 assert.throws(()=>createWorkspaceSessionStore({...env,SESSION_STORE:'memory'},{production:true}),/only available locally/)
 assert.throws(()=>createWorkspaceSessionStore({...env,SESSION_STORE:'typo'}))
})
test('Supabase sessions reject public keys and unsafe destinations before making requests',()=>{
 for(const bad of [{}, {...env,STORE_SUPABASE_URL:'http://fixture.supabase.co'}, {...env,STORE_SUPABASE_URL:'https://evil.test'}, {...env,UNIFIED_SUPABASE_SECRET_KEY:'sb_publishable_fixture'}])assert.throws(()=>createSupabaseSessionStore(bad))
})
test('missing migration, outages and malformed RPC responses fail closed without private details',async()=>{
 for(const fetcher of [async()=>Response.json({message:'private table details'},{status:404}),async()=>{throw Error('private network details')},async()=>Response.json([])]){
  const store=createSupabaseSessionStore(env,{fetcher})
  await assert.rejects(()=>store.get('fixture-cookie'),e=>e.status===503&&!e.message.includes('private'))
 }
 const store=createSupabaseSessionStore(env,{fetcher:async()=>Response.json('unexpected')})
 await assert.rejects(()=>store.allowAttempt('user'),e=>e.status===503)
 await assert.rejects(()=>store.exclusive(()=>assert.fail('unconfirmed lock bypassed')),e=>e.status===503)
})
test('Supabase requests keep secrets server-side, hash identifiers and never extend original login expiry',async()=>{
 const calls=[]
 const store=createSupabaseSessionStore(env,{fetcher:async(url,options)=>{calls.push({url:String(url),headers:options.headers,input:JSON.parse(options.body)});return Response.json(true)}})
 const until=Date.now()+60000
 await store.set('raw-cookie',{id:'fixture-admin',until,views:new Set(['raw-view'])})
 await store.addView('raw-cookie','raw-view',until+900000)
 assert.equal(calls[0].headers.apikey,'sb_secret_fixture')
 assert.equal(JSON.stringify(calls.map(call=>call.input)).includes('raw-cookie'),false)
 assert.equal(JSON.stringify(calls.map(call=>call.input)).includes('raw-view'),false)
 assert.equal(calls[0].input.p_payload.record.until,until)
 assert.deepEqual(Object.keys(calls[1].input.p_payload),['view'])
})
