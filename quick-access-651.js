(function (root, factory) {
  const api = factory();
  if (typeof module === 'object') module.exports = api;
  else root.QuickAccess651 = api;
})(globalThis, function () {
  'use strict';
  const sections = [
    ['dashboard', 'لوحة التحكم'],
    ['orders', 'المبيعات والفواتير'],
    ['cashier', 'الكاشير'],
    ['clients', 'حسابات العملاء'],
    ['suppliers', 'حسابات الموردين'],
    ['inventory', 'المخزن والخامات'],
    ['stocktake', 'جرد المخزن'],
    ['purchases', 'الوارد والمشتريات'],
    ['services', 'الخدمات وقائمة الأسعار'],
    ['external407', 'المسحوبات الخارجية'],
    ['digitalcalc', 'حاسبة الطباعة والمقاسات'],
    ['quotes', 'عروض الأسعار والمسودات'],
    ['treasury', 'الخزينة'],
    ['operations', 'التشغيل والتطوير'],
    ['settings', 'الإعدادات']
  ];
  const panes = [
    ['jobs', 'طلبات التشغيل', 'tab_operations'],
    ['pricing', 'التسعير والباركود', 'ops_pricing'],
    ['shifts', 'ورديات الكاشير', 'ops_shift'],
    ['reservations', 'حجز الخامات', 'ops_reserve'],
    ['waste', 'الهالك والتكاليف', 'ops_waste'],
    ['alerts', 'تنبيهات التشغيل', 'tab_operations'],
    ['audit', 'مراجعة التشغيل', 'audit_view']
  ];
  const windows = [
    ['externalNew', 'تسجيل مسحوبات خارجية', 'svc_add', 'externalNew702'],
    ['serviceMovements', 'حركات الخدمات والحسابات', 'tab_services', 'serviceMovements702'],
    ['purchaseRequest', 'طلب شراء جديد', 'pur_add', 'openPurchaseRequest147'],
    ['new', 'فاتورة جديدة', 'inv_create', 'newSale'],
    ['purchases', 'تسجيل وارد خامات', 'pur_add', 'openModal', 'modalPurchase'],
    ['treasury', 'تسجيل حركة خزينة', 'tre_add', 'openModal', 'modalTransaction'],
    ['client', 'إضافة عميل', 'cli_add', 'openModal', 'modalClient'],
    ['supplier', 'إضافة مورد', 'sup_add', 'openModal', 'modalSupplier'],
    ['item', 'إضافة صنف', 'stock_add', 'openAddItem'],
    ['service', 'تسجيل خدمة / مسحوبات', 'svc_add', 'openModal', 'modalService'],
    ['quote', 'عرض سعر جديد', 'quote_create', 'newQuote'],
    ['catalog', 'إضافة خدمة إلى الدليل', 'tab_services', 'openServiceCatalogModal'],
    ['categories', 'تصنيفات المخزن', 'stock_edit', 'manageCategories'],
    ['invoiceSettings', 'إعدادات الفاتورة', 'sets_invoice', 'openInvoiceSettings'],
    ['lastInvoice', 'معاينة آخر فاتورة', 'inv_print', 'invPreviewLast'],
    ['dailyClosing', 'إقفال الخزينة اليومي', 'tab_treasury', 'openDailyTreasuryClosingModal162'],
    ['return', 'مرتجع مبيعات رسمي', 'finance_reverse', 'return650'],
    ['correction', 'تصحيح مالي', 'finance_reverse', 'correction650'],
    ['quickSettings', 'ألوان وإعدادات الوصول السريع', 'quickbar_use', 'quickSettings651'],
    ['connection', 'ربط الهاتف وحالة الاتصال', null, 'openLanSyncModal'],
    ['review', 'مركز مراجعة البيانات', null, 'showReviewCenter'],
    ['about', 'حول البرنامج', null, 'openAboutProgram'],
    ['shortcuts', 'اختصارات لوحة المفاتيح', 'quickbar_use', 'keyboard651'],
    ['guide', 'دليل اختصارات لوحة المفاتيح', 'quickbar_use', 'guide651'],
    ['notifications', 'مركز الإشعارات والتنبيهات', 'quickbar_use', 'notifications651'],
    ['calendar', 'التقويم', 'quickbar_use', 'toggleMiniCalendar'],
    ['cashierConfig', 'إعداد أزرار الكاشير', null, 'cashierConfig651'],
    ['dailyOperations', 'تقرير أوامر التشغيل', 'inv_print', 'opsReport651'],
    ['cost', 'تسجيل تكلفة طلب', 'ops_cost', 'opsCost651'],
    ['waste', 'تسجيل هالك', 'ops_waste', 'opsWaste651'],
    ['shift', 'فتح وردية', 'ops_shift', 'opsShift651'],
    ['reserve', 'حجز خامات لعرض سعر', 'ops_reserve', 'opsReserve651']
  ];
  const legacy = {
    new: ['فاتورة جديدة', 'inv_create'],
    cashier: ['الكاشير', 'tab_cashier'],
    clients: ['حسابات العملاء', 'tab_clients'],
    purchases: ['وارد خامات', 'pur_add'],
    services: ['المسحوبات والخدمات', 'tab_services'],
    treasury: ['حركة خزينة', 'tre_add'],
    kanban: ['لوحة التشغيل', 'kanban_view'],
    today: ['شغل اليوم', 'workday_view'],
    profit: ['ربحية الطلبات', 'profit_view'],
    journal: ['السجل والتصحيحات', 'audit_view'],
    search: ['البحث الشامل', 'settings_search']
  };
  const actions = [
    ...Object.entries(legacy).map(([id, [label, permission]]) => ({
      id,
      label,
      permission,
      group: 'المفضلة الأساسية',
      kind: 'legacy'
    })),
    ...sections.map(([tab, label]) => ({
      id: 'tab:' + tab,
      label,
      tab,
      permission: 'tab_' + tab,
      kind: 'tab',
      group: 'الأقسام'
    })),
    ...panes.map(([pane, label, permission]) => ({
      id: 'ops:' + pane,
      label,
      pane,
      permission,
      kind: 'ops',
      group: 'تبويبات التشغيل'
    })),
    ...windows.map(([key, label, permission, fn, arg]) => ({
      id: 'window:' + key,
      label,
      permission,
      fn,
      arg,
      kind: 'window',
      admin: ['connection', 'review', 'return', 'correction', 'cashierConfig'].includes(key),
      requires:
        {
          new: ['tab_orders'],
          externalNew: ['tab_services'],
          purchaseRequest: ['tab_purchases'],
          cost: ['stock_cost'],
          waste: ['stock_adjust'],
          shift: ['tab_treasury']
        }[key] || [],
      group: 'النوافذ والأدوات'
    }))
  ];
  const byId = new Map(actions.map((x) => [x.id, x])),
    recordTypes = {
      order: ['معاينة فاتورة مبيعات', 'orders', 'inv_print'],
      pur: ['فاتورة وارد', 'purchases', 'tab_purchases'],
      tre: ['سند خزينة', 'treasury', 'tab_treasury'],
      service: ['خدمة / مسحوبات', 'services', 'tab_services'],
      client: ['كشف حساب عميل', 'clients', 'cli_statement'],
      supplier: ['كشف حساب مورد', 'suppliers', 'sup_statement'],
      item: ['صنف مخزن', 'items', 'tab_inventory'],
      quote: ['عرض سعر', 'quotes', 'tab_quotes'],
      'sales-return': ['إشعار مرتجع', 'salesReturns640', 'inv_print'],
      correction: ['إشعار تصحيح', 'corrections650', 'audit_view']
    };
  function recordId(kind, id) {
    if (!recordTypes[kind] || !String(id) || String(id).length > 180)
      throw Error('مصدر الاختصار غير صالح');
    return 'record:' + kind + ':' + encodeURIComponent(String(id));
  }
  function resolve(id) {
    if (byId.has(id)) return byId.get(id);
    if (/^settings:[a-z][a-z0-9_-]{0,99}$/i.test(id))
      return {
        id,
        kind: 'settings',
        tab: id.slice(9),
        permission: 'tab_settings',
        group: 'تبويبات الإعدادات'
      };
    const match = String(id).match(/^record:([a-z-]+):(.{1,540})$/);
    if (!match || !recordTypes[match[1]]) return null;
    try {
      const value = decodeURIComponent(match[2]);
      if (
        !value ||
        value.length > 180 ||
        encodeURIComponent(value) !== match[2] ||
        /[\x00-\x1f]/.test(value)
      )
        return null;
      const [label, collection, permission] = recordTypes[match[1]];
      return {
        id,
        kind: 'record',
        recordKind: match[1],
        recordId: value,
        collection,
        permission,
        label,
        group: 'نوافذ من السجلات'
      };
    } catch {
      return null;
    }
  }
  const aliases702 = {
    new: 'window:new',
    cashier: 'tab:cashier',
    clients: 'tab:clients',
    purchases: 'window:purchases',
    services: 'tab:services',
    treasury: 'window:treasury',
    'window:invoiceSettings': 'settings:invoiceTab'
  };
  function targetKey702(value) {
    const id = typeof value === 'string' ? value : value?.id;
    return aliases702[id] || id;
  }
  function uniqueActions702(input, preferred = []) {
    const index = new Map(input.map((a) => [a.id, a])),
      seen = new Set();
    return [...preferred.map((id) => index.get(id)).filter(Boolean), ...input].filter((a) => {
      const key = targetKey702(a);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  function uniqueIds702(ids) {
    return uniqueActions702(ids.map(resolve).filter(Boolean)).map((a) => a.id);
  }
  const palettes = {
    light: {
      background: '#edf4fa',
      text: '#183247',
      buttonBackground: '#ffffff',
      buttonText: '#183247',
      border: '#b3c6d6',
      hoverBackground: '#d9eaf5',
      hoverText: '#143247',
      activeBackground: '#0f766e',
      activeText: '#ffffff'
    },
    dark: {
      background: '#102033',
      text: '#edf4ff',
      buttonBackground: '#1c3049',
      buttonText: '#f1f6ff',
      border: '#4a6481',
      hoverBackground: '#2b4564',
      hoverText: '#ffffff',
      activeBackground: '#0f766e',
      activeText: '#ffffff'
    }
  };
  const widgetIds700 = [
    'due',
    'late',
    'proof',
    'receivables',
    'ready',
    'printing',
    'approval',
    'active',
    'lowStock',
    'supplierDue',
    'salesToday',
    'purchasesToday',
    'quotesToday',
    'cashToday'
  ];
  const defaults = {
    mode: 'auto',
    density: 'comfortable',
    fontSize: 13,
    height: 38,
    radius: 9,
    gap: 7,
    wrap: 'scroll',
    align: 'start',
    sticky: true,
    showIcons: true,
    enabled: true
  };
  function luminance(hex) {
    const c = hex
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16) / 255)
      .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  }
  function contrast(a, b) {
    const x = luminance(a),
      y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  function normalizeStyle(input = {}) {
    const v = { ...defaults, ...input };
    for (const theme of ['light', 'dark']) v[theme] = { ...palettes[theme], ...(input[theme] || {}) };
    return v;
  }
  function validateStyle(input) {
    if (input === undefined) return true;
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw Error('إعدادات الوصول السريع غير صالحة');
    const allowed = [...Object.keys(defaults), 'light', 'dark'];
    if (Object.keys(input).some((k) => !allowed.includes(k))) throw Error('إعداد وصول سريع غير معروف');
    const v = normalizeStyle(input);
    for (const [key, min, max] of [
      ['fontSize', 11, 18],
      ['height', 30, 64],
      ['radius', 0, 20],
      ['gap', 2, 18]
    ])
      if (!Number.isInteger(v[key]) || v[key] < min || v[key] > max)
        throw Error('مقاس الوصول السريع خارج الحدود');
    for (const [key, options] of [
      ['mode', ['auto', 'custom']],
      ['density', ['compact', 'comfortable']],
      ['wrap', ['scroll', 'wrap']],
      ['align', ['start', 'center', 'end']]
    ])
      if (!options.includes(v[key])) throw Error('اختيار وصول سريع غير صالح');
    for (const key of ['sticky', 'showIcons', 'enabled'])
      if (typeof v[key] !== 'boolean') throw Error('خيار وصول سريع غير صالح');
    for (const theme of ['light', 'dark']) {
      const p = v[theme];
      if (
        Object.keys(p).some((k) => !Object.keys(palettes.light).includes(k)) ||
        Object.values(p).some((c) => typeof c !== 'string' || !/^#[0-9a-f]{6}$/i.test(c))
      )
        throw Error('لون الوصول السريع غير صالح');
    }
    return true;
  }
  function validatePreferences(state) {
    const all = state.userPrefs650;
    if (all === undefined) return true;
    if (!Array.isArray(all)) throw Error('قائمة تفضيلات المستخدمين غير صالحة');
    const users = new Set((state.users || []).map((u) => String(u.id))),
      seen = new Set();
    for (const p of all) {
      if (!p || typeof p.id !== 'string' || !users.has(p.id) || seen.has(p.id))
        throw Error('تفضيلات مستخدم غير موجود أو مكرر');
      seen.add(p.id);
      if (
        Object.keys(p).some(
          (k) =>
            ![
              'id',
              'widgets',
              'quick',
              'layout',
              'favorites',
              'quickStyle651',
              'quickOverrides700'
            ].includes(k)
        )
      )
        throw Error('إصدار تفضيلات غير مدعوم');
      validateStyle(p.quickStyle651);
      validateOverrides700(p.quickOverrides700);
      if (
        p.quick !== undefined &&
        (!Array.isArray(p.quick) ||
          p.quick.length > 80 ||
          new Set(p.quick).size !== p.quick.length ||
          p.quick.some((k) => !resolve(k)))
      )
        throw Error('قائمة اختصارات غير صالحة');
      if (
        p.widgets !== undefined &&
        (!Array.isArray(p.widgets) || p.widgets.some((k) => !widgetIds700.includes(k)))
      )
        throw Error('قائمة بطاقات غير صالحة');
      if (p.layout !== undefined && !['basic', 'details'].includes(p.layout))
        throw Error('وضع فاتورة غير صالح');
      if (
        p.favorites !== undefined &&
        (!Array.isArray(p.favorites) ||
          p.favorites.length > 30 ||
          p.favorites.some((k) => typeof k !== 'string' || k.length > 100))
      )
        throw Error('مفضلة إعدادات غير صالحة');
    }
    return true;
  }
  function validateOverrides700(input) {
    if (input === undefined) return true;
    if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length > 80)
      throw Error('ألوان الاختصارات غير صالحة');
    for (const [id, p] of Object.entries(input)) {
      if (
        !resolve(id) ||
        !p ||
        typeof p !== 'object' ||
        Array.isArray(p) ||
        Object.keys(p).some((k) => !['background', 'text'].includes(k)) ||
        !/^#[0-9a-f]{6}$/i.test(p.background) ||
        !/^#[0-9a-f]{6}$/i.test(p.text)
      )
        throw Error('لون اختصار غير صالح');
    }
    return true;
  }
  function autoText(background) {
    return contrast(background, '#ffffff') >= contrast(background, '#132a40') ? '#ffffff' : '#132a40';
  }
  return {
    targetKey702,
    uniqueActions702,
    uniqueIds702,
    widgetIds700,
    validateOverrides700,
    actions,
    sections,
    panes,
    recordTypes,
    resolve,
    recordId,
    validId: (id) => typeof id === 'string' && !!resolve(id),
    palettes,
    defaults,
    normalizeStyle,
    validateStyle,
    validatePreferences,
    contrast,
    autoText
  };
});
