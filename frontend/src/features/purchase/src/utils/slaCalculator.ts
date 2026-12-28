/**
 * Refrasynth Purchase FMS - SLA and Delay Calculations
 * Logic: planned = actual timestamp of previous stage + SLA business days (skip Sundays only)
 * delay = actual timestamp - planned timestamp
 */

import { DelayStatus, LifecycleStage } from '../types';

/**
 * Adds business days to a starting date, skipping Sundays (Sunday = 0).
 */
export function addBusinessDays(startDate: Date | string, businessDays: number): Date {
  const current = new Date(startDate);
  if (isNaN(current.getTime())) return new Date();

  let added = 0;
  while (added < businessDays) {
    current.setDate(current.getDate() + 1);
    // Skip Sundays
    if (current.getDay() !== 0) {
      added++;
    }
  }
  return current;
}

/**
 * Standard Stage SLA in business days
 */
export const STAGE_SLAS: Record<LifecycleStage, number> = {
  'Indent': 0, // baseline
  'Approved': 1, // Management approval within 1 business day
  'PO raised': 2, // PO generation within 2 business days
  'In transit': 4, // Lifting and transit lead time default
  'Received': 1, // Weighbridge & physical inspection within 1 business day
  'Quality check': 1, // Lab testing within 1 business day of receipt
  'Posted to Tally': 1, // Ledger entry within 1 business day of receipt
};

export interface DelayCalculationResult {
  plannedDate: string;
  actualDate?: string;
  delayDays: number;
  status: DelayStatus;
  statusLabel: string;
}

/**
 * Computes delay given previous stage date, SLA days, and actual date
 */
export function computeStageDelay(
  previousStageDate: string | Date,
  slaBusinessDays: number,
  actualStageDate?: string | Date
): DelayCalculationResult {
  const baseDate = new Date(previousStageDate);
  const planned = addBusinessDays(baseDate, slaBusinessDays);
  const now = new Date();

  const plannedStr = planned.toISOString().split('T')[0];

  if (actualStageDate) {
    const actual = new Date(actualStageDate);
    const actualStr = actual.toISOString().split('T')[0];

    // Difference in calendar days between actual and planned
    const diffTime = actual.getTime() - planned.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays <= 0) {
      return {
        plannedDate: plannedStr,
        actualDate: actualStr,
        delayDays: 0,
        status: 'on_time',
        statusLabel: 'On Time',
      };
    } else {
      return {
        plannedDate: plannedStr,
        actualDate: actualStr,
        delayDays: diffDays,
        status: 'delayed',
        statusLabel: `${diffDays}d Delay`,
      };
    }
  }

  // Pending stage
  const diffTime = now.getTime() - planned.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays > 0) {
    return {
      plannedDate: plannedStr,
      delayDays: diffDays,
      status: 'delayed',
      statusLabel: `${diffDays}d Overdue`,
    };
  }

  return {
    plannedDate: plannedStr,
    delayDays: 0,
    status: 'pending',
    statusLabel: 'Pending',
  };
}

export function formatIndianCurrency(amount: number): string {
  if (isNaN(amount)) return '₹0';
  return '₹' + amount.toLocaleString('en-IN');
}

export function formatQuantity(qty: number, unit = 'MT'): string {
  if (isNaN(qty)) return `0 ${unit}`;
  return `${qty.toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${unit}`;
}

/**
 * Formats every displayed date/time as DD-MM-YYYY HH:mm:ss.
 * Example: 26-10-2026 14:30:00
 */
export function formatDateStr(dateStr?: string | Date | number | null): string {
  if (!dateStr) return '-';
  const str = String(dateStr).trim();
  if (!str || str === '-' || str === '—') return '-';

  let d: Date | null = null;

  if (dateStr instanceof Date) {
    d = isNaN(dateStr.getTime()) ? null : dateStr;
  } else if (typeof dateStr === 'number') {
    const temp = new Date(dateStr);
    d = isNaN(temp.getTime()) ? null : temp;
  } else if (str.includes('Z') || str.includes('T') && (str.includes('+') || str.includes('-'))) {
    // Full ISO with timezone: parse using Date constructor to convert to local browser time
    const parsed = new Date(str);
    if (!isNaN(parsed.getTime())) {
      d = parsed;
    }
  }

  if (!d) {
    // 1. Match YYYY-MM-DD or YYYY/MM/DD with optional HH:mm:ss
    const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
    if (isoMatch) {
      const [, y, m, day, hh, min, sec] = isoMatch;
      d = new Date(
        Number(y),
        Number(m) - 1,
        Number(day),
        hh !== undefined ? Number(hh) : 0,
        min !== undefined ? Number(min) : 0,
        sec !== undefined ? Number(sec) : 0
      );
    } else {
      // 2. Match DD/MM/YYYY or MM/DD/YYYY with optional HH:mm:ss
      const slashMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
      if (slashMatch) {
        const [, p1, p2, y, hh, min, sec] = slashMatch;
        let num1 = Number(p1);
        let num2 = Number(p2);
        let month = num1;
        let day = num2;
        if (num1 > 12) {
          day = num1;
          month = num2;
        } else if (num2 > 12) {
          month = num1;
          day = num2;
        }
        d = new Date(
          Number(y),
          month - 1,
          day,
          hh !== undefined ? Number(hh) : 0,
          min !== undefined ? Number(min) : 0,
          sec !== undefined ? Number(sec) : 0
        );
      } else {
        const fallback = new Date(str);
        if (!isNaN(fallback.getTime())) {
          d = fallback;
        }
      }
    }
  }

  if (!d || isNaN(d.getTime())) return str;

  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = String(d.getFullYear());
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');

  return `${dd}-${mm}-${yyyy} ${hh}:${min}:${ss}`;
}
