'use strict';
window.StatementItemColumns=(()=>{
 const defs=[...DocumentDesign408.defs,...DocumentDesign408.statementAmounts];
 const storageKey=()=> 'statement-items:'+String(appState.currentUser||'');
 const mounted=new Map();
 const session=new Map();
 function selected(){
  const key=storageKey();
  let hidden=session.get(key);
  if(!hidden){try{hidden=JSON.parse(localStorage.getItem(key));}catch{}}
  const defaults=new Set([...DocumentDesign408.columns(invCfg()).map(col=>col.id),...DocumentDesign408.statementAmounts.map(([id])=>id)]);
  return defs.filter(([id])=>id==='desc'||(Array.isArray(hidden)?!hidden.includes(id):defaults.has(id)))
   .map(([id,label])=>({id,label}));
 }
 function update(only){
  const ids=new Set(selected().map(col=>col.id));
  for(const [menu,{scroll,full}] of mounted){
   if(!menu.isConnected){mounted.delete(menu);continue;}
   if(only&&menu!==only)continue;
   for(const box of menu.querySelectorAll('input'))box.checked=ids.has(box.value);
   const table=full.cloneNode(true);
   for(const cell of table.querySelectorAll('[data-col]'))if(!ids.has(cell.dataset.col))cell.remove();
   const width=[...ids].reduce((value,id)=>value+(id==='idx'?50:['desc','notes','spec'].includes(id)?160:92),0);
   table.style.setProperty('--shared-table-min',width+'px');
   // Only the chosen columns participate in table layout and the scroll width.
   const previous=scroll.scrollLeft;
   scroll.replaceChildren(table);
   applyTableView(table);
   scroll.scrollLeft=previous;
  }
 }
 function mount(cell){
  const full=cell.querySelector('.stmt-detail-table');if(!full)return;
  const menu=document.createElement('details'),title=document.createElement('summary'),scroll=document.createElement('div');
  menu.className='no-print statement-item-options';
  title.textContent='إظهار / إخفاء أعمدة البنود';
  menu.append(title);scroll.className='statement-item-scroll';scroll.tabIndex=0;scroll.setAttribute('aria-label','أعمدة بنود المستند');
  full.replaceWith(menu,scroll);
  for(const [id,label] of defs){
   const l=document.createElement('label'),input=document.createElement('input');
   input.type='checkbox';input.value=id;input.disabled=id==='desc';
   input.addEventListener('change',()=>{
    const hidden=[...menu.querySelectorAll('input:not(:checked)')].map(box=>box.value);
    session.set(storageKey(),hidden);
    try{localStorage.setItem(storageKey(),JSON.stringify(hidden));}catch{}
    update();
   });
   l.append(input,document.createTextNode(label));menu.append(l);
  }
  mounted.set(menu,{scroll,full});update(menu);
 }
 return {selected,mount};
})();
(()=>{
 const hint=document.createElement('div');hint.id='actionHint';hint.setAttribute('role','tooltip');hint.setAttribute('popover','manual');document.body.append(hint);
 let owner;
 function hide(){if(owner){const ids=(owner.getAttribute('aria-describedby')||'').split(/\s+/).filter(x=>x&&x!==hint.id);if(ids.length)owner.setAttribute('aria-describedby',ids.join(' '));else owner.removeAttribute('aria-describedby');}owner=null;if(hint.matches(':popover-open'))hint.hidePopover();}
 function show(e){
  const el=e.target.closest?.('[data-act-tip],.act-icon-btn,.ws405-action');if(el===owner)return;hide();if(!el)return;
  const label=el.dataset.actTip||el.title||el.getAttribute('aria-label');if(!label)return;el.dataset.actTip=label;
  el.removeAttribute('title');el.querySelectorAll('[title]').forEach(n=>n.removeAttribute('title'));if(!el.hasAttribute('aria-label'))el.setAttribute('aria-label',label);
  owner=el;const ids=(el.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean);el.setAttribute('aria-describedby',[...ids,hint.id].join(' '));
  hint.textContent=label;if(!hint.showPopover)return;hint.showPopover();const r=el.getBoundingClientRect(),h=hint.getBoundingClientRect();
  hint.style.left=Math.max(4,Math.min(innerWidth-h.width-4,r.left+(r.width-h.width)/2))+'px';hint.style.top=(r.top-h.height>5?r.top-h.height-4:Math.min(innerHeight-h.height-4,r.bottom+4))+'px';
 }
 document.addEventListener('pointerover',show);document.addEventListener('focusin',show);
 for(const type of ['pointerout','focusout'])document.addEventListener(type,e=>{if(owner&&!owner.contains(e.relatedTarget))hide();});
 document.addEventListener('click',hide,true);
 document.addEventListener('scroll',hide,true);window.addEventListener('blur',hide);
})();
(()=>{
 const byId=id=>document.getElementById(id),shown=n=>n?.isConnected&&!n.closest('.hidden,[hidden]')&&getComputedStyle(n).display!=='none';
 const modalOps={modalPurchase:['purchase','openEditPurchase','pur_add'],modalClient:['client','openEditClient','cli_add'],modalSupplier:['supplier','openEditSupplier','sup_add'],modalTransaction:['trans','openEditTransaction','tre_add'],modalService:['service','openEditService','svc_add'],modalAddItem:['item','openEditItem','stock_add']};
 const routes={
  purchaseReturns:()=>Workspace650UI.purchaseReturns(),
  correctionPreview:id=>Workspace650UI.correctionPreview(id),job:id=>Operations149UI.job(id),
  salesReturn:id=>SalesReturns640UI.open(id||undefined)
 };
 const history=[];let at=-1,user='',replaying=false,queued=false;
 function section(){return document.querySelector('.tab-view:not(.hidden)')?.id.slice(5)||'dashboard';}
 function snapshot(){
  const tab=section(),sub=tab==='settings'?document.querySelector('[id^=subtab-]:not(.hidden)')?.id.slice(7):'';
  const route={tab,sub};const visible=[...document.querySelectorAll('[data-layer701],#salesComposer')].filter(shown).sort((a,b)=>Number(getComputedStyle(b).zIndex||0)-Number(getComputedStyle(a).zIndex||0));
  for(const n of visible){
   if(Object.hasOwn(routes,n.dataset.navAction)){Object.assign(route,{kind:n.id,action:n.dataset.navAction,id:n.dataset.navRecord||''});break;}
   if(n.id==='statementDocumentPreview'||n.id==='modalStatement'){Object.assign(route,{kind:n.id,id:STMT.id,party:STMT.type,from:STMT.from,to:STMT.to,details:STMT.details,history:STMT.history610,query:STMT.query||'',expanded:{...STMT.expanded},expandedIds:{...STMT.expandedIds}});break;}
   if(n.id==='modalPrintInvoice'){Object.assign(route,{kind:n.id,id:window.currentPreviewOrderId160?.()});break;}
   if(n.id==='salesComposer'){Object.assign(route,{kind:n.id,id:EDIT.order||QUOTE_SRC||'',draft:window.InvoiceDraft640?.capture()});break;}
   if(n.id==='workspace650Modal'&&n.dataset.navPane){Object.assign(route,{kind:n.id,id:n.dataset.navPane});break;}
   if(modalOps[n.id]){Object.assign(route,{kind:n.id,id:(n.id==='modalAddItem'?byId('formAddItem')?.dataset.editId:EDIT[modalOps[n.id][0]])||''});break;}
  }return route;
 }
 const signature=r=>JSON.stringify([r.tab,r.sub,r.kind,r.action,r.id,r.party]);
 function state(){window.api?.navigationState?.(at>0,at>=0&&at<history.length-1);}
 function update(){
  queued=false;if(replaying)return;
  const who=appState.isLocked?'':String(appState.currentUser||'');if(who!==user||!who){history.length=0;at=-1;user=who;state();}if(!who)return;
  const r=snapshot();if(at>=0&&signature(history[at])===signature(r)){history[at]=r;return;}
  history.splice(at+1);history.push(r);if(history.length>50)history.shift();at=history.length-1;state();
 }
 function schedule(){if(!queued&&!replaying){queued=true;queueMicrotask(update);}}
 function restore(r){
  if(!can('tab_'+r.tab))return false;
  const old=snapshot();
  if(old.kind&&byId(old.kind)?.dataset.navigationDirty==='1'){showToast('احفظ تعديلات النافذة أو أغلقها قبل الرجوع','info');return false;}
  if(old.kind==='salesComposer')closeComposer();if(old.kind==='workspace650Modal')Workspace650UI.close();
  if(['operationsModal149','salesReturn640'].includes(old.kind))byId(old.kind)?.remove();
  byId('statementDocumentPreview')?.remove();
  for(const id of ['modalStatement','modalPrintInvoice',...Object.keys(modalOps)])if(shown(byId(id)))closeModal(id);
  switchTab(r.tab);if(r.sub)switchSettingsTab(r.sub);
  if(r.kind==='modalStatement'||r.kind==='statementDocumentPreview'){viewStatement(r.party,r.id);if(STMT.id===r.id){Object.assign(STMT,{from:r.from,to:r.to,details:r.details,history610:r.history,query:r.query,expanded:r.expanded,expandedIds:r.expandedIds});renderStatement();if(r.kind==='statementDocumentPreview')previewStatementDocument();}}
  else if(r.kind==='modalPrintInvoice'&&r.id)previewInvoice(r.id);
  else if(r.kind==='salesComposer'&&r.draft){if(!appState.orders.some(o=>o.draftId640&&o.draftId640===r.draft.id))InvoiceDraft640.restore(r.draft);}
  else if(r.action&&Object.hasOwn(routes,r.action))routes[r.action](r.id);
  else if(r.kind==='workspace650Modal')Workspace650UI.open(r.id);
  else if(modalOps[r.kind]){const [,edit,perm]=modalOps[r.kind];if(r.id)window[edit]?.(r.id);else if(can(perm))openModal(r.kind);}
  return true;
 }
 function move(delta){if(appState.isLocked||user!==String(appState.currentUser||''))return;const i=at+delta;if(i<0||i>=history.length)return;replaying=true;
  try{if(restore(history[i]))at=i;}catch(e){showToast(e.message,'warning');}finally{replaying=false;state();}}
 window.WorkspaceNavigation={move};
 document.addEventListener('input',e=>{const m=e.target.closest?.('[id^=modal],[data-nav-action]');if(m&&(modalOps[m.id]||m.dataset.navAction))m.dataset.navigationDirty='1';if(e.target.closest('#salesComposer'))schedule();});
 const observer=new MutationObserver(records=>{for(const r of records){const n=r.target;if(n.classList?.contains('hidden')&&modalOps[n.id])delete n.dataset.navigationDirty;
  if(n.matches?.('.tab-view,[id^=subtab-],#salesComposer,[data-layer701],[id^=modal]')||n===document.body){schedule();break;}}});
 observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','data-nav-pane']});
 document.addEventListener('click',schedule);document.addEventListener('change',schedule);window.addEventListener('load',schedule);
})();
