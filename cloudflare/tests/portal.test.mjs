import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import worker from '../worker.mjs';
import storeModule from '../../src/desktop/orders/order-store.cjs';
import bridge from '../../src/desktop/orders/order-cloud.cjs';
import inventoryPricing from '../../src/desktop/orders/order-inventory-pricing.cjs';

function setup(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(fs.readFileSync(new URL('../migrations/0001_portal.sql',import.meta.url),'utf8'));
 const DB={prepare(query){
  const prepared=sql.prepare(query);
  const statement=args=>({bind(...params){return statement(params);},async first(){return prepared.get(...args);},
    async all(){return {results:prepared.all(...args)};}});
  return statement([]);
 }};
 const key=()=>randomBytes(32).toString('hex');
 const env={DB,ALHAMD_ADMIN_KEY:key(),ALHAMD_MOBILE_KEY:key(),ASSETS:{async fetch(){return new Response('<title>Orders</title>');}}};
 const origin='https://alhamd-orders.test-shop.workers.dev';
 async function request(route,{body,key,source}={}){
  const headers={};
  if(key)headers.Authorization='Bearer '+key;
  if(source)headers.Origin=source;
  if(body)headers['Content-Type']='application/json; charset=utf-8';
  const response=await worker.fetch(new Request(origin+route,{headers,method:body?'POST':'GET',body:body&&JSON.stringify(body)}),env);
  return {status:response.status,payload:route.startsWith('/api/')?await response.json():await response.text(),headers:response.headers};
 }
 return {sql,env,origin,request,key};
}
const selections={category:'bags',qty:100,selection:{sides:'وجهين',inks:'2'},inkNames:['أسود','أحمر']};
const catalog={enabled:true,shop:'الحمد برنت',whatsapp:'201000000001',categories:[{id:'bags',name:'شنط',enabled:true,fields:[
 {id:'quantity',label:'الكمية',options:['100']},
 {id:'sides',label:'الأوجه',options:['وجه واحد','وجهين'],additions:[{value:'وجهين',cents:100}]},
 {id:'inks',label:'عدد الألوان',options:['1','2'],additions:[{value:'2',cents:100}]},
 {id:'inkNames',label:'لون الطباعة',options:[]}
],rates:[{min:100,unit:200,stockId:'private-inventory-id'}]}]};
const form=token=>({revision:1,token,lines:[selections],name:'عميل تجربة',phone:'01000000000',deliveryDate:'2038-06-01'});

test('cloud saves orders without a desktop and private mobile feed sees the new order',async t=>{
 const {sql,env,request,key}=setup();
 t.after(()=>sql.close());
 const before=await request('/api/mobile/feed?after=latest',{key:env.ALHAMD_MOBILE_KEY});
 assert.deepEqual(before.payload,{latest:0,orders:[]});
 assert.equal((await request('/api/admin/catalog',{body:catalog,key:env.ALHAMD_ADMIN_KEY})).payload.revision,1);
 const publicData=await request('/api/catalog');
 assert.equal(publicData.payload.categories[0].rates,undefined);
 assert.equal(publicData.payload.categories[0].fields[1].additions,undefined);
 const quote=await request('/api/cart-quote',{body:{revision:1,lines:[selections]}});
 assert.equal(quote.payload.total,40000);
 assert.equal(quote.payload.lines[0].stockId,undefined);
 const order=form(key());
 const result=await request('/api/order',{body:order});
 assert.equal(result.status,201);
 assert.equal(result.payload.total,40000);
 assert.equal((await request('/api/order',{body:order})).payload.id,result.payload.id);
 assert.equal((await request('/api/order',{body:{...order,notes:'مواصفات جديدة'}})).status,409);
 assert.equal((await request('/api/track',{body:{token:order.token}})).payload.id,result.payload.id);
 const mobile=await request('/api/mobile/feed?after=0',{key:env.ALHAMD_MOBILE_KEY});
 assert.equal(mobile.payload.orders.length,1);
 assert.equal(mobile.payload.orders[0].total,40000);
 assert.deepEqual(mobile.payload.orders[0].products,[{name:'شنط',qty:100}]);
 assert.equal(mobile.payload.orders[0].phone,undefined);
 assert.equal((await request('/api/mobile/feed?after=1',{key:env.ALHAMD_MOBILE_KEY})).payload.orders.length,0);
 assert.equal((await request('/api/mobile/feed?after=0')).status,401);
 assert.equal((await request('/api/admin/changes',{key:env.ALHAMD_MOBILE_KEY})).status,401);
 assert.equal((await request('/api/track',{body:{token:order.token},source:'https://other.test'})).status,403);
 assert.match((await request('/')).headers.get('content-security-policy'),/frame-ancestors 'none'/);
});

