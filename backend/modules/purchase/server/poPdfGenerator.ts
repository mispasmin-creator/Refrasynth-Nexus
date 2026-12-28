import PDFDocument from 'pdfkit';
import path from 'path';
import fs from 'fs';

export interface PoPdfDetails {
  indentNumber: string;
  partyName: string;
  productName: string;
  quantity: number;
  rate: number;
  aluminaPercent?: number | string;
  ironPercent?: number | string;
  leadTimeToLift?: number | string;
  totalAmount?: number;
  advanceToBePaid?: number;
  toBePaidAmount?: number;
  whenToBePaid?: string;
  typeOfDelivery?: string;
  notes?: string;
  timestamp?: string;
}

// Indian Currency Formatter (₹22,80,000)
function formatIndian(amount: number): string {
  const parts = Math.round(amount).toString().split('.');
  let lastThree = parts[0].substring(parts[0].length - 3);
  const otherNumbers = parts[0].substring(0, parts[0].length - 3);
  if (otherNumbers !== '') {
    lastThree = ',' + lastThree;
  }
  const formatted = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + lastThree;
  return `₹${formatted}`;
}

// Number to Indian Words Helper (Twenty Six Lakh Ninety Thousand Four Hundred Rupees Only)
function numToWords(num: number): string {
  const a = [
    '',
    'One ',
    'Two ',
    'Three ',
    'Four ',
    'Five ',
    'Six ',
    'Seven ',
    'Eight ',
    'Nine ',
    'Ten ',
    'Eleven ',
    'Twelve ',
    'Thirteen ',
    'Fourteen ',
    'Fifteen ',
    'Sixteen ',
    'Seventeen ',
    'Eighteen ',
    'Nineteen ',
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const n = ('000000000' + Math.round(num)).substr(-9);
  const m = n.match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
  if (!m) return 'Rupees Only';
  let str = '';
  str += Number(m[1]) !== 0 ? (a[Number(m[1])] || b[Number(m[1][0])] + ' ' + a[Number(m[1][1])]) + 'Crore ' : '';
  str += Number(m[2]) !== 0 ? (a[Number(m[2])] || b[Number(m[2][0])] + ' ' + a[Number(m[2][1])]) + 'Lakh ' : '';
  str += Number(m[3]) !== 0 ? (a[Number(m[3])] || b[Number(m[3][0])] + ' ' + a[Number(m[3][1])]) + 'Thousand ' : '';
  str += Number(m[4]) !== 0 ? (a[Number(m[4])] || b[Number(m[4][0])] + ' ' + a[Number(m[4][1])]) + 'Hundred ' : '';
  str +=
    Number(m[5]) !== 0
      ? (str !== '' ? 'and ' : '') +
        (a[Number(m[5])] || b[Number(m[5][0])] + ' ' + a[Number(m[5][1])]) +
        'Rupees Only'
      : 'Rupees Only';
  return str.trim();
}

export function generatePoPdfBuffer(po: PoPdfDetails): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 32,
        info: {
          Title: `Purchase Order - PO-${po.indentNumber}`,
          Author: 'Refrasynth Minerals & Chemicals',
        },
      });

      const buffers: Buffer[] = [];
      doc.on('data', (chunk) => buffers.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', (err) => reject(err));

      const qty = Number(po.quantity) || 0;
      const rate = Number(po.rate) || 0;
      const taxable = qty * rate;
      const gst = taxable * 0.18;
      const grandTotal = taxable + gst;
      const advance = Number(po.advanceToBePaid) || 0;
      const balance = Math.max(0, grandTotal - advance);
      const dateStr = po.timestamp ? po.timestamp.split(' ')[0] : new Date().toISOString().split('T')[0];

      // Page boundary
      const left = 32;
      const contentWidth = 531;
      const right = left + contentWidth;

      // Outer Paper Border (matching the preview card)
      doc.rect(left, 30, contentWidth, 782).stroke('#000000');

      // -------------------------------------------------------------
      // 1. HEADER SECTION (Clean White Background, Indigo Branding)
      // -------------------------------------------------------------
      const logoPath = path.resolve(process.cwd(), 'public', 'logo.png');
      if (fs.existsSync(logoPath)) {
        try {
          doc.image(logoPath, left + 14, 42, { width: 44, height: 44 });
        } catch {
          // ignore if image format issue
        }
      }

      // Company Name
      doc
        .fillColor('#312e81') // text-indigo-900
        .fontSize(14)
        .font('Helvetica-Bold')
        .text('REFRASYNTH MINERALS & CHEMICALS', left + 65, 38, {
          width: contentWidth - 130,
          align: 'center',
        });

      // Address
      doc
        .fillColor('#475569') // text-slate-600
        .fontSize(7.5)
        .font('Helvetica')
        .text(
          'Industrial Area, Phase-II, Akoli Road, Raipur, Chhattisgarh – 492001',
          left + 65,
          56,
          { width: contentWidth - 130, align: 'center' }
        );

      // Contact & GSTIN
      doc
        .fillColor('#4338ca') // text-indigo-700
        .fontSize(7.5)
        .font('Helvetica-Bold')
        .text(
          'Ph: +91 7223844007   |   Email: info@refrasynth.com   |   GSTIN: 22AABCR1234F1Z5',
          left + 65,
          68,
          { width: contentWidth - 130, align: 'center' }
        );

      // Centered Pill: PURCHASE ORDER
      const badgeW = 140;
      const badgeX = left + (contentWidth - badgeW) / 2;
      doc.roundedRect(badgeX, 83, badgeW, 16, 3).fillAndStroke('#eef2ff', '#a5b4fc');
      doc
        .fillColor('#312e81')
        .fontSize(9)
        .font('Helvetica-Bold')
        .text('PURCHASE ORDER', badgeX, 87, { width: badgeW, align: 'center' });

      // Header Bottom Dividing Line (2px solid indigo-700)
      doc.rect(left, 107, contentWidth, 2).fill('#4338ca');

      // -------------------------------------------------------------
      // 2. ROW 1: BILL TO + PURCHASE ORDER DETAILS (Solid Black Box)
      // -------------------------------------------------------------
      const r1Y = 109;
      const colW = contentWidth / 2;
      const r1H = 88;

      doc.rect(left, r1Y, contentWidth, r1H).stroke('#000000');
      doc.moveTo(left + colW, r1Y).lineTo(left + colW, r1Y + r1H).stroke('#000000');

      // Left Column: Bill To / Consignee
      doc
        .fillColor('#000000')
        .fontSize(7.5)
        .font('Helvetica-Bold')
        .text('BILL TO / CONSIGNEE', left + 8, r1Y + 7);
      doc.moveTo(left + 8, r1Y + 17).lineTo(left + colW - 8, r1Y + 17).stroke('#cbd5e1');

      doc
        .fillColor('#000000')
        .fontSize(8.5)
        .font('Helvetica-Bold')
        .text('Refrasynth Minerals & Chemicals', left + 8, r1Y + 22);

      doc
        .fillColor('#334155')
        .fontSize(7.5)
        .font('Helvetica')
        .text('Industrial Area, Phase-II, Akoli Road, Raipur, Chhattisgarh – 492001', left + 8, r1Y + 34, {
          width: colW - 16,
        });

      doc.text('GSTIN: ', left + 8, r1Y + 54, { continued: true });
      doc.font('Helvetica-Bold').text('22AABCR1234F1Z5', { continued: true });
      doc.font('Helvetica').text('   |   PAN: AABCR1234F');

      doc.text('Destination: ', left + 8, r1Y + 68, { continued: true });
      doc.font('Helvetica-Bold').text('Works Plant, Akoli, Raipur (C.G.)');

      // Right Column: Purchase Order Details
      doc
        .fillColor('#000000')
        .fontSize(7.5)
        .font('Helvetica-Bold')
        .text('PURCHASE ORDER DETAILS', left + colW + 8, r1Y + 7);
      doc.moveTo(left + colW + 8, r1Y + 17).lineTo(right - 8, r1Y + 17).stroke('#cbd5e1');

      const drawDetailRow = (y: number, label: string, val: string, isIndigo = false) => {
        doc.fillColor('#475569').fontSize(7.5).font('Helvetica').text(label, left + colW + 8, y);
        doc
          .fillColor(isIndigo ? '#4338ca' : '#000000')
          .font(isIndigo ? 'Helvetica-Bold' : 'Helvetica-Bold')
          .text(val, left + colW + 90, y, { width: colW - 98, align: 'right' });
      };

      drawDetailRow(r1Y + 24, 'PO No.:', `PO-${po.indentNumber}`, true);
      drawDetailRow(r1Y + 39, 'Date:', dateStr);
      drawDetailRow(r1Y + 54, 'Delivery Basis:', po.typeOfDelivery || 'FOR');
      drawDetailRow(r1Y + 69, 'Payment Terms:', po.whenToBePaid || 'Against Delivery');

      // -------------------------------------------------------------
      // 3. ROW 2: SUPPLIER / VENDOR + SHIP TO
      // -------------------------------------------------------------
      const r2Y = r1Y + r1H;
      const r2H = 50;

      doc.rect(left, r2Y, contentWidth, r2H).stroke('#000000');
      doc.moveTo(left + colW, r2Y).lineTo(left + colW, r2Y + r2H).stroke('#000000');

      // Left: Supplier
      doc
        .fillColor('#000000')
        .fontSize(7.5)
        .font('Helvetica-Bold')
        .text('SUPPLIER / VENDOR', left + 8, r2Y + 6);
      doc.moveTo(left + 8, r2Y + 15).lineTo(left + colW - 8, r2Y + 15).stroke('#cbd5e1');

      doc
        .fillColor('#312e81') // Indigo 900
        .fontSize(9)
        .font('Helvetica-Bold')
        .text(po.partyName || 'N/A', left + 8, r2Y + 20, { width: colW - 16 });

      doc
        .fillColor('#475569')
        .fontSize(7.5)
        .font('Helvetica')
        .text('Status: Registered Vendor', left + 8, r2Y + 34);

      // Right: Ship To
      doc
        .fillColor('#000000')
        .fontSize(7.5)
        .font('Helvetica-Bold')
        .text('SHIP TO / DELIVERY DESTINATION', left + colW + 8, r2Y + 6);
      doc.moveTo(left + colW + 8, r2Y + 15).lineTo(right - 8, r2Y + 15).stroke('#cbd5e1');

      doc
        .fillColor('#000000')
        .fontSize(8.5)
        .font('Helvetica-Bold')
        .text('Refrasynth Minerals & Chemicals', left + colW + 8, r2Y + 20);

      doc
        .fillColor('#475569')
        .fontSize(7.5)
        .font('Helvetica')
        .text('Works Plant, Akoli, Raipur (C.G.) - 492001', left + colW + 8, r2Y + 34);

      // -------------------------------------------------------------
      // 4. ITEMS TABLE (Exact 7-column layout with Black Border)
      // -------------------------------------------------------------
      const tY = r2Y + r2H;
      const thH = 22;

      // Table Header Background
      doc.rect(left, tY, contentWidth, thH).fillAndStroke('#f1f5f9', '#000000');

      // Column Widths
      const wSl = 30;
      const wDesc = 175;
      const wQty = 65;
      const wRate = 75;
      const wAl = 48;
      const wFe = 48;
      const wAmt = 90;

      const xSl = left;
      const xDesc = xSl + wSl;
      const xQty = xDesc + wDesc;
      const xRate = xQty + wQty;
      const xAl = xRate + wRate;
      const xFe = xAl + wAl;
      const xAmt = xFe + wFe;

      // Draw header vertical dividers
      [xDesc, xQty, xRate, xAl, xFe, xAmt].forEach((vx) => {
        doc.moveTo(vx, tY).lineTo(vx, tY + thH).stroke('#000000');
      });

      // Header Labels
      doc.fillColor('#000000').fontSize(7.5).font('Helvetica-Bold');
      doc.text('Sl.', xSl, tY + 7, { width: wSl, align: 'center' });
      doc.text('Description', xDesc + 8, tY + 7, { width: wDesc - 8 });
      doc.text('Qty (MT)', xQty, tY + 7, { width: wQty, align: 'center' });
      doc.text('Rate (₹/MT)', xRate, tY + 7, { width: wRate, align: 'center' });
      doc.text('Al2O3%', xAl, tY + 7, { width: wAl, align: 'center' });
      doc.text('Fe%', xFe, tY + 7, { width: wFe, align: 'center' });
      doc.text('Amount (₹)', xAmt, tY + 7, { width: wAmt - 8, align: 'right' });

      // Table Data Row
      const rowY = tY + thH;
      const rowH = 42;

      doc.rect(left, rowY, contentWidth, rowH).stroke('#000000');
      [xDesc, xQty, xRate, xAl, xFe, xAmt].forEach((vx) => {
        doc.moveTo(vx, rowY).lineTo(vx, rowY + rowH).stroke('#000000');
      });

      doc.fillColor('#000000').fontSize(8.5).font('Helvetica-Bold');
      doc.text('1', xSl, rowY + 10, { width: wSl, align: 'center' });

      doc.text(po.productName || 'Raw Material', xDesc + 8, rowY + 8, { width: wDesc - 12 });
      doc
        .fillColor('#64748b')
        .fontSize(7)
        .font('Helvetica')
        .text(`Ref Indent: ${po.indentNumber}`, xDesc + 8, rowY + 22);

      doc.fillColor('#000000').fontSize(8.5).font('Helvetica-Bold');
      doc.text(`${qty.toLocaleString('en-IN')} MT`, xQty, rowY + 12, { width: wQty, align: 'center' });

      doc.font('Helvetica').text(formatIndian(rate), xRate, rowY + 12, { width: wRate, align: 'center' });

      const alStr = po.aluminaPercent !== undefined && po.aluminaPercent !== '' ? `${po.aluminaPercent}%` : '—';
      const feStr = po.ironPercent !== undefined && po.ironPercent !== '' ? `${po.ironPercent}%` : '—';

      doc.text(alStr, xAl, rowY + 12, { width: wAl, align: 'center' });
      doc.text(feStr, xFe, rowY + 12, { width: wFe, align: 'center' });

      doc.font('Helvetica-Bold').text(formatIndian(taxable), xAmt, rowY + 12, { width: wAmt - 8, align: 'right' });

      // -------------------------------------------------------------
      // 5. TOTALS SECTION (Exact Match with Preview Modal)
      // -------------------------------------------------------------
      const totY = rowY + rowH;
      let curY = totY;

      const drawTotalLine = (
        label: string,
        val: string,
        bgFill?: string,
        isBold = false,
        labelColor = '#000000',
        valColor = '#000000',
        lineH = 18
      ) => {
        if (bgFill) {
          doc.rect(left, curY, contentWidth, lineH).fill(bgFill);
        }
        doc.rect(left, curY, contentWidth, lineH).stroke('#000000');
        doc.moveTo(left + colW, curY).lineTo(left + colW, curY + lineH).stroke('#000000');

        doc
          .fillColor(labelColor)
          .fontSize(8)
          .font(isBold ? 'Helvetica-Bold' : 'Helvetica')
          .text(label, left + 8, curY + 4);

        doc
          .fillColor(valColor)
          .fontSize(8)
          .font('Helvetica-Bold')
          .text(val, left + colW, curY + 4, { width: colW - 8, align: 'right' });

        curY += lineH;
      };

      // Subtotal
      drawTotalLine('Subtotal (Taxable Amount):', formatIndian(taxable), undefined, true);

      // GST
      drawTotalLine('GST (18% IGST / CGST+SGST):', formatIndian(gst));

      // Grand Total (Dark Slate-900 Bar with Emerald Text)
      drawTotalLine('GRAND TOTAL:', formatIndian(grandTotal), '#0f172a', true, '#ffffff', '#6ee7b7', 20);

      // Advance (if any)
      if (advance > 0) {
        drawTotalLine('Advance Amount:', formatIndian(advance), '#fef3c7', true, '#78350f', '#78350f');
        drawTotalLine('Balance on Delivery:', formatIndian(balance), '#eff6ff', true, '#312e81', '#312e81');
      }

      // -------------------------------------------------------------
      // 6. AMOUNT IN WORDS BOX
      // -------------------------------------------------------------
      const wordsY = curY;
      const wordsH = 20;
      doc.rect(left, wordsY, contentWidth, wordsH).fillAndStroke('#f8fafc', '#000000');

      doc.fillColor('#000000').fontSize(7.5).font('Helvetica-Bold').text('Amount in Words: ', left + 8, wordsY + 5, {
        continued: true,
      });
      doc
        .font('Helvetica-Oblique')
        .fillColor('#1e293b')
        .text(numToWords(grandTotal));

      curY = wordsY + wordsH;

      // -------------------------------------------------------------
      // 7. TERMS & CONDITIONS (Left) + NOTES / REMARKS (Right)
      // -------------------------------------------------------------
      const termsY = curY;
      const termsH = 68;

      doc.rect(left, termsY, contentWidth, termsH).stroke('#000000');
      doc.moveTo(left + colW, termsY).lineTo(left + colW, termsY + termsH).stroke('#000000');

      // Left: Terms
      doc
        .fillColor('#000000')
        .fontSize(7.5)
        .font('Helvetica-Bold')
        .text('TERMS & CONDITIONS', left + 8, termsY + 6);
      doc.moveTo(left + 8, termsY + 15).lineTo(left + colW - 8, termsY + 15).stroke('#cbd5e1');

      doc.fillColor('#334155').fontSize(7).font('Helvetica');
      doc.text(`• Price basis: ${po.typeOfDelivery || 'FOR Destination'}`, left + 8, termsY + 20);
      doc.text(`• Payment terms: ${po.whenToBePaid || 'Against Delivery'}`, left + 8, termsY + 31);
      doc.text('• Material subject to QC assay and factory weighbridge scale weight', left + 8, termsY + 42, {
        width: colW - 16,
      });
      doc.text('• Subject to Raipur Jurisdiction', left + 8, termsY + 54);

      // Right: Notes
      doc
        .fillColor('#000000')
        .fontSize(7.5)
        .font('Helvetica-Bold')
        .text('NOTES / REMARKS', left + colW + 8, termsY + 6);
      doc.moveTo(left + colW + 8, termsY + 15).lineTo(right - 8, termsY + 15).stroke('#cbd5e1');

      const notesText = po.notes || 'Goods must be dispatched strictly as per scheduled delivery timeline.';
      doc
        .fillColor('#334155')
        .fontSize(7.5)
        .font('Helvetica')
        .text(notesText, left + colW + 8, termsY + 22, { width: colW - 16 });

      curY = termsY + termsH;

      // -------------------------------------------------------------
      // 8. SIGNATORY BLOCK (2 Equal Columns with Dashed Line)
      // -------------------------------------------------------------
      const sigY = curY;
      const sigH = 65;

      doc.rect(left, sigY, contentWidth, sigH).stroke('#000000');
      doc.moveTo(left + colW, sigY).lineTo(left + colW, sigY + sigH).stroke('#000000');

      // Left: Vendor Acceptance
      doc
        .fillColor('#475569')
        .fontSize(7.5)
        .font('Helvetica-Bold')
        .text('VENDOR ACCEPTANCE', left + 8, sigY + 8);

      // Dashed signature line
      doc
        .dash(3, { space: 3 })
        .moveTo(left + 8, sigY + 48)
        .lineTo(left + colW - 16, sigY + 48)
        .stroke('#94a3b8')
        .undash();

      doc
        .fillColor('#94a3b8')
        .fontSize(7)
        .font('Helvetica')
        .text('Authorized Signature & Stamp', left + 8, sigY + 52);

      // Right: Refrasynth Signatory
      doc
        .fillColor('#312e81') // Indigo 900
        .fontSize(8)
        .font('Helvetica-Bold')
        .text('For Refrasynth Minerals & Chemicals', left + colW + 8, sigY + 8, {
          width: colW - 16,
          align: 'right',
        });

      // Dashed signature line
      doc
        .dash(3, { space: 3 })
        .moveTo(left + colW + 16, sigY + 48)
        .lineTo(right - 8, sigY + 48)
        .stroke('#94a3b8')
        .undash();

      doc
        .fillColor('#000000')
        .fontSize(7.5)
        .font('Helvetica-Bold')
        .text('Authorized Signatory', left + colW + 8, sigY + 52, { width: colW - 16, align: 'right' });

      curY = sigY + sigH;

      // -------------------------------------------------------------
      // 9. FOOTER
      // -------------------------------------------------------------
      doc
        .fillColor('#64748b')
        .fontSize(7)
        .font('Helvetica')
        .text('This is a Computer Generated Purchase Order • Refrasynth Purchase FMS', left, 796, {
          width: contentWidth,
          align: 'center',
        });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
