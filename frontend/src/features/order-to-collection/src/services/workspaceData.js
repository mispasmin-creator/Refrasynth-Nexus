export const inWorkspace = typeof window !== 'undefined' && Boolean(window.workspaceUser);
export const ORDERS_READ_ONLY = 'UI testing mode. No changes were saved.';
async function sendWorkspaceOrders(operation,payload){
 if(!window.workspaceBusinessEnabled)throw Error(ORDERS_READ_ONLY)
 const response=await fetch('/api/workspace-'+operation,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
 const result=await response.json()
 if(!response.ok||result.success===false)throw Error(result.error||'Could not save Orders data.')
 return result
}

export async function writeWorkspaceOrdersBatch(requests,stopOnError=true){
 const result=await sendWorkspaceOrders('sheet-batch',{requests,stopOnError})
 return result.results
}

let pendingUpdates=[]
export function writeWorkspaceOrders(operation,payload){
 if(operation!=='sheet'||payload.action!=='update')return sendWorkspaceOrders(operation,payload)
 return new Promise((resolve,reject)=>{
  pendingUpdates.push({payload,resolve,reject})
  if(pendingUpdates.length!==1)return
  queueMicrotask(async()=>{
   const updates=pendingUpdates
   pendingUpdates=[]
   // Keep isolated writes on the existing endpoint; never retry mutations.
   for(let offset=0;offset<updates.length;offset+=50){
    const chunk=updates.slice(offset,offset+50)
    try{
     const results=chunk.length===1?[await sendWorkspaceOrders('sheet',chunk[0].payload)]:await writeWorkspaceOrdersBatch(chunk.map(item=>item.payload),false)
     chunk.forEach((item,index)=>{
      const result=results?.[index]
      if(result?.success!==true)item.reject(Error(result?.error||'Could not save Orders data.'))
      else item.resolve(result)
     })
    }catch(error){for(const item of chunk)item.reject(error)}
   }
  })
 })
}

export async function readWorkspaceOrders(dataset) {
  const response = await fetch('/workspace/orders-data?' + new URLSearchParams({ dataset }));
  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(result.error || 'Could not load live Orders data.');
  }
  return result.data;
}
