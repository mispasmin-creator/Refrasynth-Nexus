import {createClient} from '@supabase/supabase-js'
import {reject} from './business-permissions.mjs'
import {businessModule} from './business-runtime.mjs'

// Reuse business handlers without starting a server or the legacy login routes.
export async function purchaseAction(input,source,{clientFactory=createClient}={}){
 const {registerPurchaseBusinessRoutes}=await businessModule('../modules/purchase/server/supabaseRoutes.ts')
 const client=clientFactory(source.base.origin,source.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(url,init)=>{const u=new URL(url);return source.request(u.pathname+u.search,init)}}})
 const handlers=[],registry={}
 for(const method of ['get','post','put','patch','delete'])registry[method]=(path,handler)=>{handlers.push({method:method.toUpperCase(),path,handler})}
 registerPurchaseBusinessRoutes(registry,client,{firmCode:source.env?.SUPABASE_DEFAULT_FIRM_CODE||undefined})
 for(const route of handlers){
  if(route.method!==input.method||typeof route.path!=='string')continue
  const names=[]
  const pattern='^'+route.path.split('/').map(segment=>segment.startsWith(':')?(names.push(segment.slice(1)),'([^/]+)'):segment.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('/')+'$'
  const match=input.path.match(new RegExp(pattern));if(!match)continue
  const req={body:input.payload||{},params:Object.fromEntries(names.map((name,i)=>[name,decodeURIComponent(match[i+1])]))}
  let status=200,result
  const res={status(code){status=code;return this},json(value){result=value;return this}}
  await route.handler(req,res)
  return {status,headers:{'content-type':'application/json'},body:JSON.stringify(result??{})}
 }
 reject('Unknown Purchase action.',404)
}
