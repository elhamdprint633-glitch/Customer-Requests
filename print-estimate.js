(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./accounting-math-401.js'));
    else root.PrintEstimate = factory(root.AccountingMath401);
})(globalThis, function (math) {
    'use strict';

    const valid = (values, minimum) => values.every(value => Number.isFinite(value) && value >= minimum);
    const fits = (space, size, gap) => Math.max(0, Math.floor((space + gap + 1e-9) / (size + gap)));

    function sheetLayout(sheetWidth, sheetHeight, width, height, margin, gap, mixed, orientation, maxCols, maxRows) {
        const usableWidth = sheetWidth - 2 * margin;
        const usableHeight = sheetHeight - 2 * margin;
        const orientations = [
            { width, height, rotated: false },
            { width: height, height: width, rotated: true },
        ].map(group => ({
            ...group,
            cols: Math.min(maxCols || Infinity, fits(usableWidth, group.width, gap)),
            rows: Math.min(maxRows || Infinity, fits(usableHeight, group.height, gap))
        }));
        let groups = [orientations[orientation === 'rotate' ? 1 : 0]];
        let count = groups[0].cols * groups[0].rows;
        if (orientation === 'auto' && orientations[1].cols * orientations[1].rows > count) {
            groups = [orientations[1]];
            count = groups[0].cols * groups[0].rows;
        }
        const [straight, rotated] = orientations;
        if (mixed && orientation === 'auto' && !maxCols && !maxRows && straight.cols && rotated.cols && straight.rows <= 5000) {
            for (let rows = 1; rows < straight.rows; rows++) {
                const remaining = usableHeight - rows * (straight.height + gap);
                const otherRows = fits(remaining, rotated.height, gap);
                const mixedCount = rows * straight.cols + otherRows * rotated.cols;
                if (mixedCount > count) {
                    count = mixedCount;
                    groups = [{ ...straight, rows }, { ...rotated, rows: otherRows }];
                }
            }
        }
        return { count, groups };
    }

    function estimateSheet(options) {
        const { sheetWidth, sheetHeight, width, height, margin, gap, qty, price, sides, profit, finish, setup, mixed, orientation = 'auto', maxCols = 0, maxRows = 0 } = options;
        if (!valid([sheetWidth, sheetHeight, width, height], 0.01) ||
            !valid([margin, gap, price, profit, finish, setup], 0) ||
            !Number.isSafeInteger(qty) || qty < 1 || ![1, 2].includes(sides) ||
            !['auto', 'straight', 'rotate'].includes(orientation) ||
            ![maxCols, maxRows].every(limit => Number.isSafeInteger(limit) && limit >= 0)) {
            return { error: 'راجع المقاسات والكمية والتكاليف المدخلة.' };
        }
        const { count, groups } = sheetLayout(sheetWidth, sheetHeight, width, height, margin, gap, mixed, orientation, maxCols, maxRows);
        if (!count) return { error: orientation === 'auto' ? 'المقاس المطلوب أكبر من مساحة الفرخ المتاحة حتى بعد تدويره.' : 'المقاس لا يدخل بالاتجاه المحدد. غيّر الاتجاه أو اضبط المقاس.' };
        const sheets = Math.ceil(qty / count);
        const print = sheets * price * (sides === 2 ? 1.5 : 1);
        const extras = finish * qty + setup;
        const cost = print + extras;
        const selling = cost * (1 + profit / 100);
        if (!Number.isSafeInteger(count) || !Number.isSafeInteger(Math.round(selling * 100))) {
            return { error: 'القيم المدخلة أكبر من نطاق الحاسبة.' };
        }
        const waste = math.round(Math.max(0, 1 - (count * width / sheetWidth) * (height / sheetHeight)) * 100, 1);
        return { count, groups, sheets, waste, cost: math.round(cost), extras: math.round(extras), selling: math.round(selling) };
    }

    function estimateBanner({ width, height, qty, unit, price, extra, finish }) {
        if (!valid([width, height], 0.001) || !valid([price, extra, finish], 0) ||
            !Number.isSafeInteger(qty) || qty < 1 || !['cm', 'm'].includes(unit)) {
            return { error: 'راجع العرض والارتفاع والعدد والتكاليف.' };
        }
        const scale = unit === 'cm' ? 100 : 1;
        const widthM = width / scale;
        const heightM = height / scale;
        const areaOne = widthM * heightM;
        const area = areaOne * qty;
        const finishing = area * finish + extra;
        const total = area * price + finishing;
        if (!Number.isFinite(area) || !Number.isSafeInteger(Math.round(total * 100))) {
            return { error: 'القيم المدخلة أكبر من نطاق الحاسبة.' };
        }
        const selling = math.round(total);
        return { widthM, heightM, areaOne, area, finishing: math.round(finishing), selling, copyPrice: math.round(selling / qty) };
    }

    function estimateBags({ qty, price, screens, exposure, ink, finishing }) {
        if (!Number.isSafeInteger(qty) || qty < 1 || qty > 1e9 ||
            !Number.isSafeInteger(screens) || screens < 0 || screens > 1e6 ||
            !valid([price, exposure, ink, finishing], 0) || Math.max(price, exposure, ink, finishing) > 1e12)
            return { error: 'راجع عدد الشنط والشبلونات والأسعار المدخلة.' };
        const bags = math.lineTotal(qty, price);
        const setup = math.lineTotal(screens, exposure);
        const inkTotal = math.lineTotal(qty, ink);
        const finishingTotal = math.lineTotal(qty, finishing);
        const cents = [bags, setup, inkTotal, finishingTotal].reduce((n,v)=>n+math.scaled(v,2),0n);
        if (cents > BigInt(Number.MAX_SAFE_INTEGER)) return { error: 'الإجمالي خارج نطاق الحاسبة.' };
        const total = Number(cents) / 100;
        const unit = math.priceForGross(qty, total);
        if (unit == null) return { error: 'تعذر تمثيل سعر القطعة في الفاتورة.' };
        return { bags, setup, inkTotal, finishingTotal, total, unit };
    }
    return Object.freeze({ estimateSheet, estimateBanner, estimateBags });
});
