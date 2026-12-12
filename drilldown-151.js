/* KPI drilldowns use the existing tables, balances, pagination, permissions and export schemas. */
(()=>{'use strict';const $=id=>document.getElementById(id),definitions={
dashTotalSales:{tab:'orders',key:'ordersTableBody',label:'كل فواتير المبيعات',privacy:'sales'},
dashClientsDue:{tab:'clients',key:'clientsTableBody',label:'العملاء أصحاب المديونيات فقط',privacy:'clientsDue',test:r=>getClientBalance(r.id)>0},
dashSuppliersDue:{tab:'suppliers',key:'suppliersTableBody',label:'الموردون أصحاب المستحقات فقط',privacy:'suppliersDue',test:r=>getSupplierBalance(r.id)>0},
dashTreasuryBalance:{tab:'treasury',key:'treasuryTableBody',label:'جميع حركات الخزينة',privacy:'treasury'},
dashActiveJobs:{tab:'orders',key:'ordersTableBody',label:'الشغل قيد التنفيذ فقط',test:r=>r.status==='قيد التنفيذ'},
dashStockBook:{tab:'stocktake',key:'stockTakeTableBody',label:'تفاصيل القيمة الدفترية للمخزون',privacy:'stockBook',cost:true,test:r=>Number(r.qty||0)*Number(r.buyPrice||0)!==0},
dashStockActual:{tab:'stocktake',key:'stockTakeTableBody',label:'تفاصيل القيمة الفعلية للمخزون',privacy:'stockActual',cost:true,test:r=>Number(r.lastActualCount??r.qty??0)*Number(r.buyPrice||0)!==0},
treasuryTotalIn:{tab:'treasury',key:'treasuryTableBody',label:'المقبوضات فقط',privacy:'treasury',test:r=>Number(r.inAmount)>0},
treasuryTotalOut:{tab:'treasury',key:'treasuryTableBody',label:'المصروفات والسدادات فقط',privacy:'treasury',test:r=>Number(r.outAmount)>0},
salesKpiCount:{tab:'orders',key:'ordersTableBody',label:'فواتير فترة المبيعات الحالية',daily:true},
salesKpiTotal:{tab:'orders',key:'ordersTableBody',label:'تفاصيل إجمالي مبيعات الفترة الحالية',privacy:'sales',daily:true},
salesKpiPaid:{tab:'orders',key:'ordersTableBody',label:'فواتير الفترة التي عليها تحصيل',privacy:'salesPaid',daily:true,test:r=>orderPaid(r)>0},
salesKpiRemain:{tab:'orders',key:'ordersTableBody',label:'الفواتير الآجلة للفترة الحالية فقط',privacy:'salesRemaining',daily:true,test:r=>orderRemaining(r)>0}
};
definitions.treasuryMainBalance=definitions.dashTreasuryBalance;definitions.sideSafeBalance=definitions.dashTreasuryBalance;definitions.stockTakeTotalBookValue=definitions.dashStockBook;definitions.stockTakeTotalActualValue=definitions.dashStockActual;
definitions.stockTakeNetDiffValue={tab:'stocktake',key:'stockTakeTableBody',label:'فروق الجرد فقط',privacy:'stockActual',cost:true,test:r=>Number(r.lastActualCount??r.qty??0)!==Number(r.qty||0)};
let active=null;
const renderers={ordersTableBody:()=>renderOrdersTable(),clientsTableBody:()=>renderClientsTable(),suppliersTableBody:()=>renderSuppliersTable(),treasuryTableBody:()=>renderTreasuryTable(),stockTakeTableBody:()=>renderStockTakeTable(),statementMovements:()=>renderStatement()};
function allowed(d){if(appState.isLocked||d.tab&&!can('tab_'+d.tab)||d.permission&&!can(d.permission)||d.cost&&!can('stock_cost'))return permDeny();if(d.privacy&&privHidden(d.privacy)||d.cost&&privHidden('costs')){showToast('هذه التفاصيل مخفية في وضع الخصوصية الحالي. أظهرها أولاً من إعدادات الوضع.','warning');return false;}return true;}
function open(d){if(typeof d==='string')d=definitions[d];if(!d||!allowed(d))return;if(d.opening)return opening();
 const dates=d.daily?appState.orders.filter(matchSalesRange).map(o=>o.id):null;
 active={...d,from:document.querySelector('.tab-view:not(.hidden)')?.id.replace('view-',''),ids:dates?new Set(dates):null,view:{rules:[],sort:'',dir:'asc'}};
 const searches={orders:['searchOrdersInput','filterOrderStatus'],clients:['searchClientInput'],suppliers:['searchSupplierInput']};for(const id of searches[d.tab]||[])if($(id))$(id).value='';
 if(d.tab==='orders'&&!d.daily)salesRange='all';
 if(d.tab)switchTab(d.tab);const st=PAGE_STATE[d.key];if(st)st.page=0;renderers[d.key]?.();banner();const body=$(d.key);body?.closest('table')?.scrollIntoView({block:'start',behavior:'smooth'});
}
function clear(){const key=active?.key;active=null;document.querySelectorAll('.drill-filter151').forEach(n=>n.remove());if(key)renderers[key]?.();}
const viewBefore=window.tableView;window.tableView=function(key){return active?.key===key?active.view:viewBefore(key);};
const applyBefore=window.tableApply;window.tableApply=function(key,rows){if(active?.key===key){if(!allowedQuiet(active))return[];rows=rows.filter(r=>(!active.ids||active.ids.has(r.id))&&(!active.test||active.test(r)));}return applyBefore(key,rows);};
function allowedQuiet(d){return !appState.isLocked&&(!d.tab||can('tab_'+d.tab))&&(!d.permission||can(d.permission))&&(!d.cost||can('stock_cost')&&!privHidden('costs'))&&(!d.privacy||!privHidden(d.privacy));}
const commitBefore=window.commitTableFilter;window.commitTableFilter=function(){if(active?.key!==FILTER_DRAFT?.key)return commitBefore();const d=FILTER_DRAFT;for(const r of d.rules||[]){const c=tableCols(d.key).find(c=>c.id===r.col);if(c&&['number','cost'].includes(c.type)&&!['empty','notempty'].includes(r.op)&&!Number.isFinite(tableNumber(r.value))){$('filterError').textContent='راجع القيمة الرقمية';return;}}active.view={rules:JSON.parse(JSON.stringify(d.rules)),sort:d.sort,dir:d.dir};$('tableFilterModal')?.remove();refreshTableView(d.key);banner();};
const resetBefore=window.resetTableView;window.resetTableView=function(key){if(active?.key===key){clear();return;}return resetBefore(key);};
function banner(){document.querySelectorAll('.drill-filter151').forEach(n=>n.remove());if(!active)return;const node=$(active.key),host=active.key==='statementMovements'?$('statementNavV12'):node?.closest('table')?.parentElement;if(!host)return;const box=document.createElement('div');box.className='drill-filter151 no-print';box.setAttribute('role','status');const text=document.createElement('span'),count=PAGE_STATE[active.key]?.all?.length||0;text.textContent=active.label+' — '+count+' سجل مطابق. التصدير يشمل جميع الصفحات.';const b=document.createElement('button');b.type='button';b.textContent='إلغاء تصفية البطاقة';b.onclick=clear;box.append(text,b);if(active.from&&active.from!==active.tab){const back=document.createElement('button');back.type='button';back.textContent='رجوع إلى الملخص';const from=active.from;back.onclick=()=>{clear();switchTab(from);};box.append(back);}host.before(box);}
function card(n){return n.closest('.wallet147,.stmt-kpi')||n.closest('.rounded-2xl,.rounded-xl')||n;}
function bind(n,d){if(!n||n.dataset.drill151)return;n.dataset.drill151='1';n.classList.add('kpi-link151');n.tabIndex=0;n.setAttribute('role','button');n.setAttribute('aria-label','عرض التفاصيل: '+d.label);n.title='اضغط لعرض '+d.label;n._drill151=d;}
function decorate(){for(const[id,d]of Object.entries(definitions))if($(id))bind(card($(id)),d);
 document.querySelectorAll('.wallet147').forEach(n=>{const method=n.querySelector('h4')?.textContent;if(!method)return;bind(n,{tab:'treasury',key:'treasuryTableBody',label:'حركات طريقة الدفع: '+method,privacy:'treasury',test:r=>Features147.methodOf(r,appState.orders,appState.purchases)===method});});
 document.querySelectorAll('.wallet147 .wallet-flow147>span').forEach((n,index)=>{const method=n.closest('.wallet147').querySelector('h4')?.textContent;bind(n,{tab:'treasury',key:'treasuryTableBody',label:(index?'مدفوعات':'مقبوضات')+' '+method,privacy:'treasury',test:r=>Features147.methodOf(r,appState.orders,appState.purchases)===method&&Number(index?r.outAmount:r.inAmount)>0});});
 document.querySelectorAll('#stmtCard [data-statement-metric]').forEach(node => {
  const metric = node.dataset.statementMetric;
  const permission = STMT.type === 'client' ? 'cli_statement' : 'sup_statement';
  const definitions = {
   opening: ['تفاصيل رصيد بداية الفترة', null],
   debit: ['حركات مدين فقط', row => row.debit > 0],
   credit: ['حركات الدائن فقط', row => row.credit > 0],
   inflow: ['مقبوضات الفترة', row => row.cashDirection === 'in'],
   outflow: ['مدفوعات الفترة', row => row.cashDirection === 'out'],
   documents: ['الفواتير والمستندات فقط', row => ['order', 'pur', 'service'].includes(row.kind)]
  };
  const [label,test] = definitions[metric];
  bind(node,{opening:metric==='opening',key:'statementMovements',label,permission,test});
 });
}
function opening(){const c=stmtCompute();if(!c)return;const rows=[{date:'رصيد افتتاحي',ref:'الرصيد المسجل للطرف',desc:c.d.party.name,debit:Math.max(0,c.d.opening),credit:Math.max(0,-c.d.opening)},...c.d.entries.filter(e=>STMT.from&&e.date<STMT.from).sort((a,b)=>String(a.date).localeCompare(String(b.date)))],E=v=>escapeHtml(String(v??'')),doc={kind:c.d.isC?'statement-client':'statement-supplier',title:'تفاصيل رصيد بداية الفترة '+c.d.party.name,html:reportHeader('تفاصيل رصيد بداية الفترة — '+c.d.party.name)+'<p>الرصيد في بداية الفترة: '+E(formatCurrency(c.open))+'</p><table><thead><tr><th>التاريخ</th><th>المرجع</th><th>البيان</th><th>مدين</th><th>دائن</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+E(r.date)+'</td><td>'+E(r.ref)+'</td><td>'+E(r.desc)+'</td><td>'+E(formatCurrency(r.debit))+'</td><td>'+E(formatCurrency(r.credit))+'</td></tr>').join('')+'</tbody></table>'};const d=App150.dialog('openingDetails151','تفاصيل رصيد بداية الفترة');d.root._doc151=doc;const body=document.createElement('div');body.innerHTML=doc.html;d.card.append(body);function button(label,run){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=run;d.card.append(b);}button('حفظ PDF',()=>{openDocumentPDF();PDF_CONTEXT=doc;});button('تصدير صورة',()=>App150.openImage('statement',doc));if(can('inv_print'))button('طباعة',()=>App150.printDocument150(doc));if(can('export'))button('تصدير Excel',async()=>{const r=await api.saveExcel({title:doc.title,columns:['التاريخ','المرجع','البيان','مدين','دائن'].map((label,i)=>({label,type:i>2?'number':'text'})),rows:rows.map(r=>[r.date,r.ref,r.desc,r.debit,r.credit])});if(!r.ok&&!r.canceled)showToast(r.error,'danger');});}
function openingActive151(){const n=$('openingDetails151');if(appState.isLocked||!n?.getClientRects().length)return null;const top=[...Layout150.windows.values()].filter(w=>w.root.id!=='pdfOptionsModal'&&w.root.isConnected&&w.root.getClientRects().length).sort((a,b)=>(Number(getComputedStyle(a.root).zIndex)||0)-(Number(getComputedStyle(b.root).zIndex)||0)).at(-1);return top?.root===n?n:null;}
const docBefore151=window.currentDocument;window.currentDocument=function(target){const n=openingActive151();if(!target&&n){if(!can(n._doc151.kind==='statement-client'?'cli_statement':'sup_statement'))return permDeny();return n._doc151;}return docBefore151.apply(this,arguments);};
const printBefore151=window.printCurrentView;window.printCurrentView=function(...a){const n=openingActive151();if(n)return App150.printDocument150(n._doc151);return printBefore151.apply(this,a);};
document.addEventListener('click',e=>{const n=e.target.closest('[data-drill151]');if(!n||e.target.closest('button,a,input,select,textarea,[data-resize148],.panel-tools150'))return;open(n._drill151);});
document.addEventListener('keydown',e=>{const n=e.target.closest('[data-drill151]');if(n&&e.target===n&&['Enter',' '].includes(e.key)){e.preventDefault();open(n._drill151);}});
for(const name of ['renderOrdersTable','renderClientsTable','renderSuppliersTable','renderTreasuryTable','renderStockTakeTable']){const before=window[name];window[name]=function(...a){const r=before.apply(this,a);if(active)banner();return r;};}
let pending=false;new MutationObserver(()=>{if(pending)return;pending=true;setTimeout(()=>{pending=false;decorate();},0);}).observe(document.body,{childList:true,subtree:true});
window.Drilldown151={open,clear,decorate,definitions,active:()=>active,afterStatementRender(){if(active)banner();}};decorate();
})();
