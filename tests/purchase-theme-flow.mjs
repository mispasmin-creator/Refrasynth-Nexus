// Explicit browser audit against the isolated server; no business writes.
import assert from 'node:assert/strict';

export async function responsiveFlow({call, run, delay, click, waitFor}) {
 const routes=['indents','lab-testing','bilty','mismatch','purchase-return','purchase-return-approval','accounts-tally','fullkitting'];
 await call('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false});
 for (const dark of [false,true]) {
  await run(`document.body.classList.toggle('dark',${dark})`);
  for (const route of routes) {
   await click('#systems [data-page="purchase/'+route+'"]');
   await waitFor("document.querySelector('iframe:not([hidden])')?.contentDocument?.querySelector('#root main')");
   await waitFor("!document.querySelector('iframe:not([hidden])').contentDocument.querySelector('.loading-layout,.loading-row')");
   await delay(150);
   const inspect=async()=>run(String.raw`(()=>{
    const d=document.querySelector('iframe:not([hidden])').contentDocument,w=d.defaultView;
    const visible=e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().height;
    const bright=[];
    for(const e of d.querySelectorAll('#root main *, .aa-column-overlay *')) {
     if(!visible(e))continue;
     const s=w.getComputedStyle(e),r=e.getBoundingClientRect(),c=s.backgroundColor.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
     if(${dark}&&c&&Number(c[4]??1)>.85&&c.slice(1,4).every(v=>Number(v)>205)&&r.width*r.height>600)bright.push({tag:e.tagName,classes:e.className,text:e.textContent.slice(0,50)});
    }
    const tabs=[...d.querySelectorAll('.approval-tabs button,.fk-tabs button,.pr-tabs button,.mismatch-neutral-tabs button,.accounts-stage-strip button')].filter(visible).map(e=>({text:e.textContent.trim(),color:w.getComputedStyle(e).color,fill:w.getComputedStyle(e).webkitTextFillColor}));
    return {dark:d.documentElement.hasAttribute('data-night'),bright,tabs};
   })()`);
   const assertTheme=async()=>{
    const report=await inspect();assert.equal(report.dark,dark,route+' theme synchronization');
    assert.deepEqual(report.bright,[],route+' has a forced light panel in Dark Mode');
    if(dark)for(const tab of report.tabs){assert.doesNotMatch(tab.color,/rgb\((?:17, 17, 17|15, 23, 42)\)/,route+' tab '+tab.text);assert.doesNotMatch(tab.fill,/rgb\(17, 17, 17\)/,route+' forced text fill');}
   };
   await assertTheme();
   const tabs=await run("(()=>{const d=document.querySelector('iframe:not([hidden])').contentDocument;return [...d.querySelectorAll('.approval-tabs button,.fk-tabs button,.pr-tabs button,.mismatch-neutral-tabs button,.accounts-stage-strip button')].map(e=>e.textContent.trim())})()");
   for(const text of tabs){
    await run(`(()=>{const d=document.querySelector('iframe:not([hidden])').contentDocument;[...d.querySelectorAll('button')].find(e=>e.textContent.trim()===${JSON.stringify(text)})?.click()})()`);
    await delay(80);await assertTheme();
   }
   if(route==='indents'){
    for(const label of ['Indent History','New Indent']){
     await run(`(()=>{const d=document.querySelector('iframe:not([hidden])').contentDocument;[...d.querySelectorAll('button')].find(e=>e.textContent.includes(${JSON.stringify(label)}))?.click()})()`);
     await delay(80);await assertTheme();
    }
   }
   if(route==='accounts-tally'){
    await run("document.querySelector('iframe:not([hidden])').contentDocument.querySelector('.aa-columns-anchor button').click()");
    await waitFor("document.querySelector('iframe:not([hidden])').contentDocument.querySelector('.aa-columns-panel')");
    await delay(80);await assertTheme();
   }
   console.log('Purchase theme '+(dark?'Dark':'Light')+': '+route+' (page and tabs)');
  }
 }
 console.log('All eight reported Purchase pages passed the isolated Light/Dark surface and tab audit.');
}
