(function (root) {
  'use strict';
  const Decimal =
    typeof module !== 'undefined' && module.exports
      ? require('./accounting-math-401.js')
      : root.AccountingMath401;
  const money = (v) => Decimal.round(Number(v) || 0, 2),
    quantity = (v) => Decimal.round(Number(v) || 0, 4),
    positive = (v, name, zero = true) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || (!zero && n === 0)) throw Error('قيمة غير صالحة: ' + name);
      return money(n);
    };
  const stages = ['انتظار التصميم', 'اعتماد العميل', 'الطباعة', 'التشطيب', 'جاهز للتسليم', 'تم التسليم'];
  const specFields = [
    ['color', 'لون الخامة'],
    ['size', 'المقاس'],
    ['ink', 'ألوان الطباعة'],
    ['sides', 'الوش / الظهر'],
    ['finish', 'التشطيب'],
    ['material', 'نوع الخامة']
  ];
  const text = (x, n = 500) =>
    String(x ?? '')
      .trim()
      .slice(0, n);
  function rule(r) {
    const tiers = (r.tiers || [])
      .map((t) => ({
        min: positive(t.min, 'بداية الشريحة', false),
        max: t.max === '' || t.max == null ? null : positive(t.max, 'نهاية الشريحة', false),
        price: positive(t.price, 'السعر')
      }))
      .sort((a, b) => a.min - b.min);
    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i];
      if (
        (t.max !== null && t.max < t.min) ||
        (i && (tiers[i - 1].max === null || t.min <= tiers[i - 1].max))
      )
        throw Error('شرائح الكمية متداخلة أو غير صحيحة');
    }
    return {
      ...r,
      ref: text(r.ref, 160),
      tiers,
      extraColor: positive(r.extraColor || 0, 'اللون الإضافي'),
      back: positive(r.back || 0, 'الظهر'),
      setup: positive(r.setup || 0, 'التجهيز'),
      minimum: positive(r.minimum || 0, 'الحد الأدنى')
    };
  }
  function price(r, qty, colors = 1, sides = 1) {
    r = rule(r);
    const t = r.tiers.find((t) => qty >= t.min && (t.max === null || qty <= t.max));
    return t
      ? money(t.price + Math.max(0, colors - 1) * r.extraColor + (sides === 2 ? r.back : 0))
      : null;
  }
  function split(rows, paid) {
    const map = new Map();
    for (const r of rows || []) {
      const n = positive(r.amount, 'الدفعة');
      if (!n) continue;
      const method = text(r.method, 80);
      if (!method) throw Error('اختر طريقة الدفع لكل جزء');
      map.set(method, money((map.get(method) || 0) + n));
    }
    const out = [...map].map(([method, amount]) => ({ method, amount }));
    if (money(out.reduce((s, r) => s + r.amount, 0)) !== money(paid))
      throw Error('مجموع طرق الدفع يجب أن يساوي المدفوع في الفاتورة');
    return out;
  }
  function reserved(state, itemId, exclude) {
    return quantity(
      (state.reservations149 || [])
        .filter(
          (r) =>
            r.status === 'active' &&
            r.quoteId !== exclude &&
            state.quotes?.some(
              (q) => q.id === r.quoteId && q.status !== 'تم التحويل' && q.status !== 'مرفوض'
            )
        )
        .reduce(
          (s, r) =>
            s +
            (r.lines || [])
              .filter((l) => l.itemId === itemId)
              .reduce((a, l) => a + Number(l.qty || 0), 0),
          0
        )
    );
  }
  function demand(lines, extra) {
    const out = new Map();
    for (const l of [...(lines || []), ...(extra ? [extra] : [])])
      if (l.itemId && l.kind !== 'service')
        out.set(l.itemId, quantity((out.get(l.itemId) || 0) + quantity(l.qty)));
    return [...out].map(([itemId, qty]) => ({ itemId, qty }));
  }
  function reserve(state, quote, id) {
    if (!quote || ['تم التحويل', 'مرفوض'].includes(quote.status)) throw Error('هذا العرض لا يقبل الحجز');
    const lines = demand(quote.lines);
    if (!lines.length) throw Error('لا توجد أصناف مخزن مرتبطة بهذا العرض');
    for (const l of lines) {
      const item = state.items.find((i) => i.id === l.itemId);
      if (!item || l.qty > Number(item.qty) - reserved(state, l.itemId, quote.id))
        throw Error('الرصيد المتاح للحجز غير كافٍ: ' + (item?.name || l.itemId));
    }
    return { id, quoteId: quote.id, status: 'active', at: new Date().toISOString(), lines };
  }
  function wallet(state) {
    const map = {};
    for (const t of state.treasury || []) {
      const m =
        root.Features147?.methodOf(t, state.orders, state.purchases) ||
        text(t.paymentMethod) ||
        'غير محدد — حركات سابقة';
      map[m] = money((map[m] || 0) + Number(t.inAmount || 0) - Number(t.outAmount || 0));
    }
    return map;
  }
  function shiftExpected(shift, state) {
    const now = wallet(state),
      out = {};
    for (const m of new Set([
      ...Object.keys(shift.baseline || {}),
      ...Object.keys(now),
      ...Object.keys(shift.opening || {})
    ]))
      out[m] = money((shift.opening?.[m] || 0) + (now[m] || 0) - (shift.baseline?.[m] || 0));
    return out;
  }
  function profit(state, order) {
    if (
      (state.externalAllocations650 || []).length ||
      (state.corrections650 || []).length ||
      (state.adjustments || []).some((a) => a.discount408)
    ) {
      const B =
        typeof module === 'object'
          ? require('./workspace-650.js')
          : root.Workspace650;
      if (B) {
        const s = {
            ...state,
            orders: [...(state.orders || []).filter((o) => o.id !== order.id), order]
          },
          r = B.profit(s, { orderId: order.id }).rows[0];
        if (!r || r.profit === null) return null;
        const out = {
          stock: r.stock,
          extra: money(r.extra + r.external),
          waste: r.waste,
          cost: r.cost,
          profit: r.profit
        };
        if (r.returns) {
          out.returns640 = r.returns;
          out.returnedStock640 = money(
            (order.costSnapshot149 || []).reduce((n, l) => n + Number(l.qty) * Number(l.unitCost), 0) -
              r.stock
          );
        }
        return out;
      }
    }
    const base = order.costSnapshot149;
    if (!base) return null;
    const stock = money(base.reduce((s, x) => s + Number(x.qty || 0) * Number(x.unitCost || 0), 0)),
      extra = money(
        (state.costs149 || [])
          .filter(
            (c) =>
              !c.voidAt &&
              !(state.corrections650 || []).some(
                (n) => n.collection === 'costs149' && n.recordId === c.id
              ) &&
              c.orderId === order.id
          )
          .reduce((s, c) => s + Number(c.amount || 0), 0)
      ),
      waste = money(
        (state.waste149 || [])
          .filter(
            (w) =>
              !w.voidAt &&
              !(state.corrections650 || []).some(
                (n) => n.collection === 'waste149' && n.recordId === w.id
              ) &&
              w.orderId === order.id &&
              w.chargedTo === 'shop'
          )
          .reduce((s, w) => s + Number(w.qty) * Number(w.unitCost), 0)
      );
    const returns = (state.salesReturns640 || []).filter((n) => n.orderId === order.id);
    if (!returns.length)
      return {
        stock,
        extra,
        waste,
        cost: money(stock + extra + waste),
        profit: money(order.total - stock - extra - waste)
      };
    const returnedStock640 = money(
        returns.flatMap((n) => n.stock || []).reduce((n, l) => n + Number(l.qty) * Number(l.unitCost), 0)
      ),
      returns640 = money(returns.reduce((n, r) => n + Number(r.total), 0)),
      netStock = money(stock - returnedStock640);
    return {
      stock: netStock,
      extra,
      waste,
      cost: money(netStock + extra + waste),
      profit: money(order.total - returns640 - netStock - extra - waste),
      returns640,
      returnedStock640
    };
  }
  function validate(s) {
    if (
      !s ||
      !Array.isArray(s.users) ||
      !s.users.length ||
      !Array.isArray(s.orders) ||
      !Array.isArray(s.items) ||
      !Array.isArray(s.treasury)
    )
      throw Error('نسخة غير صالحة');
    for (const k of [
      'orders',
      'items',
      'treasury',
      'quotes',
      'shifts149',
      'reservations149',
      'waste149',
      'costs149'
    ]) {
      const seen = new Set();
      for (const r of s[k] || []) {
        if (!r || typeof r.id !== 'string' || seen.has(r.id))
          throw Error('سجل غير صالح أو مكرر في ' + k);
        seen.add(r.id);
      }
    }
    for (const t of s.treasury)
      if (
        !Number.isFinite(Number(t.inAmount || 0)) ||
        !Number.isFinite(Number(t.outAmount || 0)) ||
        Number(t.inAmount || 0) < 0 ||
        Number(t.outAmount || 0) < 0
      )
        throw Error('حركة مالية غير صالحة');
    return true;
  }
  function validateOperations(s) {
    for (const i of s.items || [])
      if (Number(i.qty) + 0.00001 < reserved(s, i.id))
        throw Error('الرصيد أقل من الخامات المحجوزة. حرر الحجز أو حدّث التطبيق أولاً.');
    if ((s.shifts149 || []).filter((x) => !x.closedAt).length > 1)
      throw Error('يوجد أكثر من وردية مفتوحة');
    for (const o of s.orders || []) if (o.paymentParts149?.length) split(o.paymentParts149, o.paid);
    return true;
  }
  const api = {
    money,
    quantity,
    positive,
    text,
    stages,
    specFields,
    rule,
    price,
    split,
    reserved,
    demand,
    reserve,
    wallet,
    shiftExpected,
    profit,
    validate,
    validateOperations
  };
  root.Operations149 = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
