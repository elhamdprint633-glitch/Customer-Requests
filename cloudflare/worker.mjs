import { workspaceRelay } from './workspace-relay.mjs';
import catalogModel from '../src/desktop/orders/order-catalog.cjs';

const {categoryList, publicCategories, cartLines, cartTotal, readSelection, delivery, catalogImage, catalogLimit} = catalogModel;
const labels={price:'بانتظار التسعير',offer:'بانتظار موافقة العميل',art:'بانتظار التصميم',received:'تم استلام التصميم',work:'قيد التنفيذ',ready:'جاهز للاستلام',done:'تم التسليم',cancel:'ملغي'};
const stages={price:['cancel'],offer:['cancel'],art:['received','cancel'],received:['work','cancel'],work:['ready','cancel'],ready:['done'],done:[],cancel:[]};
const removable=new Set(['price','offer','art','received','cancel']);
const encoding=new TextEncoder();
function fail(error,status=400){throw Object.assign(new Error(error),{status});}
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const policy="default-src 'none';script-src 'self';style-src 'self';font-src 'self';img-src 'self' data:;connect-src 'self';frame-ancestors 'none';base-uri 'none';form-action 'self'";
function json(value,status=200){return Response.json(value,{status,headers});}
function string(value,length,required=false){
 if(typeof value!=='string'||value.length>length||(required&&!value.trim())||/[\x00-\x08\x0b-\x1f]/.test(value))fail('راجع البيانات المدخلة.');
 return value.trim();
}
function int(value,min,max,message='راجع الرقم المدخل.'){
 if(!Number.isSafeInteger(value)||value<min||value>max)fail(message);
 return value;
}
function phone(value,international=false){
 const n=string(value,32,true).replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776)).replace(/[ ()-]/g,'');
 if(!(international?/^\+?[1-9]\d{7,14}$/:/^\+?\d{8,15}$/).test(n))fail('رقم الهاتف غير صحيح.');
 return international?n.replace(/^\+/,''):n;
}
async function bytes(value){return new Uint8Array(await crypto.subtle.digest('SHA-256',encoding.encode(value)));}
async function digest(value){return Array.from(await bytes(value),n=>n.toString(16).padStart(2,'0')).join('');}
async function tokenHash(token){
 if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))fail('رابط متابعة غير صالح.',404);
 return digest(token);
}
async function authorized(request,key){
 if(typeof key!=='string'||key.length<32)fail('مفتاح الربط يحتاج إعداد.',503);
 const header=request.headers.get('Authorization')||'';
 if(!header.startsWith('Bearer ')||header.length>300)fail('مفتاح الربط غير صالح.',401);
 const [expected,actual]=await Promise.all([bytes(key),bytes(header.slice(7))]);
 let diff=0;
 for(let i=0;i<expected.length;i++)diff|=expected[i]^actual[i];
 if(diff)fail('مفتاح الربط غير صالح.',401);
}
async function payload(request,limit=512*1024){
 if(!request.headers.get('content-type')?.startsWith('application/json'))fail('صيغة الطلب غير مدعومة.',415);
 if(Number(request.headers.get('content-length'))>limit)fail('الطلب أكبر من الحد المسموح.',413);
 const data=await request.arrayBuffer();
 if(data.byteLength>limit)fail('الطلب أكبر من الحد المسموح.',413);
 try{
  const parsed=JSON.parse(new TextDecoder().decode(data));
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error();
  return parsed;
 }catch{fail('بيانات غير صالحة.');}
}
const empty={revision:0,shop:'الحمد برنت',welcome:'',logo:'',whatsapp:'',enabled:false,categories:[]};
const config=async db=>{
 const row=await db.prepare('SELECT data FROM portal_catalog WHERE id=1').first();
 return row?JSON.parse(row.data):empty;
};
function readOrder(row){
 if(!row||row.removed)fail('الطلب غير موجود.',404);
 return {id:row.id,...JSON.parse(row.data),version:row.version};
}
function publicLine(line){
 return {category:line.category,categoryName:line.categoryName,qty:line.qty,spec:line.spec,
  selection:line.selection,inkNames:line.inkNames,total:line.quote?.total??null};
}
function receipt(order,cfg){
 const text='تصميم طلب '+cfg.shop+' رقم '+String(order.id).padStart(5,'0')+' — عدد البنود '+(order.lines?.length||1);
 return {id:order.id,qty:order.qty,spec:order.spec,deliveryDate:order.deliveryDate,deliveryDay:order.deliveryDay,
  total:order.quote?.total??null,lines:(order.lines||[order]).map(publicLine),status:order.status,label:labels[order.status],
  version:order.version,shop:cfg.shop,wa:'https://wa.me/'+cfg.whatsapp+'?text='+encodeURIComponent(text)};
}
function published(input){
 const logo=input.logo||'';
 if(typeof logo!=='string'||logo.length>175000||
    (logo&&!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(logo)))fail('شعار غير صالح.');
 const enabled=input.enabled===true,supplied=input.whatsapp;
 if(enabled&&!supplied)fail('أدخل واتساب المطبعة قبل تشغيل استقبال الطلبات.');
 return {shop:string(input.shop,80,true),welcome:string(input.welcome||'',220),logo,
  whatsapp:supplied?phone(supplied,true):'',enabled,categories:categoryList(input.categories)};
}
async function saveCatalog(db,input){
 const data=published(input);
 const result=await db.prepare(`INSERT INTO portal_catalog(id,data) VALUES (1,json_set(?,'$.revision',1))
   ON CONFLICT(id) DO UPDATE SET data=json_set(excluded.data,'$.revision',json_extract(portal_catalog.data,'$.revision')+1)
   RETURNING data`).bind(JSON.stringify(data)).first();
 return {revision:JSON.parse(result.data).revision};
}
function stampLines(lines){
 return lines.map(line=>[line?.category,line?.qty,Object.entries(line?.selection||{}).sort(([a],[b])=>a.localeCompare(b)),line?.inkNames]);
}
async function submit(db,input,cfg){
 const key=await tokenHash(input.token),name=string(input.name,80,true),mobile=phone(input.phone);
 const notes=string(input.notes||'',500),address=string(input.address||'',350),deliveryMode=input.deliveryMode==='delivery'?'delivery':'pickup';
 if(deliveryMode==='delivery'&&!address)fail('اكتب عنوان التوصيل.');
 const picks=input.lines||[input];
 if(!Array.isArray(picks)||picks.length<1||picks.length>20)fail('أضف من بند واحد إلى 20 بندًا.');
 const stamp=await digest(JSON.stringify([name,mobile,stampLines(picks),input.deliveryDate,deliveryMode,address,notes]));
 const byKey=()=>db.prepare('SELECT * FROM portal_orders WHERE token=?').bind(key).first();
 const old=await byKey();
 if(old){
  if(old.removed)fail('حذفت المطبعة الطلب. ابدأ طلبًا جديدًا.',410);
  if(old.stamp!==stamp)fail('الطلب مسجّل بالفعل بمواصفات أخرى.',409);
  return readOrder(old);
 }
 if(!cfg.enabled)fail('استقبال الطلبات متوقف.',503);
 if(input.revision!==cfg.revision)fail('الأسعار اتحدّثت. راجع الإجمالي ثم أعد التأكيد.',409);
 const lines=cartLines(cfg,picks),quote=cartTotal(lines),date=delivery(input.deliveryDate),status=quote?'art':'price';
 const now=new Date().toISOString();
 const order={lines,qty:lines.reduce((n,l)=>n+l.qty,0),spec:lines.map(l=>l.categoryName).join('، '),quote,
  name,phone:mobile,notes,address,deliveryMode,deliveryDate:date.date,deliveryDay:date.day,status,created:now,history:[{status,at:now}]};
 const row=await db.prepare(`INSERT INTO portal_orders(token,stamp,version,data)
   SELECT ?,?,1,? WHERE (SELECT json_extract(data,'$.revision') FROM portal_catalog WHERE id=1)=?
   ON CONFLICT(token) DO NOTHING RETURNING *`).bind(key,stamp,JSON.stringify(order),cfg.revision).first();
 if(row)return readOrder(row);
 const concurrent=await byKey();
 if(concurrent?.removed)fail('حذفت المطبعة الطلب.',410);
 if(concurrent?.stamp===stamp)return readOrder(concurrent);
 fail('الطلب أو الأسعار اتحدثت. راجع البيانات وحاول مرة أخرى.',409);
}
async function change(db,row,input,role){
 const order=readOrder(row);
 if(order.version!==input.version)fail('الطلب اتغيّر. حدّث الشاشة.',409);
 let status=input.action,removed=0;
 if(status==='quote'){
  if(role!=='admin'||!['price','offer'].includes(order.status))fail('عملية تسعير غير متاحة.',409);
  if(!Array.isArray(input.rates)||input.rates.length!==order.lines.length)fail('أدخل سعر كل بند غير مسعّر.');
  order.lines=order.lines.map((line,index)=>{
   if(input.rates[index]==null&&line.quote)return line;
   const unit=int(input.rates[index],1,140000000),setup=line.quote?.setup||0;
   return {...line,quote:{unit,setup,total:unit*line.qty+setup}};
  });
  order.quote=cartTotal(order.lines);status='offer';
 } else if(status==='edit'){
  if(role!=='admin'||order.linked||['done','cancel'].includes(order.status))fail('الطلب مرتبط بالحسابات أو منتهٍ.',409);
  const date=delivery(input.deliveryDate),mode=input.deliveryMode==='delivery'?'delivery':'pickup';
  const address=string(input.address||'',350);
  if(mode==='delivery'&&!address)fail('اكتب عنوان التوصيل.');
  Object.assign(order,{name:string(input.name,80,true),phone:phone(input.phone),notes:string(input.notes||'',500),address,
    deliveryDate:date.date,deliveryDay:date.day,deliveryMode:mode});
 } else if(status==='accept'){
  if(role!=='customer'||order.status!=='offer')fail('عرض السعر غير متاح للاعتماد.',409);
  status='art';
 } else if(status==='remove'){
  if(role!=='admin'||order.linked||!removable.has(order.status))fail('الطلب مرتبط بالحسابات أو بدأ تنفيذه.',409);
  removed=1;
 } else if(status==='link'){
  if(role!=='admin'||order.status==='cancel')fail('الطلب غير متاح للربط بالحسابات.',409);
  if(order.linked)return row;
  order.linked=true;
 } else if(role!=='admin'||!stages[order.status]?.includes(status))fail('مرحلة غير متاحة.',409);
 if(!removed&&status!=='link'){
  if(status==='edit')status=order.status;
  order.status=status;
  order.history.push({status,at:new Date().toISOString()});
 }
 const {id,version,...data}=order;
 const updated=await db.prepare('UPDATE portal_orders SET data=?, version=version+1, removed=? WHERE id=? AND version=? AND removed=0 RETURNING *')
  .bind(removed?'{}':JSON.stringify(data),removed,id,version).first();
 if(!updated)fail('الطلب اتغيّر. حدّث الشاشة.',409);
 return updated;
}
function cursor(url){
 const text=url.searchParams.get('after')||'0';
 return int(Number(text),0,Number.MAX_SAFE_INTEGER);
}
function mirror(r){return {id:r.id,token:r.token,stamp:r.stamp,removed:!!r.removed,version:r.version,order:r.removed?null:readOrder(r)};}
async function dispatch(request,env){
 const url=new URL(request.url),route=url.pathname,method=request.method;
 if(!route.startsWith('/api/')){
  if(!['GET','HEAD'].includes(method))fail('الطريقة غير متاحة.',405);
  const response=await env.ASSETS.fetch(request),out=new Headers(response.headers);
  out.set('Content-Security-Policy',policy);out.set('Referrer-Policy','no-referrer');out.set('X-Content-Type-Options','nosniff');
  return new Response(response.body,{status:response.status,headers:out});
 }
 if(method==='POST'&&request.headers.has('Origin')&&request.headers.get('Origin')!==url.origin)fail('مصدر الطلب غير مسموح.',403);
 if(route.startsWith('/api/workspace-relay/'))return workspaceRelay(request,env,route,{authorized,payload,digest,json,fail});
 const db=env.DB;
 if(route.startsWith('/api/admin/')){
  await authorized(request,env.ALHAMD_ADMIN_KEY);
  if(route==='/api/admin/catalog'&&method==='POST')return json(await saveCatalog(db,await payload(request,catalogLimit)));
  if(route==='/api/admin/ping'&&method==='GET')return json({ok:true,revision:(await config(db)).revision,catalogVersion:3,workspaceRelay:1});
  if(route==='/api/admin/changes'&&method==='GET'){
   const results=(await db.prepare(`SELECT o.*,c.seq FROM portal_changes c JOIN portal_orders o ON o.id=c.order_id
     WHERE c.seq>? ORDER BY c.seq LIMIT 60`).bind(cursor(url)).all()).results;
   return json({changes:results.map(r=>({...mirror(r),seq:r.seq}))});
  }
  if(route==='/api/admin/order'&&method==='POST'){
   const data=await payload(request),row=await db.prepare('SELECT * FROM portal_orders WHERE id=?').bind(int(data.id,1,Number.MAX_SAFE_INTEGER)).first();
   return json(mirror(await change(db,row,data,'admin')));
  }
  fail('غير موجود.',404);
 }
 if(route==='/api/mobile/feed'&&method==='GET'){
  await authorized(request,env.ALHAMD_MOBILE_KEY);
  const latest=(await db.prepare('SELECT COALESCE(MAX(id),0) AS id FROM portal_orders').first()).id;
  if(url.searchParams.get('after')==='latest')return json({latest,orders:[]});
  const rows=(await db.prepare('SELECT * FROM portal_orders WHERE id>? AND removed=0 ORDER BY id LIMIT 40').bind(cursor(url)).all()).results;
  return json({latest,orders:rows.map(r=>{
   const o=readOrder(r);
   return {id:o.id,created:o.created,items:o.lines.length,total:o.quote?.total??null,status:labels[o.status],
    products:o.lines.map(line=>({name:line.categoryName,qty:line.qty}))};
  })});
 }
 const cfg=await config(db);
 if(route==='/api/catalog-image'&&method==='GET'){
  const image=catalogImage(cfg,url.searchParams);
  if(!image)fail('الصورة غير موجودة.',404);
  return new Response(Uint8Array.from(atob(image.base64),character=>character.charCodeAt(0)),{headers:{...headers,'Content-Type':image.type}});
 }
 if(route==='/api/catalog'&&method==='GET'){
  return json({shop:cfg.shop,revision:cfg.revision,welcome:cfg.welcome,logo:cfg.logo||'/logo.png',categories:cfg.enabled?publicCategories(cfg.categories):[]});
 }
 if(method!=='POST')fail('غير موجود.',404);
 const body=await payload(request);
 if(route==='/api/quote'||route==='/api/cart-quote'){
  if(!cfg.enabled)fail('استقبال الطلبات متوقف.',503);
  if(body.revision!==cfg.revision)fail('الأسعار اتحدّثت. حدّث الصفحة.',409);
  if(route==='/api/quote')return json({total:readSelection(cfg,body,true).quote?.total??null});
  const lines=cartLines(cfg,body.lines);
  return json({lines:lines.map(publicLine),total:cartTotal(lines)?.total??null});
 }
 if(route==='/api/order')return json(receipt(await submit(db,body,cfg),cfg),201);
 if(route==='/api/track'||route==='/api/accept'){
  const row=await db.prepare('SELECT * FROM portal_orders WHERE token=?').bind(await tokenHash(body.token)).first();
  const valid=route==='/api/accept'?await change(db,row,{action:'accept',version:body.version},'customer'):row;
  return json(receipt(readOrder(valid),cfg));
 }
 fail('غير موجود.',404);
}
export default {async fetch(request,env){
 try{return await dispatch(request,env);}catch(error){
  if(!error.status)console.error('Order API:',error.name);
  return json({error:error.status?error.message:'تعذّر الاتصال بخدمة الطلبات.'},error.status||500);
 }
}};
