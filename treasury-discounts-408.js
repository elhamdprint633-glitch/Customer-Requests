(function (root, factory) {
  const api = factory(typeof module === 'object' ? require('./discounts-408.js') : root.Discounts408);
  if (typeof module === 'object') module.exports = api;
  else root.TreasuryDiscounts408 = api;
})(globalThis, function (D) {
  'use strict';
  function plan(input) {
    if (!['collection', 'supplier_payment', 'expense', 'manual_deposit'].includes(input.type))
      throw Error('نوع حركة غير صالح');
    const gross = Number(input.amount),
      disc = D.discount(gross, input.discountType || 'amt', input.discountValue || 0);
    if (!Number.isFinite(gross) || gross <= 0) throw Error('أدخل القيمة المستحقة قبل الخصم');
    const net = D.cash(D.cents(gross) - D.cents(disc)),
      client = input.type === 'collection',
      supplier = input.type === 'supplier_payment';
    if ((client || supplier) && !input.partyId) throw Error('اختر الطرف');
    const adjustment =
      disc > 0 && (client || supplier)
        ? {
            id: 'discount:' + input.id,
            date: String(input.date).slice(0, 10),
            party: client ? 'client' : 'supplier',
            partyId: input.partyId,
            orderId: client ? input.orderId || null : null,
            debit: 0,
            credit: disc,
            desc: 'خصم تسوية — ' + String(input.notes || ''),
            discount408: true,
            treasuryId: net > 0 ? input.id : null,
            settlementId408: input.id,
            grossAmount408: gross,
            discountType: input.discountType || 'amt',
            discountValue: Number(input.discountValue || 0)
          }
        : null;
    const entry =
      net > 0
        ? {
            id: input.id,
            date: input.date,
            type: input.type,
            desc: input.notes || 'تسوية بخصم',
            notes: input.notes || '',
            inAmount: client || input.type === 'manual_deposit' ? net : 0,
            outAmount: supplier || input.type === 'expense' ? net : 0,
            clientId: client ? input.partyId : null,
            supplierId: supplier ? input.partyId : null,
            ...(client && input.orderId ? { orderId: input.orderId, kind: 'payment' } : {}),
            paymentMethod: input.method || 'نقدي',
            user: input.user || '',
            discountSchema408: true,
            grossAmount408: gross,
            discount408: disc,
            discountType: input.discountType || 'amt',
            discountValue: Number(input.discountValue || 0),
            settlementAdjustment408: adjustment?.id || null
          }
        : null;
    return { entry, adjustment, gross, discount: disc, net };
  }
  function balance(state, party, id) {
    const client = party === 'client',
      master = (client ? state.clients : state.suppliers)?.find((r) => r.id === id);
    if (!master) return 0;
    let sum = D.cents(client ? master.initialBalance || 0 : master.balance || 0);
    for (const o of client ? state.orders || [] : state.purchases || [])
      if ((client ? o.clientId : o.supplierId) === id)
        sum += client ? D.cents(o.total || 0) - D.cents(o.paid || 0) : D.cents(o.due || 0);
    for (const t of state.treasury || []) {
      if (
        client &&
        t.clientId === id &&
        t.type === 'collection' &&
        t.kind !== 'deposit' &&
        !/^عربون أمر شغل #/.test(t.desc || '')
      )
        sum -= D.cents(t.inAmount || 0);
      if (
        !client &&
        t.supplierId === id &&
        t.type === 'supplier_payment' &&
        t.kind !== 'purchase_payment' &&
        !/^سداد نقدي لوارد/.test(t.desc || '')
      )
        sum -= D.cents(t.outAmount || 0);
    }
    for (const a of state.adjustments || [])
      if (a.party === party && a.partyId === id) sum += D.cents(a.debit || 0) - D.cents(a.credit || 0);
    for (const s of state.services || [])
      if (s.partyType === party && s.partyId === id)
        sum +=
          BigInt(client === (s.kind === 'provided') ? 1 : -1) *
          (D.cents(s.amount || 0) - D.cents(s.paid || 0));
    return D.cash(sum);
  }
  function validate(state) {
    for (const t of state.treasury || [])
      if (t.discountSchema408) {
        const d = D.discount(t.grossAmount408, t.discountType, t.discountValue);
        if (
          D.cents(d) !== D.cents(t.discount408) ||
          D.cents(t.inAmount || t.outAmount) !== D.cents(t.grossAmount408) - D.cents(d)
        )
          throw Error('خصم حركة الخزينة لا يطابق النقد الفعلي');
        if (['collection', 'supplier_payment'].includes(t.type) && d > 0) {
          const a = (state.adjustments || []).find((a) => a.id === t.settlementAdjustment408);
          if (
            !a ||
            a.treasuryId !== t.id ||
            a.party !== (t.type === 'collection' ? 'client' : 'supplier') ||
            a.partyId !== (t.clientId || t.supplierId) ||
            (a.orderId || null) !== (t.orderId || null) ||
            D.cents(a.credit) !== D.cents(d) ||
            Number(a.debit || 0) !== 0
          )
            throw Error('خصم السداد غير مرتبط بتسوية الحساب الصحيحة');
        }
      }
    for (const a of state.adjustments || [])
      if (
        a.discount408 &&
        !a.treasuryId &&
        (D.cents(a.credit) !== D.cents(a.grossAmount408) ||
          D.cents(D.discount(a.grossAmount408, a.discountType, a.discountValue)) !== D.cents(a.credit))
      )
        throw Error('تسوية كاملة غير متطابقة');
    for (const a of state.adjustments || [])
      if (
        a.discount408 &&
        a.treasuryId &&
        !state.treasury?.some((t) => t.id === a.treasuryId && t.settlementAdjustment408 === a.id)
      )
        throw Error('تسوية الخصم فقدت حركة الخزينة؛ عدّلها من الحركة الأصلية');
  }
  const rawBalance = balance;
  function netBalance(s, party, id) {
    const P = typeof module === 'object' ? require('./party-ledger-411.js') : globalThis.PartyLedger411;
    return P
      ? P.balances(s)[party === 'client' ? 'clients' : 'suppliers'].get(id) || 0
      : rawBalance(s, party, id);
  }
  return { plan, validate, balance: netBalance };
});
