import { google } from 'googleapis';
import { getInitialSeedData, SheetRowMap } from './dataStore.js';
import { generatePoPdfBuffer } from './poPdfGenerator.js';

let inMemoryData: SheetRowMap = getInitialSeedData();
inMemoryData.MGMT1 = [];
let sheetsClient: any = null;
let lastSyncTimestamp = new Date().toISOString();
let cachedTabHeaders: Record<string, string[]> = {};
let hasInitialDataLoaded = false;
let lastFetchTimeMs = 0;
let isSyncingInBackground = false;
let ongoingSyncPromise: Promise<boolean> | null = null;
let lastMasterFetchTimeMs = 0;
const resolvedSheetTabNames: Record<string, string> = {};

const normalizeFmsHeader = (value: unknown) =>
  String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function normalizeFmsRows(rows: string[][], sourceHeaders: string[]): string[][] {
  if (!sourceHeaders.length) return rows;

  const sourceIndexes = new Map<string, number[]>();
  sourceHeaders.forEach((header, index) => {
    const key = normalizeFmsHeader(header);
    const indexes = sourceIndexes.get(key) || [];
    indexes.push(index);
    sourceIndexes.set(key, indexes);
  });

  const aliases: Record<string, string[]> = {
    delay1: ['timedelay1'],
    ponumber: ['indentnumber'],
    biltycopy: ['biltycopydrivelink'],
    biltyno: ['biltynumber', 'biltylrnumber', 'lrno'],
  };

  return rows.map((row) => {
    const occurrences = new Map<string, number>();
    return FMS_CANONICAL_HEADERS.map((header) => {
      const key = normalizeFmsHeader(header);
      const occurrence = occurrences.get(key) || 0;
      occurrences.set(key, occurrence + 1);

      const candidateKeys = [key, ...(aliases[key] || [])];
      for (const candidateKey of candidateKeys) {
        const indexes = sourceIndexes.get(candidateKey) || [];
        const sourceIndex = indexes[occurrence] ?? indexes[0];
        if (sourceIndex !== undefined) return String(row[sourceIndex] ?? '');
      }
      return '';
    });
  });
}

function normalizeRowsByHeaders(
  rows: string[][],
  sourceHeaders: string[],
  canonicalHeaders: readonly string[]
): string[][] {
  if (!sourceHeaders.length) return rows;
  const sourceIndex = new Map<string, number>();
  sourceHeaders.forEach((header, index) => {
    const key = normalizeFmsHeader(header);
    if (key && !sourceIndex.has(key)) sourceIndex.set(key, index);
  });
  return rows.map((row) =>
    canonicalHeaders.map((header) => {
      const index = sourceIndex.get(normalizeFmsHeader(header));
      return index === undefined ? '' : String(row[index] ?? '');
    })
  );
}

export function getAppsScriptUrl(): string | null {
  return (
    process.env.GOOGLE_APPS_SCRIPT_URL ||
    'https://script.google.com/macros/s/AKfycbyb9JHauLelQPQJHLVNAzLzuEQck3gaCqV0vrVsTGm8k9bZjqXP4-YAFTKj5JnQmmlhCQ/exec'
  );
}

export function getInMemoryData(): SheetRowMap {
  return inMemoryData;
}

export function getLastSyncTime(): string {
  return lastSyncTimestamp;
}

