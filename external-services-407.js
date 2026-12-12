(function (root, factory) {
  const api = factory(
    typeof module === 'object' ? require('./accounting-math-401.js') : root.AccountingMath401,
    typeof module === 'object' ? require('./service-payments-401.js') : root.ServicePayments401
  );
  if (typeof module === 'object') module.exports = api;
  else root.ExternalServices407 = api;
})(globalThis, function (M, Payments) {
  'use strict';
  const Ref =
    typeof module === 'object'
      ? require('./document-reference-409.js')
      : globalThis.DocumentReference409;
  const D = typeof module === 'object' ? require('./discounts-408.js') : globalThis.Discounts408;
  const external = (s) => s.external407 === true && s.kind === 'received' && s.partyType === 'supplier';
  const cents = (v) => Number(M.scaled(v, 2));
  function date(value) {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      new Date(value + 'T12:00:00Z').toISOString().slice(0, 10) !== value
    )
      throw Error('تاريخ غير صالح');
    return value;
  }
  function lines(raw) {
    if (!Array.isArray(raw) || !raw.length || raw.length > 100) throw Error('أضف من 1 إلى 100 بند');
    return raw.map((l) => {
      const title = String(l.title || '')
          .trim()
          .slice(0, 300),
        qty = M.round(l.qty, 4),
        price = Number(l.price);
      if (!title || !(qty > 0) || qty > 1e9 || !Number.isFinite(price) || price < 0 || price > 1e9)
        throw Error('راجع بيان البند والكمية والسعر');
      const amount = M.lineTotal(qty, price);
      if (amount > 1e12) throw Error('قيمة البند أكبر من الحد المسموح');
      const dt = l.discountType || 'amt',
        dv = Number(l.discountValue || 0),
        disc = D.discount(amount, dt, dv);
      return {
        title,
        qty,
        price,
        amount: M.round(amount - disc),
        gross408: amount,
        discount: disc,
        discountType: dt,
        discountValue: dv,
        notes: String(l.notes || '').slice(0, 1500),
        unit: String(l.unit || '').slice(0, 40),
        catalogId: String(l.catalogId || '').slice(0, 100)
      };
    });
  }
  function post(state, input) {
    const supplier = (state.suppliers || []).find((s) => s.id === input.supplierId);
    if (!supplier) throw Error('اختر موردًا مسجلًا');
    if (!input.id) throw Error('رقم مستند غير صالح');
    const old = (state.services || []).find((s) => s.id === input.id);
    if (old && !external(old)) throw Error('نوع المستند غير قابل للتعديل هنا');
    const cashRows = (state.treasury || []).filter((t) => t.serviceId === input.id),
      hasPayment = Number(old?.paid) > 0 || cashRows.length > 0;
    if (old && hasPayment && old.partyId !== supplier.id)
      throw Error(
        'لا يمكن نقل مستند له دفعات إلى مورد آخر؛ احتفظ بالمورد واراجع سندات السداد من مصدرها'
      );
    const paid = M.round(input.paid ?? old?.paid ?? 0);
    if (old && paid !== Number(old.paid || 0))
      throw Error('احتفظ بالمدفوع السابق؛ سجّل الدفعات الجديدة من التسوية');
    const detail = lines(input.lines),
      bill = D.bill(detail, { type: input.discountType || 'amt', value: input.discountValue || 0 }),
      amount = bill.total;
    if (amount < 0 || bill.gross408 <= 0 || amount > 1e12)
      throw Error('إجمالي المسحوبات يجب أن يكون أكبر من صفر');
    if (paid < 0 || paid > amount) throw Error('صافي المسحوبات لا يمكن أن يقل عن المدفوع السابق');
    const documentNo409 = Ref.validate(
      input.documentNo409 ||
        old?.documentNo409 ||
        (old ? Ref.reference(old) : Ref.next(state.services || [])),
      state.services || [],
      input.id
    );
    const rec = {
      ...old,
      id: input.id,
      documentNo409,
      date: date(input.date),
      kind: 'received',
      partyType: 'supplier',
      partyId: supplier.id,
      partyName: supplier.name,
      title: detail.map((l) => l.title + ' × ' + l.qty).join(' | '),
      amount,
      paid,
      inTreasury: true,
      notes: String(input.notes || '').slice(0, 3000),
      external407: true,
      lines407: detail,
      discountSchema408: true,
      gross408: bill.gross408,
      discount408: bill.discount,
      lineDiscount408: bill.lineDiscount408,
      invoiceDiscount408: bill.invoiceDiscount408,
      invoiceDiscountType408: input.discountType || 'amt',
      invoiceDiscountValue408: Number(input.discountValue || 0),
      paymentMethod: input.method || old?.paymentMethod || 'نقدي'
    };
    let cash = state.treasury;
    if (!old && paid > 0) {
      const temp = { treasury: [...(state.treasury || [])] };
      const t = Payments.reconcile(temp, rec, {
        date: rec.date,
        paymentDate: rec.date,
        user: input.user || ''
      });
      if (t) t.paymentMethod = rec.paymentMethod;
      cash = temp.treasury;
    }
    const next = [...(state.services || [])];
    if (old) next[next.indexOf(old)] = rec;
    else next.push(rec);
    state.treasury = cash;
    state.services = next;
    return rec;
  }
  function settle(state, input) {
    date(input.date);
    if (!(state.suppliers || []).some((s) => s.id === input.supplierId)) throw Error('اختر المورد');
    if (!input.id || (state.treasury || []).some((t) => t.settlement407 === input.id))
      throw Error('تم تسجيل هذه التسوية بالفعل؛ حدّث كشف الحساب');
    const amount = cents(input.amount);
    if (amount <= 0 || amount > 1e14) throw Error('أدخل مبلغ سداد موجبًا');
    const ids = new Set(input.ids || []);
    if (!ids.size) throw Error('لا توجد مسحوبات للتسوية');
    const rows = (state.services || []).filter((s) => ids.has(s.id));
    if (rows.length !== ids.size || rows.some((s) => !external(s) || s.partyId !== input.supplierId))
      throw Error('التسوية تشمل مستندًا غير صالح أو موردًا آخر');
    const P = typeof module === 'object' ? require('./party-ledger-411.js') : globalThis.PartyLedger411,
      allocation = P.supplierPlan(state);
    const due = rows.reduce(
      (n, s) => n + cents(s.amount) - cents(allocation.services.get(s.id) ?? s.paid),
      0
    );
    if (amount > due) throw Error('المبلغ يتجاوز متبقي المسحوبات المختارة');
    let left = amount;
    const next = {
      services: (state.services || []).map((s) => ({ ...s })),
      treasury: [...(state.treasury || [])]
    };
    const allocations = [];
    for (const row of rows.sort(
      (a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id))
    )) {
      const pay = Math.min(left, cents(row.amount) - cents(allocation.services.get(row.id) ?? row.paid));
      if (pay <= 0) continue;
      const service = next.services.find((s) => s.id === row.id);
      service.paid = (cents(service.paid) + pay) / 100;
      const t = Payments.reconcile(next, service, {
        date: input.date,
        paymentDate: input.date,
        user: input.user || '',
        id: input.id + '_' + allocations.length
      });
      if (t) {
        t.settlement407 = input.id;
        t.paymentMethod = input.method || 'نقدي';
      }
      allocations.push({ id: row.id, amount: pay / 100 });
      left -= pay;
      if (!left) break;
    }
    if (left) throw Error('تعذر توزيع مبلغ التسوية');
    state.services = next.services;
    state.treasury = next.treasury;
    return allocations;
  }
  function validate(state) {
    const seen = new Map();
    for (const s of state.services || []) {
      const no = Ref.reference(s);
      if (seen.has(no) && (s.documentNo409 || seen.get(no))) throw Error('رقم مستند مكرر');
      seen.set(no, Boolean(s.documentNo409));
    }
    for (const s of state.services || [])
      if (s.external407 === true) {
        if (!external(s) || s.inTreasury !== true) throw Error('نوع مسحوب خارجي غير صالح');
        const normalized = lines(s.lines407);
        if (
          normalized.some(
            (l, i) =>
              cents(l.amount) !== cents(s.lines407[i].amount) ||
              l.qty !== Number(s.lines407[i].qty) ||
              l.price !== Number(s.lines407[i].price)
          )
        )
          throw Error('بيانات بند المسحوبات غير متطابقة');
        const total = normalized.reduce((n, l) => n + cents(l.amount), 0);
        if (s.discountSchema408) {
          D.validateReceipt(s, s.lines407);
          if (cents(s.discount408) < 0) throw Error('خصم غير صالح');
        } else if (total !== cents(s.amount)) throw Error('بنود المسحوبات لا تطابق إجمالي المستند');
        if (s.documentNo409) Ref.validate(s.documentNo409, [], s.id);
        date(s.date);
      }
  }
  return { external, lines, post, settle, validate };
});
