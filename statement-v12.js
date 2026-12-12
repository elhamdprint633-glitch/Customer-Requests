/* Detailed statements keep period accounting distinct from text search matches. */
window.isStatementEntryExpanded164 = function(e) {
 if (!e) return false;
 if (typeof STMT !== 'undefined' && STMT) {
  if (STMT.expandedIds && e.src && Object.prototype.hasOwnProperty.call(STMT.expandedIds, e.src)) {
   return Boolean(STMT.expandedIds[e.src]);
  }
  if (STMT.expanded && e.seq !== undefined && Object.prototype.hasOwnProperty.call(STMT.expanded, e.seq)) {
   return Boolean(STMT.expanded[e.seq]);
  }
  return Boolean(STMT.details === true);
 }
 return false;
};
window.toggleStatementEntryDetails164 = function(seq, srcId, isOpen) {
 if (typeof STMT === 'undefined' || !STMT || STMT.exportAll) return;
 STMT.expanded ||= {};
 STMT.expandedIds ||= {};
 const openVal = Boolean(isOpen);
 if (seq !== undefined && seq !== null && !Number.isNaN(Number(seq))) STMT.expanded[Number(seq)] = openVal;
 if (srcId) STMT.expandedIds[String(srcId)] = openVal;
};
window.setAllStatementDetails164 = function(checked) {
 if (typeof STMT === 'undefined' || !STMT) return;
 STMT.details = Boolean(checked);
 STMT.expanded = {};
 STMT.expandedIds = {};
 renderStatement();
};
window.statementPrintRowKey = function(e) {
 return `${e?.kind || ''}:${e?.src || ''}:${e?.seq ?? ''}`;
};
window.isStatementEntryIncludedInPrint = function(e) {
 if (!e) return true;
 if (typeof STMT !== 'undefined' && STMT && STMT.excludedPrintRows) {
  return !STMT.excludedPrintRows[window.statementPrintRowKey(e)];
 }
 return true;
};
window.toggleStatementEntryPrint = function(eOrKey, included) {
 if (typeof STMT === 'undefined' || !STMT) return;
 STMT.excludedPrintRows ||= {};
 const key = typeof eOrKey === 'string' ? eOrKey : window.statementPrintRowKey(eOrKey);
 if (included) delete STMT.excludedPrintRows[key];
 else STMT.excludedPrintRows[key] = true;
};
window.setAllStatementPrintIncluded = function(rows, included) {
 if (typeof STMT === 'undefined' || !STMT) return;
 STMT.excludedPrintRows ||= {};
 if (included && !Array.isArray(rows)) { STMT.excludedPrintRows = {}; return; }
 for (const e of (rows || [])) {
  const key = window.statementPrintRowKey(e);
  if (included) delete STMT.excludedPrintRows[key];
  else STMT.excludedPrintRows[key] = true;
 }
};
window.statementPrintEntries = function(c) {
 return statementFilteredEntries(c).filter(e => window.isStatementEntryIncludedInPrint(e));
};
function statementLineTable(order,purchase,facts){
 const cfg=invCfg(),lines=purchase?[{desc:order.itemName,qty:order.qty,price:order.unitPrice,amount:order.total,discount:order.lineDiscount408||0,discountType:order.discountType,discountValue:order.discountValue,notes:order.notes,unit:order.unit||appState.items.find(i=>i.id===order.itemId)?.unit,code:order.code||appState.items.find(i=>i.id===order.itemId)?.code,itemId:order.itemId}]:(order.lines?.length?order.lines:[{desc:order.jobType,qty:order.quantity,price:order.quantity?r2(order.total/order.quantity):order.total,amount:order.total}]);
 const summary={
  docPaid:facts?.paid??order.paid??0,
  docRemaining:facts?.remaining??(purchase?Number(PartyLedger411.purchaseDue(order))/100:orderRemaining(order))
 };
 const amountHeads=DocumentDesign408.statementAmounts.map(([id,label])=>`<th data-col="${id}" class="p-2 border border-slate-300">${escapeHtml(label)}</th>`).join('');
 const general=cfg.showInvoiceDiscountPercent&&order.discountType==='pct'&&Number(order.discountValue)>0?`<span>نسبة الخصم العام: <b>${fmtQty(order.discountValue)}%</b></span>`:'';
 return `<table data-sec="itemsTable" data-invoice-part="lines" data-statement-item-grid class="statement-lines stmt-detail-table w-full text-xs text-right border-collapse border border-slate-300 bg-transparent mt-1.5"><thead class="bg-transparent font-bold text-slate-800"><tr><th data-col="idx" class="p-2 border border-slate-300 w-10 text-center bg-transparent">#</th><th data-col="desc" class="p-2 border border-slate-300 bg-transparent">الصنف / الخدمة</th><th data-col="notes" class="p-2 border border-slate-300 bg-transparent">ملاحظات البند</th><th data-col="qty" class="p-2 border border-slate-300 text-center bg-transparent">الكمية</th><th data-col="price" class="p-2 border border-slate-300 text-left bg-transparent">سعر الوحدة</th><th data-col="disc" class="p-2 border border-slate-300 text-center bg-transparent">الخصم</th><th data-col="amount" class="p-2 border border-slate-300 text-left bg-transparent">الإجمالي</th>${InvoiceColumns406.extra.filter(([id])=>id!=='notes').map(([id,label])=>'<th data-col="'+id+'" class="p-2 border border-slate-300">'+label+'</th>').join('')}${amountHeads}</tr></thead><tbody>${lines.map((l,i)=>`<tr class="bg-transparent"><td data-col="idx" class="p-2 border border-slate-300 text-center font-mono text-slate-500 bg-transparent">${i+1}</td><td data-col="desc" class="p-2 border border-slate-300 font-bold whitespace-pre-line break-words leading-relaxed text-right bg-transparent">${escapeHtml(l.desc||'')}</td>${InvoiceColumns406.cell('notes',l,i)}<td data-col="qty" class="p-2 border border-slate-300 text-center font-bold font-mono money bg-transparent">${fmtQty(l.qty)}</td><td data-col="price" class="p-2 border border-slate-300 text-left font-mono money bg-transparent">${formatCurrency(l.price)}</td><td data-col="disc" class="p-2 border border-slate-300 text-center font-mono text-amber-700 money bg-transparent">${Number(l.discount)>0?((cfg.showLineDiscountPercent&&l.discountType==='pct'&&Number(l.discountValue)>0?fmtQty(l.discountValue)+'% ':'')+'('+formatCurrency(l.discount)+')'):'-'}</td><td data-col="amount" class="p-2 border border-slate-300 text-left font-black font-mono money bg-transparent">${formatCurrency(l.amount)}</td>${InvoiceColumns406.extraCells(l,i)}${DocumentDesign408.statementAmounts.map(([id])=>`<td data-col="${id}" class="p-2 border border-slate-300 money">${i===0?formatCurrency(summary[id]):'—'}</td>`).join('')}</tr>`).join('')}</tbody></table>${order.specs?'<p class="text-xs mt-1.5"><b>مواصفات / ملاحظات:</b> '+escapeHtml(order.specs)+'</p>':''}<div class="text-xs flex flex-wrap gap-4 mt-1.5 pt-1 border-t border-slate-200"><span>قبل الخصم: <b>${formatCurrency(order.subtotal??(Number(order.total)+Number(order.discount||0)))}</b></span>${general}<span>إجمالي الخصم: <b>${formatCurrency(order.discount||0)}</b></span><span>صافي الفاتورة: <b>${formatCurrency(order.total)}</b></span></div>`;
}
function statementCompactDiscount(order){
 const amount=Number(order?.discount)||0;if(amount<=0)return '';
 const cfg=invCfg(),parts=[];
 if(cfg.showInvoiceDiscountPercent&&order.discountType==='pct'&&Number(order.discountValue)>0)parts.push(`خصم عام ${fmtQty(order.discountValue)}%`);
 if(cfg.showLineDiscountPercent){const rates=[...new Set((order.lines||[]).filter(l=>l.discountType==='pct'&&Number(l.discountValue)>0).map(l=>fmtQty(l.discountValue)))];if(rates.length)parts.push(`خصم سطر ${rates.join('، ')}%`);}
 return `<span class="stmt-discount-summary inline-flex flex-wrap items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200 text-[10px] font-bold">خصم ${formatCurrency(amount)}${parts.length?' — '+escapeHtml(parts.join('، ')):''}</span>`;
}
function stmtMove(delta){const list=STMT.type==='client'?appState.clients:appState.suppliers,idx=list.findIndex(x=>x.id===STMT.id),next=list[idx+delta];if(!next)return;STMT.id=next.id;STMT.expanded={};STMT.expandedIds={};STMT.excludedPrintRows={};STMT.editAdj=null;if(PAGE_STATE.statementMovements)PAGE_STATE.statementMovements.page=0;renderStatement();}
function stmtSearchInput(el){STMT.query=el.value;if(PAGE_STATE.statementMovements)PAGE_STATE.statementMovements.page=0;renderStatement();const i=gid('stmtSearch');i?.focus();i?.setSelectionRange(i.value.length,i.value.length);}
function statementEntries(c){const q=STMT.query||'',orders=new Map(appState.orders.map(o=>[o.id,o])),purchases=new Map(appState.purchases.map(p=>[p.id,p]));return c.rows.filter(e=>{const source=e.kind==='order'?orders.get(e.src):e.kind==='pur'?purchases.get(e.src):null;return smartMatch([e.date,e.ref,e.invoiceRef,e.docType,e.status,e.notes,e.desc,source?.specs,...(source?.lines||[]).map(l=>l.desc)].join(' '),q);});}
function statementFilteredEntries(c){return tableApply('statementMovements',statementEntries(c));}
function renderStatement(){
 const c=stmtCompute();
 const card=c&&ensureStatementHost();
 if(!card)return;
 const key='statementMovements',previous=gid('stmtSheet'),vertical=previous?.scrollTop||0;
 const horizontal=gid('statementTableScroll')?.scrollLeft||0;
 const list=c.d.isC?appState.clients:appState.suppliers,at=list.findIndex(p=>p.id===STMT.id);
 const cols=tableCols(key);
 const controlsMarkup=`<div id="statementNavV12" class="no-print px-5 py-3 border-b flex flex-wrap gap-2 items-center">
  <button type="button" class="ws405-button" onclick="stmtMove(-1)" ${at<=0?'disabled':''}>الحساب السابق</button>
  <button type="button" class="ws405-button" onclick="stmtMove(1)" ${at>=list.length-1?'disabled':''}>الحساب التالي</button>
  <button type="button" class="ws405-button" aria-pressed="${!!STMT.history610}" onclick="stmtSetRange('history')">عرض السجل الكامل</button>
  <input id="stmtSearch" value="${escapeHtml(STMT.query||'')}" oninput="stmtSearchInput(this)" class="border rounded-lg px-3 py-2 flex-1" placeholder="ابحث برقم الفاتورة أو الصنف أو البيان…">
  <label class="flex gap-2"><input type="checkbox" ${STMT.details?'checked':''} onchange="window.setAllStatementDetails164(this.checked)">فتح تفاصيل كل الفواتير</label>
  <span id="stmtPrintExcludedNotice" class="hidden items-center gap-2 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1"><span id="stmtPrintExcludedText"></span><button type="button" id="stmtPrintIncludeAllBtn" class="underline text-teal-700 hover:text-teal-900">إظهار الكل في الطباعة</button></span>
  <button id="statementTemplatePreviewButton" type="button" class="ws405-button" onclick="previewStatementDocument()">معاينة تنسيق الطباعة</button>
 </div>`;
 const view=tableView(key);
 const filterNote=view.sort||view.rules.length?`<p id="statementFilterAccountingNote" class="p-3 border rounded-lg text-xs">الفلترة تغيّر صفوف النتائج وإجماليها أسفل الجدول. ملخص الحساب بالأعلى يشمل الفترة كاملة، والرصيد التراكمي يتبع ترتيب الحركات حسب التاريخ.</p>`:'';
 const grid=`${filterNote}
 <p class="statement-legend">مبلغ الدفعة يبيّن قيمة كل سند نقدي. المدفوع على المستند والمتبقي يخصّان الفاتورة. عمودا مدين ودائن يبيّنان أثر الحركة على الرصيد التراكمي. يمكنك إلغاء علامة الصح بجانب أي صف لإخفائه من الفاتورة النهائية المطبوعة مع بقائه ظاهرًا في كشف الحساب.</p>
 <div class="no-print statement-grid-tools"></div>
 <div id="statementTableScroll" class="overflow-x-auto rounded-xl border border-slate-200">
 <table id="statementMovementsTable" class="w-full text-sm text-right">
  <thead class="bg-slate-50 text-slate-500 text-xs font-bold border-y border-slate-100"><tr><th class="py-2.5 px-2 w-9 text-center no-print" scope="col" data-stmt-print-col="1" title="إظهار أو إخفاء كل الصفوف من الفاتورة النهائية المطبوعة"><input id="stmtIncludeAllPrint" type="checkbox" class="accent-teal-600 cursor-pointer" aria-label="تضمين كل الصفوف في الفاتورة النهائية"></th>${cols.map(col=>'<th class="py-2.5 px-3" scope="col" data-field="'+col.id+'" data-column-label="'+escapeHtml(col.label)+'">'+escapeHtml(col.label)+'</th>').join('')}<th class="p-1 w-9 no-print" scope="col" data-stmt-expand aria-label="تفاصيل البنود"></th></tr></thead>
  <tbody id="${key}" class="divide-y divide-slate-100"></tbody></table></div>`;
 card.innerHTML=statementMarkup(c,grid);
 card.querySelector('[data-statement-period]').insertAdjacentHTML('afterend',controlsMarkup);
 const sheet=gid('stmtSheet'),controls=gid('statementNavV12'),frame=gid('statementTableScroll');
 const table=gid('statementMovementsTable'),body=gid(key),tools=sheet.querySelector('.statement-grid-tools');
 const orders=new Map(appState.orders.map(o=>[o.id,o])),purchases=new Map(appState.purchases.map(p=>[p.id,p]));
 const shown=pageRows(key,statementEntries(c),renderStatement,tools);
 const allMatching=PAGE_STATE[key].all;
 const masterCb=frame.querySelector('#stmtIncludeAllPrint');
 const noticeEl=controls.querySelector('#stmtPrintExcludedNotice');
 const noticeText=controls.querySelector('#stmtPrintExcludedText');
 const includeAllBtn=controls.querySelector('#stmtPrintIncludeAllBtn');
 function syncPrintSelectionUi(){
  const excludedCount=allMatching.filter(e=>!window.isStatementEntryIncludedInPrint(e)).length;
  if(masterCb){
   masterCb.checked=allMatching.length>0&&excludedCount===0;
   masterCb.indeterminate=excludedCount>0&&excludedCount<allMatching.length;
  }
  if(noticeEl&&noticeText){
   if(excludedCount>0){
    noticeText.textContent=`مخفي من الفاتورة النهائية: ${excludedCount} صف`;
    noticeEl.classList.remove('hidden');noticeEl.classList.add('inline-flex');
   }else{
    noticeEl.classList.add('hidden');noticeEl.classList.remove('inline-flex');
   }
  }
 }
 if(masterCb){
  masterCb.addEventListener('click',ev=>ev.stopPropagation());
  masterCb.addEventListener('change',()=>{
   window.setAllStatementPrintIncluded(allMatching,masterCb.checked);
   body.querySelectorAll('input.stmt-print-toggle').forEach(cb=>{
    cb.checked=masterCb.checked;
    cb.closest('tr')?.classList.toggle('opacity-55',!masterCb.checked);
    cb.closest('tr')?.classList.toggle('stmt-print-excluded',!masterCb.checked);
   });
   syncPrintSelectionUi();
  });
 }
 if(includeAllBtn){
  includeAllBtn.addEventListener('click',()=>{
   window.setAllStatementPrintIncluded(allMatching,true);
   body.querySelectorAll('input.stmt-print-toggle').forEach(cb=>{
    cb.checked=true;
    cb.closest('tr')?.classList.remove('opacity-55','stmt-print-excluded');
   });
   syncPrintSelectionUi();
  });
 }
 for(const e of shown){
  const source=e.kind==='order'?orders.get(e.src):e.kind==='pur'?purchases.get(e.src):null;
  const rowKey=window.statementPrintRowKey(e);
  const included=window.isStatementEntryIncludedInPrint(e);
  const tr=body.insertRow();
  tr.dataset.statementSource=e.src;
  tr.dataset.statementPrintKey=rowKey;
  tr.className='hover:bg-slate-50 transition border-b border-slate-100'+(included?'':' opacity-55 stmt-print-excluded');
  const selCell=tr.insertCell();
  selCell.className='py-2.5 px-2 text-center no-print';
  selCell.dataset.stmtPrintCol='1';
  const cb=document.createElement('input');
  cb.type='checkbox';
  cb.className='stmt-print-toggle accent-teal-600 cursor-pointer';
  cb.checked=included;
  cb.title='إظهار أو إخفاء هذا الصف في الفاتورة النهائية المطبوعة';
  cb.setAttribute('aria-label','تضمين الصف في الفاتورة النهائية');
  cb.addEventListener('click',ev=>ev.stopPropagation());
  cb.addEventListener('change',()=>{
   window.toggleStatementEntryPrint(rowKey,cb.checked);
   tr.classList.toggle('opacity-55',!cb.checked);
   tr.classList.toggle('stmt-print-excluded',!cb.checked);
   syncPrintSelectionUi();
  });
  selCell.append(cb);
  const expand=!!source&&isStatementEntryExpanded164(e);
  const openSource=event=>{
   event.stopPropagation();
   window.openOriginalDocument162(e.originalKind||e.sourceKind||e.kind,e.originalId??e.src,
    {statement:true,partyType:e.sourceParty610||STMT.type});
  };
  tr.addEventListener('click',event=>{
   if(!event.target.closest('button,input,a,label,[data-stmt-expand],[data-stmt-print-col]'))openSource(event);
  });
  for(const col of cols){
    const td=tr.insertCell();td.className='py-2.5 px-3';
    const value=col.get(e);
    td.dataset.field=col.id;
    if(col.id==='debit'||col.id==='credit')td.dataset.amount=String(value);
    if(col.id==='balance')td.innerHTML=stmtBal(e.bal,c.d.isC);
    else if(col.id==='status'&&value){
     const badge=document.createElement('span');badge.className='statement-status';
     badge.dataset.state=e.remaining>0?(e.paid||e.settlement?'partial':'due'):'closed';
     badge.textContent=value;td.append(badge);
    }else if(['ref','desc','docType'].includes(col.id)&&value){
     const link=document.createElement('button');
     link.type='button';
     link.className='stmt-source-link text-start text-teal-700 dark:text-teal-300 font-bold hover:underline focus-visible:underline';
     link.textContent=String(value);
     link.title='فتح المصدر';
     link.onclick=openSource;
     td.append(link);
     if(col.id==='desc'&&e.kind==='adj'&&!e.automatic&&!e.counterparty411&&isAdm()){
      const tools=document.createElement('span');
      tools.className='no-print inline-flex gap-2 ms-2';
      for(const [label,icon,run] of [['تعديل القيد','fa-pen',()=>stmtEditAdj(e.src)],['حذف القيد','fa-trash-can',()=>stmtDelAdj(e.src)]]){
       const action=document.createElement('button');
       action.type='button';
       action.className='ws405-button';
       action.title=label;
       action.setAttribute('aria-label',label);
       action.innerHTML=`<i class="fa-solid ${icon}" aria-hidden="true"></i>`;
       action.onclick=run;
       tools.append(action);
      }
      td.append(tools);
     }
    }else td.textContent=value==null||value===''?'—':col.type==='number'?formatCurrency(value):value;
  }
  const detailCell=tr.insertCell();
  detailCell.dataset.stmtExpand='1';
  detailCell.className='no-print p-1 text-center w-9';
  if(source){
   const toggle=document.createElement('button');
   toggle.type='button';
   toggle.className='stmt-expand-control ws405-button';
   toggle.setAttribute('aria-expanded',String(expand));
   toggle.setAttribute('aria-label',expand?'طي البنود':'عرض البنود');
   toggle.innerHTML=`<i class="fa-solid fa-chevron-${expand?'up':'down'}" aria-hidden="true"></i>`;
   toggle.onclick=()=>{
    toggleStatementEntryDetails164(e.seq,e.src,!expand);
    renderStatement();
    [...gid('statementMovements').rows].find(row=>row.dataset.statementPrintKey===rowKey)
      ?.querySelector('.stmt-expand-control')?.focus({preventScroll:true});
   };
   detailCell.append(toggle);
  }
  if(expand){
   const detail=body.insertRow();detail.dataset.noTotal='1';detail.className='stmt-expanded-lines-row164';
   const td=detail.insertCell();td.colSpan=cols.length+2;
   td.innerHTML=statementLineTable(source,e.kind==='pur',e);
   StatementItemColumns.mount(td);
   for(const cell of td.querySelectorAll('tbody td[data-col="desc"]')){
    const link=document.createElement('button');
    link.type='button';
    link.className='stmt-source-link text-start text-teal-700 dark:text-teal-300 font-bold hover:underline';
    link.textContent=cell.textContent;
    link.onclick=openSource;
    cell.replaceChildren(link);
   }
  }
 }
 if(!shown.length){
  const row=body.insertRow();row.dataset.noTotal='1';
  const td=row.insertCell();td.colSpan=cols.length+2;td.className='p-6 text-center text-slate-500';td.textContent='لا توجد حركات مطابقة.';
 }
 syncPrintSelectionUi();
 autoTotals(table);
 const total=gid('totalControl_'+key),pager=gid(key+'Pager');if(total&&pager)total.after(pager);
 applyTableView(table);
 window.updateHeaderSortIndicators163?.();
 frame.scrollLeft=horizontal;sheet.scrollTop=vertical;
 window.Drilldown151?.afterStatementRender();
 window.Desktop660?.layout();
}
function renderStatementTotals(table) {
 // The table is recreated whenever the statement results change.
 const totals=table._statementMovementTotals??=statementMovementTotals(PAGE_STATE.statementMovements?.all||[]);
 const headers=[...table.tHead.rows[0].cells];
 const label=headers.findIndex(head=>head.dataset.field&&!Object.hasOwn(totals,head.dataset.field)&&!head.classList.contains('hidden'));
 const cells=headers.map((head,i)=>{
  const field=head.dataset.field;
  const value=totals[field];
  if(value!==undefined){
   const color=field==='debit'?'text-rose-600':field==='credit'?'text-emerald-600':'';
   const title=field==='balance'?' title="صافي الحركات المعروضة: المدين ناقص الدائن"':'';
   return `<td data-field="${field}" class="p-3 font-black whitespace-nowrap ${color}"${title}>${escapeHtml(formatCurrency(value))}</td>`;
  }
  const attribute=head.hasAttribute('data-stmt-print-col')?' data-stmt-print-col="1"':head.hasAttribute('data-stmt-expand')?' data-stmt-expand="1"':'';
  return `<td${attribute} class="p-3 font-black whitespace-nowrap">${i===label?'إجمالي النتائج':''}</td>`;
 }).join('');
 const foot=table.tFoot||table.createTFoot();
 foot.dataset.auto='1';
 const html=`<tr class="bg-slate-100 text-slate-900 border-t-2 border-slate-300">${cells}</tr>`;
 if(foot._statementTotalsMarkup!==html){
  foot._statementTotalsMarkup=html;
  foot.innerHTML=html;
  applyTableView(table);
 }
}
function statementPreviewDoc(kind,id){if(kind==='order')previewInvoice(id);else if(can('pur_edit'))openEditPurchase(id);else showToast('تفاصيل الوارد ظاهرة في الكشف؛ ليست لديك صلاحية التعديل','info');}
function openStatementOriginal(kind,id,partyType){
 if(appState.isLocked||!can(partyType==='supplier'?'sup_statement':'cli_statement'))return permDeny();
 const sources={order:['orders','order','tab_orders'],pur:['purchases','purchase','tab_purchases'],
  tre:['treasury','transaction','tab_treasury'],service:['services','service','tab_services'],
  adj:['adjustments'], 'sales-return':['salesReturns640'], correction:['corrections650']};
 const def=sources[kind];
 const record=def&&(appState[def[0]]||[]).find(r=>String(r.id)===String(id));
 if(!record)return showToast('تعذر العثور على المستند الأصلي المسجل لهذه الحركة','warning');
 if(kind==='adj'){
  if(record.party!==partyType)return permDeny();
  gid('statementOriginalModal')?.remove();
  const modal=document.createElement('dialog');modal.id='statementOriginalModal';modal.className='ws405-delete-review bg-white';
  const title=document.createElement('h2');title.textContent='قيد التسوية';modal.append(title);
  for(const [key,val] of [['رقم القيد',record.id],['التاريخ',record.date],['البيان',record.desc],['مدين',formatCurrency(record.debit||0)],['دائن',formatCurrency(record.credit||0)]]){
   const p=document.createElement('p');p.textContent=key+' — '+(val||'—');modal.append(p);
  }
  const btn=document.createElement('button');btn.type='button';btn.textContent='إغلاق';btn.onclick=()=>modal.close();modal.append(btn);
  document.body.append(modal);modal.addEventListener('close',()=>modal.remove(),{once:true});modal.showModal();return;
 }
 if(kind==='sales-return')return SalesReturns640UI.preview(record.id);
 if(kind==='correction')return can('finance_reverse')?Workspace650UI.correctionPreview(record.id):permDeny();
 if(!can(def[2]))return permDeny();
 if(kind==='order'){
  const protectedInvoice=(appState.salesReturns640||[]).some(r=>r.orderId===record.id);
  if(can('inv_edit')&&!protectedInvoice){
   window.editSale(record.id);
   if(EDIT.order===record.id&&!gid('salesComposer').classList.contains('hidden'))return true;
  }
  if(can('inv_print'))return previewInvoice(record.id);
 }
 if(kind==='pur'&&can('pur_edit')&&!(appState.corrections650||[]).some(r=>r.collection==='purchases'&&r.recordId===record.id)){
  switchTab('purchases');return window.openEditPurchase(record.id);
 }
 if(kind==='service'&&can('svc_edit')&&!record.external407){
  switchTab('services');return window.openEditService(record.id);
 }
 if(kind==='pur'&&can('inv_print'))return Documents408.docModal(Documents408.purchaseDoc(record.id));
 if(can('record_view'))return window.openRecordDetails(def[1],String(record.id));
 return permDeny();
}
// Extend the existing per-mode color settings; custom colors remain separate from print styling.
CLR_GROUPS.push(['مجلد الخطوط والشعار وتنظيف السجلات','fa-palette',[
 ['resourceBg','خلفية قسم مجلد الخطوط والشعار','bg',['#resourcePanel']],
 ['resourceTx','لون كتابة قسم مجلد الخطوط والشعار','color',['#resourcePanel','#resourcePanel h3','#resourcePanel p','#resourcePanel label']],
 ['cleanupBg','خلفية قسم تنظيف السجلات','bg',['#cleanupSettingsCard']],
 ['cleanupTx','لون كتابة قسم تنظيف السجلات','color',['#cleanupSettingsCard','#cleanupSettingsCard h3','#cleanupSettingsCard p','#cleanupSettingsCard label']]
]]);
const statementColors=CLR_GROUPS.find(g=>g[2].some(r=>r[0]==='stmtAdjBg'));
if(statementColors)statementColors[2].push(['stmtEntryBg','خلفية حركات وفواتير الكشف','bg',['#stmtCard .stmt-entry']],['stmtEntryTx','كتابة حركات وفواتير الكشف','color',['#stmtCard .stmt-entry','#stmtCard .stmt-entry b','#stmtCard .stmt-entry span','#stmtCard .stmt-entry td','#stmtCard .stmt-entry th']]);
applyUi();
