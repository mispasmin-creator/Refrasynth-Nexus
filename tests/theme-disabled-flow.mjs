import assert from 'node:assert/strict';

export async function responsiveFlow({run,click,waitFor}) {
 assert.equal(await run("document.documentElement.dataset.themeMode"),'false');
 assert.equal(await run("getComputedStyle(document.querySelector('#theme')).display"),'none');
 await run("document.body.classList.add('dark');document.documentElement.classList.add('dark');document.documentElement.setAttribute('data-night','')");
 await waitFor("!document.body.classList.contains('dark')&&!document.documentElement.classList.contains('dark')&&!document.documentElement.hasAttribute('data-night')");
 await run("document.querySelector('#theme').click()");
 assert.equal(await run("document.body.classList.contains('dark')"),false,'hidden control cannot switch to Dark mode');
 for(const route of ['purchase/indents','store/inventory','orders/orders']){
  await click('#systems [data-page="'+route+'"]');
  await waitFor("document.querySelector('iframe:not([hidden])')?.contentDocument?.querySelector('#root main')");
  await run("(()=>{const d=document.querySelector('iframe:not([hidden])').contentDocument;d.documentElement.classList.add('dark');d.documentElement.setAttribute('data-night','');d.body.classList.add('dark')})()");
  await waitFor("(()=>{const d=document.querySelector('iframe:not([hidden])').contentDocument;return !d.documentElement.classList.contains('dark')&&!d.documentElement.hasAttribute('data-night')&&!d.body.classList.contains('dark')})()");
  assert.equal(await run("document.querySelector('iframe:not([hidden])').contentWindow.getComputedStyle(document.querySelector('iframe:not([hidden])').contentDocument.documentElement).colorScheme"),'light');
 }
 console.log('Disabled theme passed: toggle hidden, forced Light, ignored clicks and Light enforcement in all three modules.');
}
