/* Business tools: range filters, WhatsApp-ready PDFs, and digital print estimator. */
(function () {
    const oldCan = can;
    can = function (key) {
        if (key === 'tab_digitalcalc') return !!getCurrentUser();
        return oldCan(key);
    };

    const oldTableApply = tableApply;
    const oldTableTools = tableTools;
    const oldResetTableView = resetTableView;
    const oldOpenTableFilter = openTableFilter;
    const oldCommitTableFilter = commitTableFilter;

    const validISODate = value => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '')); if (!m) return false; const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])); return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]); };
    const dateValue = value => String(value || '').slice(0, 10);
    const hasDate = range => !!(range && (range.from || range.to));
    const hasAmount = range => !!(range && (range.min !== '' && range.min != null || range.max !== '' && range.max != null));

    tableApply = function (key, rows) {
        const view = tableView(key), cols = tableCols(key);
        const dateRange = view.dateRange, amountRange = view.amountRange;
        if (!hasDate(dateRange) && !hasAmount(amountRange)) return oldTableApply(key, rows);
        const dateCol = cols.find(c => c.id === dateRange?.col && c.type === 'date');
        const amountCol = cols.find(c => c.id === amountRange?.col && ['number', 'cost'].includes(c.type));
        const selected = rows.filter(row => {
            if (dateCol) {
                const value = dateValue(dateCol.get(row));
                if (dateRange.from && (!value || value < dateRange.from)) return false;
                if (dateRange.to && (!value || value > dateRange.to)) return false;
            }
            if (amountCol) {
                const value = Number(amountCol.get(row) || 0);
                if (amountRange.min !== '' && amountRange.min != null && value < tableNumber(amountRange.min)) return false;
                if (amountRange.max !== '' && amountRange.max != null && value > tableNumber(amountRange.max)) return false;
            }
            return true;
        });
        return oldTableApply(key, selected);
    };

    tableTools = function (key, container) {
        oldTableTools(key, container);
        const bar = gid(key + 'Tools');
        bar?.querySelectorAll?.('[data-table-status]')?.forEach(el => el.remove());
    };

    resetTableView = function (key) {
        ss().tableViews[key] = { rules: [], sort: '', dir: 'asc', dateRange: null, amountRange: null };
        saveState(false);
        refreshTableView(key);
    };

    function rangeFields(key) {
        const cols = tableCols(key), dates = cols.filter(c => c.type === 'date'), amounts = cols.filter(c => ['number', 'cost'].includes(c.type));
        const view = tableView(key), dr = view.dateRange || {}, ar = view.amountRange || {};
        const optionList = list => list.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`).join('');
        return `
          <div id="tableQuickRanges" class="border rounded-xl p-4 mb-4 bg-slate-50 dark:bg-slate-800 dark:border-slate-600 space-y-4">
            <h3 class="font-black">فلترة سريعة بالنطاق</h3>
            ${dates.length ? `<div class="grid grid-cols-1 md:grid-cols-4 gap-2 items-end">
              <label class="text-xs font-bold">عمود التاريخ<select id="quickDateColumn" class="border rounded-lg p-2 w-full mt-1 dark:bg-slate-700 dark:border-slate-600"><option value="">اختر العمود</option>${optionList(dates)}</select></label>
              <label class="text-xs font-bold">من تاريخ<input id="quickDateFrom" type="date" class="border rounded-lg p-2 w-full mt-1 dark:bg-slate-700 dark:border-slate-600" value="${escapeHtml(dr.from || '')}"></label>
              <label class="text-xs font-bold">إلى تاريخ<input id="quickDateTo" type="date" class="border rounded-lg p-2 w-full mt-1 dark:bg-slate-700 dark:border-slate-600" value="${escapeHtml(dr.to || '')}"></label>
              <label class="text-xs font-bold">اختيار سريع<select id="quickDatePreset" class="border rounded-lg p-2 w-full mt-1 dark:bg-slate-700 dark:border-slate-600"><option value="custom">فترة مخصصة</option><option value="today">اليوم</option><option value="yesterday">أمس</option><option value="last7">آخر 7 أيام</option><option value="month">هذا الشهر</option><option value="lastmonth">الشهر السابق</option><option value="all">كل التواريخ</option></select></label>
            </div>` : '<p class="text-xs text-slate-500">لا يوجد عمود تاريخ في هذا الجدول.</p>'}
            ${amounts.length ? `<div class="grid grid-cols-1 md:grid-cols-3 gap-2 items-end pt-3 border-t">
              <label class="text-xs font-bold">عمود المبلغ / الرقم<select id="quickAmountColumn" class="border rounded-lg p-2 w-full mt-1 dark:bg-slate-700 dark:border-slate-600"><option value="">بدون تحديد</option>${optionList(amounts)}</select></label>
              <label class="text-xs font-bold">من قيمة<input id="quickAmountMin" inputmode="decimal" class="border rounded-lg p-2 w-full mt-1 dark:bg-slate-700 dark:border-slate-600" placeholder="مثال: 500" value="${escapeHtml(ar.min ?? '')}"></label>
              <label class="text-xs font-bold">إلى قيمة<input id="quickAmountMax" inputmode="decimal" class="border rounded-lg p-2 w-full mt-1 dark:bg-slate-700 dark:border-slate-600" placeholder="مثال: 2000" value="${escapeHtml(ar.max ?? '')}"></label>
            </div>` : '<p class="text-xs text-slate-500">لا يوجد عمود رقمي في هذا الجدول.</p>'}
            <p class="text-[11px] text-slate-500">النطاق السريع يعمل مع البحث والشروط الأخرى، ويشمل كل الصفحات والتصدير والتقرير.</p>
          </div>`;
    }

    function fillRangeControls(key) {
        const dates = tableCols(key).filter(c => c.type === 'date'), amounts = tableCols(key).filter(c => ['number', 'cost'].includes(c.type));
        const view = tableView(key), dr = view.dateRange || {}, ar = view.amountRange || {};
        const dc = gid('quickDateColumn'), ac = gid('quickAmountColumn');
        if (dc) dc.value = dr.col || dates[0]?.id || '';
        if (ac) ac.value = ar.col || '';
        const preset = gid('quickDatePreset');
        if (preset) preset.value = 'custom';
        if (!dr.from && !dr.to && preset) preset.value = 'all';
    }

    function localDate(date) {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    }

    function applyDatePreset(value) {
        const from = gid('quickDateFrom'), to = gid('quickDateTo'), now = new Date();
        let a = '', b = '';
        if (value === 'today') a = b = localDate(now);
        else if (value === 'yesterday') { const d = new Date(now); d.setDate(d.getDate() - 1); a = b = localDate(d); }
        else if (value === 'last7') { const d = new Date(now); d.setDate(d.getDate() - 6); a = localDate(d); b = localDate(now); }
        else if (value === 'month') { a = localDate(new Date(now.getFullYear(), now.getMonth(), 1)); b = localDate(now); }
        else if (value === 'lastmonth') { a = localDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)); b = localDate(new Date(now.getFullYear(), now.getMonth(), 0)); }
        if (from) from.value = a;
        if (to) to.value = b;
    }

    const originalOpenFilterWithRanges = oldOpenTableFilter;
    openTableFilter = function (key) {
        originalOpenFilterWithRanges(key);
        const modal = gid('tableFilterModal');
        if (!modal) return;
        modal.querySelector('#tableSortControls')?.insertAdjacentHTML('beforebegin', rangeFields(key));
        fillRangeControls(key);
        gid('quickDatePreset')?.addEventListener('change', e => { if (e.target.value === 'all') { gid('quickDateFrom').value = ''; gid('quickDateTo').value = ''; } else if (e.target.value !== 'custom') applyDatePreset(e.target.value); });
        [gid('quickDateFrom'), gid('quickDateTo')].filter(Boolean).forEach(el => el.addEventListener('input', () => { if (gid('quickDatePreset')) gid('quickDatePreset').value = 'custom'; }));
    };

    commitTableFilter = function () {
        const d = FILTER_DRAFT, cols = tableCols(d.key);
        for (const r of d.rules || []) {
            const c = cols.find(x => x.id === r.col);
            if (!c || ['empty', 'notempty'].includes(r.op)) continue;
            const numeric = ['number', 'cost'].includes(c.type), a = numeric ? tableNumber(r.value) : r.value, b = numeric ? tableNumber(r.to) : r.to;
            if (!r.value || numeric && !Number.isFinite(a) || r.op === 'between' && (!r.to || numeric && !Number.isFinite(b) || a > b)) {
                gid('filterError').textContent = 'راجع قيم الشروط وحدود النطاق؛ البداية يجب ألا تزيد عن النهاية.'; return;
            }
            if (c.type === 'date' && !validISODate(r.value) || c.type === 'date' && r.op === 'between' && !validISODate(r.to)) {
                gid('filterError').textContent = 'أدخل تاريخاً صحيحاً لكل حدود الفترة.'; return;
            }
        }
        const dateColumn = gid('quickDateColumn')?.value || '', from = gid('quickDateFrom')?.value || '', to = gid('quickDateTo')?.value || '';
        if ((from || to) && (!dateColumn || from && !validISODate(from) || to && !validISODate(to) || from && to && from > to)) {
            gid('filterError').textContent = 'راجع الفترة: اختر عمود تاريخ صحيحاً وتأكد أن تاريخ البداية لا يتجاوز النهاية.'; return;
        }
        const amountColumn = gid('quickAmountColumn')?.value || '', minText = gid('quickAmountMin')?.value.trim() || '', maxText = gid('quickAmountMax')?.value.trim() || '';
        const min = minText ? tableNumber(minText) : '', max = maxText ? tableNumber(maxText) : '';
        if ((minText || maxText) && (!amountColumn || minText && !Number.isFinite(min) || maxText && !Number.isFinite(max) || minText && maxText && min > max)) {
            gid('filterError').textContent = 'راجع حدّي المبلغ؛ أدخل أرقاماً صحيحة واجعل قيمة «من» أقل من أو تساوي «إلى».'; return;
        }
        ss().tableViews[d.key] = { rules: d.rules || [], sort: d.sort || '', dir: d.dir || 'asc', dateRange: (from || to) ? { col: dateColumn, from, to } : null, amountRange: (minText || maxText) ? { col: amountColumn, min, max } : null };
        saveState(false);
        gid('tableFilterModal')?.remove();
        refreshTableView(d.key);
    };

    // Prevent the previous implementation from dropping the quick range on a reset.
    window.resetTableView = resetTableView;

    function normalizePhone(value) {
        let n = String(value || '').replace(/[^\d]/g, '');
        if (n.startsWith('00')) n = n.slice(2);
        if (n.startsWith('0')) n = '20' + n.slice(1);
        if (n.length < 10 || n.length > 15) return '';
        return n;
    }

    let pendingWhatsAppPDF = null;
    function startWhatsAppPDF(phone, text, openPdf) {
        if (appState.isLocked) return permDeny();
        const normalized = normalizePhone(phone);
        if (!normalized) return showToast('أضف رقم هاتف صحيحاً بصيغة دولية في بيانات العميل أو المورد أولاً.', 'warning');
        pendingWhatsAppPDF = { phone: normalized, text };
        openPdf();
        const cancel = gid('pdfOptionsModal')?.querySelector('button');
        if (cancel) cancel.onclick = () => { pendingWhatsAppPDF = null; gid('pdfOptionsModal')?.remove(); };
    }

    window.sendInvoiceWhatsApp = function (orderId) {
        if (!can('inv_print')) return permDeny();
        const order = appState.orders.find(o => o.id === orderId), client = appState.clients.find(c => c.id === order?.clientId);
        if (!order || !client) return showToast('الفاتورة غير مرتبطة بعميل مسجل؛ أضف العميل ورقم هاتفه لإرسالها.', 'warning');
        startWhatsAppPDF(client.phone, `السلام عليكم ${client.name}، مرفق فاتورة رقم ${order.orderNo || ''} من ${ss().name || 'الحمد برنت'}. إجمالي الفاتورة ${formatCurrency(order.total)}، والمتبقي ${formatCurrency(orderRemaining(order))}.`, () => { previewInvoice(orderId); openDocumentPDF('invoice'); });
    };

    window.sendPartyStatementWhatsApp = function (type, id) {
        const isClient = type === 'client', permission = isClient ? 'cli_statement' : 'sup_statement';
        if (!can(permission)) return permDeny();
        const party = (isClient ? appState.clients : appState.suppliers).find(x => x.id === id);
        if (!party) return showToast('تعذر العثور على الحساب المحدد.', 'warning');
        const balance = isClient ? getClientBalance(id) : getSupplierBalance(id);
        const text = `السلام عليكم ${party.name}، مرفق كشف حسابك من ${ss().name || 'الحمد برنت'}، الرصيد الحالي ${formatCurrency(balance)}.`;
        startWhatsAppPDF(party.phone, text, () => { viewStatement(type, id); openDocumentPDF('statement'); });
    };

    const originalOpenDocumentPDF = openDocumentPDF;
    openDocumentPDF = function (...args) {
        const result = originalOpenDocumentPDF(...args);
        const modal = gid('pdfOptionsModal');
        if (modal && pendingWhatsAppPDF) {
            const cancel = modal.querySelector('section > div.flex.justify-end button');
            if (cancel) cancel.onclick = () => { pendingWhatsAppPDF = null; modal.remove(); };
        }
        return result;
    };

    const originalCommitDocumentPDF = commitDocumentPDF;
    commitDocumentPDF = async function (...args) {
        const result = await originalCommitDocumentPDF(...args);
        if (!pendingWhatsAppPDF) return result;
        if (result?.canceled) { pendingWhatsAppPDF = null; return result; }
        if (!result?.ok) return result;
        const pending = pendingWhatsAppPDF; pendingWhatsAppPDF = null;
        try {
            const opened = await window.api.openWhatsApp({ phone: pending.phone, text: pending.text, filePath: result.path });
            if (!opened?.ok) throw new Error(opened?.error || 'تعذر فتح واتساب');
            showToast('تم فتح محادثة واتساب وإظهار ملف PDF؛ أرفق الملف الظاهر في المحادثة ثم أرسله.', 'success');
        } catch (error) {
            showToast('تم حفظ PDF، لكن تعذر فتح واتساب: ' + error.message, 'warning');
        }
        return result;
    };

})();