function getGoogleAuth() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  let privateKey = process.env.GOOGLE_PRIVATE_KEY;

  if (!email || !privateKey) {
    return null;
  }

  // Format private key newlines if they are escaped as \n
  if (privateKey.includes('\\n')) {
    privateKey = privateKey.replace(/\\n/g, '\n');
  }

  try {
    const auth = new google.auth.JWT({
      email,
      key: privateKey,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    return auth;
  } catch (err) {
    console.error('Failed to construct Google JWT Auth:', err);
    return null;
  }
}

export function getSheetsClient() {
  if (sheetsClient) return sheetsClient;
  const auth = getGoogleAuth();
  if (!auth) return null;
  sheetsClient = google.sheets({ version: 'v4', auth });
  return sheetsClient;
}

export async function testGoogleSheetsConnection(): Promise<{
  success: boolean;
  message: string;
  spreadsheetTitle?: string;
  sheetNames?: string[];
  mode?: 'apps-script' | 'service-account';
}> {
  const appsScriptUrl = getAppsScriptUrl();
  if (appsScriptUrl) {
    try {
      const response = await fetch(`${appsScriptUrl}?action=test`);
      const data: any = await response.json();
      if (data.status === 'success' || data.connected) {
        return {
          success: true,
          mode: 'apps-script',
          message: `Connected successfully to Google Sheet "${data.spreadsheetName || 'Refrasynth FMS'}" via Apps Script Web App!`,
          spreadsheetTitle: data.spreadsheetName,
          sheetNames: data.sheetNames || [],
        };
      } else {
        return {
          success: false,
          mode: 'apps-script',
          message: data.message || 'Apps Script returned an error response.',
        };
      }
    } catch (err: any) {
      return {
        success: false,
        mode: 'apps-script',
        message: `Apps Script connection error: ${err.message || 'Check URL and ensure "Who has access" is set to "Anyone"'}`,
      };
    }
  }

  const sheetId = process.env.GOOGLE_SHEET_ID;
  if (!sheetId) {
    return {
      success: false,
      message: 'GOOGLE_SHEET_ID or GOOGLE_APPS_SCRIPT_URL environment variable is missing.',
    };
  }

  const client = getSheetsClient();
  if (!client) {
    return {
      success: false,
      message:
        'Service account credentials (GOOGLE_SERVICE_ACCOUNT_EMAIL or GOOGLE_PRIVATE_KEY) not provided.',
    };
  }

  try {
    const res = await client.spreadsheets.get({
      spreadsheetId: sheetId,
    });
    const sheets = res.data.sheets?.map((s: any) => s.properties.title) || [];
    return {
      success: true,
      message: `Connected successfully to "${res.data.properties.title}"`,
      spreadsheetTitle: res.data.properties.title,
      sheetNames: sheets,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Error communicating with Google Sheets API.',
    };
  }
}

/**
 * Core synchronizer: fetches fresh data from Google Apps Script or Google Sheets API
 * Runs without blocking user interactions when called in the background.
 */
export async function syncFromGoogleSheetsNow(): Promise<boolean> {
  if (ongoingSyncPromise) {
    return ongoingSyncPromise;
  }

  ongoingSyncPromise = (async () => {
    isSyncingInBackground = true;
    try {
      const appsScriptUrl = getAppsScriptUrl();
      if (appsScriptUrl) {
        try {
          const response = await fetch(`${appsScriptUrl}?action=getAllData`);
          const json: any = await response.json();
          if (json.status === 'success' && json.data) {
            const newData: SheetRowMap = { ...inMemoryData };

            const isHeaderRow = (row: any[]) => {
              if (!row || row.length === 0) return true;
              const r0 = String(row[0] || '').trim().toLowerCase();
              const r1 = String(row[1] || '').trim().toLowerCase();
              if (
                r0 === 'timestamp' ||
                r0 === 'when' ||
                r0 === 'what who how' ||
                r0 === 'date of receiving' ||
                r0 === 'user id' ||
                r0 === 'userid' ||
                r0 === 'id'
              )
                return true;
              if (
                r1.includes('indent no') ||
                r1.includes('lift number') ||
                r1.includes('indent number') ||
                r1.includes('email') ||
                r1.includes('name') ||
                r1 === 'actual'
              )
                return true;
              return false;
            };

            const sanitizeRows = (rows: any[]) => {
              if (!Array.isArray(rows)) return [];
              return rows
                .filter((row) => Array.isArray(row) && !isHeaderRow(row))
                .map((row: any[]) =>
                  row.map((cell) => (cell === null || cell === undefined ? '' : String(cell)))
                );
            };

            // Process all tabs returned from Google Sheet
            Object.keys(json.data).forEach((t) => {
              if (Array.isArray(json.data[t])) {
                const responseHeaders = json.headers?.[t];
                if (Array.isArray(responseHeaders)) {
                  cachedTabHeaders[t] = responseHeaders.map((c: any) => String(c || '').trim());
                }
                const clean = sanitizeRows(json.data[t]);
                const lowerTab = t.trim().toLowerCase();
                const canonicalTab = lowerTab === 'accounts'
                  ? 'ACCOUNTS'
                  : lowerTab === 'tally'
                    ? 'TALLY'
                    : t;
                const normalizedRows = canonicalTab === 'ACCOUNTS' && Array.isArray(responseHeaders)
                  ? normalizeRowsByHeaders(clean, responseHeaders, ACCOUNTS_HEADERS)
                  : clean;
                newData[canonicalTab as keyof SheetRowMap] = normalizedRows;
                resolvedSheetTabNames[canonicalTab] = t;
                if (Array.isArray(responseHeaders)) {
                  cachedTabHeaders[canonicalTab] = responseHeaders.map((c: any) => String(c || '').trim());
                }
              }
            });

            // If MGMT1 tab was deleted from sheet, keep it empty
            if (!json.data['MGMT1'] || !Array.isArray(json.data['MGMT1'])) {
              newData['MGMT1'] = [];
            }

            // If sheet has 'Fms' tab, update both INDENT and Fms accurately
            if (json.data['Fms']) {
              const rawFms = sanitizeRows(json.data['Fms']);
              const sourceFmsHeaders = Array.isArray(json.headers?.['Fms'])
                ? json.headers['Fms'].map((c: any) => String(c || '').trim())
                : [];
              const cleanFms = normalizeFmsRows(rawFms, sourceFmsHeaders);
              newData['INDENT'] = cleanFms;
              newData['Fms'] = rawFms;

              const fmsPos: string[][] = [];
              cleanFms.forEach((row) => {
                const indentNo = String(row[1] || '').trim();
                const haveToMakePo = String(row[18] || '').trim();
                const partyName = String(row[19] || '').trim();
                if (indentNo && (haveToMakePo.toLowerCase() === 'yes' || partyName)) {
                  const qty = row[21] || '0';
                  fmsPos.push([
                    row[0] || '', // Timestamp
                    indentNo, // Indent Number
                    haveToMakePo || 'Yes', // Have To Make Po
                    partyName, // Party Name
                    row[20] || '', // Product Name
                    qty, // Quantity
                    row[22] || '0', // Rate
                    row[23] || '', // Alumina %
                    row[24] || '', // Iron %
                    row[25] || '5', // Lead Time
                    row[26] || `PO-${indentNo}.pdf`, // PO Copy
                    row[27] || '', // Total Amount
                    row[28] || '0', // Advance To Be Paid
                    row[29] || '', // To Be Paid Amount
                    row[30] || 'Against Delivery', // When To Be Paid
                    row[31] || 'FOR', // Type Of Delivery
                    row[32] || '', // Notes
                    '0', // Total Lifted
                    qty, // Pending Qty
                    '0', // Order Cancel Qty
                    'Active', // Status
                    row[10] || '', // Planned
                    row[16] || '', // Actual 2
                    row[17] || '0', // Time Delay 2
                    row[33] || '', // Planned 3 (Col 34 in Fms)
                    row[34] || '', // Actual 3 (Col 35 in Fms)
                    row[35] || '0', // Time Delay 3 (Col 36 in Fms)
                  ]);
                }
              });
              newData['PO'] = fmsPos;

              const fmsDeliveries: string[][] = [];
              cleanFms.forEach((row) => {
                const indentNo = String(row[1] || '').trim();
                const liftNumber = String(row[36] || '').trim(); // Col 37 (Lift Number)
                if (indentNo && liftNumber) {
                  const partyName = row[19] || '';
                  const productName = row[20] || '';
                  const liftQty = row[41] || '0';
                  const rate = row[47] || '0';
                  const truckQty = row[49] || liftQty;
                  fmsDeliveries.push([
                    row[34] || row[0] || '', // 0: Timestamp (Actual 3)
                    liftNumber, // 1: Lift Number
                    row[37] || 'Full Lift', // 2: Lift Type
                    `PO-${indentNo}`, // 3: PO Number
                    row[38] || '', // 4: Bill No
                    partyName, // 5: Party Name
                    productName, // 6: Product Name
                    row[40] || '', // 7: Area Lifting
                    liftQty, // 8: Qty
                    row[42] || '3', // 9: Lead Time
                    row[43] || '', // 10: Truck No
                    row[44] || '', // 11: Driver No
                    row[45] || '', // 12: Transporter Name
                    row[50] || '', // 13: Bill Image
                    row[46] || 'Per MT', // 14: Type of Rate
                    rate, // 15: Rate
                    truckQty, // 16: Truck Qty
                    row[33] || '', // 17: Planned 1
                    row[34] || '', // 18: Actual 1
                    row[35] || '0', // 19: Time Delay 1
                    '0.2%', // 20: Moisture
                    '0', // 21: Qty Difference
                    row[33] || '', // 22: Planned 2
                    row[34] || '', // 23: Actual 2
                    '0', // 24: Time Delay 2
                    row[54] || 'In Transit', // 25: Transit Status
                    row[33] || '', // 26: Planned 3
                    row[34] || '', // 27: Actual 3
                    '0', // 28: Time Delay 3
                    row[53] || '', // 29: Bilty Copy
                  ]);
                }
              });
              if (fmsDeliveries.length > 0) {
                const existing = newData['DELIVERY'] || [];
                const merged = [...fmsDeliveries];
                existing.forEach((d) => {
                  if (!merged.some((f) => f[1] === d[1])) {
                    merged.push(d);
                  }
                });
                newData['DELIVERY'] = merged;
              }

              // Extract Material Receipts from Fms tab so they persist permanently
              const fmsReceipts: string[][] = [];
              cleanFms.forEach((row) => {
                const indentNo = String(row[1] || '').trim();
                const liftNumber = String(row[36] || '').trim();
                const transitStatus = String(row[54] || '').trim();
                const actual4 = String(row[56] || '').trim();
                const slipNo = String(row[58] || '').trim();
                const grossWt = String(row[59] || '').trim();
                const tareWt = String(row[60] || '').trim();
                const netWt = String(row[61] || '').trim();
                const diffQty = String(row[62] || '').trim();
                const diffStatus = String(row[63] || '').trim();
                const condition = String(row[64] || 'Good').trim();
                const remarks = String(row[65] || '').trim();
                const weightSlipCopy = String(row[66] || '').trim();

                const isReceived =
                  liftNumber && Boolean(actual4 && actual4.trim() !== '');

                if (isReceived) {
                  const partyName = row[19] || '';
                  const productName = row[20] || '';
                  const billNo = row[38] || '';
                  const billedQty = row[49] || row[41] || '0';
                  const factoryNet = netWt || billedQty;
                  const finalDiffStatus = diffStatus || 'Normal';

                  fmsReceipts.push([
                    actual4 || row[0] || '', // 0: Timestamp
                    liftNumber, // 1: Lift Number
                    `PO-${indentNo}`, // 2: PO Number
                    billNo, // 3: Bill Number
                    partyName, // 4: Party Name
                    productName, // 5: Product Name
                    (actual4 || row[0] || '').split(' ')[0], // 6: Date Of Receiving
                    String(billedQty), // 7: Total Bill Quantity
                    String(factoryNet), // 8: Actual Quantity
                    condition || 'Good', // 9: Physical Condition
                    '0.2%', // 10: Moisture
                    finalDiffStatus, // 11: Qty Difference Status
                    String(diffQty || '0'), // 12: Difference Qty
                    '', // 13: Physical Image Of Product
                    slipNo, // 14: Weighbridge Slip No
                    weightSlipCopy, // 15: Weight Slip Copy (Drive Link)
                  ]);
                }
              });

              // Set MATERIAL RECEIPT from Fms tab (Google Sheet is source of truth)
              newData['MATERIAL RECEIPT'] = fmsReceipts;

              // Extract Lab Tests from Fms tab so they persist accurately
              const fmsLabTests: string[][] = [];
              cleanFms.forEach((row) => {
                const liftNumber = String(row[36] || '').trim();
                const actual5 = String(row[68] || '').trim();
                const labStatus = String(row[70] || '').trim();

                const isTested = liftNumber && Boolean(actual5 && actual5.trim() !== '');
                if (isTested) {
                  fmsLabTests.push([
                    actual5 || row[0] || '', // 0: Timestamp
                    liftNumber, // 1: Lift Number
                    labStatus || 'Pass', // 2: Status
                    (actual5 || row[0] || '').split(' ')[0], // 3: Date Of Test
                    String(row[71] || '0'), // 4: Moisture %
                    String(row[72] || '0'), // 5: BD %
                    String(row[73] || '0'), // 6: AP %
                    String(row[74] || '0'), // 7: Lab Iron %
                    String(row[75] || ''), // 8: Sieve Analysis
                    String(row[76] || '0'), // 9: LOI %
                    String(row[77] || '0'), // 10: SiO2 %
                    String(row[78] || '0'), // 11: CaO %
                    String(row[79] || '0'), // 12: MgO %
                    String(row[80] || '0'), // 13: TiO2 %
                    String(row[81] || '0'), // 14: K2O + Na2O %
                    String(row[82] || '0'), // 15: Free Iron %
                  ]);
                }
              });

              // Set LAB TESTING from Fms tab (Google Sheet is source of truth)
              newData['LAB TESTING'] = fmsLabTests;

              // Extract Bilty Records from Fms tab (Actual 6 or Bilty Copy or Bilty No)
              const fmsBilty: string[][] = [];
              cleanFms.forEach((row) => {
                const liftNumber = String(row[36] || '').trim();
                const actual6 = String(row[84] || '').trim();
                const biltyCopyVal = String(row[86] || '').trim();
                const biltyNoVal = String(row[87] || '').trim();
                const biltyVal = biltyCopyVal || biltyNoVal;
                const isUrl = biltyCopyVal.startsWith('http') || biltyCopyVal.startsWith('/');
                const biltyNo = biltyNoVal || (isUrl ? '' : biltyCopyVal);
                const biltyCopy = isUrl ? biltyCopyVal : (biltyCopyVal !== biltyNoVal ? biltyCopyVal : '');

                if (liftNumber && (actual6 || biltyVal)) {
                  fmsBilty.push([
                    actual6 || row[0] || '',
                    liftNumber,
                    biltyNo || biltyCopy,
                    biltyCopy || biltyNo,
                  ]);
                }
              });
              const existingBilty = newData['BILTY RECEIVED'] || [];
              const mergedBilty = [...fmsBilty];
              existingBilty.forEach((b) => {
                if (
                  b[1] &&
                  !mergedBilty.some(
                    (m) => String(m[1] || '').trim().toLowerCase() === String(b[1] || '').trim().toLowerCase()
                  )
                ) {
                  mergedBilty.push(b);
                }
              });
              newData['BILTY RECEIVED'] = mergedBilty;
            } else if (json.data['INDENT']) {
              const cleanIndent = sanitizeRows(json.data['INDENT']);
              newData['INDENT'] = cleanIndent;
              newData['Fms'] = cleanIndent;
            }

            const usersTabKey = Object.keys(json.data).find(
              (k) => k.trim().toLowerCase() === 'manage users' || k.trim().toLowerCase() === 'users'
            );
            if (usersTabKey && json.data[usersTabKey]) {
              const cleanUsers = sanitizeRows(json.data[usersTabKey]);
              newData['Manage Users'] = cleanUsers;
            }

            inMemoryData = newData;
            lastSyncTimestamp = new Date().toISOString();
            hasInitialDataLoaded = true;
            lastFetchTimeMs = Date.now();
            fetchMasterData(true).catch(() => {});
            return true;
          }
        } catch (err) {
          console.warn('Google Apps Script fetch failed in background sync:', err);
        }
      }

      const sheetId = process.env.GOOGLE_SHEET_ID;
      const client = getSheetsClient();
      if (sheetId && client) {
        const tabNames: (keyof SheetRowMap)[] = [
          'INDENT',
          'PO',
          'DELIVERY',
          'LAB TESTING',
          'BILTY RECEIVED',
          'MATERIAL RECEIPT',
          'ACCOUNTS',
          'TALLY',
          'Order Cancel',
          'Manage Users',
        ];
        const ranges = tabNames.map((tab) =>
          tab === 'Manage Users' ? `'${tab}'!A2:I` : `'${tab}'!A6:AD`
        );
        const response = await client.spreadsheets.values.batchGet({
          spreadsheetId: sheetId,
          ranges,
        });

        const valueRanges = response.data.valueRanges || [];
        const newData: SheetRowMap = { ...inMemoryData };

        tabNames.forEach((tab, index) => {
          const vr = valueRanges[index];
          if (vr && vr.values) {
            newData[tab] = vr.values;
          }
        });

        inMemoryData = newData;
        lastSyncTimestamp = new Date().toISOString();
        hasInitialDataLoaded = true;
        lastFetchTimeMs = Date.now();
        return true;
      }
      return false;
    } catch (err) {
      console.warn('Google Sheets background sync notice:', err);
      return false;
    } finally {
      isSyncingInBackground = false;
      ongoingSyncPromise = null;
    }
  })();

  return ongoingSyncPromise;
}

/**
 * Fetch all tabs from the Google Sheet or return instantaneous in-memory cache.
 * Stale-while-revalidate pattern: Returns cached memory in ~2ms while syncing in background!
 */
export async function fetchAllSheetData(forceFresh = false): Promise<{
  data: SheetRowMap;
  master: MasterData;
  source: 'google-sheets' | 'google-apps-script' | 'seed-fallback';
  lastSynced: string;
}> {
  // If in-memory cache is ready and caller didn't explicitly demand forceFresh, RETURN INSTANTLY!
  if (hasInitialDataLoaded && !forceFresh) {
    // If cache is older than 25 seconds, seamlessly trigger background update without blocking this call
    if (Date.now() - lastFetchTimeMs > 25000 && !isSyncingInBackground) {
      syncFromGoogleSheetsNow().catch((e) => console.warn('Background sync error:', e));
    }
    const master = await fetchMasterData(false);
    return {
      data: inMemoryData,
      master,
      source: 'google-apps-script',
      lastSynced: lastSyncTimestamp,
    };
  }

  // If first time cold-boot or force fresh requested, wait for sync
  await syncFromGoogleSheetsNow();
  const master = await fetchMasterData(forceFresh);
  return {
    data: inMemoryData,
    master,
    source: hasInitialDataLoaded ? 'google-apps-script' : 'seed-fallback',
    lastSynced: lastSyncTimestamp,
  };
}

/**
 * Append row to a specific sheet tab
 */
export async function appendRow(
  tabName: keyof SheetRowMap,
  rowValues: (string | number)[],
  asyncSync = false
): Promise<{ success: boolean; rowAppended: (string | number)[]; source: string }> {
  // Always update in-memory store immediately (0ms)
  const stringRow = rowValues.map((v) => (v === undefined || v === null ? '' : String(v)));
  if (!inMemoryData[tabName]) {
    inMemoryData[tabName] = [];
  }
  inMemoryData[tabName].push(stringRow);
  if (tabName === 'INDENT') {
    if (!inMemoryData['Fms']) inMemoryData['Fms'] = [];
    inMemoryData['Fms'].push(stringRow);
  } else if ((tabName as string) === 'Fms') {
    if (!inMemoryData['INDENT']) inMemoryData['INDENT'] = [];
    inMemoryData['INDENT'].push(stringRow);
  }
  lastSyncTimestamp = new Date().toISOString();

  const syncWorker = async () => {
    // Target tab in sheet: if INDENT, check whether to write to 'Fms' or 'INDENT'
    const targetSheetTab = tabName === 'INDENT'
      ? 'Fms'
      : resolvedSheetTabNames[String(tabName)] || (tabName === 'ACCOUNTS' ? 'Accounts' : tabName);

    // Check if Google Apps Script Web App is configured
    const appsScriptUrl = getAppsScriptUrl();
    if (appsScriptUrl) {
      try {
        const resp = await fetch(appsScriptUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'appendRow',
            tabName: targetSheetTab,
            rowValues: stringRow,
          }),
        });
        const resJson: any = await resp.json();
        if (resJson && resJson.status === 'success') {
          return {
            success: true,
            rowAppended: stringRow,
            source: 'google-apps-script',
          };
        }
      } catch (err: any) {
        console.warn('Google Apps Script append notice:', err);
      }
    }

    const sheetId = process.env.GOOGLE_SHEET_ID;
    const client = getSheetsClient();

    if (!sheetId || !client) {
      return {
        success: true,
        rowAppended: stringRow,
        source: 'seed-fallback (saved locally)',
      };
    }

    try {
      await client.spreadsheets.values.append({
        spreadsheetId: sheetId,
        range: `'${tabName}'!A:AD`,
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: [stringRow],
        },
      });

      return {
        success: true,
        rowAppended: stringRow,
        source: 'google-sheets',
      };
    } catch (err: any) {
      console.warn(`Notice appending to sheet tab "${tabName}":`, err);
      return {
        success: true,
        rowAppended: stringRow,
        source: 'seed-fallback',
      };
    }
  };

  if (asyncSync) {
    syncWorker().catch((err) => console.warn('Background appendRow notice:', err));
    return {
      success: true,
      rowAppended: stringRow,
      source: 'in-memory-fast',
    };
  }

  return await syncWorker();
}

