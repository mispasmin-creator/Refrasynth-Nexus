// Shared read planning; server handlers separately require an authorized page.
const storeTables = {
 // Dashboard and Procurement Tracker consume pcReportSheet, calculated by
 // pcReportUtils from issue, fullkitting, tally, payments, PO and payment history.
 '/':'indent store_in inventory issue po_master tally_entry payments fullkitting opening_stock pc_report master',
 '/procurement-tracker':'indent po_master store_in issue fullkitting tally_entry payments pc_report',
 // StoreIssue calls fetchStoreInRecords, including its indent department lookup.
 '/store-issue':'inventory issue master opening_stock store_in indent',
 // IssueData.fetchAvailableQty uses the same receipt/issue/opening-stock
 // readers as StoreIssue; storeInService also looks up indent departments.
 '/Issue-data':'issue inventory master store_in indent opening_stock',
 '/inventory':'indent inventory opening_stock master store_in issue',
 '/master':'master',
 // CreateIndent.fetchAvailableQty calls these three readers; storeInService
 // additionally reads indent departments. They supply the existing stock calculation.
 '/create-indent':'indent master inventory store_in issue opening_stock',
 '/approve-indent':'indent master',
 '/vendor-rate-update':'indent master',
 '/technical-approval':'indent master',
 '/management-approval':'indent master',
 '/pending-poss':'indent po_master master store_in',
 '/create-po':'indent po_master master',
 '/po-history':'indent po_master received store_in',
 '/get-lift':'indent po_master store_in master',
 '/store-in':'store_in indent master po_master payments',
 '/hod-store-check':'store_in indent master payments fullkitting tally_entry',
 // FullKiting consumes storeInSheet; fetchStoreInRecords joins indent departments.
 '/Full-Kiting':'fullkitting store_in indent payments master',
 // PaymentStatus consumes these SheetsContext datasets for its existing PO balances.
 '/Payment-Status':'payments store_in indent master po_master fullkitting',
 '/Make-Payment':'payments payment_history store_in indent master',
 '/Quality-Check-In-Received-Item':'store_in indent master',
 '/Send-Debit-Note':'store_in indent payments master',
 '/audit-data':'tally_entry store_in indent master',
 '/Bill-Not-Received':'store_in indent master',
};

export function storeReadTables(path) {
 return Object.hasOwn(storeTables, path) ? storeTables[path].split(' ') : [];
}

export function canReadStoreTable(page, table, query = '') {
 if (!storeReadTables(page).includes(table)) return false;
 // Embedded relations could escape the table scope. Keep flat projections only.
 return new URLSearchParams(query).getAll('select').every(value => /^[a-z0-9_*,\s"]*$/i.test(value));
}
