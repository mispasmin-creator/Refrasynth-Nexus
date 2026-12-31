// Share the exact import promise between navigation intent and React.lazy.
// This loads page code only; it never mounts a page or requests its business data.
export function createPreloadableLazy(lazy) {
 return loader => {
  let pending;
  const load = () => {
   if (!pending) pending = Promise.resolve().then(loader).catch(error => {
    pending = undefined;
    throw error;
   });
   return pending;
  };
  return Object.assign(lazy(load), {preload: load});
 };
}

export function installRoutePreloading(entries, target = window) {
 const pages = new Map(entries);
 target.preloadWorkspaceRoute = path => {
  const connection = target.navigator?.connection;
  if (connection?.saveData || ['slow-2g','2g'].includes(connection?.effectiveType)) return Promise.resolve(false);
  if (!target.canVisit?.(path)) return Promise.resolve(false);
  const page = pages.get(path);
  const component = page?.type || page;
  if (typeof component?.preload !== 'function') return Promise.resolve(false);
  return component.preload().then(() => true, () => false);
 };
}
