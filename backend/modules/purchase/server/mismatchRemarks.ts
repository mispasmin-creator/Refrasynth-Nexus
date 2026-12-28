interface StoredMismatch {
  lift_id: string;
  status: string;
  action_type?: string;
  resolution_remark?: string;
  pr_remark?: string;
  updated_at?: string;
  created_at?: string;
}

// Keep the original review notes separate from later Audit/Return/Debit remarks.
export function mismatchRemarksByLift(rows: StoredMismatch[]): Map<string, string> {
  const notes = new Map<string, Set<string>>();
  for (const row of [...rows].sort((a, b) => String(b.updated_at || b.created_at || '').localeCompare(String(a.updated_at || a.created_at || '')))) {
    if (!['acknowledged', 'purchase_return', 'resolved', 'waived'].includes(row.status)) continue;
    const text = String((row.status === 'purchase_return' ? row.pr_remark : '') || row.resolution_remark || '').trim();
    const reviewed = ['Resolved to Accounts Audit', 'Purchase Return', 'Manual Acknowledge'].includes(row.action_type || '');
    if (!text || (!reviewed && text.startsWith('Automatically '))) continue;
    const set = notes.get(row.lift_id) || new Set<string>();
    set.add(text);
    notes.set(row.lift_id, set);
  }
  return new Map([...notes].map(([lift, remarks]) => [lift, [...remarks].join('\n\n')]));
}