/**
 * Update row in a specific tab by matching key (Indent No. or Lift No.)
 */
export async function updateIndentStatus(
  indentNo: string,
  newStatus: string,
  approvedQty?: number,
  actual1?: string,
  asyncSync = false
) {
  const actualDate = actual1 || new Date().toISOString().replace('T', ' ').substring(0, 19);
  const indents = inMemoryData.INDENT || [];
  const fms = inMemoryData.Fms || [];
  const targetIndent = String(indentNo || '').trim().toLowerCase();
  let rowIndex = -1;

  for (let i = 0; i < indents.length; i++) {
    if (String(indents[i][1] || '').trim().toLowerCase() === targetIndent) {
      rowIndex = i;
      while (indents[i].length < 15) indents[i].push('');
      indents[i][11] = actualDate; // Actual 1 column (index 11)
      indents[i][13] = newStatus; // Status 1 column (index 13)
      if (approvedQty !== undefined) {
        indents[i][14] = String(approvedQty); // Approved Qty column (index 14)
      }
      break;
    }
  }

  for (let i = 0; i < fms.length; i++) {
    if (String(fms[i][1] || '').trim().toLowerCase() === targetIndent) {
      while (fms[i].length < 15) fms[i].push('');
      fms[i][11] = actualDate;
      fms[i][13] = newStatus;
      if (approvedQty !== undefined) {
        fms[i][14] = String(approvedQty);
      }
      break;
    }
  }
  lastSyncTimestamp = new Date().toISOString();

  const syncWorker = async () => {
    const appsScriptUrl = getAppsScriptUrl();
    if (appsScriptUrl) {
      try {
        // First attempt updateIndentStatus with text/plain & redirect follow
        const res = await fetch(appsScriptUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'updateIndentStatus',
            indentNo,
            newStatus,
            approvedQty,
            actual1: actualDate,
          }),
          redirect: 'follow',
        });
        const resText = await res.text();
        let resJson: any = null;
        try {
          resJson = JSON.parse(resText);
        } catch (_) {}

        // If updateIndentStatus failed or INDENT tab wasn't found, try updateRow on 'Fms'
        if (!resJson || resJson.status !== 'success') {
          await fetch(appsScriptUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'updateRow',
              tabName: 'Fms',
              searchColumn: 'Indent No',
              searchValue: indentNo,
              updates: {
                'Actual 1': actualDate,
                'Status 1': newStatus,
                'Approved Qty': approvedQty !== undefined ? approvedQty : '',
                12: actualDate,
                14: newStatus,
                15: approvedQty !== undefined ? approvedQty : '',
              },
            }),
            redirect: 'follow',
          });
        }
      } catch (e) {
        console.warn('Google Apps Script status update notice:', e);
      }
    }

    const sheetId = process.env.GOOGLE_SHEET_ID;
    const client = getSheetsClient();

    if (sheetId && client && rowIndex !== -1) {
      try {
        const sheetRowNumber = rowIndex + 4;
        // Update Actual 1 (Col L)
        await client.spreadsheets.values.update({
          spreadsheetId: sheetId,
          range: `'Fms'!L${sheetRowNumber}`,
          valueInputOption: 'USER_ENTERED',
          requestBody: {
            values: [[actualDate]],
          },
        });

        // Update Status 1 and Approved Qty (Col N:O) without touching Delay 1 (Col M) or Planned 2 (Col P)
        await client.spreadsheets.values.update({
          spreadsheetId: sheetId,
          range: `'Fms'!N${sheetRowNumber}:O${sheetRowNumber}`,
          valueInputOption: 'USER_ENTERED',
          requestBody: {
            values: [[newStatus, approvedQty !== undefined ? String(approvedQty) : '']],
          },
        });
      } catch (e) {
        console.warn('Google Sheet update cell notice:', e);
      }
    }
  };

  if (asyncSync) {
    syncWorker().catch((err) => console.warn('Background updateIndentStatus notice:', err));
    return;
  }

  await syncWorker();
}

/**
 * Update PO details in Google Sheets 'Fms' tab when Make PO is completed or revised.
 * Headers updated in Fms:
 * - Actual 2 (Col 17)
 * - Time Delay 2 (Col 18)
 * - Have To Make Po (Col 19)
 * - Party Name (Col 20)
 * - Product Name (Col 21)
 * - Quantity (Col 22)
 * - Rate (Col 23)
 * - Alumina % (Col 24)
 * - Iron % (Col 25)
 * - Lead Time To Lift Total Qty (Col 26)
 * - PO Copy (Col 27)
 * - Total Amount (Col 28)
 * - Advance To Be Paid (Col 29)
 * - To Be Paid Amount (Col 30)
 * - When To Be Paid (Col 31)
 * - Type Of Delivery (Col 32)
 * - Notes (Col 33)
 */
export const FMS_CANONICAL_HEADERS = [
  'Timestamp',
  'Indent No',
  'Generated By',
  'Vendor Name',
  'Raw Material Name',
  'Quantity',
  'Current Stock As Per factory',
  'Type Of Indent',
  'Notes',
  'Delivery Order No.',
  'Planned 1',
  'Actual 1',
  'Delay 1',
  'Status 1',
  'Approved Qty',
  'Planned 2',
  'Actual 2',
  'Time Delay 2',
  'Have To Make Po',
  'Party Name',
  'Product Name',
  'Quantity',
  'Rate',
  'Alumina % ',
  'Iron %',
  'Lead Time To Lift Total Qty',
  'PO Copy',
  'Total Amount',
  'Advance To Be Paid',
  'To Be Paid Amount',
  'When To Be Paid',
  'Type Of Delivery',
  'Notes',
  'Planned 3',
  'Actual 3',
  'Time Delay 3',
  'Lift Number',
  'Lift Type',
  'Bill No',
  'Date Of Bill',
  'Area Lifting',
  'Lift Qty',
  'Lead Time To Factory',
  'Truck No',
  'Driver Contact',
  'Transporter Name',
  'Type Of Transporting Rate',
  'Transporting Rate',
  'Transportation Total Amount',
  'Material Billing Quantity',
  'Bill Copy (Drive Link)',
  'Has Builty',
  'Builty No',
  'Builty Copy (Drive Link)',
  'Transit Status',
  'Planned 4',
  'Actual 4',
  'Time Delay 4',
  'Weighbridge Slip No',
  'Gross Weight',
  'Tare Weight',
  'Factory Net Weight',
  'Shortage / Difference Qty',
  'Difference Status',
  'Material Physical Condition',
  'Plant Inspector Remarks',
  'Weight Slip Copy (Drive Link)',
  'Planned 5',
  'Actual 5',
  'Time Delay 5',
  'Lab Status',
  'Moisture %',
  'BD %',
  'AP %',
  'Lab Iron %',
  'Sieve Analysis',
  'LOI %',
  'SiO2 %',
  'CaO %',
  'MgO %',
  'TiO2 %',
  'K2O + Na2O %',
  'Free Iron %',
  'Planned 6',
  'Actual 6',
  'Time Delay 6',
  'Bilty Copy',
  'Bilty No.',
];

