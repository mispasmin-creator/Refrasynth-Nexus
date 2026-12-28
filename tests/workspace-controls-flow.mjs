// Targeted workspace UI checks; the harness supplies isolated accounts only.
import assert from 'node:assert/strict';

export async function responsiveFlow({call,run,delay,click,waitFor}) {
 await call('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false});
 assert.equal(await run("Boolean(document.querySelector('.rfs-session-strip,.rfs-session-exit'))"),false,'normal sessions do not show impersonation controls');
 assert.equal(await run("document.querySelector('#logout').hidden"),false);
 assert.ok(await run("document.querySelector('#identity').getBoundingClientRect().width>0&&document.querySelector('#theme').getBoundingClientRect().width>0"),'normal name and theme controls stay visible');
 assert.equal(await run("document.querySelector('#sidebar .sidebar-footer #theme').previousElementSibling.id"),'admin','theme sits directly below Settings');
 assert.equal(await run("document.querySelector('#workspace-toolbar #theme')"),null);
 await click('#theme');
 assert.equal(await run("document.body.classList.contains('dark')&&document.querySelector('#theme').getAttribute('aria-pressed')==='true'"),true);
 assert.equal(await run("document.querySelector('#theme .nav-text').textContent"),'Light','Dark mode offers switching to Light');
 await click('#theme');
 assert.equal(await run("document.body.classList.contains('dark')"),false);
 assert.equal(await run("document.querySelector('#theme .nav-text').textContent"),'Dark','Light mode offers switching to Dark');
 assert.equal(await run("Boolean(document.querySelector('#workspace-toolbar .status'))"),false);
 assert.deepEqual(await run("[...document.querySelectorAll('#home [data-connection-system]')].map(e=>[e.dataset.connectionSystem,e.dataset.state])"),[['purchase','checking'],['orders','checking'],['store','checking']]);
 for(const route of ['purchase/indents','store/inventory','orders/orders']){
  await click('#systems [data-page="'+route+'"]');
  await waitFor("document.querySelector('iframe:not([hidden])')?.contentDocument?.querySelector('#root main')");
  await click('#theme');
  await waitFor("document.querySelector('iframe:not([hidden])').contentDocument.documentElement.hasAttribute('data-night')");
  assert.equal(await run("document.querySelector('#theme .nav-text').textContent"),'Light');
  await click('#theme');
  await waitFor("!document.querySelector('iframe:not([hidden])').contentDocument.documentElement.hasAttribute('data-night')");
 }
 await click('#home');
 await run("window.dispatchEvent(new CustomEvent('workspace:data-status',{detail:{module:'purchase',ok:true}}));window.dispatchEvent(new CustomEvent('workspace:data-status',{detail:{module:'store',ok:false}}))");
 assert.match(await run("document.querySelector('#home').title"),/Purchase — Connected\nOrder to Collection — Checking connection\nStore & Inventory — Disconnected/);
 for(const dark of [false,true]){
  await run(`document.body.classList.toggle('dark',${dark})`);
  const colors=await run("['purchase','store'].map(module=>getComputedStyle(document.querySelector('#home [data-connection-system='+module+']')).backgroundColor)");
  assert.deepEqual(colors,dark?['rgb(74, 222, 128)','rgb(251, 113, 133)']:['rgb(34, 197, 94)','rgb(248, 113, 113)']);
 }
 await run("document.body.classList.remove('dark')");
 await run("document.querySelector('#home').focus()");
 await waitFor("!document.querySelector('#sidebar-tip').hidden");
 assert.match(await run("document.querySelector('#sidebar-tip').textContent"),/Store & Inventory — Disconnected/);
 for(const module of ['purchase','store','orders'])await run(`window.dispatchEvent(new CustomEvent('workspace:data-status',{detail:{module:${JSON.stringify(module)},ok:true}}))`);
 assert.match(await run("document.querySelector('#home').title"),/^Fully connected\n/);
 assert.match(await run("document.querySelector('#sidebar-tip').textContent"),/^Fully connected\n/,'focused tooltip updates with live status');
 assert.equal(await run("document.querySelector('#home-connection-description').textContent===document.querySelector('#home').title"),true);
 for(const dark of [false,true]){
  await run(`document.body.classList.toggle('dark',${dark})`);
  for(const width of [320,390,768,1024,1366]){
   await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<=900});
   for(const collapsed of width>900?[false,true]:[false]){
    await run(`document.body.classList.toggle('collapsed',${collapsed});document.body.classList.toggle('open',${width<=900})`);
    // Sidebar width/margin transitions take 240ms; inspect the settled state.
    await delay(300);
    const row=await run("(()=>{const h=document.querySelector('#home'),r=h.getBoundingClientRect(),dots=[...h.querySelectorAll('[data-connection-system]')].map(e=>{const b=e.getBoundingClientRect();return {left:b.left,right:b.right,center:b.top+b.height/2}});return {body:document.body.className,sidebar:document.querySelector('#sidebar').getBoundingClientRect().width,menu:document.querySelector('#sidebar .menu').getBoundingClientRect().width,style:getComputedStyle(h).cssText,left:r.left,right:r.right,center:r.top+r.height/2,dots,scroll:h.scrollWidth,width:h.clientWidth}})()");
    assert.equal(row.dots.length,3);assert.ok(row.scroll<=row.width+1,`Home row overflow: ${width}, collapsed=${collapsed}: ${JSON.stringify(row)}`);
    assert.ok(row.dots.every(dot=>dot.left>=row.left&&dot.right<=row.right&&Math.abs(dot.center-row.center)<1),`Home/dots must remain on one line: ${width}`);
    const profile=await run("(()=>{const t=document.querySelector('#workspace-toolbar'),s=getComputedStyle(t),p=t.querySelector('label').getBoundingClientRect(),b=document.querySelector('#logout').getBoundingClientRect(),r=t.getBoundingClientRect();return {expected:r.right-parseFloat(s.paddingRight)-parseFloat(s.borderRightWidth),right:b.right,profileRight:p.right,logoutLeft:b.left,scroll:t.scrollWidth,width:t.clientWidth}})()");
    assert.ok(Math.abs(profile.expected-profile.right)<=1,`Logout aligns to the right: ${width}`);
    assert.ok(profile.profileRight<=profile.logoutLeft&&profile.scroll<=profile.width+1,`normal profile and Logout fit together: ${width}`);
   }
  }
  await call('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false});
  await run("document.body.classList.remove('collapsed','open')");
  const buttons=await run("['#logout','#rail-logout'].map(selector=>{const e=document.querySelector(selector),s=getComputedStyle(e);return {selector,background:s.backgroundImage,height:s.height,color:s.color,radius:s.borderRadius}})");
  for(const button of buttons){assert.match(button.background,/linear-gradient/,button.selector);assert.equal(button.height,'34px',button.selector);assert.equal(button.radius,'11px',button.selector)}
 }
 const footer=await run("(()=>{const a=document.querySelector('.dashboard-footer a');return {href:a?.href,target:a?.target,rel:a?.rel,text:a?.textContent}})()");
 assert.equal(footer.href,'https://github.com/G1thub-05');assert.equal(footer.target,'_blank');assert.equal(footer.rel,'noopener noreferrer');assert.match(footer.text,new RegExp(String(new Date().getFullYear())));
 await click('#logout');
 await waitFor("document.querySelector('#login form')");
 console.log('Workspace controls passed: actual-event Home dots/tooltips, expanded/collapsed/mobile alignment, both themes, neutral Logout, copyright link and normal logout.');
}
