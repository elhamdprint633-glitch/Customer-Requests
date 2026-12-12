import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
import worker from '../worker.mjs';

const require = createRequire(import.meta.url);
const { Store } = require('../../src/desktop/storage/sqlite-store.cjs');
const { LanSyncServer } = require('../../src/desktop/mobile/lan-server.cjs');
const { CloudWorkspace, seal, open } = require('../../src/desktop/mobile/cloud-workspace.cjs');
const { migrate } = require('../../src/application/access/permissions.js');
const version = require('../../package.json').version;

test('workspace relay routes encrypted, permission-checked accounting sync through the existing Worker', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'workspace-relay-'));
  const sql = new DatabaseSync(':memory:');
  sql.exec('PRAGMA foreign_keys=ON');
  sql.exec(fs.readFileSync(new URL('../migrations/0001_portal.sql', import.meta.url), 'utf8'));
  const store = new Store(path.join(dir, 'db'), { encryptionKey: crypto.randomBytes(32) });
  const state = {
    users: [{ id: 'admin', username: 'المدير', role: 'admin', pin: '654321' }],
    currentUser: 'admin', isLocked: true, clients: [{ id: 'client', name: 'حساب عميل تجريبي', initialBalance: 0 }],
    suppliers: [], items: [], orders: [], purchases: [], treasury: [], services: [], autoBackupConfig: {}
  };
  migrate(state);
  store.save(JSON.stringify(state));
  const lan = new LanSyncServer({
    appDir: dir, dataDir: dir, store,
    verifyPin: (id, pin) => ({ ok: id === 'admin' && pin === '654321', userId: id })
  });
  const DB = {
    prepare(query) {
      const prepared = sql.prepare(query);
      const bound = args => ({
        bind(...params) { return bound(params); },
        async first() { return prepared.get(...args); },
        async run() { return prepared.run(...args); }
      });
      return bound([]);
    }
  };
  const origin = 'https://alhamd-orders.test-shop.workers.dev';
  const adminKey = crypto.randomBytes(32).toString('hex');
  const env = { DB, ALHAMD_ADMIN_KEY: adminKey, ALHAMD_MOBILE_KEY: crypto.randomBytes(32).toString('hex') };
  const savedFetch = globalThis.fetch;
  globalThis.fetch = (url, options) => worker.fetch(new Request(url, options), env);
  const desktop = new CloudWorkspace({
    lan, dataDir: dir, credentials: () => ({ origin, key: adminKey }),
    safeStorage: { isEncryptionAvailable: () => true, encryptString: text => Buffer.from(text), decryptString: bytes => bytes.toString() }
  });
  desktop.close();
  t.after(() => {
    globalThis.fetch = savedFetch;
    store.close();
    sql.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const invite = await desktop.invite();
  const { channel, phoneKey, key } = JSON.parse(Buffer.from(invite.slice(8), 'base64url'));
  const root = '/api/workspace-relay/phone/' + channel;
  const request = (route, method, body, bearer = phoneKey) => fetch(origin + route, {
    method, headers: { Authorization: 'Bearer ' + bearer, 'Content-Type': typeof body === 'string' ? 'text/plain' : 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
  const rpc = async (route, method, body, session = '', inspect) => {
    const id = crypto.randomBytes(16).toString('hex'), url = root + '/' + id;
    const data = await seal(key, channel, id, 'request', { route, method, body, session, sentAt: Date.now() });
    assert.equal((await request(url, 'POST', { slots: 1 })).status, 200);
    assert.equal((await request(url + '/request/0', 'PUT', data)).status, 200);
    assert.equal((await request(url + '/request', 'POST', {})).status, 200);
    await desktop.tick();
    const slots = (await (await request(url, 'GET')).json()).slots;
    assert.ok(slots > 0, desktop.status);
    const pieces = [];
    for (let i = 0; i < slots; i++) pieces.push(await (await request(url + '/reply/' + i, 'GET')).text());
    if (inspect) await inspect(pieces.join(''), id);
    const result = await open(key, channel, id, 'reply', pieces.join(''));
    assert.equal((await request(url, 'DELETE')).status, 200);
    assert.equal(sql.prepare('SELECT count(*) AS n FROM ws_parts').get().n, 0);
    return result;
  };

  assert.equal((await request('/api/workspace-relay/owner/', 'GET')).status, 401);
  const prefix = '/api/workspace660/';
  const bootstrap = await rpc(prefix + 'bootstrap', 'GET');
  assert.equal(bootstrap.status, 200);
  assert.equal(JSON.parse(bootstrap.body.state)._public650, true);
  assert.deepEqual(JSON.parse(bootstrap.body.state).clients, []);
  const login = await rpc(prefix + 'login', 'POST', { userId: 'admin', pin: '654321' }, '', async (wire, id) => {
    assert.doesNotMatch(wire, /حساب عميل تجريبي|654321/);
    await assert.rejects(open(crypto.randomBytes(32).toString('hex'), channel, id, 'reply', wire));
    await assert.rejects(open(key, channel, id, 'request', wire));
  });
  assert.equal(login.status, 200);
  const view = JSON.parse(login.body.state);
  assert.equal(view.clients[0].name, 'حساب عميل تجريبي');
  view.orders.push({
    id: 'order', orderNo: '1001', clientId: 'client', clientName: view.clients[0].name,
    date: '2026-12-03', deliveryDate: '2026-12-03', status: 'قيد التنفيذ',
    total: 100, paid: 0, quantity: 1,
    lines: [{ kind: 'service', desc: 'طباعة', qty: 1, price: 100, amount: 100 }]
  });
  const operation = { clientVersion: version, operationId: crypto.randomUUID(), revision: login.body.revision, text: JSON.stringify(view) };
  const result = await rpc(prefix + 'save', 'POST', operation, login.body.token);
  assert.equal(result.status, 200);
  assert.equal(JSON.parse(store.load()).orders.length, 1);
  assert.equal((await rpc(prefix + 'save', 'POST', operation, login.body.token)).body.duplicate, true);
  const updated = JSON.parse(store.load());
  updated.items.push({ id: 'stock', name: 'مقاس مخزن', qty: 300 });
  updated.clients[0].name = 'تعديل كمبيوتر';
  store.save(JSON.stringify(updated), store.revision);
  const change = await rpc(prefix + 'poll', 'POST', { revision: result.body.revision }, login.body.token);
  assert.equal(change.body.changed, true);
  assert.equal(JSON.parse(change.body.state).items[0].name, 'مقاس مخزن');
  assert.equal(JSON.parse(change.body.state).clients[0].name, 'تعديل كمبيوتر');
  const conflict = await rpc(prefix + 'save', 'POST', { ...operation, operationId: crypto.randomUUID() }, login.body.token);
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.code, 'SYNC_CONFLICT');
  desktop.revoke();
  await desktop.tick();
  assert.equal((await request(root + '/' + crypto.randomBytes(16).toString('hex'), 'POST', { slots: 1 })).status, 401);
});
