(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AccountingAudit153 = api;
})(typeof window === 'object' ? window : globalThis, function (root) {
  'use strict';
  const money = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
  };
  const arr = (s, k) => (Array.isArray(s?.[k]) ? s[k] : []);
  const idset = (rows) => new Set(rows.map((x) => String(x?.id ?? '')));
  const okNum = (v) => v === undefined || v === null || v === '' || Number.isFinite(Number(v));
  const nonNeg = (v) => okNum(v) && (v === undefined || v === null || v === '' || Number(v) >= 0);
  function inspect(s) {
    const out = [],
      seen = new Set(),
      push = (severity, category, code, ref, message) =>
        out.push({ severity, category, code, ref: String(ref ?? ''), message });
    if (!s || typeof s !== 'object') {
      push('error', 'البيانات', 'state.invalid', '', 'هيكل بيانات البرنامج غير صالح');
      return {
        issues: out,
        summary: {
          items: 0,
          stockQty: 0,
          stockValue: 0,
          belowMin: 0,
          reservedQty: 0,
          orders: 0,
          purchases: 0,
          treasury: 0,
          clients: 0,
          suppliers: 0,
          errors: 1,
          warnings: 0
        }
      };
    }
    const collections = [
      'items',
      'orders',
      'purchases',
      'treasury',
      'clients',
      'suppliers',
      'services',
      'quotes',
      'adjustments',
      'costs149',
      'waste149',
      'shifts149',
      'reservations149',
      'stockAdjustments153'
    ];
    for (const k of collections) {
      const rows = arr(s, k),
        local = new Set();
      for (const r of rows) {
        if (!r || typeof r !== 'object') {
          push('error', 'البيانات', 'row.invalid', k, 'سجل غير صالح في ' + k);
          continue;
        }
        const id = String(r.id ?? '');
        if (!id) {
          push('warning', 'البيانات', 'id.missing', k, 'يوجد سجل بلا رقم تعريفي في ' + k);
          continue;
        }
        if (local.has(id)) push('error', 'البيانات', 'id.duplicate', id, 'رقم مكرر في ' + k + ': ' + id);
        local.add(id);
      }
    }
    const items = arr(s, 'items'),
      orders = arr(s, 'orders'),
      clients = arr(s, 'clients'),
      suppliers = arr(s, 'suppliers'),
      purchases = arr(s, 'purchases'),
      treasury = arr(s, 'treasury'),
      quotes = arr(s, 'quotes');
    const itemIds = idset(items),
      orderIds = idset(orders),
      clientIds = idset(clients),
      supplierIds = idset(suppliers),
      purchaseIds = idset(purchases),
      quoteIds = idset(quotes);
    const itemCodes = new Map();
    for (const item of items) {
      const code = String(item.code || '')
        .trim()
        .toLocaleUpperCase('en');
      if (code) {
        if (itemCodes.has(code))
          push('error', 'المخزون', 'stock.code_duplicate', item.id, 'كود صنف مكرر: ' + code);
        else itemCodes.set(code, item.id);
      }
    }
    let stockValue = 0,
      stockQty = 0,
      belowMin = 0,
      reservedQty = 0,
      receivables = 0,
      clientCredits = 0,
      payables = 0,
      supplierCredits = 0;
    for (const i of items) {
      const q = Number(i.qty ?? 0),
        bp = Number(i.avgCost166 ?? i.buyPrice ?? 0),
        sp = Number(i.sellPrice ?? 0),
        min = Number(i.minQty ?? 0);
      if (!Number.isFinite(q) || q < 0)
        push('error', 'المخزون', 'stock.qty', i.id, 'رصيد مخزون سالب أو غير رقمي: ' + (i.name || i.id));
      if (!nonNeg(i.buyPrice) || !nonNeg(i.sellPrice) || !nonNeg(i.minQty))
        push(
          'error',
          'المخزون',
          'stock.values',
          i.id,
          'سعر شراء أو بيع أو حد طلب غير صالح: ' + (i.name || i.id)
        );
      if (Number.isFinite(q) && q >= 0) {
        stockQty += q;
        if (Number.isFinite(bp) && bp >= 0) stockValue += q * bp;
        if (q <= min) belowMin++;
        if (q > 0 && (!Number.isFinite(bp) || bp <= 0))
          push(
            'warning',
            'المخزون',
            'stock.cost_missing',
            i.id,
            'يوجد رصيد مخزون بدون تكلفة شراء موجبة لاحتساب قيمة دقيقة: ' + (i.name || i.id)
          );
      }
      if (root.Operations149?.reserved) {
        const r = Number(root.Operations149.reserved(s, i.id)) || 0;
        reservedQty += r;
        if (Number.isFinite(q) && r > q + 0.0001)
          push(
            'error',
            'المخزون',
            'stock.reserved',
            i.id,
            'الخامات المحجوزة أكبر من الرصيد الفعلي للصنف: ' + (i.name || i.id)
          );
      }
    }
    for (const o of orders) {
      const total = Number(o.total ?? 0),
        paid = Number(o.paid ?? 0);
      if (!Number.isFinite(total) || total < 0 || !Number.isFinite(paid) || paid < 0)
        push(
          'error',
          'المبيعات',
          'invoice.amount',
          o.id,
          'إجمالي أو مدفوع الفاتورة غير صالح: #' + (o.orderNo || o.id)
        );
      if (Number.isFinite(total) && Number.isFinite(paid) && paid > total + 0.01)
        push(
          'error',
          'المبيعات',
          'invoice.overpaid',
          o.id,
          'مدفوع الفاتورة أكبر من إجماليها: #' + (o.orderNo || o.id)
        );
      if (o.clientId && !clientIds.has(String(o.clientId)))
        push(
          'error',
          'الروابط',
          'invoice.client',
          o.id,
          'فاتورة مرتبطة بعميل غير موجود: #' + (o.orderNo || o.id)
        );
      if (
        o.remaining !== undefined &&
        Number.isFinite(Number(o.remaining)) &&
        Number.isFinite(total) &&
        Number(o.remaining) < -0.01
      )
        push(
          'error',
          'المبيعات',
          'invoice.remaining_negative',
          o.id,
          'المتبقي المسجل على الفاتورة سالب: #' + (o.orderNo || o.id)
        );
      for (const l of [...arr(o, 'lines'), ...arr(o, 'stockUsed')]) {
        if (l.itemId && !itemIds.has(String(l.itemId)))
          push(
            'error',
            'الروابط',
            'invoice.item',
            o.id,
            'فاتورة مرتبطة بخامة غير موجودة: #' + (o.orderNo || o.id)
          );
        if (l.qty !== undefined && (!okNum(l.qty) || Number(l.qty) <= 0))
          push(
            'error',
            'المخزون',
            'invoice.qty',
            o.id,
            'كمية خامة غير صالحة في الفاتورة #' + (o.orderNo || o.id)
          );
        if (l.unitCost !== undefined && !nonNeg(l.unitCost))
          push(
            'error',
            'التكلفة',
            'invoice.cost',
            o.id,
            'تكلفة خامة غير صالحة في الفاتورة #' + (o.orderNo || o.id)
          );
      }
      if (o.paymentParts149?.length && root.Operations149?.split) {
        try {
          root.Operations149.split(o.paymentParts149, paid);
        } catch (e) {
          push(
            'error',
            'الخزينة',
            'invoice.payment_parts',
            o.id,
            'طرق الدفع لا تساوي المدفوع في الفاتورة #' + (o.orderNo || o.id)
          );
        }
      }
    }
    for (const p of purchases) {
      const q = Number(p.qty ?? 0),
        price = Number(p.unitPrice ?? 0),
        total = Number(p.total ?? q * price),
        paid = Number(p.paid ?? 0);
      if (
        !Number.isFinite(q) ||
        q <= 0 ||
        !Number.isFinite(price) ||
        price < 0 ||
        !Number.isFinite(total) ||
        total < 0 ||
        !Number.isFinite(paid) ||
        paid < 0
      )
        push(
          'error',
          'المشتريات',
          'purchase.amount',
          p.id,
          'كمية أو سعر أو إجمالي أو مدفوع فاتورة الوارد غير صالح: ' + p.id
        );
      if (Number.isFinite(total) && Number.isFinite(paid) && paid > total + 0.01)
        push(
          'error',
          'المشتريات',
          'purchase.overpaid',
          p.id,
          'مدفوع فاتورة الوارد أكبر من إجماليها: ' + p.id
        );
      if (p.itemId && !itemIds.has(String(p.itemId)))
        push('error', 'الروابط', 'purchase.item', p.id, 'فاتورة وارد مرتبطة بخامة غير موجودة: ' + p.id);
      if (p.supplierId && !supplierIds.has(String(p.supplierId)))
        push(
          'error',
          'الروابط',
          'purchase.supplier',
          p.id,
          'فاتورة وارد مرتبطة بمورد غير موجود: ' + p.id
        );
      if (
        Number.isFinite(q) &&
        Number.isFinite(price) &&
        Number.isFinite(total) &&
        Math.abs(money(q * price) - money(total)) > 0.02
      )
        push(
          'warning',
          'المشتريات',
          'purchase.total_mismatch',
          p.id,
          'إجمالي فاتورة الوارد لا يساوي الكمية × سعر الوحدة: ' + p.id
        );
    }
    for (const p of purchases) {
      const linked = treasury.filter((t) => String(t.purchaseId || '') === String(p.id));
      const paidCash = money(linked.reduce((sum, t) => sum + Number(t.outAmount || 0), 0));
      if (linked.length && Number.isFinite(Number(p.paid)) && Math.abs(paidCash - money(p.paid)) > 0.02)
        push(
          'warning',
          'المشتريات',
          'purchase.payment_mismatch',
          p.id,
          'إجمالي سندات السداد المرتبطة لا يساوي قيمة المدفوع في فاتورة الوارد: ' + p.id
        );
    }
    for (const party of clients) {
      if (!okNum(party.initialBalance))
        push(
          'error',
          'الأرصدة',
          'client.opening',
          party.id,
          'رصيد بداية العميل غير رقمي: ' + (party.name || party.id)
        );
    }
    for (const party of suppliers) {
      if (!okNum(party.balance))
        push(
          'error',
          'الأرصدة',
          'supplier.opening',
          party.id,
          'رصيد بداية المورد غير رقمي: ' + (party.name || party.id)
        );
    }
    const isDeposit = (t) => t?.kind === 'deposit' || /^عربون أمر شغل #/.test(String(t?.desc || ''));
    for (const c of clients) {
      let bal = Number(c.initialBalance || 0);
      for (const o of orders)
        if (String(o.clientId || '') === String(c.id)) bal += Number(o.total || 0) - Number(o.paid || 0);
      for (const t of treasury)
        if (String(t.clientId || '') === String(c.id) && t.type === 'collection' && !isDeposit(t))
          bal -= Number(t.inAmount || 0);
      for (const a of arr(s, 'adjustments'))
        if (a.party === 'client' && String(a.partyId) === String(c.id))
          bal += Number(a.debit || 0) - Number(a.credit || 0);
      for (const v of arr(s, 'services'))
        if (v.partyType === 'client' && String(v.partyId) === String(c.id)) {
          const sign = v.kind === 'provided' ? 1 : -1;
          bal += sign * (Number(v.amount || 0) - Number(v.paid || 0));
        }
      if (Number.isFinite(bal)) {
        if (bal > 0) receivables += bal;
        else clientCredits += Math.abs(bal);
      }
    }
    for (const c of suppliers) {
      let bal = Number(c.balance || 0);
      for (const p of purchases)
        if (String(p.supplierId || '') === String(c.id)) bal += Number(p.due) || 0;
      for (const t of treasury)
        if (
          String(t.supplierId || '') === String(c.id) &&
          t.type === 'supplier_payment' &&
          t.kind !== 'purchase_payment' &&
          !/^سداد نقدي لوارد/.test(String(t.desc || ''))
        )
          bal -= Number(t.outAmount || 0);
      for (const a of arr(s, 'adjustments'))
        if (a.party === 'supplier' && String(a.partyId) === String(c.id))
          bal += Number(a.debit || 0) - Number(a.credit || 0);
      for (const v of arr(s, 'services'))
        if (v.partyType === 'supplier' && String(v.partyId) === String(c.id)) {
          const sign = v.kind === 'provided' ? -1 : 1;
          bal += sign * (Number(v.amount || 0) - Number(v.paid || 0));
        }
      if (Number.isFinite(bal)) {
        if (bal > 0) payables += bal;
        else supplierCredits += Math.abs(bal);
      }
    }
    for (const t of treasury) {
      const incoming = Number(t.inAmount ?? 0),
        outgoing = Number(t.outAmount ?? 0);
      if (
        !Number.isFinite(incoming) ||
        !Number.isFinite(outgoing) ||
        incoming < 0 ||
        outgoing < 0 ||
        (incoming > 0 && outgoing > 0) ||
        (incoming === 0 && outgoing === 0)
      )
        push(
          'error',
          'الخزينة',
          'treasury.amount',
          t.id,
          'سند خزينة يجب أن يحتوي مبلغًا موجبًا في اتجاه واحد فقط: ' + t.id
        );
      if (t.clientId && !clientIds.has(String(t.clientId)))
        push('error', 'الروابط', 'treasury.client', t.id, 'حركة خزينة مرتبطة بعميل غير موجود: ' + t.id);
      if (t.supplierId && !supplierIds.has(String(t.supplierId)))
        push(
          'error',
          'الروابط',
          'treasury.supplier',
          t.id,
          'حركة خزينة مرتبطة بمورد غير موجود: ' + t.id
        );
      if (t.orderId && !orderIds.has(String(t.orderId)))
        push('error', 'الروابط', 'treasury.order', t.id, 'دفعة مرتبطة بفاتورة غير موجودة: ' + t.id);
      if (t.purchaseId && !purchaseIds.has(String(t.purchaseId)))
        push('error', 'الروابط', 'treasury.purchase', t.id, 'دفعة مرتبطة بوارد غير موجود: ' + t.id);
      const linked = t.orderId && orders.find((o) => String(o.id) === String(t.orderId));
      if (linked && t.clientId && String(linked.clientId) !== String(t.clientId))
        push(
          'error',
          'الروابط',
          'treasury.party_mismatch',
          t.id,
          'دفعة فاتورة مرتبطة بعميل مختلف عن عميل الفاتورة: ' + t.id
        );
    }
    for (const a of arr(s, 'adjustments')) {
      if (
        !['client', 'supplier'].includes(a.party) ||
        (a.party === 'client' && !clientIds.has(String(a.partyId))) ||
        (a.party === 'supplier' && !supplierIds.has(String(a.partyId)))
      )
        push('error', 'الأرصدة', 'adjustment.party', a.id, 'تسوية رصيد مرتبطة بطرف غير موجود: ' + a.id);
      if (
        !nonNeg(a.debit) ||
        !nonNeg(a.credit) ||
        (Number(a.debit || 0) > 0 && Number(a.credit || 0) > 0)
      )
        push('error', 'الأرصدة', 'adjustment.amount', a.id, 'قيمة تسوية الرصيد غير صالحة: ' + a.id);
    }
    for (const x of arr(s, 'services')) {
      if (
        (x.partyType === 'client' && !clientIds.has(String(x.partyId))) ||
        (x.partyType === 'supplier' && !supplierIds.has(String(x.partyId)))
      )
        push('error', 'الأرصدة', 'service.party', x.id, 'خدمة مرتبطة بعميل أو مورد غير موجود: ' + x.id);
      if (!nonNeg(x.amount) || !nonNeg(x.paid) || Number(x.paid || 0) > Number(x.amount || 0) + 0.01)
        push('error', 'الأرصدة', 'service.amount', x.id, 'قيمة أو مدفوع الخدمة غير صالح: ' + x.id);
    }
    for (const c of arr(s, 'costs149')) {
      if (c.voidAt) continue;
      if (!Number.isFinite(Number(c.amount)) || Number(c.amount) <= 0)
        push('error', 'التكاليف', 'cost.amount', c.id, 'مصروف تشغيل بقيمة غير صالحة: ' + c.id);
      if (c.orderId && !orderIds.has(String(c.orderId)))
        push('warning', 'الروابط', 'cost.order', c.id, 'تكلفة تشغيل مرتبطة بأمر شغل غير موجود: ' + c.id);
    }
    for (const w of arr(s, 'waste149')) {
      if (w.voidAt) continue;
      if (!Number.isFinite(Number(w.qty)) || Number(w.qty) <= 0 || !nonNeg(w.unitCost))
        push('error', 'الهالك', 'waste.amount', w.id, 'سجل هالك بكمية أو تكلفة غير صالحة: ' + w.id);
      if (w.itemId && !itemIds.has(String(w.itemId)))
        push('error', 'الروابط', 'waste.item', w.id, 'سجل هالك مرتبط بخامة غير موجودة: ' + w.id);
      if (w.orderId && !orderIds.has(String(w.orderId)))
        push('warning', 'الروابط', 'waste.order', w.id, 'سجل هالك مرتبط بأمر شغل غير موجود: ' + w.id);
    }
    for (const r of arr(s, 'reservations149')) {
      if (r.status !== 'active') continue;
      if (!quoteIds.has(String(r.quoteId)))
        push(
          'warning',
          'الحجز',
          'reservation.quote',
          r.id,
          'حجز خامات مرتبط بعرض سعر غير موجود: ' + r.id
        );
      for (const l of arr(r, 'lines'))
        if (!itemIds.has(String(l.itemId)))
          push('error', 'الحجز', 'reservation.item', r.id, 'حجز مرتبط بخامة غير موجودة: ' + r.id);
    }
    for (const x of arr(s, 'stockAdjustments153')) {
      if (!itemIds.has(String(x.itemId)))
        push(
          'error',
          'سجل المخزون',
          'stock_adjustment.item',
          x.id,
          'تسوية جرد مرتبطة بخامة غير موجودة: ' + x.id
        );
      const b = Number(x.bookQty),
        v = Number(x.actualQty),
        d = Number(x.deltaQty),
        cost = Number(x.unitCost),
        value = Number(x.valueDelta);
      if (
        !Number.isFinite(b) ||
        b < 0 ||
        !Number.isFinite(v) ||
        v < 0 ||
        !Number.isFinite(d) ||
        Math.abs(money(v - b) - money(d)) > 0.01 ||
        !nonNeg(x.unitCost) ||
        !Number.isFinite(value) ||
        Math.abs(money(d * cost) - money(value)) > 0.02
      )
        push(
          'error',
          'سجل المخزون',
          'stock_adjustment.math',
          x.id,
          'بيانات تسوية الجرد لا تتطابق حسابياً: ' + x.id
        );
    }
    if (arr(s, 'shifts149').filter((x) => !x.closedAt).length > 1)
      push('error', 'الورديات', 'shift.multiple_open', '', 'يوجد أكثر من وردية مفتوحة في الوقت نفسه');
    if (root.Operations149?.validateOperations) {
      try {
        root.Operations149.validateOperations(s);
      } catch (e) {
        push('error', 'المخزون والورديات', 'operations.invariant', '', String(e.message || e));
      }
    }
    if (root.Settlement150?.plan) {
      try {
        const plan = root.Settlement150.plan(s);
        for (const o of orders) {
          const paid = Number(plan.paid.get(o.id) || 0),
            total = Number(o.total || 0),
            derived = Math.max(0, money(total - paid));
          if (paid > total + 0.01)
            push(
              'error',
              'التسويات',
              'settlement.overpaid',
              o.id,
              'خطة توزيع التحصيلات تتجاوز إجمالي الفاتورة #' + (o.orderNo || o.id)
            );
          if (
            o.remaining !== undefined &&
            Number.isFinite(Number(o.remaining)) &&
            Math.abs(money(Number(o.remaining)) - derived) > 0.02
          )
            push(
              'warning',
              'التسويات',
              'settlement.remaining_mismatch',
              o.id,
              'المتبقي المخزن لا يطابق المتبقي الناتج عن توزيع الدفعات في الفاتورة #' +
                (o.orderNo || o.id)
            );
          if (
            o.settledPaid150 !== undefined &&
            Number.isFinite(Number(o.settledPaid150)) &&
            Math.abs(money(Number(o.settledPaid150)) - money(paid)) > 0.02
          )
            push(
              'warning',
              'التسويات',
              'settlement.paid_mismatch',
              o.id,
              'إجمالي المحصل المشتق لا يطابق قيمة المحصل المحفوظة للفاتورة #' + (o.orderNo || o.id)
            );
        }
      } catch (e) {
        push(
          'error',
          'التسويات',
          'settlement.plan',
          '',
          'تعذر احتساب توزيع تحصيلات العملاء: ' + String(e.message || e)
        );
      }
    }
    const treasuryBalance = money(
      treasury.reduce((sum, t) => sum + (Number(t.inAmount) || 0) - (Number(t.outAmount) || 0), 0)
    );
    return {
      issues: out,
      summary: {
        items: items.length,
        stockQty: money(stockQty),
        stockValue: money(stockValue),
        belowMin,
        reservedQty: money(reservedQty),
        availableQty: money(stockQty - reservedQty),
        receivables: money(receivables),
        clientCredits: money(clientCredits),
        payables: money(payables),
        supplierCredits: money(supplierCredits),
        treasuryBalance,
        orders: orders.length,
        purchases: purchases.length,
        treasury: treasury.length,
        clients: clients.length,
        suppliers: suppliers.length,
        errors: out.filter((x) => x.severity === 'error').length,
        warnings: out.filter((x) => x.severity === 'warning').length
      }
    };
  }
  return { inspect };
});
