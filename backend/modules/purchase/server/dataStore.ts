/**
 * In-memory data store
 * Real records are loaded and synchronized with Google Sheets
 */

export interface SheetRowMap {
  INDENT: string[][];
  MGMT1: string[][];
  PO: string[][];
  DELIVERY: string[][];
  'LAB TESTING': string[][];
  'BILTY RECEIVED': string[][];
  'MATERIAL RECEIPT': string[][];
  ACCOUNTS: string[][];
  TALLY: string[][];
  'Order Cancel': string[][];
  'Manage Users': string[][];
  MISMATCH: string[][];
  Fms?: string[][];
  Report?: string[][];
  Master?: string[][];
}

export function getInitialSeedData(): SheetRowMap {
  return {
    INDENT: [],
    MGMT1: [],
    PO: [],
    DELIVERY: [],
    'LAB TESTING': [],
    'BILTY RECEIVED': [],
    'MATERIAL RECEIPT': [],
    ACCOUNTS: [],
    TALLY: [],
    'Order Cancel': [],
    'Manage Users': [],
    MISMATCH: [],
    Fms: [],
    Report: [],
    Master: [],
  };
}
