(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Studio150 = api;
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';
  const actions = {
    newInvoice: ['فاتورة جديدة', 'Ctrl+N'],
    save: ['حفظ النموذج الحالي', 'Ctrl+S'],
    print: ['طباعة', 'Ctrl+P'],
    pdf: ['تصدير PDF', 'Ctrl+Shift+S'],
    image: ['تصدير صورة', 'Ctrl+Shift+I'],
    search: ['البحث', 'Ctrl+F'],
    cashier: ['الكاشير', 'Ctrl+Alt+K'],
    operations: ['التشغيل والتطوير', 'Ctrl+Alt+O'],
    lock: ['قفل البرنامج', 'Ctrl+L'],
    sidebar: ['فتح وإغلاق القائمة', 'Ctrl+B'],
    guide: ['دليل الاختصارات', 'F1'],
    zoomIn: ['تكبير', 'Ctrl+Plus'],
    zoomOut: ['تصغير', 'Ctrl+-'],
    zoomReset: ['الحجم الطبيعي', 'Ctrl+0'],
    fullscreen: ['ملء الشاشة', 'F11']
  };

  const aliases = {
    Return: 'Enter',
    Esc: 'Escape',
    ' ': 'Space',
    Spacebar: 'Space',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    Del: 'Delete',
    Ins: 'Insert',
    Equal: 'Plus',
    NumpadAdd: 'Plus',
    NumpadSubtract: '-',
    NumpadEnter: 'Enter',
    NumpadDecimal: '.',
    NumpadMultiply: '*',
    NumpadDivide: '/',
    Comma: ',',
    Period: '.',
    Slash: '/',
    Backslash: 'Backslash',
    Semicolon: ';',
    Quote: "'",
    BracketLeft: '[',
    BracketRight: ']',
    Backquote: 'Backquote'
  };
  function keyName(k) {
    k = String(k || '')
      .replace(/^Key(?=[A-Z]$)/, '')
      .replace(/^Digit(?=[0-9]$)/, '')
      .replace(/^Numpad(?=[0-9]$)/, '');
    k = aliases[k] || k;
    return k.length === 1 ? k.toUpperCase() : k;
  }
  function chord(e) {
    const code = e.code || e.key;
    if (/^(Control|Shift|Alt|Meta)(Left|Right)?$/.test(code || '')) return '';
    const k = keyName(code);
    return [
      e.ctrlKey || e.control || e.metaKey || e.meta ? 'Ctrl' : '',
      e.altKey || e.alt ? 'Alt' : '',
      (e.shiftKey || e.shift) && k !== 'Plus' ? 'Shift' : '',
      k
    ]
      .filter(Boolean)
      .join('+');
  }
  function normalize(value) {
    let c = String(value || '')
      .trim()
      .replace(/Control|CmdOrCtrl|Command|Cmd/gi, 'Ctrl')
      .replace(/\s*\+\s*/g, '+');
    if (!c) return '';
    if (c.endsWith('++')) c = c.slice(0, -1) + 'Plus';
    const parts = c.split('+'),
      k = keyName(parts.pop()),
      mods = new Set(
        parts.map((x) =>
          /^ctrl$/i.test(x) ? 'Ctrl' : /^alt$/i.test(x) ? 'Alt' : /^shift$/i.test(x) ? 'Shift' : x
        )
      );
    if ([...mods].some((x) => !['Ctrl', 'Alt', 'Shift'].includes(x))) return c;
    return ['Ctrl', 'Alt', 'Shift']
      .filter((x) => mods.has(x))
      .concat(k)
      .join('+');
  }
  function shortcuts(input = {}) {
    if (!input || typeof input !== 'object') input = {};
    const out = {};
    for (const [k, v] of Object.entries(actions))
      out[k] = normalize(typeof input[k] === 'string' ? input[k] : v[1]);
    return out;
  }
  function issue(value) {
    const c = normalize(value),
      k = c.split('+').at(-1);
    if (!c) return '';
    if (!(
      /^[A-Z0-9]$/.test(k) ||
      /^F(?:[1-9]|1[0-9]|2[0-4])$/.test(k) ||
      [
        'Enter',
        'Tab',
        'Space',
        'Backspace',
        'Delete',
        'Insert',
        'Home',
        'End',
        'PageUp',
        'PageDown',
        'Left',
        'Right',
        'Up',
        'Down',
        'Plus',
        '-',
        ',',
        '.',
        '/',
        '*',
        ';',
        "'",
        '[',
        ']',
        'Backslash',
        'Backquote'
      ].includes(k)
    ))
      return 'مفتاح غير مدعوم؛ استخدم حرفاً أو رقماً أو Enter أو Tab أو الأسهم أو F1–F24.';
    if (
      [
        'Ctrl+C',
        'Ctrl+V',
        'Ctrl+X',
        'Ctrl+A',
        'Ctrl+Z',
        'Ctrl+Y',
        'Ctrl+W',
        'Alt+F4',
        'Ctrl+Alt+Delete',
        'Ctrl+Escape'
      ].includes(c)
    )
      return 'محجوز للتحرير أو نظام التشغيل؛ اختر تركيباً آخر.';
    return '';
  }
  function validateShortcuts(input) {
    const seen = new Map();
    for (const [k, c] of Object.entries(shortcuts(input))) {
      if (!c) continue;
      const err = issue(c);
      if (err) throw Error(actions[k][0] + ' — ' + c + ': ' + err);
      if (seen.has(c))
        throw Error(
          'اختصار مكرر ' + c + ' بين «' + actions[k][0] + '» و«' + actions[seen.get(c)][0] + '».'
        );
      seen.set(c, k);
    }
    return true;
  }
  function plain(c) {
    return !c.includes('Ctrl+') && !c.includes('Alt+') && !/^F\d+$/.test(c);
  }
  function money(n, c = {}) {
    n = Number(n) || 0;
    const precision = Math.max(0, Math.min(4, Number.isInteger(c.precision) ? c.precision : 2)),
      parts = new Intl.NumberFormat(c.numerals === 'arabic' ? 'ar-EG' : 'en-US', {
        useGrouping: c.group !== false,
        minimumFractionDigits: c.trim === false ? precision : 0,
        maximumFractionDigits: precision
      }).formatToParts(n);
    let out = parts
      .map((p) =>
        p.type === 'group'
          ? c.groupSeparator || (c.numerals === 'arabic' ? '٬' : ',')
          : p.type === 'decimal'
            ? c.decimalSeparator || (c.numerals === 'arabic' ? '٫' : '.')
            : p.value
      )
      .join('');
    if (c.numerals === 'arabic') out = out.replace(/[0-9]/g, (ch) => '٠١٢٣٤٥٦٧٨٩'[Number(ch)]);
    else out = out.replace(/[٠-٩]/g, (ch) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(ch)));
    return out;
  }
  function geometry(r, w, h) {
    const width = Math.min(Math.max(240, Number(r.w) || 600), Math.max(240, w - 16)),
      height = Math.min(Math.max(140, Number(r.h) || 400), Math.max(140, h - 60));
    return {
      w: width,
      h: height,
      x: Math.max(8, Math.min(w - width - 8, Number(r.x) || 8)),
      y: Math.max(8, Math.min(h - height - 45, Number(r.y) || 8))
    };
  }
  return { actions, chord, normalize, shortcuts, validateShortcuts, issue, plain, money, geometry };
});
