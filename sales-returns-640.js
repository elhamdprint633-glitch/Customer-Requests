(function (root, factory) {
  const api = factory(
    typeof module === 'object' ? require('./accounting-math-401.js') : root.AccountingMath401,
    typeof module === 'object' ? require('./party-ledger-411.js') : root.PartyLedger411,
    typeof module === 'object' ? require('./settlement-150-model.js') : root.Settlement150
  );
  if (typeof module === 'object') module.exports = api;
  else root.SalesReturns640 = api;
})(globalThis, function (M, P, S) {
  'use strict';
  const clone = (o) => JSON.parse(JSON.stringify(o)),
    C = (v) => M.scaled(v || 0, 2),
    Q = (v) => M.scaled(v || 0, 4),
    cash = (n) => Number(n) / 100,
    qty = (n) => Number(n) / 10000,
    rows = (s, k) => s[k] || [],
    equal = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  function need(ok, msg) {
    if (!ok) throw Error(msg);
  }
  function shares(total, weights) {
    const sum = weights.reduce((a, b) => a + b, 0n);
    if (!sum) return weights.map(() => 0n);
    let before = 0n,
      allocated = 0n;
    return weights.map((w) => {
      before += w;
      const target = (total * before + sum / 2n) / sum,
        result = target - allocated;
      allocated = target;
      return result;
    });
  }
  function source(o) {
    return clone(
      Object.fromEntries(
        [
          'id',
          'orderNo',
          'date',
          'clientId',
          'lines',
          'quantity',
          'jobType',
          'subtotal',
          'discount',
          'invDiscount',
          'total',
          'paid',
          'stockUsed',
          'costSnapshot149',
          'extraDeduct',
          'paymentMethod',
          'paymentParts149'
        ]
          .filter((k) => o[k] !== undefined)
          .map((k) => [k, o[k]])
      )
    );
  }
  function sourceLines(o) {
    return o.lines?.length
      ? o.lines
      : [
          {
            desc: o.jobType || 'فاتورة سابقة',
            qty: o.quantity || 1,
            price: Number(o.total) / Number(o.quantity || 1),
            amount: o.total
          }
        ];
  }
  function discountIndex(s) {
    const canceled650 = new Set(
      rows(s, 'corrections650')
        .filter((n) => n.collection === 'treasury')
        .map((n) => n.recordId)
    );
    const clean = {
        ...s,
        adjustments: rows(s, 'adjustments').filter(
          (a) => !a.salesReturnId640 && !canceled650.has(a.treasuryId)
        )
      },
      plan = S.plan(clean),
      index = new Map();
    for (const a of clean.adjustments)
      if (a.party === 'client' && a.discount408)
        for (const part of plan.allocations.get('adjustment:' + a.id)?.parts || [])
          if (part.type === 'invoice')
            index.set(part.targetId, (index.get(part.targetId) || 0n) + C(part.amount));
    return index;
  }
  function discountTotal(s, o, index) {
    return (index || discountIndex(s)).get(o.id) || 0n;
  }
  function budgets(s, o, index) {
    const ls = sourceLines(o),
      base = ls.map((l) => C(l.amount ?? M.lineTotal(l.qty, l.price)));
    const sum = base.reduce((n, v) => n + v, 0n),
      global = sum - C(o.total),
      eligible = ls.map((l, i) => (C(l.discount) > 0n ? 0n : base[i])),
      eligibleSum = eligible.reduce((n, v) => n + v, 0n),
      discounts = global >= 0n && global <= eligibleSum ? shares(global, eligible) : null,
      invoice = discounts ? base.map((v, i) => v - discounts[i]) : shares(C(o.total), base),
      d = discountTotal(s, o, index);
    need(d <= C(o.total), 'خصومات التسوية تتجاوز قيمة الفاتورة');
    return shares(C(o.total) - d, invoice);
  }
  function prior(s, id) {
    return rows(s, 'salesReturns640').filter((r) => r.orderId === id);
  }
  function availability(s, id) {
    const o = rows(s, 'orders').find((o) => o.id === id);
    need(o, 'الفاتورة الأصلية غير موجودة');
    const notes = prior(s, id),
      ls = sourceLines(o),
      budget = budgets(s, o);
    return {
      order: o,
      lines: ls.map((l, index) => {
        const old = notes.flatMap((r) => r.lines).filter((l) => l.index === index);
        return {
          ...l,
          index,
          remainingQty: qty(Q(l.qty) - old.reduce((n, l) => n + Q(l.qty), 0n)),
          credited: cash(old.reduce((n, l) => n + C(l.amount), 0n)),
          budget: cash(budget[index])
        };
      }),
      stock: (o.stockUsed || []).map((l) => {
        const returned = notes
          .flatMap((n) => n.stock)
          .filter((x) => x.itemId === l.itemId)
          .reduce((n, x) => n + Q(x.qty), 0n);
        const cost = (o.costSnapshot149 || []).find((x) => x.itemId === l.itemId)?.unitCost;
        return { ...l, remainingQty: qty(Q(l.qty) - returned), unitCost: cost ?? null };
      })
    };
  }
  function plan(s, input) {
    const av = availability(s, input.orderId),
      o = av.order;
    need(!['ملغي', 'ملغاة'].includes(o.status), 'لا يمكن تسجيل مرتجع لفاتورة ملغاة');
    need(
      typeof input.id === 'string' && input.id && !prior(s, o.id).some((n) => n.id === input.id),
      'رقم المرتجع غير صالح أو مكرر'
    );
    need(!rows(s, 'salesReturns640').some((n) => n.id === input.id), 'رقم المرتجع مكرر');
    need(
      /^\d{4}-\d{2}-\d{2}$/.test(input.date) && input.date >= String(o.date).slice(0, 10),
      'تاريخ المرتجع يجب ألا يسبق الفاتورة'
    );
    const old = prior(s, o.id),
      seen = new Set(),
      lines = [];
    for (const requested of input.lines || []) {
      const i = requested.index,
        l = av.lines[i];
      need(Number.isInteger(i) && l && !seen.has(i), 'بند المرتجع غير صالح أو مكرر');
      seen.add(i);
      need(
        Number.isFinite(Number(requested.qty)) &&
          Math.abs(Number(requested.qty) - M.round(requested.qty, 4)) < 1e-10,
        'الكمية تقبل أربع منازل عشرية كحد أقصى'
      );
      const q = Q(requested.qty);
      need(q > 0n && q <= Q(l.remainingQty), 'الكمية المرتجعة أكبر من المتبقي من البند');
      const prevQ = Q(l.qty) - Q(l.remainingQty),
        budget = C(l.budget),
        target = (budget * (prevQ + q) + Q(l.qty) / 2n) / Q(l.qty),
        amount = target - C(l.credited);
      need(amount >= 0n, 'خصم التسوية اللاحق يحتاج مراجعة قيمة المرتجع قبل الاعتماد');
      lines.push({
        index: i,
        basis640: l.budget,
        previousQty640: qty(prevQ),
        previousCredit640: l.credited,
        desc: String(l.desc || o.jobType || 'بند'),
        qty: qty(q),
        amount: cash(amount),
        price: cash(amount) / qty(q),
        itemId: l.itemId || '',
        unit: l.unit || '',
        notes: l.notes || ''
      });
    }
    need(lines.length, 'حدد كمية مرتجعة لبند واحد على الأقل');
    const total = lines.reduce((n, l) => n + C(l.amount), 0n);
    need(total >= 0n, 'قيمة المرتجع غير صالحة');
    const stock = [],
      stockSeen = new Set();
    for (const requested of input.stock || []) {
      const l = av.stock.find((l) => l.itemId === requested.itemId),
        item = rows(s, 'items').find((i) => i.id === requested.itemId);
      need(l && item && !stockSeen.has(item.id), 'خامة المرتجع غير موجودة أو مكررة');
      stockSeen.add(item.id);
      need(
        Number.isFinite(Number(requested.qty)) &&
          Math.abs(Number(requested.qty) - M.round(requested.qty, 4)) < 1e-10,
        'الكمية تقبل أربع منازل عشرية كحد أقصى'
      );
      const q = Q(requested.qty);
      need(q > 0n && q <= Q(l.remainingQty), 'كمية الخامة تتجاوز ما استُهلك أصلًا أو أُعيد سابقًا');
      need(
        l.unitCost !== null && Number.isFinite(Number(l.unitCost)) && Number(l.unitCost) >= 0,
        'التكلفة التاريخية لهذه الخامة غير مسجلة؛ يمكن إصدار الإشعار دون إعادة مخزون'
      );
      const selectedForItem = lines
          .filter((x) => x.itemId === item.id)
          .reduce((n, x) => n + Q(x.qty), 0n),
        hasDirect = sourceLines(o).some((x) => x.itemId === item.id && x.kind !== 'service');
      if (hasDirect)
        need(q <= selectedForItem, 'كمية الصنف المعاد للمخزن تتجاوز كميته المرتجعة في الإشعار');
      stock.push({
        itemId: item.id,
        itemName: item.name,
        qty: qty(q),
        unitCost: Number(l.unitCost),
        unit: item.unit || ''
      });
    }
    const client = rows(s, 'clients').find((c) => c.id === o.clientId),
      id = input.id,
      no = 'RT-' + String(rows(s, 'salesReturns640').length + 1).padStart(6, '0'),
      date = input.date,
      refund = input.refund === 'all' ? total : C(input.refund || 0);
    need(refund >= 0n && refund <= total, 'الرد النقدي يجب ألا يتجاوز صافي المرتجع');
    need(client || !o.clientId, 'العميل الأصلي غير موجود');
    const current = client ? C(P.balances(s).clients.get(client.id) || 0) : 0n,
      limit = client ? (total - current > 0n ? total - current : 0n) : total;
    need(
      refund <= limit,
      'الرد النقدي يتجاوز الرصيد الدائن المتاح بعد المرتجع؛ استخدم الخصم من الحساب للمبلغ الباقي'
    );
    if (!client) need(refund === total, 'مرتجع البيع النقدي يُرد نقدًا بالكامل');
    need(!refund || String(input.method || '').trim(), 'اختر طريقة رد المبلغ');
    const note = {
      id,
      no,
      date,
      createdAt: input.createdAt || new Date().toISOString(),
      orderId: o.id,
      orderNo: o.orderNo,
      clientId: o.clientId || '',
      clientName: o.clientName || 'عميل نقدي',
      source640: source(o),
      lines,
      stock,
      total: cash(total),
      refund: cash(refund),
      credit: cash(total - refund),
      method: refund ? String(input.method).slice(0, 80) : '',
      reason: String(input.reason || '')
        .trim()
        .slice(0, 1000),
      user: String(input.user || '').slice(0, 160)
    };
    need(note.reason, 'اكتب سبب المرتجع');
    return { note, ...postings(note) };
  }
  function postings(n) {
    const adjustments = [];
    if (n.clientId) {
      const common = {
        date: n.date,
        party: 'client',
        partyId: n.clientId,
        salesReturnId640: n.id,
        user: n.user
      };
      adjustments.push({
        ...common,
        id: n.id + ':credit',
        debit: 0,
        credit: n.total,
        desc: 'إشعار دائن مرتجع مبيعات ' + n.no + ' — فاتورة #' + n.orderNo
      });
      if (n.refund)
        adjustments.push({
          ...common,
          id: n.id + ':refund',
          debit: n.refund,
          credit: 0,
          desc: 'رد نقدي للعميل مقابل المرتجع ' + n.no
        });
    }
    const treasury = n.refund
      ? [
          {
            id: n.id + ':cash',
            date: n.date,
            type: 'sales_return_refund',
            kind: 'sales_return_refund',
            salesReturnId640: n.id,
            clientId: n.clientId || '',
            desc: 'رد مرتجع مبيعات ' + n.no + ' — فاتورة #' + n.orderNo,
            inAmount: 0,
            outAmount: n.refund,
            paymentMethod: n.method,
            user: n.user
          }
        ]
      : [];
    return { adjustments, treasury };
  }
  function apply(s, p) {
    const before = clone(s);
    try {
      s.salesReturns640 ||= [];
      s.adjustments ||= [];
      for (const l of p.note.stock) {
        const i = s.items.find((i) => i.id === l.itemId);
        i.avgCost166 = M.returnedAverage(i, l.qty, l.unitCost);
        i.qty = M.round(Number(i.qty) + l.qty, 4);
        delete i.lastActualCount;
      }
      s.salesReturns640.push(clone(p.note));
      s.adjustments.push(...clone(p.adjustments));
      s.treasury.push(...clone(p.treasury));
      validate(s);
      return p.note;
    } catch (e) {
      for (const k of Object.keys(s)) delete s[k];
      Object.assign(s, before);
      throw e;
    }
  }
  function validate(s) {
    const ids = new Set(),
      byOrder = new Map(),
      orderIndex = new Map(rows(s, 'orders').map((o) => [o.id, o])),
      discountMap = rows(s, 'salesReturns640').length ? discountIndex(s) : new Map(),
      postIndex = { adjustments: new Map(), treasury: new Map() };
    for (const k of ['adjustments', 'treasury'])
      for (const x of rows(s, k))
        if (x.salesReturnId640) {
          const group = postIndex[k].get(x.salesReturnId640) || [];
          group.push(x);
          postIndex[k].set(x.salesReturnId640, group);
        }
    for (const n of rows(s, 'salesReturns640')) {
      need(n && typeof n.id === 'string' && n.id && !ids.has(n.id), 'رقم مرتجع مكرر أو غير صالح');
      ids.add(n.id);
      const o = orderIndex.get(n.orderId);
      need(o && equal(source(o), n.source640), 'لا يمكن تعديل أو حذف أصل فاتورة لها مرتجع معتمد');
      need(
        n.clientId === (o.clientId || '') && n.orderNo === o.orderNo,
        'مرجع عميل أو فاتورة المرتجع غير متطابق'
      );
      need(
        Array.isArray(n.lines) && n.lines.length && Array.isArray(n.stock),
        'تفاصيل المرتجع غير صالحة'
      );
      for (const key of ['total', 'refund', 'credit'])
        need(
          Number.isFinite(Number(n[key])) && Number(n[key]) === M.round(n[key], 2),
          'مبلغ المرتجع يقبل منزلتين عشريتين'
        );
      let sum = 0n;
      const li = new Set();
      for (const l of n.lines) {
        need(
          Number(l.qty) === M.round(l.qty, 4) && Number(l.amount) === M.round(l.amount, 2),
          'كمية أو قيمة بند المرتجع غير صالحة'
        );
        need(
          Number.isInteger(l.index) &&
            sourceLines(o)[l.index] &&
            !li.has(l.index) &&
            Q(l.qty) > 0n &&
            C(l.amount) >= 0n,
          'بند مرتجع غير صالح'
        );
        li.add(l.index);
        sum += C(l.amount);
      }
      need(
        sum === C(n.total) && C(n.total) >= 0n && C(n.refund) >= 0n && C(n.refund) + C(n.credit) === sum,
        'قيمة المرتجع أو تسويته غير متطابقة'
      );
      const expected = postings(n);
      for (const k of ['adjustments', 'treasury'])
        need(equal(postIndex[k].get(n.id) || [], expected[k]), 'قيود المرتجع أو رد الخزينة غير متطابقة');
      if (!byOrder.has(o.id)) byOrder.set(o.id, []);
      byOrder.get(o.id).push(n);
    }
    for (const k of ['adjustments', 'treasury'])
      for (const x of rows(s, k))
        if (x.salesReturnId640) need(ids.has(x.salesReturnId640), 'قيد مرتبط بمرتجع غير موجود');
    for (const [id, notes] of byOrder) {
      const o = orderIndex.get(id),
        ls = sourceLines(o),
        budget = budgets(s, o, discountMap),
        originalBudget = budgets(s, o, new Map()),
        cumulativeQty = new Map(),
        cumulativeCredit = new Map();
      for (const note of notes)
        for (const line of note.lines) {
          const beforeQ = cumulativeQty.get(line.index) || 0n,
            beforeC = cumulativeCredit.get(line.index) || 0n,
            basis = C(line.basis640);
          need(
            line.basis640 !== undefined &&
              basis >= 0n &&
              basis <= originalBudget[line.index] &&
              Q(line.previousQty640) === beforeQ &&
              C(line.previousCredit640) === beforeC,
            'أساس قيمة المرتجع أو تسلسله لا يطابق الفاتورة'
          );
          const expected =
            (basis * (beforeQ + Q(line.qty)) + Q(ls[line.index].qty) / 2n) / Q(ls[line.index].qty) -
            beforeC;
          need(C(line.amount) === expected, 'قيمة البند المرتجع لا تطابق كميته وصافيه التاريخي');
          cumulativeQty.set(line.index, beforeQ + Q(line.qty));
          cumulativeCredit.set(line.index, beforeC + C(line.amount));
        }
      for (let i = 0; i < ls.length; i++) {
        const all = notes.flatMap((n) => n.lines).filter((l) => l.index === i);
        need(
          all.reduce((n, l) => n + Q(l.qty), 0n) <= Q(ls[i].qty),
          'إجمالي الكمية المرتجعة يتجاوز المبيع'
        );
        need(
          all.reduce((n, l) => n + C(l.amount), 0n) <= budget[i],
          'قيمة المرتجعات تتجاوز صافي البند بعد خصومات التسوية'
        );
      }
      const stocks = notes.flatMap((n) => n.stock),
        seen = new Set();
      for (const n of notes) {
        seen.clear();
        for (const st of n.stock) {
          need(Number(st.qty) === M.round(st.qty, 4), 'كمية الخامة تقبل أربع منازل عشرية');
          need(!seen.has(st.itemId), 'خامة مكررة في المرتجع');
          seen.add(st.itemId);
          const hist = (o.costSnapshot149 || []).find((x) => x.itemId === st.itemId);
          need(
            hist && Number(hist.unitCost) === Number(st.unitCost) && Q(st.qty) > 0n,
            'التكلفة أو الكمية التاريخية للخامة غير صحيحة'
          );
        }
      }
      for (const st of stocks) {
        const original = (o.stockUsed || [])
          .filter((x) => x.itemId === st.itemId)
          .reduce((n, x) => n + Q(x.qty), 0n);
        need(
          stocks.filter((x) => x.itemId === st.itemId).reduce((n, x) => n + Q(x.qty), 0n) <= original,
          'الخامات المرتجعة تتجاوز استهلاك الفاتورة'
        );
      }
    }
    return true;
  }
  function assertTransition(before, after) {
    const afterIndex = new Map(rows(after, 'salesReturns640').map((n) => [n.id, n]));
    for (const n of rows(before, 'salesReturns640'))
      need(equal(n, afterIndex.get(n.id)), 'المرتجع المعتمد مستند ثابت؛ لا يمكن حذفه أو تعديل قيوده');
    const oldIds = new Set(rows(before, 'salesReturns640').map((n) => n.id));
    const added = rows(after, 'salesReturns640').filter((n) => !oldIds.has(n.id));
    if (!added.length) return true;
    const work = clone(before);
    for (const n of added) {
      const p = plan(work, {
        ...n,
        lines: n.lines.map((l) => ({ index: l.index, qty: l.qty })),
        stock: n.stock.map((l) => ({ itemId: l.itemId, qty: l.qty }))
      });
      need(equal(p.note, n), 'تفاصيل المرتجع لا تطابق الفاتورة الأصلية');
      apply(work, p);
    }
    for (const item of work.items || []) {
      const actual = rows(after, 'items').find((i) => i.id === item.id);
      need(
        actual &&
          Q(item.qty) === Q(actual.qty) &&
          M.scaled(item.avgCost166 ?? item.buyPrice ?? 0, 4) ===
            M.scaled(actual.avgCost166 ?? actual.buyPrice ?? 0, 4),
        'حركة مخزون المرتجع أو متوسط التكلفة غير متطابق'
      );
    }
    return true;
  }
  return {
    plan,
    apply,
    validate,
    assertTransition,
    availability,
    source,
    sourceLines,
    discountTotal,
    discountIndex
  };
});
