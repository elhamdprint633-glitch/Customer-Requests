(function (root, f) {
  const api = f(
    typeof module === 'object' ? require('./accounting-math-401.js') : root.AccountingMath401,
    typeof module === 'object' ? require('./service-payments-401.js') : root.ServicePayments401,
    typeof module === 'object' ? require('./party-ledger-411.js') : root.PartyLedger411
  );
  if (typeof module === 'object') module.exports = api;
  else root.Statements610 = api;
})(globalThis, function (M, ServicePayments401, P) {
  'use strict';
  const r2 = M.round,
    isOrderDepositEntry = P.deposit,
    isPurchasePaymentEntry = P.purchasePay,
    servicePartySign = (type, kind) => ((type === 'client') === (kind === 'provided') ? 1 : -1);
  const Reference =
    typeof module === 'object'
      ? require('./document-reference-409.js')
      : globalThis.DocumentReference409;
  const Finance =
    typeof module === 'object' ? require('./document-balances.js') : globalThis.DocumentBalances;
  const dateOf = (value) => String(value || '').slice(0, 10);
  function clock(value) {
    const text = String(value || '').trim();
    const match = text.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (!match) return text;
    let hour = Number(match[1]);
    if (/PM|م/i.test(text) && hour < 12) hour += 12;
    if (/AM|ص/i.test(text) && hour === 12) hour = 0;
    return [String(hour).padStart(2, '0'), match[2], match[3] || '00'].join(':');
  }
  function base(s, type, id, facts, references) {
    const isC = type === 'client',
      party = (isC ? s.clients : s.suppliers)[0];
    const entries = [];
    function add(source, entry) {
      const date = String(source.date || '');
      entries.push({
        seq: entries.length,
        date: dateOf(date),
        time: clock(source.time || date.slice(11)),
        debit: 0,
        credit: 0,
        notes: source.notes || source.note || '',
        ...entry
      });
    }
    for (const doc of isC ? s.orders : s.purchases) {
      const kind = isC ? 'order' : 'pur',
        ref = Reference.reference(doc, isC ? 'INV' : 'IN');
      const description = isC ? doc.jobType : doc.itemName;
      const total = isC
        ? Number(doc.total || 0)
        : Number(P.purchaseDue(doc) + M.scaled(doc.paid || 0, 2)) / 100;
      add(doc, {
        ...facts[kind].get(doc.id),
        ref,
        kind,
        src: doc.id,
        docType: isC ? 'فاتورة مبيعات' : 'فاتورة مشتريات',
        desc: description || (isC ? 'بيع' : 'شراء'),
        notes:
          [doc.notes, doc.specs, ...(doc.lines || []).map((line) => line?.notes)]
            .find((v) => typeof v === 'string' && v.trim())
            ?.trim() || '',
        discount: isC
          ? Number(doc.discount || 0)
          : r2(Number(doc.lineDiscount408 || 0) + Number(doc.invoiceDiscount408 || 0)),
        debit: total
      });
      if (Number(doc.paid) > 0)
        add(doc, {
          ref,
          kind: 'pay',
          sourceKind: kind,
          src: doc.id,
          docType: isC ? 'عربون' : 'دفعة',
          desc: isC ? 'دفعة عند إصدار فاتورة المبيعات' : 'دفعة عند تسجيل الوارد',
          credit: Number(doc.paid),
          payment: Number(doc.paid),
          cashDirection: isC ? 'in' : 'out'
        });
    }
    for (const t of s.treasury) {
      if (
        isC
          ? t.type !== 'collection' || isOrderDepositEntry(t)
          : t.type !== 'supplier_payment' || isPurchasePaymentEntry(t)
      )
        continue;
      const amount = Number((isC ? t.inAmount : t.outAmount) || 0);
      add(t, {
        ref: Reference.reference(t, 'PAY'),
        invoiceRef: references.orders.get(t.orderId) || '',
        kind: 'tre',
        src: t.id,
        docType: isC
          ? t.orderId
            ? 'سداد فاتورة'
            : t.allocTarget162 === 'opening_balance'
              ? 'سداد رصيد البداية'
              : 'دفعة على الحساب'
          : 'سند صرف',
        desc: t.desc || (isC ? 'تحصيل من العميل' : 'سداد للمورد'),
        credit: amount,
        payment: amount,
        cashDirection: isC ? 'in' : 'out'
      });
    }
    for (const a of s.adjustments) {
      const note = references.returns.get(a.salesReturnId640),
        correction = references.corrections.get(a.correctionId650);
      const refund = !!note && Number(a.debit) > 0;
      const reversalCash = correction?.postings?.treasury?.[0];
      const isCashReversal =
        reversalCash &&
        (correction.collection === 'treasury' ||
          (correction.postings.adjustments.at(-1)?.id === a.id && Number(correction.refund) > 0));
      add(a, {
        ref: note?.no || correction?.no || Reference.reference(a, 'ADJ'),
        invoiceRef: note?.orderNo || references.orders.get(a.orderId) || '',
        kind: 'adj',
        src: a.id,
        ...(note ? { originalKind: 'sales-return', originalId: note.id } :
          correction ? { originalKind: 'correction', originalId: correction.id } :
          a.treasuryId ? { originalKind: 'tre', originalId: a.treasuryId } : {}),
        docType: note
          ? refund
            ? 'رد نقدي'
            : 'مرتجع مبيعات'
          : correction?.purchaseReturnQty != null
            ? isCashReversal
              ? 'رد من المورد'
              : 'مرتجع مشتريات'
            : correction
              ? 'قيد عكسي'
              : a.discount408
                ? 'خصم تسوية'
                : 'تسوية',
        desc: a.desc || 'قيد تسوية',
        notes: note?.reason || correction?.reason || a.notes || a.note || '',
        automatic: !!(note || correction || a.discount408),
        debit: Number(a.debit || 0),
        credit: Number(a.credit || 0),
        ...(refund
          ? { payment: Number(a.debit), cashDirection: 'out' }
          : isCashReversal
            ? {
                payment: Number(reversalCash.inAmount || reversalCash.outAmount),
                cashDirection: reversalCash.inAmount ? 'in' : 'out'
              }
            : {})
      });
    }
    const byService = new Map();
    for (const t of s.treasury)
      if (t.serviceId) {
        if (!byService.has(t.serviceId)) byService.set(t.serviceId, []);
        byService.get(t.serviceId).push(t);
      }
    for (const v of s.services) {
      const ref = Reference.reference(v, v.external407 ? 'EXT' : 'SVC'),
        positive = servicePartySign(type, v.kind) > 0;
      add(v, {
        ...facts.service.get(v.id),
        ref,
        kind: 'service',
        src: v.id,
        docType: v.external407 ? 'مسحوبات خارجية' : 'فاتورة خدمة',
        desc: v.title || 'خدمة',
        discount: Number(v.discount408 || 0),
        debit: positive ? Number(v.amount) : 0,
        credit: positive ? 0 : Number(v.amount)
      });
      for (const p of ServicePayments401.entries(v, byService.get(v.id) || []))
        add(p, {
          ref,
          kind: 'pay',
          src: v.id,
          sourceKind: 'service',
          ...(byService.get(v.id)?.some(t => t.id === p.id) ? { originalKind: 'tre', originalId: p.id } : {}),
          docType: 'دفعة خدمة',
          desc: v.title || 'سداد خدمة',
          payment: p.amount,
          cashDirection: v.kind === 'provided' ? 'in' : 'out',
          debit: positive ? 0 : p.amount,
          credit: positive ? p.amount : 0
        });
    }
    return { party, isC, opening: Number(isC ? party.initialBalance : party.balance) || 0, entries };
  }
  function index(s, end = '') {
    const facts = Finance.index(s, end);
    const references = {
      orders: new Map((s.orders || []).map((o) => [o.id, Reference.reference(o, 'INV')])),
      returns: new Map((s.salesReturns640 || []).map((n) => [n.id, n])),
      corrections: new Map((s.corrections650 || []).map((n) => [n.id, n]))
    };
    const groups = new Map();
    for (const type of ['client', 'supplier'])
      for (const p of s[type === 'client' ? 'clients' : 'suppliers'] || [])
        groups.set(type + ':' + p.id, {
          clients: type === 'client' ? [p] : [],
          suppliers: type === 'supplier' ? [p] : [],
          orders: [],
          purchases: [],
          treasury: [],
          adjustments: [],
          services: []
        });
    const add = (type, id, key, row) => {
      const g = groups.get(type + ':' + id);
      if (g) {
        g.seen610 ||= {};
        const seen = (g.seen610[key] ||= new Set());
        if (!seen.has(row)) {
          seen.add(row);
          g[key].push(row);
        }
      }
    };
    for (const o of s.orders || []) add('client', o.clientId, 'orders', o);
    for (const p of s.purchases || []) add('supplier', p.supplierId, 'purchases', p);
    for (const a of s.adjustments || []) add(a.party, a.partyId, 'adjustments', a);
    const services = new Map();
    for (const v of s.services || []) {
      add(v.partyType, v.partyId, 'services', v);
      services.set(v.id, v);
    }
    for (const t of s.treasury || []) {
      add('client', t.clientId, 'treasury', t);
      add('supplier', t.supplierId, 'treasury', t);
      const v = services.get(t.serviceId);
      if (v) add(v.partyType, v.partyId, 'treasury', t);
    }
    return function (type, id) {
      const g = groups.get(type + ':' + id);
      if (!g) return null;
      const d = base(g, type, id, facts, references),
        other = d.party[type === 'client' ? 'supplierId411' : 'clientId411'],
        opp = other ? groups.get((type === 'client' ? 'supplier' : 'client') + ':' + other) : null;
      if (opp) {
        const x = base(opp, type === 'client' ? 'supplier' : 'client', other, facts, references);
        d.opening = r2(d.opening - x.opening);
        d.entries.push(
          ...x.entries.map((e) => ({
            ...e,
            debit: e.credit,
            credit: e.debit,
            counterparty411: true,
            desc: 'الحساب المقابل · ' + e.desc,
            sourceParty610: type === 'client' ? 'supplier' : 'client'
          }))
        );
        d.linked411 = true;
      }
      d.entries.sort(
        (a, b) =>
          String(a.date || '').localeCompare(String(b.date || '')) ||
          String(a.time || '').localeCompare(String(b.time || '')) ||
          a.seq - b.seq
      );
      d.entries = d.entries.map((e, seq) => ({ ...e, seq }));
      return d;
    };
  }
  function compute(d, { from = '', to = '', full = false } = {}) {
    if (!d) return null;
    const C = (v) => M.scaled(v || 0, 2);
    let balance = C(d.opening),
      cut = -1,
      clearedAt = '';
    for (let i = 0; i < d.entries.length; i++) {
      const e = d.entries[i];
      balance += C(e.debit) - C(e.credit);
      if (balance === 0n) {
        cut = i;
        clearedAt = e.date || '';
      }
    }
    const entries = full ? d.entries : d.entries.slice(cut + 1);
    let opening = full || cut < 0 ? C(d.opening) : 0n;
    for (const e of entries) if (from && e.date < from) opening += C(e.debit) - C(e.credit);
    const rows = entries
      .filter((e) => (!from || e.date >= from) && (!to || e.date <= to))
      .map((e) => ({ ...e }));
    let bal = opening,
      debit = 0n,
      credit = 0n,
      inflow = 0n,
      outflow = 0n;
    for (const e of rows) {
      if (e.cashDirection === 'in') inflow += C(e.payment);
      if (e.cashDirection === 'out') outflow += C(e.payment);
      debit += C(e.debit);
      credit += C(e.credit);
      bal += C(e.debit) - C(e.credit);
      e.bal = Number(bal) / 100;
    }
    return {
      d,
      inflow: Number(inflow) / 100,
      outflow: Number(outflow) / 100,
      open: Number(opening) / 100,
      rows,
      tD: Number(debit) / 100,
      tC: Number(credit) / 100,
      close: Number(bal) / 100,
      clearedAt: !full ? clearedAt : '',
      hiddenSettled: !full && cut >= 0,
      full
    };
  }
  return { index, compute };
});
