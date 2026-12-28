export function debitNoteUpdate(body: any) {
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0 || Math.abs(amount - Math.round(amount * 100) / 100) > 1e-8) throw new Error('Debit Amount must be positive with at most 2 decimal places');
  const reason = String(body.reason || '').trim();
  if (!reason) throw new Error('Remarks are required');
  const details: Record<string, string | number> = {};
  for (const key of ['liftNumber', 'indentNumber', 'returnNumber', 'firmName', 'partyName', 'productName', 'billNumber', 'transporterName', 'vehicleNumber', 'quantityDifferenceStatus']) {
    details[key] = String(body.details?.[key] ?? '').trim();
  }
  for (const key of ['quantity', 'productRate']) {
    const value = Number(body.details?.[key]);
    if (!Number.isFinite(value) || value < 0) throw new Error('Quantity and Product Rate must be non-negative numbers');
    details[key] = value;
  }
  for (const key of ['billImageUrl', 'creditNoteUrl', 'debitImageUrl']) {
    const value = String(body.details?.[key] || '').trim();
    if (value) {
      let url: URL;
      try { url = new URL(value); } catch { throw new Error('Image links must be valid HTTP or HTTPS URLs'); }
      if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Image links must be valid HTTP or HTTPS URLs');
    }
    details[key] = value;
  }
  return { amount, reason, edit_details: details };
}
