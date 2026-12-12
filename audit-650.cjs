'use strict';
const crypto = require('node:crypto');
const sensitive = /pin|password|secret|token|keymaterial/i;
function redact(value) {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, sensitive.test(k) ? '[محمي]' : redact(v)])
    );
  return value;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const context = (aad, e) =>
  aad('audit650', JSON.stringify([e.id, e.at, e.collection, e.recordId, e.actor]));
function init(store, aad) {
  const db = store.db;
  db.exec(
    "CREATE TABLE IF NOT EXISTS audit650(id TEXT PRIMARY KEY,at TEXT NOT NULL,collection TEXT NOT NULL,recordId TEXT NOT NULL,actor TEXT NOT NULL,payload TEXT NOT NULL); CREATE INDEX IF NOT EXISTS audit650_order ON audit650(at,id); CREATE INDEX IF NOT EXISTS audit650_source ON audit650(collection,recordId); CREATE TRIGGER IF NOT EXISTS audit650_immutable_update BEFORE UPDATE ON audit650 BEGIN SELECT RAISE(ABORT,'audit650 is append only'); END; CREATE TRIGGER IF NOT EXISTS audit650_immutable_delete BEFORE DELETE ON audit650 BEGIN SELECT RAISE(ABORT,'audit650 is append only'); END;"
  );
  db.exec('CREATE TABLE IF NOT EXISTS audit650_actions(id TEXT PRIMARY KEY,action TEXT NOT NULL); CREATE INDEX IF NOT EXISTS audit650_by_action ON audit650_actions(action,id)');
  db.exec('BEGIN IMMEDIATE');
  try {
    const index = db.prepare('INSERT INTO audit650_actions VALUES(?,?)');
    const missing = db.prepare('SELECT a.* FROM audit650 a LEFT JOIN audit650_actions i USING(id) WHERE i.id IS NULL');
    for (const entry of missing.iterate()) {
      const value=JSON.parse(store.decode(entry.payload,context(aad,entry)));
      index.run(entry.id,String(value.action||'legacy'));
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  const old = db.prepare("SELECT id,payload FROM records WHERE collection='auditTrail166'").all();
  if (!old.length) return;
  db.exec('BEGIN IMMEDIATE');
  try {
    insert(
      store,
      aad,
      old.map((r) => JSON.parse(store.decode(r.payload, aad('auditTrail166', r.id))))
    );
    db.prepare("DELETE FROM records WHERE collection='auditTrail166'").run();
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
function insert(store, aad, events) {
  const db = store.db,
    find = db.prepare('SELECT * FROM audit650 WHERE id=?'),
    up = db.prepare('INSERT INTO audit650 VALUES(?,?,?,?,?,?)'), index=db.prepare('INSERT INTO audit650_actions VALUES(?,?)');
  for (const raw of events) {
    const e = redact(raw);
    if (!e.id || typeof e.id !== 'string') throw Error('سجل تدقيق دون رقم');
    e.at = String(e.at || '');
    e.collection = String(e.collection || 'legacy');
    e.recordId = String(e.recordId || '');
    e.actor = String(e.actor || '');
    const text = JSON.stringify(e),
      old = find.get(e.id);
    if (old) {
      if (!same(JSON.parse(store.decode(old.payload, context(aad, old))), e))
        throw Error('رقم تدقيق مكرر بمحتوى مختلف');
      continue;
    }
    up.run(e.id, e.at, e.collection, e.recordId, e.actor, store.encode(text, context(aad, e)));
    index.run(e.id,String(e.action||'legacy'));
  }
}
function events(prior, next) {
  const out = [],
    at = new Date().toISOString(),
    actor = String(next.currentUser || ''),
    actorName = (prior.users || []).find((u) => String(u.id) === actor)?.name || actor;
  for (const collection of [
    'orders',
    'purchases',
    'treasury',
    'services',
    'adjustments',
    'items',
    'clients',
    'suppliers',
    'quotes',
    'costs149',
    'waste149',
    'stockAdjustments153',
    'users',
    'proofApprovals650',
    'workflowOverrides650',
    'corrections650',
    'externalAllocations650'
  ]) {
    const old = new Map((prior[collection] || []).map((r) => [r.id, r])),
      now = new Map((next[collection] || []).map((r) => [r.id, r]));
    for (const id of new Set([...old.keys(), ...now.keys()])) {
      const b = old.get(id),
        a = now.get(id),
        clean = (r) =>
          r &&
          Object.fromEntries(
            Object.entries(r).filter(([k]) => !['remaining', 'settledPaid150'].includes(k))
          );
      if (same(clean(b), clean(a))) continue;
      out.push({
        id: crypto.randomUUID(),
        at,
        actor,
        actorName,
        collection,
        recordId: id,
        action: !b ? 'add' : !a ? 'delete' : 'edit',
        ...(b ? { before: b } : {}),
        ...(a ? { after: a } : {})
      });
    }
  }
  return out;
}
function page(
  store,
  aad,
  { limit = 50, offset = 0, collection = '', recordId = '', action = '', ascending = false } = {}
) {
  limit = Math.max(1, Math.min(200, Number(limit) || 50));
  offset = Math.max(0, Math.floor(Number(offset) || 0));
  const where = [],
    args = [];
  if (collection) {
    where.push('collection=?');
    args.push(String(collection));
  }
  if (recordId) {
    where.push('recordId=?');
    args.push(String(recordId));
  }
  if(action){
    where.push('id IN (SELECT id FROM audit650_actions WHERE action=?)');
    args.push(String(action));
  }
  const filter = where.length ? ' WHERE ' + where.join(' AND ') : '',
    total = store.db.prepare('SELECT COUNT(*) AS n FROM audit650' + filter).get(...args).n;
  return {
    total,
    offset,
    rows: store.db
      .prepare(
        'SELECT * FROM audit650' +
          filter +
          ' ORDER BY at ' +
          (ascending ? 'ASC' : 'DESC') +
          ',id ' +
          (ascending ? 'ASC' : 'DESC') +
          ' LIMIT ? OFFSET ?'
      )
      .all(...args, limit, offset)
      .map((r) => JSON.parse(store.decode(r.payload, context(aad, r))))
  };
}
function all(store, aad) {
  return store.db
    .prepare('SELECT * FROM audit650 ORDER BY at,id')
    .all()
    .map((r) => JSON.parse(store.decode(r.payload, context(aad, r))));
}
module.exports = { init, insert, events, page, all, redact };
