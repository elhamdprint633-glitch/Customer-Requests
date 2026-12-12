'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const SCHEME = 'alhamd-print',
  ORIGIN = SCHEME + '://app/',
  APP_URL = ORIGIN + 'index.html';
const ORDERS_ADMIN_PATH = 'assets/customer-orders/admin.html';
const ORDERS_ADMIN_URL = ORIGIN + ORDERS_ADMIN_PATH;
const documents = new Set(['index.html', 'print-host.html', 'image-host.html', ORDERS_ADMIN_PATH]);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.bcmap': 'application/octet-stream',
  '.pfb': 'application/octet-stream',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf'
};
function resolveAsset(url, root) {
  const u = new URL(url);
  if (u.protocol !== SCHEME + ':' || u.host !== 'app' || u.username || u.password)
    throw Error('Invalid application origin');
  const name = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
  if (/[\\:\x00-\x1f]/.test(name)) throw Error('Invalid path');
  const target = path.resolve(root, name),
    rel = path.relative(root, target);
  if (rel.startsWith('..') || path.isAbsolute(rel) || !MIME[path.extname(target).toLowerCase()])
    throw Error('Forbidden asset');
  if (
    path.extname(target).toLowerCase() === '.html' &&
    !documents.has(rel.split(path.sep).join('/'))
  )
    throw Error('Forbidden document');
  return target;
}
function assetURL(relative) {
  return ORIGIN + relative.split(/[\\/]/).map(encodeURIComponent).join('/');
}
async function serve(request, root) {
  try {
    if (!['GET', 'HEAD'].includes(request.method || 'GET'))
      return new Response('Method not allowed', { status: 405 });
    const file = resolveAsset(request.url, root),
      imageHost = file.endsWith('image-host.html') || file.includes(path.sep + 'pdfjs' + path.sep),
      bytes = await fs.promises.readFile(file);
    return new Response(request.method === 'HEAD' ? null : bytes, {
      headers: {
        'Content-Type': MIME[path.extname(file).toLowerCase()],
        'Content-Length': String(bytes.length),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': imageHost
          ? "default-src 'self' data: blob:; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-src 'none'"
          : "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-src 'none'"
      }
    });
  } catch (e) {
    return new Response('Application resource not found', { status: e.code === 'ENOENT' ? 404 : 403 });
  }
}
module.exports = { SCHEME, ORIGIN, APP_URL, ORDERS_ADMIN_URL, resolveAsset, assetURL, serve };
