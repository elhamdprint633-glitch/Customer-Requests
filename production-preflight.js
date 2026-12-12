(function (root, factory) {
  if (typeof module === 'object')
    module.exports = factory(require('./operations-149-model.js'));
  else root.ProductionPreflight = factory(root.Operations149);
})(globalThis, function (model) {
  'use strict';
  function prepare(state) {
    for (const r of state.reservations149 || []) {
      if (r.status !== 'active') continue;
      const q = (state.quotes || []).find((q) => q.id === r.quoteId);
      if (!q || ['مرفوض', 'تم التحويل'].includes(q.status)) {
        r.status = 'released';
        continue;
      }
      const lines = model.demand(q.lines);
      if (JSON.stringify(lines) !== JSON.stringify(r.lines))
        r.lines = model.reserve(state, q, r.id).lines;
    }
    for (const i of state.items || [])
      if (Number(i.qty) + 0.00001 < model.reserved(state, i.id))
        throw Error('هذا التعديل يجعل رصيد ' + i.name + ' أقل من المحجوز. حرر الحجز أولاً.');
    for (const c of state.costs149 || []) {
      if (!c.voidAt && c.treasuryId) {
        const t = state.treasury.find((t) => t.id === c.treasuryId);
        if (!t || model.money(t.outAmount) !== model.money(c.amount))
          throw Error('يوجد مصروف مرتبط بتكلفة طلب؛ صحح الربط من سجل التكلفة أولاً.');
      }
    }
  }
  return { prepare };
});
