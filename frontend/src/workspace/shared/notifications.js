const pending = [];
let handler;
export function notify(message, type = 'info', options = {}) {
 const item = {message: String(message), type, ...options};
 if (handler) handler(item);
 else if (!pending.some(value => value.message === item.message && value.type === item.type)) pending.push(item);
}
export function installNotifications(render) {
 handler = render;
 pending.splice(0).forEach(handler);
 window.workspaceToast = notify;
}

export function sessionExtensionNotice(error) {
 const detail = String(error?.message || '');
 if (error?.status === 409 && /maximum.*60 minutes|60 minutes remaining/i.test(detail)) {
  return {type:'warning', title:'Session Extension Unavailable', message:'Adding 15 minutes would exceed the 1-hour session limit. Please try again when 45 minutes or less remain.'};
 }
 if (error?.status === 401) return {type:'warning', message:'This user-view session has ended. Select Back to Admin to continue.'};
 if (error?.status === 403) return {type:'error', message:'Your current session is not authorized to extend this user view.'};
 if (error?.status === 409 && /Admin login expiry/i.test(detail)) return {type:'warning', message:'The original Admin login has reached its expiry limit. Sign in to the Admin account again to continue.'};
 if (error?.status === 409) return {type:'warning', message:'The session was updated by another request. Please try adding 15 minutes again.'};
 return {type:'error', message:'Session time could not be updated because the session service is unavailable. Please try again shortly.'};
}

const libraries = new WeakSet();
export function deduplicateToasts(toast) {
 if (libraries.has(toast)) return;
 libraries.add(toast);
 const visible = new Map();
 toast.onChange(({id, status, content, type}) => {
  if (typeof content !== 'string') return;
  const key = type + ':' + content;
  if (status === 'added') {
   const previous = visible.get(key);
   if (previous !== undefined && previous !== id && toast.isActive(previous)) toast.dismiss(id);
   else visible.set(key, id);
  } else if (status === 'removed' && visible.get(key) === id) visible.delete(key);
 });
}
