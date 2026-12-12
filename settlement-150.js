/* Derived settlements: source invoice deposit and each receipt remain recorded once. */
(()=>{'use strict';
const currentSettlement=()=>currentLedgerIndex().settlement;
window.orderPaid=o=>currentSettlement().paid.get(o.id)??Number(o.paid||0);
window.orderRemaining=o=>Math.max(0,r2(Number(o.total||0)-orderPaid(o)));
registerViewRefresh('payment-allocation', { after: paint });
function paint(){const host=gid('salePaid')?.parentElement;if(host&&!gid('settlementInfo150')){const p=document.createElement('p');p.id='settlementInfo150';p.className='text-xs mt-2';host.append(p);}const o=appState.orders.find(o=>o.id===EDIT.order),p=gid('settlementInfo150');if(p){p.textContent=o?'العربون الأصلي: '+formatCurrency(o.paid)+' • دفعات لاحقة وتسويات: '+formatCurrency(r2(orderPaid(o)-Number(o.paid||0)))+' • إجمالي المحصّل: '+formatCurrency(orderCashPaid(o))+' • المتبقي: '+formatCurrency(orderRemaining(o)):'';p.classList.toggle('hidden',!o);}}
const calc=window.calcSale;window.calcSale=function(...a){const r=calc.apply(this,a),o=appState.orders.find(x=>x.id===EDIT.order);if(o){const n=Math.max(0,r2(readSale().remaining-(orderPaid(o)-Number(o.paid||0))));if(gid('saleRemaining'))gid('saleRemaining').textContent=formatCurrency(n);if(gid('cashierRemaining148'))gid('cashierRemaining148').textContent=formatCurrency(n);}return r;};
const edit=window.editSale;window.editSale=function(...a){const r=edit.apply(this,a);paint();return r;};
const prevOpen=window.openModal;
window.openModal=function(id,...args){
 const result=prevOpen.call(this,id,...args);
 if(id==='modalTransaction'){
  const select=gid('transInvoice150');
  if(select){delete select.dataset.client;select.value='';}
  setTimeout(transactionUI,0);
 }
 return result;
};

function updatePartyDueAmountField(selectionChanged=false){
 const type=gid('transType')?.value,amount=gid('transAmount');
 const isClient=type==='collection';
 if(!amount||(!isClient&&type!=='supplier_payment')||EDIT.trans)return;
 const party=gid(isClient?'transClientSelect':'transSupplierSelect')?.value;
 if(!party)return;
 const target=isClient?gid('transInvoice150')?.value:'';
 let due=isClient?getClientBalance(party):getSupplierBalance(party);
 if(target==='__opening_balance__')due=currentSettlement().openingRemaining.get(party)||0;
 else if(target)due=Settlement150.available(appState,target);
 if(selectionChanged||!amount.value)amount.value=due>0?r2(due):'';
}
window.updatePartyDueAmountField=updatePartyDueAmountField;

function transactionUI(){
 const form=gid('formTransaction'),party=gid('transClientSelect');
 if(!form||!party)return;
 if(!gid('allocationControl150')){
  const box=document.createElement('div');box.id='allocationControl150';box.className='text-xs mt-2';
  const label=document.createElement('label');label.htmlFor='transInvoice150';label.textContent='تسجيل الدفعة على';
  const select=document.createElement('select');select.id='transInvoice150';select.className='w-full border rounded-xl p-2 mt-1 font-bold';
  const info=document.createElement('p');info.className='text-[11px] text-slate-500 mt-1.5';
  info.textContent='الدفعة العامة تخصم من رصيد العميل. لتسجيلها على فاتورة، اختر رقم الفاتورة هنا.';
  box.append(label,select,info);gid('transClientDiv').append(box);
  select.addEventListener('change',()=>{
   updatePartyDueAmountField(true);
  });
  party.addEventListener('change',()=>{fill();updatePartyDueAmountField(true);});
  gid('transSupplierSelect').addEventListener('change',()=>updatePartyDueAmountField(true));
  gid('transType').addEventListener('change',()=>setTimeout(()=>{fill();updatePartyDueAmountField(true);},0));
 }
 function fill(){
  const select=gid('transInvoice150'),id=party.value;
  const original=appState.treasury.find(t=>t.id===EDIT.trans);
  const sameCustomer=id===select.dataset.client;
  if(sameCustomer)return;
  const selected=original?.clientId===id?(original.orderId||(original.allocTarget162==='opening_balance'?'__opening_balance__':'')):'';
  const current=Settlement150.plan(appState,original?.id);
  const options=[new Option('تنزيل دفعة على حساب العميل','')];
  const opening=current.openingRemaining.get(id)||0;
  if(opening>0||selected==='__opening_balance__')options.push(new Option('رصيد بداية التعامل — المتبقي '+formatCurrency(opening),'__opening_balance__'));
  for(const order of appState.orders.filter(o=>o.clientId===id)){
   const due=Math.max(0,r2(Number(order.total)-(current.paid.get(order.id)||0)));
   if(due>0||order.id===selected)options.push(new Option('#'+order.orderNo+' — المتبقي '+formatCurrency(due),order.id));
  }
  select.replaceChildren(...options);
  select.value=options.some(o=>o.value===selected)?selected:'';
  select.dataset.client=id;
 }
 fill();
 updatePartyDueAmountField();
}
const preview=window.previewInvoice;window.previewInvoice=function(...a){const settlement=currentSettlement();const r=preview.apply(this,a),o=appState.orders.find(x=>x.id===a[0]);if(o){const methods=new Map(),add=(m,n)=>methods.set(m,r2((methods.get(m)||0)+Number(n||0)));if(o.paymentParts149?.length)o.paymentParts149.forEach(p=>add(p.method,p.amount));else if(Number(o.paid)>0)add(o.paymentMethod||'غير محدد — حركات سابقة',o.paid);for(const t of appState.treasury){const n=settlement.allocations.get(t.id)?.parts.filter(x=>x.type==='invoice'&&x.targetId===o.id).reduce((s,x)=>s+x.amount,0)||0;if(n)add(t.paymentMethod||'غير محدد — حركات سابقة',n);}const known=[...methods.values()].reduce((a,b)=>a+b,0),adjustment=r2(orderPaid(o)-known);if(adjustment>0)add('تسويات أو رصيد سابق',adjustment);const text=gid('invPaymentMethod144'),row=gid('invPaymentMethodRow144');if(text&&row){text.textContent=[...methods].map(([m,n])=>m+': '+formatCurrency(n)).join(' • ');row.classList.toggle('hidden',!methods.size);row.classList.toggle('flex',!!methods.size);}}return r;};
window.Settlement150UI={paint,transactionUI,updatePartyDueAmountField,openingRemaining:id=>currentSettlement().openingRemaining.get(id)||0,paid:o=>currentSettlement().paid.get(o.id)??Number(o.paid||0)};transactionUI();paint();
})();
