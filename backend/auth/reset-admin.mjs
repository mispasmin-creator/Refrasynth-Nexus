import {createServer} from 'node:net'
import {once} from 'node:events'
import {emitKeypressEvents} from 'node:readline'
import {accountsApi} from './accounts.mjs'
import {resolve} from 'node:path'

const input=process.stdin
function prompt(label){
 process.stdout.write(label)
 return new Promise((accept,reject)=>{
  let value=''
  function capture(char,key){
   if(key.ctrl&&key.name==='c'||key.name==='escape'){
    input.off('keypress',capture)
    reject(Error('Cancelled.'))
   }else if(key.name==='return'||key.name==='enter'){
    input.off('keypress',capture)
    process.stdout.write('\n')
    accept(value)
   }else if(key.name==='backspace')value=Array.from(value).slice(0,-1).join('')
   else if(char&&!key.ctrl&&!key.meta&&char>=' ')value+=char
  }
  input.on('keypress',capture)
 })
}
const guard=createServer(socket=>socket.destroy())
let saved=false
try{
 if(!input.isTTY)throw Error('Use an interactive terminal.')
 guard.listen(4178,'127.0.0.1')
 await once(guard,'listening')
 console.log('Local administrator only. Use 10 to 128 characters. Input is hidden.')
 emitKeypressEvents(input)
 input.setRawMode(true)
 input.resume()
 const password=await prompt('New password: ')
 if(password!==await prompt('Confirm password: '))throw Error('Passwords do not match.')
 const username=accountsApi(resolve('.local'),{}).resetAdmin(password)
 saved=true
 console.log('Password updated for '+username+'.')
}catch(error){
 console.error(error.code==='EADDRINUSE'?'Stop the local server with Ctrl+C first.':error.message)
 process.exitCode=1
}finally{
 if(input.isTTY)input.setRawMode(false)
 input.pause()
 if(guard.listening)await new Promise(done=>guard.close(done))
}
if(saved)await import('../serve.mjs')
