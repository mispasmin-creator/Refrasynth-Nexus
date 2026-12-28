// Action names map to the existing administrator-managed grants, not new roles.
export const actionGrant = action => ({add:'write', edit:'write', reject:'approve', bulk:'write'})[action] || action;
export const permissionMessage = action => ({
 add:'You are not authorized to add records.',
 edit:'You are not authorized to edit this record.',
 approve:'You are not authorized to approve this request.',
 reject:'You are not authorized to reject this request.',
 delete:'You are not authorized to delete this record.',
 export:'You are not authorized to export data.',
})[action] || 'You do not have permission to perform this action.';

export function canAct(access, system, page, tab, action='write') {
 if (!access || !page) return false;
 const permission=actionGrant(action), key=system+page.path;
 const permits=scope=>access[scope]?.includes(permission) || permission==='approve' && access[scope]?.includes('write');
 if (!permits(key)) return false;
 if (!page.tabs?.length) return true;
 if (tab == null) return page.tabs.every(item=>permits(key+'#'+item.id));
 const visited=new Set();
 while (tab != null) {
  if (visited.has(tab)) return false;
  visited.add(tab);
  const item=page.tabs.find(item=>item.id===tab);
  if (!item || !permits(key+'#'+tab)) return false;
  tab=item.parentTab;
 }
 return true;
}

// Explicit metadata takes precedence; legacy controls use their accessible name.
export function controlAction(control) {
 const explicit=control.getAttribute('data-workspace-action');
 if (explicit) return explicit;
 if (control.matches('[role="tab"], [role="combobox"], [aria-haspopup="listbox"], [data-workspace-refresh]')) return null;
 if (control.matches('a[href]') && !control.hasAttribute('download')) return null;
 const label=[control.getAttribute('aria-label'),control.getAttribute('title'),control.textContent,control.getAttribute('value')].filter(Boolean).join(' ').trim();
 if (/^(?:cancel|close|back|view|search|filter|refresh|clear|reset|select|next|previous)\b/i.test(label)) return null;
 if (/\bexport\b|\bdownload\s+(?:csv|excel|pdf|report)\b/i.test(label) || control.hasAttribute('download')) return 'export';
 if (/\breject\b/i.test(label)) return 'reject';
 if (/\b(?:approve|approval)\b/i.test(label)) return 'approve';
 if (/\b(?:delete|remove)\b/i.test(label)) return 'delete';
 if (/\b(?:edit|revise|update)\b/i.test(label)) return 'edit';
 if (/\b(?:add|create|raise|new|generate)\b/i.test(label)) return 'add';
 if (/\bmis\b/i.test(label)) return 'mis';
 if (/\bbulk\b/i.test(label)) return 'bulk';
 if (/\b(?:save|submit|confirm|upload|proceed|process|receive|issue|dispatch|complete|record)\b/i.test(label) || control.matches('button[type="submit"], input[type="submit"]')) return 'write';
 if (!label) {
  if (control.querySelector?.('.lucide-trash, .lucide-trash-2')) return 'delete';
  if (control.querySelector?.('.lucide-pencil, .lucide-pen, .lucide-square-pen')) return 'edit';
  if (control.querySelector?.('.lucide-plus, .lucide-circle-plus')) return 'add';
  if (control.querySelector?.('.lucide-download')) return 'export';
 }
}

