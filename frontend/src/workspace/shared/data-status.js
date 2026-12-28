// Connection evidence comes from authorized business reads, never configuration alone.
export function describeConnectionIndicators(records) {
 const systems = [['purchase','Purchase'],['orders','Order to Collection'],['store','Store & Inventory']].map(([module,name]) => {
  const value = records.get(module);
  const state = !value ? 'checking' : value.ok ? 'connected' : 'disconnected';
  const label = `${name} — ${!value ? 'Checking connection' : value.ok ? 'Connected' : 'Disconnected'}`;
  return {module,state,label};
 });
 const fullyConnected = systems.every(system => system.state === 'connected');
 return {systems,fullyConnected,tooltip:(fullyConnected?'Fully connected\n':'')+systems.map(system=>system.label).join('\n')};
}
export function describeDataStatus(records, modules, names = {}) {
 const checked = modules.filter(module => records.has(module));
 const failed = checked.filter(module => !records.get(module).ok);
 const connected = checked.length - failed.length;
 const label = failed.length ? 'Data unavailable' : !checked.length ? 'Data not checked' : connected === modules.length ? 'Data connected' : `${connected}/${modules.length} systems connected`;
 const title = modules.map(module => {
  const value = records.get(module);
  return `${names[module] || module}: ${!value ? 'not checked yet' : value.ok ? 'last read succeeded' : 'last read failed'}`;
 }).join('\n');
 return {label, title};
}
