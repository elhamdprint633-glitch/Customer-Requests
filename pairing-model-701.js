(function (root, factory) {
  const api = factory();
  if (typeof module === 'object') module.exports = api;
  else root.Pairing701 = api;
})(globalThis, function () {
  'use strict';
  const ipv4 = (h) => {
    const a = String(h).split('.');
    return a.length === 4 && a.every((x) => /^(0|[1-9][0-9]{0,2})$/.test(x) && Number(x) < 256);
  };
  const tail = (h) =>
    ipv4(h) &&
    h.split('.')[0] === '100' &&
    Number(h.split('.')[1]) >= 64 &&
    Number(h.split('.')[1]) <= 127;
  const local = (h) => ipv4(h) && (/^(10\.|192\.168\.)/.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h));
  function origin(value) {
    let u;
    try {
      u = new URL(String(value));
    } catch {
      throw Error('عنوان الكمبيوتر غير صالح');
    }
    if (
      u.protocol !== 'https:' ||
      (!local(u.hostname) && !tail(u.hostname)) ||
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      !['', '/'].includes(u.pathname)
    )
      throw Error(
        'استخدم عنوان الشبكة المحلية أو Tailscale المشفر؛ عنوان 169.254 ليس عنوان الربط المطلوب'
      );
    return u.origin;
  }
  function build(info, direct, mode = 'local') {
    const service = direct?.enabled ? direct : info?.secure660;
    if (!service?.enabled && !service?.running)
      throw Error('خدمة الربط المشفر غير جاهزة؛ اضغط تجهيز الربط');
    const all = [...(info?.secure660?.addresses || []), ...(direct?.endpoint ? [direct.endpoint] : [])],
      origins = [
        ...new Set(
          all.flatMap((v) => {
            try {
              return [origin(v)];
            } catch {
              return [];
            }
          })
        )
      ],
      chosen = origins.find((v) =>
        mode === 'tailscale' ? tail(new URL(v).hostname) : local(new URL(v).hostname)
      );
    if (!chosen)
      throw Error(
        mode === 'tailscale'
          ? 'شغّل Tailscale على الكمبيوتر وسجّل الدخول ثم أعد تجهيز الربط'
          : 'لم يظهر عنوان شبكة محلية صالح. اتصل بواي فاي المطبعة أو شبكة الراوتر وأعد المحاولة؛ تجاهل عناوين 169.254'
      );
    const fingerprint = String(service.fingerprint || '')
        .replace(/[\s:]/g, '')
        .toUpperCase(),
      code = String(service.pairCode || '');
    if (!/^[A-F0-9]{64}$/.test(fingerprint) || !/^[A-Za-z0-9_-]{16,128}$/.test(code))
      throw Error('تعذر اعتماد البصمة أو الرمز؛ جهّز رمزًا جديدًا');
    return {
      v: 1,
      origin: chosen,
      origins,
      fingerprint,
      code,
      expiresAt: service.pairExpiresAt || Date.now() + 9 * 60000
    };
  }
  return { origin, local, tail, build };
});
