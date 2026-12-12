'use strict';

const safe=text=>String(text??'').replace(/[<>]/g,c=>c==='<'?'‹':'›');

function appendDraft(state, order, id, user, client, item) {
  const quotes=state.quotes||(state.quotes=[]);
  const existing=quotes.find(q=>q.id===id);
  if(existing)return existing;
  const no=String(quotes.reduce((max,q)=>Math.max(max,Number(q.no)||0),1000)+1);
  const now=new Date();
  const selected=Array.isArray(item)?item:[item];
  const orderLines=order.lines||[order];
  const total=(order.quote?.total||orderLines.reduce((sum,line)=>sum+(line.quote?.total||0),0))/100;
  const lines=orderLines.map((line,index)=>{
    const stock=selected[index];
    const product=stock?.name||line.categoryName||line.spec;
    const details=line.details?.length
      ? line.details.map(({label,value})=>safe(label)+': '+safe(value)).join(' · ')
      : safe(line.spec);
    const amount=(line.quote?.total||0)/100;
    return {desc:product,qty:line.qty,price:amount/line.qty,amount,kind:stock?'stock':'service',
      unitPricePrecise10:true,notes:[details,safe(order.notes)].filter(Boolean).join(' — '),...(stock?{itemId:stock.id}:{})};
  });
  if(!order.lines&&!order.category&&order.quote?.setup){
    lines[0].price=order.quote.unit/100;lines[0].amount=order.quote.unit*order.qty/100;
    lines.push({desc:'تجهيز الشبلونة',qty:1,price:order.quote.setup/100,amount:order.quote.setup/100,kind:'service',notes:''});
  }
  const product=lines.length>1 ? lines[0].desc+' (+'+(lines.length-1)+')' : lines[0].desc;
  const draft={
    id,no,orderNo:'Q'+no,isQuote:true,status:'مسودة',
    date:[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-'),
    time:now.toTimeString().slice(0,5),clientId:client?.id||'',clientName:client?.name||safe(order.name),
    specs:['طلب عملاء رقم '+(order.portalCloud?.id||order.id),safe(order.name),order.phone,
      order.address?'العنوان: '+safe(order.address):'',order.deliveryMode==='delivery'?'دليفري':''
    ].filter(Boolean).join(' · '),
    jobType:product,quantity:order.qty,lines,subtotal:total,discount:0,invDiscount:0,lineDiscount:0,
    discountType:'amt',discountValue:0,total,paid:0,remaining:total,deliveryDate:order.deliveryDate||'',validUntil:order.deliveryDate||'',
    user:user||'',portalAwaitingPrice:!order.quote,
    ...(order.lines&&!order.quote?{portalUnpricedLines:order.lines.flatMap((line,index)=>line.quote?[]:[index])}:{})
  };
  quotes.push(draft);
  return draft;
}

function phoneKey(value) {
  return String(value||'').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776))
    .replace(/[^0-9]/g,'').replace(/^(?:00)?20(1\d{9})$/,'0$1');
}

function addClient(state, id, form) {
  const clients=state.clients||(state.clients=[]);
  const existing=clients.find(c=>c.id===id);
  if(existing)return existing;
  const name=safe(form.name).trim(), phone=safe(form.phone).trim(), address=safe(form.address).trim();
  if(!name||name.length>80||address.length>350||!/^\d{8,15}$/.test(phoneKey(phone)))throw Error('راجع اسم العميل ورقم الواتساب والعنوان.');
  const client={id,name,phone,address,initialBalance:0};
  clients.push(client);
  return client;
}
module.exports={appendDraft,phoneKey,addClient};
