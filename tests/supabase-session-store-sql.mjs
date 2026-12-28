// Optional isolated PostgreSQL check. Pass an installed PGlite module file path.
// No connection strings, .env files or external databases are used.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {createSupabaseSessionStore} from '../backend/auth/supabase-session-store.mjs'

if(!process.argv[2])throw Error('Pass the path to @electric-sql/pglite/dist/index.js from a temporary test installation.')
const {PGlite}=await import(pathToFileURL(process.argv[2]).href)
const db=new PGlite()
try{
 await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon,authenticated,service_role;
  create table public.workspace_profiles(id text primary key,full_name text);
  insert into public.workspace_profiles values('existing-user','Do not change');
  create table public.workspace_impersonation_sessions(id text primary key,expires_at timestamptz);
  insert into public.workspace_impersonation_sessions values('existing-view','2030-01-01');
 `)
 const existing=await db.query("select id,full_name from public.workspace_profiles")
 const views=await db.query('select * from public.workspace_impersonation_sessions')
 const sql=readFileSync(new URL('../supabase/workspace-session-store.sql',import.meta.url),'utf8')
 await db.exec(sql);await db.exec(sql)
 assert.deepEqual((await db.query('select id,full_name from public.workspace_profiles')).rows,existing.rows)
 assert.deepEqual((await db.query('select * from public.workspace_impersonation_sessions')).rows,views.rows)
 const requests=[]
 const fetcher=async(url,options)=>{
  assert.equal(new URL(url).origin,'https://fixture.supabase.co')
  assert.equal(options.headers.apikey,'sb_secret_fixture')
  const input=JSON.parse(options.body);requests.push(input)
  return db.transaction(async tx=>{
   await tx.exec('set local role service_role')
   const result=await tx.query('select public.workspace_session_store_action($1,$2,$3::jsonb) as result',[input.p_action,input.p_key,JSON.stringify(input.p_payload)])
   return Response.json(result.rows[0].result)
  })
 }
 const env={STORE_SUPABASE_URL:'https://fixture.supabase.co',UNIFIED_SUPABASE_SECRET_KEY:'sb_secret_fixture'}
 const a=createSupabaseSessionStore(env,{fetcher}),b=createSupabaseSessionStore(env,{fetcher})
 const record={id:'fixture-admin',until:Date.now()+3600000,account:{id:'fixture-admin'},views:new Set()}
 await a.set('cookie-secret',record)
 await a.addView('cookie-secret','view-secret',record.until)
 const restored=await b.get('cookie-secret')
 assert.equal(restored.id,record.id);assert.equal(restored.until,record.until)
 assert.equal(b.hasView(restored,'view-secret'),true);assert.equal(b.hasView(restored,'wrong-view'),false)
 assert.equal(JSON.stringify(requests).includes('cookie-secret'),false)
 assert.equal(JSON.stringify(requests).includes('view-secret'),false)
 await b.revokeUser(record.id);assert.equal(await a.get('cookie-secret'),undefined)
 await b.set('new-cookie',record);assert.equal((await a.get('new-cookie')).id,record.id)
 await a.delete('new-cookie');assert.equal(await b.get('new-cookie'),undefined)
 await a.set('expires-cookie',record)
 await db.exec("update public.workspace_session_store set expires_at=clock_timestamp()-interval '1 second' where store_key like 'session:%'")
 assert.equal(await b.get('expires-cookie'),undefined)
 for(let i=0;i<6;i++)assert.equal(await (i%2?a:b).allowAttempt('fixture-user'),true)
 assert.equal(await b.allowAttempt('fixture-user'),false)
 await db.exec("update public.workspace_session_store set expires_at=clock_timestamp()-interval '1 second' where store_key like 'attempt:%'")
 assert.equal(await a.allowAttempt('fixture-user'),true)
 await b.clearAttempts('fixture-user');assert.equal(await a.allowAttempt('fixture-user'),true)
 await a.putUpload('ticket',{user:'fixture-user',view:'fixture-view'})
 assert.deepEqual(await b.getUpload('ticket'),{user:'fixture-user',view:'fixture-view'})
 await b.deleteUpload('ticket');assert.equal(await a.getUpload('ticket'),null)
 let release,entered
 const ready=new Promise(resolve=>{entered=resolve})
 const held=a.exclusive(async()=>{entered();await new Promise(resolve=>{release=resolve})})
 await ready
 await assert.rejects(()=>b.exclusive(()=>assert.fail('lock bypassed')),e=>e.status===409)
 release();await held
 assert.equal(await b.exclusive(()=>42),42)
 await assert.rejects(()=>a.exclusive(()=>{throw Error('task failure')}),/task failure/)
 assert.equal(await b.exclusive(()=>43),43)
 for(const role of ['anon','authenticated']){
  await db.exec('set role '+role)
  try{
   await assert.rejects(()=>db.query('select * from public.workspace_session_store'),e=>e.code==='42501')
   await assert.rejects(()=>db.query("select public.workspace_session_store_action('get',$1,'{}')",['session:'+'a'.repeat(64)]),e=>e.code==='42501')
  }finally{await db.exec('reset role')}
 }
 assert.deepEqual((await db.query('select id,full_name from public.workspace_profiles')).rows,existing.rows)
 assert.deepEqual((await db.query('select * from public.workspace_impersonation_sessions')).rows,views.rows)
 console.log('Isolated PostgreSQL checks passed: migration twice, existing rows unchanged, cold-instance sessions, hashed views, expiry, revocation, throttling, uploads, distributed lock and denied anon/authenticated access.')
}finally{await db.close()}
