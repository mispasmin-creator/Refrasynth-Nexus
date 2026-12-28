import type { AccountsRecord, DeliveryRecord, PurchaseReturnRecord } from '../types';

export function purchaseReturnLiftOptions(accounts: AccountsRecord[], deliveries: DeliveryRecord[]) {
  const normalize = (value: string) => String(value || '').trim().toLowerCase();
  const deliveryByLift = new Map(deliveries.map((item) => [normalize(item.liftNumber), item]));
  const eligible = new Map<string, {
    liftNumber: string; poNumber: string; partyName: string; productName: string;
    rate: number; billNo: string; transporterName: string; truckNo: string;
    billImage: string; weightSlip: string; mismatchRemark: string;
  }>();
  for (const account of accounts) {
    if (['pending tally', 'audit done', 'reaudit done', 'tally done', 'pending final audit', 'completed'].includes(normalize(account.status))) continue;
    const key = normalize(account.liftNumber);
    if (!key) continue;
    const delivery = deliveryByLift.get(key);
    eligible.set(key, {
      liftNumber: account.liftNumber.trim(), poNumber: account.poNumber || delivery?.poNumber || '',
      partyName: account.partyName || delivery?.partyName || '', productName: account.productName || delivery?.productName || '',
      rate: account.rate ?? delivery?.rate ?? 0, billNo: account.billNo || delivery?.billNo || '',
      transporterName: account.transporterName || delivery?.transporterName || '', truckNo: account.truckNo || delivery?.truckNo || '',
      billImage: account.billImage || delivery?.billImage || '', weightSlip: account.weightSlipCopy || '',
      mismatchRemark: account.mismatchRemark || '',
    });
  }
  return [...eligible.values()].sort((a, b) => a.liftNumber.localeCompare(b.liftNumber, undefined, { numeric: true }));
}

export function isPurchaseReturnHistory(status: string): boolean {
  return ['approved', 'rejected', 'dispatched', 'completed'].includes(status);
}

export function returnedQuantity(returns: PurchaseReturnRecord[], liftNumber: string): number {
  return Number(returns.filter((item) => item.liftNumber.trim().toLowerCase() === liftNumber.trim().toLowerCase()
    && item.status !== 'rejected').reduce((sum, item) => sum + Number(item.quantity || 0), 0).toFixed(3));
}

export function nextReturnNumber(returns: PurchaseReturnRecord[]): string {
  const highest = returns.reduce((max, item) => {
    const match = item.returnNumber.match(/^PR-([0-9]{1,9})$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `PR-${String(highest + 1).padStart(3, '0')}`;
}
