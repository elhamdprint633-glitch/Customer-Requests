'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const {cloudBridge}=require('./order-cloud.cjs');
const {stockPricing,resolveInventoryPricing,syncCatalogPricing}=require('./order-inventory-pricing.cjs');
const {createTunnel,downloads}=require('./order-tunnel.cjs');
const {ORDERS_ADMIN_URL}=require('./app-protocol.cjs');
const {app,BrowserWindow,ipcMain,shell,dialog,clipboard,nativeImage,safeStorage}=require('electron');
const {Orders,dbPath,unpack}=require('./order-store.cjs'),{appendDraft,phoneKey,addClient}=require('./order-draft.cjs'),{PORT,ips}=require('./order-server.cjs');
function install({root,runtime,authorize,valid,getWin,store,notify,openInvoice=()=>{}}){
 const file=dbPath(root),dir=path.dirname(file),assets=path.join(runtime,'assets','customer-orders');
 const startup=process.platform==='win32'?path.join(app.getPath('appData'),'Microsoft','Windows','Start Menu','Programs','Startup','Alhamd-Orders-'+crypto.createHash('sha256').update(root).digest('hex').slice(0,8)+'.lnk'):null;
 const tunnel=createTunnel(dir,PORT);
 let db,win,showReady,last=0,cloudflared=null;
 const repo=()=>db||(db=new Orders(file));
 const cloud=cloudBridge({folder:dir,safeStorage,repo});
 let priceRevision=-1;
 function refreshPricing(){
  if(!fs.existsSync(file)||priceRevision===store.revision)return;
  const categories=repo().catalog().categories;
  if(categories.some(c=>c.stockId||c.sections?.some(s=>s.stockId)))syncCatalogPricing(repo(),JSON.parse(store.load()||'{}'));
  priceRevision=store.revision;
 }
 const priceTimer=setInterval(()=>{try{refreshPricing();}catch(e){console.warn('Catalog pricing:',e.message);}},3000);priceTimer.unref();
 const syncTimer=setInterval(()=>{if(cloud.status().connected)cloud.pull().catch(()=>{});},15000);
 syncTimer.unref();
 function launch(){if(Date.now()-last<1800)return;last=Date.now();const args=['--customer-orders-host','--order-data='+dir];const c=spawn(process.execPath,app.isPackaged?args:[app.getAppPath(),...args],{detached:true,windowsHide:true,stdio:'ignore'});c.on('error',()=>{});c.unref();}
 function health(){try{const h=JSON.parse(fs.readFileSync(path.join(dir,'listener.json')));if(Date.now()-h.at<16000){process.kill(h.pid,0);return h;}}catch{}return null;}
 function info(){const c=repo().config(),h=health(),test=tunnel.info(),online=cloud.status();return {status:c.enabled?(h?.message||'جارٍ فتح بوابة الطلبات…'):'الاستقبال متوقف.',auto:Boolean(startup&&fs.existsSync(startup)),test,online,urls:c.enabled?[c.publicUrl,test.url,...(c.lan?ips().map(ip=>'http://'+ip+':'+PORT):[]),'http://127.0.0.1:'+PORT,online.origin].filter(Boolean):[online.origin].filter(Boolean)};}
 function draft(p,state,remoteActor){
  if(p.invoice&&p.paid!==null&&p.paid!==undefined&&!Number.isSafeInteger(p.paid))throw Error('راجع المبلغ المحصّل.');
  const repoState=repo();
  return repoState.tx(()=>{
   const row=repoState.db.prepare('SELECT * FROM orders WHERE id=?').get(p.id),order=unpack(row);
   const id='q_web_'+row.token.slice(0,32);
   if(order.status==='cancel')throw Error('الطلب ملغي.');
   if(p.invoice&&(!order.quote||['price','offer'].includes(order.status)))throw Error('اعتماد السعر مطلوب قبل الفوترة.');
   let existing=(state.quotes||[]).find(q=>q.id===id);
   if(existing?.convertedId||existing?.convertedNo)throw Error('تم تحويل هذا الطلب إلى فاتورة بالفعل.');
   if(!p.invoice&&order.draftNo&&existing)return {no:order.draftNo,id,changed:false};
   const allowedTotal=existing&&!existing.portalAwaitingPrice?Math.round(Number(existing.total)*100):order.quote?.total;
   if(p.invoice&&p.paid!=null&&(p.paid<0||p.paid>allowedTotal))throw Error('راجع المبلغ المحصّل.');
   const user=(state.users||[]).find(v=>v.id===state.currentUser)?.name;
   if(!existing){
    const requestedItems=order.lines?p.items:[p.item||''];
    if(!Array.isArray(requestedItems)||requestedItems.length!==(order.lines?.length||1))throw Error('راجع أصناف المخزن المقابلة للبنود.');
    const items=requestedItems.map(id=>{
      const item=(state.items||[]).find(v=>v.id===id);
      if(id&&!item)throw Error('صنف المخزن غير متاح.');
      return item;
    });
    let client=(state.clients||[]).find(v=>v.id===p.client);
    if(p.client==='@new'){
     const same=(state.clients||[]).filter(c=>phoneKey(c.phone)===phoneKey(p.contact?.phone));
     if(same.length)throw Error('رقم الواتساب مسجل بالفعل. اختَر حساب العميل الموجود.');
     client=addClient(state,'c_web_'+row.token.slice(0,32),p.contact||{});
    }
    if(p.client!=='@cash'&&!client)throw Error('اختر حساب عميل أو أضف عميلاً جديدًا.');
    existing=appendDraft(state,order,id,user,client,items);
   }else if(p.invoice&&existing.portalAwaitingPrice&&order.quote){
    const lines=order.lines||[order];
    const unpriced=existing.portalUnpricedLines||[0];
    if(existing.lines.length===lines.length){
     unpriced.forEach(index=>{
       const line=existing.lines[index], priced=lines[index];
       if(line&&priced?.quote&&Number(line.amount)===0){
         line.amount=priced.quote.total/100;
         line.price=line.amount/line.qty;
       }
     });
     existing.subtotal=existing.lines.reduce((sum,line)=>sum+line.amount,0);
     existing.total=existing.remaining=existing.subtotal;
     existing.portalAwaitingPrice=false;
     delete existing.portalUnpricedLines;
    }
   }
   if(remoteActor){
    const canonical=JSON.parse(store.load()||'{}');
    for(const key of ['currentUser','isLocked','autoBackupConfig']){
     if(Object.hasOwn(canonical,key))state[key]=canonical[key];else delete state[key];
    }
   }
   store.save(JSON.stringify(state),store.revision);
   order.draftNo=existing.no;
   repoState.write(order);
   return {no:existing.no,id,changed:true};
  });
 }
 function withSalesReferences(row,state) {
  const order=unpack(row), draft=(state.quotes||[]).find(q=>q.id==='q_web_'+row.token.slice(0,32));
  return {...order,draftNo:draft?.no||null,invoiceNo:draft?.convertedNo||null,
    deletable:!order.draftNo&&!order.linked&&!draft&&['price','offer','art','received','cancel'].includes(order.status)};
 }
 async function execute(name,p,state,remoteActor){
  if(name==='ui-ready'){if(!remoteActor)showReady?.();return true;}
  const s=repo();let value;
  switch(name){
   case 'settings':value={config:s.catalog(),...info()};break;
   case 'info':value=info();break;
   case 'choices':value={clients:(state.clients||[]).map(({id,name})=>({id,name})),items:(state.items||[]).map(({id,name})=>({id,name})),matches:(state.clients||[]).filter(c=>c.phone).map(c=>({id:c.id,phone:phoneKey(c.phone)})),stockPricing:Object.fromEntries(stockPricing(state))};break;
   case 'list':{const before=Number.isSafeInteger(p)&&p>=0?p:0;value=s.db.prepare('SELECT * FROM orders WHERE (?=0 OR id<?) ORDER BY id DESC LIMIT 60').all(before,before).map(row=>withSalesReferences(row,state));break;}
   case 'save':{const c=s.set(Object.hasOwn(p,'categories')?{...p,categories:resolveInventoryPricing(p.categories,state)}:p);if(c.enabled)launch();else if(tunnel.info().running)tunnel.stop();
    if(startup){if(c.enabled&&p.auto){if(!shell.writeShortcutLink(startup,'create',{target:process.execPath,args:'--customer-orders-host "--order-data='+dir+'"',cwd:path.dirname(process.execPath),description:'استقبال طلبات الحمد برنت'}))throw Error('حُفظت الأسعار وتعذّر تسجيل بدء التشغيل مع ويندوز.');}else fs.rmSync(startup,{force:true});}value=true;break;}
   case 'cloud-connect':value=await cloud.connect(p);break;
   case 'cloud-pull':value=await cloud.pull();break;
   case 'cloud-publish':{
    const catalog=s.catalog();
    const categories=resolveInventoryPricing(catalog.categories,state);
    value=await cloud.publish(p===true,{...catalog,categories});break;
   }
   case 'create':value=s.createManual(p);break;
   case 'edit':
   case 'change':
   case 'remove': {
    const row=s.db.prepare('SELECT * FROM orders WHERE id=?').get(p.id),order=unpack(row);
    if(order.version!==p.version)throw Error('الطلب اتغيّر. حدّث الشاشة.');
    if(name==='change'&&p.action==='approve-manual'){
     if(order.source!=='staff'||order.portalCloud)throw Error('الاعتماد المباشر متاح للطلبات المسجلة بالمطبعة فقط.');
     value=s.change(p.id,p.version,'accept',p);break;
    }
    if(name==='change'&&p.action==='accept')throw Error('يعتمد العميل السعر من رابط المتابعة.');
    const linked=(state.quotes||[]).some(q=>q.id==='q_web_'+row.token.slice(0,32));
    if((name==='remove'||name==='edit')&&(order.draftNo||linked))throw Error('الطلب مرتبط بمسودة أو فاتورة.');
    if(order.portalCloud)value=await cloud.update(order,name==='change'?p.action:name,p);
    else value=name==='remove'?s.remove(p.id,p.version):name==='edit'?s.edit(p.id,p.version,p):s.change(p.id,p.version,p.action,p);
    break;
   }
   case 'draft': {
    const online=unpack(s.db.prepare('SELECT id,data FROM orders WHERE id=?').get(p.id));
    if(online.portalCloud&&!online.linked){
     if(p.invoice&&(!online.quote||['price','offer'].includes(online.status)))throw Error('اعتماد السعر مطلوب قبل الفوترة.');
     await cloud.update(online,'link');
    }
    const fresh=remoteActor?JSON.parse(store.load()||'{}'):authorize();if(remoteActor)fresh.currentUser=remoteActor;
    const result=draft(p,fresh,remoteActor);if(result.changed)notify();value=remoteActor?result:result.no;
    if(p.invoice&&!remoteActor){await openInvoice(result.id,p.paid??null);win?.close();}
    break;
   }
   case 'logo':
   case 'catalog-picture': {
    const isLogo=name==='logo';
    const chosen=await dialog.showOpenDialog(win,{title:isLogo?'اختر شعار المطبعة':'اختر صورة التصنيف أو المقاس',properties:['openFile'],filters:[{name:'الصور',extensions:['png','jpg','jpeg']}]});
    if(chosen.canceled)return {ok:true,value:null};
    authorize();
    const target=chosen.filePaths[0];
    if(fs.statSync(target).size>10*1024*1024||!/\.(png|jpe?g)$/i.test(target))throw Error('اختر PNG أو JPG بحجم أقصى 10 ميجابايت.');
    const image=nativeImage.createFromPath(target);
    if(image.isEmpty())throw Error('تعذّر قراءة الصورة.');
    const {width,height}=image.getSize();
    if(!isLogo){
     const resize=dimension=>image.resize(width>=height?{width:Math.min(width,dimension)}:{height:Math.min(height,dimension)});
     const png=resize(480).toPNG();
     if(png.length<=48000){value='data:image/png;base64,'+png.toString('base64');break;}
     for(const [dimension,quality] of [[480,78],[390,70],[300,60],[220,56]]){
      const jpeg=resize(dimension).toJPEG(quality);
      if(jpeg.length<=48000){value='data:image/jpeg;base64,'+jpeg.toString('base64');break;}
     }
     if(!value)throw Error('حجم الصورة كبير. اختر صورة أصغر.');
     break;
    }
    const max=Math.max(width,height);
    const resized=max>256?image.resize(width>=height?{width:256}:{height:256}):image;
    const png=resized.toPNG();
    const jpeg=resized.toJPEG(85);
    value=png.length<125000?'data:image/png;base64,'+png.toString('base64'):'data:image/jpeg;base64,'+jpeg.toString('base64');
    break;
   }
   case 'tunnel-help': await shell.openExternal(downloads);value=true;break;
   case 'tunnel-pick': {
     const selected=await dialog.showOpenDialog(win,{title:'اختَر ملف cloudflared.exe',properties:['openFile'],filters:[{name:'cloudflared',extensions:['exe']}]});
     if(selected.canceled)break;
     authorize();
     const candidate=selected.filePaths[0];
     if(!/^cloudflared(?:-windows-(?:amd64|arm64|386))?\.exe$/i.test(path.basename(candidate)))
       throw Error('اختَر ملف cloudflared الرسمي.');
     cloudflared=candidate;value=true;break;
   }
   case 'tunnel-start':
     if(!s.config().enabled||!health()?.ready)throw Error('فعّل استقبال الطلبات وانتظر جاهزية البوابة أولاً.');
     tunnel.start(cloudflared||'cloudflared');value=info();break;
   case 'tunnel-stop': tunnel.stop();value=info();break;
   case 'visit':if(!s.config().enabled||!health()?.ready)throw Error('فعّل الاستقبال وانتظر حالة الجاهزية.');await shell.openExternal('http://127.0.0.1:'+PORT+'/');value=true;break;
   case 'copy':if(!info().urls.includes(p))throw Error('رابط غير متاح.');clipboard.writeText(p);value=true;break;
   case 'qr':{if(!info().urls.includes(p)||p.startsWith('http://127.0.0.1:'))throw Error('اختر رابط شبكة المطبعة أو الرابط العام.');const QR=require(path.join(assets,'qr','index.js'));const code=new QR(-1,0);code.addData(p);code.make();value=code.modules;break;}
   default:throw Error('إجراء غير متاح.');
  }return value;
 }
 ipcMain.handle('customer-orders',async(e,name,p)=>{try{
  if(!win||win.isDestroyed()||e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==ORDERS_ADMIN_URL)throw Error('نافذة غير مصرح لها.');
  return {ok:true,value:await execute(name,p,authorize(name!=='info'))};
 }catch(e){return {ok:false,error:e.message};}});
 async function mobile(name,p,user){
  if(user?.role!=='admin')throw Object.assign(Error('إدارة طلبات العملاء متاحة للمدير فقط.'),{status:403});
  if(!['ui-ready','list','choices','create','edit','change','remove','draft','cloud-pull'].includes(name))throw Object.assign(Error('هذا الإعداد متاح على الكمبيوتر.'),{status:403});
  const state=JSON.parse(store.load()||'{}');state.currentUser=user.id;
  return execute(name,p,state,user.id);
 }
 function open(){
  try{
   authorize();
   if(win&&!win.isDestroyed()){if(win.isVisible())win.focus();return;}
   const parent=getWin();
   const panel=new BrowserWindow({
    parent,modal:true,show:false,title:'طلبات العملاء | الحمد برنت',width:1050,height:800,
    minWidth:640,minHeight:500,autoHideMenuBar:true,
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(runtime,'order-preload.cjs')}
   });
   win=panel;
   let failed=false,ready=false;
   const contents=panel.webContents;
   function reportFailure(reason){
    if(failed||win!==panel||panel.isDestroyed())return;
    failed=true;
    const detail=String(reason).slice(0,500);
    try{fs.appendFileSync(path.join(root,'startup.log'),new Date().toISOString()+' customer-orders '+detail+'\n');}catch{}
    panel.destroy();
    if(!parent.isDestroyed())dialog.showMessageBox(parent,{type:'error',title:'طلبات العملاء',message:'تعذّر فتح شاشة طلبات العملاء.',detail});
   }
   const deadline=setTimeout(()=>reportFailure('لم تكتمل تهيئة واجهة طلبات العملاء.'),30000);
   const sessionTimer=setInterval(()=>{if(!valid())panel.close();},2500);
   showReady=()=>{if(ready||failed||win!==panel)return;ready=true;clearTimeout(deadline);panel.show();};
   panel.on('closed',()=>{clearTimeout(deadline);clearInterval(sessionTimer);if(win===panel){win=null;showReady=null;}});
   panel.removeMenu();
   contents.setWindowOpenHandler(()=>({action:'deny'}));
   const guard=(event,dest)=>{if(dest!==ORDERS_ADMIN_URL)event.preventDefault();};
   contents.on('will-navigate',guard);
   contents.on('will-redirect',guard);
   contents.on('did-fail-load',(_event,code,description,_dest,isMain)=>{if(isMain)reportFailure(code+' '+description);});
   contents.on('preload-error',(_event,_file,error)=>reportFailure(error.message));
   contents.on('render-process-gone',(_event,details)=>reportFailure(details.reason));
   panel.loadURL(ORDERS_ADMIN_URL).catch(error=>reportFailure(error.message));
  }catch(e){dialog.showMessageBox(getWin(),{type:'info',message:e.message});}
 }
 if(fs.existsSync(file)){try{if(repo().config().enabled&&!health()?.ready)launch();}catch(e){console.warn('Portal startup:',e.message);}}
 app.on('will-quit',()=>{clearInterval(syncTimer);clearInterval(priceTimer);if(tunnel.info().running)tunnel.stop();db?.close();});return {open,mobile,cloudCredentials:cloud.credentials};
}
module.exports={install};
