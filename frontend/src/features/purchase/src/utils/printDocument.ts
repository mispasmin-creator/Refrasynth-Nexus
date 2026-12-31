let printing = false;

export async function printPoDocument() {
 if (printing) return;
 const source = document.querySelector<HTMLElement>('[data-po-print-document]');
 if (!source) return;
 printing = true;
 const frame = document.createElement('iframe');
 frame.title = 'Purchase Order Print';
 frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0';
 document.body.append(frame);
 const cleanup = () => { frame.remove(); printing = false; };
 try {
  const doc = frame.contentDocument!;
  doc.open();
  doc.write('<!doctype html><html><head><title>Purchase Order</title></head><body></body></html>');
  doc.close();
  const clone = source.cloneNode(true) as HTMLElement;
  const originals = [source, ...source.querySelectorAll<HTMLElement>('*')];
  const copies = [clone, ...clone.querySelectorAll<HTMLElement>('*')];
  // Freeze the document's rendered appearance without importing modal or shell CSS.
  originals.forEach((element, index) => {
   const computed = getComputedStyle(element);
   for (const property of computed) {
    // Copy only physical borders below; computed logical borders can override
    // those sides again and produce different results in collapsed tables.
    if (property.startsWith('border')) continue;
    // Computed pixel dimensions belong to the preview viewport, not A4.
    // Let blocks and table cells size themselves within the printed document.
    if (['width', 'height', 'min-width', 'max-width', 'min-height', 'max-height', 'inline-size', 'block-size', 'min-inline-size', 'max-inline-size', 'min-block-size', 'max-block-size', 'grid-template-columns', 'grid-template-rows'].includes(property)) continue;
    copies[index].style.setProperty(property, computed.getPropertyValue(property));
   }
   if (computed.display === 'grid') {
    copies[index].style.gridTemplateColumns = computed.gridTemplateColumns.split(' ').map(() => 'minmax(0, 1fr)').join(' ');
   }
   for (const side of ['top', 'right', 'bottom', 'left']) {
    if (parseFloat(computed.getPropertyValue(`border-${side}-width`)) > 0 && computed.getPropertyValue(`border-${side}-style`) !== 'none') {
     copies[index].style.setProperty(`border-${side}`, '0.5pt solid #7c8798');
    }
   }
   if (['IMG', 'svg'].includes(element.tagName)) {
    copies[index].style.width = computed.width;
    copies[index].style.height = computed.height;
   }
  });
  clone.style.cssText += ';width:100%;max-width:none;margin:0;padding:0;border:0;box-shadow:none;box-sizing:border-box';
  clone.querySelectorAll<HTMLElement>('[data-po-items]').forEach(table => {
   table.style.setProperty('border-collapse', 'collapse', 'important');
   table.style.setProperty('border-spacing', '0', 'important');
   table.style.width = '100%';
   table.querySelectorAll<HTMLElement>('th,td').forEach(cell => {
    cell.style.width = 'auto';
    // Do not inherit a hidden/transparent header border from screen table resets.
    cell.style.setProperty('border', '0.5pt solid #7c8798', 'important');
    cell.style.setProperty('border-image', 'none', 'important');
    cell.style.setProperty('box-shadow', 'none', 'important');
    cell.style.setProperty('position', 'static', 'important');
    cell.style.setProperty('display', 'table-cell', 'important');
   });
   table.querySelectorAll<HTMLElement>('thead,tbody,tr').forEach(group => {
    group.style.setProperty('border-style', 'none', 'important');
    group.style.setProperty('position', 'static', 'important');
    group.style.setProperty('z-index', 'auto', 'important');
   });
   table.querySelectorAll<HTMLElement>('col').forEach((col, index) => {
    col.style.width = `${[4, 46, 10, 13, 7.5, 7.5, 12][index]}%`;
   });
  });
  const style = doc.createElement('style');
  style.textContent = '@page{size:A4 portrait;margin:12mm}html,body{margin:0;background:white;color:#0f172a}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}tr{break-inside:avoid}';
  doc.head.append(style);
  doc.body.append(clone);
  await Promise.all([...doc.images].map(image => image.complete ? Promise.resolve() : new Promise<void>(resolve => {
   image.onload = image.onerror = () => resolve();
  })));
  await doc.fonts.ready;
  frame.contentWindow!.addEventListener('afterprint', cleanup, { once: true });
  frame.contentWindow!.focus();
  frame.contentWindow!.print();
 } catch {
  cleanup();
  window.alert('Unable to prepare the purchase order for printing. Please try again.');
 }
}
