(function (root, factory) {
  const api = factory(typeof module === 'object' ? require('./accounting-math-401.js') : root.AccountingMath401);
  if (typeof module === 'object') module.exports = api;
  else root.Discounts408 = api;
})(globalThis, function (M) {
  'use strict';
  const cents = (v) => M.scaled(v, 2),
    cash = (v) => Number(v) / 100;
  function discount(base, type = 'amt', value = 0) {
    const b = cents(base),
      v = Number(value ?? 0);
    if (b < 0n || b > 100000000000000n) throw Error('قيمة المستند خارج الحدود');
    if (!Number.isFinite(v) || v < 0 || !['amt', 'pct'].includes(type) || (type === 'pct' && v > 100))
      throw Error('الخصم يجب أن يكون مبلغًا غير سالب أو نسبة من 0 إلى 100');
    if (M.round(v, type === 'pct' ? 4 : 2) !== v)
      throw Error('الخصم: مبلغ حتى منزلتين أو نسبة حتى أربع منازل');
    const d = type === 'pct' ? (b * M.scaled(v, 4) + 500000n) / 1000000n : cents(v);
    if (d > b) throw Error('الخصم أكبر من القيمة المستحقة');
    return cash(d);
  }
  function bill(raw, { type = 'amt', value = 0 } = {}) {
    if (!Array.isArray(raw) || !raw.length) throw Error('أضف بندًا واحدًا على الأقل');
    const lines = raw.map((l) => {
      const qty = Number(l.qty),
        price = Number(l.price ?? l.unitPrice);
      if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price < 0)
        throw Error('كمية أو سعر غير صالح');
      const gross = M.lineTotal(qty, price),
        dt = l.discountType || 'amt',
        dv = Number(l.discountValue ?? 0),
        ld = discount(gross, dt, dv);
      return {
        ...l,
        qty,
        price,
        gross408: gross,
        discountType: dt,
        discountValue: dv,
        discount: ld,
        amount: cash(cents(gross) - cents(ld))
      };
    });
    const base = lines.reduce((n, l) => n + cents(l.amount), 0n),
      inv = cents(discount(cash(base), type, value));
    let allocated = 0n;
    const parts = lines.map((l, i) => {
      const product = cents(l.amount) * inv,
        n = base ? product / base : 0n;
      allocated += n;
      return { i, n, remainder: base ? product % base : 0n };
    });
    let left = inv - allocated;
    for (const p of [...parts].sort((a, b) =>
      a.remainder === b.remainder ? a.i - b.i : a.remainder > b.remainder ? -1 : 1
    )) {
      if (!left) break;
      p.n++;
      left--;
    }
    for (const p of parts) {
      const l = lines[p.i];
      l.invoiceDiscount408 = cash(p.n);
      l.net408 = cash(cents(l.amount) - p.n);
    }
    const gross = lines.reduce((n, l) => n + cents(l.gross408), 0n),
      lineDiscount = lines.reduce((n, l) => n + cents(l.discount), 0n);
    return {
      lines,
      gross408: cash(gross),
      lineDiscount408: cash(lineDiscount),
      invoiceDiscount408: cash(inv),
      discount: cash(lineDiscount + inv),
      subtotal: cash(base),
      total: cash(base - inv),
      discountType: type,
      discountValue: Number(value ?? 0)
    };
  }
  function validateReceipt(r, lines) {
    const b = bill(lines, {
      type: r.invoiceDiscountType408 || 'amt',
      value: r.invoiceDiscountValue408 || 0
    });
    if (
      cents(b.total) !== cents(r.amount ?? r.total) ||
      cents(b.gross408) !== cents(r.gross408) ||
      cents(b.discount) !== cents(r.discount408)
    )
      throw Error('خصومات المستند لا تطابق صافي قيمته');
    return b;
  }
  return { discount, bill, validateReceipt, cents, cash };
});
