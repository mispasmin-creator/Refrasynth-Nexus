/**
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

/**
 * Handle GET requests
 * - ?action=getAllData               -> Saare tabs aur columns ka data
 * - ?action=getTab&tab=TAB_NAME      -> Kisi specific tab ka data
 * - ?action=getTabsList              -> Sheet ke saare tabs ke naam aur column counts
 * - ?action=test                     -> Connection test aur sheet status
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
      // Skip internal or system temporary sheets if any start with '__'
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

/**
 * Handle POST requests
 * - action: 'appendRow'            -> Kisi bhi tab me dynamic row append (array ya object)
 * - action: 'updateRow'            -> Dynamic column name search ke saath cell update
 * - action: 'updateIndentStatus'   -> Backward compatible indent status & approval update
 * - action: 'createTab'            -> Agar app se naya tab create karna ho
 */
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
        // Automatically create tab if it doesn't exist
        sheet = ss.insertSheet(tabName);
      }

      var lastRow = sheet.getLastRow();
      var lastCol = sheet.getLastColumn();
      var meta = getHeaderMeta(sheet);
      var headerRowIndex = meta.headerRow;
      var headers = meta.headers;

      var rowValues = [];

      if (Array.isArray(payload.rowValues || payload.row)) {
        // Plain array passed
        rowValues = payload.rowValues || payload.row;
      } else if (typeof payload.data === 'object' || typeof payload.rowValues === 'object') {
        // Object with column names passed! ({ "Quantity": 100, "Raw Material Name": "Bauxite" })
        var obj = payload.data || payload.rowValues;
        if (headers.length > 0) {
          rowValues = new Array(headers.length);
          for (var h = 0; h < headers.length; h++) {
            var colKey = headers[h];
            rowValues[h] = (obj[colKey] !== undefined) ? obj[colKey] : '';
          }
        } else {
          // If no headers, just write object values
          rowValues = Object.keys(obj).map(function(k) { return obj[k]; });
        }
      } else {
        return jsonResponse({ status: 'error', message: 'Missing rowValues array or data object' }, 400);
      }

      // Determine insert row: row 6 or after last data row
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
      var searchCol = payload.searchColumn || payload.keyColumn; // "RI-Indent No." or 2
      var searchValue = String(payload.searchValue || payload.keyValue).trim();
      var updates = payload.updates; // { "Status": "Approved", "Approved Qty": 50 }

      if (!targetTab || !searchValue || !updates) {
        return jsonResponse({ status: 'error', message: 'Required: tabName, searchValue, and updates object' }, 400);
      }

      var uSheet = ss.getSheetByName(targetTab);
      if (!uSheet) return jsonResponse({ status: 'error', message: 'Tab not found: ' + targetTab }, 404);

      var uMeta = getHeaderMeta(uSheet);
      var uHeaders = uMeta.headers;
      var uHeaderRow = uMeta.headerRow;
      var uDataStart = uHeaderRow + 1;
      var uLastRow = uSheet.getLastRow();

      if (uLastRow < uDataStart) {
        return jsonResponse({ status: 'error', message: 'No data rows in ' + targetTab }, 404);
      }

      // Find search column index
      var searchColIdx = resolveColumnIndex(uHeaders, searchCol);
      if (searchColIdx === -1) {
        // Fallback: search column B (2) by default
        searchColIdx = 2;
      }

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

      // Apply each update dynamically by resolving column names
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

    // 3b. Update Fms tab PO headers (Actual 2, Have To Make Po, Party Name, Product Name, Quantity, Rate, Alumina %, Iron %, Lead Time, PO Copy, Total Amount, Advance, To Be Paid, When To Be Paid)
    if (action === 'updateFmsPo') {
      var indentNo = String(payload.indentNo || payload.indentNumber || '').trim();
      var sheet = ss.getSheetByName('Fms') || ss.getSheetByName('INDENT');
      if (!sheet) return jsonResponse({ status: 'error', message: 'Fms tab not found' }, 404);

      var iMeta = getHeaderMeta(sheet);
      var iDataStart = iMeta.headerRow + 1;
      var iLastRow = sheet.getLastRow();
      if (iLastRow < iDataStart) return jsonResponse({ status: 'error', message: 'No rows in Fms' }, 404);

      var indentColVals = sheet.getRange(iDataStart, 2, iLastRow - iDataStart + 1, 1).getValues();
      var foundRow = -1;
      for (var i = 0; i < indentColVals.length; i++) {
        if (String(indentColVals[i][0]).trim() === indentNo) {
          foundRow = iDataStart + i;
          break;
        }
      }
      if (foundRow === -1) return jsonResponse({ status: 'error', message: 'Row not found for ' + indentNo }, 404);

      var po = payload.poData || payload;
      var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
      var actual2 = po.actual2 || nowStr;
      var qty = Number(po.quantity) || 0;
      var rate = Number(po.rate) || 0;
      var totalAmount = po.totalAmount !== undefined ? Number(po.totalAmount) : (qty * rate);
      var advance = Number(po.advanceToBePaid) || 0;
      var remaining = po.toBePaidAmount !== undefined ? Number(po.toBePaidAmount) : (totalAmount - advance);

      var poVals = [
        actual2,
        '0',
        'Yes',
        po.partyName || '',
        po.productName || '',
        qty,
        rate,
        po.aluminaPercent !== undefined ? po.aluminaPercent : '',
        po.ironPercent !== undefined ? po.ironPercent : '',
        po.leadTimeToLift || 5,
        po.poCopy || ('PO-' + indentNo + '.pdf'),
        totalAmount,
        advance,
        remaining,
        po.whenToBePaid || 'Against Delivery',
        po.typeOfDelivery || 'FOR',
        po.notes || ''
      ];

        // Col 17 to Col 33 in Fms tab
        sheet.getRange(foundRow, 17, 1, poVals.length).setValues([poVals]);

        return jsonResponse({
          status: 'success',
          message: 'Successfully updated Fms PO details for ' + indentNo,
          rowNumber: foundRow
        });
      }

      // 3c. Update Fms tab Lab Testing headers (Actual 5, Lab Status, Moisture %, BD %, AP %, Lab Iron %, Sieve Analysis, LOI %, SiO2 %, CaO %, MgO %, TiO2 %, K2O + Na2O %, Free Iron %)
      if (action === 'updateFmsLabTest') {
        var liftNumber = String(payload.liftNumber || '').trim();
        var sheet = ss.getSheetByName('Fms');
        if (!sheet) return jsonResponse({ status: 'error', message: 'Fms tab not found' }, 404);

        var iMeta = getHeaderMeta(sheet);
        var iHeaders = iMeta.headers;
        var iDataStart = iMeta.headerRow + 1;
        var iLastRow = sheet.getLastRow();
        if (iLastRow < iDataStart) return jsonResponse({ status: 'error', message: 'No data rows in Fms' }, 404);

        var liftColIdx = resolveColumnIndex(iHeaders, 'lift number');
        if (liftColIdx === -1) liftColIdx = 37;

        var liftColVals = sheet.getRange(iDataStart, liftColIdx, iLastRow - iDataStart + 1, 1).getValues();
        var foundRow = -1;
        for (var i = 0; i < liftColVals.length; i++) {
          if (String(liftColVals[i][0]).trim().toLowerCase() === liftNumber.toLowerCase()) {
            foundRow = iDataStart + i;
            break;
          }
        }
        if (foundRow === -1) return jsonResponse({ status: 'error', message: 'Row not found in Fms for lift ' + liftNumber }, 404);

        var lab = payload.labData || payload;
        var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
        var actual5 = lab.actual5 || lab.dateOfTest || nowStr;
        var labStatus = lab.status || 'Pass';
        var moisture = lab.moisturePercent !== undefined ? lab.moisturePercent : 0;
        var bd = lab.bdPercent !== undefined ? lab.bdPercent : 0;
        var ap = lab.apPercent !== undefined ? lab.apPercent : 0;
        var iron = lab.ironPercent !== undefined ? lab.ironPercent : 0;
        var sieve = lab.sieveAnalysis || '';
        var loi = lab.loiPercent !== undefined ? lab.loiPercent : 0;
        var sio2 = lab.sio2Percent !== undefined ? lab.sio2Percent : 0;
        var cao = lab.caoPercent !== undefined ? lab.caoPercent : 0;
        var mgo = lab.mgoPercent !== undefined ? lab.mgoPercent : 0;
        var tio2 = lab.tio2Percent !== undefined ? lab.tio2Percent : 0;
        var k2oNa2o = lab.k2oNa2oPercent !== undefined ? lab.k2oNa2oPercent : 0;
        var freeIron = lab.freeIronPercent !== undefined ? lab.freeIronPercent : 0;

        var colActual5 = resolveColumnIndex(iHeaders, 'actual 5');
        if (colActual5 === -1) colActual5 = 69;
        sheet.getRange(foundRow, colActual5).setValue(actual5);

        // Update Lab Status to Free Iron % (cols 71 to 83, skipping 70 Time Delay 5)
        var labVals = [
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
          freeIron
        ];
        var colLabStatus = resolveColumnIndex(iHeaders, 'lab status');
        if (colLabStatus === -1) colLabStatus = 71;
        sheet.getRange(foundRow, colLabStatus, 1, labVals.length).setValues([labVals]);

        return jsonResponse({
          status: 'success',
          message: 'Successfully updated Fms Lab Test details for ' + liftNumber,
          rowNumber: foundRow
        });
      }

    // 4. Upload File directly to Google Drive Folder
    if (action === 'uploadFile') {
      var folderId = payload.folderId || '1YACXtwhmExx0bojVEpSF1ZQ9BU9FA8KM';
      var fileName = payload.fileName || ('File_' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd_HHmmss'));
      var mimeType = payload.mimeType || 'application/octet-stream';
      var base64Data = payload.base64Data;

      if (!base64Data) {
        return jsonResponse({ status: 'error', message: 'Missing base64Data' }, 400);
      }

      // If base64 has data URL prefix like "data:image/png;base64,...", strip it
      if (base64Data.indexOf(',') !== -1) {
        base64Data = base64Data.split(',')[1];
      }

      var folder;
      try {
        folder = DriveApp.getFolderById(folderId);
      } catch (fErr) {
        return jsonResponse({
          status: 'error',
          message: 'Drive Folder access error: ' + fErr.toString() + '. Please check folder ID and DriveApp authorization.'
        }, 404);
      }

      var decodedBytes = Utilities.base64Decode(base64Data);
      var blob = Utilities.newBlob(decodedBytes, mimeType, fileName);
      var file = folder.createFile(blob);

      // Set sharing to anyone with link (view only) so document links work in Sheets
      try {
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (sErr) {
        // May fail if domain policy restricts public sharing; ignore
      }

      var fileUrl = file.getUrl();

      return jsonResponse({
        status: 'success',
        message: 'File successfully uploaded to Google Drive',
        fileId: file.getId(),
        fileName: file.getName(),
        fileUrl: fileUrl,
        downloadUrl: file.getDownloadUrl()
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

// ==============================================================================
// DYNAMIC HELPER FUNCTIONS
// ==============================================================================

/**
 * Automatically inspects the sheet headers:
 * Scans rows 1 to 5 to find which row has the column titles.
 * Defaults to row 5 if rows 1-4 are meta/blank.
 */
function getHeaderMeta(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();

  if (lastRow < 1 || lastCol < 1) {
    return { headerRow: 5, headers: [] };
  }

  var sheetName = sheet.getName().toLowerCase().trim();
  if (sheetName === 'master' || sheetName === 'manage users' || sheetName === 'users') {
    var r1Vals = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    return {
      headerRow: 1,
      headers: r1Vals.map(function(item) { return String(item).trim(); })
    };
  }

  var maxScanRows = Math.min(lastRow, 6);
  var scanValues = sheet.getRange(1, 1, maxScanRows, lastCol).getValues();

  // 1. First Priority: Detect row containing standard business header keywords
  for (var r = 0; r < scanValues.length; r++) {
    var rowText = scanValues[r].join(' ').toLowerCase();
    if (
      rowText.indexOf('indent no') !== -1 ||
      rowText.indexOf('raw material') !== -1 ||
      rowText.indexOf('vendor name') !== -1 ||
      rowText.indexOf('lift number') !== -1 ||
      rowText.indexOf('party name') !== -1 ||
      rowText.indexOf('user id') !== -1
    ) {
      return {
        headerRow: r + 1,
        headers: scanValues[r].map(function(item) { return String(item).trim(); })
      };
    }
  }

  // 2. Second Priority: Row with highest count of non-empty cells
  var bestRow = 5;
  var maxNonEmpty = 0;
  var headers = [];

  for (var r = 0; r < scanValues.length; r++) {
    var count = 0;
    for (var c = 0; c < scanValues[r].length; c++) {
      if (scanValues[r][c] !== null && String(scanValues[r][c]).trim() !== '') {
        count++;
      }
    }
    if (count > maxNonEmpty) {
      maxNonEmpty = count;
      bestRow = r + 1;
      headers = scanValues[r].map(function(item) { return String(item).trim(); });
    }
  }

  return {
    headerRow: bestRow,
    headers: headers
  };
}

/**
 * Extracts data dynamically from a tab:
 * Reads all rows starting at headerRow + 1 up to lastRow, across ALL columns.
 */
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
    // Only include rows that have at least one cell with content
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

/**
 * Resolves a column identifier (name or index) to 1-based column index.
 * Matches case-insensitively and handles partial matches ("status" matches "Current Status").
 */
function resolveColumnIndex(headers, query) {
  if (typeof query === 'number' && query > 0) return query;
  if (!query || !headers || headers.length === 0) return -1;

  var q = String(query).trim().toLowerCase();

  // 1. Exact match
  for (var i = 0; i < headers.length; i++) {
    if (headers[i].toLowerCase() === q) return i + 1;
  }

  // 2. Contains match
  for (var j = 0; j < headers.length; j++) {
    if (headers[j].toLowerCase().indexOf(q) !== -1) return j + 1;
  }

  // 3. Fallback check for numbers in strings
  var parsed = parseInt(q, 10);
  if (!isNaN(parsed) && parsed > 0 && parsed <= headers.length) {
    return parsed;
  }

  return -1;
}

/**
 * Parses POST body safely
 */
function parsePayload(e) {
  if (!e) return {};
  if (e.postData && e.postData.contents) {
    try {
      return JSON.parse(e.postData.contents);
    } catch (err) {
      // Fallback to url-encoded or parameter
    }
  }
  return e.parameter || {};
}

/**
 * Formats JSON response
 */
function jsonResponse(data, statusCode) {
  var output = ContentService.createTextOutput(JSON.stringify(data));
  output.setMimeType(ContentService.MimeType.JSON);
  return output;
}
