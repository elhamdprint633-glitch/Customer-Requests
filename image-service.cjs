'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  { renderPDF } = require('./pdf-service.cjs');
function install({
  ipcMain,
  app,
  BrowserWindow,
  dialog,
  allowed,
  store,
  getWin,
  printCSS,
  safeTitle,
  isSessionAuthenticated = () => true
}) {
  let busy = false;
  ipcMain.handle('save-image150', async (event, payload) => {
    let host,
      createdDir = null;
    try {
      allowed(event);
      if (busy) throw Error('انتظر انتهاء التصدير الحالي');
      const state = JSON.parse(store.load() || '{}'),
        user = state.users?.find((u) => u.id === state.currentUser);
      if (state.isLocked || !user || !isSessionAuthenticated(user.id))
        throw Error('افتح البرنامج وتحقق من PIN أولاً');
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
        throw Error('نوع المستند غير مدعوم');
      const perm =
        kind === 'statement-client'
          ? 'cli_statement'
          : kind === 'statement-supplier'
            ? 'sup_statement'
            : ['invoice', 'purchase-request', 'work-sheet', 'ops_paper', 'shortcut-guide'].includes(kind)
              ? 'inv_print'
              : 'export';
      if (user.role !== 'admin' && user.perms?.[perm] === false)
        throw Error('لا توجد صلاحية تصدير هذا المستند');
      const dpi = Number(payload.dpi || 144),
        format = payload.format === 'jpg' ? 'jpg' : 'png';
      if (![96, 144, 200, 300].includes(dpi)) throw Error('دقة غير صالحة');
      busy = true;
      const bytes = await renderPDF(BrowserWindow, payload, printCSS());
      host = new BrowserWindow({
        show: false,
        webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
      });
      host.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      await host.loadURL(require('./app-protocol.cjs').ORIGIN + 'image-host.html');
      for (let i = 0; i < 100; i++) {
        if (await host.webContents.executeJavaScript('Boolean(window.imageReady150)')) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      const count = await host.webContents.executeJavaScript(
        'window.openImagePDF150(' + JSON.stringify([...bytes]) + ')'
      );
      if (count > 1000) throw Error('التقرير أكبر من 1000 صفحة؛ قسم الفترة إلى تقارير أصغر');
      const name = safeTitle(payload.title, 'تقرير');
      let destination;
      if (process.env.ALHAMD_QA_IMAGE && !app.isPackaged) {
        destination = path.join(process.env.ALHAMD_QA_IMAGE, name + '.' + format);
        fs.mkdirSync(process.env.ALHAMD_QA_IMAGE, { recursive: true });
      } else {
        const picked = await dialog.showSaveDialog(getWin(), {
          title: 'حفظ الصورة',
          defaultPath: path.join(app.getPath('documents'), name + '.' + format),
          filters: [{ name: format.toUpperCase(), extensions: [format] }]
        });
        if (picked.canceled || !picked.filePath) return { ok: false, canceled: true };
        destination = picked.filePath;
      }
      if (!destination.toLowerCase().endsWith('.' + format)) destination += '.' + format;
      if (count > 1) {
        const base = destination.slice(0, -format.length - 1) + '-pages';
        let dir = base,
          k = 1;
        while (fs.existsSync(dir)) dir = base + '-' + k++;
        fs.mkdirSync(dir);
        createdDir = dir;
        destination = dir;
      }
      for (let index = 1; index <= count; index++) {
        const data = await host.webContents.executeJavaScript(
            'window.renderImagePage150(' +
              index +
              ',' +
              dpi +
              ',"' +
              format +
              '",' +
              Boolean(payload.trimWhitespace410) +
              ')'
          ),
          target =
            count === 1
              ? destination
              : path.join(destination, String(index).padStart(3, '0') + '.' + format),
          tmp = target + '.tmp';
        try {
          fs.writeFileSync(tmp, Buffer.from(data, 'base64'));
          fs.renameSync(tmp, target);
        } finally {
          fs.rmSync(tmp, { force: true });
        }
      }
      createdDir = null;
      return { ok: true, path: destination, pages: count };
    } catch (e) {
      if (createdDir) fs.rmSync(createdDir, { recursive: true, force: true });
      return { ok: false, error: e.message };
    } finally {
      if (host && !host.isDestroyed()) host.destroy();
      busy = false;
    }
  });
}
module.exports = { install };