export async function updateFmsPoDetails(
  indentNumber: string,
  poData: any
): Promise<{ success: boolean; source: string }> {
  const actualDate = poData.actual2 || new Date().toISOString().replace('T', ' ').substring(0, 19);
  const qty = Number(poData.quantity) || 0;
  const rate = Number(poData.rate) || 0;
  const totalAmount = poData.totalAmount !== undefined ? Number(poData.totalAmount) : qty * rate;
  const advance = Number(poData.advanceToBePaid) || 0;
  const remaining = poData.toBePaidAmount !== undefined ? Number(poData.toBePaidAmount) : totalAmount - advance;

  const alumina = poData.aluminaPercent !== undefined && poData.aluminaPercent !== null ? String(poData.aluminaPercent) : '';
  const iron = poData.ironPercent !== undefined && poData.ironPercent !== null ? String(poData.ironPercent) : '';
  const leadTime = String(poData.leadTimeToLift !== undefined ? poData.leadTimeToLift : 5);
  let poCopy = poData.poCopy || '';

  // Auto-generate PO PDF and upload directly to Google Drive (Option B)
  if (!poCopy || (!poCopy.startsWith('http://') && !poCopy.startsWith('https://'))) {
    try {
      const pdfBuffer = await generatePoPdfBuffer({
        indentNumber,
        partyName: poData.partyName || '',
        productName: poData.productName || '',
        quantity: qty,
        rate: rate,
        aluminaPercent: alumina,
        ironPercent: iron,
        leadTimeToLift: leadTime,
        totalAmount,
        advanceToBePaid: advance,
        toBePaidAmount: remaining,
        whenToBePaid: poData.whenToBePaid || 'Against Delivery',
        typeOfDelivery: poData.typeOfDelivery || 'FOR',
        notes: poData.notes || '',
        timestamp: actualDate,
      });

      const fileName = `PO-${indentNumber}.pdf`;
      const uploadRes = await uploadFileToDrive({
        fileName,
        mimeType: 'application/pdf',
        base64Data: pdfBuffer.toString('base64'),
        folderId: process.env.GOOGLE_DRIVE_FOLDER_ID || '1YACXtwhmExx0bojVEpSF1ZQ9BU9FA8KM',
      });

      if (uploadRes && uploadRes.fileUrl) {
        poCopy = uploadRes.fileUrl;
      }
    } catch (uploadErr) {
      console.warn('Auto PO PDF Drive upload error:', uploadErr);
      if (!poCopy) poCopy = `PO-${indentNumber}.pdf`;
    }
  }

  const whenPaid = poData.whenToBePaid || 'Against Delivery';
  const deliveryType = poData.typeOfDelivery || 'FOR';
  const notes = poData.notes || '';

  // Dynamically detect header positions from Google Sheet Fms header row by header name
  const headers =
    cachedTabHeaders['Fms'] && cachedTabHeaders['Fms'].length > 0
      ? cachedTabHeaders['Fms']
      : FMS_CANONICAL_HEADERS;

  const norm = (s: any) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  const getColIndex = (headerName: string, fallbackIdx: number): number => {
    const target = norm(headerName);
    if (!target) return fallbackIdx;

    // 1. Exact match
    const exact = headers.findIndex((h) => {
      const nh = norm(h);
      return nh.length > 0 && nh === target;
    });
    if (exact !== -1) return exact;

    // 2. Partial match (only if length >= 3 to avoid matching empty cells)
    const partial = headers.findIndex((h) => {
      const nh = norm(h);
      return nh.length >= 3 && (target.includes(nh) || nh.includes(target));
    });
    if (partial !== -1) return partial;

    return fallbackIdx;
  };

  const colActual2 = getColIndex('Actual 2', 16);
  const colDelay2 = getColIndex('Time Delay 2', 17);
  const colHaveToMakePo = getColIndex('Have To Make Po', 18);
  const colPartyName = getColIndex('Party Name', 19);
  const colProductName = getColIndex('Product Name', 20);
  // Indent qty is index 5, PO qty is after ProductName
  let colQuantity = headers.findIndex((h, idx) => idx > colProductName && norm(h) === 'quantity');
  if (colQuantity === -1) colQuantity = 21;
  const colRate = getColIndex('Rate', 22);
  const colAlumina = getColIndex('Alumina %', 23);
  const colIron = getColIndex('Iron %', 24);
  const colLeadTime = getColIndex('Lead Time To Lift Total Qty', 25);
  const colPoCopy = getColIndex('PO Copy', 26);
  const colTotalAmount = getColIndex('Total Amount', 27);
  const colAdvance = getColIndex('Advance To Be Paid', 28);
  const colToBePaid = getColIndex('To Be Paid Amount', 29);
  const colWhenPaid = getColIndex('When To Be Paid', 30);
  const colDeliveryType = getColIndex('Type Of Delivery', 31);
  const colNotes = getColIndex('Notes', 32);

  const cleanIndentNo = String(indentNumber || '').replace(/^PO-/i, '').trim();

  // 1. Update in-memory 'Fms' and 'INDENT' records
  const updateList = [inMemoryData.Fms || []];
  let foundRowIndex = -1;

  for (const list of updateList) {
    for (let i = 0; i < list.length; i++) {
      const rowIndent = String(list[i][1] || '').trim();
      if (rowIndent === indentNumber || rowIndent === cleanIndentNo || `PO-${rowIndent}` === indentNumber) {
        foundRowIndex = i;
        const maxNeeded = Math.max(33, colNotes + 1);
        while (list[i].length < maxNeeded) list[i].push('');
        list[i][colActual2] = actualDate;
        list[i][colDelay2] = '0';
        list[i][colHaveToMakePo] = 'Yes';
        list[i][colPartyName] = poData.partyName || '';
        list[i][colProductName] = poData.productName || '';
        list[i][colQuantity] = String(qty);
        list[i][colRate] = String(rate);
        list[i][colAlumina] = alumina;
        list[i][colIron] = iron;
        list[i][colLeadTime] = leadTime;
        list[i][colPoCopy] = poCopy;
        list[i][colTotalAmount] = String(totalAmount);
        list[i][colAdvance] = String(advance);
        list[i][colToBePaid] = String(remaining);
        list[i][colWhenPaid] = whenPaid;
        list[i][colDeliveryType] = deliveryType;
        list[i][colNotes] = notes;
      }
    }
  }

  lastSyncTimestamp = new Date().toISOString();

  // 2. Update Google Apps Script dynamically by resolved 1-based column indices
  const appsScriptUrl = getAppsScriptUrl();
  if (appsScriptUrl) {
    try {
      const updatesPayload: Record<string, any> = {
        [`+${colActual2 + 1}`]: actualDate,
        [`+${colDelay2 + 1}`]: '0',
        [`+${colHaveToMakePo + 1}`]: 'Yes',
        [`+${colPartyName + 1}`]: poData.partyName || '',
        [`+${colProductName + 1}`]: poData.productName || '',
        [`+${colQuantity + 1}`]: qty,
        [`+${colRate + 1}`]: rate,
        [`+${colAlumina + 1}`]: alumina,
        [`+${colIron + 1}`]: iron,
        [`+${colLeadTime + 1}`]: leadTime,
        [`+${colPoCopy + 1}`]: poCopy,
        [`+${colTotalAmount + 1}`]: totalAmount,
        [`+${colAdvance + 1}`]: advance,
        [`+${colToBePaid + 1}`]: remaining,
        [`+${colWhenPaid + 1}`]: whenPaid,
        [`+${colDeliveryType + 1}`]: deliveryType,
        [`+${colNotes + 1}`]: notes,
      };

      const res = await fetch(appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updateRow',
          tabName: 'Fms',
          searchColumn: 2, // Search by Column B (Indent No)
          searchValue: cleanIndentNo || indentNumber,
          updates: updatesPayload,
        }),
      });
      const resJson: any = await res.json();
      if (resJson && resJson.status === 'success') {
        return { success: true, source: 'google-apps-script' };
      }
    } catch (err) {
      console.warn('Google Apps Script updateFmsPoDetails error:', err);
    }
  }

  // 3. Update Service Account (if configured)
  const sheetId = process.env.GOOGLE_SHEET_ID;
  const client = getSheetsClient();
  if (sheetId && client && foundRowIndex !== -1 && !getAppsScriptUrl()) {
    try {
      // Row 6 is header, first data row is 7
      const sheetRowNumber = foundRowIndex + 7;
      await client.spreadsheets.values.update({
        spreadsheetId: sheetId,
        range: `'Fms'!Q${sheetRowNumber}:AG${sheetRowNumber}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: [
            [
              actualDate,
              '0',
              'Yes',
              poData.partyName || '',
              poData.productName || '',
              qty,
              rate,
              alumina,
              iron,
              leadTime,
              poCopy,
              totalAmount,
              advance,
              remaining,
              whenPaid,
              deliveryType,
              notes,
            ],
          ],
        },
      });
    } catch (e) {
      console.warn('Failed to update Google Sheet Fms cells remotely via API:', e);
    }
  }

  return { success: true, source: 'synced' };
}

/**
 * Update Material Lift details directly into Google Sheet 'Fms' tab for the indent.
 * Headers updated:
 * Actual 3, Time Delay 3, Lift Number, Lift Type, Bill No, Date Of Bill, Area Lifting,
 * Lift Qty, Lead Time To Factory, Truck No, Driver Contact, Transporter Name,
 * Type Of Transporting Rate, Transporting Rate, Transportation Total Amount,
 * Material Billing Quantity, Bill Copy (Drive Link), Has Builty, Builty No,
 * Builty Copy (Drive Link), Transit Status
 */
export async function updateFmsLiftDetails(
  poNumberOrIndent: string,
  liftData: any
): Promise<{ success: boolean; source: string }> {
  const actual3 = liftData.actual3 || new Date().toISOString().replace('T', ' ').substring(0, 19);
  const liftNumber = String(liftData.liftNumber || '').trim();
  const liftType = String(liftData.type || 'Full Lift').trim();
  const billNo = String(liftData.billNo || '').trim();
  const dateOfBill = String(liftData.dateOfBill || liftData.billDate || actual3.split(' ')[0]).trim();
  const areaLifting = String(liftData.areaLifting || '').trim();
  const liftQty = Number(liftData.qty) || 0;
  const leadTimeToFactory = String(liftData.leadTimeToReachFactory || liftData.leadTimeDays || 3);
  const truckNo = String(liftData.truckNo || '').trim().toUpperCase();
  const driverContact = String(liftData.driverNo || liftData.driverContact || '').trim();
  const transporterName = String(liftData.transporterName || '').trim();
  const typeOfTransportingRate = String(liftData.typeOfRate || liftData.typeOfTransportingRate || 'Per MT').trim();
  const transportingRate = Number(liftData.rate || liftData.transportingPerMtRate) || 0;
  const transportationTotalAmount = Number(liftData.transportationTotalAmount) || (liftQty * transportingRate);
  const materialBillingQuantity = Number(liftData.materialBillingQuantity || liftData.truckQty) || liftQty;
  const billCopy = String(liftData.billImage || '').trim();
  const hasBuilty = String(liftData.hasBilty || (liftData.biltyNo ? 'Yes' : 'No')).trim();
  const builtyNo = String(liftData.biltyNo || '').trim();
  const builtyCopy = String(liftData.biltyCopy || '').trim();
  const transitStatus = String(liftData.transitStatus || 'In Transit').trim();

  const cleanIndent = String(poNumberOrIndent || '').replace(/^PO-/i, '').trim();

  // Dynamically resolve header indices
  const headers =
    cachedTabHeaders['Fms'] && cachedTabHeaders['Fms'].length > 0
      ? cachedTabHeaders['Fms']
      : FMS_CANONICAL_HEADERS;

  const norm = (s: any) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  const getColIndex = (headerName: string, fallbackIdx: number): number => {
    const target = norm(headerName);
    if (!target) return fallbackIdx;

    const exact = headers.findIndex((h) => {
      const nh = norm(h);
      return nh.length > 0 && nh === target;
    });
    if (exact !== -1) return exact;

    const partial = headers.findIndex((h) => {
      const nh = norm(h);
      return nh.length >= 3 && (target.includes(nh) || nh.includes(target));
    });
    if (partial !== -1) return partial;

    return fallbackIdx;
  };

  const colActual3 = getColIndex('Actual 3', 34); // Col 35 (0-indexed 34)
  const colTimeDelay3 = getColIndex('Time Delay 3', 35); // Col 36 (0-indexed 35)
  const colLiftNumber = getColIndex('Lift Number', 36); // Col 37 (0-indexed 36)
  const colLiftType = getColIndex('Lift Type', 37); // Col 38 (0-indexed 37)
  const colBillNo = getColIndex('Bill No', 38); // Col 39 (0-indexed 38)
  const colDateOfBill = getColIndex('Date Of Bill', 39); // Col 40 (0-indexed 39)
  const colAreaLifting = getColIndex('Area Lifting', 40); // Col 41 (0-indexed 40)
  const colLiftQty = getColIndex('Lift Qty', 41); // Col 42 (0-indexed 41)
  const colLeadTimeFactory = getColIndex('Lead Time To Factory', 42); // Col 43 (0-indexed 42)
  const colTruckNo = getColIndex('Truck No', 43); // Col 44 (0-indexed 43)
  const colDriverContact = getColIndex('Driver Contact', 44); // Col 45 (0-indexed 44)
  const colTransporterName = getColIndex('Transporter Name', 45); // Col 46 (0-indexed 45)
  const colTypeTransportRate = getColIndex('Type Of Transporting Rate', 46); // Col 47 (0-indexed 46)
  const colTransportRate = getColIndex('Transporting Rate', 47); // Col 48 (0-indexed 47)
  const colTransportTotal = getColIndex('Transportation Total Amount', 48); // Col 49 (0-indexed 48)
  const colBillingQty = getColIndex('Material Billing Quantity', 49); // Col 50 (0-indexed 49)
  const colBillCopy = getColIndex('Bill Copy (Drive Link)', 50); // Col 51 (0-indexed 50)
  const colHasBuilty = getColIndex('Has Builty', 51); // Col 52 (0-indexed 51)
  const colBuiltyNo = getColIndex('Builty No', 52); // Col 53 (0-indexed 52)
  const colBuiltyCopy = getColIndex('Builty Copy (Drive Link)', 53); // Col 54 (0-indexed 53)
  const colTransitStatus = getColIndex('Transit Status', 54); // Col 55 (0-indexed 54)

  // 1. Update in-memory 'Fms' and 'INDENT'
  const updateList = [inMemoryData.Fms || []];
  let matchedRowIndex = -1;

  for (const list of updateList) {
    for (let i = 0; i < list.length; i++) {
      const rowIndent = String(list[i][1] || '').trim();
      if (rowIndent === cleanIndent || rowIndent === poNumberOrIndent || `PO-${rowIndent}` === poNumberOrIndent) {
        matchedRowIndex = i;
        const maxNeeded = Math.max(55, colTransitStatus + 1);
        while (list[i].length < maxNeeded) list[i].push('');
        list[i][colActual3] = actual3;
        list[i][colTimeDelay3] = '0';
        list[i][colLiftNumber] = liftNumber;
        list[i][colLiftType] = liftType;
        list[i][colBillNo] = billNo;
        list[i][colDateOfBill] = dateOfBill;
        list[i][colAreaLifting] = areaLifting;
        list[i][colLiftQty] = String(liftQty);
        list[i][colLeadTimeFactory] = leadTimeToFactory;
        list[i][colTruckNo] = truckNo;
        list[i][colDriverContact] = driverContact;
        list[i][colTransporterName] = transporterName;
        list[i][colTypeTransportRate] = typeOfTransportingRate;
        list[i][colTransportRate] = String(transportingRate);
        list[i][colTransportTotal] = String(transportationTotalAmount);
        list[i][colBillingQty] = String(materialBillingQuantity);
        list[i][colBillCopy] = billCopy;
        list[i][colHasBuilty] = hasBuilty;
        list[i][colBuiltyNo] = builtyNo;
        list[i][colBuiltyCopy] = builtyCopy;
        list[i][colTransitStatus] = transitStatus;
      }
    }
  }

  // Also update in-memory DELIVERY so history tab reflects it immediately
  const delivs = inMemoryData.DELIVERY || [];
  const newDelivRow = [
    actual3,
    liftNumber,
    liftType,
    `PO-${cleanIndent}`,
    billNo,
    liftData.partyName || '',
    liftData.productName || '',
    areaLifting,
    String(liftQty),
    leadTimeToFactory,
    truckNo,
    driverContact,
    transporterName,
    billCopy,
    typeOfTransportingRate,
    String(transportingRate),
    String(materialBillingQuantity),
    actual3.split(' ')[0],
    actual3.split(' ')[0],
    '0',
    '0.2%',
    '0',
    actual3.split(' ')[0],
    actual3.split(' ')[0],
    '0',
    transitStatus,
    actual3.split(' ')[0],
    actual3.split(' ')[0],
    '0',
    builtyCopy,
  ];
  const existingIdx = delivs.findIndex((d) => d[1] === liftNumber);
  if (existingIdx !== -1) {
    delivs[existingIdx] = newDelivRow;
  } else {
    delivs.unshift(newDelivRow);
  }
  inMemoryData.DELIVERY = delivs;

  lastSyncTimestamp = new Date().toISOString();

  // 2. Google Apps Script Update via POST text/plain + follow redirect
  const appsScriptUrl = getAppsScriptUrl();
  if (appsScriptUrl) {
    try {
      const updatesPayload: Record<string, any> = {
        'Actual 3': actual3,
        'Lift Number': liftNumber,
        'Lift Type': liftType,
        'Bill No': billNo,
        'Date Of Bill': dateOfBill,
        'Area Lifting': areaLifting,
        'Lift Qty': liftQty,
        'Lead Time To Factory': leadTimeToFactory,
        'Truck No': truckNo,
        'Driver Contact': driverContact,
        'Transporter Name': transporterName,
        'Type Of Transporting Rate': typeOfTransportingRate,
        'Transporting Rate': transportingRate,
        'Transportation Total Amount': transportationTotalAmount,
        'Material Billing Quantity': materialBillingQuantity,
        'Bill Copy (Drive Link)': billCopy,
        'Has Builty': hasBuilty,
        'Builty No': builtyNo,
        'Builty Copy (Drive Link)': builtyCopy,
        'Transit Status': transitStatus,
      };

      const resp = await fetch(appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'updateRow',
          tabName: 'Fms',
          searchColumn: 'Indent No',
          searchValue: cleanIndent,
          updates: updatesPayload,
        }),
        redirect: 'follow',
      });
      const resText = await resp.text();
      console.log('updateFmsLiftDetails Apps Script response:', resText);
    } catch (gasErr) {
      console.warn('Google Apps Script Fms lift update error:', gasErr);
    }
  }

  // 3. Google Sheets Service Account update if configured
  const sheetId = process.env.GOOGLE_SHEET_ID;
  const client = getSheetsClient();
  if (sheetId && client && matchedRowIndex !== -1 && !getAppsScriptUrl()) {
    try {
      const sheetRowNumber = matchedRowIndex + 4;
      await client.spreadsheets.values.update({
        spreadsheetId: sheetId,
        range: `'Fms'!AI${sheetRowNumber}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [[actual3]] },
      });

      const valuesRowAfterDelay = [
        liftNumber,
        liftType,
        billNo,
        dateOfBill,
        areaLifting,
        liftQty,
        leadTimeToFactory,
        truckNo,
        driverContact,
        transporterName,
        typeOfTransportingRate,
        transportingRate,
        transportationTotalAmount,
        materialBillingQuantity,
        billCopy,
        hasBuilty,
        builtyNo,
        builtyCopy,
        transitStatus,
      ];

      await client.spreadsheets.values.update({
        spreadsheetId: sheetId,
        range: `'Fms'!AK${sheetRowNumber}:BC${sheetRowNumber}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [valuesRowAfterDelay] },
      });
    } catch (saErr) {
      console.warn('Google Sheets client update Fms lift error:', saErr);
    }
  }

  return { success: true, source: 'fms-sync' };
}

/**
 * Update Material Receipt details directly into Google Sheet 'Fms' tab for the lift.
 * Headers updated:
 * Actual 4, Weighbridge Slip No, Gross Weight, Tare Weight, Factory Net Weight,
 * Shortage / Difference Qty, Difference Status, Material Physical Condition,
 * Plant Inspector Remarks, Weight Slip Copy (Drive Link), Transit Status
 *
 * CRITICAL: Planned 4 and Time Delay 4 are NEVER updated/touched because they contain formulas.
 */
export async function updateFmsReceiptDetails(
  liftNumberOrPo: string,
  receiptData: any
): Promise<{ success: boolean; source: string }> {
  const actual4 = receiptData.actual4 || new Date().toISOString().replace('T', ' ').substring(0, 19);
  const liftNumber = String(receiptData.liftNumber || liftNumberOrPo || '').trim();
  const slipNo = String(receiptData.weighbridgeSlip || receiptData.imageOfWeightSlip || '').trim();
  const grossWt = Number(receiptData.grossWt) || 0;
  const tareWt = Number(receiptData.tareWt) || 0;
  const netWt = receiptData.netWt !== undefined && receiptData.netWt !== null
    ? Number(receiptData.netWt)
    : (receiptData.actualQuantity !== undefined && receiptData.actualQuantity !== null
      ? Number(receiptData.actualQuantity)
      : Math.max(0, Number((grossWt - tareWt).toFixed(2))));
  const billedQty = Number(receiptData.totalBillQuantity || receiptData.billedQty || receiptData.qty) || 0;
  const diffQty = receiptData.differenceQty !== undefined && receiptData.differenceQty !== null
    ? Number(receiptData.differenceQty)
    : Number((netWt - billedQty).toFixed(2));
  const diffStatus = receiptData.qtyDifferenceStatus || receiptData.diffStatus || (diffQty < 0 ? 'Shortage' : diffQty > 0 ? 'Excess' : 'Normal');
  const condition = String(receiptData.physicalCondition || receiptData.materialCondition || 'Good').trim();
  const remarks = String(receiptData.remarks || '').trim();
  const weightSlipCopy = String(receiptData.weightSlipCopy || receiptData.imageOfWeightSlip || '').trim();
  const transitStatus = 'Received';

  let cleanPo = String(receiptData.poNumber || '').replace(/^PO-/i, '').trim();
  if (!cleanPo && liftNumber) {
    const d = (inMemoryData.DELIVERY || []).find((row) => row[1] === liftNumber);
    if (d && d[3]) cleanPo = String(d[3]).replace(/^PO-/i, '').trim();
    if (!cleanPo) {
      const f = (inMemoryData.Fms || []).find((row) => row[36] === liftNumber);
      if (f && f[1]) cleanPo = String(f[1]).replace(/^PO-/i, '').trim();
    }
  }

  // Dynamically resolve header indices from Fms tab
  const headers =
    cachedTabHeaders['Fms'] && cachedTabHeaders['Fms'].length > 0
      ? cachedTabHeaders['Fms']
      : FMS_CANONICAL_HEADERS;

  const norm = (s: any) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  const getColIndex = (headerName: string, fallbackIdx: number): number => {
    const target = norm(headerName);
    if (!target) return fallbackIdx;

    const exact = headers.findIndex((h) => {
      const nh = norm(h);
      return nh.length > 0 && nh === target;
    });
    if (exact !== -1) return exact;

    const partial = headers.findIndex((h) => {
      const nh = norm(h);
      return nh.length >= 3 && (target.includes(nh) || nh.includes(target));
    });
    if (partial !== -1) return partial;

    return fallbackIdx;
  };

  const colLiftNumber = getColIndex('Lift Number', 36);
  const colTransitStatus = getColIndex('Transit Status', 54);
  const colActual4 = getColIndex('Actual 4', 56);
  const colSlipNo = getColIndex('Weighbridge Slip No', 58);
  const colGross = getColIndex('Gross Weight', 59);
  const colTare = getColIndex('Tare Weight', 60);
  const colNet = getColIndex('Factory Net Weight', 61);
  const colDiffQty = getColIndex('Shortage / Difference Qty', 62);
  const colDiffStatus = getColIndex('Difference Status', 63);
  const colCondition = getColIndex('Material Physical Condition', 64);
  const colRemarks = getColIndex('Plant Inspector Remarks', 65);
  const colWeightSlipCopy = getColIndex('Weight Slip Copy (Drive Link)', 66);

  // 1. Update in-memory 'Fms' and 'INDENT'
  const updateList = [inMemoryData.Fms || []];
  let matchedRowIndex = -1;

  for (const list of updateList) {
    for (let i = 0; i < list.length; i++) {
      const rowLift = String(list[i][colLiftNumber] || '').trim();
      const rowIndent = String(list[i][1] || '').trim();
      const isLiftMatch = rowLift && liftNumber && rowLift.toLowerCase() === liftNumber.toLowerCase();
      const isPoMatch = cleanPo && (rowIndent === cleanPo || `PO-${rowIndent}` === receiptData.poNumber);

      if (isLiftMatch || (isPoMatch && !rowLift)) {
        matchedRowIndex = i;
        const maxNeeded = Math.max(67, colWeightSlipCopy + 1, colRemarks + 1);
        while (list[i].length < maxNeeded) list[i].push('');

        // NOTE: Planned 4 and Time Delay 4 are explicitly NOT touched here!
        list[i][colActual4] = actual4;
        list[i][colSlipNo] = slipNo;
        list[i][colGross] = String(grossWt);
        list[i][colTare] = String(tareWt);
        list[i][colNet] = String(netWt);
        list[i][colDiffQty] = String(diffQty);
        list[i][colDiffStatus] = diffStatus;
        list[i][colCondition] = condition;
        list[i][colRemarks] = remarks;
        if (colWeightSlipCopy !== -1 && weightSlipCopy) {
          list[i][colWeightSlipCopy] = weightSlipCopy;
        }
        if (colTransitStatus !== -1) {
          list[i][colTransitStatus] = transitStatus;
        }
      }
    }
  }

  // Also update in-memory MATERIAL RECEIPT so UI immediately reflects it
  const receipts = inMemoryData['MATERIAL RECEIPT'] || [];
  const newReceiptRow = [
    actual4,
    liftNumber,
    receiptData.poNumber ? `PO-${cleanPo}` : '',
    receiptData.billNumber || receiptData.billNo || '',
    receiptData.partyName || '',
    receiptData.productName || '',
    actual4.split(' ')[0],
    String(billedQty),
    String(netWt),
    condition,
    '0.2%',
    diffStatus,
    String(diffQty),
    receiptData.physicalImageOfProduct || '',
    slipNo,
    weightSlipCopy,
  ];

  const existingIdx = receipts.findIndex((r) => r[1] === liftNumber);
  if (existingIdx !== -1) {
    receipts[existingIdx] = newReceiptRow;
  } else {
    receipts.unshift(newReceiptRow);
  }
  inMemoryData['MATERIAL RECEIPT'] = receipts;

  // Also update in-memory DELIVERY transit status to 'Received'
  const delivs = inMemoryData['DELIVERY'] || [];
  const deliv = delivs.find((d) => d[1] === liftNumber);
  if (deliv) {
    deliv[25] = 'Received';
  }

  lastSyncTimestamp = new Date().toISOString();

  // 2. Google Apps Script Update via updateRow (Header name driven, zero formula interference)
  const appsScriptUrl = getAppsScriptUrl();
  if (appsScriptUrl) {
    try {
      // NOTE: Planned 4 (col 56) and Time Delay 4 (col 58) are strictly omitted from updatesPayload to protect formulas!
      const updatesPayload: Record<string, any> = {
        'Actual 4': actual4,
        'Weighbridge Slip No': slipNo,
        'Gross Weight': grossWt,
        'Tare Weight': tareWt,
        'Factory Net Weight': netWt,
        'Shortage / Difference Qty': diffQty,
        'Difference Status': diffStatus,
        'Material Physical Condition': condition,
        'Plant Inspector Remarks': remarks,
        'Transit Status': transitStatus,
      };

      if (weightSlipCopy) {
        updatesPayload['Weight Slip Copy (Drive Link)'] = weightSlipCopy;
      }

      let updateSucceeded = false;

      // 1st Attempt: Search by header name so column shifts do not break matching.
      if (liftNumber) {
        const resp = await fetch(appsScriptUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'updateRow',
            tabName: 'Fms',
            searchColumn: 'Lift Number',
            searchValue: liftNumber,
            updates: updatesPayload,
          }),
          redirect: 'follow',
        });
        const resText = await resp.text();
        console.log('updateFmsReceiptDetails by Lift Number response:', resText);
        try {
          const parsed = JSON.parse(resText);
          if (parsed && parsed.status === 'success') {
            updateSucceeded = true;
          }
        } catch (_) {}
      }

      // 2nd Attempt Fallback: Search by 1-based column 2 (Indent No) if cleanPo exists
      if (!updateSucceeded && cleanPo) {
        const resp = await fetch(appsScriptUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'updateRow',
            tabName: 'Fms',
            searchColumn: 2,
            searchValue: cleanPo,
            updates: updatesPayload,
          }),
          redirect: 'follow',
        });
        const resText = await resp.text();
        console.log('updateFmsReceiptDetails by Indent No fallback response:', resText);
      }
    } catch (gasErr) {
      console.warn('Google Apps Script Fms receipt update error:', gasErr);
    }
  }

  // If the Accounts row already exists, keep its slip number and Drive copy link in sync.
  await syncAccountsWeightSlip(liftNumber, slipNo, weightSlipCopy);

  return { success: true, source: 'fms-sync' };
}

/**
 * Update Lab Testing details directly into Google Sheet 'Fms' tab for the lift.
 * Headers updated:
 * Actual 5, Lab Status, Moisture %, BD %, AP %, Lab Iron %, Sieve Analysis,
 * LOI %, SiO2 %, CaO %, MgO %, TiO2 %, K2O + Na2O %, Free Iron %
 *
 * CRITICAL: Planned 5 and Time Delay 5 are NEVER updated/touched because they contain formulas.
 */
export async function updateFmsLabTestDetails(
  liftNumber: string,
  labData: any
): Promise<{ success: boolean; source: string }> {
  const actual5 = labData.actual5 || labData.dateOfTest || new Date().toISOString().replace('T', ' ').substring(0, 19);
  const cleanLift = String(liftNumber || labData.liftNumber || '').trim();
  const labStatus = String(labData.status || 'Pass').trim();
  const moisture = labData.moisturePercent !== undefined && labData.moisturePercent !== null ? String(labData.moisturePercent) : '0';
  const bd = labData.bdPercent !== undefined && labData.bdPercent !== null ? String(labData.bdPercent) : '0';
  const ap = labData.apPercent !== undefined && labData.apPercent !== null ? String(labData.apPercent) : '0';
  const iron = labData.ironPercent !== undefined && labData.ironPercent !== null ? String(labData.ironPercent) : '0';
  const sieve = String(labData.sieveAnalysis || '').trim();
  const loi = labData.loiPercent !== undefined && labData.loiPercent !== null ? String(labData.loiPercent) : '0';
  const sio2 = labData.sio2Percent !== undefined && labData.sio2Percent !== null ? String(labData.sio2Percent) : '0';
  const cao = labData.caoPercent !== undefined && labData.caoPercent !== null ? String(labData.caoPercent) : '0';
  const mgo = labData.mgoPercent !== undefined && labData.mgoPercent !== null ? String(labData.mgoPercent) : '0';
  const tio2 = labData.tio2Percent !== undefined && labData.tio2Percent !== null ? String(labData.tio2Percent) : '0';
  const k2oNa2o = labData.k2oNa2oPercent !== undefined && labData.k2oNa2oPercent !== null ? String(labData.k2oNa2oPercent) : '0';
  const freeIron = labData.freeIronPercent !== undefined && labData.freeIronPercent !== null ? String(labData.freeIronPercent) : '0';

  // Dynamically resolve header indices from Fms tab
  const headers =
    cachedTabHeaders['Fms'] && cachedTabHeaders['Fms'].length > 0
      ? cachedTabHeaders['Fms']
      : FMS_CANONICAL_HEADERS;

  const norm = (s: any) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  const getColIndex = (headerName: string, fallbackIdx: number): number => {
    const target = norm(headerName);
    if (!target) return fallbackIdx;

    const exact = headers.findIndex((h) => {
      const nh = norm(h);
      return nh.length > 0 && nh === target;
    });
    if (exact !== -1) return exact;

    const partial = headers.findIndex((h) => {
      const nh = norm(h);
      return nh.length >= 3 && (target.includes(nh) || nh.includes(target));
    });
    if (partial !== -1) return partial;

    return fallbackIdx;
  };

  const colLiftNumber = getColIndex('Lift Number', 36);
  const colActual5 = getColIndex('Actual 5', 68);
  const colLabStatus = getColIndex('Lab Status', 70);
  const colMoisture = getColIndex('Moisture %', 71);
  const colBd = getColIndex('BD %', 72);
  const colAp = getColIndex('AP %', 73);
  const colIron = getColIndex('Lab Iron %', 74);
  const colSieve = getColIndex('Sieve Analysis', 75);
  const colLoi = getColIndex('LOI %', 76);
  const colSio2 = getColIndex('SiO2 %', 77);
  const colCao = getColIndex('CaO %', 78);
  const colMgo = getColIndex('MgO %', 79);
  const colTio2 = getColIndex('TiO2 %', 80);
  const colK2oNa2o = getColIndex('K2O + Na2O %', 81);
  const colFreeIron = getColIndex('Free Iron %', 82);

  // 1. Update in-memory 'Fms' and 'INDENT'
  const updateList = [inMemoryData.Fms || []];
  let matchedRowIndex = -1;

  for (const list of updateList) {
    for (let i = 0; i < list.length; i++) {
      const rowLift = String(list[i][colLiftNumber] || '').trim();
      if (rowLift && cleanLift && rowLift.toLowerCase() === cleanLift.toLowerCase()) {
        matchedRowIndex = i;
        const maxNeeded = Math.max(83, colFreeIron + 1);
        while (list[i].length < maxNeeded) list[i].push('');

        // Planned 5 and Time Delay 5 are explicitly NOT touched here!
        list[i][colActual5] = actual5;
        list[i][colLabStatus] = labStatus;
        list[i][colMoisture] = moisture;
        list[i][colBd] = bd;
        list[i][colAp] = ap;
        list[i][colIron] = iron;
        list[i][colSieve] = sieve;
        list[i][colLoi] = loi;
        list[i][colSio2] = sio2;
        list[i][colCao] = cao;
        list[i][colMgo] = mgo;
        list[i][colTio2] = tio2;
        list[i][colK2oNa2o] = k2oNa2o;
        list[i][colFreeIron] = freeIron;
      }
    }
  }

  // Also update in-memory LAB TESTING so UI reflects it immediately
  const labList = inMemoryData['LAB TESTING'] || [];
  const newLabRow = [
    actual5,
    cleanLift,
    labStatus,
    actual5.split(' ')[0],
    moisture,
    bd,
    ap,
    iron,
    sieve,
    loi,
    sio2,
    cao,
    mgo,
    tio2,
    k2oNa2o,
    freeIron,
  ];

  const existingIdx = labList.findIndex((r) => String(r[1] || '').toLowerCase() === cleanLift.toLowerCase());
  if (existingIdx !== -1) {
    labList[existingIdx] = newLabRow;
  } else {
    labList.unshift(newLabRow);
  }
  inMemoryData['LAB TESTING'] = labList;

  lastSyncTimestamp = new Date().toISOString();

  // 2. Google Apps Script Update via updateRow (Header name driven, zero formula interference)
  const appsScriptUrl = getAppsScriptUrl();
  if (appsScriptUrl) {
    try {
      const updatesPayload: Record<string, any> = {
        'Actual 5': actual5,
        'Lab Status': labStatus,
        'Moisture %': moisture,
        'BD %': bd,
        'AP %': ap,
        'Lab Iron %': iron,
        'Sieve Analysis': sieve,
        'LOI %': loi,
        'SiO2 %': sio2,
        'CaO %': cao,
        'MgO %': mgo,
        'TiO2 %': tio2,
        'K2O + Na2O %': k2oNa2o,
        'Free Iron %': freeIron,
      };

      const resp = await fetch(appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'updateRow',
          tabName: 'Fms',
          searchColumn: 'Lift Number',
          searchValue: cleanLift,
          updates: updatesPayload,
        }),
        redirect: 'follow',
      });
      const resText = await resp.text();
      console.log('updateFmsLabTestDetails Apps Script response:', resText);
    } catch (gasErr) {
      console.warn('Google Apps Script Fms lab test update error:', gasErr);
    }
  }

  // 3. Google Sheets Service Account update if configured
  const sheetId = process.env.GOOGLE_SHEET_ID;
  const client = getSheetsClient();
  if (sheetId && client && matchedRowIndex !== -1 && !getAppsScriptUrl()) {
    try {
      const sheetRowNumber = matchedRowIndex + 4;
      // Update Actual 5 (Col BQ / Col 69)
      await client.spreadsheets.values.update({
        spreadsheetId: sheetId,
        range: `'Fms'!BQ${sheetRowNumber}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [[actual5]] },
      });

      // Update Lab Status through Free Iron % (Col BS to CE / Col 71 to 83)
      const labValuesRow = [
        labStatus,
        moisture,
        bd,
        ap,
        iron,
        sieve,
        loi,
        sio2,
        cao,
        mgo,
        tio2,
        k2oNa2o,
        freeIron,
      ];
      await client.spreadsheets.values.update({
        spreadsheetId: sheetId,
        range: `'Fms'!BS${sheetRowNumber}:CE${sheetRowNumber}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [labValuesRow] },
      });
    } catch (saErr) {
      console.warn('Google Sheets client update Fms lab test error:', saErr);
    }
  }

  return { success: true, source: 'fms-sync' };
}

/**
 * Update Fms tab Bilty details (Actual 6, Bilty No., Bilty Copy)
 */
export async function updateFmsBiltyDetails(
  liftNumber: string,
  biltyData: any
): Promise<{ success: boolean; source: string }> {
  const cleanLift = String(liftNumber || '').trim();
  if (!cleanLift) return { success: false, source: 'invalid-lift' };

  const headers =
    cachedTabHeaders['Fms'] && cachedTabHeaders['Fms'].length > 0
      ? cachedTabHeaders['Fms']
      : FMS_CANONICAL_HEADERS;

  const norm = (s: any) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  const findCol = (candidates: string[], fallbackIdx: number): number => {
    if (!headers || headers.length === 0) return fallbackIdx;

    for (const cand of candidates) {
      const target = norm(cand);
      if (!target) continue;
      const idx = headers.findIndex((h) => norm(h) === target);
      if (idx !== -1) return idx;
    }

    for (const cand of candidates) {
      const target = norm(cand);
      if (!target || target.length < 3) continue;
      const idx = headers.findIndex((h) => {
        const nh = norm(h);
        return nh.length >= 3 && (nh.includes(target) || target.includes(nh));
      });
      if (idx !== -1) return idx;
    }

    return fallbackIdx;
  };

  const colLiftNumber = findCol(['Lift Number', 'Lift No', 'Lift No.'], 36);
  const colBiltyNo = findCol(['Bilty No.', 'Bilty No', 'Builty No', 'Builty No.', 'Bilty / LR Number', 'Bilty LR No', 'LR No'], 52);
  const colBiltyCopy = findCol(['Bilty Copy', 'Bilty Copy (Drive Link)', 'Builty Copy (Drive Link)', 'Builty Copy', 'Bilty Copy Link', 'Bilty Link'], 53);
  const colActual6 = findCol(['Actual 6', 'Actual6', 'Stage 6 Actual', 'Actual Stage 6'], 84);

  const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
  const actual6 = biltyData.actual6 || biltyData.biltyDate || nowStr;
  const biltyNo = biltyData.biltyNo || '';
  const biltyCopy = biltyData.biltyCopy || '';
  const biltyValToSave = biltyCopy || biltyNo;

  // 1. Update inMemoryData['Fms'] and inMemoryData['INDENT']
  const updateList = [inMemoryData['Fms'] || []];
  let matchedRowIndex = -1;

  for (const list of updateList) {
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      const rowLift = String(colLiftNumber !== -1 ? r[colLiftNumber] : '').trim();
      if (rowLift && cleanLift && rowLift.toLowerCase() === cleanLift.toLowerCase()) {
        matchedRowIndex = i;
        const maxNeeded = Math.max(colActual6 + 1, colBiltyCopy + 1, colBiltyNo + 1);
        while (r.length < maxNeeded) r.push('');
        if (colBiltyNo !== -1) r[colBiltyNo] = biltyNo;
        if (colBiltyCopy !== -1) r[colBiltyCopy] = biltyValToSave;
        if (colActual6 !== -1) r[colActual6] = actual6;
        break;
      }
    }
  }

  // 2. Update inMemoryData['BILTY RECEIVED']
  const biltyList = inMemoryData['BILTY RECEIVED'] || [];
  const existingIdx = biltyList.findIndex((r) => String(r[1] || '').toLowerCase() === cleanLift.toLowerCase());
  const newBiltyRow = [actual6, cleanLift, biltyNo, biltyCopy];
  if (existingIdx !== -1) {
    biltyList[existingIdx] = newBiltyRow;
  } else {
    biltyList.unshift(newBiltyRow);
  }
  inMemoryData['BILTY RECEIVED'] = biltyList;

  // Also update inMemoryData['DELIVERY'] so bilty copy is tracked in delivery row
  const delivs = inMemoryData['DELIVERY'] || [];
  const deliv = delivs.find((d) => String(d[1] || '').trim().toLowerCase() === cleanLift.toLowerCase());
  if (deliv) {
    while (deliv.length <= 29) deliv.push('');
    deliv[29] = biltyValToSave;
  }

  lastSyncTimestamp = new Date().toISOString();

  // 3. Post updates via Google Apps Script to Fms tab
  const appsScriptUrl = getAppsScriptUrl();
  if (appsScriptUrl) {
    try {
      const updatesPayload: Record<string, any> = {
        // Final Bilty Received stage only. Planned 6 remains formula-driven.
        'Bilty No.': biltyNo,
        'Bilty No': biltyNo,
        'Bilty Copy': biltyValToSave,
        'Bilty Copy (Drive Link)': biltyValToSave,
        'Actual 6': actual6,
        'Actual6': actual6,
      };

      // Update Fms tab searching by 1-based column number 37 (Lift Number)
      const resp = await fetch(appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'updateRow',
          tabName: 'Fms',
          searchColumn: 'Lift Number',
          searchValue: cleanLift,
          updates: updatesPayload,
        }),
        redirect: 'follow',
      });
      const resText = await resp.text();
      console.log('updateFmsBiltyDetails Apps Script response:', resText);
      let responseJson: any = null;
      try {
        responseJson = JSON.parse(resText);
      } catch {
        return { success: false, source: 'google-apps-script-invalid-response' };
      }
      if (!resp.ok || responseJson?.status !== 'success') {
        return { success: false, source: 'google-apps-script-error' };
      }
    } catch (err) {
      console.warn('Apps Script bilty sync error:', err);
      return { success: false, source: 'google-apps-script-error' };
    }
  }

  // 4. Update Service Account (if configured)
  const sheetId = process.env.GOOGLE_SHEET_ID;
  const client = getSheetsClient();
  if (sheetId && client && matchedRowIndex !== -1 && !getAppsScriptUrl()) {
    try {
      const sheetRowNumber = matchedRowIndex + 4;
      await client.spreadsheets.values.update({
        spreadsheetId: sheetId,
        range: `'Fms'!BA${sheetRowNumber}:BB${sheetRowNumber}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [[biltyNo, biltyValToSave]] },
      });
      await client.spreadsheets.values.update({
        spreadsheetId: sheetId,
        range: `'Fms'!CG${sheetRowNumber}:CI${sheetRowNumber}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [[actual6, biltyValToSave, biltyNo]] },
      });
    } catch (saErr) {
      console.warn('Google Sheets client update Fms bilty error:', saErr);
    }
  }

  return { success: true, source: 'fms-sync' };
}

const ACCOUNTS_HEADERS = [
  'Timestamp',
  'Date Of Receiving',
  'Lift Number',
  'Type',
  'Po Number',
  'Bill No.',
  'Party Name',
  'Product Name',
  'Qty',
  'Area Lifting',
  'Lead Time To Reach Factory',
  'Truck No.',
  'Driver No.',
  'Transporter Name',
  'Bill Image',
  'Bilty No.',
  'Type Of Rate',
  'Rate',
  'Truck Qty',
  'Bilty Image',
  'Qty Difference Status',
  'Difference Qty',
  'Weight Slip',
  'Weight Slip Copy (Drive Link)',
  'Total Freight',
  'Actual 1',
  'Status',
  'Remark 1',
] as const;

export type AccountsWorkflowAction =
  | 'audit-done'
  | 'audit-not-done'
  | 'rectify-done'
  | 'reaudit-done'
  | 'reaudit-not-done'
  | 'tally-done';

function accountsTabName(): string {
  return resolvedSheetTabNames.ACCOUNTS || 'Accounts';
}

async function postAppsScript(payload: Record<string, any>): Promise<any> {
  const appsScriptUrl = getAppsScriptUrl();
  if (!appsScriptUrl) return null;

  const response = await fetch(appsScriptUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });
  const text = await response.text();
  let result: any = null;
  try {
    result = JSON.parse(text);
  } catch {
    throw new Error(`Google Apps Script returned a non-JSON response (${response.status})`);
  }
  if (!response.ok || result?.status !== 'success') {
    throw new Error(result?.message || `Google Apps Script request failed (${response.status})`);
  }
  return result;
}

async function syncAccountsWeightSlip(
  liftNumber: string,
  slipNo: string,
  weightSlipCopy: string
): Promise<void> {
  const accounts = inMemoryData.ACCOUNTS || [];
  const index = accounts.findIndex(
    (row) => String(row[2] || '').trim().toLowerCase() === liftNumber.toLowerCase()
  );
  if (index < 0) return;

  const updates: Record<string, string> = { 'Weight Slip': slipNo };
  if (weightSlipCopy) updates['Weight Slip Copy (Drive Link)'] = weightSlipCopy;
  await postAppsScript({
    action: 'updateRow',
    tabName: accountsTabName(),
    searchColumn: 'Lift Number',
    searchValue: liftNumber,
    updates,
  });

  const row = [...accounts[index]];
  while (row.length < ACCOUNTS_HEADERS.length) row.push('');
  row[22] = slipNo;
  if (weightSlipCopy) row[23] = weightSlipCopy;
  accounts[index] = row;
  inMemoryData.ACCOUNTS = accounts;
}

/**
 * Create or refresh the Accounts row after Bilty Received Actual 6 is recorded.
 * Lift Number is the idempotency key. Workflow columns Y:AA are preserved on refresh.
 */
export async function upsertAccountsFromFms(
  liftNumber: string,
  actual6?: string
): Promise<{ success: boolean; operation: 'inserted' | 'updated'; row: string[] }> {
  const cleanLift = String(liftNumber || '').trim();
  if (!cleanLift) throw new Error('Lift Number is required for Accounts sync');

  const rawHeaders = cachedTabHeaders.Fms?.length ? cachedTabHeaders.Fms : FMS_CANONICAL_HEADERS;
  const normalizedHeaders = rawHeaders.map(normalizeFmsHeader);
  const liftColumn = normalizedHeaders.findIndex((header) => header === 'liftnumber');
  const rawFmsRow = (inMemoryData.Fms || []).find((row) =>
    String(row[liftColumn >= 0 ? liftColumn : 36] || '').trim().toLowerCase() === cleanLift.toLowerCase()
  );
  if (!rawFmsRow) throw new Error(`Lift ${cleanLift} was not found in Fms`);

  const fms = normalizeFmsRows([rawFmsRow], rawHeaders)[0];
  const accounts = inMemoryData.ACCOUNTS || [];
  const existingIndex = accounts.findIndex(
    (row) => String(row[2] || '').trim().toLowerCase() === cleanLift.toLowerCase()
  );
  const existing = existingIndex >= 0 ? accounts[existingIndex] : [];
  const indentNo = String(fms[1] || '').trim();
  const poNumber = /^po-/i.test(indentNo) ? indentNo : indentNo ? `PO-${indentNo}` : '';
  const receivedAt = String(fms[56] || '').trim();
  const biltyTimestamp = String(actual6 || fms[84] || fms[0] || '').trim();
  const qty = String(fms[41] || fms[49] || '0');

  const row = [
    biltyTimestamp,
    receivedAt ? receivedAt.split(' ')[0] : '',
    cleanLift,
    String(fms[37] || ''),
    poNumber,
    String(fms[38] || ''),
    String(fms[19] || ''),
    String(fms[20] || ''),
    qty,
    String(fms[40] || ''),
    String(fms[42] || ''),
    String(fms[43] || ''),
    String(fms[44] || ''),
    String(fms[45] || ''),
    String(fms[50] || ''),
    String(fms[87] || ''),
    String(fms[46] || ''),
    String(fms[47] || ''),
    String(fms[49] || qty),
    String(fms[86] || ''),
    String(fms[63] || ''),
    String(fms[62] || ''),
    String(fms[58] || ''),
    String(fms[66] || ''),
    String(fms[48] || ''),
    String(existing[25] || ''),
    String(existing[26] || 'Pending Audit'),
    String(existing[27] || ''),
  ];

  if (existingIndex >= 0) {
    const sourceUpdates = Object.fromEntries(
      ACCOUNTS_HEADERS.slice(0, 25).map((header, index) => [header, row[index]])
    );
    await postAppsScript({
      action: 'updateRow',
      tabName: accountsTabName(),
      searchColumn: 'Lift Number',
      searchValue: cleanLift,
      updates: sourceUpdates,
    });
    accounts[existingIndex] = row;
    inMemoryData.ACCOUNTS = accounts;
    lastSyncTimestamp = new Date().toISOString();
    return { success: true, operation: 'updated', row };
  }

  const appsScriptUrl = getAppsScriptUrl();
  if (appsScriptUrl) {
    await postAppsScript({
      action: 'appendRow',
      tabName: accountsTabName(),
      data: Object.fromEntries(ACCOUNTS_HEADERS.map((header, index) => [header, row[index]])),
    });
    accounts.push(row);
    inMemoryData.ACCOUNTS = accounts;
    lastSyncTimestamp = new Date().toISOString();
  } else {
    await appendRow('ACCOUNTS', row);
  }
  return { success: true, operation: 'inserted', row };
}

/** Update the four Accounts page stages using the existing Actual 1, Status and Remark 1 columns. */
export async function updateAccountsWorkflow(
  liftNumber: string,
  action: AccountsWorkflowAction,
  remark = ''
): Promise<{ success: boolean; status: string; actual1: string; remark1: string }> {
  const cleanLift = String(liftNumber || '').trim();
  const accounts = inMemoryData.ACCOUNTS || [];
  const index = accounts.findIndex(
    (row) => String(row[2] || '').trim().toLowerCase() === cleanLift.toLowerCase()
  );
  if (index < 0) throw new Error(`Accounts row not found for Lift ${cleanLift}`);

  const row = [...accounts[index]];
  while (row.length < ACCOUNTS_HEADERS.length) row.push('');
  const currentStatus = String(row[26] || 'Pending Audit').trim();
  const normalizedStatus = currentStatus.toLowerCase();
  const allowed: Record<AccountsWorkflowAction, string[]> = {
    'audit-done': ['pending audit', 'pending', ''],
    'audit-not-done': ['pending audit', 'pending', ''],
    'rectify-done': ['audit not done', 'reaudit not done'],
    'reaudit-done': ['rectified'],
    'reaudit-not-done': ['rectified'],
    'tally-done': ['audit done', 'reaudit done'],
  };
  if (!allowed[action].includes(normalizedStatus)) {
    throw new Error(`Action ${action} is not allowed while status is ${currentStatus}`);
  }
  if ((action === 'audit-not-done' || action === 'reaudit-not-done') && !remark.trim()) {
    throw new Error('Remark is required when an audit is marked Not Done');
  }

  const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
  const actionConfig: Record<AccountsWorkflowAction, { status: string; label: string }> = {
    'audit-done': { status: 'Audit Done', label: 'Audit Done' },
    'audit-not-done': { status: 'Audit Not Done', label: 'Audit Not Done' },
    'rectify-done': { status: 'Rectified', label: 'Rectification Done' },
    'reaudit-done': { status: 'Reaudit Done', label: 'Re-Audit Done' },
    'reaudit-not-done': { status: 'Reaudit Not Done', label: 'Re-Audit Not Done' },
    'tally-done': { status: 'Tally Done', label: 'Tally Done' },
  };
  const next = actionConfig[action];
  const actual1 = action.startsWith('audit-') && !row[25] ? now : String(row[25] || '');
  const historyEntry = `[${now}] ${next.label}${remark.trim() ? `: ${remark.trim()}` : ''}`;
  const remark1 = [String(row[27] || '').trim(), historyEntry].filter(Boolean).join('\n');

  await postAppsScript({
    action: 'updateRow',
    tabName: accountsTabName(),
    searchColumn: 'Lift Number',
    searchValue: cleanLift,
    updates: {
      'Actual 1': actual1,
      Status: next.status,
      'Remark 1': remark1,
    },
  });

  row[25] = actual1;
  row[26] = next.status;
  row[27] = remark1;
  accounts[index] = row;
  inMemoryData.ACCOUNTS = accounts;
  lastSyncTimestamp = new Date().toISOString();
  return { success: true, status: next.status, actual1, remark1 };
}


/**
 * Update user in 'Manage Users' tab
 */
export async function updateUserInSheet(
  userId: string,
  rowValues: (string | number)[]
): Promise<{ success: boolean; source: string }> {
  const stringRow = rowValues.map((v) => (v === undefined || v === null ? '' : String(v)));
  const users = inMemoryData['Manage Users'] || [];
  let rowIndex = -1;

  for (let i = 0; i < users.length; i++) {
    if (users[i][0] === userId) {
      users[i] = stringRow;
      rowIndex = i;
      break;
    }
  }

  if (rowIndex === -1) {
    users.push(stringRow);
  }

  inMemoryData['Manage Users'] = users;
  lastSyncTimestamp = new Date().toISOString();

  // 1. Try Apps Script
  const appsScriptUrl = getAppsScriptUrl();
  if (appsScriptUrl) {
    try {
      await fetch(appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updateRow',
          tabName: 'Manage Users',
          searchColumn: 'User ID',
          searchValue: userId,
          rowValues: stringRow,
        }),
      });
    } catch (err) {
      console.warn('Google Apps Script user update failed:', err);
    }
  }

  // 2. Try Service Account
  const sheetId = process.env.GOOGLE_SHEET_ID;
  const client = getSheetsClient();
  if (sheetId && client && rowIndex !== -1) {
    try {
      const sheetRowNumber = rowIndex + 2; // assuming row 1 is header
      await client.spreadsheets.values.update({
        spreadsheetId: sheetId,
        range: `'Manage Users'!A${sheetRowNumber}:I${sheetRowNumber}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [stringRow] },
      });
    } catch (e) {
      console.warn('Google Sheets API user update failed:', e);
    }
  }

  return { success: true, source: 'synced' };
}

