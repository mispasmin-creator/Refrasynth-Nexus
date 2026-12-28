export function runtimeConfig({env=process.env,source=false,test=false}={}){
 const production=!test&&(env.VERCEL==='1'||env.NODE_ENV==='production')
 const port=test?4189:Number(env.PORT||(source?4179:4178))
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT must be a valid TCP port.')
 const origins=new Set()
 const add=value=>{
  if(!value)return
  let url;try{url=new URL(value)}catch{throw Error('APP_ORIGIN must be an absolute http(s) origin.')}
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('APP_ORIGIN must contain only the protocol and host.')
  if(production&&url.protocol!=='https:')throw Error('Production APP_ORIGIN must use HTTPS.')
  origins.add(url.origin)
 }
 if(!production){add('http://127.0.0.1:'+port);add('http://localhost:'+port)}
 add(env.APP_ORIGIN)
 if(env.VERCEL==='1'){
  for(const name of ['VERCEL_URL','VERCEL_PROJECT_PRODUCTION_URL'])if(env[name])add('https://'+env[name])
 }
 if(production&&!origins.size)throw Error('Set APP_ORIGIN to the production HTTPS origin.')
 return {production,port,host:env.HOST||(production?'0.0.0.0':'127.0.0.1'),origins,
  themeModeEnabled:String(env.THEME_MODE||'').trim().toLowerCase()==='true',
  allowsHost:host=>[...origins].some(origin=>new URL(origin).host===host),
  allowsRequest:req=>origins.has(req.headers.origin)&&new URL(req.headers.origin).host===req.headers.host,
  secureCookies:production,
 }
}
