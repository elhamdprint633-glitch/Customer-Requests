/* Page scrolling stays vertical. Horizontal bars consume wheel motion only on their track. */
(()=>{
 'use strict';
 const main=document.querySelector('body > main'),sidebar=document.getElementById('sidebar');
 if(main){main.id='appMainScroll153';main.tabIndex=-1;}
 const horizontalSelector='.overflow-x-auto,.overflow-x-scroll,[data-table-scroll],.table-scroll-wrap,.table-scroll650,.statement-item-scroll,#cashierResults148,#workspace650Quick,#saleLines';
 const tableOf=element=>element?.closest?.(horizontalSelector);
 const canScrollY=(element,delta)=>!!element&&element.scrollHeight-element.clientHeight>2&&
  (delta<0?element.scrollTop>1:element.scrollTop<element.scrollHeight-element.clientHeight-1);
 function horizontalScroller(target){
  for(let el=target;el&&el!==document.body;el=el.parentElement){
   if(el.scrollWidth-el.clientWidth>1&&['auto','scroll'].includes(getComputedStyle(el).overflowX))return el;
  }
  return null;
 }
 function overTrack(scroller,event){
  const box=scroller.getBoundingClientRect(),style=getComputedStyle(scroller);
  const bottom=box.bottom-(parseFloat(style.borderBottomWidth)||0);
  const top=box.top+scroller.clientTop+scroller.clientHeight;
  const left=box.left+scroller.clientLeft;
  return bottom-top>=3&&event.clientY>=top&&event.clientY<bottom&&event.clientX>=left&&event.clientX<left+scroller.clientWidth;
 }
 function directionalRange(el){
  const range=el.scrollWidth-el.clientWidth;
  return getComputedStyle(el).direction==='rtl'?[-range,0]:[0,range];
 }
 function canMove(el,delta){
  if(!el||el.scrollWidth-el.clientWidth<=1||!delta)return false;
  const [left,right]=directionalRange(el);
  return delta<0?el.scrollLeft>left+0.5:el.scrollLeft<right-0.5;
 }
 function moveAcross(el,event){
  const rtl=getComputedStyle(el).direction==='rtl';
  const unit=event.deltaMode===1?18:event.deltaMode===2?el.clientWidth:1;
  const delta=event.deltaY*unit*(rtl?-1:1);
  if(!canMove(el,delta))return;
  const before=el.scrollLeft;
  el.scrollLeft+=delta;
  if(el.scrollLeft!==before)event.preventDefault();
 }
 window.addEventListener('wheel',event=>{
  if(event.defaultPrevented||event.ctrlKey||event.metaKey||!event.cancelable)return;
  const target=event.target instanceof Element?event.target:null;
  if(!target||!event.deltaY||Math.abs(event.deltaX)>=Math.abs(event.deltaY))return;
  const scroller=horizontalScroller(target);
  if(scroller&&(event.shiftKey||scroller.matches('#cashierResults148,#workspace650Quick')||overTrack(scroller,event))){
   moveAcross(scroller,event);
   return;
  }
  if(!sidebar?.contains(target))return;
  const nav=sidebar.querySelector('#sidebarNavScroll, nav');
  if((sidebar.dataset.pinMode==='both'||!sidebar.dataset.pinMode)&&canScrollY(nav,event.deltaY)){
   if(!nav.contains(target)){nav.scrollTop+=event.deltaY;event.preventDefault();}
   return;
  }
  if(main&&!canScrollY(sidebar,event.deltaY)&&canScrollY(main,event.deltaY)){
   main.scrollTop+=event.deltaY;event.preventDefault();
  }
 },{capture:true,passive:false});
 window.ScrollFix153={viewport:()=>main,sidebar:()=>sidebar,tableOf,canMove,canScrollY};
})();
