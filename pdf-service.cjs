'use strict';
const fs = require('node:fs'),
  path = require('node:path');
function dimensions(options = {}) {
  const sizes = {
    A3: [297, 420],
    A4: [210, 297],
    A5: [148, 210],
    A6: [105, 148],
    Letter: [215.9, 279.4],
    Legal: [215.9, 355.6]
  };
  let pair =
    options.paper === 'custom'
      ? [Number(options.width), Number(options.height)]
      : sizes[options.paper] || sizes.A4;
  if (!pair.every((x) => Number.isFinite(x) && x >= 40 && x <= 1500))
    throw Error('أبعاد الورق يجب أن تكون بين 40 و1500 ملليمتر');
  pair = pair.slice().sort((a, b) => a - b);
  if (options.orientation === 'landscape') pair.reverse();
  const margin = Number(options.margin ?? 10);
  if (!Number.isFinite(margin) || margin < 0 || margin > 40 || margin * 2 >= Math.min(...pair))
    throw Error('هوامش الورق غير صحيحة');
  const scale = Number(options.scale ?? 100) / 100;
  if (!Number.isFinite(scale) || scale < 0.4 || scale > 1.5) throw Error('نسبة التكبير غير صحيحة');
  return { width: pair[0], height: pair[1], margin, scale };
}
function paperCSS(d) {
  return `@page{size:${d.width}mm ${d.height}mm!important;margin:${d.margin}mm!important;} html,body{min-width:0!important;width:auto!important;max-width:none!important;box-sizing:border-box!important;transform:none!important;zoom:1!important;margin:0!important;padding:0!important;background:white!important;color:#0f172a!important;height:auto!important;overflow:visible!important}body *{visibility:visible!important} #printArea,#statementInvoiceSheet,#opsPaper149,.ops-paper149{position:relative!important;left:auto!important;top:auto!important;width:100%!important;max-width:100%!important;overflow:hidden!important;margin:0!important;box-sizing:border-box!important} #opsPaper149 *,.ops-paper149 *{max-width:100%!important;box-sizing:border-box!important} .no-print,button,[data-print-control]{display:none!important} table{width:100%;border-collapse:collapse}thead{display:table-header-group}tfoot{display:table-row-group}th,td{border:1px solid #cbd5e1;padding:6px;vertical-align:top}tr{break-inside:avoid} #printArea table,#printArea thead,#printArea tbody,#printArea tfoot,#printArea tr,#printArea th,#printArea td,#statementInvoiceSheet table,#statementInvoiceSheet thead,#statementInvoiceSheet tbody,#statementInvoiceSheet tfoot,#statementInvoiceSheet tr,#statementInvoiceSheet th,#statementInvoiceSheet td{background:transparent!important;background-color:transparent!important;background-image:none!important} .pdf-detail{font-size:10px;line-height:1.6} .pdf-detail td{padding:4px} .pdf-transparent #printArea :not(#invWatermark):not(#invWatermark *):not([data-preview-id=invWatermark]):not([data-preview-id=invWatermark] *):not(#invLogoContainer):not([data-preview-id=invLogoContainer]),.pdf-transparent #statementInvoiceSheet :not(#invWatermark):not(#invWatermark *):not([data-preview-id=invWatermark]):not([data-preview-id=invWatermark] *):not(#invLogoContainer):not([data-preview-id=invLogoContainer]){background-color:transparent!important;background-image:none!important} .pdf-transparent #printArea .inv-accent-bg,.pdf-transparent #statementInvoiceSheet .inv-accent-bg{color:var(--inv-accent,#0f172a)!important;border:1px solid currentColor} #printArea #invWatermark,#printArea [data-preview-id=invWatermark],#statementInvoiceSheet #invWatermark,#statementInvoiceSheet [data-preview-id=invWatermark],.inv-watermark-layer{position:absolute!important;inset:0!important;top:0!important;right:0!important;bottom:0!important;left:0!important;width:100%!important;height:100%!important;display:flex!important;align-items:center!important;justify-content:center!important;pointer-events:none!important;overflow:hidden!important;z-index:0!important} #printArea > :not(#invWatermark):not([data-preview-id=invWatermark]),#statementInvoiceSheet > :not(#invWatermark):not([data-preview-id=invWatermark]){position:relative!important;z-index:1!important} .overflow-x-auto{overflow:visible!important} .pdf-doc{font-family:var(--invoice-font,var(--app-font,'Cairo',sans-serif));font-size:11px} .pdf-doc h1{font-size:20px;font-weight:800} .pdf-doc h2{font-size:16px;font-weight:700} .pdf-doc p{margin:4px 0} .pdf-doc td,.pdf-doc th{white-space:normal!important} .pdf-doc td.money{white-space:nowrap!important} #printArea>.flex.justify-end{break-inside:avoid}#stmtSheet{padding:0!important} .stmt-detail-table{table-layout:fixed} .stmt-detail-table th:nth-child(2){width:42%} .stmt-entry{break-inside:avoid} .stmt-entry.long-order{break-inside:auto} .statement-lines tr{break-inside:avoid} #stmtSheet .lg\\:grid-cols-5{grid-template-columns:repeat(5,minmax(0,1fr))!important} .stmt-entry>.grid{grid-template-columns:2fr 1fr 1fr 1.5fr!important} .stmt-kpi{padding:8px!important} ${d.width < 160 || d.height < 200 ? `#printArea{padding:6px!important;font-size:9px!important}#printArea>*+*{margin-top:6px!important}#printArea .text-xs{font-size:9px!important}#printArea .text-sm{font-size:11px!important}#printArea .text-2xl{font-size:17px!important}#printArea .p-4,#printArea .p-3{padding:6px!important}#printArea .pb-4{padding-bottom:6px!important}#printArea th,#printArea td{padding:3px!important}#printArea .mb-8{margin-bottom:10px!important}#printArea .pt-5{padding-top:6px!important}#invLogoContainer{width:42px!important;height:42px!important}#printArea [data-sec=terms]{padding-top:5px!important;line-height:1.3!important}#printArea [data-sec=signatures]{font-size:9px!important}#printArea .space-y-1\\.5>*+*{margin-top:2px!important}` : ''}`;
}
async function renderPDF(BrowserWindow, payload, baseCSS) {
  if (!payload || typeof payload.html !== 'string' || payload.html.length > 60 * 1024 * 1024)
    throw Error('التقرير غير صالح أو أكبر من الحجم المدعوم');
  const dims = dimensions(payload.options),
    renderer = new BrowserWindow({
      show: false,
      width: 1100,
      height: 850,
      webPreferences: { sandbox: true, nodeIntegration: false, contextIsolation: true, javascript: true }
    });
  try {
    renderer.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    renderer.webContents.on('will-navigate', (e) => e.preventDefault());
    await renderer.loadURL(require('./app-protocol.cjs').ORIGIN + 'print-host.html');
    // CSP blocks page scripts. Execute only this fixed bootstrap with JSON values.
    const css =
      baseCSS +
      '\n' +
      String(payload.css || '').replace(/@page\s*\{[^}]*\}/gi, '') +
      '\n' +
      paperCSS(dims);
    await renderer.webContents.executeJavaScript(
      `document.documentElement.style.cssText=${JSON.stringify(String(payload.variables || ''))};document.body.className='pdf-doc pdf-transparent';document.body.innerHTML=${JSON.stringify(payload.html)};const st=document.createElement('style');st.textContent=${JSON.stringify(css)};document.head.appendChild(st);`
    );
    await renderer.webContents.executeJavaScript(
      `Promise.all([document.fonts.ready,...Array.from(document.images).map(i=>i.complete?Promise.resolve():new Promise(r=>{i.onload=i.onerror=r}))]).then(()=>true)`
    );
    return await renderer.webContents.printToPDF({
      printBackground: true,
      landscape: false,
      pageSize: { width: dims.width / 25.4, height: dims.height / 25.4 },
      margins: {
        top: dims.margin / 25.4,
        bottom: dims.margin / 25.4,
        left: dims.margin / 25.4,
        right: dims.margin / 25.4
      },
      scale: dims.scale,
      preferCSSPageSize: true,
      displayHeaderFooter: !!payload.options?.pageNumbers,
      headerTemplate: '<span></span>',
      footerTemplate:
        '<div style="font-size:9px;width:100%;text-align:center;color:#666666"><span class="pageNumber"></span> / <span class="totalPages"></span></div>'
    });
  } finally {
    if (!renderer.isDestroyed()) renderer.destroy();
  }
}
module.exports = { dimensions, renderPDF, paperCSS };
