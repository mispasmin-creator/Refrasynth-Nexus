export const APPS_SCRIPT_CODE = `/**
 * ==============================================================================
 * REFRASYNTH PURCHASE FMS — UNIVERSAL DYNAMIC GOOGLE APPS SCRIPT (v2.0)
 * ==============================================================================
 * 
 * ✨ ZERO-REDEPLOY DESIGN (Kabhi bhi dobara deploy ya code change karne ki zaroorat nahi):
 * - ✅ DYNAMIC TABS: Aap Google Sheet me chahe jitne bhi naye Tabs/Sheets add karein,
 *   ye script unhe automatically scan aur sync karega.
 * - ✅ DYNAMIC COLUMNS: Chahe kisi bhi tab me 10 naye columns add karein ya column aage-piche karein,
 *   ye header name se column dhundhta hai (Fixed column numbers par depend nahi karta).
 * - ✅ AUTO HEADER DETECTION: Header row 5 (ya row 1) ko auto-detect karta hai aur data row 6+ se padhta hai.
 * - ✅ UNIVERSAL CRUD: Read, Append, Update, Search kisi bhi tab aur kisi bhi column ke saath kaam karta hai.
 * 
 * ==============================================================================
 * EK BAAR DEPLOY KARNE KA TAREEKA:
 * 1. Google Sheet kholein > Extensions > Apps Script
 * 2. Purana code mita kar ye pura file (Code.gs) paste karein aur Save (Ctrl+S) karein.
 * 3. Deploy > Manage deployments > Edit > Version: "New version"
 *    (Ya agar pehli baar kar rahe hain: Deploy > New deployment > Web app)
 * 4. Execute as: "Me" | Who has access: "Anyone" (Zaroori hai!)
 * 5. Deploy dabayein aur Web App URL copy karein.
 * ==============================================================================
 */

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var action = params.action || 'getAllData';
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    // 1. Connection Test / Ping
    if (action === 'test' || action === 'ping') {
      var sheets = ss.getSheets();
      var sheetSummaries = [];
      for (var s = 0; s < sheets.length; s++) {
        var sh = sheets[s];
        sheetSummaries.push({
          name: sh.getName(),
          lastRow: sh.getLastRow(),
          lastCol: sh.getLastColumn()
        });
      }
      return jsonResponse({
        status: 'success',
        connected: true,
        version: 'v2.0-universal-dynamic',
        spreadsheetName: ss.getName(),
        spreadsheetId: ss.getId(),
        tabsCount: sheets.length,
        tabs: sheetSummaries,
        timestamp: new Date().toISOString()
      });
    }

    // 2. List all tabs dynamically
    if (action === 'getTabsList') {
      var allSheets = ss.getSheets();
      var tabList = [];
      for (var i = 0; i < allSheets.length; i++) {
        tabList.push(allSheets[i].getName());
      }
      return jsonResponse({
        status: 'success',
        tabs: tabList
      });
    }

    // 3. Get single tab data
    if (action === 'getTab') {
      var tabName = params.tab;
      if (!tabName) return jsonResponse({ status: 'error', message: 'Missing "tab" parameter' }, 400);
      var tabData = extractSheetData(ss, tabName);
      return jsonResponse({
        status: 'success',
        tab: tabName,
        headers: tabData.headers,
        headerRow: tabData.headerRow,
        rowCount: tabData.rows.length,
        columnCount: tabData.headers.length,
        rows: tabData.rows
      });
    }

    // 4. Default: Dynamic Scan of ALL TABS in the Google Sheet!
    var allData = {};
    var allHeaders = {};
    var sheetsList = ss.getSheets();

    for (var j = 0; j < sheetsList.length; j++) {
      var curSheet = sheetsList[j];
      var name = curSheet.getName();
      if (name.indexOf('__') === 0) continue;

      var result = extractSheetData(ss, name);
      allData[name] = result.rows;
      allHeaders[name] = result.headers;
    }

    return jsonResponse({
      status: 'success',
      connected: true,
      source: 'google-apps-script',
      version: 'v2.0-universal-dynamic',
      spreadsheetName: ss.getName(),
      lastSynced: new Date().toISOString(),
      tabsFound: Object.keys(allData),
      headers: allHeaders,
      data: allData
    });

  } catch (err) {
    return jsonResponse({
      status: 'error',
      message: err.toString(),
      stack: err.stack
    }, 500);
  }
}

function doPost(e) {
  try {
    var payload = parsePayload(e);
    var action = payload.action;
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    // 1. Dynamic Row Append (Supports array [val1, val2] OR object { "Column Name": value })
    if (action === 'appendRow') {
      var tabName = payload.tabName;
      var sheet = ss.getSheetByName(tabName);

      if (!sheet) {
        sheet = ss.insertSheet(tabName);
      }

      var lastRow = sheet.getLastRow();
      var meta = getHeaderMeta(sheet);
      var headerRowIndex = meta.headerRow;
      var headers = meta.headers;

      var rowValues = [];

      if (Array.isArray(payload.rowValues || payload.row)) {
        rowValues = payload.rowValues || payload.row;
      } else if (typeof payload.data === 'object' || typeof payload.rowValues === 'object') {
        var obj = payload.data || payload.rowValues;
        if (headers.length > 0) {
          rowValues = new Array(headers.length);
          for (var h = 0; h < headers.length; h++) {
            var colKey = headers[h];
            rowValues[h] = (obj[colKey] !== undefined) ? obj[colKey] : '';
          }
        } else {
          rowValues = Object.keys(obj).map(function(k) { return obj[k]; });
        }
      } else {
        return jsonResponse({ status: 'error', message: 'Missing rowValues array or data object' }, 400);
      }

      var dataStartRow = (headerRowIndex > 0) ? headerRowIndex + 1 : 6;
      var targetRow = Math.max(lastRow + 1, dataStartRow);

      if (rowValues.length > 0) {
        sheet.getRange(targetRow, 1, 1, rowValues.length).setValues([rowValues]);
      }

      return jsonResponse({
        status: 'success',
        message: 'Successfully appended to ' + tabName,
        tabName: tabName,
        rowNumber: targetRow,
        columnsWritten: rowValues.length
      });
    }

    // 2. Generic Dynamic Row Update (finds column by name, even if columns are moved or added!)
    if (action === 'updateRow') {
      var targetTab = payload.tabName;
      var searchCol = payload.searchColumn || payload.keyColumn;
      var searchValue = String(payload.searchValue || payload.keyValue).trim();
      var updates = payload.updates;

      if (!targetTab || !searchValue || !updates) {
        return jsonResponse({ status: 'error', message: 'Required: tabName, searchValue, and updates object' }, 400);
      }

      var uSheet = ss.getSheetByName(targetTab);
      if (!uSheet) return jsonResponse({ status: 'error', message: 'Tab not found: ' + targetTab }, 404);

      var uMeta = getHeaderMeta(uSheet);
      var uHeaders = uMeta.headers;
      var uDataStart = uMeta.headerRow + 1;
      var uLastRow = uSheet.getLastRow();

      if (uLastRow < uDataStart) {
        return jsonResponse({ status: 'error', message: 'No data rows in ' + targetTab }, 404);
      }

      var searchColIdx = resolveColumnIndex(uHeaders, searchCol);
      if (searchColIdx === -1) searchColIdx = 2;

      var numRows = uLastRow - uDataStart + 1;
      var keyValues = uSheet.getRange(uDataStart, searchColIdx, numRows, 1).getValues();

      var matchedRow = -1;
      for (var r = 0; r < keyValues.length; r++) {
        if (String(keyValues[r][0]).trim() === searchValue) {
          matchedRow = uDataStart + r;
          break;
        }
      }

      if (matchedRow === -1) {
        return jsonResponse({ status: 'error', message: 'Row not found with ' + searchCol + ' = ' + searchValue }, 404);
      }

      var appliedUpdates = {};
      var updateKeys = Object.keys(updates);
      for (var k = 0; k < updateKeys.length; k++) {
        var colNameOrIdx = updateKeys[k];
        var val = updates[colNameOrIdx];
        var colIdx = resolveColumnIndex(uHeaders, colNameOrIdx);
        if (colIdx !== -1) {
          uSheet.getRange(matchedRow, colIdx).setValue(val);
          appliedUpdates[colNameOrIdx] = { column: colIdx, value: val };
        }
      }

      return jsonResponse({
        status: 'success',
        message: 'Row updated successfully in ' + targetTab,
        rowNumber: matchedRow,
        appliedUpdates: appliedUpdates
      });
    }

    // 3. Indent Status Update (Updates Actual 1, Status 1, Approved Qty in Fms tab)
    if (action === 'updateIndentStatus') {
      var indentNo = String(payload.indentNo || '').trim();
      var newStatus = payload.newStatus;
      var approvedQty = payload.approvedQty;
      var actual1 = payload.actual1 || payload.actual || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');

      if (!indentNo || !newStatus) {
        return jsonResponse({ status: 'error', message: 'Required: indentNo and newStatus' }, 400);
      }

      var indentSheet = ss.getSheetByName('Fms') || ss.getSheetByName('INDENT');
      if (!indentSheet) return jsonResponse({ status: 'error', message: 'Fms or INDENT tab not found' }, 404);

      var iMeta = getHeaderMeta(indentSheet);
      var iHeaders = iMeta.headers;
      var iDataStart = iMeta.headerRow + 1;
      var iLastRow = indentSheet.getLastRow();

      if (iLastRow < iDataStart) return jsonResponse({ status: 'error', message: 'No rows in ' + indentSheet.getName() + ' tab' }, 404);

      // Dynamically locate Indent No column (usually col 2 or header matching 'indent')
      var indentColIdx = resolveColumnIndex(iHeaders, 'indent no');
      if (indentColIdx === -1) indentColIdx = resolveColumnIndex(iHeaders, 'indent');
      if (indentColIdx === -1) indentColIdx = 2;

      var numRowsTotal = iLastRow - iDataStart + 1;
      var indentColVals = indentSheet.getRange(iDataStart, indentColIdx, numRowsTotal, 1).getValues();

      var foundRow = -1;
      for (var i = 0; i < indentColVals.length; i++) {
        if (String(indentColVals[i][0]).trim() === indentNo) {
          foundRow = iDataStart + i;
          break;
        }
      }

      if (foundRow === -1) {
        return jsonResponse({ status: 'error', message: 'Indent not found: ' + indentNo }, 404);
      }

      // Dynamically find "Actual 1", "Status 1", and "Approved Qty" columns
      var actualColIdx = resolveColumnIndex(iHeaders, 'actual 1');
      if (actualColIdx === -1) actualColIdx = resolveColumnIndex(iHeaders, 'actual');
      if (actualColIdx === -1) actualColIdx = 12; // Default Col L

      var statusColIdx = resolveColumnIndex(iHeaders, 'status 1');
      if (statusColIdx === -1) statusColIdx = resolveColumnIndex(iHeaders, 'status');
      if (statusColIdx === -1) statusColIdx = 14; // Default Col N

      var approvedQtyColIdx = resolveColumnIndex(iHeaders, 'approved qty');
      if (approvedQtyColIdx === -1) approvedQtyColIdx = resolveColumnIndex(iHeaders, 'approved');
      if (approvedQtyColIdx === -1) approvedQtyColIdx = 15; // Default Col O

      // 1. Update Actual 1
      indentSheet.getRange(foundRow, actualColIdx).setValue(actual1);

      // 2. Update Status 1
      indentSheet.getRange(foundRow, statusColIdx).setValue(newStatus);

      // 3. Update Approved Qty
      if (approvedQty !== undefined && approvedQty !== null && approvedQty !== '') {
        indentSheet.getRange(foundRow, approvedQtyColIdx).setValue(approvedQty);
      }

      return jsonResponse({
        status: 'success',
        message: 'Updated indent ' + indentNo + ' in ' + indentSheet.getName() + ' (Actual 1, Status 1, Approved Qty)',
        rowNumber: foundRow,
        actual1Column: actualColIdx,
        statusColumn: statusColIdx,
        approvedQtyColumn: approvedQtyColIdx
      });
    }

    return jsonResponse({ status: 'error', message: 'Unknown action: ' + action }, 400);

  } catch (err) {
    return jsonResponse({
      status: 'error',
      message: err.toString(),
      stack: err.stack
    }, 500);
  }
}

function getHeaderMeta(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();

  if (lastRow < 1 || lastCol < 1) {
    return { headerRow: 3, headers: [] };
  }

  var maxScanRows = Math.min(lastRow, 6);
  var scanValues = sheet.getRange(1, 1, maxScanRows, lastCol).getValues();

  var bestRow = 3;
  var maxScore = -1;
  var headers = [];

  for (var r = 0; r < scanValues.length; r++) {
    var count = 0;
    var hasKeyName = false;
    for (var c = 0; c < scanValues[r].length; c++) {
      var val = String(scanValues[r][c] || '').trim().toLowerCase();
      if (val !== '') {
        count++;
        if (
          val === 'indent no' ||
          val === 'indent number' ||
          val === 'timestamp' ||
          val === 'po number' ||
          val === 'lift number' ||
          val === 'actual 1' ||
          val === 'status 1'
        ) {
          hasKeyName = true;
        }
      }
    }
    // High weight for rows containing actual header names
    var score = count + (hasKeyName ? 1000 : 0);
    if (score > maxScore) {
      maxScore = score;
      bestRow = r + 1;
      headers = scanValues[r].map(function(item) { return String(item || '').trim(); });
    }
  }

  return {
    headerRow: bestRow,
    headers: headers
  };
}

function extractSheetData(ss, tabName) {
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) return { headers: [], headerRow: 5, rows: [] };

  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  var meta = getHeaderMeta(sheet);

  var dataStartRow = meta.headerRow + 1;
  if (lastRow < dataStartRow || lastCol < 1) {
    return { headers: meta.headers, headerRow: meta.headerRow, rows: [] };
  }

  var numRows = lastRow - dataStartRow + 1;
  var rawValues = sheet.getRange(dataStartRow, 1, numRows, lastCol).getValues();
  var cleanRows = [];

  for (var r = 0; r < rawValues.length; r++) {
    var row = rawValues[r];
    var hasContent = false;
    var cleanRow = [];

    for (var c = 0; c < row.length; c++) {
      var cell = row[c];
      if (cell instanceof Date) {
        hasContent = true;
        cleanRow.push(Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss'));
      } else if (cell !== null && cell !== undefined && String(cell).trim() !== '') {
        hasContent = true;
        cleanRow.push(cell);
      } else {
        cleanRow.push('');
      }
    }
    if (hasContent) {
      cleanRows.push(cleanRow);
    }
  }

  return {
    headers: meta.headers,
    headerRow: meta.headerRow,
    rows: cleanRows
  };
}

function resolveColumnIndex(headers, query) {
  if (typeof query === 'number' && query > 0) return query;
  if (!query || !headers || headers.length === 0) return -1;

  var q = String(query).trim().toLowerCase();

  for (var i = 0; i < headers.length; i++) {
    if (headers[i].toLowerCase() === q) return i + 1;
  }

  for (var j = 0; j < headers.length; j++) {
    if (headers[j].toLowerCase().indexOf(q) !== -1) return j + 1;
  }

  var parsed = parseInt(q, 10);
  if (!isNaN(parsed) && parsed > 0 && parsed <= headers.length) {
    return parsed;
  }

  return -1;
}

function parsePayload(e) {
  if (!e) return {};
  if (e.postData && e.postData.contents) {
    try {
      return JSON.parse(e.postData.contents);
    } catch (err) {}
  }
  return e.parameter || {};
}

function jsonResponse(data, statusCode) {
  var output = ContentService.createTextOutput(JSON.stringify(data));
  output.setMimeType(ContentService.MimeType.JSON);
  return output;
}
`;
