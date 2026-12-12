'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {atomic}=require('./atomic-file.cjs');

function workerOrigin(raw){
 const url=new URL(String(raw||''));
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash||
    !/^[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/i.test(url.hostname))
  throw Error('استخدم رابط HTTPS للبوابة على workers.dev.');
 return url.origin;
}
function credential(value){
 const key=String(value||'').trim();
 if(!/^[a-f0-9]{64}$/i.test(key))throw Error('مفتاح الكمبيوتر مطلوب ويتكون من 64 حرفًا سداسيًا.');
 return key;
}
function saveCloud(file,safeStorage,config){
 if(!safeStorage?.isEncryptionAvailable())throw Error('تشفير مفاتيح الربط غير متاح على هذا الجهاز.');
 fs.mkdirSync(path.dirname(file),{recursive:true});
 atomic(file,JSON.stringify({...config,key:safeStorage.encryptString(config.key).toString('base64')}));
}
function readCloud(file,safeStorage){
 if(!fs.existsSync(file))return null;
 if(!safeStorage?.isEncryptionAvailable())throw Error('تعذر فتح مفتاح الربط المشفّر.');
 const data=JSON.parse(fs.readFileSync(file,'utf8'));
 return {origin:workerOrigin(data.origin),key:credential(safeStorage.decryptString(Buffer.from(data.key,'base64'))),cursor:Number(data.cursor)||0};
}
async function callCloud(config,route,data){
 const response=await fetch(config.origin+'/api/admin/'+route,{
  method:data===undefined?'GET':'POST',headers:{Authorization:'Bearer '+config.key,...(data===undefined?{}:{'Content-Type':'application/json'})},
  body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(8000),redirect:'error'
 });
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result)throw Error(result?.error||'تعذّر الاتصال ببوابة Cloudflare.');
 return result;
}
function importOrder(repo,origin,snapshot){
 if(!Number.isSafeInteger(snapshot.id)||snapshot.id<1||!/^[a-f0-9]{64}$/.test(snapshot.token)||!/^[a-f0-9]{64}$/.test(snapshot.stamp)||
    !Number.isSafeInteger(snapshot.version)||snapshot.version<1)throw Error('بيانات الطلب الأونلاين غير صالحة.');
 const table=repo.db;
 const row=table.prepare('SELECT * FROM orders WHERE token=?').get(snapshot.token);
 const current=row?JSON.parse(row.data):null;
 if(current&&current.portalCloud?.origin!==origin)throw Error('تعارض معرف طلب الأونلاين.');
 if(current&&current.portalCloud.version>snapshot.version)return;
 if(snapshot.removed){
  if(row&&!current.draftNo)table.prepare('DELETE FROM orders WHERE id=?').run(row.id);
  return;
 }
 if(snapshot.order?.id!==snapshot.id||!Array.isArray(snapshot.order.lines)||!snapshot.order.lines.length||
    snapshot.order.lines.length>20)throw Error('بنود الطلب الأونلاين غير صالحة.');
 const {id,version,...order}=snapshot.order;
 const data={...order,version,...(current?.draftNo?{draftNo:current.draftNo}:{}),
  portalCloud:{origin,id,version:snapshot.version}};
 if(row)table.prepare('UPDATE orders SET data=? WHERE id=?').run(JSON.stringify(data),row.id);
 else table.prepare('INSERT INTO orders(token,stamp,data) VALUES(?,?,?)').run(snapshot.token,snapshot.stamp,JSON.stringify(data));
}
function cloudBridge({folder,safeStorage,repo}){
 const file=path.join(folder,'cloud-link.json');
 let info='الربط الأونلاين غير مفعّل.',pending=null;
 const config=()=>readCloud(file,safeStorage);
 function status(){
  try {const current=config();return {origin:current?.origin||'',message:info,connected:Boolean(current)};}
  catch(e){return {origin:'',message:e.message,connected:false};}
 }
 async function connect(input) {
  if(pending)await pending.catch(()=>{});
  const previous=config(),origin=workerOrigin(input.origin);
  const key=credential(input.key||(previous?.origin===origin?previous.key:''));
  const next={origin,key,cursor:previous?.origin===origin?previous.cursor:0};
  await callCloud(next,'ping');
  saveCloud(file,safeStorage,next);info='تم التحقق من رابط Cloudflare.';
  return status();
 }
 async function runPull(){
  const linked=config();
  if(!linked)return status();
  for(let page=0;page<8;page++){
   const result=await callCloud(linked,'changes?after='+linked.cursor);
   if(!Array.isArray(result.changes))throw Error('رد المزامنة غير صالح.');
   if(!result.changes.length)break;
   repo().tx(()=>{
    for(const entry of result.changes){
     if(!Number.isSafeInteger(entry.seq)||entry.seq<=linked.cursor)throw Error('ترتيب المزامنة غير صالح.');
     importOrder(repo(),linked.origin,entry);
     linked.cursor=entry.seq;
    }
   });
   saveCloud(file,safeStorage,linked);
   if(result.changes.length<60)break;
  }
  info='تمت مزامنة الطلبات الأونلاين.';
  return status();
 }
 function pull(){
  if(!pending)pending=runPull().catch(e=>{info=e.message;throw e;}).finally(()=>{pending=null;});
  return pending;
 }
 function requireConfig(origin){
  const connected=config();
  if(!connected||(origin&&connected.origin!==origin))throw Error('وصّل حساب Cloudflare المرتبط بهذا الطلب.');
  return connected;
 }
 async function publish(enabled,catalog=repo().catalog()){
  const linked=requireConfig();
  const version=catalog.categories.some(c=>c.parentId||c.kind||c.stockId||c.quantityMode==='options')?3:2;
  if (enabled&&catalog.categories.some(c=>c.image||c.sections?.length||c.fields.some(f=>f.incremental)||version===3)) {
   const {catalogVersion}=await callCloud(linked,'ping');
   if(!Number.isInteger(catalogVersion)||catalogVersion<version)throw Error('حدّث بوابة Cloudflare من ملفات الإصدار الجديد قبل نشر البطاقات الهرمية وربط أسعار المخزن.');
  }
  const result=await callCloud(linked,'catalog',{...catalog,enabled});
  info=enabled?'الأسعار والخدمات منشورة على رابط العميل.':'الاستقبال الأونلاين متوقف.';
  return result;
 }
 async function update(order,action,data={}){
  const linked=requireConfig(order.portalCloud.origin);
  const snapshot=await callCloud(linked,'order',{...data,action,id:order.portalCloud.id,version:order.portalCloud.version});
  repo().tx(()=>importOrder(repo(),linked.origin,snapshot));
  return snapshot.order;
 }
 return {status,connect,publish,pull,update,credentials:config};
}
module.exports={workerOrigin,importOrder,cloudBridge};
