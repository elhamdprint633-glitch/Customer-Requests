// The relay accepts sealed messages. Only paired endpoints hold the encryption key.
const partSize = 512 * 1024;
const maxParts = 192;
const hex = (value, length) => typeof value === 'string' && value.length === length && /^[a-f0-9]+$/.test(value);

export async function workspaceRelay(request, env, route, { authorized, payload, digest, json, fail }) {
  const db = env.DB;
  const [, role, channel, id, kind, index] = route.slice('/api/workspace-relay'.length).split('/');
  const method = request.method;
  const owner = role === 'owner';
  if (!owner && role !== 'phone') fail('مسار المزامنة غير موجود.', 404);
  if (owner) await authorized(request, env.ALHAMD_ADMIN_KEY);

  if (owner && !channel && method === 'POST') {
    const input = await payload(request, 4096);
    if (!hex(input.channel, 32) || !hex(input.tokenHash, 64)) fail('اعتماد المزامنة غير صالح.');
    await db.prepare('CREATE TABLE IF NOT EXISTS ws_channels (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL)').run();
    await db.prepare(`CREATE TABLE IF NOT EXISTS ws_jobs (
      channel TEXT PRIMARY KEY REFERENCES ws_channels(id) ON DELETE CASCADE, id TEXT NOT NULL,
      expires INTEGER NOT NULL, slots INTEGER NOT NULL, request_ready INTEGER NOT NULL DEFAULT 0, replies INTEGER NOT NULL DEFAULT 0,
      UNIQUE(channel,id))`).run();
    await db.prepare(`CREATE TABLE IF NOT EXISTS ws_parts (
      channel TEXT NOT NULL, id TEXT NOT NULL, direction TEXT NOT NULL, part INTEGER NOT NULL, data TEXT NOT NULL,
      PRIMARY KEY(channel,id,direction,part), FOREIGN KEY(channel,id) REFERENCES ws_jobs(channel,id) ON DELETE CASCADE)`).run();
    const added = await db.prepare(`INSERT INTO ws_channels(id, token_hash)
      SELECT ?, ? WHERE (SELECT count(*) FROM ws_channels)<64
      ON CONFLICT(id) DO NOTHING RETURNING id`).bind(input.channel, input.tokenHash).first();
    if (!added) fail('تعذر إضافة اتصال جديد. راجع الأجهزة المعتمدة.', 409);
    return json({ ok: true });
  }

  const now = Date.now();
  if (owner && !channel && method === 'GET') {
    const pending = await db.prepare(`SELECT channel,id,slots FROM ws_jobs
      WHERE request_ready=1 AND replies=0 AND expires>? ORDER BY expires LIMIT 1`).bind(now).first();
    return json({ pending });
  }

  if (!hex(channel, 32)) fail('مسار المزامنة غير موجود.', 404);
  if (owner && !id && method === 'DELETE') {
    await db.prepare('DELETE FROM ws_channels WHERE id=?').bind(channel).run();
    return json({ ok: true });
  }
  if (!owner) {
    const token = (request.headers.get('Authorization') || '').match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    if (!token) fail('اعتماد الهاتف غير صالح.', 401);
    const device = await db.prepare('SELECT token_hash FROM ws_channels WHERE id=?').bind(channel).first();
    if (!device || await digest(token) !== device.token_hash) fail('اتصال الهاتف غير معتمد.', 401);
  }

  if (!hex(id, 32)) fail('مسار المزامنة غير موجود.', 404);
  const find = () => db.prepare('SELECT * FROM ws_jobs WHERE channel=? AND id=? AND expires>?').bind(channel,id,now).first();

  if (!kind && method === 'POST' && !owner) {
    const { slots } = await payload(request, 4096);
    if (!Number.isInteger(slots) || slots < 1 || slots > maxParts) fail('حجم المزامنة غير مدعوم.', 413);
    await db.prepare('DELETE FROM ws_jobs WHERE channel=? AND expires<=?').bind(channel,now).run();
    const job = await db.prepare(`INSERT INTO ws_jobs(channel,id,expires,slots) VALUES (?,?,?,?)
      ON CONFLICT(channel) DO NOTHING RETURNING id`).bind(channel,id,now+120000,slots).first();
    if (!job) fail('توجد مزامنة قيد التنفيذ. أعد المحاولة.', 409);
    return json({ ok: true });
  }
  if (!kind && method === 'DELETE') {
    await db.prepare('DELETE FROM ws_jobs WHERE channel=? AND id=?').bind(channel,id).run();
    return json({ ok: true });
  }

  const job = await find();
  if (!job) fail('انتهت مهلة اتصال المزامنة.', 408);
  if (!kind && method === 'GET' && !owner) return json({ slots: job.replies });
  if (!['request', 'reply'].includes(kind)) fail('مسار المزامنة غير موجود.', 404);
  const requestPart = kind === 'request';
  const writing = owner !== requestPart;

  if (index === undefined && writing && method === 'POST') {
    const slots = requestPart ? job.slots : (await payload(request,4096)).slots;
    if (!Number.isInteger(slots) || slots < 1 || slots > maxParts) fail('حجم المزامنة غير مدعوم.', 413);
    const count = await db.prepare('SELECT count(*) AS n, max(part) AS last FROM ws_parts WHERE channel=? AND id=? AND direction=?').bind(channel,id,kind).first();
    if (count.n !== slots || count.last !== slots-1) fail('رسالة المزامنة غير مكتملة.', 409);
    const sql = requestPart ? 'UPDATE ws_jobs SET request_ready=1 WHERE channel=? AND id=?'
      : 'UPDATE ws_jobs SET replies=? WHERE channel=? AND id=? AND request_ready=1';
    await db.prepare(sql).bind(...(requestPart ? [channel,id] : [slots,channel,id])).run();
    return json({ ok: true });
  }

  if (typeof index !== 'string' || !/^\d{1,3}$/.test(index)) fail('جزء الرسالة غير صالح.');
  const part = Number(index);
  if (part >= (requestPart ? job.slots : maxParts)) fail('جزء الرسالة غير صالح.');
  if (writing && method === 'PUT') {
    if (requestPart ? job.request_ready : (job.replies || !job.request_ready)) fail('رسالة المزامنة مقفلة.',409);
    if (Number(request.headers.get('content-length')) > partSize) fail('جزء الرسالة كبير.',413);
    const data = await request.text();
    if (!data || data.length>partSize || !/^[A-Za-z0-9_-]+$/.test(data)) fail('جزء الرسالة غير صالح.');
    const guard = requestPart ? 'request_ready=0' : 'request_ready=1 AND replies=0';
    await db.prepare(`INSERT INTO ws_parts(channel,id,direction,part,data)
      SELECT channel,id,?,?,? FROM ws_jobs WHERE channel=? AND id=? AND ${guard}
      ON CONFLICT(channel,id,direction,part) DO NOTHING`).bind(kind,part,data,channel,id).run();
    return json({ ok: true });
  }
  if (!writing && method === 'GET' && (requestPart ? job.request_ready : part < job.replies)) {
    const chunk = await db.prepare('SELECT data FROM ws_parts WHERE channel=? AND id=? AND direction=? AND part=?')
      .bind(channel,id,kind,part).first();
    if (!chunk) fail('رسالة المزامنة غير مكتملة.', 409);
    return new Response(chunk.data,{ headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain' } });
  }
  fail('مسار المزامنة غير موجود.', 404);
}
