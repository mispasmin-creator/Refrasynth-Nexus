import React from 'react';

// Keep action columns visible. The workspace guard evaluates their original
// permission scope before any button handler can open a form or send a request.
export function permissionColumns<T>(columns: T[], tab: string, action: string): T[] {
 return columns.map(column => {
  const definition = column as T & {id?: string; header?: unknown; cell?: (...args: any[]) => React.ReactNode};
  if ((definition.id !== 'action' && definition.header !== 'Action') || typeof definition.cell !== 'function') return column;
  const cell = definition.cell;
  return {...column, cell: (...args: any[]) => (
   <span style={{display:'contents'}} data-workspace-tab={tab} data-workspace-action-scope={action}>
    {cell(...args)}
   </span>
  )};
 });
}