/**
 * Update / Revise PO in 'PO' tab
 */
export async function updatePoInSheet(
  indentNumber: string,
  updatedPo: any
): Promise<{ success: boolean; source: string; row: string[] }> {
  const pos = inMemoryData['PO'] || [];
  let rowIndex = -1;

  for (let i = 0; i < pos.length; i++) {
    if (pos[i][1] === indentNumber) {
      rowIndex = i;
      break;
    }
  }

  const existingRow = rowIndex !== -1 ? [...pos[rowIndex]] : [];
  const timestamp = existingRow[0] || new Date().toISOString().replace('T', ' ').substring(0, 19);
  const now = new Date().toISOString().split('T')[0];
  const qty = Number(updatedPo.quantity) || 0;
  const rate = Number(updatedPo.rate) || 0;
  const totalAmount = qty * rate;
  const advance = Number(updatedPo.advanceToBePaid) || 0;
  const remaining = totalAmount - advance;

  const newRow = [
    timestamp,
    indentNumber,
    'Yes',
    updatedPo.partyName || existingRow[3] || '',
    updatedPo.productName || existingRow[4] || '',
    qty,
    rate,
    updatedPo.aluminaPercent !== undefined ? updatedPo.aluminaPercent : (existingRow[7] || 0),
    updatedPo.ironPercent !== undefined ? updatedPo.ironPercent : (existingRow[8] || 0),
    updatedPo.leadTimeToLift || existingRow[9] || 5,
    updatedPo.poCopy || existingRow[10] || `PO-${indentNumber}.pdf`,
    totalAmount,
    advance,
    remaining,
    updatedPo.whenToBePaid || existingRow[14] || 'Against Delivery',
    updatedPo.typeOfDelivery || existingRow[15] || 'FOR',
    updatedPo.notes !== undefined ? updatedPo.notes : (existingRow[16] || ''),
    existingRow[17] || 0,
    qty - (Number(existingRow[17]) || 0),
    existingRow[19] || 0,
    existingRow[20] || 'Active',
    existingRow[21] || now,
    now,
    existingRow[23] || '0',
  ].map((v) => (v === undefined || v === null ? '' : String(v)));

  if (rowIndex !== -1) {
    pos[rowIndex] = newRow;
  } else {
    pos.push(newRow);
  }
  inMemoryData['PO'] = pos;
  lastSyncTimestamp = new Date().toISOString();

  // Sync updated PO details directly to Fms tab (PO tab in Google Sheet is untouched)
  try {
    await updateFmsPoDetails(indentNumber, updatedPo);
  } catch (fmsErr) {
    console.warn('Failed to sync updated PO to Fms tab:', fmsErr);
  }

  return { success: true, source: 'synced', row: newRow };
}

