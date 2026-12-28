const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const busy=()=>Object.assign(Error('Another account update is still running. Please wait and try Save Changes again. If a previous save was interrupted, its safety lock clears automatically within 6 minutes.'),{status:409})

export async function withAccountLock({acquire,release,task,wait=pause}){
 async function unlock(){
  for(let attempt=0;;attempt++){
   try{return await release()}
   catch(error){if(attempt===2)throw error;await wait(100*(attempt+1))}
  }
 }
 let acquired=false
 for(let attempt=0;attempt<4;attempt++){
  try{acquired=await acquire()}
  catch(error){
   // A lost response can follow a committed acquisition. Release only our owner.
   try{await unlock()}catch{}
   throw error
  }
  if(acquired)break
  if(attempt<3)await wait([100,250,500][attempt])
 }
 if(!acquired)throw busy()
 try{return await task()}
 finally{await unlock()}
}
