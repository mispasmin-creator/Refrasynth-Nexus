import {allowed} from '../../shared/access.js'
export function drawAccess(form,draft,names,catalog,summary){
 const rights=draft.rights
 const actions=['read','write','mis','approve','delete','export']
 form.innerHTML='<p class="hint">Column checkboxes apply to the entire system, including hidden rows. Other actions include Read. Clearing Read removes all grants. Business writes are disabled until a data source is connected.</p><div class="tools"><input type="search" placeholder="Search systems and pages" aria-label="Search permissions"><button type="button">Select read</button><button type="button">Clear</button><button type="button">Expand</button><button type="button">Collapse</button></div>'
 const rows=[],groups=[]
 const search=form.querySelector('input')
 search.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()}
 const [all,clear,expand,collapse]=form.querySelectorAll('button')
 function set(key,value){
  if(value)rights[key]??=['read']
  else delete rights[key]
 }
 function sync(){
  for(const row of rows){
   const assigned=rights[row.key]||[]
   row.inputs.forEach((box,i)=>{
    box.checked=assigned.includes(actions[i])
    box.disabled=i>0&&!assigned.includes('read')
   })
  }
  for(const g of groups){
   g.label.textContent=allowed(catalog[g.m],g.m,draft).length+' / '+catalog[g.m].length+' pages'
   g.columns.forEach((box,i)=>{
    const checked=g.rows.filter(r=>r.inputs[i].checked).length
    box.checked=checked===g.rows.length
    box.indeterminate=checked>0&&!box.checked
   })
   const n=g.rows.filter(r=>rights[r.key]?.includes('read')).length
   g.box.checked=n===g.rows.length
   g.box.indeterminate=n>0&&!g.box.checked
  }
  summary()
 }
 for(const m in names){
  const details=document.createElement('details')
  details.innerHTML='<summary><input type="checkbox" aria-label="All '+names[m]+' pages">'+names[m]+'<small></small></summary><div class="scroll"><table><thead><tr><th>Page / Tab</th>'+actions.map(a=>'<th scope="col"><label>'+a+'<input type="checkbox" aria-label="'+names[m]+' all '+a+'"></label></th>').join('')+'</tr></thead><tbody></tbody></table></div>'
  const group={m,details,columns:[...details.querySelectorAll("thead input")],box:details.querySelector('input'),label:details.querySelector('small'),rows:[]}
  group.columns.forEach((box,i)=>{
   const action=actions[i]
   box.onchange=()=>{
    for(const {key} of group.rows){
     if(action==='read')set(key,box.checked)
     else if(box.checked){
      set(key,true)
      if(!rights[key].includes(action))rights[key].push(action)
     }else if(rights[key])rights[key]=rights[key].filter(a=>a!==action)
    }
    sync()
   }
  })
  groups.push(group)
  form.append(details)
  group.box.onchange=()=>{for(const r of group.rows)set(r.key,group.box.checked);sync()}
  for(const p of catalog[m]){
   const parent=m+p.path
   const text=[names[m],p.label,...(p.tabs||[]).map(t=>t.label)].join(' ').toLowerCase()
   for(const t of [null,...p.tabs||[]]){
    const key=t?parent+'#'+t.id:parent,label=t?t.label:p.label
    const tr=details.querySelector('tbody').insertRow()
    tr.insertCell().textContent=(t?'↳ ':'')+label
    if(t)tr.className='child'
    const inputs=actions.map(action=>{
     const input=document.createElement('input')
     input.type='checkbox'
     input.setAttribute('aria-label',label+' '+action)
     tr.insertCell().append(input)
     input.onchange=()=>{
      if(action==='read'){
       set(key,input.checked)
       if(t&&input.checked)set(parent,true)
       if(!t)for(const tab of p.tabs||[])set(parent+'#'+tab.id,input.checked)
       if(t&&!input.checked&&!p.tabs.some(tab=>rights[parent+'#'+tab.id]))set(parent,false)
      }else if(input.checked)rights[key].push(action)
      else rights[key]=rights[key].filter(a=>a!==action)
      sync()
     }
     return input
    })
    const row={tr,inputs,key,text}
    rows.push(row)
    group.rows.push(row)
   }
  }
 }
 search.oninput=()=>{
  const q=search.value.trim().toLowerCase()
  for(const r of rows)r.tr.hidden=!r.text.includes(q)
  for(const g of groups){
   g.details.hidden=g.rows.every(r=>r.tr.hidden)
   if(q)g.details.open=true
   g.box.disabled=!!q
  }
 }
 function bulk(v){for(const r of rows)if(!r.tr.hidden)set(r.key,v);sync()}
 all.onclick=()=>bulk(true)
 clear.onclick=()=>bulk(false)
 expand.onclick=()=>groups.forEach(g=>g.details.open=true)
 collapse.onclick=()=>groups.forEach(g=>g.details.open=false)
 sync()
}