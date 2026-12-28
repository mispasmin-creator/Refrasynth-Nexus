process.argv.push('--isolated')
await import('../backend/serve.mjs')
import {spawn} from 'node:child_process'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
 '--headless','--remote-debugging-pipe','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-sync','--disable-extensions',
 '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+mkdtempSync(join(tmpdir(),'unified-preview-'))
],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true})
const pending=new Map()
let id=0,buffer=''
chrome.stdio[4].setEncoding('utf8').on('data',s=>{
 const parts=(buffer+s).split('\0')
 buffer=parts.pop()
 for(const part of parts){
  const msg=JSON.parse(part)
  if(msg.id){pending.get(msg.id)?.(msg.result);pending.delete(msg.id)}
  if(msg.method==='Runtime.exceptionThrown')console.log(msg.params.exceptionDetails.exception?.description?.slice(0,180))
 }
})
function send(method,params={},sessionId){
 return new Promise(resolve=>{
 pending.set(++id,resolve)
 chrome.stdio[3].write(JSON.stringify({method,params,id,sessionId})+'\0')
 })
}
setTimeout(()=>process.exit(2),180000)
const {targetId}=await send('Target.createTarget',{url:'about:blank'})
const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true})
const call=(method,params)=>send(method,params,sessionId)
const run=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true})).result.value
await call('Runtime.enable')
const {loginFlow}=await import('./login-flow.mjs')
await loginFlow({call,run,delay,send})
