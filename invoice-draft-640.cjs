'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
class InvoiceDraft640 {
  constructor({ dir, store, atomic }) {
    this.dir = dir;
    this.store = store;
    this.atomic = atomic;
  }
  file(user) {
    return path.join(
      this.dir,
      'invoice-draft640-' + crypto.createHash('sha256').update(String(user)).digest('hex') + '.enc'
    );
  }
  save(user, data) {
    if (
      !data ||
      typeof data !== 'object' ||
      typeof data.id !== 'string' ||
      !Array.isArray(data.lines) ||
      data.lines.length > 1000
    )
      throw Error('مسودة الفاتورة غير صالحة');
    const text = JSON.stringify({ ...data, userId: String(user), savedAt: new Date().toISOString() });
    if (Buffer.byteLength(text) > 2 * 1024 * 1024) throw Error('مسودة الفاتورة أكبر من الحد المدعوم');
    this.atomic(this.file(user), this.store.encode(text, 'draft:' + String(user)));
    return { ok: true, savedAt: JSON.parse(text).savedAt };
  }
  get(user) {
    const file = this.file(user);
    if (!fs.existsSync(file)) return null;
    const data = JSON.parse(
      this.store.decode(fs.readFileSync(file, 'utf8'), 'draft:' + String(user), true)
    );
    if (data.userId !== String(user)) throw Error('المسودة تخص مستخدمًا آخر');
    const s = JSON.parse(this.store.load(false) || '{}');
    if ([...(s.orders || []), ...(s.quotes || [])].some((x) => x.draftId640 === data.id)) {
      this.clear(user, data.id);
      return null;
    }
    return data;
  }
  clear(user, id) {
    const file = this.file(user);
    if (!fs.existsSync(file)) return true;
    const data = JSON.parse(
      this.store.decode(fs.readFileSync(file, 'utf8'), 'draft:' + String(user), true)
    );
    if (data.id !== id) return false;
    fs.unlinkSync(file);
    return true;
  }
}
function isFilledDraftLine(line) {
  const v = line?.values || {};
  const picker = String(v['sl-picker'] || '').trim();
  const desc = String(v['sl-desc'] || '').trim();
  const manual = String(v['sl-desc-manual'] || '').trim();
  const notes = String(v['sl-notes'] || '').trim();
  const price = Number(v['sl-price']);
  return Boolean(
    (picker && picker !== '__manual__') ||
    desc ||
    manual ||
    notes ||
    (Number.isFinite(price) && price > 0)
  );
}
function countFilledDraftLines(data) {
  return Array.isArray(data?.lines) ? data.lines.filter(isFilledDraftLine).length : 0;
}
function isRecoverableDraft(data, clients = null) {
  if (!data || typeof data !== 'object') return false;
  const values = data.values || {};
  const clientVal = String(values.orderClientSelect || '').trim();
  const hasRealClient = Boolean(
    clientVal &&
    clientVal !== '__cash__' &&
    (!Array.isArray(clients) || clients.some((c) => String(c?.id) === clientVal))
  );
  const filledLines = countFilledDraftLines(data);
  const hasExtra = Boolean(
    String(values.saleNotes || '').trim() || (Array.isArray(data.evidence) && data.evidence.length > 0)
  );
  if (data.orderId || data.quoteId) return Boolean(hasRealClient || filledLines > 0 || hasExtra);
  if (hasRealClient) return true;
  if (clientVal === '__cash__') return Boolean(filledLines > 0 || hasExtra);
  return false;
}
module.exports = { InvoiceDraft640, isFilledDraftLine, countFilledDraftLines, isRecoverableDraft };
