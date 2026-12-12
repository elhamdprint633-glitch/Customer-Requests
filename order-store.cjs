'use strict';
const { DatabaseSync } = require('node:sqlite');
const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const Catalog=require('./order-catalog.cjs');
const labels={price:'بانتظار التسعير',offer:'بانتظار موافقة العميل',art:'بانتظار التصميم',received:'تم استلام التصميم',work:'قيد التنفيذ',ready:'جاهز للاستلام',done:'تم التسليم',cancel:'ملغي'};
const next={price:['cancel'],offer:['cancel'],art:['received','cancel'],received:['work','cancel'],work:['ready','cancel'],ready:['done'],done:[],cancel:[]};
const defaults={shop:'الحمد برنت',whatsapp:'',enabled:false,lan:false,publicUrl:'',variants:[],revision:0};
function fail(msg,status=400){throw Object.assign(Error(msg),{status});}
function str(x,n,required=false){if(typeof x!=='string'||x.length>n||(required&&!x.trim())||/[\x00-\x08\x0b-\x1f]/.test(x))fail('راجع النص المدخل.');return x.trim();}
function int(x,min,max){if(!Number.isSafeInteger(x)||x<min||x>max)fail('راجع الكمية أو السعر.');return x;}
function phone(x,international=false){const n=str(x,32).replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776)).replace(/[ ()-]/g,'');if(!(international?/^\+?[1-9]\d{7,14}$/:/^\+?\d{8,15}$/).test(n))fail('رقم الهاتف غير صحيح. رقم المطبعة يشمل كود الدولة.');return international?n.replace(/^\+/,''):n;}
function settings(s){
 const shop=str(s.shop,80,true),whatsapp=s.whatsapp?phone(s.whatsapp,true):'', enabled=s.enabled===true,lan=s.lan===true;
 if(enabled&&!whatsapp)fail('أدخل واتساب المطبعة قبل تشغيل الاستقبال.');
 let publicUrl=str(s.publicUrl||'',240);
 if(publicUrl){let url;try{url=new URL(publicUrl);}catch{fail('راجع رابط البوابة.');}if(url.protocol!=='https:'||url.pathname!=='/'||url.search||url.hash||url.username||url.password)fail('استخدم عنوان HTTPS رئيسيًا للبوابة.');publicUrl=url.origin;}
 if(!Array.isArray(s.variants??[])||(s.variants?.length||0)>160)fail('راجع قائمة المواصفات.');
 const ids=new Set(),specs=new Set();
 const variants=(s.variants||[]).map(v=>{
  const id=str(v.id,64,true),size=str(v.size,48,true),material=str(v.material,64,true),sides=int(v.sides,1,2),colors=int(v.colors,1,12),setup=int(v.setup,0,100000000);
  const key=JSON.stringify([size,material,sides,colors]);if(!/^[\w-]+$/.test(id)||ids.has(id)||specs.has(key))fail('مواصفة مكررة أو غير صالحة.');
  ids.add(id);specs.add(key);
  if(!Array.isArray(v.tiers)||!v.tiers.length||v.tiers.length>40)fail('أضف شريحة سعر واحدة على الأقل.');
  const tiers=v.tiers.map(t=>({min:int(t.min,1,1000000),unit:int(t.unit,1,10000000)})).sort((a,b)=>a.min-b.min);
  if(tiers.some((t,i)=>i&&tiers[i-1].min===t.min))fail('بداية الشريحة مكررة.');return {id,size,material,sides,colors,setup,tiers};
 });
 const welcome=str(s.welcome||'',220);
 const logo=s.logo||'';
 if(typeof logo!=='string'||logo.length>175000||(logo&&!/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(logo)))fail('ملف الشعار غير صالح.');
 const categories=Object.hasOwn(s,'categories')?Catalog.categoryList(s.categories):undefined;
 const config={shop,whatsapp,enabled,lan,publicUrl,variants,welcome,logo,...(categories?{categories}:{})};
 if(Buffer.byteLength(JSON.stringify(config))>Catalog.catalogLimit)fail('حجم الكتالوج كبير. قلّل عدد الصور أو استبدل بعضها بصور أخف.');
 return config;
}
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function secret(t){if(typeof t!=='string'||!/^([a-f0-9]{64})$/.test(t))fail('رابط متابعة غير صالح.',404);return hash(t);}
function unpack(r){if(!r)fail('الطلب غير موجود.',404);return {id:r.id,...JSON.parse(r.data)};}
class Orders{
 constructor(file){fs.mkdirSync(path.dirname(file),{recursive:true});this.db=new DatabaseSync(file);this.db.exec('PRAGMA busy_timeout=5000;PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;CREATE TABLE IF NOT EXISTS cfg(id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL);CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY AUTOINCREMENT,token TEXT UNIQUE NOT NULL,stamp TEXT NOT NULL,data TEXT NOT NULL)');this.db.exec('CREATE TABLE IF NOT EXISTS removed_order_tokens(token TEXT PRIMARY KEY, removed INTEGER NOT NULL)');
   this.db.prepare('INSERT OR IGNORE INTO cfg VALUES(1,?)').run(JSON.stringify(defaults));}
 tx(fn){this.db.exec('BEGIN IMMEDIATE');try{const v=fn();this.db.exec('COMMIT');return v;}catch(e){this.db.exec('ROLLBACK');throw e;}}
 config(){return JSON.parse(this.db.prepare('SELECT data FROM cfg WHERE id=1').get().data);}
 set(s){const v=settings(s);return this.tx(()=>{const old=this.config();if(s.revision!==old.revision)fail('تغيرت الإعدادات. أعد تحميلها.',409);v.revision=old.revision+1;this.db.prepare('UPDATE cfg SET data=? WHERE id=1').run(JSON.stringify(v));return v;});}
 isRemoved(token) {
   return this.db.prepare('SELECT 1 FROM removed_order_tokens WHERE token=?').get(token);
 }
 submit(p){const token=secret(p.token),name=str(p.name,80,true),mobile=phone(p.phone),qty=int(p.qty,1,1000000),variant=str(p.variant,64),custom=str(p.custom||'',240),notes=str(p.notes||'',500);
  if(!variant&&!custom)fail('اكتب المواصفات المطلوبة.');const stamp=hash(JSON.stringify([name,mobile,qty,variant,custom,notes]));
  return this.tx(()=>{if(this.isRemoved(token))fail('حذفت المطبعة الطلب. ابدأ طلبًا جديدًا.',410);const old=this.db.prepare('SELECT * FROM orders WHERE token=?').get(token);if(old){if(old.stamp!==stamp)fail('ابدأ طلبًا جديدًا لتغيير البيانات المسجلة.',409);return unpack(old);}
   const c=this.config();if(!c.enabled)fail('الاستقبال متوقف.',503);if(c.revision!==p.revision)fail('تغيّرت الأسعار. راجع السعر وأكد الطلب مرة أخرى.',409);
   if(c.categories)fail('حدّث صفحة بوابة الطلبات.',409);
   const v=c.variants.find(x=>x.id===variant);if(variant&&!v)fail('المواصفة غير متاحة.',409);
   const t=v?.tiers.filter(x=>qty>=x.min).at(-1),quote=t?{unit:t.unit,setup:v.setup,total:t.unit*qty+v.setup}:null;
   const spec=v?[v.material,'مقاس '+v.size,v.sides===1?'وجه واحد':'وجهين',v.colors+' لون'].join('، '):custom;
   const status=quote?'art':'price',at=new Date().toISOString();const o={name,phone:mobile,qty,variant,spec,notes,quote,status,version:1,created:at,history:[{status,at}]};
   const id=Number(this.db.prepare('INSERT INTO orders(token,stamp,data) VALUES(?,?,?)').run(token,stamp,JSON.stringify(o)).lastInsertRowid);return {id,...o};});}
 catalog(){
   const cfg=this.config();
   return {...cfg,categories:cfg.categories||Catalog.migrateLegacy(cfg.variants)};
 }
 submitCatalog(p){
   const token=secret(p.token), name=str(p.name,80,true), mobile=phone(p.phone);
   const notes=str(p.notes||'',500), address=str(p.address||'',350), deliveryMode=p.deliveryMode==='delivery'?'delivery':'pickup';
   if(deliveryMode==='delivery'&&!address)fail('اكتب العنوان علشان خدمة التوصيل.');
   const choices=Object.entries(p.selection||{}).sort(([a],[b])=>a.localeCompare(b));
   const cart = Object.hasOwn(p, 'lines');
   const parsedLines = cart && Array.isArray(p.lines) ? p.lines.map(line=>[
     line?.category, line?.qty, Object.entries(line?.selection||{}).sort(([a],[b])=>a.localeCompare(b)), line?.inkNames
   ]) : null;
   const stamp=hash(JSON.stringify(cart ? [name,mobile,parsedLines,p.deliveryDate,deliveryMode,address,notes] :
     [name,mobile,p.category,p.qty,choices,p.inkNames,p.deliveryDate,deliveryMode,address,notes]));
   return this.tx(()=>{
     if(this.isRemoved(token))fail('حذفت المطبعة الطلب. ابدأ طلبًا جديدًا.',410);
     const old=this.db.prepare('SELECT * FROM orders WHERE token=?').get(token);
     if(old){if(old.stamp!==stamp)fail('ابدأ طلبًا جديدًا لتغيير البيانات المسجلة.',409);return unpack(old);}
     const cfg=this.catalog();
     if(!cfg.enabled)fail('الاستقبال متوقف.',503);
     if(cfg.revision!==p.revision)fail('تغيّرت الأسعار أو المواصفات. راجعها وأكّد الطلب مرة أخرى.',409);
     let info;
     if(cart){
       const lines=Catalog.cartLines(cfg,p.lines);
       info={lines,qty:lines.reduce((sum,line)=>sum+line.qty,0),spec:lines.map(line=>line.categoryName).join('، '),quote:Catalog.cartTotal(lines)};
     } else {
       info=Catalog.readSelection(cfg,p);
     }
     const delivery=Catalog.delivery(p.deliveryDate);
     const status=info.quote?'art':'price',at=new Date().toISOString();
     const o={...info,name,phone:mobile,notes,address,deliveryMode,deliveryDate:delivery.date,deliveryDay:delivery.day,status,created:at,version:1,history:[{status,at}]};
     const id=Number(this.db.prepare('INSERT INTO orders(token,stamp,data) VALUES(?,?,?)').run(token,stamp,JSON.stringify(o)).lastInsertRowid);
     return {id,...o};
   });
 }
 createManual(p){
  const name=str(p.name,80,true),mobile=phone(p.phone),spec=str(p.spec,500,true),qty=int(p.qty,1,1000000);
  const notes=str(p.notes||'',500),address=str(p.address||'',350),deliveryMode=p.deliveryMode==='delivery'?'delivery':'pickup';
  if(deliveryMode==='delivery'&&!address)fail('اكتب عنوان التوصيل.');
  const date=Catalog.delivery(p.deliveryDate);
  if(typeof p.operationId!=='string'||!/^[-a-f0-9]{36}$/i.test(p.operationId))fail('رقم العملية غير صالح.');
  const token=hash('staff:'+p.operationId),stamp=hash(JSON.stringify([name,mobile,spec,qty,notes,address,date.date,deliveryMode]));
  return this.tx(()=>{
   if(this.isRemoved(token))fail('حُذف هذا الطلب بالفعل. ابدأ طلبًا جديدًا.',410);
   const prior=this.db.prepare('SELECT * FROM orders WHERE token=?').get(token);
   if(prior){if(prior.stamp!==stamp)fail('بيانات العملية تغيرت. أعد فتح النموذج.',409);return unpack(prior);}
   const at=new Date().toISOString(),status='price';
   const data={name,phone:mobile,spec,qty,notes,address,deliveryMode,deliveryDate:date.date,deliveryDay:date.day,quote:null,source:'staff',status,version:1,created:at,history:[{status,at}]};
   const id=Number(this.db.prepare('INSERT INTO orders(token,stamp,data) VALUES(?,?,?)').run(token,stamp,JSON.stringify(data)).lastInsertRowid);
   return {id,...data};
  });
 }
 edit(id,version,p,hasAccountingLink=()=>false){
  return this.tx(()=>{
   const row=this.db.prepare('SELECT * FROM orders WHERE id=?').get(id),order=unpack(row);
   if(order.version!==version)fail('الطلب اتغيّر. حدّث الصفحة.',409);
   if(order.draftNo||order.linked||hasAccountingLink(row)||['done','cancel'].includes(order.status))fail('الطلب مرتبط بالحسابات أو منتهٍ؛ راجع المستند الأصلي.',409);
   const date=Catalog.delivery(p.deliveryDate),mode=p.deliveryMode==='delivery'?'delivery':'pickup';
   const patch={name:str(p.name,80,true),phone:phone(p.phone),notes:str(p.notes||'',500),address:str(p.address||'',350),deliveryDate:date.date,deliveryDay:date.day,deliveryMode:mode};
   if(mode==='delivery'&&!patch.address)fail('اكتب عنوان التوصيل.');
   Object.assign(order,patch);order.version++;order.history.push({status:order.status,action:'edit',at:new Date().toISOString()});
   this.write(order);return order;
  });
 }
 byToken(t){return unpack(this.db.prepare('SELECT id,data FROM orders WHERE token=?').get(secret(t)));}
 list(before=0){return this.db.prepare('SELECT id,data FROM orders WHERE (?=0 OR id<?) ORDER BY id DESC LIMIT 60').all(before,before).map(unpack);}
 change(id,version,action,p={}){return this.tx(()=>{const o=unpack(this.db.prepare('SELECT id,data FROM orders WHERE id=?').get(id));
   if(o.version!==version)fail('الطلب اتغيّر. حدّث الصفحة.',409);let status=action;
   if(action==='quote'){
     if(!['price','offer'].includes(o.status))fail('السعر معتمد بالفعل.',409);
     if (o.lines) {
       if (!Array.isArray(p.rates) || p.rates.length!==o.lines.length) fail('أدخل سعرًا لكل بند غير مسعّر.');
       o.lines=o.lines.map((line,index)=>{
         if (p.rates[index] == null && line.quote) return line;
         const unit=int(p.rates[index],1,140000000),setup=line.quote?.setup||0;
         return {...line,quote:{unit,setup,total:unit*line.qty+setup}};
       });
       o.quote=Catalog.cartTotal(o.lines);
     } else {
       const unit=int(p.unit,1,140000000),setup=int(p.setup,0,100000000);
       o.quote={unit,setup,total:unit*o.qty+setup};
     }
     status='offer';
   }
   else if(action==='accept'){if(o.status!=='offer')fail('لا يوجد عرض معلق.',409);status='art';}
   else if(!next[o.status]?.includes(action))fail('مرحلة غير متاحة.',409);
   o.status=status;o.version++;o.history.push({status,at:new Date().toISOString()});this.write(o);return o;});}
 remove(id,version,hasAccountingLink=()=>false) {
  return this.tx(()=>{
    const row=this.db.prepare('SELECT * FROM orders WHERE id=?').get(id), order=unpack(row);
    if(order.version!==version)fail('الطلب اتغيّر. حدّث الصفحة.',409);
    if(!['price','offer','art','received','cancel'].includes(order.status)||order.draftNo||hasAccountingLink(row))
      fail('الحذف متاح قبل التنفيذ وللطلبات غير المرتبطة بمسودة أو فاتورة فقط.',409);
    this.db.prepare('DELETE FROM removed_order_tokens WHERE removed<?').run(Date.now()-30*86400000);
    this.db.prepare('INSERT OR REPLACE INTO removed_order_tokens VALUES (?,?)').run(row.token,Date.now());
    this.db.prepare('DELETE FROM orders WHERE id=?').run(id);
    return true;
  });
 }
 write({id,...data}){this.db.prepare('UPDATE orders SET data=? WHERE id=?').run(JSON.stringify(data),id);}
 close(){this.db.close();}
}
const dbPath=root=>path.join(root,'CustomerOrders','orders.sqlite');
function dump(root){if(!fs.existsSync(dbPath(root)))return null;const s=new Orders(dbPath(root));try{return s.tx(()=>JSON.stringify({format:'alhamd-customer-orders-1',config:s.config(),rows:s.db.prepare('SELECT * FROM orders ORDER BY id').all()}));}finally{s.close();}}
function inspect(raw){
 const v=JSON.parse(raw);
 if(v.format!=='alhamd-customer-orders-1'||!Array.isArray(v.rows))fail('نسخة الطلبات غير صالحة.');
 settings(v.config);
 function checkLine(line){
   int(line.qty,1,1000000);
   if(line.quote&&line.quote.total!==line.quote.unit*line.qty+line.quote.setup)fail('سعر بند الطلب غير صالح.');
 }
 for(const row of v.rows){
   const o=unpack(row);
   int(o.id,1,Number.MAX_SAFE_INTEGER);
   if(!/^[a-f0-9]{64}$/.test(row.token)||!/^[a-f0-9]{64}$/.test(row.stamp)||!Object.hasOwn(labels,o.status)||
      !Array.isArray(o.history)||typeof o.name!=='string'||typeof o.spec!=='string')fail('سجل طلب غير صالح.');
   if(o.lines){
     if(!Array.isArray(o.lines)||!o.lines.length||o.lines.length>20)fail('بنود الطلب غير صالحة.');
     o.lines.forEach(checkLine);
     if(o.qty!==o.lines.reduce((sum,l)=>sum+l.qty,0)||(o.quote?.total??null)!==(Catalog.cartTotal(o.lines)?.total??null))
       fail('إجمالي الطلب غير صالح.');
   } else checkLine(o);
 }
 return v;
}
function restore(root,v,commit){const s=new Orders(dbPath(root));try{return s.tx(()=>{const prev=s.config();s.db.exec('DELETE FROM orders');const insert=s.db.prepare('INSERT INTO orders(id,token,stamp,data) VALUES(?,?,?,?)');for(const r of v.rows)insert.run(r.id,r.token,r.stamp,r.data);s.db.prepare('UPDATE cfg SET data=? WHERE id=1').run(JSON.stringify({...v.config,enabled:false,revision:Math.max(prev.revision,v.config.revision)+1}));return commit();});}finally{s.close();}}
module.exports={Orders,labels,next,fail,unpack,dbPath,dump,inspect,restore};