/**
 * Delete user from 'Manage Users' tab
 */
export async function deleteUserFromSheet(
  userId: string
): Promise<{ success: boolean; source: string }> {
  const users = inMemoryData['Manage Users'] || [];
  inMemoryData['Manage Users'] = users.filter((u) => u[0] !== userId);
  lastSyncTimestamp = new Date().toISOString();

  // Try Apps Script
  const appsScriptUrl = getAppsScriptUrl();
  if (appsScriptUrl) {
    try {
      await fetch(appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'deleteRow',
          tabName: 'Manage Users',
          searchColumn: 'User ID',
          searchValue: userId,
        }),
      });
    } catch (err) {
      console.warn('Google Apps Script user delete failed:', err);
    }
  }

  return { success: true, source: 'synced' };
}

export interface MasterData {
  priorities: string[];
  vendors: string[];
  rawMaterials: string[];
  deliveryTypes: string[];
  generatedBy: string[];
  typesOfIndent: string[];
  transporters: string[];
}

let cachedMasterData: MasterData = {
  priorities: ['A', 'B', 'C'],
  vendors: [
    'Aia Engineering Ltd',
    'Badmar Bauxite Industries',
    'Giriraj Minerials',
    'Mittal Technopack Pvt. Ltd',
    'Goodwill Alliance Mining Industries',
    'Ambica Minerals',
    'Hindalco Industries Ltd.',
    'Jai Mahaveer Minerals',
    'Zubisma Enterprises',
    'Agrawal Ceramics',
    'National Aluminium Company Limited(Nalco)',
    'Passary Minerals Madhya Pvt Ltd',
    'Passary Minerals Pvt Ltd (Rkl)',
    'Peekay Petrochem Private Limited',
    'Piramal Petroleum Pvt Ltd',
    'Purushottamdas Santosh Kumar & Bros.',
    'Rajshakti China Clay',
    'Reachem Laboratory Chemicals Pvt.Ltd',
    'Rishabh Industries',
    'Rudra Resources',
    'Shah Caster Pvt. Ltd',
    'Shree Shyam Enterprises',
    'Singhania Buildcon Private Limited',
    'Sreechem Resins Limited',
    'Sudha Metallurgical',
    'Super Minerals',
    'Suresh Flexi Pack And Consultancy',
    'SWASTIK METALLOYS',
    'The Ishwar Mining & Indl. Corp. Pvt Ltd',
  ],
  rawMaterials: [
    '99 C Fired',
    'REFRACTORY MOTER LC-60',
    'Rejected Castable Grog',
    'Rejected Fire Bricks Grog',
    '99C',
    'SB90 Lumps',
    'Spent Alumina',
    'Alumina Powder',
    'Refractory Morter LC 45',
    'Washed China Clay',
    'WR01',
  ],
  deliveryTypes: ['FOR', 'Ex-Works'],
  generatedBy: [
    'Himani',
    'Junaid',
    'Namrata',
    'Pushpendra',
    'Sandhya',
    'Saurabh',
    'Anjali',
  ],
  typesOfIndent: ['Fg Purchase', 'Raw Purchase'],
  transporters: [
    'Ansha Freight Carrier',
    'ARC',
    'Ashma Roadlines',
    'AVM Road Carrier',
    'CG 04 LH 5923 ( Tata Ace Rajesh )',
    'Chhattisgarh Roadlines',
    'Dubey Transport',
    'Himanshu Transport',
    'Jatinder Express Transport Co.',
    'Joy Durga Transport',
    'Khushi Cargo Movers',
    'Maxwell Logistics Pvt Ltd.',
    'MP CG Roadlines',
  ],
};

