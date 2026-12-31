import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {featureViteConfig} from '../vite.config.js';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

test('Store PO browser renderer shares standard fonts for create and revise PDFs', async () => {
 assert.ok(featureViteConfig('store').resolve.dedupe.includes('pdfkit'));
 // Use the browser entry points: a Node-only render would miss this regression.
 const result = await build({
  stdin: {
   contents: `
    import React from 'react';
    import {pdf} from '@react-pdf/renderer';
    import POPdf from './frontend/src/features/store-and-inventory/src/components/element/POPdf.tsx';
    export async function render(orderNumber) {
     const props = {
      companyName:'Fixture Company', companyPhone:'0000000000', companyGstin:'Fixture GST',
      companyPan:'Fixture PAN', companyAddress:'Fixture Address', billingAddress:'Billing',
      destinationAddress:'Destination', supplierName:'Fixture Supplier', supplierAddress:'Supplier Address',
      supplierGstin:'Fixture GST', orderNumber, orderDate:'2026-12-31', deliveryDate:'2027-01-05',
      description:'Fixture material', items:[{internalCode:'TEST',product:'Material',description:'Test',
       quantity:1,unit:'MT',rate:100,gst:18,discount:0,amount:100,quotationNumber:'TEST'}],
      total:100,gstAmount:18,grandTotal:118,terms:['Fixture terms'],preparedBy:'Tester',approvedBy:'Tester'
     };
     const blob = await pdf(React.createElement(POPdf, props)).toBlob();
     return {type:blob.type,size:blob.size,header:await blob.slice(0,5).text()};
    }
   `,
   resolveDir: process.cwd(),
  },
  bundle:true, platform:'browser', format:'esm', write:false, jsx:'automatic',
  define:{'process.env.NODE_ENV':'"production"'}, logLevel:'silent',
 });
 const directory = mkdtempSync(join(tmpdir(), 'store-po-pdf-test-'));
 try {
  const file = join(directory, 'browser-renderer.mjs');
  writeFileSync(file, result.outputFiles[0].text);
  const renderer = await import(pathToFileURL(file).href);
  for (const po of ['PO-TEST-CREATE', 'PO-TEST-REVISE']) {
   const result = await renderer.render(po);
   assert.equal(result.type, 'application/pdf');
   assert.equal(result.header, '%PDF-');
   assert.ok(result.size > 1000);
  }
 } finally {
  rmSync(directory, {recursive:true, force:true});
 }
});
