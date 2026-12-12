(function (root, factory) {
  const api = factory(
    typeof module === 'object' ? require('./accounting-math-401.js') : root.AccountingMath401,
    typeof module === 'object' ? require('./party-ledger-411.js') : root.PartyLedger411
  );
  if (typeof module === 'object') module.exports = api;
  else root.Corrections650 = api;
})(globalThis, function (M, P) {
  'use strict';
  const clone = (x) => JSON.parse(JSON.stringify(x)),
    C = (x) => M.scaled(x || 0, 2),
    cash = (x) => Number(x) / 100,
    rows = (s, k) => s[k] || [],
    same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null),
    need = (ok, msg) => {
      if (!ok) throw Error(msg);
    };
  const collections = ['treasury', 'adjustments', 'purchases', 'services', 'costs149', 'waste149'];
  function postings(n) {
    return clone(n.postings);
  }
  function plan(s, input) {
    const k = input.collection,
      id = String(input.recordId || ''),
      source = rows(s, k).find((x) => x.id === id);
    need(collections.includes(k) && source, 'اختر مصدرًا صالحًا للتصحيح');
    const priorReturns = rows(s, 'corrections650').filter(
      (n) => n.collection === k && n.recordId === id
    );
    const isReturn = k === 'purchases' && input.purchaseReturnQty != null;
    need(
      priorReturns.every((n) => isReturn && n.purchaseReturnQty != null),
      'تم عكس هذا المستند سابقًا'
    );
    need(
      typeof input.id === 'string' &&
        input.id &&
        !rows(s, 'corrections650').some((n) => n.id === input.id),
      'رقم التصحيح مكرر'
    );
    need(
      !source.correctionId650 && !source.salesReturnId640,
      'افتح المستند الأصلي؛ لا يجوز عكس قيد آلي منفرد'
    );
    const reason = String(input.reason || '')
      .trim()
      .slice(0, 1000);
    need(reason, 'اكتب سبب التصحيح');
    need(
      /^\d{4}-\d{2}-\d{2}$/.test(input.date) &&
        input.date >= String(source.date || source.at || '').slice(0, 10),
      'تاريخ التصحيح يجب ألا يسبق المصدر'
    );
    const n = {
        id: input.id,
        no: 'CR-' + String(rows(s, 'corrections650').length + 1).padStart(6, '0'),
        date: input.date,
        createdAt: input.createdAt || new Date().toISOString(),
        collection: k,
        recordId: id,
        source: clone(source),
        reason,
        user: String(input.user || ''),
        userId: String(input.userId || ''),
        refund: cash(C(input.refund)),
        method: String(input.method || 'نقدي').slice(0, 80),
        postings: { adjustments: [], treasury: [], stock: [] }
      },
      p = n.postings;
    function adjust(party, partyId, value, label) {
      if (!partyId || !value) return;
      p.adjustments.push({
        id: n.id + ':a' + p.adjustments.length,
        date: n.date,
        party,
        partyId,
        debit: value > 0n ? cash(value) : 0,
        credit: value < 0n ? cash(-value) : 0,
        desc: label + ' — ' + n.no,
        correctionId650: n.id,
        user: n.user
      });
    }
    function money(value, label) {
      if (!value) return;
      p.treasury.push({
        id: n.id + ':cash',
        date: n.date,
        type: 'correction650',
        kind: 'correction650',
        inAmount: value > 0n ? cash(value) : 0,
        outAmount: value < 0n ? cash(-value) : 0,
        desc: label + ' — ' + n.no,
        paymentMethod: n.method,
        correctionId650: n.id,
        user: n.user
      });
    }
    let max = 0n;
    if (k === 'treasury') {
      need(!source.orderId || source.kind === 'payment', 'عربون الفاتورة يُصحح من مرتجع المبيعات');
      need(
        !source.purchaseId &&
          !source.serviceId &&
          !['deposit', 'purchase_payment', 'service_payment'].includes(source.kind),
        'القيد مرتبط بوارد أو خدمة؛ اعكس المستند الأصلي'
      );
      need(
        !rows(s, 'costs149').some((c) => !c.voidAt && c.treasuryId === id),
        'المصروف مرتبط بتكلفة تشغيل؛ صححه من سجل التكلفة'
      );
      const value = C(source.inAmount) - C(source.outAmount);
      money(-value, 'عكس حركة خزينة');
      if (source.type === 'collection')
        adjust('client', source.clientId, C(source.inAmount) + C(source.discount408), 'عكس تحصيل وخصمه');
      if (source.type === 'supplier_payment')
        adjust(
          'supplier',
          source.supplierId,
          C(source.outAmount) + C(source.discount408),
          'عكس سداد وخصمه'
        );
      need(!C(input.refund), 'حركة الخزينة تُعكس بقيمتها الفعلية دون مبلغ رد إضافي');
    } else if (k === 'adjustments') {
      need(
        !source.discount408 && !source.salesReturnId640,
        'التسوية مرتبطة بمستند؛ افتح حركة السداد أو المرتجع'
      );
      adjust(source.party, source.partyId, C(source.credit) - C(source.debit), 'عكس تسوية يدوية');
      need(!C(input.refund), 'التسوية اليدوية لا تنشئ ردًا نقديًا');
    } else if (k === 'purchases') {
      const item = rows(s, 'items').find((i) => i.id === source.itemId);
      need(item, 'صنف الوارد غير موجود');
      let returnedValue = C(source.total),
        stockRecord = source;
      if (isReturn) {
        const ordered = M.scaled(source.qty, 4),
          qty = M.scaled(input.purchaseReturnQty, 4);
        const used = priorReturns.reduce((v, n) => v + M.scaled(n.purchaseReturnQty, 4), 0n);
        need(
          ordered > 0n && qty > 0n && qty + used <= ordered,
          'الكمية أكبر من المتاح للرد أو تساوي صفرًا'
        );
        need(
          !priorReturns.some((n) => n.date > input.date),
          'تاريخ المرتجع يسبق آخر مرتجع مسجل لهذا الوارد'
        );
        const proportion = (q) => (C(source.total) * q + ordered / 2n) / ordered;
        returnedValue = proportion(used + qty) - proportion(used);
        n.purchaseReturnQty = Number(qty) / 10000;
        n.returnValue = cash(returnedValue);
        n.no =
          'PR-' +
          String(
            rows(s, 'corrections650').filter((x) => x.purchaseReturnQty != null).length + 1
          ).padStart(6, '0');
        stockRecord = { ...source, qty: n.purchaseReturnQty, total: n.returnValue };
      }
      const rev = M.reversePurchase(item, stockRecord);
      p.stock.push({
        itemId: item.id,
        beforeQty: item.qty,
        beforeCost: item.avgCost166 ?? item.buyPrice ?? 0,
        qty: rev.qty,
        average: rev.average
      });
      adjust(
        'supplier',
        source.supplierId,
        -returnedValue,
        isReturn ? 'مرتجع مشتريات' : 'إلغاء مديونية الوارد'
      );
      const after = clone(s);
      after.adjustments = [...rows(after, 'adjustments'), ...p.adjustments];
      const b = C(P.balances(after).suppliers.get(source.supplierId) || 0);
      max = b < 0n ? -b : 0n;
      if (max > returnedValue) max = returnedValue;
      need(
        C(input.refund) >= 0n && C(input.refund) <= max,
        'رد المورد يتجاوز الرصيد الدائن المتاح بعد عكس الوارد'
      );
      money(
        C(input.refund),
        isReturn ? 'مبلغ مسترد من المورد مقابل مرتجع مشتريات' : 'رد من المورد مقابل إلغاء الوارد'
      );
      adjust('supplier', source.supplierId, C(input.refund), 'إثبات الرد من المورد');
    } else if (k === 'services') {
      const sign = (source.partyType === 'client') === (source.kind === 'provided') ? 1n : -1n,
        amount = C(source.amount);
      adjust(source.partyType, source.partyId, -sign * amount, 'عكس خدمة أو مسحوبات');
      const after = clone(s);
      after.adjustments = [...rows(after, 'adjustments'), ...p.adjustments];
      const b = C(
        P.balances(after)[source.partyType === 'client' ? 'clients' : 'suppliers'].get(source.partyId) ||
          0
      );
      max = -sign * b;
      if (max < 0n) max = 0n;
      if (max > amount) max = amount;
      need(
        C(input.refund) >= 0n && C(input.refund) <= max,
        'الرد النقدي يتجاوز رصيد الطرف المتاح بعد العكس'
      );
      money((source.kind === 'provided' ? -1n : 1n) * C(input.refund), 'رد مقابل عكس خدمة');
      adjust(source.partyType, source.partyId, sign * C(input.refund), 'إثبات الرد النقدي للخدمة');
    } else if (k === 'costs149') {
      need(!source.voidAt, 'التكلفة ملغاة بالفعل');
      if (source.treasuryId && source.mode === 'pay') {
        const t = rows(s, 'treasury').find((t) => t.id === source.treasuryId);
        need(t && C(t.outAmount) === C(source.amount), 'مصروف التكلفة غير متطابق');
        money(C(t.outAmount), 'استرداد مصروف تكلفة تشغيل');
        n.linkedTreasury = clone(t);
      }
      need(!C(input.refund), 'يُعكس مصروف التكلفة بقيمته المسجلة');
    } else if (k === 'waste149') {
      need(!source.voidAt, 'الهالك ملغى بالفعل');
      const item = rows(s, 'items').find((i) => i.id === source.itemId);
      need(item, 'خامة الهالك غير موجودة');
      need(Number.isFinite(Number(source.unitCost)), 'تكلفة الهالك التاريخية غير معروفة');
      p.stock.push({
        itemId: item.id,
        beforeQty: item.qty,
        beforeCost: item.avgCost166 ?? item.buyPrice ?? 0,
        qty: M.round(Number(item.qty) + Number(source.qty), 4),
        average: M.returnedAverage(item, source.qty, source.unitCost)
      });
      need(!C(input.refund), 'عكس الهالك يُعيد المخزون دون قيد نقدي');
    }
    if (p.treasury.length) need(n.method.trim(), 'اختر طريقة الحركة النقدية');
    return n;
  }
  function apply(s, n) {
    s.corrections650 ||= [];
    s.adjustments ||= [];
    s.treasury ||= [];
    s.corrections650.push(clone(n));
    s.adjustments.push(...clone(n.postings.adjustments));
    s.treasury.push(...clone(n.postings.treasury));
    for (const x of n.postings.stock) {
      const i = s.items.find((i) => i.id === x.itemId);
      i.qty = x.qty;
      i.avgCost166 = x.average;
      delete i.lastActualCount;
    }
    return n;
  }
  function assertTransition(prior, next) {
    const old = new Map(rows(prior, 'corrections650').map((n) => [n.id, n])),
      fresh = rows(next, 'corrections650').filter((n) => !old.has(n.id));
    for (const n of rows(prior, 'corrections650'))
      need(
        same(
          n,
          rows(next, 'corrections650').find((x) => x.id === n.id)
        ),
        'مستندات التصحيح نهائية؛ لا تُعدل ولا تُحذف'
      );
    const work = clone(prior);
    for (const n of fresh) {
      const expected = plan(work, n);
      need(same(expected, n), 'مستند التصحيح لا يطابق أثره المحاسبي');
      apply(work, n);
    }
    for (const n of rows(next, 'corrections650')) {
      need(
        same(
          n.source,
          rows(next, n.collection).find((x) => x.id === n.recordId)
        ),
        'لا يجوز تعديل أو حذف مصدر تم عكسه'
      );
      for (const k of ['adjustments', 'treasury'])
        for (const p of n.postings[k])
          need(
            same(
              p,
              rows(next, k).find((x) => x.id === p.id)
            ),
            'قيد التصحيح غير متطابق أو محذوف'
          );
      if (n.linkedTreasury)
        need(
          same(
            n.linkedTreasury,
            rows(next, 'treasury').find((t) => t.id === n.linkedTreasury.id)
          ),
          'لا يجوز تعديل مصروف تكلفة معكوسة'
        );
    }
    for (const id of new Set(fresh.flatMap((n) => n.postings.stock.map((x) => x.itemId)))) {
      const a = work.items.find((x) => x.id === id),
        b = next.items.find((x) => x.id === id);
      need(
        b && Number(a.qty) === Number(b.qty) && Number(a.avgCost166) === Number(b.avgCost166),
        'رصيد وقيمة المخزون لا يطابقان التصحيح'
      );
    }
    const known = new Set(rows(next, 'corrections650').map((n) => n.id));
    for (const k of ['treasury', 'adjustments'])
      for (const r of rows(next, k))
        if (r.correctionId650)
          need(
            known.has(r.correctionId650) &&
              rows(next, 'corrections650')
                .find((n) => n.id === r.correctionId650)
                .postings[k].some((p) => same(p, r)),
            'قيد تصحيح بلا مستند معتمد'
          );
    return true;
  }
  function reversed(s, k, id) {
    return rows(s, 'corrections650').some((n) => n.collection === k && n.recordId === id);
  }
  return { plan, apply, assertTransition, postings, reversed, collections };
});
