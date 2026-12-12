'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const { promisify } = require('node:util');
const zlib = require('node:zlib');
const { atomic } = require('./atomic-file.cjs');

const zip = promisify(zlib.gzip);
const unzip = promisify(zlib.gunzip);
const maxBytes = 64 * 1024 * 1024;
const partSize = 512 * 1024;
const hash = text => crypto.createHash('sha256').update(text).digest('hex');
const random = size => crypto.randomBytes(size).toString('hex');
const API = '/api/workspace-relay/owner';
const aad = (channel, id, direction) => Buffer.from(`alhamd-workspace:1:${channel}:${id}:${direction}`);

async function seal(key, channel, id, direction, value) {
  const plain = Buffer.from(JSON.stringify(value));
  if (plain.length > maxBytes) throw Error('رسالة المزامنة أكبر من الحجم المدعوم.');
  const nonce = crypto.randomBytes(12);
  const aes = crypto.createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), nonce);
  aes.setAAD(aad(channel, id, direction));
  const data = Buffer.concat([aes.update(await zip(plain)), aes.final()]);
  return Buffer.concat([nonce, data, aes.getAuthTag()]).toString('base64url');
}

async function open(key, channel, id, direction, sealed) {
  const data = Buffer.from(sealed, 'base64url');
  if (data.length < 28) throw Error('رسالة المزامنة غير مكتملة.');
  const aes = crypto.createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), data.subarray(0, 12));
  aes.setAAD(aad(channel, id, direction));
  aes.setAuthTag(data.subarray(data.length - 16));
  const compressed = Buffer.concat([aes.update(data.subarray(12, -16)), aes.final()]);
  return JSON.parse((await unzip(compressed, { maxOutputLength: maxBytes })).toString());
}

async function fetchRelay(config, route, method = 'GET', value, plain = false) {
  const response = await fetch(config.origin + route, {
    method,
    headers: {
      Authorization: 'Bearer ' + config.key,
      ...(value === undefined ? {} : { 'Content-Type': typeof value === 'string' ? 'text/plain' : 'application/json' })
    },
    body: typeof value === 'string' ? value : JSON.stringify(value),
    redirect: 'error',
    signal: AbortSignal.timeout(8500)
  });
  if (plain && response.ok) return response.text();
  if (response.ok) return response.json();
  throw Object.assign(Error((await response.json().catch(() => null))?.error || 'خدمة مزامنة Cloudflare غير متاحة.'), { status: response.status });
}

async function workspaceResponse(lan, device, envelope) {
  const { route, method, body, session } = envelope;
  const accepted = method === 'GET' && (/^\/api\/workspace660\/(bootstrap|state)$/.test(route) ||
      /^\/api\/notifications660(?:\?since=[A-Za-z0-9%:_.+-]+)?$/.test(route)) ||
    method === 'POST' && /^\/api\/workspace660\/(login|poll|save|pin|receipt|logout|hash-pin|audit|excel|prune|attachment-read|attachment|customer-orders)$/.test(route);
  if (!accepted || typeof session !== 'string' || !/^[A-Za-z0-9_-]{0,64}$/.test(session)) {
    return { status: 400, body: { error: 'مسار المزامنة غير صالح.' } };
  }
  const host = 'alhamd-relay.internal';
  const request = Object.assign(Readable.from(method === 'POST' ? [Buffer.from(JSON.stringify(body ?? {}))] : []), {
    url: route, method,
    headers: { host, origin: 'https://' + host, authorization: 'Bearer ' + device.token, 'x-alhamd-session': session },
    socket: { encrypted: true, remoteAddress: '127.0.0.1' }
  });
  const response = { status: 500, body: { error: 'تعذر تنفيذ المزامنة.' } };
  await lan.route(request, {
    writeHead(status) { response.status = status; },
    end(buffer) { response.body = JSON.parse(buffer.toString()); }
  }, { remoteTLS: true, relay: true, allowedHosts: new Set([host]) });
  return response;
}

class CloudWorkspace {
  constructor({ dataDir, safeStorage, lan, credentials }) {
    this.file = path.join(dataDir, 'cloud-workspace.json');
    this.safeStorage = safeStorage;
    this.lan = lan;
    this.credentials = credentials;
    this.devices = fs.existsSync(this.file) ? JSON.parse(safeStorage.decryptString(fs.readFileSync(this.file))) : [];
    if (!Array.isArray(this.devices)) throw Error('ملف مزامنة الموبايل غير صالح.');
    this.busy = false;
    this.seen = new Map();
    this.lastReply = null;
    this.status = '';
    this.timer = setInterval(() => this.tick(), 3000);
    this.timer.unref();
  }

  close() { clearInterval(this.timer); }

  persist() {
    if (!this.safeStorage.isEncryptionAvailable()) throw Error('حماية مفاتيح الربط غير متاحة على الكمبيوتر.');
    atomic(this.file, this.safeStorage.encryptString(JSON.stringify(this.devices)));
  }

