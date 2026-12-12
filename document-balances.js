(function (root, factory) {
  const load = typeof module === 'object' ? require : null;
  const api = factory(
    load ? load('./accounting-math-401.js') : root.AccountingMath401,
    load ? load('./settlement-150-model.js') : root.Settlement150,
    load ? load('./party-ledger-411.js') : root.PartyLedger411,
    load ? load('./service-payments-401.js') : root.ServicePayments401
  );
  if (load) module.exports = api;
  else root.DocumentBalances = api;
})(globalThis, function (M, Sales, Parties, ServicePayments) {
  'use strict';
  const cents = (value) => M.scaled(value || 0, 2);
  const money = (value) => Number(value) / 100;
  function until(state, end) {
    if (!end) return state;
    const within = (row) => String(row.date || '').slice(0, 10) <= end;
    const snapshot = { ...state };
    for (const key of [
      'orders',
      'purchases',
      'adjustments',
      'treasury',
      'salesReturns640',
      'corrections650'
    ])
      snapshot[key] = (state[key] || []).filter(within);
    const payments = new Map();
    for (const t of state.treasury || [])
      if (t.serviceId) {
        if (!payments.has(t.serviceId)) payments.set(t.serviceId, []);
        payments.get(t.serviceId).push(t);
      }
    snapshot.services = (state.services || []).filter(within).map((service) => ({
      ...service,
      paid: money(
        ServicePayments.entries(service, payments.get(service.id) || [])
          .filter(within)
          .reduce((sum, payment) => sum + cents(payment.amount), 0n)
      )
    }));
    return snapshot;
  }
  function index(state, end) {
    const s = until(state, end);
    const clients = Sales.plan(s),
      suppliers = Parties.supplierPlan(s);
    const cash = { order: new Map(), pur: new Map(), service: new Map() };
    function add(kind, id, value) {
      cash[kind].set(id, (cash[kind].get(id) || 0n) + cents(value));
    }
    for (const t of s.treasury || []) {
      if (t.type === 'collection') {
        for (const part of clients.allocations.get(t.id)?.parts || []) {
          if (part.type === 'invoice') add('order', part.targetId, part.amount);
          if (part.type === 'service')
            add('service', part.targetId.slice('service:'.length), part.amount);
        }
      } else if (t.type === 'supplier_payment') {
        for (const part of suppliers.allocations.get(t.id)?.parts || []) {
          if (part.type === 'purchase') add('pur', part.targetId, part.amount);
          if (part.type === 'service') add('service', part.targetId, part.amount);
        }
      }
    }
    const reversed = new Set(
      (s.corrections650 || [])
        .filter((n) => n.purchaseReturnQty == null)
        .map((n) => n.collection + ':' + n.recordId)
    );
    const result = { order: new Map(), pur: new Map(), service: new Map() };
    function save(kind, record, total, covered, voided = false) {
      const net = cents(total),
        applied = cents(covered ?? record.paid);
      const settled = voided || applied > net ? net : applied;
      const collected = cents(record.paid) + (cash[kind].get(record.id) || 0n);
      const paid = collected < settled ? collected : settled;
      const remaining = net - settled;
      result[kind].set(record.id, {
        total: money(net),
        paid: money(paid),
        settlement: money(settled - paid),
        remaining: money(remaining),
        status: voided
          ? 'معكوس'
          : remaining > 0n
            ? settled > 0n
              ? 'مسدد جزئيًا'
              : 'مستحق'
            : settled > paid
              ? 'مسوّى'
              : net > 0n
                ? 'مدفوع'
                : 'دون مقابل'
      });
    }
    for (const o of s.orders || []) save('order', o, o.total, clients.paid.get(o.id));
    for (const p of s.purchases || [])
      save(
        'pur',
        p,
        money(Parties.purchaseDue(p) + cents(p.paid)),
        suppliers.purchases.get(p.id),
        reversed.has('purchases:' + p.id)
      );
    for (const v of s.services || [])
      save(
        'service',
        v,
        v.amount,
        (v.partyType === 'supplier' ? suppliers.services : clients.servicePaid).get(v.id),
        reversed.has('services:' + v.id)
      );
    return result;
  }
  return { index };
});