test('desktop reconciliation preserves old local orders and linked cloud records',async t=>{
 const {env,sql,origin,request,key}=setup();
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'orders-cloud-replay-')), local=new storeModule.Orders(path.join(folder,'local.sqlite'));
 t.after(()=>{sql.close();local.close();fs.rmSync(folder,{recursive:true,force:true});});
 local.db.prepare('INSERT INTO orders(token,stamp,data) VALUES(?,?,?)').run(key(),key(),JSON.stringify({status:'done'}));
 await request('/api/admin/catalog',{body:catalog,key:env.ALHAMD_ADMIN_KEY});
 const wanted=form(key());
 const created=await request('/api/order',{body:wanted});
 assert.equal(created.status,201);
 const changes=await request('/api/admin/changes?after=0',{key:env.ALHAMD_ADMIN_KEY});
 assert.equal(changes.payload.changes.length,1);
 const first=changes.payload.changes[0];
 local.tx(()=>bridge.importOrder(local,origin,first));
 local.tx(()=>bridge.importOrder(local,origin,first));
 const rows=local.list();
 assert.equal(rows.length,2);
 assert.equal(rows[0].portalCloud.id,1);
 assert.equal(rows[0].id,2);
 const lock=await request('/api/admin/order',{key:env.ALHAMD_ADMIN_KEY,body:{id:1,version:1,action:'link'}});
 local.tx(()=>bridge.importOrder(local,origin,lock.payload));
 assert.equal((await request('/api/admin/order',{key:env.ALHAMD_ADMIN_KEY,body:{id:1,version:2,action:'remove'}})).status,409);
 const received=await request('/api/admin/order',{key:env.ALHAMD_ADMIN_KEY,body:{id:1,version:2,action:'received'}});
 local.tx(()=>bridge.importOrder(local,origin,received.payload));
 assert.equal(local.list()[0].status,'received');
 assert.equal(local.list()[0].portalCloud.version,3);
 expectOrigin(origin);
});

function expectOrigin(origin){
 assert.equal(bridge.workerOrigin(origin+'/'),origin);
 for(const bad of ['https://workers.dev','http://alhamd-orders.test-shop.workers.dev','https://alhamd-orders.test-shop.workers.dev/extra'])
  assert.throws(()=>bridge.workerOrigin(bad));
}

test('desktop bridge publishes then syncs via authenticated Worker endpoints',async t=>{
 const {env,sql,origin,request,key}=setup();
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'cloud-bridge-')), local=new storeModule.Orders(path.join(folder,'local.sqlite'));
 const originalFetch=globalThis.fetch;
 t.after(()=>{globalThis.fetch=originalFetch;sql.close();local.close();fs.rmSync(folder,{recursive:true,force:true});});
 globalThis.fetch=(url,options)=>worker.fetch(new Request(url,options),env);
 local.set({...local.config(),...catalog});
 const safeStorage={isEncryptionAvailable:()=>true,encryptString:raw=>Buffer.from('test-only:'+raw.split('').reverse().join('')),decryptString:raw=>raw.toString().slice(10).split('').reverse().join('')};
 const desktop=bridge.cloudBridge({folder,safeStorage,repo:()=>local});
 await desktop.connect({origin,key:env.ALHAMD_ADMIN_KEY});
 assert.equal(desktop.status().connected,true);
 assert(!fs.readFileSync(path.join(folder,'cloud-link.json'),'utf8').includes(env.ALHAMD_ADMIN_KEY));
 await desktop.publish(true);
 assert.equal((await request('/api/order',{body:form(key())})).status,201);
 await desktop.pull();
 await desktop.pull();
 assert.equal(local.list().length,1);
 assert.equal(local.list()[0].quote.total,40000);
 await desktop.update(local.list()[0],'received');
 assert.equal(local.list()[0].status,'received');
 await desktop.publish(false);
 assert.equal((await request('/api/order',{body:form(key())})).status,503);
});

