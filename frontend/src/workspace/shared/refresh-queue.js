// Preserve a fresh read after a write without queuing a reload per caller.
export function createRefreshQueue(refresh) {
 let active, queued;
 function run() {
  if (active) {
   if (!queued) {
    const next = () => { queued = undefined; return run(); };
    queued = active.then(next, next);
   }
   return queued;
  }
  active = Promise.resolve().then(refresh).finally(() => { active = undefined; });
  return active;
 }
 return run;
}
