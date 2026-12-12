'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os');
const {labels,fail}=require('./order-store.cjs');
const {readSelection,publicCategories,cartLines,cartTotal,catalogImage}=require('./order-catalog.cjs');
const PORT=47835;
function ips(){return Object.values(os.networkInterfaces()).flat().filter(x=>x&&x.family==='IPv4'&&!x.internal).map(x=>x.address);}
const files={'/':['index.html','text/html; charset=utf-8'],'/portal.css':['portal.css','text/css'],'/customer.js':['customer.js','text/javascript'],'/type.woff2':['type.woff2','font/woff2']};
function createServer(db,assets,onlineHost=()=>null){
 const buckets=new Map(),headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none';script-src 'self';style-src 'self';font-src 'self';img-src 'self' data:;connect-src 'self';frame-ancestors 'none';base-uri 'none';form-action 'self'"};
 const server=http.createServer(async(req,res)=>{
  const send=(status,type,value)=>{res.writeHead(status,{...headers,'Content-Type':type});res.end(value);};
  const json=(n,v)=>send(n,'application/json; charset=utf-8',JSON.stringify(v));
  try{
   const cfg=db.config(),host=req.headers.host,port=server.address().port;
   const hosts=['localhost','127.0.0.1',...(cfg.lan?ips():[])].map(h=>h+':'+port);
   if(cfg.publicUrl)hosts.push(new URL(cfg.publicUrl).host);
   const loopback=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
   const temporaryHost=loopback?onlineHost():null;
   if(temporaryHost)hosts.push(temporaryHost);
   if(!hosts.includes(host)||(!cfg.lan&&!loopback))fail('مصدر غير مسموح.',403);
   if(!cfg.enabled)fail('استقبال الطلبات متوقف.',503);
   const route=req.url.split('?')[0];
   if(req.method==='GET'&&Object.hasOwn(files,route)){const [file,type]=files[route];return send(200,type,await fs.promises.readFile(path.join(assets,file)));}
   if(req.method==='GET'&&route==='/logo.png')return send(200,'image/png',await fs.promises.readFile(path.join(assets,'..','icon.png')));
   if(req.method==='GET'&&route==='/api/catalog-image'){
     const image=catalogImage(db.catalog(),new URL(req.url,'http://localhost').searchParams);
     if(!image)fail('الصورة غير موجودة.',404);
     return send(200,image.type,Buffer.from(image.base64,'base64'));
   }
   if(req.method==='GET'&&route==='/api/catalog'){
     const categories=publicCategories(db.catalog().categories);
     return json(200,{shop:cfg.shop,revision:cfg.revision,welcome:cfg.welcome||'',logo:cfg.logo||'/logo.png',categories});
   }
   if(req.method!=='POST'||!['/api/order','/api/track','/api/accept','/api/quote','/api/cart-quote'].includes(route))fail('غير موجود.',404);
   if(req.headers.origin&&new URL(req.headers.origin).host!==host)fail('مصدر غير مسموح.',403);
   if((req.headers['content-type']||'').split(';')[0]!=='application/json')fail('نوع محتوى غير مدعوم.',415);
   const now=Date.now(),address=req.socket.remoteAddress;
   if(buckets.size>1024)for(const [k,v] of buckets)if(v.until<=now)buckets.delete(k);
   let b=buckets.get(address);if(!b||b.until<=now){if(buckets.size>=8192&&!b)fail('حاول بعد قليل.',429);b={until:now+60000,count:0};buckets.set(address,b);}
   if(++b.count>120)fail('حاول بعد دقيقة.',429);
   let size=0;const chunks=[];for await(const part of req){size+=part.length;if(size>128*1024)fail('حجم البيانات كبير.',413);chunks.push(part);}
   let p;try{p=JSON.parse(Buffer.concat(chunks));if(!p||typeof p!=='object'||Array.isArray(p))throw Error();}catch{fail('بيانات غير صالحة.');}
   if(route==='/api/quote'){
     const catalog=db.catalog();
     if(p.revision!==catalog.revision)fail('تغيّرت الأسعار أو المواصفات. حدّث الصفحة.',409);
     return json(200,{total:readSelection(catalog,p,true).quote?.total??null});
   }
   const publicLine=line=>({category:line.category,categoryName:line.categoryName,qty:line.qty,spec:line.spec,
     selection:line.selection,inkNames:line.inkNames,total:line.quote?.total??null});
   if(route==='/api/cart-quote'){
     const catalog=db.catalog();
     if(p.revision!==catalog.revision)fail('تغيّرت الأسعار أو المواصفات. حدّث الصفحة.',409);
     const lines=cartLines(catalog,p.lines);
     return json(200,{lines:lines.map(publicLine),total:cartTotal(lines)?.total??null});
   }
   let o=route==='/api/order'?(p.category||Object.hasOwn(p,'lines')?db.submitCatalog(p):db.submit(p)):db.byToken(p.token);
   if(route==='/api/accept')o=db.change(o.id,p.version,'accept');
   const msg='تصميم طلب '+cfg.shop+' رقم '+String(o.id).padStart(5,'0')+' — '+(o.lines?'عدد البنود '+o.lines.length:o.qty+' × '+(o.categoryName||'طباعة شنط'));
   return json(route==='/api/order'?201:200,{id:o.id,qty:o.qty,spec:o.spec,category:o.category,categoryName:o.categoryName||(o.lines?'طلب متعدد الأصناف':'طباعة شنط'),selection:o.selection,lines:(o.lines||[o]).map(publicLine),deliveryDate:o.deliveryDate,deliveryDay:o.deliveryDay,total:o.quote?.total??null,status:o.status,label:labels[o.status],version:o.version,shop:cfg.shop,wa:'https://wa.me/'+cfg.whatsapp+'?text='+encodeURIComponent(msg)});
  }catch(e){if(!res.headersSent)json(e.status||500,{error:e.status?e.message:'تعذّر إتمام الطلب. حاول مرة أخرى.'});}
 });server.headersTimeout=10000;server.requestTimeout=15000;return server;
}
module.exports={createServer,PORT,ips};
