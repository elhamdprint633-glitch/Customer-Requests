'use strict';
const https = require('node:https'),
  fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto'),
  net = require('node:net');
const { identity } = require('./direct-mobile-identity412.cjs');
const Tail = require('./tailscale-mobile413.cjs');
function parseEndpoint(input, port = 47822) {
  let u;
  try {
    u = new URL(
      String(input).trim().startsWith('https://')
        ? String(input).trim()
        : 'https://' + String(input).trim()
    );
  } catch {
    throw Error('أدخل عنوان IP العام الصحيح للكمبيوتر');
  }
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (
    u.protocol !== 'https:' ||
    net.isIP(host) !== 4 ||
    host.startsWith('0.') ||
    host.startsWith('127.') ||
    Number(host.split('.')[0]) >= 224 ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    !['', '/'].includes(u.pathname)
  )
    throw Error('استخدم عنوان IPv4 حرفيًا بدون اسم موقع أو مسار، مثل https://عنوان-IP:47822');
  const p = Number(u.port || (/:443\/?$/.test(String(input).trim()) ? 443 : port));
  if (!Number.isInteger(p) || p < 1 || p > 65535) throw Error('منفذ الاتصال الخارجي من 1 إلى 65535');
  return { host, port: p, origin: 'https://' + host + ':' + p };
}
class DirectMobile412 {
  constructor({ dataDir, lan, safeStorage, port = 47822 }) {
    this.dataDir = dataDir;
    this.lan = lan;
    this.safeStorage = safeStorage;
    this.port = port;
    this.server = null;
    this.pair = { code: '', until: 0 };
    this.file = path.join(dataDir, 'direct-mobile412.json');
    try {
      this.config = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch {
      this.config = { endpoint: '', autoStart: false };
    }
    this.identity = null;
    this.attempts = new Map();
  }
  persist() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.config), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }
  rotate() {
    this.pair = {
      code: crypto.randomBytes(12).toString('hex').toUpperCase(),
      until: Date.now() + 10 * 60000
    };
  }
  info(includeCode = false) {
    if (includeCode && this.server?.listening && this.pair.until <= Date.now()) this.rotate();
    return {
      enabled: !!this.server?.listening,
      port: this.port,
      endpoint: this.config.endpoint || '',
      autoStart: !!this.config.autoStart,
      fingerprint: this.identity?.fingerprint || '',
      pairCode: includeCode ? this.pair.code : '',
      pairExpiresAt: includeCode ? this.pair.until : 0,
      serverId: this.lan.serverId,
      mode: this.config.mode || 'direct',
      requiresPublicIP: this.config.mode !== 'tailscale'
    };
  }
  async start(input, autoStart = false, mode = 'direct') {
    if (!['direct', 'tailscale'].includes(mode)) throw Error('نوع اتصال غير صالح');
    const endpoint = parseEndpoint(input, this.port);
    if (mode === 'tailscale' && !Tail.isTailscaleIP(endpoint.host))
      throw Error('استخدم IP الكمبيوتر من Tailscale في النطاق 100.64 إلى 100.127');
    if (this.server?.listening) {
      if (this.config.endpoint !== endpoint.origin || (this.config.mode || 'direct') !== mode)
        throw Error('أوقف الربط المباشر أولًا لتغيير عنوان الاتصال');
      this.config.autoStart = !!autoStart;
      this.persist();
      this.rotate();
      return this.info(true);
    }
    this.identity = identity(this.dataDir, this.safeStorage);
    this.config = { ...this.config, endpoint: endpoint.origin, autoStart: !!autoStart, mode };
    this.rotate();
    this.server = https.createServer(
      { key: this.identity.key, cert: this.identity.cert, minVersion: 'TLSv1.2', requestCert: false },
      (req, res) => {
        const now = Date.now(),
          ip = req.socket.remoteAddress || '';
        if (this.config.mode === 'tailscale' && !Tail.allowsPeer(ip)) {
          this.lan.json(res, 403, { error: 'الاتصال متاح عبر Tailscale أو الشبكة المحلية فقط' });
          return;
        }
        const key = ip + ':' + Math.floor(now / 60000),
          n = this.attempts.get(key) || 0;
        if (n >= 160) {
          this.lan.json(res, 429, { error: 'طلبات كثيرة. انتظر قليلًا.' });
          return;
        }
        if (this.attempts.size > 2000) this.attempts.clear();
        this.attempts.set(key, n + 1);
        const allowed = new Set(['/api/viewer-info', '/api/viewer-state', '/api/pair', '/health']);
        let url;
        try {
          url = new URL(req.url, 'https://direct.local');
        } catch {
          this.lan.json(res, 400, { error: 'مسار غير صحيح' });
          return;
        }
        if (
          !allowed.has(url.pathname) &&
          !url.pathname.startsWith('/api/workspace660/') &&
          url.pathname !== '/api/notifications660'
        ) {
          this.lan.json(res, 403, {
            error: 'الربط المباشر مخصص لتطبيق العرض فقط؛ ملفات البرنامج وقاعدة البيانات غير متاحة.'
          });
          return;
        }
        this.lan.route(req, res, {
          remoteTLS: true,
          localTLS: require('./lan-sync-server.cjs').isPrivateAddress(ip),
          internalPort: this.port,
          allowedHosts: new Set([
            new URL(this.config.endpoint).host.toLowerCase(),
            ...require('./lan-sync-server.cjs')
              .getLanAddresses()
              .map((ip) => ip + ':' + this.port)
          ]),
          pair: this.pair,
          consume: () => {
            this.pair = { code: '', until: 0 };
          }
        });
      }
    );
    this.server.maxConnections = 40;
    this.server.headersTimeout = 5000;
    this.server.requestTimeout = 60000;
    this.server.keepAliveTimeout = 3000;
    this.server.on('tlsClientError', () => {});
    try {
      await new Promise((resolve, reject) => {
        this.server.once('error', reject);
        this.server.listen(this.port, '0.0.0.0', resolve);
      });
      this.port = this.server.address().port;
      this.persist();
      return this.info(true);
    } catch (e) {
      this.server?.close();
      this.server = null;
      throw Error(
        e.code === 'EADDRINUSE'
          ? 'منفذ الربط المباشر مستخدم؛ أغلق النسخة الأخرى من البرنامج.'
          : e.message
      );
    }
  }
  close(disableAuto = true) {
    this.server?.closeAllConnections?.();
    this.server?.close();
    this.server = null;
    this.pair = { code: '', until: 0 };
    if (disableAuto) {
      this.config.autoStart = false;
      this.persist();
    }
    return this.info(false);
  }
}
module.exports = { DirectMobile412, parseEndpoint };
