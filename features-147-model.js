(function (root) {
  'use strict';
  const fields = [
    ['color', 'اللون'],
    ['size', 'المقاس / الأبعاد'],
    ['material', 'الخامة'],
    ['finish', 'التشطيب'],
    ['qty', 'الكمية / الوزن'],
    ['unit', 'الوحدة'],
    ['price', 'سعر الوحدة'],
    ['notes', 'ملاحظات البند']
  ];
  const defaults = {
    color: true,
    size: true,
    material: false,
    finish: false,
    qty: true,
    unit: true,
    price: false,
    notes: true
  };
  const safe = (v, max = 1000) =>
    String(v ?? '')
      .trim()
      .slice(0, max);
  function normalizeRequest(input) {
    const toggles = {};
    for (const [k] of fields)
      toggles[k] = input.fields?.[k] === undefined ? defaults[k] : !!input.fields[k];
    const lines = (input.lines || [])
      .filter((x) => safe(x.desc))
      .map((x) => {
        const line = { desc: safe(x.desc, 300) };
        for (const [k] of fields) {
          if (k === 'qty' || k === 'price') {
            const n = Number(x[k]);
            if (toggles[k] && (!Number.isFinite(n) || n < 0 || (k === 'qty' && n <= 0)))
              throw Error(
                k === 'qty' ? 'أدخل كمية أو وزناً أكبر من صفر' : 'السعر يجب أن يكون رقماً غير سالب'
              );
            line[k] = Number.isFinite(n) ? n : 0;
          } else line[k] = safe(x[k]);
        }
        return line;
      });
    if (!lines.length) throw Error('أضف منتجاً واحداً على الأقل');
    if (!safe(input.supplierName, 160)) throw Error('اختر المورد أو اكتب اسمه');
    return {
      ...input,
      supplierName: safe(input.supplierName, 160),
      notes: safe(input.notes, 3000),
      fields: toggles,
      lines,
      total: toggles.price
        ? Math.round(
            lines.reduce((s, x) => s + Math.round((toggles.qty ? x.qty : 1) * x.price * 100), 0)
          ) / 100
        : null
    };
  }
  function methodOf(t, orders = [], purchases = []) {
    if (safe(t.paymentMethod, 80)) return safe(t.paymentMethod, 80);
    if (t.kind === 'deposit') {
      const o = orders.find((x) => x.id === t.orderId);
      if (safe(o?.paymentMethod, 80)) return safe(o.paymentMethod, 80);
    }
    if (t.kind === 'purchase_payment') {
      const p = purchases.find((x) => x.id === t.purchaseId);
      if (safe(p?.paymentMethod, 80)) return safe(p.paymentMethod, 80);
    }
    return 'غير محدد — حركات سابقة';
  }
  function wallets(treasury, methods, orders = [], purchases = []) {
    const map = new Map(
      [...new Set(methods)].map((name) => [
        name,
        { name, inCents: 0, outCents: 0, balance: 0, count: 0 }
      ])
    );
    for (const t of treasury) {
      const name = methodOf(t, orders, purchases);
      if (!map.has(name)) map.set(name, { name, inCents: 0, outCents: 0, balance: 0, count: 0 });
      const row = map.get(name),
        incoming = Number(t.inAmount),
        outgoing = Number(t.outAmount);
      row.inCents += Number.isFinite(incoming) ? Math.round(incoming * 100) : 0;
      row.outCents += Number.isFinite(outgoing) ? Math.round(outgoing * 100) : 0;
      row.count++;
    }
    return [...map.values()].map((x) => ({
      ...x,
      incoming: x.inCents / 100,
      outgoing: x.outCents / 100,
      balance: (x.inCents - x.outCents) / 100
    }));
  }
  const api = { fields, defaults, normalizeRequest, methodOf, wallets };
  root.Features147 = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
