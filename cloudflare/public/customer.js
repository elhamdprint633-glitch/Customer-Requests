'use strict';
const $=id=>document.getElementById(id);
function displayText(value){return String(value).replace(/[0-9٠-٩۰-۹]+(?:[.,٫][0-9٠-٩۰-۹]+)?\s*[×✕xX*]\s*[0-9٠-٩۰-۹]+(?:[.,٫][0-9٠-٩۰-۹]+)?/g,v=>'\u2066'+v+'\u2069');}
function el(tag,value){const n=document.createElement(tag);if(value!=null)n.textContent=displayText(value);return n;}
const money=c=>(c/100).toLocaleString('ar-EG',{minimumFractionDigits:2,maximumFractionDigits:2})+' ج.م';
const dateLocale=new Intl.DateTimeFormat('ar-EG',{timeZone:'Africa/Cairo',weekday:'long',day:'numeric',month:'long',year:'numeric'});
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function random(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');}
function setToken(token){try{sessionStorage.setItem('alhamd-attempt',token);}catch{}return token;}
function getToken(){try{return sessionStorage.getItem('alhamd-attempt')||setToken(random());}catch{return random();}}
function restoreCart(){
 try{const stored=JSON.parse(sessionStorage.getItem('alhamd-cart')||'[]');if(Array.isArray(stored))return stored.slice(0,20);}catch{}
 return [];
}
let token=getToken(),catalog,category,current,posting=false,adding=false,canAdd=false,cartReady=false,cart=restoreCart(),cartQuote=null,editing=null;
let collection=null,selectedSection=null,pendingEdit=null;
let clock,previewVersion=0,cartVersion=0;
const controls=new Map();
const tracking=()=>/^[a-f0-9]{64}$/.test(location.hash.slice(1))?location.hash.slice(1):null;
function keepCart(){try{sessionStorage.setItem('alhamd-cart',JSON.stringify(cart));}catch{}}
async function api(url,body){
 const response=await fetch('/api/'+url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data)throw Object.assign(Error(data?.error||'تعذّر الاتصال بالمطبعة.'),{status:response.status});
 return data;
}
function brand(data){$('shop').textContent=data.shop;$('logo').src=data.logo||'/logo.png';$('welcome').textContent=data.welcome||'أهلًا بيك في '+data.shop;document.title='طلبات '+data.shop;}
function row(target,label,value){const n=el('div');n.className='line';n.append(el('span',label),el('strong',value));target.append(n);}
function button(label,action){
 const b=el('button',label);b.type='button';b.className='alt';b.onclick=action;return b;
}
function lineInput(){
 const selection=selectedSection?{size:selectedSection.value}:{};
 for(const [id,ctrl] of controls)if(id!=='quantity')selection[id]=ctrl.value;
 return {category:category.id,qty:Number(controls.get('quantity')?.value||category.defaultQuantity),selection,
  inkNames:[...$('inkFields').querySelectorAll('input')].map(n=>n.value)};
}
function renderInk(previous=[...$('inkFields').querySelectorAll('input')].map(n=>n.value)){
 $('inkFields').replaceChildren();
 const def=category.fields.find(f=>f.type==='inksText');
 if(!def)return;
 const count=Number(controls.get('inks')?.value||1);
 for(let i=0;i<count;i++){
  const label=el('label',def.label+' '+(i+1)),input=el('input');input.required=true;input.maxLength=80;input.value=previous[i]||'';label.append(input);$('inkFields').append(label);
 }
}
function resetItem(){
 clearTimeout(clock);previewVersion++;editing=null;category=null;selectedSection=null;canAdd=false;
 $('itemForm').hidden=true;$('cancelEdit').hidden=true;
}
function updateQuote(){
 clearTimeout(clock);const nonce=++previewVersion;
 const q=lineInput(),box=$('pricing');canAdd=false;$('addItem').disabled=true;
 if(!q.qty||Object.values(q.selection).some(v=>!v)){box.textContent='كمّل الاختيارات علشان يظهر سعر البند.';return;}
 box.textContent='جارٍ حساب السعر…';
 clock=setTimeout(async()=>{
  try{
   const p=await api('quote',{...q,revision:catalog.revision});if(nonce!==previewVersion)return;
   box.textContent=p.total===null?'هذا البند يحتاج عرض سعر من المطبعة.':'سعر البند '+money(p.total);
   canAdd=true;$('addItem').disabled=adding;
  }catch(e){if(nonce===previewVersion)box.textContent=e.message;}
 },150);
}
function sectionsFor(item){
 return item.sections||item.fields.find(field=>field.id==='size')?.options.map(value=>({value}))||[];
}
function labelDirection(value){
 return /^[\d٠-٩۰-۹.,٫\s]+[×✕xX*][\d٠-٩۰-۹.,٫\s]+$/.test(value)?'ltr':'auto';
}
function tile(label,picture,action){
 const control=button('',action);
 control.className='portal-tile';
 const media=el('span');media.className='tile-media';
 if(picture){
  const img=el('img');img.alt='';img.loading='lazy';img.decoding='async';img.src=picture;
  img.onerror=()=>{img.remove();media.classList.remove('has-image');};
  media.classList.add('has-image');media.append(img);
 }else{const initial=el('span',Array.from(label.trim())[0]||'');initial.setAttribute('aria-hidden','true');media.append(initial);}
 const footer=el('span');footer.className='tile-label';
 const arrow=el('span','‹');arrow.setAttribute('aria-hidden','true');
 const title=el('strong',label);title.dir=labelDirection(label);
 footer.append(title,arrow);control.append(media,footer);
 return control;
}
function categoryTrail(item){
 const result=[],seen=new Set();
 while(item&&!seen.has(item.id)){seen.add(item.id);result.unshift(item);item=catalog.categories.find(c=>c.id===item.parentId);}
 return result;
}
function breadcrumbs(item){
 const nav=$('catalogBreadcrumbs');nav.replaceChildren(button('كل التصنيفات',()=>{if(!adding&&!posting)showCategories();}));
 for(const c of categoryTrail(item))nav.append(button(c.name,()=>{if(!adding&&!posting)openCategory(c);}));
 nav.hidden=!item;
}
function showCategories(parentId=''){
 resetItem();collection=null;pendingEdit=null;
 $('services').hidden=false;$('sectionPicker').hidden=true;$('browsePath').hidden=true;
 const parent=catalog?.categories.find(c=>c.id===parentId);breadcrumbs(parent);
 $('service-title').textContent=parent?'اختار من '+categoryTrail(parent).map(c=>c.name).join(' / '):'اختار التصنيف';
 const cards=(catalog?.categories||[]).filter(c=>(c.parentId||'')===parentId);
 $('categories').replaceChildren(...cards.map(item=>tile(item.name,item.image,()=>{if(!adding&&!posting)openCategory(item);})));
 $('catalogMessage').textContent=cards.length?'':'لا توجد خدمات منشورة هنا حاليًا.';
}
function showSections(item,line=null,index=null){
 resetItem();collection=item;pendingEdit=line?{line,index}:null;
 $('services').hidden=true;$('browsePath').hidden=true;$('backToSections').hidden=true;
 $('sectionPicker').hidden=false;$('sectionTitle').textContent='اختار المقاس أو القسم · '+item.name;
 $('sectionCards').replaceChildren(...sectionsFor(item).map(section=>tile(section.value,section.image,()=>{
  if(!adding&&!posting)choose(item,pendingEdit?.line,pendingEdit?.index,section);
 })));
}
function openCategory(item,line=null,index=null){
 if(item.kind==='group'){showCategories(item.id);return;}
 breadcrumbs(item);const sections=sectionsFor(item);
 if(!sections.length){choose(item,line,index);return;}
 const previous=line&&sections.find(section=>section.value===line.selection?.size);
 if(previous)choose(item,line,index,previous);else showSections(item,line,index);
}
function choose(item,line=null,index=null,section=null){
 category=item;collection=item;selectedSection=section;editing=index;pendingEdit=null;
 $('services').hidden=true;$('sectionPicker').hidden=true;$('browsePath').hidden=!sectionsFor(item).length;$('backToCategories').hidden=true;
 $('backToSections').hidden=!sectionsFor(item).length;breadcrumbs(item);
 $('selectionPath').textContent=displayText(categoryTrail(item).map(c=>c.name).join(' / '));
 controls.clear();$('fields').replaceChildren();$('inkFields').replaceChildren();
 $('addItem').textContent=editing===null?'إضافة إلى السلة':'حفظ تعديل البند';$('cancelEdit').hidden=editing===null;
 $('serviceName').textContent=item.name;$('serviceName').dir=labelDirection(item.name);
 const chosen=$('chosenSection');chosen.hidden=!section;chosen.textContent=section?.value||'';chosen.dir=labelDirection(chosen.textContent);
 const image=$('chosenImage'),picture=section?.image||item.image;
 image.hidden=!picture;
 if(picture){image.src=picture;image.onerror=()=>image.hidden=true;}else image.removeAttribute('src');
 for(const f of item.fields){
  if(f.type==='inksText'||(section&&f.id==='size'))continue;
  const numeric=(section?.quantityEntry==='number'||item.quantityEntry==='number')&&f.type==='quantity';
  const label=el('label',f.label),select=el(numeric?'input':'select');
  select.required=true;select.dataset.field=f.id;
  const v=f.type==='quantity'?String(line?.qty??''):line?.selection?.[f.id];
  if(numeric){select.type='number';select.min='1';select.max='1000000';select.step='1';select.inputMode='numeric';select.value=v||'';select.oninput=updateQuote;}
  else{
   select.add(new Option('اختر '+f.label,''));f.options.forEach(op=>select.add(new Option(op,op)));
   if(f.options.includes(v))select.value=v;else if(f.options.length===1)select.value=f.options[0];else if(f.id==='inks'&&f.options.includes('1'))select.value='1';else if(f.id==='sides'){const one=f.options.find(op=>/واحد|فردي|^1$|^١$/.test(op));if(one)select.value=one;}
  }
  select.onchange=()=>{if(f.type==='inks')renderInk();updateQuote();};
  label.append(select);$('fields').append(label);controls.set(f.id,select);
 }
 $('itemForm').hidden=false;renderInk(line?.inkNames||[]);updateQuote();$('serviceName').focus({preventScroll:true});
}
$('backToCategories').onclick=()=>{if(!adding&&!posting)showCategories();};
$('backToSections').onclick=()=>{if(collection&&!adding&&!posting)showSections(collection,editing===null?null:cart[editing],editing);};
async function loadCatalog(){
 catalog=await api('catalog');brand(catalog);showCategories();
}
function renderCart(){
 const list=$('cartLines'),total=$('cartTotal');list.replaceChildren();total.replaceChildren();$('form').hidden=!cart.length;
 $('cartCount').textContent=cart.length?'('+cart.length+')':'';$('submit').disabled=posting||!cartReady;
 if(!cart.length){list.append(el('p','السلة فاضية. اختَر خدمة وأضف أول بند.'));return;}
 cart.forEach((line,index)=>{
  const item=el('article'),price=cartQuote?.lines[index];
  item.className='basket-item';
  row(item,(price?.categoryName||catalog.categories.find(c=>c.id===line.category)?.name||'خدمة غير متاحة')+' × '+line.qty,
      !price?'':price.total===null?'عرض سعر':money(price.total));
  if(price?.spec){const summary=el('small',price.spec);item.append(summary);}
  const actions=el('div');actions.className='actions';
  actions.append(button('تعديل',()=>{
   if(posting||adding)return;
   const def=catalog.categories.find(c=>c.id===line.category);
   if(!def){$('msg').textContent='الخدمة دي اتوقفت. احذف البند علشان تكمل الطلب.';return;}
   openCategory(def,line,index);(category?$('itemForm'):$('sectionPicker')).scrollIntoView({block:'nearest'});
  }),button('حذف',()=>{if(posting||adding)return;cart.splice(index,1);showCategories();keepCart();refreshCart();}));
  item.append(actions);list.append(item);
 });
 if(cartQuote){
  row(total,'إجمالي الطلب',cartQuote.total===null?'بانتظار تسعير البنود':money(cartQuote.total));
  $('submit').textContent=cartQuote.total===null?'إرسال طلب عرض سعر':'تأكيد الطلب';
 }
}
async function refreshCart(){
 const nonce=++cartVersion;cartQuote=null;cartReady=false;renderCart();
 if(!cart.length)return;
 try{
  const priced=await api('cart-quote',{revision:catalog.revision,lines:cart});
  if(nonce!==cartVersion)return;
  cartQuote=priced;cartReady=true;renderCart();
 }catch(e){if(nonce===cartVersion)$('msg').textContent=e.message;}
}
$('itemForm').onsubmit=async e=>{
 e.preventDefault();if(!canAdd||adding||posting)return;
 if(editing===null&&cart.length>=20){$('pricing').textContent='يمكن إضافة 20 بندًا في الطلب الواحد.';return;}
 adding=true;$('addItem').disabled=true;$('msg').textContent='';
 try{
  const line=lineInput(),next=[...cart];
  if(editing===null)next.push(line);else next[editing]=line;
  const quote=await api('cart-quote',{revision:catalog.revision,lines:next});
  ++cartVersion;cart=next;cartQuote=quote;cartReady=true;keepCart();
  if(category&&sectionsFor(category).length)showSections(category);else showCategories(category?.parentId||'');
  renderCart();
 }catch(err){$('pricing').textContent=err.message;}
 finally{adding=false;$('addItem').disabled=!canAdd;}
};
$('cancelEdit').onclick=showCategories;
function paint(order){
 current=order;$('order').hidden=true;$('receipt').hidden=false;
 const b=$('details'),badge=el('span',order.label);badge.className='status';
 b.replaceChildren(badge,el('h1','طلب رقم '+String(order.id).padStart(5,'0')));
 for(const line of order.lines||[])row(b,line.spec+' × '+line.qty,line.total===null?'عرض سعر':money(line.total));
 if(order.deliveryDate)row(b,'تاريخ الاستلام المطلوب',dateLocale.format(new Date(order.deliveryDate+'T12:00:00Z')));
 if(order.total!==null)row(b,'الإجمالي',money(order.total));
 $('wa').hidden=['done','cancel'].includes(order.status);$('wa').href=order.wa;
 $('accept').hidden=order.status!=='offer';$('repeat').hidden=!order.lines?.some(line=>line.category);
}
async function track(){try{paint(await api('track',{token:tracking()}));}catch(e){$('note').textContent=e.message;}}
$('date').min=today();
$('date').onchange=()=>{$('day').textContent=$('date').value?dateLocale.format(new Date($('date').value+'T12:00:00Z'))+' · في انتظار تأكيد المطبعة':'المطبعة تؤكد الموعد بعد مراجعة الطلب.';};
$('mode').onchange=()=>{$('address').required=$('mode').value==='delivery';};
$('form').onsubmit=async e=>{
 e.preventDefault();if(posting||adding||!cartReady||!cart.length)return;
 const order={revision:catalog.revision,lines:cart,token,name:$('name').value,phone:$('phone').value,notes:$('notes').value,address:$('address').value,deliveryMode:$('mode').value,deliveryDate:$('date').value};
 posting=true;$('submit').disabled=true;$('msg').textContent='';
 try{
  const o=await api('order',order);history.replaceState(null,'','#'+token);token=setToken(random());cart=[];cartReady=false;keepCart();paint(o);scrollTo(0,0);
 }catch(err){
  $('msg').textContent=err.message;
  if(err.status===409){try{await loadCatalog();await refreshCart();}catch{}}
  if(err.status===410)token=setToken(random());
 }finally{posting=false;$('submit').disabled=!cartReady;}
};
$('refresh').onclick=track;
$('fresh').onclick=()=>location.replace(location.pathname);
$('accept').onclick=async()=>{try{paint(await api('accept',{token:tracking(),version:current.version}));$('note').textContent='تم اعتماد السعر.';}catch(e){$('note').textContent=e.message;await track();}};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);$('note').textContent='تم نسخ رابط المتابعة.';}catch{$('note').textContent='انسخ رابط المتابعة من شريط العنوان.';}};
$('repeat').onclick=async()=>{try{
 await loadCatalog();
 if(cart.length&&!confirm('استبدال محتويات السلة ببنود الطلب السابقة؟'))return;
 cart=current.lines.filter(l=>catalog.categories.some(c=>c.id===l.category)).map(l=>({category:l.category,qty:l.qty,selection:l.selection,inkNames:l.inkNames||[]}));
 token=setToken(random());keepCart();history.replaceState(null,'',location.pathname);$('receipt').hidden=true;$('order').hidden=false;await refreshCart();scrollTo(0,0);
}catch(e){$('note').textContent=e.message;}};
if(tracking()){$('order').hidden=true;$('receipt').hidden=false;api('catalog').then(brand).catch(()=>{});track();}
else loadCatalog().then(refreshCart).catch(e=>{$('catalogMessage').textContent=e.message;});