test('catalog sizes load photos and use the linked stock pricing rules',async t=>{
 const {sql,env,request,key}=setup();
 t.after(()=>sql.close());
 const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO++D+sAAAAASUVORK5CYII=';
 const categories=inventoryPricing.resolveInventoryPricing([{
  ...catalog.categories[0],image,sections:[{value:'16 × 22',image,stockId:'stock-small'},{value:'20 × 30',stockId:'stock-large'}],
  fields:[{id:'size',label:'المقاس',options:['16 × 22','20 × 30']},
   {id:'quantity',label:'الكمية',options:['50','100']},
   {id:'inks',label:'عدد الألوان',options:['1','2','3','4'],additions:[{value:'2',cents:100},{value:'3',cents:0},{value:'4',cents:200}]},
   {id:'sides',label:'الوجه',options:['وجه واحد','وجهين','3 أوجه'],incremental:true,additions:[{value:'2',cents:70},{value:'3',cents:40}]}]
 }],{items:[{id:'stock-small'},{id:'stock-large'}],pricing149:[
  {ref:'stock:stock-small',tiers:[{min:50,max:99,price:3},{min:120,max:null,price:2.5}],extraColor:.25,back:.5,setup:5,minimum:205},
  {ref:'stock:stock-large',tiers:[{min:50,max:null,price:7}]}]});
 assert.equal((await request('/api/admin/catalog',{key:env.ALHAMD_ADMIN_KEY,body:{...catalog,categories}})).status,200);
 const site=await request('/api/catalog'),category=site.payload.categories[0];
 assert(category.image.startsWith('/api/catalog-image?'));
 assert.equal(category.sections[0].quantityEntry,'number');
 assert(!JSON.stringify(site.payload).includes('stock-small'));
 assert(!JSON.stringify(site.payload).includes('data:image'));
 const file=await worker.fetch(new Request('https://portal.test'+category.sections[0].image),env);
 assert.equal(file.headers.get('content-type'),'image/png');
 assert.deepEqual(Buffer.from(await file.arrayBuffer()),Buffer.from(image.split(',')[1],'base64'));
 const pick={category:'bags',qty:75,selection:{size:'16 × 22',inks:'4',sides:'3 أوجه'}};
 const quote=body=>request('/api/quote',{body:{...body,revision:1}});
 assert.equal((await quote(pick)).payload.total,53750);
 assert.equal((await quote({...pick,qty:100})).payload.total,null);
 assert.equal((await quote({...pick,qty:50,selection:{...pick.selection,inks:'1',sides:'وجه واحد'}})).payload.total,20500);
 assert.equal((await quote({...pick,selection:{...pick.selection,size:'20 × 30',inks:'1',sides:'وجه واحد'}})).payload.total,52500);
 const order=await request('/api/order',{body:{...form(key()),lines:[pick]}});
 assert.equal(order.status,201);
 assert.equal(order.payload.total,53750);
 const changes=await request('/api/admin/changes?after=0',{key:env.ALHAMD_ADMIN_KEY});
 assert.equal(changes.payload.changes[0].order.lines[0].stockId,'stock-small');
});

