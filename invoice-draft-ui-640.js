(()=>{ 'use strict';
const $=id=>document.getElementById(id),fields=['orderClientSelect','saleDate','saleDelivery','saleStatus','saleNotes','saleDiscType','saleDiscount','salePaid','salePaymentMethod144','orderDeductItemSelect','orderDeductQty'],classes=['sl-picker','sl-desc','sl-kind','sl-desc-manual','sl-qty','sl-price','sl-disc','sl-dtype','sl-notes'];
let draftId='',dirty=false,restoring=false,timer=null,user='',pending=null,sourceAtOpen=null,sourceQuoteAtOpen=null,owner='',dirtySince=0,openSnapshot='';
const clone=x=>JSON.parse(JSON.stringify(x));
function active(){const c=$('salesComposer');return c&&!c.classList.contains('hidden')&&!c.closest('.tab-view')?.classList.contains('hidden')&&!appState.isLocked;}
function snapshotKey(data){return JSON.stringify({orderId:data.orderId||'',quoteId:data.quoteId||'',values:data.values||{},lines:data.lines||[],payments:data.payments||null,evidence:data.evidence||[]});}
function isFilledLine(line){
 const v=line?.values||{};
 const picker=String(v['sl-picker']||'').trim();
 const desc=String(v['sl-desc']||'').trim();
 const manual=String(v['sl-desc-manual']||'').trim();
 const notes=String(v['sl-notes']||'').trim();
 const price=Number(v['sl-price']);
 return Boolean((picker&&picker!=='__manual__')||desc||manual||notes||(Number.isFinite(price)&&price>0));
}
function countFilledLines(data){return Array.isArray(data?.lines)?data.lines.filter(isFilledLine).length:0;}
function isRecoverable(data,clients=typeof appState!=='undefined'?appState.clients:null){
 if(!data||typeof data!=='object')return false;
 const values=data.values||{};
 const clientVal=String(values.orderClientSelect||'').trim();
 const hasRealClient=Boolean(clientVal&&clientVal!=='__cash__'&&(!Array.isArray(clients)||clients.some(c=>String(c?.id)===clientVal)));
 const filled=countFilledLines(data);
 const hasExtra=Boolean(String(values.saleNotes||'').trim()||(Array.isArray(data.evidence)&&data.evidence.length>0));
 if(data.orderId||data.quoteId)return Boolean(hasRealClient||filled>0||hasExtra);
 if(hasRealClient)return true;
 if(clientVal==='__cash__')return Boolean(filled>0||hasExtra);
 return false;
}
function capture(){return {id:draftId,orderId:EDIT.order||'',quoteId:typeof QUOTE_SRC==='undefined'?'':QUOTE_SRC||'',sourceAtOpen,sourceQuoteAtOpen,values:Object.fromEntries(fields.map(k=>[k,$(k)?.value??''])),lines:[...$('saleLines').querySelectorAll('.sale-line')].map(row=>({values:Object.fromEntries(classes.map(k=>[k,row.querySelector('.'+k)?.value??''])),dataset:Object.fromEntries(['itemId','serviceCatalogId','selectedName','autoPrice','spec149','tier149'].filter(k=>row.dataset[k]!==undefined).map(k=>[k,row.dataset[k]]))})),payments:Operations149UI.draftPayments640?.()||null,evidence:window.EvidenceDraft640?.get()||[]};}
function status(text){let p=$('invoiceDraftStatus640');if(!p){p=document.createElement('span');p.id='invoiceDraftStatus640';p.className='invoice640-draft';$('salesComposer')?.firstElementChild.append(p);}p.textContent=text;}
function clearPending(){if(pending?.id){try{api?.invoiceDraft640Clear?.(pending.id);}catch{}pending=null;}}
function flush(){
 clearTimeout(timer);
 if(restoring||owner!==String(appState.currentUser)||!active()||!api?.invoiceDraft640Save)return;
 const data=capture();
 const unchanged=openSnapshot&&snapshotKey(data)===openSnapshot;
 if(!dirty||unchanged||!isRecoverable(data)){
  clearPending();dirty=false;dirtySince=0;
  if(!isRecoverable(data))status('مسودة الطوارئ تبدأ بعد اختيار عميل حقيقي');
  return;
 }
 try{
  const r=api.invoiceDraft640Save(data);
  if(r?.ok){pending=data;dirtySince=0;status('مسودة الطوارئ محفوظة '+new Date(r.savedAt).toLocaleTimeString('ar-EG'));}
 }catch(e){dirtySince=Date.now();status('تعذر حفظ مسودة الطوارئ — '+e.message);}
}
function changed(e){
 if(restoring||!active())return;
 if(e?.target?.classList?.contains?.('choice404-input'))return;
 const data=capture();
 const unchanged=openSnapshot&&snapshotKey(data)===openSnapshot;
 if(unchanged||!isRecoverable(data)){
  clearTimeout(timer);dirty=false;dirtySince=0;clearPending();
  status('مسودة الطوارئ تبدأ بعد اختيار عميل حقيقي');
  return;
 }
 if(!draftId)draftId=crypto.randomUUID();
 dirty=true;if(!dirtySince)dirtySince=Date.now();status('جارٍ حفظ مسودة الطوارئ…');clearTimeout(timer);timer=setTimeout(flush,Math.max(0,Math.min(300,1200-(Date.now()-dirtySince))));
}
function fresh(){
 dirtySince=0;owner=String(appState.currentUser);draftId=crypto.randomUUID();dirty=false;
 sourceAtOpen=EDIT.order?SalesReturns640.source(appState.orders.find(o=>o.id===EDIT.order)):null;
 const q=typeof QUOTE_SRC!=='undefined'?(appState.quotes||[]).find(q=>q.id===QUOTE_SRC):null;
 sourceQuoteAtOpen=q?clone(q):null;
 openSnapshot=snapshotKey(capture());
 status('مسودة الطوارئ تبدأ بعد اختيار عميل حقيقي');
}
function discard(){clearPending();draftId='';dirty=false;status('');}
function restore(data){restoring=true;try{if(data.orderId){const o=appState.orders.find(o=>o.id===data.orderId);if(!o||JSON.stringify(SalesReturns640.source(o))!==JSON.stringify(data.sourceAtOpen))throw Error('الفاتورة الأصلية تغيرت منذ حفظ المسودة؛ احتفظ بالمسودة وراجع الأصل قبل استعادتها');editSale(data.orderId);}else if(data.quoteId){const q=(appState.quotes||[]).find(q=>q.id===data.quoteId);if(!q||JSON.stringify(q)!==JSON.stringify(data.sourceQuoteAtOpen))throw Error('عرض السعر الأصلي تغير منذ حفظ المسودة؛ راجع الأصل أولًا');editQuote(data.quoteId);}else newSale();
if(data.values.orderClientSelect&&!['__cash__',''].includes(data.values.orderClientSelect)&&![...$('orderClientSelect').options].some(o=>o.value===data.values.orderClientSelect))throw Error('الجهة المحفوظة في المسودة غير متاحة؛ راجع بيانات العميل');for(const k of fields)if($(k)&&data.values[k]!==undefined)$(k).value=data.values[k];$('saleLines').replaceChildren();for(const l of data.lines){const r=addSaleLine(false);for(const k of classes)if(r.querySelector('.'+k))r.querySelector('.'+k).value=l.values[k]??'';Object.assign(r.dataset,l.dataset);r.querySelector('.sl-desc-manual').classList.toggle('hidden',l.values['sl-picker']!=='__manual__');}if(!data.lines.length)addSaleLine(false);Operations149UI.restorePayments640?.(data.payments);window.EvidenceDraft640?.set(data.evidence||[]);draftId=data.id;pending=data;sourceAtOpen=data.sourceAtOpen;sourceQuoteAtOpen=data.sourceQuoteAtOpen;owner=String(appState.currentUser);openSnapshot='';dirty=true;calcSale();window.SearchChoices404?.refresh();window.Invoice640?.refresh();status('تمت استعادة المسودة — لم تُسجّل فاتورة');$('draftRestore640')?.remove();}catch(e){showToast(e.message,'danger');}finally{restoring=false;}}
function offer(){if(!api?.invoiceDraft640Get||appState.isLocked||!window.__stateReady||$('draftRestore640'))return;const uid=String(appState.currentUser||'');if(uid===user)return;if(owner&&owner!==uid){dirty=false;draftId='';closeComposer();}owner=uid;user=uid;try{const data=api.invoiceDraft640Get();pending=data;if(!data)return;if(!isRecoverable(data)){clearPending();return;}const m=document.createElement('div');m.id='draftRestore640';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');const section=document.createElement('section'),h=document.createElement('h3');h.textContent='استعادة فاتورة غير محفوظة';const p=document.createElement('p');const clientVal=String(data.values?.orderClientSelect||'');const clientObj=(appState.clients||[]).find(c=>String(c.id)===clientVal);const clientLabel=clientObj?`للعميل «${clientObj.name}»`:clientVal==='__cash__'?'لعميل نقدي':'';const filled=countFilledLines(data);const linesLabel=filled>0?`وعدد بنوده ${filled}`:'دون بنود مكتملة بعد';p.textContent='يوجد ما كنت تكتبه '+(clientLabel?clientLabel+' ':'')+'بتاريخ '+new Date(data.savedAt).toLocaleString('ar-EG')+'، '+linesLabel+'. الاستعادة لا تؤثر على الحسابات أو المخزون حتى تحفظ الفاتورة.';for(const [label,fn]of [['استعادة المسودة',()=>restore(data)],['تجاهل هذه المسودة',()=>{discard();m.remove();}]]){const b=document.createElement('button');b.type='button';b.id=label==='استعادة المسودة'?'restoreInvoiceDraft640':'discardInvoiceDraft640';b.textContent=label;b.onclick=fn;section.append(b);}section.prepend(h,p);m.append(section);document.body.append(m);}catch(e){showToast('تعذر قراءة مسودة الطوارئ: '+e.message,'warning');}}
for(const name of ['newSale','editSale','editQuote','loadDocToComposer']){const old=window[name];if(typeof old==='function')window[name]=function(...a){if(!restoring)flush();const result=old.apply(this,a);if(!restoring)fresh();return result;};}
const oldClose=window.closeComposer;window.closeComposer=function(...a){flush();return oldClose.apply(this,a);};const oldSave=window.saveSale;window.saveSale=function(...a){const id=draftId;flush();const r=oldSave.apply(this,a);if(id&&[...appState.orders,...(appState.quotes||[])].some(o=>o.draftId640===id)){try{api?.invoiceDraft640Clear?.(id);}catch{}pending=null;dirty=false;draftId='';status('');}return r;};
for(const name of ['pickInvoiceEvidence157','removeInvoiceEvidence157','clearInvoiceEvidence157']){const old=window[name];if(typeof old==='function')window[name]=async function(...a){const r=await old.apply(this,a);changed();return r;};}
$('formSale')?.addEventListener('input',changed);$('formSale')?.addEventListener('change',changed);document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});addEventListener('beforeunload',flush);
const oldLock=window.lockSystem;if(typeof oldLock==='function')window.lockSystem=function(...a){flush();user='';return oldLock.apply(this,a);};const oldUnlock=window.unlockSystem;window.unlockSystem=async function(...a){const r=await oldUnlock.apply(this,a);setTimeout(offer,150);return r;};setTimeout(offer,400);
window.InvoiceDraft640={resetSession640:()=>{flush();user='';},id:()=>draftId,changed,flush,restore,offer,capture,discard,isRecoverable,countFilledLines,protectsFile:name=>(pending?.evidence||[]).some(x=>x.file===name)};
})();
