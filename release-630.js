(()=>{'use strict';const $=id=>document.getElementById(id);let queued=false;
function position(){
 const root=$('salesComposer'),main=document.querySelector('body>main');
 if(!root||!main||!document.body.classList.contains('composer610-open'))return;
 const area=main.getBoundingClientRect(),head=main.querySelector(':scope>header'),bar=$('workspace650Quick');
 const bottom=node=>node&&!node.hidden&&node.getClientRects().length?node.getBoundingClientRect().bottom:0;
 const top=Math.max(8,Math.ceil(Math.max(bottom(head),bottom(bar)))+8);
 for(const [name,value] of [['--composer-top650',top],['--composer-left630',Math.max(8,area.left+8)],['--composer-right630',Math.max(8,innerWidth-area.right+8)]]){
  const px=value+'px';if(root.style.getPropertyValue(name)!==px)root.style.setProperty(name,px);
 }
}
window.positionComposer630=position;
function extraPrivacy(){if(typeof appState==='undefined'||!window.__stateReady)return;for(const node of document.querySelectorAll('.privacy630-mask'))node.classList.remove('privacy630-mask','priv-mask');for(const table of document.querySelectorAll('table')){if(table.closest('#printArea,#printClone408,#documentRoot408'))continue;applyTableView(table);}const hidden=group=>!appState.isLocked&&privHidden(group),mark=(node,group)=>{if(node&&hidden(group))node.classList.add('priv-mask','privacy630-mask');};
 mark($('cashierTotal148'),'sales');mark($('cashierRemaining148'),'salesRemaining');for(const n of document.querySelectorAll('#cashierQuick148 button small,#cashierResults148 button small'))mark(n,'colItemSellPrice');
 const sheet=$('stmtSheet'),group=STMT?.type==='supplier'?'suppliersDue':'clientsDue';if(sheet){mark($('statementBalance610')?.querySelector('strong'),group);for(const n of sheet.querySelectorAll('.stmt-bal-amt'))mark(n,group);for(const kpi of sheet.querySelectorAll('.stmt-kpi'))if(PrivacyColumns630.groups('statementMovements',kpi.firstElementChild?.textContent).length)mark(kpi.lastElementChild,group);}
}
function queue(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;position();extraPrivacy();});}
registerViewRefresh('composer-position', { after: queue });
registerTabChange('composer-position', { after: queue });
for(const name of ['applyCostMask','calcSale']){const previous=window[name];if(typeof previous==='function')window[name]=function(...args){const result=previous(...args);queue();return result;};}
const head=$('salesComposer')?.firstElementChild;if(head&&!$('composerMenu630')){const b=document.createElement('button');b.id='composerMenu630';b.type='button';b.className='ws405-button';b.innerHTML='<i class="fa-solid fa-bars" aria-hidden="true"></i> القائمة';b.title='فتح أو طي القائمة الجانبية';b.onclick=()=>{if(innerWidth<768)$('mobileMenuBtn')?.click();else toggleSidebar();position();};head.insertBefore(b,head.lastElementChild);}
const resize=new ResizeObserver(position);for(const n of [document.querySelector('body>main'),$('sidebar')])if(n)resize.observe(n);new MutationObserver(position).observe(document.body,{attributes:true,attributeFilter:['class']});
new MutationObserver(records=>{if(records.some(r=>r.target.closest?.('table,#stmtSheet,#cashierQuick148,#cashierResults148')||[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches?.('table,.tab-view')||n.querySelector?.('table')))))queue();}).observe(document.body,{childList:true,subtree:true});window.addEventListener('resize',position);queue();
})();