export function installActionPermissions({document, window, current, can, warn}) {
 const selector='button, a[download], [role="button"], [role="menuitem"], input[type="submit"], [data-workspace-action]';
 const marked=new Map();
 let selectedTab, route;
 const normalize=value=>String(value||'').replace(/[^a-z0-9]/gi,'').toLowerCase();
 function tabFor(control) {
  const explicit=control.closest('[data-workspace-tab]');
  if (explicit) return explicit.dataset.workspaceTab;
  const page=current();
  const panel=control.closest('[role="tabpanel"]');
  const labelled=panel?.getAttribute('aria-labelledby');
  const selected=labelled ? [document.getElementById(labelled)] : [...document.querySelectorAll('[role="tab"][aria-selected="true"], [role="tab"][data-state="active"]')];
  const matches=selected.filter(Boolean).map(node=>page?.tabs?.find(tab=>[tab.id,tab.label].some(value=>normalize(value)===normalize(node.textContent) || normalize(value)===normalize(node.getAttribute('data-value'))))).filter(Boolean);
  if (route!==page?.path) {route=page?.path;selectedTab=undefined;}
  const activeScope=document.querySelector('#root [data-workspace-tab]:not([hidden])')?.dataset.workspaceTab;
  return matches.sort((a,b)=>Number(Boolean(b.parentTab))-Number(Boolean(a.parentTab)))[0]?.id || activeScope || selectedTab;
 }
 function restriction(control) {
  const page=current();
  if (!control.hasAttribute('data-workspace-action') && page?.tabs?.some(tab=>[tab.label,tab.id].some(value=>normalize(value)===normalize(control.textContent)))) return;
  let action=controlAction(control);
  const scope=control.closest('[data-workspace-action-scope]')?.dataset.workspaceActionScope;
  if (scope && action!==null && (!action || ['write','edit','add','bulk'].includes(action) && actionGrant(action)!==scope)) action=scope;
  const defaultAction=control.closest('[data-workspace-default-action]')?.dataset.workspaceDefaultAction;
  if (action==='write' && defaultAction) action=defaultAction;
  return action && !can(tabFor(control),action) ? action : undefined;
 }
 function restore(control, previous) {
  if (previous===null) control.removeAttribute('aria-disabled');
  else control.setAttribute('aria-disabled',previous);
  control.removeAttribute('data-workspace-restricted');
 }
 function refresh() {
  for (const [control, previous] of marked) {
   if (!control.isConnected || !restriction(control)) {restore(control,previous); marked.delete(control);}
  }
  for (const control of document.querySelectorAll(selector)) {
   if (!restriction(control)) continue;
   if (!marked.has(control)) marked.set(control,control.getAttribute('aria-disabled'));
   if (control.getAttribute('aria-disabled')!=='true') control.setAttribute('aria-disabled','true');
   if (!control.hasAttribute('data-workspace-restricted')) control.setAttribute('data-workspace-restricted','');
  }
 }
 let queued=false, lastNotice=0;
 function schedule() {
  if (queued) return;
  queued=true;
  queueMicrotask(()=>{queued=false;refresh();});
 }
 function guard(event) {
  if (event.type==='keydown' && !['Enter',' '].includes(event.key)) return;
  const control=event.submitter || (event.type==='submit' ? event.target.querySelector?.('button[type="submit"], input[type="submit"]') : event.target.closest?.(selector));
  if (event.type==='click' && control && !control.hasAttribute('data-workspace-action')) {
   const page=current();
   const tab=page?.tabs?.find(tab=>normalize(tab.label)===normalize(control.textContent) || normalize(tab.id)===normalize(control.textContent));
   if (tab) {route=page.path;selectedTab=tab.id;schedule();return;}
  }
  const action=control ? restriction(control) : event.type==='submit' && !can(tabFor(event.target),'write') ? 'write' : undefined;
  if (!action) return;
  event.preventDefault(); event.stopImmediatePropagation();
  // Stop pointer handlers before they open a dialog, but toast once on activation.
  if ((event.type!=='pointerdown' || control?.disabled) && Date.now()-lastNotice>600) {lastNotice=Date.now();warn(permissionMessage(action));}
 }
 for (const type of ['pointerdown','click','keydown','submit']) window.addEventListener(type,guard,true);
 const observer=new MutationObserver(schedule);
 observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-selected','data-state','aria-label','title','disabled','data-workspace-action','data-workspace-tab','data-workspace-default-action','data-workspace-action-scope']});
 window.addEventListener('hashchange',schedule);
 window.addEventListener('workspace:permissions-updated',schedule);
 window.addEventListener('pagehide',()=>observer.disconnect(),{once:true});
 refresh();
 return schedule;
}
