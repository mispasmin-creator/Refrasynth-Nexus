// In-memory Redis REST fixture. Never connects to an external service.
export function redisFixture(){
 const data=new Map(),expires=new Map()
 let time=Date.now()
 const read=key=>{if(expires.has(key)&&expires.get(key)<=time){data.delete(key);expires.delete(key)}return data.get(key)}
 function command([op,key,...args]){
  switch(op){
   case 'GET':return read(key)??null
   case 'SET':{
    if(args.includes('NX')&&read(key)!==undefined)return null
    data.set(key,args[0]);expires.delete(key)
    for(const unit of ['EX','PX']){const i=args.indexOf(unit);if(i>=0)expires.set(key,time+Number(args[i+1])*(unit==='EX'?1000:1))}
    return 'OK'
   }
   case 'INCR':{const value=Number(read(key)||0)+1;data.set(key,String(value));return value}
   case 'DEL':return [key,...args].reduce((count,name)=>{expires.delete(name);return count+Number(data.delete(name))},0)
   case 'SMEMBERS':return [...(read(key)||[])]
   case 'SADD':{const values=read(key)||new Set();const before=values.size;args.forEach(value=>values.add(value));data.set(key,values);return values.size-before}
   case 'EXPIRE':if(read(key)===undefined)return 0;expires.set(key,time+Number(args[0])*1000);return 1
   case 'EVAL':{const [,name,owner]=args;return read(name)===owner?command(['DEL',name]):0}
   default:throw Error('Unexpected fixture command '+op)
  }
 }
 return {data,now:()=>time,advance:ms=>{time+=ms},env:{SESSION_REDIS_REST_URL:'https://redis.example.test',SESSION_REDIS_REST_TOKEN:'fixture-only'},
  fetcher:async(url,options)=>{
   const input=JSON.parse(options.body)
   return Response.json(new URL(url).pathname==='/multi-exec'?input.map(row=>({result:command(row)})):{result:command(input)})
  },
 }
}
