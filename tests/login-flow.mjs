export async function loginFlow({call,run,delay,send}){
const audit=process.argv.includes('--layout')
const desktop={width:1366,height:768,deviceScaleFactor:1,mobile:false}
await call('Emulation.setDeviceMetricsOverride',desktop)
await call('Page.navigate',{url:'http://127.0.0.1:4189/'})
async function waitFor(expr,attempts=55){
 for(let n=0;n<attempts;n++){
  try{if(await run(expr))return}catch{}
  await delay(180)
 }
 throw Error('Missing '+expr+' '+await run("document.body.innerText.slice(0,220)"))
}
const click=async selector=>{
 const el='document.querySelector('+JSON.stringify(selector)+')'
 await waitFor(el+'!==null')
 await run(el+'.click()')
}
const submit=async(fields)=>{
 await waitFor("!!document.querySelector('.signin form')")
 await run("Object.entries("+JSON.stringify(fields)+").forEach(([key,v])=>document.querySelector('.signin form').elements.namedItem(key).value=v)")
 await click('.signin button')
 await waitFor("!!document.querySelector('.dashboard')")
}
const password=crypto.randomUUID()
await submit({name:'Test Administrator',username:'admin',password,confirm:password})
const routes=await run("Array.from(document.querySelectorAll('#systems [data-page]'),b=>b.dataset.page)")
if(routes.length!==58)throw Error('Missing admin routes')
console.log('Administrator setup passed')
if(process.argv.includes('--skeletons')){
 for(const [page,skeleton,loaded] of [
  ['purchase/','.loading-layout','[aria-label="Purchase metrics"]'],
  ['orders/dashboard','.loading-row','.orders-shortcuts'],
  ['store/','[aria-label="Loading Store dashboard"]','[data-slot="card"]'],
  ['store/inventory','.loading-row','.rs-store-table table']
 ]){
  await click('#systems [data-page="'+page+'"]')
  const query=selector=>`document.querySelector('iframe')?.contentDocument?.querySelector(${JSON.stringify(selector)})`
  try{
   await waitFor(`!!${query(skeleton)}`)
   await waitFor(`!!${query(loaded)}&&!${query(skeleton)}`,140)
  }catch(error){
   const frame=await run(`(()=>{
    const doc=document.querySelector('iframe')?.contentDocument
    const requests=doc?.defaultView.performance.getEntriesByType('resource').filter(entry=>entry.name.includes('/workspace/')).map(entry=>[entry.responseStatus,Math.round(entry.duration)])
    return {loading:!!${query(skeleton)},loaded:!!${query(loaded)},content:doc?.querySelector('main')?.innerText?.slice(0,240),requests}
   })()`)
   throw new Error(`Skeleton check failed on ${page}. ${JSON.stringify(frame)}`,{cause:error})
  }
  await click('#home')
 }
 console.log('Skeletons appeared during delayed loads and cleared in Purchase, Orders and Store')
}
await waitFor("!document.querySelector('#workspace-toolbar').hidden&&document.querySelector('#workspace-toolbar').offsetHeight>0")
await run(`window.themeMatches=(element, property, token)=>{
 if(!element)return false;
 const doc=element.ownerDocument,style=doc.defaultView.getComputedStyle.bind(doc.defaultView);
 const probe=doc.createElement('span');
 probe.hidden=true;
 probe.style[property]='var('+token+')';
 doc.body.append(probe);
 const expected=style(probe)[property],actual=style(element)[property];
 probe.remove();
 return expected===actual;
}`)
await waitFor("themeMatches(document.querySelector('#home'),'backgroundColor','--theme-surface')&&document.querySelectorAll('#sidebar .chosen').length===1&&[...document.querySelectorAll('#systems summary')].every(row=>getComputedStyle(row).backgroundColor==='rgba(0, 0, 0, 0)')")
await waitFor("themeMatches(document.body,'backgroundColor','--theme-canvas')&&themeMatches(document.body,'color','--theme-text')")
await waitFor("!!document.querySelector('#sidebar .nav-count')&&!document.querySelector('#sidebar [role=switch]')")
await waitFor("document.querySelector('#rail-name').textContent==='Refrasynth'&&document.querySelector('#rail-account').textContent==='Merge System'&&document.querySelector('#sidebar').getBoundingClientRect().left===12")
await click('#collapse')
await waitFor(`(()=>{
 const sidebar=document.querySelector('#sidebar'),logo=sidebar.querySelector('img');
 const purchase=sidebar.querySelector('[data-page="purchase/"]');
 return sidebar.getBoundingClientRect().width===76&&logo.complete&&logo.naturalWidth>0&&
  purchase.offsetWidth>0&&purchase.querySelector('svg')&&
  getComputedStyle(purchase.querySelector('.nav-text')).display==='none'&&
  document.querySelector('#rail-logout').offsetWidth>0;
})()`)
await run("document.querySelector('#systems [data-page=\"purchase/\"]').focus()")
await waitFor("!document.querySelector('#sidebar-tip').hidden&&document.querySelector('#sidebar-tip').textContent==='Purchase dashboard'")
await waitFor(`(()=>{
 const system=document.querySelector('#systems [data-module=purchase]');
 const icons=[...system.querySelectorAll('button .nav-icon svg')];
 return icons.length===Number(system.querySelector('.nav-count').textContent)&&
  new Set(icons.map(icon=>icon.getAttribute('class'))).size===icons.length&&
  icons.every(icon=>getComputedStyle(icon).color===getComputedStyle(icon.closest('button')).color);
})()`)
await click('#systems [data-page="purchase/"]')
await waitFor("document.querySelector('#workspace-toolbar').hidden&&document.querySelector('#page-menu').offsetWidth===0")
await waitFor("document.querySelector('#systems [data-page=\"purchase/\"]').classList.contains('chosen')")
await click('#collapse')
await waitFor("document.querySelector('#sidebar').getBoundingClientRect().width===252")
const dashboardButton = label => `Array.from(document.querySelector('iframe').contentDocument.querySelectorAll('button')).find(button=>button.textContent.trim()===${JSON.stringify(label)})`
await waitFor(`!!${dashboardButton('Log Material Lift')}`)
const moduleColor = `themeMatches(${dashboardButton('Raise Indent')},'backgroundColor','--theme-primary')`
const workspaceSystem = (system,name,page) => `(()=>{
 const frame=document.querySelector('iframe'),marker=document.querySelector('.page-marker');
 const view=frame?.contentDocument?.documentElement;
 return view?.dataset.system===${JSON.stringify(system)}&&
  themeMatches(frame,'backgroundColor','--theme-wash')&&
  themeMatches(frame.contentDocument.body,'backgroundColor','--theme-wash')&&
  getComputedStyle(frame).backgroundColor!==getComputedStyle(document.body).backgroundColor&&
  themeMatches(marker,'borderLeftColor',${JSON.stringify('--'+system+'-primary')})&&
  marker?.querySelector('.page-system strong').textContent===${JSON.stringify(name)}&&
  marker.querySelector('.page-route').textContent===${JSON.stringify(page)};
})()`
await waitFor(workspaceSystem('purchase','Purchase','Dashboard','#14763d'))
await waitFor(moduleColor)
const liftIconColor = color => `(()=>{
 const frame=document.querySelector('iframe');
 return frame.contentWindow.getComputedStyle(${dashboardButton('Log Material Lift')}.querySelector('svg')).color===${JSON.stringify(color)};
})()`
await waitFor(liftIconColor('rgb(12, 117, 128)'))
await click('#theme')
await waitFor("document.querySelector('#theme').getAttribute('aria-pressed')==='true'")
await waitFor(moduleColor)
await waitFor(liftIconColor('rgb(120, 212, 222)'))
await click('#theme')
await waitFor("document.querySelector('#theme').getAttribute('aria-pressed')==='false'")
await waitFor(moduleColor)
const cardColumns = count => `(()=>{
 const frame=document.querySelector('iframe');
 const cards=frame.contentDocument.querySelector('[aria-label="Purchase metrics"]');
 return !!cards&&frame.contentWindow.getComputedStyle(cards).gridTemplateColumns.split(' ').length===${count};
})()`
await waitFor(cardColumns(5))
await waitFor(`(()=>{
 const doc=document.querySelector('iframe').contentDocument;
 const board=doc.querySelector('[aria-label="Material lifecycle stages"]');
 const quickLink=[...doc.querySelectorAll('a')].find(link=>link.textContent.includes('Review Pending Approvals'));
 return !!board&&board.children.length===7&&board.scrollWidth>board.clientWidth&&
  board.clientHeight<220&&!board.querySelector('nav')&&doc.body.innerText.includes('Mr. Digeshwar')&&
  quickLink?.getBoundingClientRect().top-board.getBoundingClientRect().bottom<30;
})()`)
await waitFor(`(()=>{
 const charts=document.querySelector('iframe').contentDocument.querySelector('[aria-label="Purchase charts"]');
 return charts?.children.length===3&&[...charts.children].every(card=>card.clientHeight<280);
})()`)
await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
await waitFor(cardColumns(1))
await call('Emulation.setDeviceMetricsOverride',desktop)
await waitFor(cardColumns(5))
await run(`${dashboardButton('Log Material Lift')}.click()`)
await waitFor("document.querySelector('iframe').contentDocument.querySelector('[role=dialog]')?.textContent.includes('no purchase orders')")
await run("document.querySelector('iframe').contentDocument.querySelector('[role=dialog] button').click()")
await run(`${dashboardButton('Raise Indent')}.click()`)
await waitFor("document.querySelector('iframe').contentWindow.location.hash==='#/indents'")
await waitFor(workspaceSystem('purchase','Purchase','View / Raise Indent','#14763d'))
await waitFor("document.querySelector('#systems [data-page=\"purchase/indents\"]').getAttribute('aria-current')==='page'")
await waitFor(`!!${dashboardButton('Indent History')}`)
await run(`${dashboardButton('Indent History')}.click()`)
await waitFor(`(()=>{
 const doc=document.querySelector('iframe').contentDocument;
 const buttons=[...doc.querySelectorAll('button')].map(button=>button.textContent.trim());
 return doc.body.innerText.includes('No Indent Records Found')&&
  buttons.filter(label=>label==='Raise New Indent').length===1&&
  !buttons.includes('Fill Indent Form');
})()`)
await run(`${dashboardButton('Raise New Indent')}.click()`)
await waitFor(`!document.querySelector('iframe').contentDocument.body.innerText.includes('No Indent Records Found')`)
await click('#home')
await click('#systems [data-page="purchase/approvals"]')
const compactTable = emptyMessage => `(()=>{
 const doc=document.querySelector('iframe').contentDocument;
 const footer=doc.querySelector('nav[aria-label="Table pagination"]');
 if(!footer||!doc.body.innerText.includes(${JSON.stringify(emptyMessage)}))return false;
 const scroller=footer.parentElement;
 const card=scroller.parentElement;
 const scrollbar=scroller.offsetHeight-scroller.clientHeight;
 return card.getBoundingClientRect().bottom-footer.getBoundingClientRect().bottom-scrollbar<8;
})()`
await waitFor(compactTable('All Requisitions Reviewed'))
await waitFor(`!!${dashboardButton('Decision History')}`)
await run(`${dashboardButton('Decision History')}.click()`)
await waitFor(compactTable('No Indent Decisions Yet'))
await click('#home')
await click('#systems [data-page="purchase/deliveries"]')
await waitFor(compactTable('No pending PO balances waiting for dispatch.'))
await waitFor(`!!${dashboardButton('Dispatched Register')}`)
await run(`${dashboardButton('Dispatched Register')}.click()`)
await waitFor(compactTable('No Material Lifts Logged'))
await click('#home')
for(const [path,pendingMessage,historyTab,historyMessage] of [
 ['material-receipt','No Incoming Lifts Pending Receipt','Received Register','No Weighbridge Receipts Found'],
 ['lab-testing','No Lifts Pending Lab Test','Test History','No Lab Test Records Found'],
 ['bilty','No Pending Bilty Uploads','Bilty Register History','No Bilty Records Found'],
]){
 await click('#systems [data-page="purchase/'+path+'"]')
 await waitFor(compactTable(pendingMessage))
 await waitFor(`!!${dashboardButton(historyTab)}`)
 await run(`${dashboardButton(historyTab)}.click()`)
 await waitFor(compactTable(historyMessage))
 await click('#home')
}
await click('#systems [data-page="purchase/pos"]')
const poColumns = count => `(()=>{
 const frame=document.querySelector('iframe');
 const grid=frame.contentDocument.querySelector('[aria-label="PO reference and supplier"]');
 return !!grid&&grid.children.length===6&&
  frame.contentWindow.getComputedStyle(grid).gridTemplateColumns.split(' ').length===${count};
})()`
await waitFor(poColumns(3))
const poLogo = label => `(()=>{
 const img=document.querySelector('iframe').contentDocument.querySelector('img[alt='+JSON.stringify(${JSON.stringify(label)})+']');
 return !!img&&img.complete&&img.naturalWidth>0&&new URL(img.src).pathname==='/purchase/logo.png';
})()`
await waitFor(poLogo('Refrasynth Minerals & Chemicals Logo'))
await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
await waitFor(poColumns(1))
await call('Emulation.setDeviceMetricsOverride',desktop)
for(const [selector,value] of [['input[placeholder="Vendor / Party Name"]','Test supplier'],['table input[type="number"][required]','10']]){
 await run(`(()=>{
  const frame=document.querySelector('iframe'),win=frame.contentWindow;
  const input=frame.contentDocument.querySelector(${JSON.stringify(selector)});
  Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(value)});
  input.dispatchEvent(new win.Event('input',{bubbles:true}));
 })()`)
}
await waitFor(`${dashboardButton('Preview PO')}?.disabled===false`)
await run(`${dashboardButton('Preview PO')}.click()`)
await waitFor("document.querySelector('iframe').contentDocument.body.innerText.includes('Purchase Order Document Preview')")
await waitFor(poLogo('Refrasynth Logo'))
await click('#home')
await click('#systems [data-page="orders/dashboard"]')
await waitFor(workspaceSystem('orders','Order to collection','Dashboard','#286a45'))
const liveOrders = process.argv.includes('--live-orders-master')
if(liveOrders){
 const quickNavigation=(await call('Runtime.evaluate',{awaitPromise:true,returnByValue:true,expression:`(async()=>{
  const [shipments,orders,cancellations]=await Promise.all(['shipments','orders','order_cancellations'].map(async dataset=>{
   const response=await fetch('/workspace/orders-data?page=/dashboard&dataset='+dataset);
   return (await response.json()).data;
  }));
  const filled=value=>String(value??'').trim()!=='';
  return {
   '/check-po':orders.filter(row=>!filled(row.extra?.status1)).length+' pending',
   '/check-for-delivery':'Confirm stock',
   '/arrange-logistics':shipments.filter(row=>filled(row.lgst_no)).length+' arranged',
   '/make-invoice':shipments.filter(row=>filled(row.invoice_done_at)).length+' invoiced',
   '/full-kitting':shipments.filter(row=>filled(row.full_kitting_done_at)).length+' done',
   '/order-cancel':cancellations.filter(row=>!filled(row.approved_at)&&!filled(row.status)).length+' pending',
  };
 })()`})).result.value
 await waitFor(`(()=>{
  const doc=document.querySelector('iframe').contentDocument;
  const cards=doc.querySelector('[aria-label="Quick Navigation"]');
  const links=[...(cards?.querySelectorAll('a')||[])];
  return links.length===6&&links.every(link=>link.offsetTop===links[0].offsetTop)&&Object.entries(${JSON.stringify(quickNavigation)}).every(([route,description])=>{
   const card=cards.querySelector('a[href="#'+route+'"]');
   return card?.querySelector('p').textContent.trim()===description;
  });
 })()`)
 console.log('Dashboard Quick Navigation matched live counts',JSON.stringify(quickNavigation))
 const counts=(await call('Runtime.evaluate',{awaitPromise:true,returnByValue:true,expression:`(async()=>{
  const sources=[
   ['orders','/dashboard'],['dispatches','/dashboard'],['shipments','/dashboard'],
   ['order_cancellations','/order-cancel'],['material_returns','/material-return'],
   ['full_kitting','/full-kitting'],['tat_config','/mis-reporting'],['owners','/mis-reporting'],
  ];
  return Object.fromEntries(await Promise.all(sources.map(async([dataset,page])=>{
   const response=await fetch('/workspace/orders-data?'+new URLSearchParams({dataset,page}));
   const result=await response.json();
   return [dataset,result.success&&Array.isArray(result.data)?result.data.length:-1];
  })));
 })()`})).result.value
 if(!counts||Object.values(counts).some(count=>count<0)||!counts.orders||!counts.shipments)throw Error('Live Orders source check failed: '+JSON.stringify(counts))
 await waitFor(`(()=>{
  const doc=document.querySelector('iframe').contentDocument;
  const title=[...doc.querySelectorAll('h3,p,span')].find(el=>el.textContent.trim()==='Total Orders');
  return title?.parentElement.innerText.split(/\\s+/).includes(${JSON.stringify(String(counts.orders))})||
   doc.body.innerText.includes('Total Orders\\n'+${JSON.stringify(String(counts.orders))});
 })()`)
 await click('#systems [data-page="orders/mis-reporting"]')
 await waitFor(`!!${dashboardButton('TAT Management')}`)
 await run(`${dashboardButton('TAT Management')}.click()`)
 await waitFor("document.querySelector('iframe').contentDocument.querySelector('table tbody input[disabled]')?.value!=='' && !!document.querySelector('iframe').contentDocument.querySelector('table tbody input[disabled]')")
 console.log('Live Orders sources and dashboard verified',JSON.stringify(counts))
}
await click('#systems [data-page="orders/master-data"]')
const masterLabel = liveOrders ? 'Live Orders Master Data' : 'Preview options only'
await waitFor(`document.querySelector('iframe').contentDocument.body.innerText.includes(${JSON.stringify(masterLabel)})`)
const expected = liveOrders ? (await call('Runtime.evaluate',{awaitPromise:true,returnByValue:true,expression:`(async()=>{
 const response=await fetch('/workspace/orders-master');
 const {data}=await response.json();
 const [headers,...rows]=data;
 const filled=value=>String(value??'').trim()!=='';
 return {
  parties:rows.filter(row=>filled(row[1])).length,
  lists:headers.flatMap((label,index)=>[1,2,3].includes(index)||!filled(label)?[]:[
   [String(label).trim(),String(rows.filter(row=>filled(row[index])).length)]
  ])
 };
})()`})).result.value : null
const dropdownTab = `Dropdown Lists (${expected?.lists.length ?? 17})`
await waitFor(`!!${dashboardButton(dropdownTab)}`)
if(expected)await waitFor(`!!${dashboardButton(`Parties (${expected.parties})`)}`)
await run(`${dashboardButton(dropdownTab)}.click()`)
if(expected){
 await waitFor(`(()=>{
  const doc=document.querySelector('iframe').contentDocument;
  const buttons=[...doc.querySelectorAll('[aria-label="Master dropdown categories"] button')];
  const actual=buttons.map(button=>[...button.querySelectorAll('span')].map(span=>span.textContent.trim()));
  return JSON.stringify(actual)===${JSON.stringify(JSON.stringify(expected.lists))};
 })()`)
 await run(`(()=>{
  const doc=document.querySelector('iframe').contentDocument;
  [...doc.querySelectorAll('[aria-label="Master dropdown categories"] button')].find(button=>button.textContent.includes('Type of Transporting')).click();
 })()`)
 console.log('Live Master Data verified',expected.parties,'parties and',expected.lists.length,'dropdown counts')
}
await waitFor(`(()=>{
 const doc=document.querySelector('iframe').contentDocument;
 return doc.body.innerText.includes('Type of Transporting')&&
  [...doc.querySelectorAll('input')].some(input=>input.readOnly&&input.value==='Ex Factory')&&
  ${dashboardButton('Add')}?.disabled;
})()`)
await click('#systems [data-page="store/inventory"]')
await waitFor(workspaceSystem('store','Store & inventory','Inventory','#176953'))
await waitFor("!!document.querySelector('iframe').contentDocument.querySelector('.rs-store-table .rs-table-scroll')")
await waitFor("(()=>{const doc=document.querySelector('iframe').contentDocument,main=doc.querySelector('main');return main.scrollHeight-main.clientHeight<=20})()")
await run(`(()=>{
 const doc=document.querySelector('iframe').contentDocument;
 const frame=doc.querySelector('.rs-store-table .rs-table-scroll'),table=frame.querySelector('table');
 const count=table.tHead.rows[0].cells.length;
 const tbody=table.tBodies[0];
 for(let i=0;i<35;i++){
  const row=tbody.insertRow();
  for(let j=0;j<count;j++)row.insertCell().textContent='Test row '+i;
 }
 frame.scrollTop=180;
})()`)
await waitFor(`(()=>{
 const doc=document.querySelector('iframe').contentDocument;
 const frame=doc.querySelector('.rs-store-table .rs-table-scroll');
 const header=frame.querySelector('thead');
 return frame.scrollTop>0&&doc.querySelector('main').scrollTop===0&&Math.abs(header.getBoundingClientRect().top-frame.getBoundingClientRect().top)<4;
})()`)
await click('#home')
if(process.argv.includes('--store-workflow')){
 const frameDocument="document.querySelector('iframe').contentDocument"
 const openStore=async(path)=>{
  await click('#systems [data-page="store/'+path+'"]')
  await waitFor("document.querySelector('iframe')?.contentWindow.location.hash==="+JSON.stringify('#/'+path))
 }
 const hasHeaders=(...headers)=>`(()=>{
  const doc=${frameDocument};
  return [...doc.querySelectorAll('table')].some(table=>{
   const actual=[...table.querySelectorAll('th')].map(cell=>cell.textContent.trim());
   return ${JSON.stringify(headers)}.every(header=>actual.includes(header));
  });
 })()`
 const historyTab=`${frameDocument}.querySelector('[role="tab"][id$="-trigger-history"]')`
 const openHistory=async()=>{
  await waitFor(`!!${historyTab}`)
  await run(`${historyTab}.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}))`)
  await waitFor(`${historyTab}.getAttribute('aria-selected')==='true'`)
 }
 await openStore('procurement-tracker')
 await waitFor(`!!${dashboardButton('Pipeline Dashboard')}`)
 await waitFor(`(()=>{
  const frame=document.querySelector('iframe');
  const tabs=frame.contentDocument.querySelector('.procurement-tabs');
  const padding=parseFloat(getComputedStyle(frame).paddingLeft);
  return tabs&&padding>=8&&Math.abs(frame.getBoundingClientRect().left+padding+tabs.getBoundingClientRect().left-
   document.querySelector('.page-marker').getBoundingClientRect().left)<2;
 })()`)
 await run(`${dashboardButton('Pipeline Dashboard')}.click()`)
 await waitFor(`${frameDocument}.body.textContent.includes('Biggest Bottleneck')`)
 await run(`[...${frameDocument}.querySelectorAll('button')].find(button=>button.textContent.trim().startsWith('Pending Report')).click()`)
 await waitFor(`(()=>{
  const doc=${frameDocument},report=doc.querySelector('[aria-label="Pending Report"]');
  const search=report?.querySelector('input[type="search"]'),stage=report?.querySelector('select');
  const table=report?.querySelector('table');
  return !!search&&!!stage&&Math.abs(search.getBoundingClientRect().top-stage.getBoundingClientRect().top)<2&&
   table?.tHead.rows[0].cells.length===10&&table.textContent.includes('No pending items')&&
   report.textContent.includes('Biggest Bottleneck')&&report.textContent.includes('Days waiting:');
 })()`)
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
 await waitFor(`(()=>{
  const report=${frameDocument}.querySelector('[aria-label="Pending Report"]');
  const search=report?.querySelector('input[type="search"]'),stage=report?.querySelector('select');
  const frame=report?.querySelector('[aria-label="Pending items table"]');
  return search&&stage&&stage.getBoundingClientRect().top>search.getBoundingClientRect().bottom&&
   frame.scrollWidth>frame.clientWidth&&report.scrollWidth===report.clientWidth;
 })()`)
 await call('Emulation.setDeviceMetricsOverride',desktop)
 await run(`${dashboardButton('Lifecycle Report')}.click()`)
 await waitFor(`(()=>{
  const doc=${frameDocument},report=doc.querySelector('[aria-label="Lifecycle Report"]');
  const table=report?.querySelector('table'),frame=report?.querySelector('[aria-label="Lifecycle records table"]');
  const search=report?.querySelector('input[type="search"]'),filters=[...(report?.querySelectorAll('select')||[])];
  return table?.tHead.rows.length===2&&table.tHead.rows[0].cells.length===17&&
   frame.scrollWidth>frame.clientWidth&&search&&filters.length===2&&
   filters.every(filter=>Math.abs(filter.getBoundingClientRect().top-search.getBoundingClientRect().top)<2)&&
   report.textContent.includes('Days color guide:')&&table.textContent.includes('No records found');
 })()`)
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
 await waitFor(`(()=>{
  const report=${frameDocument}.querySelector('[aria-label="Lifecycle Report"]');
  const search=report?.querySelector('input[type="search"]');
  const filter=report?.querySelector('select');
  return search&&filter&&filter.getBoundingClientRect().top>search.getBoundingClientRect().bottom&&report.scrollWidth===report.clientWidth;
 })()`)
 await call('Emulation.setDeviceMetricsOverride',desktop)
 for(const path of ['technical-approval','management-approval','approve-indent','vendor-rate-update','store-in','Quality-Check-In-Received-Item']){
  await openStore(path)
  await waitFor(path==='approve-indent'?hasHeaders('Action','Approve Qty'):hasHeaders('Action'))
 }
 await openStore('get-lift')
 await openHistory()
 await waitFor(hasHeaders('Edit','PO Number'))
 for(const path of ['Payment-Status','Make-Payment']){
  await openStore(path)
  await waitFor(`!!${frameDocument}.querySelector('input[placeholder="Search..."]')&&!!${frameDocument}.querySelector('table thead')`)
  if(path==='Payment-Status')await waitFor(`${frameDocument}.body.innerText.includes('Payment Terms:')`)
 }
 await openHistory()
 await waitFor(`!!${frameDocument}.querySelector('input[placeholder="Search..."]')&&!!${frameDocument}.querySelector('table thead')`)
 await openStore('create-indent')
 const firmSelect=dashboardButton('Select Firm Name')
 await waitFor(`!!${firmSelect}`)
 await run(`(()=>{const button=${firmSelect};button.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}));})()`)
 await waitFor(`(()=>{
  const doc=${frameDocument},input=doc.querySelector('input[placeholder="Search Firm Name..."]');
  return !!input&&doc.defaultView.getComputedStyle(input).borderTopWidth==='0px';
 })()`)
 console.log('Store workflow verified on empty preview tables')
 await click('#home')
}
if(!process.argv.includes('--settings'))for(const key of routes){
 await click('#systems [data-page="'+key+'"]')
 await waitFor("document.querySelector('iframe')?.contentDocument?.body?.innerText?.trim().length>30")
 await waitFor("document.querySelector('iframe')?.contentWindow.location.hash==="+JSON.stringify('#'+key.slice(key.indexOf('/'))))
 if(audit){
 await delay(180)
 const metrics=await run(`(()=>{
 const w=document.querySelector('iframe').contentWindow,d=w.document
 const tables=[...d.querySelectorAll('table')].filter(t=>t.offsetWidth)
 if(!tables.length)return null
 let t=tables[0],p=t.parentElement,parents=[]
 while(p&&p!==d.body){
 const c=w.getComputedStyle(p)
 if(c.overflowY==='auto'||c.overflowY==='scroll'||p.scrollWidth>p.clientWidth+2)parents.push([p.tagName,p.className.slice(0,30),p.clientHeight,p.scrollHeight-p.clientHeight,p.scrollWidth-p.clientWidth])
 p=p.parentElement
 }
 return [document.documentElement.scrollHeight-innerHeight,d.documentElement.scrollHeight-w.innerHeight,t.getBoundingClientRect().top,t.rows[0]?.cells.length,parents]
 })()`)
 if(metrics)console.log(key,JSON.stringify(metrics))
 }
 await click('#home')
}
await click('#admin')
await waitFor("!!document.querySelector('input[name=phone]')")
await waitFor(`(()=>{
 const fields=document.querySelector('.profile-panel .fields'),password=document.querySelector('.password-card');
 return getComputedStyle(fields).gridTemplateColumns.split(' ').length===4&&
  password.getBoundingClientRect().left>fields.getBoundingClientRect().right&&
  Math.abs(password.offsetHeight-document.querySelector('.profile-panel .profile').offsetHeight)<2&&
  !document.querySelector('.profile-panel button.profile-appearance');
})()`)
await run("(()=>{const field=document.querySelector('input[name=phone]');field.value='abc';field.dispatchEvent(new Event('input',{bubbles:true}))})()")
await waitFor("!document.querySelector('input[name=phone]').checkValidity()")
await run("(()=>{const field=document.querySelector('input[name=phone]');field.value='+919876543210';field.dispatchEvent(new Event('input',{bubbles:true}))})()")
await waitFor("document.querySelector('input[name=phone]').checkValidity()")
await click('.settingsbar button:nth-child(2)')
await click('#add')
await run("document.querySelector('#editor input[name=name]').value='Team member'")
const next=()=>click('.drawer .solid')
await next()
await run("document.querySelector('#editor input[name=username]').value='member';document.querySelector('#editor input[type=password]').value="+JSON.stringify(password))
await next()
await next()
await click('.drawer details:first-of-type thead input')
await click('[aria-label="Inventory read"]')
await next()
await next()
await waitFor("document.querySelectorAll('.directory tbody tr').length===2")
const actionPoint=await run(`(()=>{
 const button=document.querySelector('.directory tbody tr:last-child td:last-child button');
 button.scrollIntoView({block:'nearest'});
 const bounds=button.getBoundingClientRect();
 return {x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2,button:'left',clickCount:1};
})()`)
await call('Input.dispatchMouseEvent',{...actionPoint,type:'mousePressed'})
await call('Input.dispatchMouseEvent',{...actionPoint,type:'mouseReleased'})
await click('.actions button:nth-child(2)')
await waitFor("document.querySelector('.drawer thead input').checked")
await click('.drawer footer button')
await click('#logout')
await submit({username:'member',password})
await waitFor("document.querySelectorAll('#systems [data-page]').length===16")
await click('#systems [data-page="purchase/"]')
await waitFor("document.querySelector('iframe').contentDocument.body.innerText.includes('Plant Operations')")
if(await run(`!!${dashboardButton('Raise Indent')} || !!${dashboardButton('Log Material Lift')}`))throw Error('Read-only user received a write shortcut')
await click('#systems [data-page="store/inventory"]')
await waitFor("document.querySelector('iframe')?.contentDocument?.body?.innerText.includes('Inventory')")
await call('Page.reload')
await delay(800)
await waitFor("document.querySelectorAll('#systems [data-page]').length===16")
await click('#admin')
await waitFor("document.querySelectorAll('.settingsbar button').length===1")
await waitFor("document.querySelector('#workspace-toolbar').hidden")
await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
await waitFor("matchMedia('(max-width:900px)').matches&&document.documentElement.scrollWidth<=390")
await click('#page-menu')
await waitFor("document.body.classList.contains('open')&&document.querySelector('#sidebar').getBoundingClientRect().width===252")
await click('#collapse')
await waitFor("document.querySelector('#sidebar').offsetWidth===0")
await click('#page-menu')
await click('#rail-logout')
await waitFor("!!document.querySelector('.signin form')")
console.log('Dashboard shortcuts, read-only access, Inventory layout, account actions and phone validation passed')
await send('Browser.close')
process.exit(0)
}
