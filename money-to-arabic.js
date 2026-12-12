(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AlhamdTafqeet = api;
})(typeof globalThis !== 'undefined' ? globalThis : null, function () {
  'use strict';

  const ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const HUNDREDS = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

  function under1000(n) {
    const num = Math.floor(n) % 1000;
    if (num === 0) return '';
    const h = Math.floor(num / 100);
    const rem = num % 100;
    const parts = [];
    if (h) parts.push(HUNDREDS[h]);
    if (rem > 0) {
      if (rem < 20) {
        parts.push(ONES[rem]);
      } else {
        const o = rem % 10;
        const t = Math.floor(rem / 10);
        if (o) parts.push(`${ONES[o]} و${TENS[t]}`);
        else parts.push(TENS[t]);
      }
    }
    return parts.join(' و');
  }

  function integerToArabic(n) {
    const num = Math.floor(Math.abs(Number(n) || 0));
    if (num === 0) return 'صفر';
    const parts = [];
    if (!Number.isSafeInteger(num)) return 'رقم خارج النطاق';
    const scales = [
      ['', '', ''],
      ['ألف', 'ألفان', 'آلاف'],
      ['مليون', 'مليونان', 'ملايين'],
      ['مليار', 'ملياران', 'مليارات'],
      ['تريليون', 'تريليونان', 'تريليونات'],
      ['كوادريليون', 'كوادريليونان', 'كوادريليونات'],
    ];
    for (let i = scales.length - 1; i > 0; i--) {
      const chunk = Math.floor(num / (1000 ** i)) % 1000;
      if (!chunk) continue;
      const [singular, dual, plural] = scales[i];
      parts.push(chunk === 1 ? singular : chunk === 2 ? dual : under1000(chunk) + ' ' + (chunk <= 10 ? plural : singular));
    }
    if (num % 1000) parts.push(under1000(num % 1000));
    return parts.join(' و');
  }

  function moneyToArabic(amount, currency = 'ج.م') {
    if (!Number.isFinite(Number(amount))) return 'المبلغ خارج النطاق';
    const val = Math.round(Math.abs(Number(amount)) * 100);
    if (!Number.isSafeInteger(val)) return 'المبلغ خارج النطاق';
    const whole = Math.floor(val / 100);
    const frac = val % 100;
    const isEgp = !currency || /ج\.?\s*م|جنيه|EGP/i.test(currency);
    const isSar = /ر\.?س|ريال|SAR/i.test(currency);
    const isAed = /د\.?إ|درهم|AED/i.test(currency);
    const isUsd = /\$|دولار|USD/i.test(currency);
    const mainUnit = isEgp
      ? (whole === 1 ? 'جنيه مصري' : (whole >= 3 && whole <= 10 ? 'جنيهات مصرية' : 'جنيهاً مصرياً'))
      : isSar ? (whole === 1 ? 'ريال سعودي' : (whole >= 3 && whole <= 10 ? 'ريالات سعودية' : 'ريالاً سعودياً'))
      : isAed ? (whole === 1 ? 'درهم إماراتي' : (whole >= 3 && whole <= 10 ? 'دراهم إماراتية' : 'درهماً إماراتياً'))
      : isUsd ? (whole === 1 ? 'دولار أمريكي' : (whole >= 3 && whole <= 10 ? 'دولارات أمريكية' : 'دولاراً أمريكياً'))
      : currency;
    const subUnit = isEgp ? (frac >= 3 && frac <= 10 ? 'قروش' : 'قرشاً')
      : isSar ? (frac >= 3 && frac <= 10 ? 'هللات' : 'هللة')
      : isAed ? (frac >= 3 && frac <= 10 ? 'فلوس' : 'فلساً')
      : isUsd ? (frac >= 3 && frac <= 10 ? 'سنتات' : 'سنتاً')
      : 'جزء';

    const prefix = Number(amount) < 0 ? 'سالب ' : '';
    const wholeTxt = `${integerToArabic(whole)} ${mainUnit}`;
    if (frac === 0) return `فقط ${prefix}${wholeTxt} لا غير`;
    return `فقط ${prefix}${wholeTxt} و${integerToArabic(frac)} ${subUnit} لا غير`;
  }

  return Object.freeze({ integerToArabic, moneyToArabic });
});
