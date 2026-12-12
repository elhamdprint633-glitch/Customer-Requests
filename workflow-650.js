(function (root, factory) {
  const api = factory(
    typeof module === 'object' ? require('./operations-149-model.js') : root.Operations149,
    typeof module === 'object' ? require('./permissions-650.js') : root.Permissions650
  );
  if (typeof module === 'object') module.exports = api;
  else root.Workflow650 = api;
})(globalThis, function (M, P) {
  'use strict';
  const clone = (x) => JSON.parse(JSON.stringify(x)),
    same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null),
    rows = (s, k) => s[k] || [],
    need = (ok, msg) => {
      if (!ok) throw Error(msg);
    };
  function fingerprint(o) {
    return JSON.stringify({
      jobType: o.jobType || '',
      specs: o.specs || '',
      quantity: o.quantity || 0,
      lines: (o.lines || []).map((l) => ({
        desc: l.desc || '',
        qty: l.qty,
        itemId: l.itemId || '',
        serviceId: l.serviceId || l.serviceCatalogId || '',
        notes: l.notes || '',
        spec: l.spec149 || {}
      })),
      files: (o.attachments149 || []).map((a) => [a.file, a.sha256])
    });
  }
  function approval(s, o) {
    const events = rows(s, 'proofApprovals650').filter((a) => a.orderId === o.id),
      last = events.at(-1);
    return last?.action === 'approve' && last.fingerprint === fingerprint(o) ? last : null;
  }
  function active(o) {
    return !['تم التسليم', 'ملغي', 'ملغاة'].includes(o.status);
  }
  function gated(o) {
    return !!o.ops149?.proofRequired650;
  }
  function needApproval(o, stage) {
    return gated(o) && M.stages.indexOf(stage) >= 2;
  }
  function move(s, o, stage, user, note = 'نقل من لوحة التشغيل', at = new Date().toISOString()) {
    need(M.stages.includes(stage), 'مرحلة غير صالحة');
    need(P.can(user, 'ops_manage') || P.can(user, 'inv_status'), 'ليست لديك صلاحية تغيير المرحلة');
    need(
      !needApproval(o, stage) ||
        approval(s, o) ||
        rows(s, 'workflowOverrides650').some(
          (x) => x.orderId === o.id && x.fingerprint === fingerprint(o) && x.stage === stage
        ),
      'اعتمد البروفة أولًا أو استخدم تجاوزًا مسببًا بصلاحية المدير'
    );
    const n = clone(o);
    n.ops149 ||= {};
    n.ops149.stage = stage;
    n.ops149.history = [
      ...(n.ops149.history || []),
      { at, stage, user: user.name || user.username || '', note }
    ];
    n.status = M.stages.indexOf(stage) >= 4 ? stage : 'قيد التنفيذ';
    return n;
  }
  function assertTransition(prior, next, user) {
    for (const k of ['proofApprovals650', 'workflowOverrides650']) {
      const old = new Map(rows(prior, k).map((x) => [x.id, x]));
      for (const x of old.values())
        need(
          same(
            x,
            rows(next, k).find((a) => a.id === x.id)
          ),
          'سجل اعتماد البروفات والتجاوزات لا يُعدل ولا يُحذف'
        );
      for (const x of rows(next, k).filter((x) => !old.has(x.id))) {
        need(
          P.can(user, k === 'proofApprovals650' ? 'proof_approve' : 'proof_override'),
          'لا توجد صلاحية اعتماد أو تجاوز البروفة'
        );
        need(x.userId === String(user.id), 'مستخدم اعتماد البروفة غير صحيح');
        need(/^\d{4}-\d{2}-\d{2}T/.test(x.createdAt || ''), 'تاريخ اعتماد غير صالح');
        const o = rows(next, 'orders').find((o) => o.id === x.orderId);
        need(o && x.fingerprint === fingerprint(o), 'اعتماد البروفة لا يطابق التصميم الحالي');
        if (k === 'proofApprovals650') {
          need(['approve', 'revoke'].includes(x.action), 'إجراء اعتماد غير صالح');
          if (x.action === 'approve') {
            need(
              /^\d{4}-\d{2}-\d{2}$/.test(x.customerDate || '') && String(x.channel || '').trim(),
              'حدد تاريخ ووسيلة اعتماد العميل'
            );
            need(x.attachment?.file && x.attachment.sha256, 'أرفق صورة أو ملف إثبات الاعتماد');
          }
        } else
          need(M.stages.includes(x.stage) && String(x.reason || '').trim(), 'اكتب سبب التجاوز والمرحلة');
      }
    }
    for (const o of rows(next, 'orders')) {
      const old = rows(prior, 'orders').find((x) => x.id === o.id);
      if (old?.ops149?.proofRequired650 && !gated(o))
        need(P.can(user, 'proof_override'), 'إلغاء طلب اعتماد البروفة يحتاج صلاحية المدير');
      const stage = o.ops149?.stage || o.status,
        changed =
          !old || stage !== (old.ops149?.stage || old.status) || fingerprint(o) !== fingerprint(old);
      if (changed && needApproval(o, stage))
        need(
          approval(next, o) ||
            rows(next, 'workflowOverrides650').some(
              (x) => x.orderId === o.id && x.fingerprint === fingerprint(o) && x.stage === stage
            ),
          'لا يمكن بدء الطباعة قبل اعتماد تصميم البروفة الحالي'
        );
    }
    return true;
  }
  return { fingerprint, approval, move, assertTransition, active, gated, needApproval };
});
