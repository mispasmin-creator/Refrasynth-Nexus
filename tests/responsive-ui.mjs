// Run explicitly: node tests/responsive-ui.mjs. Uses temporary accounts and empty datasets.
process.argv.push('--isolated','--responsive')
if(!process.argv.includes('--theme-disabled'))process.argv.push('--theme-mode')
if(!process.argv.includes('--compiled'))process.argv.push('--source')
await import('../backend/serve.mjs')
import {spawn} from 'node:child_process'
import {existsSync,mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
const executable=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
const browser=spawn(executable,['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+mkdtempSync(join(tmpdir(),'rs-responsive-')),'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']})
let socket
const deadline=setTimeout(()=>{browser.kill();process.exit(2)},600000)
try{
 const endpoint=await new Promise((resolve,reject)=>{let output='';const timer=setTimeout(()=>reject(Error('Browser did not start')),20000);browser.once('error',reject);browser.stderr.on('data',chunk=>{output+=chunk;const match=output.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(match){clearTimeout(timer);resolve(match[1])}})})
 socket=new WebSocket(endpoint)
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true})})
 let id=0
 const pending=new Map(),deniedRequests=[]
 socket.addEventListener('message',event=>{const message=JSON.parse(event.data);if(message.method==='Network.responseReceived'&&message.params.response.status===403)deniedRequests.push(new URL(message.params.response.url).pathname);if(message.method==='Runtime.exceptionThrown')console.log('Browser exception: '+message.params.exceptionDetails.exception?.description);if(!message.id)return;const task=pending.get(message.id);pending.delete(message.id);if(message.error)task.reject(Error(message.error.message));else task.resolve(message.result)})
 const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const key=++id;pending.set(key,{resolve,reject});socket.send(JSON.stringify({id:key,method,params,sessionId}))})
 const {targetId}=await send('Target.createTarget',{url:'about:blank'})
 const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true})
 const call=(method,params={})=>send(method,params,sessionId)
 const run=async expression=>{const result=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value}
 await call('Runtime.enable')
 await call('Page.enable')
 await call('Network.enable')
 const waitFor=async(expression,attempts=100)=>{for(let n=0;n<attempts;n++){try{if(await run(`Boolean(${expression})`))return}catch{}await delay(100)}throw Error('Missing '+expression+'; '+await run("document.querySelector('main')?.innerText.slice(0,800)"))}
 const click=async selector=>{await waitFor(`document.querySelector(${JSON.stringify(selector)})`);await run(`document.querySelector(${JSON.stringify(selector)}).click()`)}
 await call('Emulation.setDeviceMetricsOverride',{width:1366,height:844,deviceScaleFactor:1,mobile:false})
 await call('Page.navigate',{url:'http://127.0.0.1:4189/'})
 await waitFor('document.querySelector("#login form")')
 for(const width of [320,390,768]){
  await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true})
  const fits=await run('document.documentElement.scrollWidth<=innerWidth && document.querySelector("#login form").getBoundingClientRect().right<=innerWidth')
  if(!fits)throw Error('Login overflow at '+width)
 }
 const password=crypto.randomUUID()
 await run(`(()=>{const form=document.querySelector('#login form');for(const [key,value] of Object.entries(${JSON.stringify({name:'Responsive Test Admin',username:'responsive.admin',password,confirm:password})}))form.elements.namedItem(key).value=value;form.requestSubmit()})()`)
 await waitFor('document.querySelector(".dashboard")')
 const routes=await run("[...document.querySelectorAll('#systems [data-page]')].map(e=>e.dataset.page)")
 if(routes.length!==58)throw Error('Expected 58 business routes')
 console.log('Isolated login and mobile login layout passed')
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
 await click('#toggle')
 await waitFor("document.body.classList.contains('open') && document.querySelector('#sidebar').offsetWidth>0")
 const sidebarFits=await run("(()=>{const r=document.querySelector('#sidebar').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})()")
 if(!sidebarFits)throw Error('Mobile sidebar is outside the viewport')
 await click('#collapse')
 await waitFor("!document.body.classList.contains('open')")
 await click('#admin')
 await waitFor("document.querySelector('.rfs-profile-grid')")
 await click('#page-menu')
 await waitFor("document.body.classList.contains('open')")
 await click('#shade')
 await waitFor("!document.body.classList.contains('open')")
 await click('#home')
 console.log('Mobile drawer: dashboard toggle, Settings menu, close control and backdrop passed')
 if(process.argv.includes('--live-navigation')){
  // Reproduce live-account frontend branches against the isolated backend only.
  await run("import('/shared/account.js').then(({state})=>{state.liveBusiness=true;state.users.find(user=>user.id===state.id).unified=true})")
 }
 if(process.argv.includes('--navigation-only'))process.exitCode=0
 else {
 const {responsiveFlow}=await import(process.argv.includes('--access-updates')?'./access-updates-flow.mjs':process.argv.includes('--theme-disabled')?'./theme-disabled-flow.mjs':process.argv.includes('--workspace-controls')?'./workspace-controls-flow.mjs':process.argv.includes('--purchase-theme')?'./purchase-theme-flow.mjs':'./responsive-flow.mjs')
 const subset=process.argv.find(value=>value.startsWith('--audit-routes='))?.slice('--audit-routes='.length).split(',')
 await responsiveFlow({call,run,send,delay,click,waitFor,routes:subset?routes.filter(route=>subset.includes(route)):routes})
 if(deniedRequests.length)throw Error('Unexpected 403 requests in isolated Admin browsing: '+[...new Set(deniedRequests)].join(', '))
 console.log('No unexpected HTTP 403 responses while DevTools Network monitoring was enabled.')
 }
}catch(error){console.error(error);process.exitCode=1}
finally{clearTimeout(deadline);socket?.close();browser.kill();process.exit(process.exitCode||0)}
