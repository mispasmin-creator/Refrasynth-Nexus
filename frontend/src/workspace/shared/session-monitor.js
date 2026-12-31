// One timer and one in-flight verification per window; transient failures retry.
export function userViewReturnLabel(info) {
 return info?.initiatorRole === 'super-admin' ? 'Back to Super Admin' : 'Back to Admin';
}

export function startSessionMonitor({request, state, update, expired, target = window, document: doc = document, interval = 15000}) {
 target.stopWorkspaceSessionMonitor?.();
 let timer, flight, stopped = false;
 function stop() {
  stopped = true;
  target.clearTimeout(timer);
  target.removeEventListener('focus', focused);
  target.removeEventListener('pagehide', stop);
  doc.removeEventListener('visibilitychange', visible);
 }
 function visible() {if (!doc.hidden) verify();}
 function focused() {
  // Moving between the shell and its module frames is ordinary navigation.
  // Visibility changes and the existing timer still verify the session.
  if (doc.activeElement?.tagName !== 'IFRAME') verify();
 }
 function verify() {
  if (stopped || doc.hidden) return flight;
  if (flight) return flight;
  target.clearTimeout(timer);
  flight = (async () => {
   try {
    const check = await request('check');
    if (stopped) return;
    if (check.id !== state.id) {stop();expired();return;}
    if (check.version !== state.version) {
     const next = await request('state');
     if (stopped) return;
     if (next.id !== state.id) {stop();expired();return;}
     update(next);
    } else if (check.impersonation && state.impersonation && !(check.impersonation.serverNow < state.impersonation.serverNow)) {
     Object.assign(state.impersonation, check.impersonation);
     target.dispatchEvent(new CustomEvent('workspace:session-updated', {detail: state.impersonation}));
    }
   } catch (error) {
    if (!stopped && error.status === 401) {stop();expired();}
   } finally {
    flight = undefined;
    if (!stopped) timer = target.setTimeout(verify, interval);
   }
  })();
  return flight;
 }
 target.addEventListener('focus', focused);
 target.addEventListener('pagehide', stop, {once: true});
 doc.addEventListener('visibilitychange', visible);
 timer = target.setTimeout(verify, interval);
 target.stopWorkspaceSessionMonitor = stop;
 return {stop, verify};
}

// Warnings are per view and server expiry, and survive a refresh in this tab.
export function createViewExpiryWarnings(storage, sessionId) {
 let expiry, warned = 0;
 return (remaining, expiresAt) => {
  if (!Number.isFinite(remaining) || !Number.isFinite(expiresAt) || remaining <= 0 || remaining > 300) return;
  if (expiry !== expiresAt) {
   expiry = expiresAt;
   warned = 0;
   try {
    const saved = JSON.parse(storage.getItem('rs_view_expiry_warnings'));
    if (saved?.sessionId === sessionId && saved.expiresAt === expiry && [2,5].includes(saved.minutes)) warned = saved.minutes;
   } catch {}
  }
  const minutes = remaining <= 120 ? 2 : 5;
  if (warned && minutes >= warned) return;
  warned = minutes;
  try {storage.setItem('rs_view_expiry_warnings', JSON.stringify({sessionId, expiresAt: expiry, minutes}));} catch {}
  return `Your user-view session will end automatically in ${minutes} minutes or less. Extend the session to continue working.`;
 };
}

export function mergeSessionState(state, next) {
 const users = state.users;
 if (users && next.users) {
  const existing = new Map(users.map(user => [user.id, user]));
  users.splice(0, users.length, ...next.users.map(user => Object.assign(existing.get(user.id) || {}, user)));
 }
 const info = state.impersonation;
 const incoming = next.impersonation;
 const preserveClock = info && incoming && incoming.serverNow < info.serverNow;
 Object.assign(state, next, users ? {users} : {});
 if (info && incoming) state.impersonation = preserveClock ? info : Object.assign(info, incoming);
}

// Called only after revocation (or confirmed expiry); the Admin cookie is untouched.
export function closeUserViewTab(target = window, storage = sessionStorage) {
 storage.removeItem('rs_impersonation');
 try {target.opener?.focus();} catch {}
 target.close();
 target.setTimeout(() => {if (!target.closed) target.location.replace('/');}, 250);
}
