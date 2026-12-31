import { pdf } from '@react-pdf/renderer';
import POPdf, { type POPdfProps } from './POPdf';

// Loaded on demand by preview/save; opening the PO form need not load PDFKit/Yoga.
export function renderPoPdf(props: POPdfProps): Promise<Blob> {
 return pdf(<POPdf {...props} />).toBlob();
}
