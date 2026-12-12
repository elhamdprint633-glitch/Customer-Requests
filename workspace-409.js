(()=>{'use strict';const $=id=>document.getElementById(id);
 let anchor=null,recordId='';
 const menu=document.createElement('div');
 menu.id='orderStatusMenu409';menu.className='status-menu409';menu.setAttribute('popover','manual');
 menu.setAttribute('role','menu');menu.setAttribute('aria-label','اختيار مرحلة التشغيل');
 document.body.append(menu);
 const permitted=()=>!appState.isLocked&&(can('inv_status')||can('ops_manage'));
 function stageButton(order,badge){
  if(!permitted())return badge;
  const button=document.createElement('button');
  button.type='button';button.className='work-stage-trigger';button.dataset.workStage=String(order.id);
  button.setAttribute('aria-label','تغيير مرحلة التشغيل');button.setAttribute('aria-haspopup','menu');
  button.setAttribute('aria-controls',menu.id);button.setAttribute('aria-expanded','false');
  const arrow=document.createElement('i');arrow.className='fa-solid fa-chevron-down';arrow.setAttribute('aria-hidden','true');
  button.append(badge,arrow);return button;
 }
 function close(restoreFocus=false){
  const previous=anchor;
  anchor=null;recordId='';
  if(menu.matches(':popover-open'))menu.hidePopover();
  previous?.setAttribute('aria-expanded','false');
  if(restoreFocus&&previous?.isConnected)previous.focus({preventScroll:true});
 }
 function position(){
  if(!anchor?.isConnected||!anchor.getClientRects().length)return close();
  const box=anchor.getBoundingClientRect(),width=Math.min(innerWidth-16,Math.max(184,box.width));
  if(box.bottom<0||box.top>innerHeight)return close();
  const below=innerHeight-box.bottom-12,above=box.top-12,useAbove=below<menu.scrollHeight&&above>below;
  menu.style.width=width+'px';menu.style.maxHeight=Math.max(40,useAbove?above:below)+'px';
  menu.style.left=Math.max(8,Math.min(box.right-width,innerWidth-width-8))+'px';
  menu.style.top=(useAbove?Math.max(8,box.top-menu.offsetHeight-4):box.bottom+4)+'px';
 }
 function choose(stage){
  if(!permitted())return close();
  const index=appState.orders.findIndex(order=>String(order.id)===recordId);
  const order=appState.orders[index];
  if(!order||(order.ops149?.stage||order.status)===stage)return close(true);
  // Validate before replacing the order. saveState rolls back a failed commit.
  try{
   const next=Workflow650.move(appState,order,stage,getCurrentUser(),'تغيير المرحلة من الجدول');
   close(true);
   appState.orders[index]=next;
   saveState();
   showToast('تم تغيير مرحلة التشغيل إلى '+stage,'success');
  }catch(error){showToast(error.message,'warning');}
 }
 function show(control,id){
  if(!permitted())return;
  if(anchor===control)return close(true);
  const order=appState.orders.find(order=>String(order.id)===String(id));
  if(!order)return;
  close();anchor=control;recordId=String(id);
  const current=order.ops149?.stage||(Operations149.stages.includes(order.status)?order.status:'انتظار التصميم');
  const options=Operations149.stages.map(stage=>{
   const button=document.createElement('button');
   button.type='button';button.textContent=stage;button.setAttribute('role','menuitemradio');
   button.setAttribute('aria-checked',String(current===stage));
   button.addEventListener('click',()=>choose(stage));return button;
  });
  menu.replaceChildren(...options);
  control.setAttribute('aria-expanded','true');
  menu.showPopover();position();
  (options.find(button=>button.getAttribute('aria-checked')==='true')||options[0])?.focus({preventScroll:true});
 }
 function target(node){
  const button=node.closest?.('button[data-work-stage],button[onclick*="toggleOrderStatus"]');
  if(!button)return null;
  const id=button.dataset.workStage||button.closest('tr[data-record-type="order"]')?.dataset.recordId;
  return id?{button,id}:null;
 }
 document.addEventListener('click',event=>{
  if(menu.contains(event.target))return;
  const found=target(event.target);
  if(!found){close();return;}
  event.preventDefault();event.stopImmediatePropagation();show(found.button,found.id);
 },true);
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&anchor){
   event.preventDefault();event.stopImmediatePropagation();close(true);return;
  }
  if(event.key==='ArrowDown'&&!anchor){
   const found=target(event.target);if(found){event.preventDefault();show(found.button,found.id);}
  }
 },true);
 menu.addEventListener('keydown',event=>{
  const buttons=[...menu.querySelectorAll('button')],index=buttons.indexOf(document.activeElement);
  if(event.key==='Tab'){close(true);return;}
  const movement={ArrowDown:1,ArrowUp:-1,Home:0,End:buttons.length-1};
  if(!Object.hasOwn(movement,event.key))return;
  event.preventDefault();
  const next=event.key==='Home'||event.key==='End'?movement[event.key]:(index+movement[event.key]+buttons.length)%buttons.length;
  buttons[next]?.focus();
 });
 addEventListener('resize',()=>{if(anchor)position();});
 addEventListener('scroll',event=>{if(anchor&&!menu.contains(event.target))position();},true);
 const lockBefore=LockGuard404.lock;LockGuard404.lock=function(...args){close();return lockBefore(...args);};
 window.normalizeHeaderClockPosition163?.();const applyClockBefore=window.applyClock;window.applyClock=function(...args){const r=applyClockBefore(...args);$('hdrClock')?.classList.toggle('clock-hidden409',!dtCfg().showClock);return r;};applyClock();
 registerViewRefresh('workspace-panels', { before: close });
 window.Workspace409={stageButton,dismissMenu(){if(!anchor)return false;close(true);return true;}};
})();
