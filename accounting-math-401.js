(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AccountingMath401 = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  // Decimal rounding, half away from zero. Avoid binary-float half-cent errors.
  function decimalParts(value) {
    if (typeof value === 'boolean' || value === null || !Number.isFinite(Number(value)))
      throw Error('قيمة رقمية غير صالحة');
    const match = String(value).trim().match(/^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i);
    if (!match || !(match[2] || match[3])) throw Error('قيمة عشرية غير صالحة');
    const power = Number(match[4] || 0) - (match[3] || '').length;
    if (Math.abs(power) > 400) throw Error('قيمة خارج الحدود المسموحة');
    const sign = match[1] === '-' ? -1n : 1n;
    return { digits: sign * BigInt((match[2] || '') + (match[3] || '')), power };
  }
  function rescale(digits, shift) {
    if (shift >= 0) return digits * 10n ** BigInt(shift);
    const sign = digits < 0n ? -1n : 1n;
    const divisor = 10n ** BigInt(-shift);
    return sign * ((sign * digits + divisor / 2n) / divisor);
  }
  function scaled(value, places) {
    if (!Number.isInteger(places) || places < 0 || places > 8)
      throw Error('قيمة عشرية غير صالحة');
    const { digits, power } = decimalParts(value);
    return rescale(digits, power + places);
  }
  const round = (value, places = 2) => Number(scaled(value, places)) / 10 ** places;

  function legacyLineTotal(qty, price) {
    return Number(rescale(scaled(qty, 4) * scaled(price, 4), -6)) / 100;
  }
  function lineTotal(qty, price) {
    // Quantities use the existing four-place basis. Round currency only after multiplying the full unit price.
    const { digits, power } = decimalParts(price);
    return Number(rescale(scaled(qty, 4) * digits, power - 2)) / 100;
  }
  function salesDiscount(gross, type, value) {
    if (type === 'pct') {
      const { digits, power } = decimalParts(Math.min(value, 100));
      return Number(rescale(scaled(gross, 2) * digits, power - 2)) / 100;
    }
    return Math.min(gross, round(value));
  }
  function priceForGross(qty, gross) {
    const quantity = round(qty, 4);
    if (quantity <= 0 || !Number.isFinite(gross) || gross < 0 || gross > 1e12) return null;
    const price = gross / quantity;
    if (price > 1e12 || lineTotal(qty, price) !== gross) return null;
    return price;
  }
  function matchCents(target, first, last, calculate) {
    while (first <= last) {
      const middle = first + Math.floor((last - first) / 2);
      const actual = calculate(middle);
      if (actual === target) return middle;
      if (actual < target) first = middle + 1;
      else last = middle - 1;
    }
    return null;
  }
  function priceForNet(qty, amount, type, value) {
    if (!Number.isFinite(amount) || amount < 0 || amount > 1e12) return null;
    const target = round(amount);
    if (type === 'pct' && value >= 100) return target > 0 ? null : priceForGross(qty, 0);
    let gross = round(target + value);
    if (type === 'pct') {
      const cents = matchCents(Math.round(target * 100), Math.round(target * 100), 1e14, g =>
        Math.round((g / 100 - salesDiscount(g / 100, type, value)) * 100)
      );
      if (cents === null) return null;
      gross = cents / 100;
    }
    return priceForGross(qty, gross);
  }
  function reversePurchase(item, purchase) {
    const qty = round(Number(item.qty) - Number(purchase.qty), 4);
    if (qty < 0) throw Error('لا يمكن عكس وارد تم استهلاك كميته؛ سجّل تسوية موثقة بدلاً من حذف الوارد');
    const value =
      Number(item.qty) * Number(item.avgCost166 ?? item.buyPrice ?? 0) -
      (purchase.discountSchema408
        ? Number(purchase.total)
        : Number(purchase.qty) * Number(purchase.unitPrice));
    // Never conceal a negative residual value by replacing it with zero.
    // A consumed receipt needs a cost adjustment, not retroactive cancellation.
    const tolerance = Math.max(0.005, Math.abs(Number(item.qty)) * 0.000051);
    if (value < -tolerance || (qty === 0 && Math.abs(value) > tolerance))
      throw Error('عكس الوارد سيشوّه قيمة المخزون بعد الاستهلاك؛ سجّل تسوية موثقة');
    return { qty, average: qty > 0 ? round(Math.max(0, value) / qty, 4) : 0 };
  }
  function returnedAverage(item, qty, unitCost) {
    const totalQty = round(Number(item.qty) + Number(qty), 4);
    return totalQty > 0
      ? round(
          (Number(item.qty) * Number(item.avgCost166 ?? item.buyPrice ?? 0) +
            Number(qty) * Number(unitCost)) /
            totalQty,
          4
        )
      : 0;
  }
  function replacementCost(qty, oldQty, oldCost, currentCost) {
    if (!(Number(qty) > 0)) throw Error('كمية غير صالحة');
    const retained = Math.min(Number(qty), Number(oldQty) || 0);
    return round(
      (retained * Number(oldCost) + (Number(qty) - retained) * Number(currentCost)) / Number(qty),
      4
    );
  }
  function consumedAverage(item, qty, unitCost) {
    const left = round(Number(item.qty) - Number(qty), 4);
    if (left < 0) throw Error('المخزون غير كافٍ');
    const value =
      Number(item.qty) * Number(item.avgCost166 ?? item.buyPrice ?? 0) - Number(qty) * Number(unitCost);
    if (value < -Math.max(0.01, Number(item.qty) * 0.00011))
      throw Error('تكلفة الخصم تتجاوز قيمة المخزون');
    return left > 0 ? round(Math.max(0, value) / left, 4) : 0;
  }
  const treasuryBalance = (rows) =>
    Number(rows.reduce((sum, t) => sum + scaled(t.inAmount || 0, 2) - scaled(t.outAmount || 0, 2), 0n)) /
    100;
  return Object.freeze({
    treasuryBalance,
    scaled,
    round,
    lineTotal,
    legacyLineTotal,
    salesDiscount,
    priceForGross,
    priceForNet,
    matchCents,
    reversePurchase,
    returnedAverage,
    replacementCost,
    consumedAverage
  });
});
