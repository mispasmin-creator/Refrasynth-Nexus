const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
document.querySelector('iframe').onload=async e=>{
 const d=e.target.contentDocument
 let ok=d.querySelectorAll('article button').length===58
 for(const [m,i] of [[1,2],[2,3],[3,5]]){
  d.querySelector('article:nth-child('+m+') button:nth-child('+(i+1)+')')?.click()
  await new Promise(resolve=>d.querySelector('iframe').onload=resolve);await pause(3500)
  const content=d.querySelector('iframe')?.contentDocument?.body?.innerText?.trim()
  document.body.append(m+' '+(content||'EMPTY').slice(0,100))
  if(!content||content.length<30)ok=false
  d.querySelector('#home').click()
 }
 d.querySelector('#admin').click()
 if(d.querySelectorAll('table').length!==3)ok=false
 document.body.append(ok?'PASS':'FAIL')
}
