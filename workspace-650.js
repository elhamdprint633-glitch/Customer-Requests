(function (root, factory) {
  const api = factory(
    typeof module === 'object' ? require('./accounting-math-401.js') : root.AccountingMath401,
    typeof module === 'object'
      ? require('./party-ledger-411.js')
      : root.PartyLedger411,
    typeof module === 'object' ? require('./sales-returns-640.js') : root.SalesReturns640,
    typeof module === 'object' ? require('./corrections-650.js') : root.Corrections650,
    typeof module === 'object' ? require('./workflow-650.js') : root.Workflow650
  );
  if (typeof module === 'object') module.exports = api;
  else root.Workspace650 = api;
})(globalThis, function (M, P, R, C, W) {
  'use strict';
  const rows = (s, k) => s[k] || [],
    clone = (x) => JSON.parse(JSON.stringify(x)),
    c = (x) => M.scaled(x || 0, 2),
    cash = (x) => Number(x) / 100,
    sum = (a) => cash(a.reduce((n, v) => n + c(v), 0n)),
    need = (ok, msg) => {
      if (!ok) throw Error(msg);
    },
    same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const costSum = (ls) => {
    const total = ls.reduce((n, l) => n + M.scaled(l.qty || 0, 4) * M.scaled(l.unitCost || 0, 4), 0n);
    return cash((total + 500000n) / 1000000n);
  };
  const widgets = [
      'due',
      'late',
      'proof',
      'receivables',
      'ready',
      'printing',
      'approval',
      'active',
      'lowStock',
      'supplierDue',
      'salesToday',
      'purchasesToday',
      'quotesToday',
      'cashToday'
    ],
    commands = [
      'new',
      'cashier',
      'clients',
      'purchases',
      'services',
      'treasury',
      'kanban',
      'today',
      'profit',
      'journal',
      'search'
    ];
  function recent(s, clientId, limit = 24) {
    if (!clientId) return [];
    const map = new Map();
    for (const o of rows(s, 'orders')
      .filter((o) => o.clientId === clientId && !['ملغي', 'ملغاة'].includes(o.status))
      .slice()
      .sort(
        (a, b) => String(b.date).localeCompare(String(a.date)) || Number(b.orderNo) - Number(a.orderNo)
      )) {
      for (const l of o.lines || []) {
        const key = l.itemId
          ? 'item:' + l.itemId
          : l.serviceCatalogId
            ? 'service:' + l.serviceCatalogId
            : 'text:' + l.desc;
        if (map.has(key)) continue;
        const i = l.itemId ? rows(s, 'items').find((i) => i.id === l.itemId) : null;
        if (l.itemId && !i) continue;
        map.set(key, {
          key,
          orderId: o.id,
          orderNo: o.orderNo,
          date: o.date,
          desc: l.desc,
          qty: l.qty,
          price: l.price,
          line: clone(l)
        });
      }
    }
    return [...map.values()].slice(0, limit);
  }
  function today(s, date) {
    const active = rows(s, 'orders').filter(W.active),
      balances = P.balances(s),
      onDate = (x) => String(x.date || '').slice(0, 10) === date,
      stage = (o) => o.ops149?.stage || o.status;
    return {
      due: active.filter((o) => String(o.ops149?.due || o.deliveryDate || '').slice(0, 10) === date),
      late: active.filter((o) => {
        const d = String(o.ops149?.due || o.deliveryDate || '').slice(0, 10);
        return d && d < date;
      }),
      proof: active.filter((o) => W.gated(o) && !W.approval(s, o)),
      receivables: rows(s, 'clients')
        .map((x) => ({ ...x, due650: balances.clients.get(x.id) || 0 }))
        .filter((x) => x.due650 > 0)
        .sort((a, b) => b.due650 - a.due650),
      ready: active.filter((o) => stage(o) === 'جاهز للتسليم'),
      printing: active.filter((o) => stage(o) === 'الطباعة'),
      approval: active.filter((o) => stage(o) === 'اعتماد العميل'),
      active,
      lowStock: rows(s, 'items').filter(
        (x) => Number(x.minQty) > 0 && Number(x.qty) <= Number(x.minQty)
      ),
      supplierDue: rows(s, 'suppliers')
        .map((x) => ({ ...x, due650: balances.suppliers.get(x.id) || 0 }))
        .filter((x) => x.due650 > 0)
        .sort((a, b) => b.due650 - a.due650),
      salesToday: rows(s, 'orders').filter((o) => onDate(o) && !['ملغي', 'ملغاة'].includes(o.status)),
      purchasesToday: rows(s, 'purchases').filter(onDate),
      quotesToday: rows(s, 'quotes').filter(
        (q) => onDate(q) && !q.convertedId && !q.convertedNo && q.status !== 'تم التحويل'
      ),
      cashToday: rows(s, 'treasury').filter(onDate)
    };
  }

  function allocations(s) {
    const seen = new Set(),
      totals = new Map();
    for (const a of rows(s, 'externalAllocations650')) {
      need(a.id && !seen.has(a.id), 'رقم ربط تكلفة مكرر');
      seen.add(a.id);
      const service = rows(s, 'services').find((v) => v.id === a.serviceId),
        order = rows(s, 'orders').find((o) => o.id === a.orderId);
      need(service && order && service.kind === 'received', 'حدد خدمة خارجية واردة وأمر تشغيل صالح');
      need(Number(a.amount) > 0 && c(a.amount) <= c(service.amount), 'قيمة ربط الخدمة غير صالحة');
      need(
        !rows(s, 'costs149').some(
          (x) =>
            !x.voidAt &&
            (x.serviceId === service.id ||
              x.sourceServiceId === service.id ||
              rows(s, 'treasury').some((t) => t.id === x.treasuryId && t.serviceId === service.id))
        ),
        'الخدمة مربوطة بالفعل في تكاليف التشغيل'
      );
      const n = (totals.get(service.id) || 0n) + c(a.amount);
      need(n <= c(service.amount), 'مجموع توزيع الخدمة يتجاوز صافي قيمتها');
      totals.set(service.id, n);
    }
    return totals;
  }
  function profit(s, { from = '', to = '', orderId = '' } = {}) {
    allocations(s);
    const discounts = R.discountIndex(s),
      out = [];
    for (const o of rows(s, 'orders').filter(
      (o) =>
        (!orderId || o.id === orderId) &&
        (!from || String(o.date).slice(0, 10) >= from) &&
        (!to || String(o.date).slice(0, 10) <= to) &&
        !['ملغي', 'ملغاة'].includes(o.status)
    )) {
      const returns = rows(s, 'salesReturns640').filter((n) => n.orderId === o.id),
        returned = sum(returns.map((n) => n.total)),
        settlement = cash(discounts.get(o.id) || 0n),
        revenue = sum([o.total, -returned, -settlement]),
        known = Array.isArray(o.costSnapshot149),
        stock = known
          ? sum([costSum(o.costSnapshot149), -costSum(returns.flatMap((n) => n.stock || []))])
          : null,
        extra = sum(
          rows(s, 'costs149')
            .filter((x) => x.orderId === o.id && !x.voidAt && !C.reversed(s, 'costs149', x.id))
            .map((x) => x.amount)
        ),
        waste = sum(
          rows(s, 'waste149')
            .filter(
              (x) =>
                x.orderId === o.id &&
                !x.voidAt &&
                x.chargedTo === 'shop' &&
                !C.reversed(s, 'waste149', x.id)
            )
            .map((x) => M.lineTotal(x.qty, x.unitCost))
        ),
        external = sum(
          rows(s, 'externalAllocations650')
            .filter((x) => x.orderId === o.id && !C.reversed(s, 'services', x.serviceId))
            .map((x) => x.amount)
        ),
        cost = known ? sum([stock, extra, waste, external]) : null;
      out.push({
        id: o.id,
        orderNo: o.orderNo,
        date: o.date,
        clientName: o.clientName,
        gross: o.total,
        returns: returned,
        settlement,
        revenue,
        stock,
        extra,
        waste,
        external,
        cost,
        profit: known ? sum([revenue, -cost]) : null
      });
    }
    const assigned = allocations(s),
      unallocated = rows(s, 'services')
        .filter(
          (v) =>
            v.kind === 'received' &&
            !C.reversed(s, 'services', v.id) &&
            (!from || String(v.date) >= from) &&
            (!to || String(v.date).slice(0, 10) <= to)
        )
        .map((v) => ({
          id: v.id,
          title: v.title || v.description || v.id,
          partyId: v.partyId,
          amount: cash(c(v.amount) - (assigned.get(v.id) || 0n))
        }))
        .filter((v) => v.amount > 0);
    return {
      rows: out,
      unknown: out.filter((r) => r.profit === null).length,
      totals: Object.fromEntries(
        [
          'gross',
          'returns',
          'settlement',
          'revenue',
          'stock',
          'extra',
          'waste',
          'external',
          'cost',
          'profit'
        ].map((k) => [k, sum(out.filter((r) => r[k] !== null).map((r) => r[k]))])
      ),
      unallocated
    };
  }
  function assertPrefs(prior, next, user) {
    const before = new Map(rows(prior, 'userPrefs650').map((x) => [x.id, x]));
    const seen = new Set();
    for (const x of rows(next, 'userPrefs650')) {
      need(
        typeof x.id === 'string' &&
          !seen.has(x.id) &&
          rows(next, 'users').some((u) => String(u.id) === x.id),
        'مستخدم تفضيلات غير صالح'
      );
      seen.add(x.id);
      need(
        Object.keys(x).every((k) =>
          [
            'id',
            'widgets',
            'quick',
            'layout',
            'favorites',
            'quickStyle651',
            'quickOverrides700'
          ].includes(k)
        ),
        'خيار تخصيص غير معروف'
      );
      const QA = typeof module === 'object' ? require('./quick-access-651.js') : globalThis.QuickAccess651;
      for (const [key, allowed] of [
        ['widgets', widgets],
        ['quick', commands]
      ])
        if (x[key])
          need(
            Array.isArray(x[key]) &&
              x[key].length <= (key === 'quick' ? 80 : allowed.length) &&
              new Set(x[key]).size === x[key].length &&
              x[key].every((k) => (key === 'quick' ? QA.validId(k) : allowed.includes(k))),
            'قائمة تخصيص غير صالحة'
          );
      QA.validateStyle(x.quickStyle651);
      QA.validateOverrides700(x.quickOverrides700);
      if (x.layout) need(['basic', 'details'].includes(x.layout), 'وضع فاتورة غير صالح');
      if (x.favorites)
        need(
          Array.isArray(x.favorites) &&
            x.favorites.length <= 30 &&
            x.favorites.every((v) => typeof v === 'string' && v.length < 100),
          'مفضلات إعدادات غير صالحة'
        );
      if (String(user.id) !== x.id) need(same(before.get(x.id), x), 'لا يجوز تغيير تفضيلات مستخدم آخر');
    }
    for (const x of before.values())
      if (x.id !== String(user.id) && rows(next, 'users').some((u) => String(u.id) === x.id))
        need(seen.has(x.id), 'لا يجوز حذف تفضيلات مستخدم آخر');
  }
  return { widgets, commands, recent, today, profit, allocations, assertPrefs };
});