  async invite() {
    if (this.lan.deviceReadError610) throw Error('تعذر قراءة الأجهزة الحالية.');
    if (this.lan.devices.length >= 64) throw Error('الحد الأقصى 64 جهازًا. ألغِ اعتماد جهاز قديم.');
    const config = this.credentials();
    if (!config) throw Error('اربط برنامج الكمبيوتر ببوابة Cloudflare من «طلبات العملاء» أولًا.');
    const server = await fetchRelay(config, '/api/admin/ping');
    if (server.workspaceRelay !== 1) throw Error('حدّث كود البوابة باستخدام ملف تحديث Cloudflare داخل الحزمة.');
    const device = {
      origin: config.origin, channel: random(16), phoneKey: random(32), key: random(32),
      token: crypto.randomBytes(32).toString('base64url'), inviteUntil: Date.now() + 600000
    };
    await fetchRelay(config, API + '/', 'POST', { channel: device.channel, tokenHash: hash(device.phoneKey) });
    const entry = {
      hash: hash(device.token), name: 'هاتف Android عبر الإنترنت', scope: 'viewer-full',
      transport650: 'relay', pairedAt: new Date().toISOString()
    };
    this.devices.push(device);
    this.lan.devices.push(entry);
    try {
      this.lan.saveDevices();
      this.persist();
    } catch (error) {
      this.devices = this.devices.filter(d => d !== device);
      this.lan.devices = this.lan.devices.filter(d => d !== entry);
      try { this.lan.saveDevices(); } catch {}
      await fetchRelay(config, API + '/' + device.channel, 'DELETE').catch(() => {});
      throw error;
    }
    return 'ALHAMD8:' + Buffer.from(JSON.stringify({
      origin: device.origin, channel: device.channel, phoneKey: device.phoneKey, key: device.key,
      deviceToken: device.token, serverId: this.lan.serverId, expiresAt: device.inviteUntil, cloud: true
    })).toString('base64url');
  }

  revoke() {
    const hashes = new Set(this.devices.map(d => hash(d.token)));
    this.lan.devices = this.lan.devices.filter(d => !hashes.has(d.hash));
    this.lan.saveDevices();
    for (const device of this.devices) device.revoked = true;
    if (this.devices.length) this.persist();
  }

  active(device) {
    return !device.revoked && (!device.inviteUntil || device.inviteUntil > Date.now()) &&
      this.lan.devices.some(d => d.hash === hash(device.token) && d.scope === 'viewer-full' && d.transport650 === 'relay');
  }

  async tick() {
    if (this.busy || !this.devices.length) return;
    this.busy = true;
    try {
      const config = this.credentials();
      if (!config) return;
      const devices = this.devices.filter(d => d.origin === config.origin);
      for (const device of devices) {
        if (this.active(device)) continue;
        await fetchRelay(config, API + '/' + device.channel, 'DELETE');
        this.devices = this.devices.filter(d => d !== device);
        this.lan.devices = this.lan.devices.filter(d => d.hash !== hash(device.token));
        this.lan.saveDevices();
        this.persist();
      }
      if (!devices.some(d => this.active(d))) return;
      const { pending } = await fetchRelay(config, API + '/');
      if (!pending) return;
      const { channel, id, slots } = pending;
      if (!/^[a-f0-9]{32}$/.test(channel) || !/^[a-f0-9]{32}$/.test(id) ||
          !Number.isInteger(slots) || slots < 1 || slots > 192) throw Error('رسالة المزامنة غير صالحة.');
      const endpoint = API + '/' + channel + '/' + id;
      const device = devices.find(d => d.channel === channel && this.active(d));
      if (!device) {
        await fetchRelay(config, endpoint, 'DELETE');
        return;
      }
      for (const [key, until] of this.seen) if (until < Date.now()) this.seen.delete(key);
      if (this.lastReply?.id !== id || this.lastReply?.channel !== channel) {
        if (this.seen.has(channel + id)) {
          await fetchRelay(config, endpoint, 'DELETE');
          return;
        }
        let envelope;
        try {
          const chunks = [];
          for (let i = 0; i < slots; i++) {
            const chunk = await fetchRelay(config, endpoint + '/request/' + i, 'GET', undefined, true);
            if (!chunk.length || chunk.length > partSize || !/^[A-Za-z0-9_-]+$/.test(chunk)) throw Error('رسالة غير صالحة.');
            chunks.push(chunk);
          }
          envelope = await open(device.key, channel, id, 'request', chunks.join(''));
          if (!this.active(device) || !Number.isFinite(envelope.sentAt) ||
              Math.abs(Date.now() - envelope.sentAt) > 120000) throw Error('انتهت مهلة الرسالة.');
        } catch (error) {
          if (error.status >= 500 || error.name === 'TimeoutError' || error instanceof TypeError) throw error;
          await fetchRelay(config, endpoint, 'DELETE');
          return;
        }
        const response = await workspaceResponse(this.lan, device, envelope);
        if (device.inviteUntil && envelope.route === '/api/workspace660/bootstrap' && response.status === 200) {
          device.inviteUntil = 0;
          this.persist();
        }
        this.seen.set(channel + id, Date.now() + 240000);
        let sealed;
        try { sealed = await seal(device.key, channel, id, 'reply', response); }
        catch { sealed = await seal(device.key, channel, id, 'reply', { status: 413, body: { error: 'حجم الرد يتجاوز الحد المدعوم للمزامنة.' } }); }
        this.lastReply = { channel, id, sealed };
      }
      const { sealed } = this.lastReply;
      const count = Math.ceil(sealed.length / partSize);
      for (let i = 0; i < count; i++) {
        await fetchRelay(config, endpoint + '/reply/' + i, 'PUT', sealed.slice(i * partSize, (i + 1) * partSize));
      }
      await fetchRelay(config, endpoint + '/reply', 'POST', { slots: count });
      this.lastReply = null;
      this.status = '';
    } catch (error) {
      this.status = error.message;
    } finally {
      this.busy = false;
    }
  }
}
module.exports = { CloudWorkspace, seal, open };
