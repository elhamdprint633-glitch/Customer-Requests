/* Desktop 4.0.5: presentation only; original accounting commands remain authoritative. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let pending=0,identity='',advanced=false,search='',previousCollapsed=null;
  const popovers=new Map(),permittedDeletes=new WeakSet(),headerSources={},hiddenDisplays=new WeakMap();
  const groups=[['home','الرئيسية',['dashboard']],['accounts','المبيعات والحسابات',['orders','cashier','clients','suppliers','treasury','services','external407','quotes']],['stock','المخزون والتوريدات',['inventory','stocktake','purchases']],['operations','التشغيل والتقارير',['operations','digitalcalc']],['settings','الإعدادات',['settings']]];
  const normal=value=>String(value||'').normalize('NFD').replace(/[\u064b-\u065f\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').toLowerCase();
  const user=()=>getCurrentUser(),locked=()=>!user()||!!appState.isLocked,allowed=permission=>!locked()&&can(permission);
  function pref(key,fallback){try{return JSON.parse(localStorage.getItem('alhamd-workspace405:'+identity+':'+key))??fallback;}catch{return fallback;}}
  function remember(key,value){try{localStorage.setItem('alhamd-workspace405:'+identity+':'+key,JSON.stringify(value));}catch{}}
  function make(tag,className,text){const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el;}
  function setHidden(el,value){if(!el)return;if(el.hidden!==value)el.hidden=value;if(value){if(!hiddenDisplays.has(el))hiddenDisplays.set(el,[el.style.getPropertyValue('display'),el.style.getPropertyPriority('display')]);if(el.style.getPropertyValue('display')!=='none'||el.style.getPropertyPriority('display')!=='important')el.style.setProperty('display','none','important');}else if(hiddenDisplays.has(el)){const[v,p]=hiddenDisplays.get(el);if(v)el.style.setProperty('display',v,p);else el.style.removeProperty('display');hiddenDisplays.delete(el);}}
  function button(text,action,className=''){const el=make('button','ws405-button '+className,text);el.type='button';if(className.includes('ws405-primary'))el.classList.add('bg-teal-600','text-white','border-teal-300');el.addEventListener('click',action);return el;}
  const activeTab=()=>document.querySelector('.tab-view:not(.hidden)')?.id.replace('view-','')||'dashboard';
  function closePopovers(){for(const panel of popovers.keys())if(panel.isConnected&&panel.matches(':popover-open'))panel.hidePopover();}
  function position(panel,anchor){const r=anchor.getBoundingClientRect(),width=Math.min(330,innerWidth-24);panel.style.width=width+'px';panel.style.left=Math.min(Math.max(12,r.right-width),innerWidth-width-12)+'px';panel.style.top=Math.max(12,Math.min(r.bottom+7,innerHeight-Math.min(panel.scrollHeight||280,innerHeight*.7)-12))+'px';}
  function popup(anchor,panel){
    panel.setAttribute('popover','auto');panel.classList.add('ws405-popover','bg-white');popovers.set(panel,anchor);
    anchor.setAttribute('aria-haspopup','true');anchor.setAttribute('aria-controls',panel.id);anchor.setAttribute('aria-expanded','false');
    anchor.addEventListener('click',()=>{if(locked())return;if(panel.matches(':popover-open'))panel.hidePopover();else{closePopovers();panel.showPopover();position(panel,anchor);[...panel.querySelectorAll('button')].find(control=>!control.disabled&&!control.hidden&&getComputedStyle(control).display!=='none')?.focus({preventScroll:true});}});
    panel.addEventListener('toggle',()=>anchor.setAttribute('aria-expanded',String(panel.matches(':popover-open'))));
  }
  function header(){
    const host=$('topHeaderActions163');if(!host||$('primaryAction405'))return;
    const more=button('أدوات',()=>{});more.id='moreTools405';more.setAttribute('aria-label','أدوات البرنامج');
    const panel=make('div','ws405-header-tools');panel.id='headerTools405';
    const patterns={sale:'newSale(',purchase:"openModal('modalPurchase'",treasury:"openModal('modalTransaction'",backup:'triggerImmediateAutoBackup('};
    for(const node of [...host.children]){const handler=node.getAttribute('onclick')||'',kind=Object.keys(patterns).find(key=>handler.includes(patterns[key]));if(kind){headerSources[kind]=node;panel.append(node);}else if(node.tagName==='BUTTON'&&node.textContent.includes('ربط الموبايل'))panel.append(node);}
    const clock=$('hdrClock');if(clock){clock.classList.add('ws405-clock');host.closest('header').append(clock);}
    const primary=button('',()=>{const spec=primarySpec();if(!spec||!allowed(spec.permission))return;if(spec.source)headerSources[spec.source]?.click();else window.openModal(spec.modal);},'ws405-primary');primary.id='primaryAction405';
    host.prepend(primary);host.append(more,panel);popup(more,panel);panel.addEventListener('click',event=>{if(event.target.closest('button')&&!event.composedPath().some(node=>node.id==='hdrClock'||node.id==='miniCalendarPanel139'))closePopovers();});panel.addEventListener('toggle',()=>{if(!panel.matches(':popover-open'))panel.querySelector('#miniCalendarPanel139')?.remove();});
  }
  function primarySpec(){switch(activeTab()){
    case 'orders':case 'cashier':return{label:'فاتورة جديدة',permission:'inv_create',source:'sale'};
    case 'purchases':case 'inventory':return{label:'وارد خامات',permission:'pur_add',source:'purchase'};
    case 'clients':return{label:'عميل جديد',permission:'cli_add',modal:'modalClient'};
    case 'suppliers':return{label:'مورد جديد',permission:'sup_add',modal:'modalSupplier'};
    case 'treasury':return{label:'حركة خزينة',permission:'tre_add',source:'treasury'};
    case 'dashboard':return user()?.role==='storekeeper'?{label:'وارد خامات',permission:'pur_add',source:'purchase'}:{label:'فاتورة جديدة',permission:'inv_create',source:'sale'};
    default:return null;
  }}
  function refreshHeader(){setHidden($('primaryAction405'),true);}
  const compactIcons={
    home:'fa-house',accounts:'fa-book-open',stock:'fa-boxes-stacked',operations:'fa-gears',settings:'fa-sliders'
  };
  const compactMode=()=>matchMedia('(min-width:768px)').matches&&document.body.classList.contains('sb-collapsed');
  function icon(name){
    const glyph=make('i','fa-solid '+name);
    glyph.setAttribute('aria-hidden','true');
    return glyph;
  }
  function sidebarAction(id,name,label,action){
    const control=button('',action,'ws405-compact-button');
    control.id=id;
    control.dataset.sidebarTip='';
    control.setAttribute('aria-label',label);
    control.append(icon(name));
    return control;
  }
  function sidebarFooter(){
    const footer=$('sidebarBottomPart');
    if(!footer||$('footerDetails405'))return;
    const content=make('div','ws405-footer-content');
    content.append(...footer.children);
    const detail=make('details','ws405-footer');
    detail.id='footerDetails405';
    const heading=make('summary');
    const balance=make('span','ws405-footer-balance');
    balance.id='sidebarTreasurySummary';
    heading.append(make('span','ws405-footer-label','الخزينة والتفاصيل'),balance);
    detail.append(heading,content);
    detail.open=pref('footerOpen',false);
    detail.addEventListener('toggle',()=>remember('footerOpen',detail.open));

    const icons=make('div','ws405-compact-footer');
    const vault=sidebarAction('compactTreasury','fa-vault','رصيد الخزينة الحي',()=>{});
    const backup=sidebarAction('compactBackup','fa-folder-tree','النسخ الاحتياطي',()=>$('sideAutoBackupStatus')?.click());
    const account=make('span','ws405-compact-button');
    account.id='compactUser';
    account.tabIndex=0;
    account.dataset.sidebarTip='';
    account.setAttribute('role','img');
    account.append(icon('fa-user-shield'));
    const privacy=sidebarAction('compactPrivacy','fa-eye-slash','خصوصية الأرصدة',()=>footer.querySelector('.sb-user .btnCostToggle')?.click());
    const lock=sidebarAction('compactLock','fa-lock','قفل الشاشة',()=>footer.querySelector('.sb-user button[onclick="lockSystem()"]')?.click());
    icons.append(vault,backup,account,privacy,lock);

    const live=make('div','ws405-compact-treasury');
    live.id='compactTreasuryPanel';
    live.setAttribute('aria-label','رصيد الخزينة الحي');
    footer.append(detail,icons);
    document.body.append(live);
    popup(vault,live);
  }
  function updateSidebarFooter(compact){
    const footer=$('sidebarBottomPart'),card=$('sideSafeBalanceCard162'),live=$('compactTreasuryPanel');
    if(!footer||!card||!live)return;
    const target=compact?live:footer.querySelector('.ws405-footer-content');
    if(target&&card.parentElement!==target){
      if(live.matches(':popover-open'))live.hidePopover();
      target.append(card);
    }
    const treasury=allowed('tab_treasury');
    setHidden($('compactTreasury'),!treasury);
    setHidden($('compactBackup'),!allowed('tab_settings')||!settingsTabAllowed('backupTab'));
    if(!treasury&&live.matches(':popover-open'))live.hidePopover();
    const balance=$('sidebarTreasurySummary');
    setHidden(balance,!treasury);
    const amount=treasury?(privHidden('treasury')?'••••':$('sideSafeBalance')?.textContent||''):'';
    if(balance.textContent!==amount)balance.textContent=amount;
    const label=(id,value)=>{const control=$(id);if(control?.getAttribute('aria-label')!==value)control?.setAttribute('aria-label',value);};
    const identity=[$('sideUserName')?.textContent.trim(),$('sideUserRole')?.textContent.trim()].filter(Boolean);
    label('compactUser',identity.join(' · ')||'المستخدم الحالي');
    label('compactBackup',['النسخ الاحتياطي',$('sideBackupText')?.textContent.trim()].filter(Boolean).join(' · '));
    label('sideLogoContainer',$('sideBrandName')?.textContent.trim()||'الحمد برنت');
    const privateMode=ss().hideCosts;
    label('compactPrivacy',privateMode?'الوضع الخاص · إظهار البيانات المالية':'الوضع العام · إخفاء البيانات المالية');
    const privacyIcon=$('compactPrivacy')?.firstElementChild;
    if(privacyIcon)privacyIcon.className='fa-solid '+(privateMode?'fa-eye-slash':'fa-eye');
  }
  function sidebar(){
    const nav=$('sidebarNavScroll');
    if(!nav||nav.dataset.ready660)return;
    nav.dataset.ready660='true';
    const brand=$('sideLogoContainer');
    if(brand){brand.dataset.sidebarTip='';brand.setAttribute('role','img');}
    for(const[key,title]of groups){
      const group=make('details','ws405-nav-group');
      group.dataset.group405=key;
      const summary=make('summary');
      summary.dataset.sidebarTip='';
      summary.setAttribute('aria-label',title);
      summary.append(icon(compactIcons[key]),make('span','ws405-nav-caption',title));
      group.append(summary,make('div','ws405-group-items'));
      nav.append(group);
      group.addEventListener('toggle',()=>{if(!group.open&&group.querySelector('.nav-btn[aria-current="page"]'))group.open=true;});
      summary.addEventListener('click',()=>{
        if(!compactMode())requestAnimationFrame(()=>remember('groups',[...nav.querySelectorAll('.ws405-nav-group[open]')].map(el=>el.dataset.group405)));
      });
    }
    sidebarFooter();
    const status=new MutationObserver(queue);
    for(const id of ['sideSafeBalance','sideBackupText','sideUserName','sideUserRole','sideBrandName']){
      if($(id))status.observe($(id),{childList:true,characterData:true,subtree:true});
    }
    restoreGroups();
  }
  function restoreGroups(){
    const saved=pref('groups',[]);
    for(const group of document.querySelectorAll('.ws405-nav-group'))group.open=saved.includes(group.dataset.group405);
  }
  function refreshNav(){
    const nav=$('sidebarNavScroll');
    if(!nav)return;
    const compact=compactMode(),changed=previousCollapsed!==compact;
    if(changed){previousCollapsed=compact;if(!compact)restoreGroups();}
    const active=activeTab();
    for(const link of nav.querySelectorAll('.nav-btn[data-tab]')){
      const key=groups.find(group=>group[2].includes(link.dataset.tab))?.[0]||'operations';
      const destination=nav.querySelector('[data-group405="'+key+'"] .ws405-group-items');
      if(destination&&link.parentElement!==destination)destination.append(link);
      setHidden(link,!allowed('tab_'+link.dataset.tab)||!compact&&!!search&&!normal(link.textContent).includes(search));
      if(link.dataset.tab===active)link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    for(const group of nav.querySelectorAll('.ws405-nav-group')){
      const visible=[...group.querySelectorAll('.nav-btn')].filter(el=>!el.hidden&&!el.classList.contains('hidden'));
      group.dataset.single660=String(visible.length===1);
      setHidden(group,!visible.length);
      if(visible.length===1||changed&&compact||!compact&&search&&visible.length||visible.some(link=>link.dataset.tab===active))group.open=true;
    }
    updateSidebarFooter(compact);
  }
  function goSettings(tab){if(allowed('tab_settings')&&settingsTabAllowed(tab)){setAdvanced(true);window.switchSettingsTab(tab);}}
  function setAdvanced(value){advanced=!!value;remember('advanced',advanced);$('view-settings')?.classList.toggle('ws405-settings-simple',!advanced);const toggle=$('settingsMode405');if(toggle){toggle.textContent=advanced?'العودة للإعدادات البسيطة':'التخصيص والإعدادات المتقدمة';toggle.setAttribute('aria-expanded',String(advanced));}}
  function settings(){
    const view=$('view-settings');if(!view||$('settingsSimple405'))return;const original=[...view.children].find(el=>el.classList.contains('bg-white'));if(!original)return;original.id='settingsOriginal405';
    const toolbar=make('div','ws405-settings-mode bg-white');toolbar.append(make('div','','اضبط الأساسيات بسرعة، واحتفظ بكل خيارات التخصيص.'));const toggle=button('',()=>{if(!allowed('tab_settings'))return;if(advanced)window.settingsClearSearch?.();setAdvanced(!advanced);});toggle.id='settingsMode405';toolbar.append(toggle);
    const simple=make('section','ws405-settings-simple-grid');simple.id='settingsSimple405';simple.setAttribute('aria-label','الإعدادات البسيطة');
    const identityCard=make('section','ws405-card bg-white');identityCard.dataset.permission405='sets_shop';identityCard.append(make('h3','','هوية المطبعة والشعار'),make('div','ws405-brand-preview'));identityCard.lastElementChild.id='settingsBrandPreview405';identityCard.append(button('تعديل البيانات والشعار',()=>goSettings('shopTab')));simple.append(identityCard);
    const display=make('section','ws405-card bg-white');display.dataset.permission405='sets_ui';display.append(make('h3','','المظهر ووضوح الخط'));
    for(const[key,label]of [['alhamd','الحمد — فاتح'],['blue','أزرق هادئ'],['darkTeal','أخضر — داكن']])display.append(button(label,()=>{if(allowed('sets_ui')){window.settingsApplyPreset(key);queue();}}));
    const label=make('label','ws405-font','حجم النص في الواجهة'),range=make('input');range.type='range';range.min='80';range.max='140';range.step='5';range.id='simpleFont405';range.setAttribute('aria-label','حجم خط البرنامج');const value=make('output');value.id='simpleFontValue405';label.append(range,value);display.append(label);range.addEventListener('input',()=>{if(allowed('sets_ui')){value.textContent=range.value+'%';window.uiSet('fontScale',Number(range.value),false);}});display.append(button('نوع الخط وتفاصيل المظهر',()=>goSettings('themeTab')));simple.append(display);
    for(const[tab,permission,title,desc]of [['invoiceTab','sets_invoice','إعدادات الفاتورة','المقاس والشعار والعلامة المائية والتنسيق'],['backupTab','sets_backup','النسخ الاحتياطي والاسترجاع','النسخ اليدوي والتلقائي ومجلد الحفظ'],['dateTab','sets_numbers','الأرقام والعملة','عرض الأرقام والتاريخ والعملة'],['usersTab','admin405','المستخدمون والأمان','الحسابات والصلاحيات والأرقام السرية']]){const card=make('section','ws405-card bg-white');card.dataset.permission405=permission;card.append(make('h3','',title),make('p','',desc),button('فتح الإعدادات',()=>goSettings(tab)));simple.append(card);}
    view.prepend(toolbar,simple);const studioToolbar=$('settingsStudioToolbar');if(studioToolbar)view.prepend(studioToolbar);setAdvanced(advanced);$('settingsQuickSearch')?.addEventListener('input',event=>{if(event.target.value.trim()&&!advanced)setAdvanced(true);});
  }
  function refreshSettings(){const view=$('view-settings');if(!view)return;view.classList.toggle('ws405-settings-simple',!advanced);for(const el of view.querySelectorAll('[data-permission405]'))setHidden(el,el.dataset.permission405==='admin405'?user()?.role!=='admin'||locked():!allowed(el.dataset.permission405));const preview=$('settingsBrandPreview405'),shop=appState.shopSettings||{};if(preview){const text=[shop.name||'الحمد برنت',shop.subTitle||'',shop.address||''].filter(Boolean).join('\n');if(preview.textContent!==text)preview.textContent=text;}const range=$('simpleFont405'),value=$('simpleFontValue405');if(range&&document.activeElement!==range){range.value=uiCfg().fontScale||100;value.textContent=range.value+'%';}}

  function dashboard(){
    const view=$('view-dashboard');if(!view||$('dashboardFocus405'))return;
    const panel=make('section','ws405-dashboard-focus bg-white');panel.id='dashboardFocus405';panel.append(make('div','ws405-focus-title','أولويات العمل'));
    const modes=make('div','ws405-focus-modes');panel.append(modes);for(const[key,label]of [['accounts','الحسابات'],['stock','المخزن'],['operations','التشغيل']]){const control=button(label,()=>{remember('focus',key);refreshDashboard();});control.dataset.focus405=key;modes.append(control);}
    const links=make('div','ws405-focus-links');links.id='dashboardLinks405';panel.append(links);view.prepend(panel);
  }
  function refreshDashboard(){
    const panel=$('dashboardFocus405');if(!panel)return;const mode=pref('focus',user()?.role==='storekeeper'?'stock':user()?.role==='cashier'?'accounts':'operations');
    for(const control of panel.querySelectorAll('[data-focus405]')){const active=control.dataset.focus405===mode;control.setAttribute('aria-pressed',String(active));control.classList.toggle('bg-teal-600',active);control.classList.toggle('text-white',active);}
    const definitions={accounts:[['مستحقات العملاء','clients','dashClientsDue'],['مستحقات الموردين','suppliers','dashSuppliersDue'],['حركة الخزينة','treasury','dashTreasuryBalance']],stock:[['الأرصدة المتاحة والخامات','inventory'],['الوارد والمشتريات','purchases'],['الجرد الفعلي','stocktake']],operations:[['الطلبات قيد التنفيذ','orders','dashActiveJobs'],['التشغيل والتطوير','operations'],['المبيعات اليومية','orders']]};
    const links=$('dashboardLinks405'),signature=mode+'|'+String(user()?.id||'')+'|'+locked()+'|'+(definitions[mode]||[]).map(x=>allowed('tab_'+x[1])).join('|');if(links.dataset.signature405===signature)return;links.dataset.signature405=signature;links.replaceChildren();
    for(const[label,tab,drill]of definitions[mode]||[]){if(!allowed('tab_'+tab))continue;links.append(button(label,()=>{if(!allowed('tab_'+tab))return;if(drill&&window.Drilldown151?.open)window.Drilldown151.open(drill);else window.switchTab(tab);}));}
    if(!links.children.length)links.append(make('span','','لا توجد أقسام متاحة لهذا الاختيار ضمن صلاحياتك.'));
  }
  const recordArrays={order:'orders',quote:'quotes',item:'items',purchase:'purchases',client:'clients',supplier:'suppliers',transaction:'treasury',service:'services','service-catalog':'serviceCatalog'};
  function recordFor(row){return(appState[recordArrays[row.dataset.recordType]]||[]).find(record=>String(record.id)===row.dataset.recordId);}
  function destructive(control){return /حذف|إلغاء الفاتورة/.test(control.title||control.getAttribute('aria-label')||control.textContent)||/requestDelete|deleteQuote|deleteService/.test(control.getAttribute('onclick')||'');}
  function reviewDelete(control,row){
    if(locked()||!control.isConnected)return;const record=recordFor(row);if(!record)return;const userId=user().id,snapshot=JSON.stringify(record),modal=$('deleteReview405');
    $('deleteReviewText405').textContent=['السجل: '+(record.orderNo||record.name||record.title||record.desc||record.id),'الجهة: '+(record.clientName||record.supplierName||record.itemName||record.name||'—'),'القيمة / الرصيد: '+(ss().hideCosts?'مخفية في الوضع الخاص':formatCurrency(record.total??record.amount??record.balance??record.initialBalance??0)),'ستُطبق قواعد الحذف والصلاحيات والرقم السري المعتادة. راجع أثر الحذف قبل المتابعة.'].join('\n');
    $('deleteContinue405').onclick=()=>{modal.close();if(locked()||user().id!==userId||!control.isConnected||JSON.stringify(recordFor(row))!==snapshot)return showToast('تغيّر السجل أو المستخدم. افتح الإجراءات من جديد.','warning');permittedDeletes.add(control);control.click();};closePopovers();modal.showModal();$('deleteCancel405').focus();
  }
  function recordActions(cell, openRecord, options=[]){
    cell.classList.add('ws405-action-slot');
    const open=button('فتح',event=>{event.stopPropagation();if(!locked())openRecord();});
    open.setAttribute('aria-label','فتح المستند');cell.append(open);
    if(!options.length)return;
    const trigger=button('إجراءات',event=>event.stopPropagation());
    const panel=make('div','ws405-row-menu');
    panel.id='rowActions405-'+(++tables.sequence);
    for(const [label,icon,action] of options){
      const control=button('',event=>{event.stopPropagation();closePopovers();if(!locked())action();},'ws405-original-action');
      control.setAttribute('aria-label',label);
      const glyph=make('i','fa-solid '+icon);
      glyph.setAttribute('aria-hidden','true');
      control.append(glyph,make('span','ws405-action-label',label));
      panel.append(control);
    }
    cell.append(trigger,panel);popup(trigger,panel);
  }
  function tables(){for(const row of document.querySelectorAll('.tab-view tr[data-record-type][data-record-id]')){
    if(row.dataset.workspace405){const open=row.querySelector('[data-open-record405]');if(open)setHidden(open,!allowed('record_view'));const menu=row.querySelector('.ws405-row-menu'),anchor=menu?popovers.get(menu):null;if(anchor)setHidden(anchor,![...menu.querySelectorAll('button.ws405-original-action')].some(control=>!control.hidden&&getComputedStyle(control).display!=='none'));continue;}if(row.querySelector('.ws405-action-slot')||!recordArrays[row.dataset.recordType])continue;const cell=row.lastElementChild;if(!cell||cell.tagName!=='TD'||cell.querySelector('input,select,textarea'))continue;const sources=[...cell.querySelectorAll('button')];if(!sources.length)continue;row.dataset.workspace405='true';
    const panel=make('div','ws405-row-menu');panel.id='rowActions405-'+(++tables.sequence);panel.append(...[...cell.childNodes]);
    const open=button('فتح',event=>{event.stopPropagation();if(allowed('record_view'))window.openRecordDetails(row.dataset.recordType,row.dataset.recordId);});open.dataset.openRecord405='true';setHidden(open,!allowed('record_view'));
    const more=button('إجراءات',event=>event.stopPropagation());more.setAttribute('aria-label','إجراءات السجل '+row.dataset.recordId);cell.append(open,more,panel);popup(more,panel);
    const originals=[...panel.querySelectorAll('button')];for(const control of originals){const label=control.title||control.getAttribute('aria-label')||control.dataset.actTip||control.textContent.trim()||'فتح الإجراء';control.setAttribute('aria-label',label);control.classList.add('ws405-original-action');control.append(make('span','ws405-action-label',label));if(destructive(control)){control.classList.add('ws405-danger');const container=control.parentElement.closest('.flex');if(container&&panel.contains(container))container.append(control);else panel.append(control);}}
    panel.addEventListener('click',event=>{const control=event.target.closest('button');if(!control)return;if(locked()){event.preventDefault();event.stopImmediatePropagation();return;}if(destructive(control)&&!permittedDeletes.delete(control)){event.preventDefault();event.stopImmediatePropagation();reviewDelete(control,row);return;}closePopovers();},true);
  }}tables.sequence=0;
  function deleteDialog(){const dialog=make('dialog','ws405-delete-review bg-white');dialog.id='deleteReview405';dialog.append(make('h2','','مراجعة حذف السجل'));const text=make('p');text.id='deleteReviewText405';dialog.append(text);const cancel=button('إلغاء',()=>dialog.close());cancel.id='deleteCancel405';const proceed=button('متابعة إلى التحقق',()=>{},'ws405-danger');proceed.id='deleteContinue405';dialog.append(cancel,proceed);document.body.append(dialog);}
  function invoice(){
    const form=$('formSale');if(!form||$('invoiceReview405'))return;form.querySelectorAll(':scope > div').forEach((block,index)=>block.dataset.invoiceStep405=String(index+1));const headings=['١  العميل والتسليم','٢  بنود الفاتورة','٣  الدفع والمواصفات','٤  اعتماد الفاتورة'];for(let i=0;i<4;i++){const block=form.querySelector('[data-invoice-step405="'+(i+1)+'"]');if(block)block.prepend(make('h4','ws405-step',headings[i]));}
    const evidence=$('saleEvidencePanel157');if(evidence&&evidence.parentElement.tagName!=='DETAILS'){const detail=make('details','ws405-optional');detail.append(make('summary','','صور إثبات الطلب — اختياري'));evidence.before(detail);detail.append(evidence);}
    const discountRow=$('saleDiscount')?.closest('.flex.items-center.justify-between');if(discountRow){const detail=make('details','ws405-optional');detail.id='saleDiscountDetails405';detail.append(make('summary','','خصم إضافي على الفاتورة — اختياري'));discountRow.before(detail);detail.append(discountRow);for(const id of ['saleDiscHint','saleDiscRow'])if($(id))detail.append($(id));}
    const notes=$('saleNotes')?.parentElement;if(notes){const detail=make('details','ws405-optional');detail.id='saleNotesDetails405';detail.append(make('summary','','المواصفات والملاحظات على الفاتورة — اختياري'));notes.before(detail);detail.append(notes);}
    const footer=make('section','ws405-invoice-bar bg-white');footer.id='invoiceReview405';footer.setAttribute('aria-label','ملخص الفاتورة قبل الاعتماد');const name=make('span','ws405-invoice-name');name.id='invoiceCustomer405';footer.append(name);
    for(const[key,title]of [['total','الإجمالي'],['paid','المدفوع'],['remaining','المتبقي']]){const box=make('div','ws405-invoice-value');box.append(make('small','',title));const value=make('strong');value.id='invoice-'+key+'405';box.append(value);footer.append(box);}
    for(const[label,selector]of [['حفظ وفاتورة جديدة','#btnSaveNew'],['حفظ وطباعة','#formSale button[onclick="saveSale(\'print\')"]']]){const action=button(label,()=>{const source=document.querySelector(selector);if(locked()||!source||source.disabled)return;source.click();},label.includes('طباعة')?'ws405-primary':'');action.dataset.invoiceSave405=selector;footer.append(action);}document.body.append(footer);
    for(const source of [$('saleSubtotal'),$('saleRemaining'),$('btnSaveNewText')])if(source)new MutationObserver(queue).observe(source,{childList:true,subtree:true,characterData:true});form.addEventListener('input',queue);form.addEventListener('change',queue);
  }
  function refreshInvoice(){const footer=$('invoiceReview405');if(!footer)return;const visible=!locked()&&activeTab()==='orders'&&!$('salesComposer').classList.contains('hidden');setHidden(footer,!visible);if(document.body.classList.contains('ws405-editing')!==visible)document.body.classList.toggle('ws405-editing',visible);if(!visible)return;const rect=document.querySelector('body > main')?.getBoundingClientRect();if(rect){footer.style.left=(rect.left+16)+'px';footer.style.width=Math.max(260,rect.width-32)+'px';}const hidden=ss().hideCosts,fmt=value=>hidden?'••••':formatCurrency(Number(value)||0);$('invoice-total405').textContent=fmt($('saleTotal').value);$('invoice-paid405').textContent=fmt($('salePaid').value);$('invoice-remaining405').textContent=hidden?'••••':$('saleRemaining').textContent;const selected=$('orderClientSelect');$('invoiceCustomer405').textContent=selected?.selectedOptions[0]?.textContent||'عميل نقدي';for(const proxy of footer.querySelectorAll('[data-invoice-save405]')){const source=document.querySelector(proxy.dataset.invoiceSave405);setHidden(proxy,!source||getComputedStyle(source).display==='none');proxy.disabled=source?.disabled||false;if(source?.id==='btnSaveNew')proxy.textContent=$('btnSaveNewText').textContent;}const detail=$('saleEvidencePanel157')?.closest('details');if(detail&&$('saleEvidenceList157')?.children.length)detail.open=true;if(Number($('saleDiscount')?.value)>0)$('saleDiscountDetails405').open=true;if($('saleNotes')?.value.trim())$('saleNotesDetails405').open=true;}
  function refresh(){pending=0;const next=String(user()?.id||user()?.username||'');if(next!==identity){if(identity&&$('salesComposer')&&!$('salesComposer').classList.contains('hidden'))window.closeComposer();identity=next;previousCollapsed=null;advanced=pref('advanced',false);if($('footerDetails405'))$('footerDetails405').open=pref('footerOpen',false);search='';if($('navSearch405'))$('navSearch405').value='';closePopovers();$('deleteReview405')?.close();}header();sidebar();settings();invoice();dashboard();refreshHeader();refreshNav();refreshSettings();refreshInvoice();refreshDashboard();tables();for(const[panel]of popovers)if(!panel.isConnected)popovers.delete(panel);if(locked()){closePopovers();$('deleteReview405')?.close();}}
  function queue(){if(!pending)pending=requestAnimationFrame(refresh);}
  function wrap(name,after){const before=window[name];if(typeof before!=='function')return;window[name]=function(...args){const result=before.apply(this,args);after?.(args);queue();return result;};}
  function init(){window.addEventListener('resize',queue);document.body.classList.add('workspace405');installClockAdapters();deleteDialog();registerViewRefresh('navigation-panel', { after: queue });
registerTabChange('navigation-panel', { after() { if(search)restoreGroups();search='';if($('navSearch405'))$('navSearch405').value='';closePopovers();queue(); } });
for(const name of ['enforcePermissions','applyPerms','applyCostMask','calcSale','newSale','editSale','closeComposer','applyUi','renderThemePanel','showLockScreen','unlockSystem','toggleSidebar'])wrap(name);wrap('switchSettingsTab',()=>{if(activeTab()==='settings')setAdvanced(true);});const observer=new MutationObserver(records=>{if(records.some(record=>[...record.addedNodes].some(node=>node.nodeType===1&&(node.matches('tr,.nav-btn')||node.querySelector('tr[data-record-type],.nav-btn')))))queue();});observer.observe(document.body,{childList:true,subtree:true});document.addEventListener('keydown',event=>{if(event.key==='Escape'&&[...popovers.keys()].some(panel=>panel.isConnected&&panel.matches(':popover-open'))){event.preventDefault();event.stopImmediatePropagation();closePopovers();}},true);window.addEventListener('resize',()=>{closePopovers();queue();});document.querySelector('main')?.addEventListener('scroll',closePopovers,{passive:true});refresh();}
  function installClockAdapters(){
  const previousClock=window.normalizeHeaderClockPosition163;
  window.normalizeHeaderClockPosition163=function(...args){const panel=$('headerTools405'),clock=$('hdrClock');if(document.body.classList.contains('workspace405')&&panel&&clock){const header=$('topHeaderActions163')?.closest('header');if(header&&clock.parentElement!==header)header.append(clock);for(const key of ['flex','width','max-width','margin-right','margin-left','flex-direction','align-items','justify-content','gap','padding','min-height','max-height','white-space'])clock.style.removeProperty(key);clock.style.setProperty('order','1','important');return true;}return previousClock?.apply(this,args)||false;};
  const previousCalendar=window.toggleMiniCalendar;
  window.toggleMiniCalendar=function(...args){if(locked())return;const result=previousCalendar?.apply(this,args),calendar=$('miniCalendarPanel139'),panel=$('headerTools405');if(calendar&&panel?.matches(':popover-open')&&$('hdrClock')?.parentElement===panel)panel.append(calendar);return result;};
  }
  const previousEscape=window.closeTopFloatingWindowOnEsc162;
  window.closeTopFloatingWindowOnEsc162=function(...args){const entry=[...popovers].find(([panel])=>panel.isConnected&&panel.matches(':popover-open'));if(entry){closePopovers();entry[1].focus({preventScroll:true});return true;}const dialog=$('deleteReview405');if(dialog?.open){dialog.close();return true;}return previousEscape?.apply(this,args)||false;};
  window.Workspace405={refresh:queue,closePopovers,recordActions};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
