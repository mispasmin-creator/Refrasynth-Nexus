import {once} from 'node:events'

export async function sendJSON(res,value,status=200){
 const json=JSON.stringify(value)
 res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
 if(json.length<512*1024||typeof res.write!=='function'){res.end(json);return}
 // Stream large snapshots instead of exceeding a serverless buffered-response limit.
 const buffer=Buffer.from(json)
 res.flushHeaders?.()
 for(let offset=0;offset<buffer.length;offset+=65536){
  if(res.destroyed)return
  if(!res.write(buffer.subarray(offset,offset+65536)))await once(res,'drain')
 }
 res.end()
}