/**
 * Dynamically fetch Master tab options from Google Sheet:
 * Columns: Priority, Vendor Name, Raw Material Name, Delivery Type, Generated By, Type Of Indent, Transporter Name
 */
let isMasterSyncingInBackground = false;

async function refreshMasterInBackground(): Promise<void> {
  if (isMasterSyncingInBackground) return;
  isMasterSyncingInBackground = true;
  try {
    const sheetId = process.env.GOOGLE_SHEET_ID || '1FCNumN4hLCwjchFcP4oYP9rFbpkEQ2TzqCYdHvRLQtY';
    if (sheetId) {
      const gvizUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=Master`;
      const res = await fetch(gvizUrl);
      if (res.ok) {
        const text = await res.text();
        const lines = text.split('\n').map((l) =>
          l.split(',').map((c) => c.replace(/^"|"$/g, '').trim())
        );

        if (lines.length > 0) {
          const headers = lines[0].map((h) => h.toLowerCase());
          const pIdx = headers.findIndex((h) => h.includes('priority'));
          const vIdx = headers.findIndex((h) => h.includes('vendor'));
          const mIdx = headers.findIndex((h) => h.includes('raw material') || h.includes('material'));
          const dIdx = headers.findIndex((h) => h.includes('delivery'));
          const gIdx = headers.findIndex((h) => h.includes('generated'));
          const tIdx = headers.findIndex((h) => h.includes('type of indent') || h.includes('indent type'));
          const trIdx = headers.findIndex((h) => h.includes('transporter'));

          const getColVals = (colIdx: number, headerTitle: string) => {
            if (colIdx === -1) return [];
            const result: string[] = [];
            for (let r = 1; r < lines.length; r++) {
              const val = lines[r][colIdx];
              if (
                val &&
                !result.includes(val) &&
                val.toLowerCase() !== headerTitle.toLowerCase() &&
                val.toLowerCase() !== 'question type' &&
                val.toLowerCase() !== 'vendor name' &&
                val.toLowerCase() !== 'raw material name' &&
                val.toLowerCase() !== 'generated by' &&
                val.toLowerCase() !== 'transporter name'
              ) {
                result.push(val);
              }
            }
            return result;
          };

          const priorities = getColVals(pIdx, 'Priority');
          const vendors = getColVals(vIdx, 'Vendor Name');
          const rawMaterials = getColVals(mIdx, 'Raw Material Name');
          const deliveryTypes = getColVals(dIdx, 'Delivery Type');
          const generatedBy = getColVals(gIdx, 'Generated By');
          const typesOfIndent = getColVals(tIdx, 'Type Of Indent');
          const transporters = getColVals(trIdx, 'Transporter Name');

          cachedMasterData = {
            priorities: priorities.length > 0 ? priorities : ['A', 'B', 'C'],
            vendors: vendors.length > 0 ? vendors : cachedMasterData.vendors,
            rawMaterials: rawMaterials.length > 0 ? rawMaterials : cachedMasterData.rawMaterials,
            deliveryTypes: deliveryTypes.length > 0 ? deliveryTypes : ['FOR', 'Ex-Works'],
            generatedBy: generatedBy.length > 0 ? generatedBy : cachedMasterData.generatedBy,
            typesOfIndent: typesOfIndent.length > 0 ? typesOfIndent : ['Fg Purchase', 'Raw Purchase'],
            transporters: transporters.length > 0 ? transporters : cachedMasterData.transporters,
          };

          lastMasterFetchTimeMs = Date.now();
        }
      }
    }
  } catch (err: any) {
    console.warn('Background master data refresh notice:', err.message);
  } finally {
    isMasterSyncingInBackground = false;
  }
}

/**
 * Dynamically fetch Master tab options from Google Sheet:
 * Returns instant in-memory cache and triggers asynchronous background refresh when stale.
 */
export async function fetchMasterData(forceFresh = false): Promise<MasterData> {
  if (!forceFresh) {
    // If older than 60s, refresh in background without blocking this call
    if (Date.now() - lastMasterFetchTimeMs > 60000) {
      refreshMasterInBackground().catch(() => {});
    }
    return cachedMasterData;
  }

  // If forceFresh was explicitly asked, wait for refresh
  await refreshMasterInBackground();
  return cachedMasterData;
}

/**
 * Upload a file (Base64) to Google Drive Folder via Apps Script
 */
export async function uploadFileToDrive(options: {
  fileName: string;
  mimeType: string;
  base64Data: string;
  folderId?: string;
}): Promise<{ success: boolean; fileUrl: string; fileId?: string; fileName: string; source: string }> {
  const appsScriptUrl = getAppsScriptUrl();
  const folderId = options.folderId || '1YACXtwhmExx0bojVEpSF1ZQ9BU9FA8KM';

  if (appsScriptUrl) {
    try {
      const resp = await fetch(appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'uploadFile',
          fileName: options.fileName,
          mimeType: options.mimeType,
          base64Data: options.base64Data,
          folderId: folderId,
        }),
      });
      const json: any = await resp.json();
      if (json && json.status === 'success' && json.fileUrl) {
        return {
          success: true,
          fileUrl: json.fileUrl,
          fileId: json.fileId,
          fileName: json.fileName || options.fileName,
          source: 'google-drive',
        };
      } else {
        throw new Error(json?.message || 'Apps script upload failed');
      }
    } catch (err: any) {
      console.warn('Apps Script file upload failed:', err);
      throw err;
    }
  }

  throw new Error('Google Apps Script URL is not configured to handle Drive upload.');
}

// Pre-warm the cache immediately in the background on startup
syncFromGoogleSheetsNow().catch((err) => {
  console.warn('Initial server background sync notice:', err?.message || err);
});
