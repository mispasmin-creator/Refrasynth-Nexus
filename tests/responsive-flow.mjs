// Used by: node tests/responsive-ui.mjs
// The isolated backend supplies empty business datasets and temporary accounts.
import assert from 'node:assert/strict'

export async function responsiveFlow({call,run,delay,click,waitFor,routes}){
 const failures=[]
 assert.equal(await run("document.querySelectorAll('#home [data-connection-system][data-state=checking]').length"),3,'Home initially shows three neutral checking dots');
 assert.equal(await run("Boolean(document.querySelector('#workspace-toolbar .status'))"),false,'verbose toolbar status is removed');
 for(const module of ['purchase','orders','store'])await run(`window.dispatchEvent(new CustomEvent('workspace:data-status',{detail:{module:${JSON.stringify(module)},ok:true}}))`);
 assert.equal(await run("document.querySelectorAll('#home [data-state=connected]').length"),3);
 assert.match(await run("document.querySelector('#home').title"),/^Fully connected/);
 await click('#home');
 assert.equal(await run("document.querySelectorAll('#home [data-state=connected]').length"),3,'navigation must retain verified read status');
 await run("window.dispatchEvent(new CustomEvent('workspace:data-status',{detail:{module:'orders',ok:false}}))");
 assert.equal(await run("document.querySelector('#home [data-connection-system=orders]').dataset.state"),'disconnected');
 await run("window.dispatchEvent(new CustomEvent('workspace:data-status',{detail:{module:'orders',ok:true}}))");
 for(const dark of [false,true]){
  await run(`document.body.classList.toggle('dark',${dark})`)
  for(const route of routes){
   await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
   await click('#systems [data-page="'+route+'"]')
   const doc="document.querySelector('iframe:not([hidden])')?.contentDocument"
   try{await waitFor(`!!${doc}?.querySelector('#root main')`,300)}catch(error){console.log(await run(`({frame:document.querySelector('iframe:not([hidden])')?.src,body:${doc}?.body?.innerText.slice(0,1800)})`));throw error}
   await waitFor(`!${doc}?.querySelector('.loading-layout,.loading-row')`,180)
   await delay(100)
   const dropdown=await run("(()=>{const d=document.querySelector('iframe:not([hidden])').contentDocument,e=[...d.querySelectorAll('.cos-trigger,[data-slot=select-trigger],button[aria-haspopup=listbox]')].find(e=>!e.disabled&&e.getBoundingClientRect().width>0);e?.click();return Boolean(e)})()")
   if(dropdown){
    await delay(120)
    const menu=await run("(()=>{const d=document.querySelector('iframe:not([hidden])').contentDocument,w=d.defaultView,e=[...d.querySelectorAll('[data-rfs-glass-menu],[data-slot=select-content],[role=listbox]')].find(e=>e.getBoundingClientRect().width>0);return e?{background:w.getComputedStyle(e).backgroundImage,blur:w.getComputedStyle(e).backdropFilter}:null})()")
    if(menu){assert.match(menu.background,/linear-gradient/,route+' opened menu glass');assert.equal(menu.blur,'none',route+' menu must stay sharp')}
    await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
    await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
   }
   const widths=['purchase/','orders/dashboard','store/','store/inventory','orders/orders','purchase/indents'].includes(route)?[320,390,768,1366]:[390]
   for(const width of widths){
    await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<=900})
    await delay(80)
    const report=await run(`(()=>{
     const frame=document.querySelector('iframe:not([hidden])'),d=frame.contentDocument,w=frame.contentWindow,m=d.querySelector('main');
     d.documentElement.toggleAttribute('data-night',${dark});
     const overflow=[...m.querySelectorAll('*')].filter(e=>{
      const r=e.getBoundingClientRect();if(!r.width||!r.height||r.right<=w.innerWidth+1&&r.left>=-1)return false;
      for(let p=e.parentElement;p&&p!==m;p=p.parentElement){if(['auto','scroll'].includes(w.getComputedStyle(p).overflowX))return false}
      return true;
     }).slice(0,5).map(e=>({tag:e.tagName,class:e.className?.toString().slice(0,160),text:e.textContent?.slice(0,60)}));
     const bright=${dark}?[...m.querySelectorAll('*')].filter(e=>{
      const r=e.getBoundingClientRect();if(!r.width||!r.height||r.width*r.height<900)return false;
      const c=w.getComputedStyle(e).backgroundColor.match(/[0-9.]+/g);
      return c&&c.length>=3&&(c.length===3||Number(c[3])>.85)&&c.slice(0,3).every(v=>Number(v)>210);
     }).slice(0,5).map(e=>({tag:e.tagName,class:e.className?.toString().slice(0,100),text:e.textContent?.slice(0,40)})):[];
     return {outer:document.documentElement.scrollWidth,viewport:innerWidth,inner:d.documentElement.scrollWidth,frame:w.innerWidth,main:m.scrollWidth,mainWidth:m.clientWidth,overflow,bright};
    })()`)
    if(report.outer>report.viewport+1||report.inner>report.frame+1||report.main>report.mainWidth+1||report.bright.length){const failure={route,dark,width,bright:report.bright.map(e=>e.class||e.tag)};failures.push(failure);console.log('Theme/layout issue: '+JSON.stringify(failure))}
   }
   console.log(`Responsive ${dark?'Dark':'Light'}: ${route}`)
  }
 }
 assert.equal(failures.length,0,'Theme/layout failures: '+[...new Set(failures.map(value=>value.route))].join(', '))
 console.log(`All ${routes.length} business routes passed in both themes; representative pages also passed at 320, 768 and 1366px.`)
}
