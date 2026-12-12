'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const Permissions166 = require('./server-permissions-166.cjs');
const { safeTitle } = require('./document-names.js');
const { renderPDF } = require('./pdf-service.cjs');
const { canExportDocument } = require('./database-key-guard.cjs');
function createExcel(payload) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(require.resolve('./xlsx-worker.cjs'), { workerData: payload });
    worker.once('message', (bytes) => resolve(Buffer.from(bytes)));
    worker.once('error', reject);
    worker.once('exit', (code) => {
      if (code !== 0) reject(Error('تعذر تجهيز Excel'));
    });
  });
}

function registerDocumentExports({
  ipcMain,
  dialog,
  app,
  shell,
  BrowserWindow,
  allowed,
  sessionOk,
  store,
  printCSS,
  getWindow
}) {
  let excelBusy = false;
  let pdfBusy = false;
  function normalizeWhatsAppPhone(raw) {
    const ascii = String(raw || '')
      .replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c))
      .replace(/[۰-۹]/g, (c) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c));
    const egMatch = ascii.match(/(?:0020|\+?20|200|0)?(1[0125]\d{8})/);
    if (egMatch) return '20' + egMatch[1];
    const firstSeg = ascii.split(/[/|,؛;\n]+/)[0] || ascii;
    let d = firstSeg.replace(/\D+/g, '');
    if (!d) return '';
    while (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('2001') && d.length === 13) d = '20' + d.slice(3);
    if (d.startsWith('01') && d.length === 11) d = '20' + d.slice(1);
    else if (d.length === 10 && /^1[0125]\d{8}$/.test(d)) d = '20' + d;
    else if (d.startsWith('0') && (d.length === 9 || d.length === 10)) d = '20' + d.slice(1);
    return /^\d{10,15}$/.test(d) ? d : '';
  }
  ipcMain.handle('open-whatsapp', async (event, payload) => {
    try {
      allowed(event);
      if (!sessionOk()) throw Error('افتح البرنامج أولًا');
      return await require('./whatsapp-407.cjs').open(shell, normalizeWhatsAppPhone, payload);
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });
  ipcMain.handle('save-excel', async (event, payload) => {
    if (excelBusy) return { ok: false, error: 'انتظر انتهاء حفظ Excel الحالي' };
    try {
      allowed(event);
      const state = JSON.parse(store.load() || '{}'),
        user = (state.users || []).find((u) => u.id === state.currentUser);
      if (
        state.isLocked ||
        !user ||
        !sessionOk(user.id) ||
        !canExportDocument(user, 'excel', Permissions166)
      )
        throw Error('ليست لديك صلاحية التصدير أو انتهت جلسة الدخول');
      excelBusy = true;
      const name =
        String(payload.title || 'تقرير')
          .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
          .slice(0, 100) + '.xlsx';
      let target;
      if (process.env.ALHAMD_QA_XLSX && !app.isPackaged) {
        target = path.join(process.env.ALHAMD_QA_XLSX, name);
      } else {
        const pick = await dialog.showSaveDialog(getWindow(), {
          title: 'حفظ ملف Excel',
          defaultPath: path.join(app.getPath('documents'), name),
          filters: [{ name: 'ملف Excel', extensions: ['xlsx'] }]
        });
        if (pick.canceled || !pick.filePath) return { ok: false, canceled: true };
        target = pick.filePath;
      }
      if (!target.toLowerCase().endsWith('.xlsx')) target += '.xlsx';
      const bytes = await createExcel(payload),
        tmp = target + '.tmp';
      fs.writeFileSync(tmp, bytes);
      fs.renameSync(tmp, target);
      return { ok: true, path: target };
    } catch (e) {
      return { ok: false, error: e.message };
    } finally {
      excelBusy = false;
    }
  });
  ipcMain.handle('save-pdf', async (event, payload) => {
    let target;
    if (pdfBusy) return { ok: false, error: 'انتظر انتهاء حفظ الملف الحالي' };
    try {
      allowed(event);
      const state = JSON.parse(store.load() || '{}'),
        user = (state.users || []).find((u) => u.id === state.currentUser);
      if (state.isLocked || !user || !sessionOk(user.id))
        throw Error('افتح قفل البرنامج وتحقق من PIN أولاً');
      const kind = payload?.kind;
      if (
        ![
          'invoice',
          'purchase-request',
          'work-sheet',
          'ops_paper',
          'statement-client',
          'statement-supplier',
          'report',
          'shortcut-guide'
        ].includes(kind)
      )
        throw Error('نوع مستند غير صالح');
      if (!canExportDocument(user, kind, Permissions166))
        throw Error('ليست لديك صلاحية حفظ هذا المستند');
      pdfBusy = true;
      const name = safeTitle(payload.title, 'تقرير') + '.pdf';
      // QA redirects only in an unpackaged build; packaged releases always show a save dialog.
      if (process.env.ALHAMD_QA_PDF && !app.isPackaged) {
        target = path.join(process.env.ALHAMD_QA_PDF, name);
      } else {
        const pick = await dialog.showSaveDialog(getWindow(), {
          title: 'حفظ ملف PDF',
          defaultPath: path.join(app.getPath('documents'), name),
          filters: [{ name: 'ملف PDF', extensions: ['pdf'] }]
        });
        if (pick.canceled || !pick.filePath) return { ok: false, canceled: true };
        target = pick.filePath;
      }
      if (!target.toLowerCase().endsWith('.pdf')) target += '.pdf';
      const bytes = await renderPDF(BrowserWindow, payload, printCSS());
      const tmp = target + '.tmp';
      fs.writeFileSync(tmp, bytes);
      fs.renameSync(tmp, target);
      return { ok: true, path: target, bytes: bytes.length };
    } catch (e) {
      return { ok: false, error: e.message };
    } finally {
      pdfBusy = false;
    }
  });
}

module.exports = { registerDocumentExports };
