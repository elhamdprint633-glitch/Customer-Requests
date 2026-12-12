(function (root, factory) {
  const api = factory();
  if (typeof module === 'object') module.exports = api;
  else root.Permissions650 = api;
})(globalThis, function () {
  'use strict';
  const legacy = [
    'cli_add',
    'cli_delete',
    'cli_edit',
    'cli_statement',
    'export',
    'guidance_view',
    'inv_create',
    'inv_credit',
    'inv_delete',
    'inv_discount',
    'inv_edit',
    'inv_pay',
    'inv_print',
    'inv_status',
    'ops_cost',
    'ops_manage',
    'ops_paper',
    'ops_pricing',
    'ops_reserve',
    'ops_shift',
    'ops_waste',
    'pur_add',
    'pur_delete',
    'pur_edit',
    'quote_convert',
    'quote_create',
    'quote_delete',
    'record_view',
    'sets_backup',
    'sets_invoice',
    'sets_numbers',
    'sets_shop',
    'sets_ui',
    'stock_add',
    'stock_adjust',
    'stock_cost',
    'stock_delete',
    'stock_edit',
    'sup_add',
    'sup_delete',
    'sup_edit',
    'sup_statement',
    'svc_add',
    'svc_delete',
    'svc_edit',
    'svc_pay',
    'tab_cashier',
    'tab_clients',
    'tab_dashboard',
    'tab_inventory',
    'tab_operations',
    'tab_orders',
    'tab_purchases',
    'tab_quotes',
    'tab_services',
    'tab_settings',
    'tab_stocktake',
    'tab_suppliers',
    'tab_treasury',
    'tre_add',
    'tre_delete',
    'tre_edit'
  ];
  const extra = [
    'workday_view',
    'quickbar_use',
    'invoice_suggest',
    'invoice_layout',
    'settings_search',
    'kanban_view',
    'proof_approve',
    'proof_override',
    'profit_view',
    'finance_reverse',
    'audit_view'
  ];
  const known = new Set([...legacy, ...extra]);
  const oldAlias = { inv_discount: 'discount', inv_print: 'print' };
  for (const k of legacy) if (/_(edit|delete)$/.test(k)) oldAlias[k] = 'editDelete';
  function legacyValue(u, key) {
    if (u.role === 'admin') return true;
    const p = u.perms || {};
    if (Object.prototype.hasOwnProperty.call(p, key)) return p[key] === true;
    if (oldAlias[key] && Object.prototype.hasOwnProperty.call(p, oldAlias[key]))
      return p[oldAlias[key]] === true;
    if (key === 'tab_cashier' || key === 'tab_operations') return legacyValue(u, 'tab_orders');
    if (key.startsWith('ops_') || key === 'guidance_view') return false;
    if (/_(edit|delete)$/.test(key) || key.startsWith('sets_') || key === 'tab_settings') return false;
    if (
      u.role === 'storekeeper' &&
      (key === 'tab_services' ||
        key === 'tab_treasury' ||
        key.startsWith('svc_') ||
        key.startsWith('tre_'))
    )
      return false;
    return legacy.includes(key);
  }
  function migrate(s) {
    let changed = false;
    for (const u of s.users || []) {
      if (u.permissionSchema650) continue;
      const p = { ...(u.perms || {}) };
      for (const k of legacy) if (!Object.prototype.hasOwnProperty.call(p, k)) p[k] = legacyValue(u, k);
      for (const k of extra)
        p[k] =
          u.role === 'admin' ||
          ['quickbar_use', 'invoice_suggest', 'invoice_layout', 'settings_search'].includes(k) ||
          (k === 'workday_view' && legacyValue(u, 'tab_dashboard')) ||
          (k === 'kanban_view' && legacyValue(u, 'tab_operations'));
      u.perms = p;
      u.permissionSchema650 = 1;
      changed = true;
    }
    return changed;
  }
  function can(u, key) {
    if (!u || !known.has(key)) return false;
    if (u.role === 'admin') return true;
    if (Object.prototype.hasOwnProperty.call(u.perms || {}, key)) return u.perms[key] === true;
    return legacy.includes(key) ? legacyValue(u, key) : false;
  }
  return { can, migrate, legacy, extra, known: [...known] };
});
