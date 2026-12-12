(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.InventoryCategories710 = api;
})(globalThis, function () {
  'use strict';

  const DEFAULT_CATEGORIES = [
    'ورق وكروت',
    'أحبار ومذيبات',
    'بنر وفلكس وخامات',
    'أكياس وتغليف',
    'هدايا وسبلميشن',
    'زنكات وشبلونات',
    'خامات عامة',
  ];

  function normalizeName(raw) {
    return String(raw ?? '').replace(/\s+/g, ' ').trim();
  }

  function ensureCategories(state) {
    if (!state || typeof state !== 'object') return DEFAULT_CATEGORIES.slice();
    const list = Array.isArray(state.categories) && state.categories.length
      ? state.categories
      : DEFAULT_CATEGORIES.slice();
    const seen = new Set();
    const clean = [];
    for (const entry of list) {
      const name = normalizeName(entry);
      if (name && !seen.has(name)) {
        seen.add(name);
        clean.push(name);
      }
    }
    for (const item of (state.items || [])) {
      const name = normalizeName(item && item.category);
      if (name && !seen.has(name)) {
        seen.add(name);
        clean.push(name);
      }
    }
    if (!clean.length) clean.push(...DEFAULT_CATEGORIES);
    state.categories = clean;
    return state.categories;
  }

  function countItemsByCategory(state, categoryName) {
    const target = normalizeName(categoryName);
    if (!target || !state || !Array.isArray(state.items)) return 0;
    let count = 0;
    for (const item of state.items) {
      if (normalizeName(item && item.category) === target) count++;
    }
    return count;
  }

  function addCategory(state, rawName) {
    const cats = ensureCategories(state);
    const name = normalizeName(rawName);
    if (!name) return { ok: false, error: 'أدخل اسم التصنيف أولاً.' };
    if (name.length > 80) return { ok: false, error: 'اسم التصنيف طويل جداً (الحد الأقصى 80 حرفاً).' };
    if (cats.some(c => c.toLowerCase() === name.toLowerCase())) {
      return { ok: false, duplicate: true, error: 'هذا التصنيف موجود بالفعل.' };
    }
    cats.push(name);
    return { ok: true, name, categories: cats.slice() };
  }

  function renameCategory(state, oldRaw, newRaw) {
    const cats = ensureCategories(state);
    const oldName = normalizeName(oldRaw);
    const newName = normalizeName(newRaw);
    const idx = cats.indexOf(oldName);
    if (idx < 0) return { ok: false, error: 'التصنيف غير موجود.' };
    if (!newName) return { ok: false, error: 'أدخل الاسم الجديد للتصنيف.' };
    if (newName.length > 80) return { ok: false, error: 'اسم التصنيف طويل جداً (الحد الأقصى 80 حرفاً).' };
    if (newName === oldName) return { ok: true, oldName, newName, updatedItems: 0, unchanged: true };
    if (cats.some((c, i) => i !== idx && c.toLowerCase() === newName.toLowerCase())) {
      return { ok: false, duplicate: true, error: 'يوجد تصنيف آخر بنفس الاسم.' };
    }
    cats[idx] = newName;
    let updatedItems = 0;
    for (const item of (state.items || [])) {
      if (item && normalizeName(item.category) === oldName) {
        item.category = newName;
        updatedItems++;
      }
    }
    return { ok: true, oldName, newName, updatedItems, categories: cats.slice() };
  }

  function deleteCategory(state, rawName, rawReassignTo = '') {
    const cats = ensureCategories(state);
    const name = normalizeName(rawName);
    const idx = cats.indexOf(name);
    if (idx < 0) return { ok: false, error: 'التصنيف غير موجود.' };
    if (cats.length <= 1) {
      return { ok: false, error: 'لا يمكن حذف آخر تصنيف؛ يجب بقاء تصنيف واحد على الأقل.' };
    }
    const usedCount = countItemsByCategory(state, name);
    const reassignTo = normalizeName(rawReassignTo);
    if (usedCount > 0) {
      if (!reassignTo || reassignTo === name || !cats.includes(reassignTo)) {
        return {
          ok: false,
          needsReassign: true,
          usedCount,
          error: `هذا التصنيف مرتبط بعدد ${usedCount} صنف. اختر تصنيفاً بديلاً لنقل الأصناف قبل الحذف.`,
        };
      }
      for (const item of (state.items || [])) {
        if (item && normalizeName(item.category) === name) {
          item.category = reassignTo;
        }
      }
    }
    cats.splice(idx, 1);
    return { ok: true, name, movedItems: usedCount, reassignTo: usedCount > 0 ? reassignTo : '', categories: cats.slice() };
  }

  const api = {
    DEFAULT_CATEGORIES,
    normalizeName,
    ensureCategories,
    countItemsByCategory,
    addCategory,
    renameCategory,
    deleteCategory,
  };

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const esc = s => (typeof window.escapeHtml === 'function'
      ? window.escapeHtml(s)
      : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));

    function syncAllCategoryViews(selectNewValue) {
      if (typeof window.appState === 'undefined' || !window.appState) return;
      const cats = ensureCategories(window.appState);
      const opt = c => `<option value="${esc(c)}">${esc(c)}</option>`;

      const filterEl = document.getElementById('filterInventoryCategory');
      if (filterEl) {
        const prev = filterEl.value;
        filterEl.innerHTML = '<option value="">كل التصنيفات</option>' + cats.map(opt).join('');
        filterEl.value = cats.includes(prev) ? prev : '';
      }

      const itemEl = document.getElementById('itemCategory');
      if (itemEl) {
        const prev = selectNewValue && cats.includes(selectNewValue) ? selectNewValue : itemEl.value;
        itemEl.innerHTML = cats.map(opt).join('');
        if (prev && cats.includes(prev)) itemEl.value = prev;
        else if (cats.length) itemEl.value = cats[0];
      }

      try { window.SearchChoices404?.refresh?.(); } catch (_) {}
      try { if (typeof window.renderInventoryTable === 'function') window.renderInventoryTable(); } catch (_) {}
      try { if (typeof window.renderStockTakeTable === 'function') window.renderStockTakeTable(); } catch (_) {}
      try { if (typeof window.tableRenderTools === 'function') window.tableRenderTools('inventoryTableBody'); } catch (_) {}
    }

    window.refreshCategorySelects = function (selectNewValue) {
      syncAllCategoryViews(selectNewValue);
    };

    function ensureCatMgrStyle() {
      if (document.getElementById('cat710-style')) return;
      const st = document.createElement('style');
      st.id = 'cat710-style';
      st.textContent = `
        #catMgr{position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,.62);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px}
        #catMgr .cat710-card{background:#fff;color:#0f172a;border:1px solid #e2e8f0;border-radius:16px;padding:20px;width:100%;max-width:520px;box-shadow:0 24px 54px rgba(15,23,42,.28)}
        #catMgr .cat710-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:12px;border-bottom:1px solid #e2e8f0}
        #catMgr .cat710-badge{font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px;background:#f0fdfa;color:#0f766e}
        #catMgr .cat710-count{font-size:11px;padding:2px 8px;border-radius:6px;background:#f1f5f9;color:#475569;flex-shrink:0}
        #catMgr .cat710-input,#catMgr .cat710-select{width:100%;padding:8px 12px;font-size:12px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;outline:none}
        #catMgr .cat710-input:focus,#catMgr .cat710-select:focus{border-color:#0d9488;box-shadow:0 0 0 2px rgba(13,148,136,.22)}
        #catMgr .cat710-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 8px;border-radius:10px}
        #catMgr .cat710-row:hover{background:#f8fafc}
        #catMgr .cat710-edit-box{padding:10px 12px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;margin:4px 0}
        #catMgr .cat710-del-box{padding:10px 12px;border-radius:12px;background:#fff1f2;border:1px solid #fecdd3;margin:4px 0}
        #catMgr .cat710-btn{padding:6px 10px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;border:1px solid transparent}
        #catMgr .cat710-btn-primary{background:#0d9488;color:#fff}
        #catMgr .cat710-btn-primary:hover{background:#0f766e}
        #catMgr .cat710-btn-ghost{background:#f1f5f9;color:#334155;border-color:#e2e8f0}
        #catMgr .cat710-btn-ghost:hover{background:#e2e8f0}
        #catMgr .cat710-btn-danger{background:#e11d48;color:#fff}
        #catMgr .cat710-btn-danger:hover{background:#be123c}
        #catMgr .cat710-btn-danger-soft{background:#fff1f2;color:#e11d48;border-color:#fecdd3}
        #catMgr .cat710-btn-danger-soft:hover{background:#ffe4e6}
        #catMgr .cat710-btn:disabled{opacity:.4;cursor:not-allowed}
        #catMgr .cat710-msg{font-size:12px;font-weight:700;padding:8px 12px;border-radius:10px;border:1px solid #fde68a;background:#fffbeb;color:#92400e}
        #catMgr .cat710-msg.is-success{border-color:#a7f3d0;background:#ecfdf5;color:#047857}
        #catMgr .cat710-msg.is-danger{border-color:#fecdd3;background:#fff1f2;color:#be123c}
        body.dark #catMgr .cat710-card{background:#1e293b;color:#f1f5f9;border-color:#334155}
        body.dark #catMgr .cat710-head{border-color:#334155}
        body.dark #catMgr .cat710-badge{background:rgba(13,148,136,.24);color:#5eead4}
        body.dark #catMgr .cat710-count{background:#334155;color:#cbd5e1}
        body.dark #catMgr .cat710-input,body.dark #catMgr .cat710-select{background:#0f172a;color:#f1f5f9;border-color:#475569}
        body.dark #catMgr .cat710-row:hover{background:rgba(51,65,85,.5)}
        body.dark #catMgr .cat710-edit-box{background:#334155;border-color:#475569}
        body.dark #catMgr .cat710-del-box{background:rgba(136,19,55,.35);border-color:#9f1239}
        body.dark #catMgr .cat710-btn-ghost{background:#334155;color:#e2e8f0;border-color:#475569}
        body.dark #catMgr .cat710-btn-ghost:hover{background:#475569}
        body.dark #catMgr .cat710-btn-danger-soft{background:rgba(136,19,55,.45);color:#fda4af;border-color:#9f1239}
        body.dark #catMgr .cat710-msg{background:rgba(120,53,15,.35);border-color:#92400e;color:#fde68a}
        body.dark #catMgr .cat710-msg.is-success{background:rgba(6,78,59,.4);border-color:#065f46;color:#6ee7b7}
        body.dark #catMgr .cat710-msg.is-danger{background:rgba(136,19,55,.45);border-color:#9f1239;color:#fda4af}
      `;
      document.head.appendChild(st);
    }

    function openCategoryManager(options = {}) {
      if (typeof window.appState === 'undefined' || !window.appState) return;
      if (typeof window.can === 'function' && !window.can('stock_edit') && !window.can('stock_add')) {
        return typeof window.permDeny === 'function' ? window.permDeny() : undefined;
      }
      ensureCatMgrStyle();
      ensureCategories(window.appState);
      document.getElementById('catMgr')?.remove();

      let editingName = '';
      let deletingName = '';
      let statusMsg = '';
      let statusKind = 'info';

      const overlay = document.createElement('div');
      overlay.id = 'catMgr';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', 'إدارة تصنيفات المخزن');

      const close = () => {
        document.removeEventListener('keydown', onKey);
        overlay.remove();
      };
      const onKey = e => {
        if (e.key === 'Escape') {
          if (editingName || deletingName) {
            editingName = '';
            deletingName = '';
            render();
          } else {
            close();
          }
        }
      };
      document.addEventListener('keydown', onKey);
      overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

      function setMsg(text, kind = 'info') {
        statusMsg = text || '';
        statusKind = kind;
      }

      function canEdit() {
        return typeof window.can !== 'function' || window.can('stock_edit');
      }
      function canAdd() {
        return typeof window.can !== 'function' || window.can('stock_add') || window.can('stock_edit');
      }

      function render() {
        const cats = ensureCategories(window.appState);
        const msgCls = statusKind === 'danger'
          ? 'is-danger'
          : statusKind === 'success'
            ? 'is-success'
            : '';

        const rowsHtml = cats.map((cat, idx) => {
          const count = countItemsByCategory(window.appState, cat);
          const isEditing = editingName === cat;
          const isDeleting = deletingName === cat;

          if (isEditing) {
            return `<div class="cat710-edit-box space-y-2" data-cat-row="${idx}">
              <div class="flex items-center gap-2">
                <input type="text" data-cat-rename-input class="cat710-input flex-1" value="${esc(cat)}" maxlength="80">
                <button type="button" data-cat-rename-save="${esc(cat)}" class="cat710-btn cat710-btn-primary">حفظ</button>
                <button type="button" data-cat-cancel class="cat710-btn cat710-btn-ghost">إلغاء</button>
              </div>
              <p class="text-xs opacity-75">سيتم تحديث اسم التصنيف تلقائياً في جميع الأصناف المرتبطة (${count} صنف).</p>
            </div>`;
          }

          if (isDeleting) {
            const others = cats.filter(c => c !== cat);
            const reassignUi = count > 0
              ? `<div class="space-y-2">
                  <p class="text-xs font-bold">يوجد ${count} صنف ضمن «${esc(cat)}». اختر التصنيف البديل لنقلها قبل الحذف:</p>
                  <select data-cat-reassign class="cat710-select">
                    ${others.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join('')}
                  </select>
                </div>`
              : `<p class="text-xs font-bold">هل تريد حذف التصنيف «${esc(cat)}»؟</p>`;
            return `<div class="cat710-del-box space-y-2" data-cat-row="${idx}">
              ${reassignUi}
              <div class="flex items-center justify-end gap-2">
                <button type="button" data-cat-cancel class="cat710-btn cat710-btn-ghost">إلغاء</button>
                <button type="button" data-cat-delete-confirm="${esc(cat)}" class="cat710-btn cat710-btn-danger">${count > 0 ? 'نقل الأصناف وحذف' : 'تأكيد الحذف'}</button>
              </div>
            </div>`;
          }

          return `<div class="cat710-row" data-cat-row="${idx}">
            <div class="min-w-0 flex items-center gap-2">
              <span class="font-bold truncate">${esc(cat)}</span>
              <span class="cat710-count">${count} صنف</span>
            </div>
            ${canEdit() ? `<div class="flex items-center gap-2 shrink-0">
              <button type="button" data-cat-edit="${esc(cat)}" title="تعديل اسم التصنيف" class="cat710-btn cat710-btn-ghost"><i class="fa-solid fa-pen"></i><span>تعديل</span></button>
              <button type="button" data-cat-delete="${esc(cat)}" ${cats.length <= 1 ? 'disabled' : ''} title="حذف التصنيف" class="cat710-btn cat710-btn-danger-soft"><i class="fa-solid fa-trash-can"></i><span>حذف</span></button>
            </div>` : ''}
          </div>`;
        }).join('');

        overlay.innerHTML = `<section dir="rtl" class="cat710-card space-y-4">
          <div class="cat710-head">
            <div class="flex items-center gap-2">
              <i class="fa-solid fa-tags text-teal-600"></i>
              <h3 class="font-black text-base">إدارة تصنيفات المخزن</h3>
              <span class="cat710-badge">${cats.length}</span>
            </div>
            <button type="button" data-cat-close class="cat710-btn cat710-btn-ghost">إغلاق ✕</button>
          </div>
          ${canAdd() ? `<form id="catAddForm710" class="flex items-center gap-2">
            <input id="catNewInput710" type="text" maxlength="80" placeholder="أدخل اسم التصنيف الجديد..." class="cat710-input flex-1">
            <button type="submit" class="cat710-btn cat710-btn-primary shrink-0">+ إضافة</button>
          </form>` : ''}
          ${statusMsg ? `<div id="catMgrMsg710" class="cat710-msg ${msgCls}">${esc(statusMsg)}</div>` : ''}
          <div id="catMgrList710" class="max-h-80 overflow-y-auto divide-y divide-slate-100">${rowsHtml}</div>
        </section>`;

        overlay.querySelector('[data-cat-close]')?.addEventListener('click', close);

        const addForm = overlay.querySelector('#catAddForm710');
        const addInput = overlay.querySelector('#catNewInput710');
        addForm?.addEventListener('submit', e => {
          e.preventDefault();
          const res = addCategory(window.appState, addInput?.value);
          if (!res.ok) {
            setMsg(res.error, 'danger');
            render();
            overlay.querySelector('#catNewInput710')?.focus();
            return;
          }
          if (typeof window.saveState === 'function') window.saveState();
          syncAllCategoryViews(options.selectAdded ? res.name : '');
          setMsg(`تمت إضافة التصنيف «${res.name}» بنجاح.`, 'success');
          editingName = '';
          deletingName = '';
          render();
          if (options.closeAfterAdd) {
            close();
            if (typeof window.showToast === 'function') window.showToast(`تمت إضافة التصنيف [${res.name}]`, 'success');
            return;
          }
          overlay.querySelector('#catNewInput710')?.focus();
        });

        overlay.querySelectorAll('[data-cat-edit]').forEach(btn => {
          btn.addEventListener('click', () => {
            editingName = btn.getAttribute('data-cat-edit') || '';
            deletingName = '';
            setMsg('');
            render();
            const inp = overlay.querySelector('[data-cat-rename-input]');
            inp?.focus();
            inp?.select?.();
          });
        });

        overlay.querySelectorAll('[data-cat-rename-save]').forEach(btn => {
          const commit = () => {
            const oldName = btn.getAttribute('data-cat-rename-save') || '';
            const inp = overlay.querySelector('[data-cat-rename-input]');
            const res = renameCategory(window.appState, oldName, inp?.value);
            if (!res.ok) {
              setMsg(res.error, 'danger');
              render();
              return;
            }
            if (!res.unchanged && typeof window.saveState === 'function') window.saveState();
            const itemEl = document.getElementById('itemCategory');
            const filterEl = document.getElementById('filterInventoryCategory');
            if (filterEl && filterEl.value === oldName) filterEl.value = res.newName;
            syncAllCategoryViews(itemEl && itemEl.value === oldName ? res.newName : '');
            editingName = '';
            setMsg(res.unchanged ? '' : `تم تعديل الاسم إلى «${res.newName}»${res.updatedItems ? ` وتحديث ${res.updatedItems} صنف` : ''}.`, 'success');
            render();
          };
          btn.addEventListener('click', commit);
          overlay.querySelector('[data-cat-rename-input]')?.addEventListener('keydown', ev => {
            if (ev.key === 'Enter') { ev.preventDefault(); commit(); }
          });
        });

        overlay.querySelectorAll('[data-cat-delete]').forEach(btn => {
          btn.addEventListener('click', () => {
            deletingName = btn.getAttribute('data-cat-delete') || '';
            editingName = '';
            setMsg('');
            render();
          });
        });

        overlay.querySelectorAll('[data-cat-delete-confirm]').forEach(btn => {
          btn.addEventListener('click', () => {
            const name = btn.getAttribute('data-cat-delete-confirm') || '';
            const reassignEl = overlay.querySelector('[data-cat-reassign]');
            const res = deleteCategory(window.appState, name, reassignEl?.value || '');
            if (!res.ok) {
              setMsg(res.error, 'danger');
              render();
              return;
            }
            if (typeof window.saveState === 'function') window.saveState();
            syncAllCategoryViews(res.reassignTo || '');
            deletingName = '';
            setMsg(
              res.movedItems > 0
                ? `تم نقل ${res.movedItems} صنف إلى «${res.reassignTo}» وحذف التصنيف «${res.name}».`
                : `تم حذف التصنيف «${res.name}».`,
              'success'
            );
            render();
          });
        });

        overlay.querySelectorAll('[data-cat-cancel]').forEach(btn => {
          btn.addEventListener('click', () => {
            editingName = '';
            deletingName = '';
            setMsg('');
            render();
          });
        });
      }

      document.body.appendChild(overlay);
      render();
      if (options.focusAdd) {
        overlay.querySelector('#catNewInput710')?.focus();
      }
    }

    window.manageCategories = function () {
      openCategoryManager();
    };
    window.addCategoryQuick = function (fromMgr) {
      openCategoryManager({ focusAdd: true, selectAdded: !fromMgr, closeAfterAdd: !fromMgr });
    };
  }

  return api;
});
