export const inWorkspace = typeof window !== 'undefined' && Boolean(window.workspaceUser);
export const ORDERS_READ_ONLY = 'UI testing mode. No changes were saved.';
export async function writeWorkspaceOrders(operation,payload){
 if(!window.workspaceBusinessEnabled)throw Error(ORDERS_READ_ONLY)
 const response=await fetch('/api/workspace-'+operation,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
 const result=await response.json()
 if(!response.ok||result.success===false)throw Error(result.error||'Could not save Orders data.')
 return result
}

export async function readWorkspaceOrders(dataset) {
  const response = await fetch('/workspace/orders-data?' + new URLSearchParams({ dataset }));
  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(result.error || 'Could not load live Orders data.');
  }
  return result.data;
}
