'use strict';
const crypto = require('node:crypto');
function init(store) {
  store.db.exec(
    'CREATE TABLE IF NOT EXISTS mobile_receipts660(id TEXT PRIMARY KEY,payload TEXT NOT NULL); CREATE TABLE IF NOT EXISTS mobile_events660(seq INTEGER PRIMARY KEY AUTOINCREMENT,payload TEXT NOT NULL);'
  );
}
function receipt(store, key) {
  const r = store.db.prepare('SELECT payload FROM mobile_receipts660 WHERE id=?').get(key);
  return r ? JSON.parse(store.decode(r.payload, 'mobile-receipt660:' + key)) : null;
}
function cancel(store, key, digest, actor) {
  if (!/^[a-f0-9]{64}$/.test(key) || !/^[a-f0-9]{64}$/.test(digest)) throw Error('رقم تحقق غير صالح');
  store.db.exec('BEGIN IMMEDIATE');
  try {
    const found = receipt(store, key);
    if (found) {
      store.db.exec('COMMIT');
      return found;
    }
    const value = { digest, actor, status: 'cancelled', revision: store.revision };
    store.db
      .prepare('INSERT INTO mobile_receipts660 VALUES(?,?)')
      .run(key, store.encode(JSON.stringify(value), 'mobile-receipt660:' + key));
    store.db.exec('COMMIT');
    return value;
  } catch (e) {
    try {
      store.db.exec('ROLLBACK');
    } catch {}
    throw e;
  }
}
function commit(store, options, events, revision) {
  const r = options.mobileReceipt660;
  if (options.restore) store.db.exec('DELETE FROM mobile_receipts660; DELETE FROM mobile_events660');
  if (r) {
    if (!/^[a-f0-9]{64}$/.test(r.key) || !/^[a-f0-9]{64}$/.test(r.digest))
      throw Error('رقم اعتماد الهاتف غير صالح');
    store.db
      .prepare('INSERT INTO mobile_receipts660 VALUES(?,?)')
      .run(
        r.key,
        store.encode(
          JSON.stringify({ digest: r.digest, revision, actor: r.actor }),
          'mobile-receipt660:' + r.key
        )
      );
  }
  if (options.restore) return;
  for (const e of events)
    if (e.collection === 'orders' && ['add', 'delete'].includes(e.action)) {
      const doc = e.after || e.before;
      const value = {
        id: e.id,
        type: e.action === 'add' ? 'invoice-added' : 'invoice-deleted',
        at: e.at,
        sourceId: e.recordId,
        number: String(doc.orderNo || ''),
        name: String(doc.clientName || ''),
        actor: e.actorName
      };
      const result = store.db.prepare('INSERT INTO mobile_events660(payload) VALUES(?)').run('');
      const seq = Number(result.lastInsertRowid);
      store.db
        .prepare('UPDATE mobile_events660 SET payload=? WHERE seq=?')
        .run(store.encode(JSON.stringify(value), 'mobile-event660:' + seq), seq);
    }
}
function notifications(store, since, date) {
  const latest = Number(store.db.prepare("SELECT seq FROM sqlite_sequence WHERE name='mobile_events660'").get()?.seq) || 0;
  const cursor = since === null ? latest : Math.max(0, Math.min(latest, Number(since) || 0));
  const rows = store.db
    .prepare('SELECT seq,payload FROM mobile_events660 WHERE seq>? ORDER BY seq LIMIT 100')
    .all(cursor)
    .map((r) => ({
      seq: Number(r.seq),
      ...JSON.parse(store.decode(r.payload, 'mobile-event660:' + r.seq))
    }));
  const state = JSON.parse(store.load(false) || '{}'),
    active = (o) => !['تم التسليم', 'ملغي', 'ملغاة'].includes(o.status);
  const delivery = (state.orders || [])
    .filter(
      (o) => active(o) && /^\d{4}-\d{2}-\d{2}$/.test(o.deliveryDate || '') && o.deliveryDate <= date
    )
    .map((o) => ({
      id: o.id,
      number: String(o.orderNo || ''),
      name: String(o.clientName || ''),
      date: o.deliveryDate,
      type: o.deliveryDate === date ? 'today' : 'late'
    }));
  return {
    events: rows,
    cursor: rows.at(-1)?.seq ?? cursor,
    latest,
    more: (rows.at(-1)?.seq ?? cursor) < latest,
    delivery: delivery.slice(0, 100),
    deliveryCounts: {
      today: delivery.filter((x) => x.type === 'today').length,
      late: delivery.filter((x) => x.type === 'late').length
    },
    date
  };
}
module.exports = { init, receipt, cancel, commit, notifications };
