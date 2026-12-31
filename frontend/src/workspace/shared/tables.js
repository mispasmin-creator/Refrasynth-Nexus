if (document.readyState === 'loading') {
  await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
}
const root = document.querySelector('#root');
const tableFrames = new Set();
const observer = new ResizeObserver(schedule);
let scheduled = false;

function schedule() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(fitTables);
}

function scrollContainer(table) {
  for (let node = table.parentElement; node && node !== root; node = node.parentElement) {
    if (node.tagName === 'MAIN') return null;
    if (node.matches('[data-slot="scroll-area-viewport"]')) return node;
    if (['auto', 'scroll'].includes(getComputedStyle(node).overflowX)) return node;
  }
  return null;
}

function fitTables() {
  scheduled = false;
  const main = root?.querySelector('main');
  if (!main?.clientHeight) return;
  alignPageMarker(main);
  for (const frame of tableFrames) {
    if (!frame.isConnected) {
      observer.unobserve(frame);
      tableFrames.delete(frame);
    }
  }

  for (const table of main.querySelectorAll('table')) {
    if (!table.offsetWidth || table.closest('form, dialog, [role="dialog"], [data-slot="dialog-content"], [data-po-print-document]')) continue;
    const frame = scrollContainer(table);
    if (!frame) continue;
    if (!tableFrames.has(frame)) {
      tableFrames.add(frame);
      observer.observe(frame);
    }
    frame.classList.add('rs-table-scroll');
    table.classList.add('rs-business-table');
    const header = table.tHead?.rows[0];
    if (header?.cells.length > 12) table.classList.add('rs-wide-table');
    for (const edge of [0, (header?.cells.length ?? 0) - 1]) {
      if (/^actions?$/i.test(header?.cells[edge]?.textContent.trim() ?? '')) {
        table.classList.add(edge === 0 ? 'rs-actions-start' : 'rs-actions-end');
      }
    }
    const store = frame.closest('.rs-store-table');
    const bounds = (store || frame).getBoundingClientRect();
    const viewport = main.getBoundingClientRect();
    const height = Math.max(166, Math.floor(Math.min(viewport.bottom, innerHeight) - bounds.top - main.scrollTop - 8));
    (store || frame).style.setProperty('--rs-table-height', height + 'px');
  }
}

function alignPageMarker(main) {
  const frame = window.frameElement;
  const marker = frame?.previousElementSibling;
  if (!marker?.classList.contains('page-marker')) return;

  let wrapper = main;
  for (let depth = 0; depth < 5; depth++) {
    const children = [...wrapper.children].filter(child => {
      const bounds = child.getBoundingClientRect();
      return bounds.width && bounds.height && getComputedStyle(child).position !== 'fixed';
    });
    const child = children[0];
    if (children.length !== 1 || !child.matches('div, section, article') ||
      child.matches('article, [data-slot="card"], [role="status"]')) break;
    wrapper = child;
  }
  const sectionTabs = main.querySelector('.procurement-tabs');
  const inset = sectionTabs?.getBoundingClientRect().left ??
    (wrapper.getBoundingClientRect().left + parseFloat(getComputedStyle(wrapper).paddingLeft));
  const padding = parseFloat(parent.getComputedStyle(frame).paddingLeft);
  marker.style.setProperty('--page-inset', Math.round(inset + padding) + 'px');
}

if (root) {
  observer.observe(root);
  new MutationObserver(schedule).observe(root, {childList: true, subtree: true});
  addEventListener('resize', schedule);
  schedule();
}
