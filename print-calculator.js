(function () {
    'use strict';

    const root = gid('view-digitalcalc');
    const tabs = [...root.querySelectorAll('[role="tab"]')];
    const sheetPanel = gid('printCalcSheet');
    const bannerPanel = gid('bannerCalculator');
    const number = id => {
        const input = gid(id);
        return input.type === 'number' ? input.valueAsNumber : evalExpr(input.value);
    };
    const text = (id, value) => { gid(id).textContent = value; };
    const quantity = value => value.toLocaleString(NL(), { maximumFractionDigits: 3 });
    const words = amount => AlhamdTafqeet.moneyToArabic(amount, moneyCfg().symbol);

    function selectTab(button, focus = false) {
        for (const tab of tabs) {
            const active = tab === button;
            tab.setAttribute('aria-selected', String(active));
            tab.tabIndex = active ? 0 : -1;
            gid(tab.getAttribute('aria-controls')).hidden = !active;
        }
        if (button.id === 'printCalcBagsTab') loadBagSizes();
        if (focus) button.focus();
    }

    for (const [index, tab] of tabs.entries()) {
        tab.addEventListener('click', () => selectTab(tab));
        tab.addEventListener('keydown', event => {
            const next = { ArrowLeft: (index + 1) % tabs.length, ArrowRight: (index + tabs.length - 1) % tabs.length,
                Home: 0, End: tabs.length - 1 }[event.key];
            if (next === undefined) return;
            event.preventDefault();
            selectTab(tabs[next], true);
        });
    }

    function sheetOptions() {
        return {
            sheetWidth: number('dcSheetWidth'), sheetHeight: number('dcSheetHeight'),
            width: number('dcWidth'), height: number('dcHeight'),
            qty: number('dcQty'), margin: number('dcMargin'), gap: number('dcGap'),
            price: number('dcQuarterPrice'), sides: Number(gid('dcSides').value),
            profit: number('dcMarginPct'), finish: number('dcFinish'), setup: number('dcSetup'),
            mixed: gid('dcMixed').checked,
            orientation: gid('dcOrientation').value, maxCols: number('dcMaxCols'), maxRows: number('dcMaxRows')
        };
    }

    function sheetDiagram(options, result) {
        const { sheetWidth, sheetHeight, margin, gap } = options;
        const scale = Math.min(340 / sheetWidth, 247 / sheetHeight);
        const width = sheetWidth * scale;
        const height = sheetHeight * scale;
        const x = 10 + margin * scale;
        let y = x;
        const patterns = [];
        const blocks = [];
        for (const [index, group] of result.groups.entries()) {
            const pitchX = (group.width + gap) * scale;
            const pitchY = (group.height + gap) * scale;
            const pieceWidth = group.width * scale;
            const pieceHeight = group.height * scale;
            const inset = Math.min(0.9, pieceWidth / 8, pieceHeight / 8);
            const id = 'print-calc-pattern-' + index;
            patterns.push(`<pattern id="${id}" x="${x}" y="${y}" width="${pitchX}" height="${pitchY}" patternUnits="userSpaceOnUse">
                <rect x="${inset}" y="${inset}" width="${pieceWidth - 2 * inset}" height="${pieceHeight - 2 * inset}" rx="${Math.min(2, inset * 2)}" fill="var(--calc-soft)" stroke="var(--calc-accent)" stroke-width="${inset}"/>
            </pattern>`);
            blocks.push(`<rect x="${x}" y="${y}" width="${group.cols * pitchX - gap * scale}" height="${group.rows * pitchY - gap * scale}" fill="url(#${id})"/>`);
            y += group.rows * pitchY;
        }
        gid('dcDiagram').innerHTML = `<svg aria-hidden="true" viewBox="0 0 ${width + 20} ${height + 20}">
            <defs>${patterns.join('')}</defs>
            <rect x="10" y="10" width="${width}" height="${height}" rx="4" fill="var(--calc-fill)" stroke="var(--calc-line)" stroke-width="1.5"/>
            ${blocks.join('')}
        </svg>`;
    }

    function syncPieceDimensions() {
        for (const [input, output] of [['dcWidth', 'dcResultWidth'], ['dcHeight', 'dcResultHeight']]) {
            const value = number(input);
            gid(output).value = Number.isFinite(value) ? Number((value * 10).toPrecision(12)) : '';
        }
    }

    function refreshSheet() {
        const options = sheetOptions();
        gid('dcMixed').disabled = options.orientation !== 'auto' || options.maxCols > 0 || options.maxRows > 0;
        const result = PrintEstimate.estimateSheet(options);
        const invalid = Boolean(result.error);
        gid('dcDiagram').hidden = invalid;
        gid('dcSummary').hidden = invalid;
        gid('dcMessage').hidden = !invalid;
        gid('dcAddInvoiceBtn144').hidden = invalid || !can('inv_create') || !can('tab_orders');
        text('dcMessage', result.error || '');
        if (invalid) {
            text('dcLayout', '');
            return;
        }
        const [group] = result.groups;
        const mixed = result.groups.length > 1;
        const direction = group.rotated ? 'توزيع مُدوّر 90°' : 'الاتجاه الأصلي';
        text('dcLayout', mixed ? 'رص مختلط (الأوفر)' : direction + (options.orientation === 'auto' ? ' (تلقائي)' : ' (يدوي)'));
        text('dcFit', `${quantity(result.count)} قطعة${mixed ? '' : ` (${quantity(group.cols)} × ${quantity(group.rows)})`}`);
        text('dcSheets', `${quantity(result.sheets)} فرخ`);
        text('dcWaste', quantity(result.waste) + '%');
        text('dcPrintCost', formatCurrency(result.cost));
        text('dcExtraCost', formatCurrency(result.extras));
        gid('dcExtrasRow').hidden = result.extras === 0;
        text('dcTotal', formatCurrency(result.selling));
        sheetDiagram(options, result);
    }

    function bannerOptions() {
        return { width: number('bcWidth'), height: number('bcHeight'), qty: number('bcQty'),
            unit: gid('bcMeasure').value, price: number('bcPrice'), extra: number('bcExtra'), finish: number('bcFinish') };
    }

    function refreshBanner() {
        const result = PrintEstimate.estimateBanner(bannerOptions());
        const invalid = Boolean(result.error);
        gid('bcSummary').hidden = invalid;
        gid('bcWords').hidden = invalid;
        gid('bcMessage').hidden = !invalid;
        gid('bcAddInvoice').hidden = invalid || !can('inv_create') || !can('tab_orders');
        text('bcMessage', result.error || '');
        if (invalid) return;
        text('bcUnitArea', quantity(result.areaOne) + ' م²');
        text('bcArea', quantity(result.area) + ' م²');
        text('bcExtraCost', formatCurrency(result.finishing));
        text('bcUnit', formatCurrency(result.copyPrice));
        text('bcTotal', formatCurrency(result.selling));
        text('bcWords', words(result.selling));
    }

    function loadBagSizes() {
        const select = gid('bagItem'), prior = select.value;
        select.replaceChildren(new Option('اختر الصنف والمقاس', ''),
            ...(appState.items || []).map(item => new Option([item.name,item.code,item.unit].filter(Boolean).join(' — '), String(item.id))));
        select.value = prior;
        refreshBags();
    }

    function bagQuote() {
        const item = (appState.items || []).find(i=>String(i.id) === gid('bagItem').value);
        if (!item) return { error: 'اختر مقاس الشنطة من المخزن لعرض السعر.' };
        if (item.sellPrice == null || item.sellPrice === '') return { item, error: 'أضف سعر بيع لهذا المقاس في المخزن.' };
        const options = { qty: number('bagQty'), price: Number(item.sellPrice), screens: number('bagScreens'),
            exposure: number('bagExposure'), ink: number('bagInk'), finishing: number('bagFinish') };
        return { item, ...options, ...PrintEstimate.estimateBags(options) };
    }

    function refreshBags() {
        const q = bagQuote();
        gid('bagPrice').value = q.item?.sellPrice ?? '';
        gid('bagSummary').hidden = Boolean(q.error);
        gid('bagInsert').hidden = Boolean(q.error) || !can('inv_create') || !can('tab_orders');
        text('bagMessage', q.error || (q.qty > Number(q.item.qty) ? 'الكمية المطلوبة أكبر من الرصيد المتاح.' : ''));
        if (q.error) return;
        for (const [id, value] of [['bagBase',q.bags], ['bagSetupTotal',q.setup], ['bagInkTotal',q.inkTotal],
            ['bagFinishTotal',q.finishingTotal], ['bagTotal',q.total]]) text(id, formatCurrency(value));
        text('bagUnit', formatUnitPrice(q.unit));
    }
    gid('bagCalculator').addEventListener('input', refreshBags);
    gid('bagItem').addEventListener('change', refreshBags);
    gid('bagInsert').addEventListener('click', () => {
        const q = bagQuote();
        if (q.error) return refreshBags();
        chooseCalculatorInvoice142({ itemId:q.item.id, desc:q.item.name, qty:q.qty, unit:q.unit,
            notes:'طباعة شنط — عدد الشبلونات '+q.screens }, 'الشنط');
    });

    function refreshWords() {
        const amount = number('printCalcAmount');
        text('printCalcSpelling', Number.isNaN(amount) ? 'أدخل مبلغًا للتفقيط.' : words(amount));
    }

    function refreshCalculator() {
        for (const label of root.querySelectorAll('[data-calc-currency]')) label.textContent = moneyCfg().symbol || 'العملة';
        for (const [id, key] of [['dcQuarterPrice', 'digitalQuarterPrice'], ['bcPrice', 'bannerPricePerMeter']]) {
            const input = gid(id);
            const saved = ss()[key];
            input.value = saved != null && Number.isFinite(Number(saved)) && Number(saved) >= 0 ? saved : input.defaultValue;
        }
        if (!gid('bagCalculator').hidden) loadBagSizes();
        refreshSheet();
        refreshBanner();
        refreshWords();
    }

    function storePrice(id, key) {
        const value = number(id);
        if (appState.isLocked || !Number.isFinite(value) || value < 0 || ss()[key] === value) return;
        ss()[key] = value;
        saveState(false);
    }

    sheetPanel.addEventListener('input', event => {
        if (event.target.matches('#dcSheetWidth,#dcSheetHeight')) {
            gid('dcPreset').value = number('dcSheetWidth') + 'x' + number('dcSheetHeight');
            if (gid('dcPreset').selectedIndex === -1) gid('dcPreset').value = '';
        }
        if (event.target.matches('#dcWidth,#dcHeight')) syncPieceDimensions();
        if (event.target.matches('#dcResultWidth,#dcResultHeight')) {
            const cm = event.target.id === 'dcResultWidth' ? 'dcWidth' : 'dcHeight';
            const mm = number(event.target.id);
            gid(cm).value = Number.isFinite(mm) ? Number((mm / 10).toPrecision(12)) : '';
        }
        if (event.target.matches('input')) refreshSheet();
    });
    gid('dcPreset').addEventListener('change', event => {
        if (!event.target.value) {
            gid('dcSheetWidth').focus();
            return;
        }
        const [width, height] = event.target.value.split('x');
        gid('dcSheetWidth').value = width;
        gid('dcSheetHeight').value = height;
        refreshSheet();
    });
    gid('dcSides').addEventListener('change', refreshSheet);
    gid('dcOrientation').addEventListener('change', refreshSheet);
    for (const button of sheetPanel.querySelectorAll('[data-piece-step]')) {
        button.addEventListener('click', () => {
            const input = gid(button.dataset.pieceStep);
            const value = number(input.id);
            if (!Number.isFinite(value)) return input.focus();
            input.value = Math.max(0.1, Number((value + Number(button.dataset.step)).toPrecision(12)));
            input.dispatchEvent(new Event('input', { bubbles: true }));
        });
    }
    gid('dcQuarterPrice').addEventListener('change', () => storePrice('dcQuarterPrice', 'digitalQuarterPrice'));
    gid('dcReset').addEventListener('click', () => {
        for (const input of sheetPanel.querySelectorAll('input:not(#dcQuarterPrice)')) {
            input.value = input.defaultValue;
            if (input.type === 'checkbox') input.checked = input.defaultChecked;
        }
        gid('dcPreset').selectedIndex = 0;
        gid('dcSides').value = '2';
        gid('dcOrientation').value = 'auto';
        syncPieceDimensions();
        refreshSheet();
    });
    bannerPanel.addEventListener('input', event => {
        if (event.target.matches('input')) refreshBanner();
    });
    gid('bcMeasure').addEventListener('change', event => {
        const meters = event.target.value === 'm';
        for (const id of ['bcWidth', 'bcHeight']) {
            const value = number(id);
            if (Number.isFinite(value)) gid(id).value = Number((meters ? value / 100 : value * 100).toPrecision(12));
        }
        for (const label of bannerPanel.querySelectorAll('[data-banner-unit]')) label.textContent = meters ? 'م' : 'سم';
        refreshBanner();
    });
    gid('bcPrice').addEventListener('change', () => storePrice('bcPrice', 'bannerPricePerMeter'));
    gid('printCalcAmount').addEventListener('input', refreshWords);

    function addSheetToInvoice() {
        const options = sheetOptions();
        const result = PrintEstimate.estimateSheet(options);
        const sides = options.sides === 2 ? 'وجهين' : 'وجه واحد';
        const desc = `طباعة ديجيتال / أوفست ${options.width} × ${options.height} سم (${options.qty} قطعة — ${result.sheets} فرخ، ${sides})`;
        return chooseCalculatorInvoice142(result.error ? result : { qty: 1, unit: result.selling, desc }, 'الديجيتال والأوفست');
    }

    function addBannerToInvoice() {
        const options = bannerOptions();
        const result = PrintEstimate.estimateBanner(options);
        const desc = `بانر / فلكس / فينيل ${result.widthM} × ${result.heightM} م — ${options.qty} نسخة`;
        return chooseCalculatorInvoice142(result.error ? result : { qty: 1, unit: result.selling, desc }, 'البنر والفلكس');
    }

    gid('dcAddInvoiceBtn144').addEventListener('click', addSheetToInvoice);
    gid('bcAddInvoice').addEventListener('click', addBannerToInvoice);
    window.addBannerToInvoice = addBannerToInvoice;
    window.addDigitalPrintToInvoice142 = addSheetToInvoice;
    registerTabChange('print-calculator', { after(id) { if (id === 'digitalcalc' && !appState.isLocked) refreshCalculator(); } });
})();