test('hierarchical cloud cards preserve stock pricing, exact ink names, frozen orders and mobile feed',async t=>{
 const {sql,env,request,key}=setup();t.after(()=>sql.close());
 const group=(id,name,parentId='')=>({id,name,parentId,kind:'group',enabled:true,fields:[],rates:[]});
 const leaf={...catalog.categories[0],id:'small',name:'16×22',parentId:'inside',kind:'service',quantityMode:'options',stockId:'small-stock',
  fields:catalog.categories[0].fields.map(f=>f.id==='quantity'?{...f,options:['100','500']}:f)};
 const categories=inventoryPricing.resolveInventoryPricing([group('bags','شنط قماش'),group('inside','يد داخلية','bags'),leaf],{items:[{id:'small-stock'}],pricing149:[{ref:'stock:small-stock',tiers:[{min:100,max:null,price:2}],extraColor:.5,back:1,setup:5}]});
 assert.equal((await request('/api/admin/ping',{key:env.ALHAMD_ADMIN_KEY})).payload.catalogVersion,3);
 assert.equal((await request('/api/admin/catalog',{key:env.ALHAMD_ADMIN_KEY,body:{...catalog,categories}})).status,200);
 const publicCatalog=(await request('/api/catalog')).payload;assert.deepEqual(publicCatalog.categories.map(c=>c.id),['bags','inside','small']);assert.equal(publicCatalog.categories[2].parentId,'inside');assert(!JSON.stringify(publicCatalog).includes('small-stock'));
 const pick={...selections,category:'small'};
 assert.equal((await request('/api/quote',{body:{...pick,revision:1}})).payload.total,40500);
 assert.equal((await request('/api/quote',{body:{...pick,qty:200,revision:1}})).status,400);
 const placed=await request('/api/order',{body:{...form(key()),lines:[pick]}});assert.equal(placed.status,201);assert.match(placed.payload.lines[0].spec,/شنط قماش \/ يد داخلية \/ 16×22/);
 const feed=(await request('/api/mobile/feed?after=0',{key:env.ALHAMD_MOBILE_KEY})).payload;assert.equal(feed.orders[0].total,40500);assert.equal(feed.orders[0].products[0].name,'شنط قماش / يد داخلية / 16×22');
 const changes=(await request('/api/admin/changes?after=0',{key:env.ALHAMD_ADMIN_KEY})).payload;assert.equal(changes.changes[0].order.lines[0].stockId,'small-stock');
 categories[0].enabled=false;await request('/api/admin/catalog',{key:env.ALHAMD_ADMIN_KEY,body:{...catalog,categories}});
 assert.deepEqual((await request('/api/catalog')).payload.categories,[]);assert.equal((await request('/api/quote',{body:{...pick,revision:2}})).status,400);
});

test('old cloud catalog protocol rejects hierarchy publishing before sending any changed catalog',async t=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'old-cloud-catalog-'));let writes=0;const originalFetch=globalThis.fetch;
 t.after(()=>{globalThis.fetch=originalFetch;fs.rmSync(folder,{recursive:true,force:true});});
 globalThis.fetch=async(url,options)=>{if(url.endsWith('/ping'))return Response.json({catalogVersion:2});writes++;return Response.json({revision:1});};
 const safeStorage={isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(s),decryptString:b=>b.toString()};
 const desktop=bridge.cloudBridge({folder,safeStorage,repo:()=>({catalog:()=>({...catalog,categories:[{...catalog.categories[0],kind:'service',quantityMode:'options'}]})})});
 await desktop.connect({origin:'https://alhamd-orders.test-shop.workers.dev',key:'a'.repeat(64)});await assert.rejects(desktop.publish(true),/حدّث بوابة/);assert.equal(writes,0);
});

test('editing an online order requires the owner key, keeps price snapshots, and rejects stale or accounting-linked edits',async t=>{
 const {sql,env,request,key}=setup();t.after(()=>sql.close());
 await request('/api/admin/catalog',{body:catalog,key:env.ALHAMD_ADMIN_KEY});
 await request('/api/order',{body:form(key())});
 let snapshot=(await request('/api/admin/changes',{key:env.ALHAMD_ADMIN_KEY})).payload.changes[0];
 const patch={id:snapshot.id,version:snapshot.version,action:'edit',name:'اسم جديد',phone:'01100000000',notes:'موعد جديد',address:'',deliveryDate:'2038-06-02',deliveryMode:'pickup'};
 assert.equal((await request('/api/admin/order',{body:patch,key:env.ALHAMD_MOBILE_KEY})).status,401);
 const changed=await request('/api/admin/order',{body:patch,key:env.ALHAMD_ADMIN_KEY});
 assert.equal(changed.status,200);assert.equal(changed.payload.order.name,'اسم جديد');assert.equal(changed.payload.order.status,snapshot.order.status);
 assert.deepEqual(changed.payload.order.lines,snapshot.order.lines);assert.deepEqual(changed.payload.order.quote,snapshot.order.quote);
 assert.equal((await request('/api/admin/order',{body:patch,key:env.ALHAMD_ADMIN_KEY})).status,409);
 snapshot=changed.payload;
 const linked=await request('/api/admin/order',{body:{id:snapshot.id,version:snapshot.version,action:'link'},key:env.ALHAMD_ADMIN_KEY});assert.equal(linked.status,200);
 assert.equal((await request('/api/admin/order',{body:{...patch,version:linked.payload.version},key:env.ALHAMD_ADMIN_KEY})).status,409);
});
