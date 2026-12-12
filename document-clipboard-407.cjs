'use strict';
const { renderPDF } = require('./pdf-service.cjs');
function install({
  ipcMain,
  BrowserWindow,
  clipboard,
  nativeImage,
  ClipboardItem,
  allowed,
  store,
  printCSS,
  isSessionAuthenticated
}) {
  let busy = false;
  ipcMain.handle('copy-image-data-url407', async (event, data) => {
    try {
      allowed(event);
      const state = JSON.parse(store.load() || '{}');
      if (state.isLocked || !isSessionAuthenticated(state.currentUser))
        throw Error('افتح البرنامج أولًا');
      if (
        typeof data !== 'string' ||
        data.length > 96 * 1024 * 1024 ||
        !data.startsWith('data:image/png;base64,')
      )
        throw Error('صورة غير صالحة');
      const image = nativeImage.createFromDataURL(data),
        size = image.getSize();
      if (size.width * size.height > 48000000) throw Error('الصورة كبيرة جدًا');
      return await require('./clipboard-407.cjs').writeImage(
        clipboard,
        nativeImage,
        ClipboardItem,
        image
      );
    } catch {
      return false;
    }
  });

  ipcMain.handle('copy-document-image407', async (event, payload) => {
    let host;
    try {
      allowed(event);
      if (busy) throw Error('انتظر انتهاء النسخ الحالي');
      const state = JSON.parse(store.load() || '{}'),
        user = state.users?.find((u) => u.id === state.currentUser);
      if (state.isLocked || !user || !isSessionAuthenticated(user.id))
        throw Error('افتح البرنامج وتحقق من PIN أولًا');
      const permissions = {
        invoice: 'inv_print',
        'purchase-request': 'inv_print',
        'work-sheet': 'inv_print',
        ops_paper: 'inv_print',
        'statement-client': 'cli_statement',
        'statement-supplier': 'sup_statement',
        report: 'export'
      };
      const perm = permissions[payload?.kind];
      if (!perm || (user.role !== 'admin' && user.perms?.[perm] === false))
        throw Error('لا توجد صلاحية نسخ المستند');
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
      const pages = await host.webContents.executeJavaScript(
        'window.openImagePDF150(' + JSON.stringify([...bytes]) + ')'
      );
      const data = await host.webContents.executeJavaScript(
        'window.copyImagePDF407(' +
          JSON.stringify({ dpi: payload.dpi || 144, trimWhitespace410: !!payload.trimWhitespace410 }) +
          ')'
      );
      const image = nativeImage.createFromDataURL(data);
      if (image.isEmpty()) throw Error('الصورة الناتجة فارغة');
      await require('./clipboard-407.cjs').writeImage(clipboard, nativeImage, ClipboardItem, image);
      return {
        ok: true,
        copied: true,
        pages,
        width: image.getSize().width,
        height: image.getSize().height
      };
    } catch (e) {
      return { ok: false, error: e.message };
    } finally {
      if (host && !host.isDestroyed()) host.destroy();
      busy = false;
    }
  });
}
module.exports = { install };
