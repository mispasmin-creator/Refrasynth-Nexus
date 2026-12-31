// One loader per authorized snapshot: never share signed URLs across requests.
export function createDocumentUrls(client) {
 const cache=new Map();
 const pending=new Map();
 let scheduled=false;
 async function flush(){
  scheduled=false;
  const groups=[...pending];
  pending.clear();
  for(const [bucket,entries] of groups){
   for(let offset=0;offset<entries.length;offset+=100){
    const chunk=entries.slice(offset,offset+100);
    let storage;
    try{
     storage=client.storage.from(bucket);
     const result=await storage.createSignedUrls(chunk.map(entry=>entry.path),3600);
     if(result.error||!Array.isArray(result.data))throw Error('Batch signing unavailable');
     const urls=new Map(result.data.map(item=>[item.path,item.signedUrl||'']));
     for(const entry of chunk)entry.resolve(urls.get(entry.path)||'');
    }catch(error){
     if(!storage){for(const entry of chunk)entry.reject(error);continue;}
     // Preserve single-object behavior when batch signing is unavailable.
     await Promise.all(chunk.map(async entry=>{
      try{
       const result=await storage.createSignedUrl(entry.path,3600);
       entry.resolve(result.error?'':result.data.signedUrl);
      }catch(error){entry.reject(error);}
     }));
    }
   }
  }
 }
 return value=>{
  let valuePath=String(value||'');
  // Persisted signed URLs are temporary credentials, not durable document IDs.
  // Only recover object paths belonging to this configured storage origin.
  if(/^https?:\/\//i.test(valuePath)){
   try{
    const url=new URL(valuePath);
    const origin=client.supabaseUrl||client.storageUrl?.toString();
    if(origin&&url.origin===new URL(origin).origin&&url.pathname.startsWith('/storage/v1/object/sign/')){
     valuePath=decodeURIComponent(url.pathname.slice('/storage/v1/object/sign/'.length));
    }
   }catch{return Promise.resolve('');}
  }
  if(!valuePath||/^https?:\/\//i.test(valuePath))return Promise.resolve(valuePath);
  const separator=valuePath.indexOf('/'),prefix=valuePath.slice(0,separator);
  const hasBucket=['purchase-documents','return-documents','account-documents','debit-notes'].includes(prefix);
  const bucket=hasBucket?prefix:'purchase-documents',path=hasBucket?valuePath.slice(separator+1):valuePath;
  const key=JSON.stringify([bucket,path]);
  if(!cache.has(key)){
   cache.set(key,new Promise((resolve,reject)=>{
    if(!pending.has(bucket))pending.set(bucket,[]);
    pending.get(bucket).push({path,resolve,reject});
   }));
   if(!scheduled){scheduled=true;queueMicrotask(flush);}
  }
  return cache.get(key);
 };
}
