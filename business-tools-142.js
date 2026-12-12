/* 1.3.13: invoice row layout, service catalog visibility, calculator destination,
   about page, and actual logo-frame controls. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 function invoiceRowStyle(){
  if($('invoiceLayout142'))return;
  const s=document.createElement('style');s.id='invoiceLayout142';
  s.textContent='#saleLines .sale-line{display:grid!important;align-items:end!important;row-gap:.35rem!important}'+
   '#saleLines .sale-line>div{min-width:0!important;margin:0!important}'+
   '#saleLines .sale-line>div:nth-child(1){grid-column:span 4!important}'+
   '#saleLines .sale-line>div:nth-child(2){grid-column:span 1!important}'+
   '#saleLines .sale-line>div:nth-child(3){grid-column:span 2!important}'+
   '#saleLines .sale-line>div:nth-child(4){grid-column:span 2!important}'+
   '#saleLines .sale-line>div:nth-child(5){grid-column:span 2!important}'+
   '#saleLines .sale-line>div:nth-child(6){grid-column:span 1!important}'+
   '#saleLines .sale-line>div:first-child>.flex{flex-wrap:nowrap!important;white-space:nowrap;gap:.25rem!important}'+
   '#saleLines .sale-line>div:first-child button{font-size:10px!important;white-space:nowrap}'+
   '#saleLines .sl-picker,#saleLines .sl-desc-manual,#saleLines input[type=number],#saleLines .sl-dtype,#saleLines .sl-amount{height:34px!important;min-height:34px!important;box-sizing:border-box!important}'+
   '#saleLines .sl-picker,#saleLines .sl-desc-manual,#saleLines input[type=number]{padding:0 .4rem!important;font-size:12px!important}'+
   '#saleLines .sl-amount{display:flex;align-items:center;justify-content:center;padding:0 .25rem!important;font-size:11px!important;white-space:nowrap}'+
   '#saleLines .sl-dtype{flex:0 0 38px!important;padding:0 .15rem!important;font-size:10px!important}'+
   '#saleLines .sl-disc{min-width:0!important}'+
   '#saleLines .sl-line-label{display:block;min-height:17px;line-height:17px;margin:0 0 4px!important;font-size:10px!important;white-space:nowrap}'+
   '#saleLines .sl-hint{display:none!important}'+
   '#saleLines .sale-line>div:last-child{align-self:end!important;padding-bottom:1px}'+
   '@media(max-width:699px){#saleLines .sale-line{grid-template-columns:repeat(4,minmax(0,1fr))!important}#saleLines .sale-line>div:nth-child(1){grid-column:span 4!important}#saleLines .sale-line>div:nth-child(2),#saleLines .sale-line>div:nth-child(3),#saleLines .sale-line>div:nth-child(4),#saleLines .sale-line>div:nth-child(5){grid-column:span 1!important}#saleLines .sale-line>div:nth-child(6){grid-column:span 4!important;justify-content:flex-start!important}}'+
   '.dark #saleLines .sl-amount{background:#162032!important;border-color:#475569!important;color:#e2e8f0!important}';
  document.head.append(s);
 }

 // Retry the catalog refresh after the save handler closes its modal. Reset
 // stale filters and paging so the just-added price-list service is visible.
 const catalogOpen=window.openServiceCatalogModal;
 if(catalogOpen&&!catalogOpen._catalog142){
  const f=function(...args){const r=catalogOpen.apply(this,args),form=$('serviceCatalogForm');if(form&&!form.dataset.refresh142){form.dataset.refresh142='1';form.addEventListener('submit',()=>[0,80,250,600].forEach(ms=>setTimeout(()=>{try{const tv=ss().tableViews||(ss().tableViews={});tv.serviceCatalogTableBody={rules:[],sort:'',dir:'asc'};if(window.PAGE_STATE?.serviceCatalogTableBody)PAGE_STATE.serviceCatalogTableBody.page=0;window.renderServiceCatalogTable?.();window.refreshInvoiceItemPickers?.();}catch(e){console.error('service catalog refresh failed',e);}},ms)));}return r;};
  f._catalog142=true;window.openServiceCatalogModal=f;
 }

 // Digital printing insert destination: new invoice or add a row to the open one.
 function fillInvoice(job){
  if(job.itemId!=null && !appState.items.some(item=>String(item.id)===String(job.itemId)))
   return showToast('الصنف المختار لم يعد موجودًا في المخزن.','warning');
  let row=Array.from(document.querySelectorAll('#saleLines .sale-line')).find(r=>!r.querySelector('.sl-desc')?.value&&!r.querySelector('.sl-desc-manual')?.value);
  if(!row)row=window.addSaleLine?.(false);
  if(!row)return showToast('تعذر تجهيز سطر الفاتورة.','danger');
  const picker=row.querySelector('.sl-picker');
  window.refreshInvoiceItemPickers();
  picker.value=job.itemId!=null?'stock:'+job.itemId:'__manual__';
  window.onInvoiceItemSelect(picker);
  if(job.itemId==null){
   row.querySelector('.sl-desc-manual').value=job.desc;
   row.querySelector('.sl-desc').value=job.desc;
  }
  row.dataset.autoPrice='0';
  row.querySelector('.sl-qty').value=job.qty;
  row.querySelector('.sl-price').value=String(job.unit);
  row.querySelector('.sl-notes').value=job.notes||'';
  window.calcSale();
  showToast('تم إدراج نتيجة الحاسبة في الفاتورة.','success');
 }
 function hasComposer(){return !!($('salesComposer')&&!$('salesComposer').classList.contains('hidden'));}
 window.chooseCalculatorInvoice142=function(job,label){if(appState.isLocked||!can('inv_create')||!can('tab_orders'))return permDeny();if(!job)return showToast('راجع المقاس والكمية وسعر الربع.','warning');if(job.error)return showToast(job.error,'warning');$('digitalDestinationModal142')?.remove();const m=document.createElement('div');m.id='digitalDestinationModal142';m.className='fixed inset-0 z-[31000] bg-black/60 flex items-center justify-center p-4';const open=hasComposer();m.innerHTML='<section dir="rtl" class="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-800 dark:text-slate-100 p-5 shadow-2xl"><div class="flex items-center justify-between border-b dark:border-slate-600 pb-3"><h3 class="font-black text-lg">إدراج نتيجة حاسبة '+escapeHtml(label)+'</h3><button type="button" data-cancel class="border rounded-lg px-3 py-1">إغلاق</button></div><p class="text-sm text-slate-600 dark:text-slate-300 my-4">اختَر الوجهة لإضافة '+job.qty.toLocaleString('ar-EG')+' × '+formatCurrency(job.unit)+'.</p><div class="grid sm:grid-cols-2 gap-3"><button type="button" data-new class="rounded-xl p-4 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black"><i class="fa-solid fa-file-circle-plus ml-2"></i>إدراج في فاتورة جديدة</button><button type="button" data-current '+(open?'':'disabled')+' class="rounded-xl p-4 bg-teal-600 hover:bg-teal-700 text-white font-black disabled:opacity-45 disabled:cursor-not-allowed"><i class="fa-solid fa-file-pen ml-2"></i>'+(open?'إدراج في الفاتورة الحالية':'لا توجد فاتورة حالية مفتوحة')+'</button></div><p class="text-[11px] text-slate-500 mt-3">لن يتم استبدال الأصناف الموجودة في الفاتورة الحالية.</p></section>';document.body.append(m);m.querySelectorAll('[data-cancel]').forEach(b=>b.onclick=()=>m.remove());m.onclick=e=>{if(e.target===m)m.remove();};m.querySelector('[data-current]').onclick=()=>{if(!hasComposer())return showToast('افتح فاتورة حالية أولاً، أو اختر فاتورة جديدة.','info');if(!can(EDIT.order?'inv_edit':'inv_create'))return permDeny();m.remove();fillInvoice(job);};m.querySelector('[data-new]').onclick=()=>{const hasCurrent=hasComposer()&&Array.from(document.querySelectorAll('#saleLines .sl-desc')).some(x=>x.value.trim());if(hasCurrent&&!confirm('بدء فاتورة جديدة سيغلق بيانات الفاتورة الحالية غير المحفوظة. هل تريد المتابعة؟'))return;m.remove();window.newSale?.();if(hasComposer())window.resetComposer?.();if(hasComposer())fillInvoice(job);};};

 // Apply scale, shape, and background to the real brand frame in the sidebar.
 function applyLogo(){const u=window.uiCfg?.()||{},bg=/^#[0-9a-f]{6}$/i.test(u.logoFrameBg||'')?u.logoFrameBg:'#172337';for(const box of document.querySelectorAll('#sideLogoContainer,#topHeaderLogoMini,#mobileLogoContainer')){box.style.setProperty('background',bg,'important');box.style.setProperty('border-radius',u.logoShape==='round'?'50%':'.75rem','important');box.style.overflow='hidden';const img=box.querySelector('img');if(img){const n=Math.max(40,Math.min(160,Number(u.logoFrameScale)||100));img.style.width=n+'%';img.style.height=n+'%';img.style.maxWidth='none';img.style.maxHeight='none';img.style.objectFit=u.logoFrameFit==='cover'?'cover':'contain';img.style.padding='0';}}}
 function addLogoBackgroundControl(){const host=$('logoSizeBox');if(!host)return;let panel=$('logoFrameBgControl142');if(!panel){panel=document.createElement('label');panel.id='logoFrameBgControl142';panel.className='mt-3 flex flex-wrap items-center gap-3 border-t border-slate-200 dark:border-slate-600 pt-3 text-xs font-bold';panel.innerHTML='<span>لون خلفية إطار الشعار في واجهة البرنامج</span><input id="logoFrameBgInput142" type="color" class="w-12 h-9 rounded border cursor-pointer"><span class="text-slate-500">يطبق على إطار الشعار أعلى يمين البرنامج</span>';host.append(panel);}const input=$('logoFrameBgInput142');if(input){input.value=uiCfg().logoFrameBg||'#172337';if(!input.dataset.bound){input.dataset.bound='1';input.oninput=()=>uiSet('logoFrameBg',input.value,false);input.onchange=()=>saveState(false);}}}
 const logoRender=window.renderLogoCard;if(logoRender&&!logoRender._logo142){const f=function(...a){const r=logoRender.apply(this,a);addLogoBackgroundControl();applyLogo();return r;};f._logo142=true;window.renderLogoCard=f;}
 const uiBefore=window.uiSet;if(uiBefore&&!uiBefore._logo142){const f=function(...a){const r=uiBefore.apply(this,a);requestAnimationFrame(applyLogo);return r;};f._logo142=true;window.uiSet=f;}
 const brandingBefore=window.applyShopBrandingAndLogo;if(brandingBefore&&!brandingBefore._logo142){const f=function(...a){const r=brandingBefore.apply(this,a);applyLogo();return r;};f._logo142=true;window.applyShopBrandingAndLogo=f;}

 // About page is informational, so it is available to every signed-in user.
 function installAbout(){const main=document.querySelector('main');if(!main)return;let nav=$('navAbout142');if(!nav){nav=document.createElement('button');nav.id='navAbout142';nav.type='button';nav.dataset.tip='حول البرنامج';nav.className='nav-btn w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition text-slate-300 hover:bg-slate-800 hover:text-white';nav.innerHTML='<i class="fa-solid fa-circle-info w-5 text-center text-cyan-300"></i><span class="sb-label">حول البرنامج</span>';nav.onclick=()=>window.openAboutProgram?.();const settings=$('navSettingsBtn');settings?.parentElement.insertBefore(nav,settings.nextSibling);}let view=$('view-about');if(!view){view=document.createElement('section');view.id='view-about';view.className='tab-view hidden space-y-6 p-6';view.innerHTML='<div class="max-w-4xl mx-auto rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm overflow-hidden"><div class="p-7 md:p-10 bg-gradient-to-l from-slate-950 to-slate-800 text-white flex items-center gap-5"><img src="./assets/icon.png" alt="أيقونة الحمد برنت" class="w-20 h-20 rounded-2xl border border-white/20 object-cover"><div><h2 class="text-2xl font-black">الحمد برنت</h2><p class="text-sm text-slate-300 mt-1">نظام إدارة وحسابات المطابع والدعاية والإعلان</p></div></div><div class="p-6 md:p-8"><div class="grid sm:grid-cols-2 gap-4"><div class="rounded-2xl bg-slate-50 dark:bg-slate-800 p-4"><span class="text-xs text-slate-500">نوع التشغيل</span><b class="block text-lg font-black mt-1">برنامج ويندوز يعمل دون إنترنت</b></div><div class="rounded-2xl bg-slate-50 dark:bg-slate-800 p-4"><span class="text-xs text-slate-500">البيانات والنسخ الاحتياطية</span><b class="block text-sm font-bold mt-1">تُحفظ محلياً على هذا الجهاز</b></div><div class="rounded-2xl bg-slate-50 dark:bg-slate-800 p-4"><span class="text-xs text-slate-500">الخطوط والأيقونات</span><b class="block text-sm font-bold mt-1">مضمنة داخل ملفات البرنامج</b></div></div><div class="mt-5 rounded-2xl border border-teal-200 dark:border-teal-900 p-4 text-sm leading-7"><b>الأقسام الرئيسية</b><p class="text-slate-600 dark:text-slate-300">المبيعات والفواتير، حسابات العملاء والموردين، المخزن والمشتريات، الخدمات، الخزينة، التقارير، النسخ الاحتياطي وإعدادات المظهر والطباعة.</p></div><p class="mt-5 text-center text-xs text-slate-500">© الحمد برنت — لإدارة أعمال المطبعة ومتابعة الحسابات</p></div></div>';main.append(view);}window.openAboutProgram=function(){document.querySelectorAll('.tab-view').forEach(x=>x.classList.add('hidden'));view.classList.remove('hidden');document.querySelectorAll('.nav-btn').forEach(x=>x.classList.remove('bg-teal-700','text-white','font-bold'));nav.classList.add('bg-teal-700','text-white','font-bold');if($('pageTitle'))$('pageTitle').textContent='حول البرنامج';if($('pageSubtitle'))$('pageSubtitle').textContent='معلومات البرنامج والموارد المضمنة';window.closeMobileMenu?.();};}

 function install(){invoiceRowStyle();addLogoBackgroundControl();applyLogo();installAbout();window.refreshInvoiceItemPickers?.();window.renderServiceCatalogTable?.();}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})();
