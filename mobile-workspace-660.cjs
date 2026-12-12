'use strict';
const crypto = require('node:crypto'),
  fs = require('node:fs'),
  path = require('node:path');
const Renderer = require('./renderer-state-650.cjs'),
  Perm = require('./server-permissions-166.cjs'),
  Commit = require('./commit-660.cjs'),
  MobileStore = require('./mobile-store-660.cjs');
const digest = (x) =>
    crypto
      .createHash('sha256')
      .update(Buffer.isBuffer(x) ? x : String(x))
      .digest('hex'),
  clone = (x) => JSON.parse(JSON.stringify(x));
class MobileWorkspace660 {
  constructor(lan) {
    this.lan = lan;
    this.sessions = new Map();
    this.attempts = new Map();
  }
  snapshot(actor) {
    const state = JSON.parse(this.lan.store.load() || 'null');
    if (!state)
      throw Object.assign(Error('شغّل الكمبيوتر وسجّل الدخول لأول مرة قبل ربط الهاتف'), { status: 409 });
    if (actor) {
      state.currentUser = actor.userId;
      state.isLocked = false;
    }
    const projected = Renderer.project(state, !!actor, actor?state.users.find(u=>String(u.id)===String(actor.userId)):undefined);
    return {
      state: projected,
      revision: this.lan.store.revision,
      serverId: this.lan.serverId,
      version: require('../package.json').version,
      ledgerSafety: 1
    };
  }
  actor(req, device) {
    if (Array.isArray(this.lan.devices)) {
      const paired = this.lan.devices.find((d) => d.hash === device.hash);
      if (!paired)
        throw Object.assign(Error('أُلغي اعتماد الهاتف'), { status: 401, code: 'DEVICE_REVOKED' });
      if (paired.scope !== 'viewer-full')
        throw Object.assign(Error('صلاحية الهاتف لا تسمح بمساحة العمل'), { status: 403 });
    }
    const token = String(req.headers['x-alhamd-session'] || ''),
      tokenDigest = digest(token),
      a = this.sessions.get(tokenDigest);
    if (!a || a.device !== device.hash || a.until < Date.now() || a.created + 12 * 3600000 < Date.now())
      throw Object.assign(Error('سجّل الدخول من الهاتف باستخدام PIN المستخدم'), {
        status: 401,
        code: 'SESSION_EXPIRED'
      });
    const u = this.lan.store.readRecord('users', a.userId);
    if (!u || digest(u.pin) !== a.binding) {
      this.sessions.delete(tokenDigest);
      throw Object.assign(Error('تغيّر حساب المستخدم؛ أدخل PIN من جديد'), {
        status: 401,
        code: 'SESSION_EXPIRED'
      });
    }
    a.until = Date.now() + 30 * 60000;
    return { actor: a, user: u, tokenDigest };
  }
  login(device, input) {
    const now = Date.now(),
      key = device.hash,
      rate = this.attempts.get(key) || { count: 0, until: 0 };
    if (rate.until > now) throw Object.assign(Error('محاولات دخول كثيرة؛ انتظر دقيقة'), { status: 429 });
    if (!/^[0-9٠-٩۰-۹]{4,8}$/.test(String(input.pin || '')))
      throw Object.assign(Error('PIN من 4 إلى 8 أرقام'), { status: 400 });
    const check = this.lan.verifyPin(input.userId, String(input.pin || ''), false);
    if (!check?.ok) {
      rate.count++;
      if (rate.count >= 8) rate.until = now + 60000;
      this.attempts.set(key, rate);
      throw Object.assign(Error('PIN غير صحيح أو الحساب موقوف مؤقتًا'), {
        status: 401,
        lockedMs: check?.lockedMs || 0
      });
    }
    this.attempts.delete(key);
    const user = this.lan.store.readRecord('users', check.userId);
    if (!user) throw Object.assign(Error('الحساب غير موجود'), { status: 401 });
    if (this.sessions.size >= 256)
      for (const [k, a] of this.sessions) if (a.until < now) this.sessions.delete(k);
    if (this.sessions.size >= 256)
      throw Object.assign(Error('جلسات كثيرة؛ أغلق جلسة قديمة وأعد المحاولة'), { status: 429 });
    const token = crypto.randomBytes(32).toString('base64url'),
      actor = {
        userId: String(user.id),
        device: device.hash,
        binding: digest(user.pin),
        until: now + 30 * 60000,
        created: now,
        adminUntil: user.role === 'admin' ? now + 120000 : 0,
        pinHashes700: new Set(),
        uploads: new Set()
      };
    this.sessions.set(digest(token), actor);
    return { ...check, token, ...this.snapshot(actor) };
  }
  save(device, actor, user, prior, input) {
    if (
      typeof input.text !== 'string' ||
      !Number.isSafeInteger(input.revision) ||
      !/^[a-f0-9-]{36}$/i.test(input.operationId || '')
    )
      throw Object.assign(Error('بيانات اعتماد الحفظ غير صالحة'), { status: 400 });
    const key = digest(device.hash + ':' + input.operationId),
      hash = digest(input.text),
      old = MobileStore.receipt(this.lan.store, key);
    if (old) {
      if (old.digest !== hash || old.actor !== actor.userId)
        throw Object.assign(Error('رقم العملية مستخدم لبيانات مختلفة'), {
          status: 409,
          code: 'IDEMPOTENCY_CONFLICT'
        });
      if (old.status === 'cancelled')
        throw Object.assign(Error('أُلغي طلب الحفظ غير المكتمل. راجع المسودة واحفظها من جديد.'), {
          status: 409,
          code: 'OPERATION_CANCELLED'
        });
      return { ok: true, duplicate: true, ...this.snapshot(actor) };
    }
    if (input.clientVersion !== require('../package.json').version)
      throw Object.assign(Error('حدّث تطبيق الهاتف والكمبيوتر لنفس الإصدار قبل التسجيل؛ مسودتك محفوظة'), {
        status: 409,
        code: 'UPGRADE_REQUIRED'
      });
    if (input.revision !== this.lan.store.revision)
      throw Object.assign(
        Error('تغيرت البيانات على الكمبيوتر أو هاتف آخر. حدّث البيانات وراجع المسودة قبل إعادة الحفظ.'),
        { status: 409, code: 'SYNC_CONFLICT' }
      );
    const next = JSON.parse(input.text);
    if (next._public650) throw Object.assign(Error('سجّل الدخول قبل الحفظ'), { status: 403 });
    const locked = !!next.isLocked;
    try { Renderer.restoreHidden(prior,next,user); } catch(error) { error.status=403; throw error; }
    for (const u of next.users || []) {
      const old = prior.users?.find((v) => v.id === u.id);
      if (old && (u.pin === '$native650$' || u.pin === old.pin)) {
        if (old.pinLength === undefined && u.pinLength === 4) delete u.pinLength;
        if (old.pinDefault === undefined && u.pinDefault === false) delete u.pinDefault;
      }
    }
    const usersChanged700 =
      JSON.stringify(prior.users?.map((u) => ({ ...u, pin: '$native650$' }))) !==
        JSON.stringify(next.users) ||
      next.users?.some(
        (u) => u.pin !== '$native650$' && u.pin !== prior.users?.find((v) => v.id === u.id)?.pin
      );
    let allowUsers700 = false;
    if (usersChanged700) {
      if (user.role !== 'admin' || actor.adminUntil < Date.now())
        throw Object.assign(Error('أكد PIN المدير قبل تعديل حسابات المستخدمين'), {
          status: 403,
          code: 'ADMIN_REQUIRED'
        });
      for (const u of next.users || [])
        if (
          u.pin !== '$native650$' &&
          u.pin !== prior.users?.find((v) => v.id === u.id)?.pin &&
          !actor.pinHashes700?.has(u.pin)
        )
          throw Object.assign(Error('PIN المستخدم الجديد لم يصدر من مسار الحماية'), { status: 403 });
      allowUsers700 = true;
    }
    try {
      Commit.validate(prior, next, user, { dataDir: this.lan.dataDir, remote: true, allowUsers700 });
    } catch (e) {
      e.status = 403;
      throw e;
    }
    const deletion =
      ['orders', 'purchases', 'treasury', 'services', 'clients', 'suppliers', 'items', 'quotes'].some(
        (k) => (prior[k] || []).some((r) => !(next[k] || []).some((n) => n.id === r.id))
      ) ||
      (next.salesReturns640 || []).length > (prior.salesReturns640 || []).length ||
      (next.corrections650 || []).length > (prior.corrections650 || []).length;
    if (deletion && actor.adminUntil < Date.now())
      throw Object.assign(Error('أكد PIN المدير قبل الحذف أو اعتماد إشعار مالي'), { status: 403 });
    for (const k of ['currentUser', 'isLocked', 'autoBackupConfig']) {
      if (prior[k] === undefined) delete next[k];
      else next[k] = clone(prior[k]);
    }
    let revision;
    try {
      revision = this.lan.store.save(JSON.stringify(next), input.revision, {
        auditDeletion: true,
        priorState: JSON.stringify(prior),
        auditActor660: user.id,
        mobileReceipt660: { key, digest: hash, actor: actor.userId }
      });
    } catch (e) {
      e.status = e.code === 'SYNC_CONFLICT' ? 409 : 422;
      throw e;
    }
    this.lan.onCommit?.({ state: this.lan.store.load(), revision });
    const result = { ok: true, ...this.snapshot(actor) };
    if (locked) {
      for (const [k, a] of this.sessions) if (a === actor) this.sessions.delete(k);
    }
    return result;
  }
  async handle(req, res, url, device, policy) {
    const lan = this.lan;
    if (device.scope !== 'viewer-full')
      throw Object.assign(Error('هذا الربط لا يسمح بالدخول لمساحة العمل الكاملة'), { status: 403 });
    if (!req.socket.encrypted || !policy.remoteTLS)
      throw Object.assign(
        Error('تسجيل العمليات يحتاج الربط المشفر HTTPS وبصمة الكمبيوتر. يظل العرض المحلي متاحًا.'),
        { status: 426, code: 'TLS_REQUIRED' }
      );
    const name = url.pathname.slice('/api/workspace660/'.length);
    if (req.method === 'GET' && name === 'bootstrap') {
      lan.json(res, 200, this.snapshot(null));
      return;
    }
    if (req.method === 'POST' && name === 'login') {
      const input = await lan.body(req, 16 * 1024);
      lan.json(res, 200, this.login(device, input));
      return;
    }
    const { actor, user, tokenDigest } = this.actor(req, device);
    const input = req.method === 'POST' ? await lan.body(req, 32 * 1024 * 1024) : {};
    if (req.method === 'POST') {
      if (
        Array.isArray(lan.devices) &&
        !lan.devices.some((d) => d.hash === device.hash && d.scope === 'viewer-full')
      )
        throw Object.assign(Error('أُلغي اعتماد الهاتف'), { status: 401, code: 'DEVICE_REVOKED' });
      if (this.sessions.get(tokenDigest) !== actor)
        throw Object.assign(Error('سجّل الدخول من الهاتف باستخدام PIN المستخدم'), {
          status: 401,
          code: 'SESSION_EXPIRED'
        });
    }
    if (req.method === 'GET' && name === 'state') {
      lan.json(res, 200, this.snapshot(actor));
      return;
    }
    if (req.method === 'POST' && name === 'customer-orders') {
      if(user.role!=='admin'||typeof lan.customerOrders!=='function')throw Object.assign(Error('إدارة طلبات العملاء متاحة للمدير فقط.'),{status:403});
      lan.json(res,200,{value:await lan.customerOrders(input.action,input.payload,user)});
      return;
    }
    if (req.method === 'POST' && name === 'poll') {
      lan.json(
        res,
        200,
        input.revision === lan.store.revision
          ? { changed: false, revision: lan.store.revision }
          : { changed: true, ...this.snapshot(actor) }
      );
      return;
    }
    if (req.method === 'POST' && name === 'save') {
      const state = JSON.parse(lan.store.load() || '{}');
      lan.json(res, 200, this.save(device, actor, user, state, input));
      return;
    }
    if (req.method === 'POST' && name === 'pin') {
      const result = lan.verifyPin(input.userId, String(input.pin || ''), !!input.adminOnly);
      if (result.ok && input.adminOnly) actor.adminUntil = Date.now() + 120000;
      lan.json(res, 200, result);
      return;
    }
    if (req.method === 'POST' && name === 'receipt') {
      if (!/^[a-f0-9-]{36}$/i.test(input.operationId || ''))
        throw Object.assign(Error('رقم غير صالح'), { status: 400 });
      const key = digest(device.hash + ':' + input.operationId);
      let saved = MobileStore.receipt(lan.store, key);
      if (input.cancelIfMissing && !saved) {
        if (!/^[a-f0-9]{64}$/.test(input.digest || ''))
          throw Object.assign(Error('بصمة العملية غير صالحة'), { status: 400 });
        saved = MobileStore.cancel(lan.store, key, input.digest, actor.userId);
      }
      if (saved && saved.actor !== actor.userId)
        throw Object.assign(Error('العملية تخص مستخدمًا آخر'), { status: 403 });
      lan.json(res, 200, {
        ok: true,
        committed: !!saved && saved.status !== 'cancelled',
        cancelled: saved?.status === 'cancelled',
        ...this.snapshot(actor)
      });
      return;
    }
    if (req.method === 'POST' && name === 'logout') {
      for (const [k, a] of this.sessions) if (a === actor) this.sessions.delete(k);
      lan.json(res, 200, { ok: true });
      return;
    }
    if (req.method === 'POST' && name === 'hash-pin') {
      if (user.role !== 'admin' || actor.adminUntil < Date.now())
        throw Object.assign(Error('أكد PIN المدير لتعديل المستخدمين'), {
          status: 403,
          code: 'ADMIN_REQUIRED'
        });
      if (actor.pinHashes700.size >= 24)
        throw Object.assign(Error('أعد تسجيل الدخول لإصدار PIN إضافي'), { status: 429 });
      const hash = require('./security-152.cjs').pinHash(input.pin);
      actor.pinHashes700.add(hash);
      lan.json(res, 200, { hash });
      return;
    }
    if (req.method === 'POST' && name === 'audit') {
      if (!Perm.can(user, 'audit_view'))
        throw Object.assign(Error('ليست لديك صلاحية السجل'), { status: 403 });
      lan.json(res, 200, lan.store.audit650(input));
      return;
    }
    if (req.method === 'POST' && name === 'excel') {
      if (!Perm.can(user, 'export'))
        throw Object.assign(Error('ليست لديك صلاحية التصدير'), { status: 403 });
      const bytes = await new Promise((resolve, reject) => {
        const w = new (require('node:worker_threads').Worker)(require.resolve('./xlsx-worker.cjs'), {
          workerData: input
        });
        w.once('message', (v) => resolve(Buffer.from(v)));
        w.once('error', reject);
      });
      if (bytes.length > 24 * 1024 * 1024)
        throw Object.assign(Error('التقرير كبير؛ صدّره من الكمبيوتر'), { status: 413 });
      lan.json(res, 200, { base64: bytes.toString('base64') });
      return;
    }
    if (req.method === 'POST' && name === 'prune') {
      const state = JSON.parse(lan.store.load() || '{}');
      const files = Array.isArray(input.files) ? input.files.slice(0, 24) : [],
        references = new Set();
      function walk(x) {
        if (!x || typeof x !== 'object') return;
        if (typeof x.file === 'string') references.add(x.file);
        for (const v of Object.values(x)) if (v && typeof v === 'object') walk(v);
      }
      walk(state);
      for (const file of files)
        if (
          typeof file === 'string' &&
          /^[a-f0-9-]{36}\.(pdf|png|jpg|jpeg|webp)$/.test(file) &&
          actor.uploads.has(file) &&
          !references.has(file)
        ) {
          fs.rmSync(path.join(lan.dataDir, 'OrderAttachments', file), { force: true });
          actor.uploads.delete(file);
        }
      lan.json(res, 200, { ok: true });
      return;
    }
    if (req.method === 'POST' && name === 'attachment-read') {
      if (
        !Perm.can(user, 'record_view') &&
        !Perm.can(user, 'inv_print') &&
        !Perm.can(user, 'inv_edit') &&
        !Perm.can(user, 'ops_manage') &&
        !Perm.can(user, 'proof_approve')
      )
        throw Object.assign(Error('ليست لديك صلاحية عرض المرفقات'), { status: 403 });
      const file = String(input.file || '');
      if (!/^[a-f0-9-]{36}\.(pdf|png|jpg|jpeg|webp)$/.test(file))
        throw Object.assign(Error('ملف غير مسموح'), { status: 400 });
      const dir = path.resolve(lan.dataDir, 'OrderAttachments'),
        p = path.resolve(dir, file);
      if (!p.startsWith(dir + path.sep)) throw Object.assign(Error('ملف غير مسموح'), { status: 400 });
      if (!fs.existsSync(p)) throw Object.assign(Error('المرفق غير موجود'), { status: 404 });
      const stat = fs.statSync(p);
      if (!stat.isFile()) throw Object.assign(Error('المرفق غير موجود'), { status: 404 });
      if (stat.size > 12 * 1024 * 1024)
        throw Object.assign(Error('المرفق كبير للفتح من الهاتف'), { status: 413 });
      lan.json(res, 200, { file, base64: fs.readFileSync(p).toString('base64') });
      return;
    }
    if (req.method === 'POST' && name === 'attachment') {
      if (
        !Perm.can(user, 'ops_manage') &&
        !Perm.can(user, 'proof_approve') &&
        !Perm.can(user, 'inv_create') &&
        !Perm.can(user, 'inv_edit')
      )
        throw Object.assign(Error('ليست لديك صلاحية المرفقات'), { status: 403 });
      const name = String(input.name || 'ملف')
          .replace(/[\x00-\x1f/\\]/g, '_')
          .slice(0, 180),
        bytes = Buffer.from(String(input.base64 || ''), 'base64');
      if (!bytes.length || bytes.length > 12 * 1024 * 1024)
        throw Object.assign(Error('المرفق من 1 بايت إلى 12 ميبيبايت'), { status: 400 });
      const ext = path.extname(name).slice(1).toLowerCase();
      if (!['png', 'jpg', 'jpeg', 'webp', 'pdf'].includes(ext))
        throw Object.assign(Error('استخدم صورة أو PDF للمرفق'), { status: 400 });
      const good =
        ext === 'pdf'
          ? bytes.subarray(0, 5).toString() === '%PDF-'
          : ext === 'png'
            ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
            : ['jpg', 'jpeg'].includes(ext)
              ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
              : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
      if (!good) throw Object.assign(Error('امتداد المرفق لا يطابق محتواه'), { status: 400 });
      const id = crypto.randomUUID(),
        file = id + '.' + ext,
        dir = path.join(lan.dataDir, 'OrderAttachments');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, file), bytes, { flag: 'wx', mode: 0o600 });
      actor.uploads.add(file);
      lan.json(res, 200, {
        id,
        addedAt: new Date().toISOString(),
        kind: 'invoice-evidence',
        name,
        file,
        size: bytes.length,
        sha256: digest(bytes),
        type: ext === 'pdf' ? 'application/pdf' : 'image/' + (ext === 'jpg' ? 'jpeg' : ext)
      });
      return;
    }
    throw Object.assign(Error('هذه الوظيفة متاحة على الكمبيوتر؛ لم تتغير البيانات'), { status: 404 });
  }
}
module.exports = { MobileWorkspace660, digest };
