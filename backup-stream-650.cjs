'use strict';
const fs = require('node:fs'),
  crypto = require('node:crypto');
const MAGIC = Buffer.from('ALHAMD-BACKUP-2\n'),
  MAX = 1024 * 1024 * 1024,
  CHUNK = 64 * 1024;
function isV2(b) {
  return Buffer.isBuffer(b) && b.subarray(0, MAGIC.length).equals(MAGIC);
}
function key(mode, secret, salt) {
  if (mode === 'device') {
    if (!Buffer.isBuffer(secret) || secret.length !== 32) throw Error('مفتاح حماية الجهاز غير متاح');
    return secret;
  }
  if (mode !== 'portable' || typeof secret !== 'string' || secret.length < 12)
    throw Error('كلمة مرور النسخة المنقولة يجب أن تتكون من 12 رمزاً على الأقل');
  return crypto.scryptSync(secret, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 96 * 1024 * 1024 });
}
function header(mode = 'device') {
  const salt = crypto.randomBytes(16),
    iv = crypto.randomBytes(12),
    json = Buffer.from(JSON.stringify({ mode, salt: salt.toString('hex'), iv: iv.toString('hex') })),
    len = Buffer.alloc(4);
  len.writeUInt32BE(json.length);
  return { salt, iv, mode, bytes: Buffer.concat([MAGIC, len, json]) };
}
function parse(bytes) {
  if (!isV2(bytes) || bytes.length < MAGIC.length + 4) throw Error('صيغة النسخة الثنائية غير صالحة');
  const size = bytes.readUInt32BE(MAGIC.length),
    length = MAGIC.length + 4 + size;
  if (size > 2048 || bytes.length < length) throw Error('ترويسة النسخة غير صالحة');
  const h = JSON.parse(bytes.subarray(MAGIC.length + 4, length)),
    salt = Buffer.from(h.salt || '', 'hex'),
    iv = Buffer.from(h.iv || '', 'hex');
  if (salt.length !== 16 || iv.length !== 12 || !['portable', 'device'].includes(h.mode))
    throw Error('ترويسة تشفير غير صالحة');
  return { ...h, salt, iv, bytes: bytes.subarray(0, length), length };
}
function encrypt(data, { mode = 'device', secret } = {}) {
  const raw = Buffer.isBuffer(data) ? data : Buffer.from(String(data));
  if (raw.length > MAX) throw Error('النسخة أكبر من الحد المدعوم');
  const h = header(mode),
    c = crypto.createCipheriv('aes-256-gcm', key(mode, secret, h.salt), h.iv);
  c.setAAD(h.bytes);
  return Buffer.concat([h.bytes, c.update(raw), c.final(), c.getAuthTag()]);
}
function decipher(h, { deviceKey, passphrase }) {
  const d = crypto.createDecipheriv(
    'aes-256-gcm',
    key(h.mode, h.mode === 'device' ? deviceKey : passphrase, h.salt),
    h.iv
  );
  d.setAAD(h.bytes);
  return d;
}
function decrypt(raw, options = {}) {
  const h = parse(raw);
  if (raw.length < h.length + 16 || raw.length - h.length - 16 > MAX) throw Error('حجم النسخة غير صالح');
  try {
    const d = decipher(h, options);
    d.setAuthTag(raw.subarray(-16));
    return Buffer.concat([d.update(raw.subarray(h.length, -16)), d.final()]);
  } catch {
    throw Error('تعذر توثيق النسخة: كلمة المرور أو مفتاح الجهاز غير مطابق أو الملف تالف');
  }
}
function encryptFile(source, target, options = {}) {
  const size = fs.statSync(source).size;
  if (size > MAX) throw Error('ملف النسخة أكبر من الحد المدعوم');
  const h = header(options.mode),
    c = crypto.createCipheriv('aes-256-gcm', key(h.mode, options.secret, h.salt), h.iv);
  c.setAAD(h.bytes);
  const input = fs.openSync(source, 'r'),
    out = fs.openSync(target, 'wx', 0o600);
  try {
    fs.writeFileSync(out, h.bytes);
    const b = Buffer.alloc(CHUNK);
    let read;
    while ((read = fs.readSync(input, b, 0, b.length, null)))
      fs.writeFileSync(out, c.update(b.subarray(0, read)));
    fs.writeFileSync(out, c.final());
    fs.writeFileSync(out, c.getAuthTag());
    fs.fsyncSync(out);
  } catch (e) {
    try {
      fs.unlinkSync(target);
    } catch {}
    throw e;
  } finally {
    fs.closeSync(input);
    fs.closeSync(out);
  }
}
function decryptFile(source, target, options = {}) {
  const f = fs.openSync(source, 'r'),
    size = fs.fstatSync(f).size,
    head = Buffer.alloc(Math.min(size, 4096));
  fs.readSync(f, head, 0, head.length, 0);
  if (!isV2(head)) {
    fs.closeSync(f);
    const raw = require('./backup-crypto-166.cjs').decrypt(fs.readFileSync(source), options);
    fs.writeFileSync(target, raw, { flag: 'wx', mode: 0o600 });
    return;
  }
  const temp = target + '.auth-' + crypto.randomUUID();
  let out;
  try {
    const h = parse(head),
      length = size - h.length - 16;
    if (length < 0 || length > MAX) throw Error('حجم ملف النسخة غير صالح');
    const tag = Buffer.alloc(16);
    fs.readSync(f, tag, 0, 16, size - 16);
    const d = decipher(h, options);
    d.setAuthTag(tag);
    out = fs.openSync(temp, 'wx', 0o600);
    const b = Buffer.alloc(CHUNK);
    for (let pos = h.length; pos < size - 16;) {
      const n = fs.readSync(f, b, 0, Math.min(CHUNK, size - 16 - pos), pos);
      if (!n) throw Error('ملف نسخة غير مكتمل');
      pos += n;
      fs.writeFileSync(out, d.update(b.subarray(0, n)));
    }
    fs.writeFileSync(out, d.final());
    fs.fsyncSync(out);
    fs.closeSync(out);
    out = null;
    fs.renameSync(temp, target);
  } catch (e) {
    throw Error('تعذر توثيق ملف النسخة: ' + e.message);
  } finally {
    if (out !== undefined && out !== null) fs.closeSync(out);
    fs.closeSync(f);
    fs.rmSync(temp, { force: true });
  }
}
module.exports = { MAGIC, isV2, encrypt, decrypt, encryptFile, decryptFile };
