'use strict';
if(process.argv.includes('--customer-orders-host')){
 const folder=process.argv.find(s=>s.startsWith('--order-data='))?.slice('--order-data='.length);
 require('./order-worker.cjs').run(require('electron').app,folder,require('node:path').join(__dirname,'assets','customer-orders'));
 return;
}
const {app,BrowserWindow,ipcMain,dialog,Menu,nativeImage,clipboard,ClipboardItem,shell,protocol,safeStorage}=require('electron');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{pathToFileURL}=require('node:url');
const {SCHEME,APP_URL,assetURL,serve}=require('./app-protocol.cjs');
protocol.registerSchemesAsPrivileged([{scheme:SCHEME,privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}}]);
const {Store}=require('./store.cjs');
const {AdminRecovery}=require('./admin-recovery.cjs');
const Backup166=require('./backup-crypto-166.cjs');
const Permissions166=require('./server-permissions-166.cjs');
const {pinHash,verifyPin,isPinHash,migrateLegacyPins,PersistentPinLimiter}=require('./security-152.cjs');
const {safeTitle}=require('./document-names.js');
app.disableHardwareAcceleration();
const {Resources}=require('./resource-manager.cjs');
const {LanSyncServer}=require('./lan-sync-server.cjs');
if (!(process.env.ALHAMD_QA_DATA && !app.isPackaged)) app.enableSandbox();
const {resolveDatabaseKey,createSessionTracker,portableBackupStatus}=require('./database-key-guard.cjs');
let win,store,resources,lanServer,config={},dataDir,configPath,pinLimiter,adminRecovery;
const desktopSession=createSessionTracker();
let deviceBackupKey=null,startupBackupWarning="";
function sessionOk(userId,renew=true){return desktopSession.check(userId,renew);}
function requireAdminSession(renew=true){
 if(!sessionOk(null,renew))throw Error('سجّل الدخول أولاً باستخدام PIN المدير.');
 const state=JSON.parse(store.load()||'{}');
 if(!(state.users||[]).some(u=>String(u.id)===String(desktopSession.currentUserId())&&u.role==='admin'))throw Error('هذه العملية متاحة للمدير فقط.');
 return state;
}
function protectDatabaseKey(){
 return resolveDatabaseKey({dataDir,safeStorage,isPackaged:app.isPackaged,platform:process.platform,atomic});
}
try {
 require('./portable-profile.cjs').configurePortableProfile(app);
} catch (error) {
 app.whenReady().then(()=>{dialog.showErrorBox('الحمد برنت — النسخة المحمولة',error.message);app.exit(1);});
 return;
}
if (process.env.ALHAMD_QA_DATA && !app.isPackaged) app.setPath('userData', process.env.ALHAMD_QA_DATA);
const single=(process.env.ALHAMD_QA_DATA && !app.isPackaged) ? true : app.requestSingleInstanceLock();if(!single){app.quit();}else{app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});app.whenReady().then(start).catch(e=>{dialog.showErrorBox('الحمد برنت — تعذر بدء التشغيل',e.message+'\nلم يتم تصفير بياناتك. احتفظ بمجلد البيانات وتواصل للدعم.');app.quit();});}
const { atomic } = require('./atomic-file.cjs');
const retention=require('./backup-retention.cjs');
function cleanAfterBackup(file,text){
 try{retention.pruneAfterWrite(path.dirname(file),path.basename(file),text,deviceBackupKey,config.backupRetention);}
 catch(error){console.warn('Backup retention deferred:',error.message);return 'تم حفظ النسخة وتعذر إكمال تنظيف النسخ القديمة';}
 return '';
}
function formatStamp12h(d=new Date()){const yyyy=d.getFullYear(),mm=String(d.getMonth()+1).padStart(2,'0'),dd=String(d.getDate()).padStart(2,'0');let h=d.getHours();const period=h>=12?'م':'ص';h=h%12||12;return `${yyyy}-${mm}-${dd}_${String(h).padStart(2,'0')}-${String(d.getMinutes()).padStart(2,'0')}-${String(d.getSeconds()).padStart(2,'0')}_${period}`;}
function snapshot(text,reason='manual'){text=store?.backupState650()||text;JSON.parse(text);const dir=config.backupFolder||path.join(dataDir,'Backups');fs.mkdirSync(dir,{recursive:true});const cleanReason=String(reason).replace(/[^a-z-]/gi,'')||'manual';const prefix=reason==='daily'?'Alhamd-daily-':'الحمد_برنت_نسخة_'+cleanReason+'_';const file=path.join(dir,prefix+formatStamp12h(new Date())+'.alhbak');atomic(file,require('./backup-stream-650.cjs').encrypt(text,{secret:deviceBackupKey}));if(reason==='daily')cleanAfterBackup(file,text);return {ok:true,path:file};}
function verifyStoredPin(userId,pin,adminOnly=false,desktopSessionFlag=false){
 const cleanPin=String(pin??'').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776)).trim();
 const lockKey=adminOnly?'admin-security':'user:'+String(userId||'');
 const allUsers=store.readCollection('users');
 let state;
 let candidates=adminOnly?allUsers.filter(u=>u.role==='admin'):allUsers.filter(u=>!userId||u.id===userId);
 if(!candidates.length&&adminOnly)return {ok:false,error:'لا يوجد مدير مسجل',revision:store.revision};
 const locked=pinLimiter.status(lockKey);if(locked.locked)return {ok:false,lockedMs:locked.lockedMs,revision:store.revision};
 let matched=candidates.find(u=>verifyPin(cleanPin,u.pin));
 if(!matched&&allUsers.length===0&&cleanPin==='1234'){
  matched={id:userId||'u_admin',name:'المدير العام',role:'admin',pin:'1234'};
 }
 if(!matched){
  const status=pinLimiter.fail(lockKey);return {ok:false,lockedMs:status.lockedMs,failures:status.failures,revision:store.revision};
 }
 pinLimiter.success(lockKey);
 const migration=migrateLegacyPins(allUsers);
 if(migration.changed){state=JSON.parse(store.load()||'{}');state.users=allUsers;}
 if(migration.changed){
  store.save(JSON.stringify(state),store.revision,{restore:true});
  const day=new Date().toISOString().slice(0,10),remaining=(state.users||[]).some(u=>u.pin!==null&&u.pin!==undefined&&u.pin!==''&&!isPinHash(u.pin));
  if(!remaining&&config.lastDaily!==day){try{snapshot(store.load(),'daily');config.lastDaily=day;atomic(configPath,JSON.stringify(config));}catch(error){console.warn('Daily backup deferred after PIN migration:',error.message);}}
 }
 if(desktopSessionFlag&&!adminOnly){desktopSession.login(matched.id);}
 return {ok:true,userId:matched.id,revision:store.revision,migrated:migration.changed,resetPinCount:migration.reset};
}
function allowed(event){const mainUrl=APP_URL;if(!win||event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame||event.senderFrame.url!==mainUrl)throw Error('غير مصرح');}
function sync(name,fn){ipcMain.on(name,(event,...args)=>{try{allowed(event);event.returnValue={ok:true,value:fn(...args)};}catch(e){event.returnValue={ok:false,error:e.message};}});}

function printCSS(){return ['assets/tailwind.css','assets/fonts.css','assets/fontawesome/css/all.min.css','assets/upgrade-v12.css','operations-149.css'].map(file=>{const base=path.dirname(path.join(__dirname,file));return fs.readFileSync(path.join(__dirname,file),'utf8').replace(/url\((['"]?)([^)'"\s]+)\1\)/g,(all,q,url)=>url.startsWith('data:')?all:`url("${assetURL(path.relative(__dirname,path.resolve(base,url)))}")`);}).join('\n');}
function backupHistory(){const dir=config.backupFolder||path.join(dataDir,'Backups');if(!fs.existsSync(dir))return [];return fs.readdirSync(dir).filter(n=>(n.endsWith('.json')||n.endsWith('.alhbak')||n.endsWith('.zip'))&&(n.startsWith('Alhamd-')||n.startsWith('الحمد_برنت'))).map(name=>({filename:name,timestamp:fs.statSync(path.join(dir,name)).mtime.toISOString(),reason:name.includes('before-cleanup')?'قبل التنظيف':name.includes('before-restore')?'قبل الاسترجاع':name.includes('daily')?'يومي':'تلقائي'})).sort((a,b)=>b.timestamp.localeCompare(a.timestamp)).slice(0,20);}

function start(){
 for(const file of ['index.html','preload.cjs','assets/tailwind.css','assets/fonts.css'])if(!fs.existsSync(path.join(__dirname,file)))throw Error('ملف مفقود من حزمة البرنامج: '+file);
 protocol.handle(SCHEME,request=>serve(request,__dirname));
 app.setName('Alhamd Print');dataDir=app.getPath('userData');fs.mkdirSync(dataDir,{recursive:true});configPath=path.join(dataDir,'desktop-config.json');if(fs.existsSync(configPath))config=JSON.parse(fs.readFileSync(configPath,'utf8'));
 win=new BrowserWindow({width:1400,height:920,minWidth:800,minHeight:500,show:false,title:'الحمد برنت',icon:path.join(__dirname,'assets/icon.png'),backgroundColor:'#0f172a',webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,webviewTag:false,devTools:!app.isPackaged,spellcheck:false}});
 const databaseKey=protectDatabaseKey();deviceBackupKey=databaseKey;
 store=new Store(path.join(dataDir,'alhamd.sqlite'),{encryptionKey:databaseKey});
 const migration650=JSON.parse(store.load()||'null');if(migration650&&require('./permissions-650.js').migrate(migration650))store.save(JSON.stringify(migration650),store.revision,{restore:true});
 pinLimiter=new PersistentPinLimiter(path.join(dataDir,'pin-attempts.json'));
 adminRecovery=new AdminRecovery(dataDir);
 require('./operations-native-149.cjs').install({ipcMain,dialog,shell,allowed,store,dataDir,getWin:()=>win,getResources:()=>resources,backupDir:()=>config.backupFolder||path.join(dataDir,'Backups'),snapshot,getDeviceBackupKey:()=>deviceBackupKey,isSessionAuthenticated:(id)=>sessionOk(id),onPortableBackupSaved:()=>{config.lastPortableBackupAt=new Date().toISOString();atomic(configPath,JSON.stringify(config));}});
 const ordersManager=require('./order-manager.cjs').install({
  root:dataDir,runtime:__dirname,authorize:requireAdminSession,valid:()=>sessionOk(null,false),getWin:()=>win,store,
  openInvoice:async(id,paid)=>{
   if(!/^q_web_[a-f0-9]{32}$/.test(id)||!win||win.isDestroyed())throw Error('تعذّر فتح محرّر الفاتورة.');
   const request=JSON.stringify({id,paid});
   const opened=await win.webContents.executeJavaScript(`(async()=>{
    const request=${request};
    const quote=()=>appState.quotes?.find(q=>q.id===request.id);
    for(let pass=0;pass<25&&!quote();pass++)await new Promise(r=>setTimeout(r,40));
    if(appState.isLocked||!quote()||!can('inv_create')||!can('quote_convert'))return 'المسودة محفوظة. افتحها من عروض الأسعار والمسودات.';
    const composer=gid('salesComposer');
    if(composer&&!composer.classList.contains('hidden')){
     if(QUOTE_SRC===request.id)return '';
     const lines=readSale().lines;
     if(EDIT.order||QUOTE_SRC||lines.some(line=>line.desc||Number(line.price)>0))return 'عندك فاتورة مفتوحة. احفظها أو اقفلها، ثم افتح الطلب مرة أخرى.';
    }
    convertQuote(request.id);
    if(QUOTE_SRC!==request.id)return 'المسودة محفوظة. افتحها من عروض الأسعار والمسودات.';
    if(request.paid!==null){gid('salePaid').value=String(request.paid/100);calcSale();}
    return '';
   })()`);
   if(opened)throw Error(opened);
  },
  notify:()=>{if(win&&!win.isDestroyed()){const snap=store.loadSnapshot();win.webContents.send('lan-state-updated',{...snap,state:require('./renderer-state-650.cjs').project(snap.state,sessionOk(null,false),store.readRecord('users',desktopSession.currentUserId()))});}}
 });
 resources=new Resources(app,dataDir);
 lanServer=new LanSyncServer({appDir:__dirname,dataDir,store,verifyPin:(userId,pin,adminOnly)=>verifyStoredPin(userId,pin,adminOnly,false),onCommit:snapshot=>{if(win&&!win.isDestroyed())win.webContents.send('lan-state-updated',{...snapshot,state:require('./renderer-state-650.cjs').project(snapshot.state,sessionOk(null,false),store.readRecord('users',desktopSession.currentUserId()))});}});
 lanServer.customerOrders=(name,p,user)=>ordersManager.mobile(name,p,user);
 let cloudWorkspace;
 try {
  const {CloudWorkspace}=require('./cloud-workspace.cjs');
  cloudWorkspace=new CloudWorkspace({dataDir,safeStorage,lan:lanServer,credentials:ordersManager.cloudCredentials});
 } catch(error) {
  console.warn('Could not initialize cloud workspace:',error.name);
 }
 let editingCloudWorkspace=false;
 async function openCloudWorkspace(){
  if(editingCloudWorkspace)return;
  editingCloudWorkspace=true;
  try{
   requireAdminSession();
   if(!cloudWorkspace)throw Error('تعذّر فتح إعداد مزامنة الموبايل على الكمبيوتر.');
   const dialogResult=await dialog.showMessageBox(win,{
    type:'info',title:'مزامنة الموبايل عبر الإنترنت',message:'اربط الموبايل بدفتر الكمبيوتر عبر Cloudflare',
    detail:'انسخ كود الربط وألصقه في «الموبايل والاتصال ← ربط بالكمبيوتر» في تطبيق أندرويد. الكود خاص بالموبايل ومدته 10 دقائق.',
    buttons:['نسخ كود الربط','إلغاء اعتماد هواتف الإنترنت','إغلاق'],defaultId:0,cancelId:2
   });
   if(dialogResult.response===2)return;
   requireAdminSession();
   if(dialogResult.response===1){
    const result=await dialog.showMessageBox(win,{type:'question',message:'إلغاء اعتماد كل الهواتف المرتبطة عبر Cloudflare؟',
     buttons:['إلغاء الاعتماد','رجوع'],defaultId:1,cancelId:1});
    if(result.response!==0)return;
    requireAdminSession();
    cloudWorkspace.revoke();
    void cloudWorkspace.tick();
    return;
   }
   const bundle=await cloudWorkspace.invite();
   clipboard.writeText(bundle);
   await dialog.showMessageBox(win,{type:'info',message:'اتنسخ كود المزامنة',detail:'الصق الكود بالكامل في تطبيق «الحمد برنت» على الموبايل خلال 10 دقائق.'});
  }catch(error){dialog.showErrorBox('مزامنة الموبايل عبر الإنترنت',error.message);}
  finally{editingCloudWorkspace=false;}
 }
 const Tailscale413=require('./tailscale-mobile413.cjs');
 const directMobile412=new (require('./direct-mobile412.cjs').DirectMobile412)({dataDir,lan:lanServer,safeStorage});
 if(!directMobile412.config.migratedTailscale413){if(directMobile412.config.mode!=='tailscale')directMobile412.config.autoStart=false;directMobile412.config.migratedTailscale413=true;directMobile412.persist();}
 ipcMain.handle('direct-mobile-info412',event=>{allowed(event);requireAdminSession();return directMobile412.info(true);});
 ipcMain.handle('tailscale-info413',async event=>{allowed(event);requireAdminSession();return Tailscale413.status();});
 ipcMain.handle('tailscale-help413',async(event,target)=>{allowed(event);requireAdminSession();const url=Tailscale413.HELP[target];if(!url)throw Error('رابط غير مسموح');await shell.openExternal(url);return true;});
 ipcMain.handle('direct-mobile-start412',async(event,payload)=>{allowed(event);requireAdminSession();if(payload?.mode==='tailscale'){const status=await Tailscale413.status();if(!status.running||!status.ip)throw Error('افتح Tailscale وسجل الدخول وشغّل الاتصال أولًا');const endpoint='https://'+status.ip+':47822';if(directMobile412.server?.listening&&directMobile412.config.endpoint!==endpoint)directMobile412.close(false);if(lanServer.tls660){await new Promise(resolve=>lanServer.tls660.close(resolve));lanServer.tls660=null;}return directMobile412.start(endpoint,payload.autoStart,'tailscale');}if(lanServer.tls660){await new Promise(resolve=>lanServer.tls660.close(resolve));lanServer.tls660=null;}return directMobile412.start(payload.endpoint,payload.autoStart);});
 ipcMain.handle('direct-mobile-stop412',event=>{allowed(event);requireAdminSession();return directMobile412.close();});
 if(!directMobile412.config.keepPaired610){if(directMobile412.config.mode==='tailscale'&&directMobile412.config.endpoint&&lanServer.devices.length)directMobile412.config.autoStart=true;directMobile412.config.keepPaired610=true;directMobile412.persist();}
 const ensureLocalTLS660=async()=>{if(directMobile412.server?.listening)return;if(directMobile412.config.autoStart&&directMobile412.config.endpoint){if(lanServer.tls660){await new Promise(resolve=>lanServer.tls660.close(resolve));lanServer.tls660=null;}return directMobile412.start(directMobile412.config.endpoint,true,directMobile412.config.mode||'direct');}if(!lanServer.tls660?.listening)await lanServer.startLocalTLS660(safeStorage);};
 if(lanServer.settings610.autoStart)lanServer.start().then(ensureLocalTLS660).catch(e=>console.warn('Saved local link not started:',e.message));
 ipcMain.handle('pairing-copy702',async(event,payload)=>{allowed(event);requireAdminSession();const result=require('./pairing-copy-702.cjs').prepare(lanServer.info(true),directMobile412.info(true),payload);await clipboard.writeText(result.text);return result;});
 ipcMain.handle('link-status610',event=>{allowed(event);requireAdminSession();const local=lanServer.info(false),remote=directMobile412.info(false);return {local:local.enabled,remote:remote.enabled,storeError:!!lanServer.deviceReadError610,paired:local.paired,connected:(local.enabled||remote.enabled)?local.paired.filter(p=>p.connected610).length:0};});
 let reconnecting610=false;const reconnect610=setInterval(async()=>{if(reconnecting610)return;reconnecting610=true;try{if(lanServer.settings610.autoStart&&!lanServer.server?.listening)await lanServer.start();if(lanServer.settings610.autoStart&&!directMobile412.server?.listening&&!lanServer.tls660?.listening)await ensureLocalTLS660();if(directMobile412.config.autoStart&&directMobile412.config.endpoint&&!directMobile412.server?.listening)await directMobile412.start(directMobile412.config.endpoint,true,directMobile412.config.mode||'direct');}catch(error){console.warn('Saved phone connection waiting:',error.message);}finally{reconnecting610=false;}},20000);reconnect610.unref();
 app.on('before-quit',()=>{clearInterval(reconnect610);cloudWorkspace?.close();directMobile412.close(false);lanServer.close(false);});
 if(!lanServer.settings610.autoStart&&directMobile412.config.autoStart&&directMobile412.config.endpoint)directMobile412.start(directMobile412.config.endpoint,true,directMobile412.config.mode||'direct').catch(e=>console.warn('Direct mobile connection not started:',e.message));
 // Allow the lock screen to paint before reading and encrypting the full daily backup.
 function dailyBackupAfterStartup(){
  try{
   const day=new Date().toISOString().slice(0,10);
   if(config.lastDaily===day)return;
   const old=store.load();
   if(!old)return;
   const state=JSON.parse(old);
   if((state.users||[]).some(u=>u.pin!==null&&u.pin!==undefined&&u.pin!==''&&!isPinHash(u.pin)))return;
   snapshot(old,'daily');
   config.lastDaily=day;
   atomic(configPath,JSON.stringify(config));
  }catch(error){startupBackupWarning=error.message;console.warn('Daily backup unavailable:',error.message);}
 }
 require('./draft-ipc.cjs').registerDrafts({dataDir, store, atomic, sessionOk, desktopSession, sync});
 sync('db-load',()=>{const snapshot=store.loadSnapshot();return {...snapshot,state:require('./renderer-state-650.cjs').project(snapshot.state,sessionOk(),store.readRecord('users',desktopSession.currentUserId()))};});
 sync('pin-hash',(pin)=>pinHash(pin));
 sync('pin-verify',(userId,pin,adminOnly=false)=>verifyStoredPin(userId,pin,adminOnly,true));
 ipcMain.handle('pin-verify-async',(event,userId,pin,adminOnly=false)=>{
  allowed(event);
  const result=verifyStoredPin(userId,pin,adminOnly,true);
  if(result.ok&&!adminOnly){const snapshot=store.loadSnapshot();result.state=require('./renderer-state-650.cjs').project(snapshot.state,sessionOk(),store.readRecord('users',desktopSession.currentUserId()));}
  return result;
 });
 sync('recovery-status',()=>{const s=JSON.parse(store.load()||'{}'),u=(s.users||[]).find(u=>String(u.id)===String(adminRecovery.targetUserId()));return {configured:adminRecovery.configured(),needsReissue:adminRecovery.configured()&&!adminRecovery.matchesVerifier650(u?.pin,u?.id)};});
 sync('recovery-issue',(currentPin)=>{
  const check=verifyStoredPin(null,currentPin,true,false);
  if(!check.ok)throw Error(check.lockedMs?'حساب المدير مجمد مؤقتاً':'PIN المدير الحالي غير صحيح.');
  const state=JSON.parse(store.load()||'{}');
  const admin=(state.users||[]).find(u=>String(u.id)===String(check.userId)&&u.role==='admin');
  if(!admin)throw Error('حساب المدير غير موجود');
  const code=adminRecovery.issue(admin.pin,admin.id);
  return {code,warning:'احتفظ بالمفتاح خارج الكمبيوتر. لن يظهر هذا المفتاح مرة أخرى. إصدار مفتاح جديد يُبطل القديم.'};
 });
 sync('recovery-use',(code,newPin)=>{
  const status=pinLimiter.status('admin-recovery');
  if(status.locked)throw Error('تم إيقاف محاولات الاستعادة مؤقتاً.');
  const state=JSON.parse(store.load()||'{}');
  const admin=(state.users||[]).find(u=>String(u.id)===String(adminRecovery.targetUserId())&&u.role==='admin');
  if(!adminRecovery.verify(code,admin?.pin,admin?.id)){
   const next=pinLimiter.fail('admin-recovery');
   throw Error(next.lockedMs?'محاولات خاطئة كثيرة. جرب لاحقاً.':'مفتاح الاستعادة غير صحيح.');
  }
  if(!admin)throw Error('لا يوجد حساب مدير مسجل؛ لا يمكن إنشاء مدير بواسطة الاستعادة.');
  const normalized=require('./security-152.cjs').normalizePin(newPin);
  if(normalized==='1234')throw Error('اختر PIN جديداً غير 1234.');
  admin.pin=pinHash(normalized);admin.pinDefault=false;admin.pinNeedsReset=false;
  // Recovery consumes the existing secret; a fresh key must be issued after login.
  const revision=store.save(JSON.stringify(state),store.revision,{restore:true});
  try{fs.unlinkSync(adminRecovery.file);}catch(error){console.warn('Recovery key file cleanup deferred; it is already invalidated by the PIN verifier binding.',error.message);}
  pinLimiter.success('admin-recovery');pinLimiter.success('admin-security');pinLimiter.success('user:'+admin.id);
  desktopSession.clear();
  return {ok:true,revision};
 });
 sync('audit650-page',options=>{if(!sessionOk())throw Error('لا توجد صلاحية مراجعة السجل');const u=store.readRecord('users',desktopSession.currentUserId());if(!Permissions166.can(u,'audit_view'))throw Error('لا توجد صلاحية مراجعة السجل');return store.audit650(options);});
 sync('app-info',()=>({name:'الحمد برنت',version:app.getVersion(),backupWarning:startupBackupWarning,portableBackup:portableBackupStatus(config)}));
 sync('db-save',(text,revision)=>{
  const state=JSON.parse(text),existingRaw=store.load();if(state._public650)throw Error('سجّل الدخول لتحميل قاعدة البيانات قبل الحفظ');
  const bootstrap=!existingRaw||store.revision===0;
  if(!bootstrap){
   if(!sessionOk())throw Error('الجلسة غير معتمدة. أدخل PIN المستخدم أولاً ثم أعد العملية.');
   const prior=JSON.parse(existingRaw),user=(prior.users||[]).find(u=>String(u.id)===String(desktopSession.currentUserId()));
   require('./renderer-state-650.cjs').restoreHidden(prior,state,user);
   require('./commit-660.cjs').validate(prior,state,user,{dataDir});
  }
  // Do not silently retry with the current revision: that used to erase concurrent changes.
  if(bootstrap)require('./permissions-650.js').migrate(state);
  const next=store.save(JSON.stringify(state),revision,{auditDeletion:!bootstrap,priorState:existingRaw});
  if(state.shopSettings?.logo){try{const icon=nativeImage.createFromDataURL(state.shopSettings.logo);if(!icon.isEmpty())win.setIcon(icon);}catch{}}
  if(state.isLocked&&!bootstrap){desktopSession.clear();}
  return {revision:next};
 });
 sync('pair-scope650',scope=>{requireAdminSession();if(!['viewer-full','clients-only'].includes(scope))throw Error('نطاق ربط غير صالح');lanServer.settings610.pairScope650=scope;lanServer.persist610();return true;});
 sync('lan-status',()=>lanServer.info(false));
 sync('backup-retention-get',()=>retention.settings(config.backupRetention));
 sync('backup-retention-set',value=>{requireAdminSession();if(typeof value?.enabled!=='boolean'||!retention.daysAllowed.includes(value.days))throw Error('مدة احتفاظ غير صالحة');const updated={...config,backupRetention:retention.settings(value)};atomic(configPath,JSON.stringify(updated));config=updated;return updated.backupRetention;});
 sync('backup-folder',()=>config.backupFolder||path.join(dataDir,'Backups'));
 sync('snapshot',(text,reason)=>{requireAdminSession();return snapshot(store.load(),reason);});
 sync('print-css',printCSS);
 require('./image-service.cjs').install({ipcMain,app,BrowserWindow,dialog,allowed,store,getWin:()=>win,printCSS,safeTitle,isSessionAuthenticated:(id)=>sessionOk(id)});
 require('./document-clipboard-407.cjs').install({ipcMain,BrowserWindow,clipboard,nativeImage,ClipboardItem,allowed,store,printCSS,isSessionAuthenticated:(id)=>sessionOk(id)});
 sync('resources-list',()=>resources.list());
 sync('resources-config',c=>{requireAdminSession();return resources.saveConfig(c);});
 sync('resources-open',()=>{shell.openPath(resources.base);return resources.base;});
 sync('backup-history',()=>backupHistory());
 sync('compact-db',()=>{requireAdminSession();store.compact();return true;});
 ipcMain.handle('pick-backup',async event=>{allowed(event);requireAdminSession();const r=await dialog.showOpenDialog(win,{title:'اختر مجلد النسخ الاحتياطي',defaultPath:config.backupFolder||app.getPath('documents'),properties:['openDirectory','createDirectory']});if(r.canceled||!r.filePaths?.[0])return null;config.backupFolder=r.filePaths[0];atomic(configPath,JSON.stringify(config));return config.backupFolder;});
 ipcMain.handle('lan-start',async event=>{allowed(event);requireAdminSession();await lanServer.start();await ensureLocalTLS660();return lanServer.info(true);});
 ipcMain.handle('lan-stop',async event=>{allowed(event);requireAdminSession();lanServer.close();return lanServer.info(false);});
 ipcMain.handle('lan-revoke',async event=>{allowed(event);requireAdminSession();lanServer.revokeAll();directMobile412.rotate();return lanServer.info(false);});
 ipcMain.handle('write-backup',async(event,filename,text)=>{
  try{
   allowed(event);if(!sessionOk())throw Error('يجب تسجيل الدخول لإنشاء نسخة احتياطية.');
   // Never trust the renderer's supplied state; save exactly the last committed database snapshot.
   const committed=store.backupState650();if(!committed)throw Error('لا توجد بيانات محفوظة بعد.');
   const dir=config.backupFolder||path.join(dataDir,'Backups');fs.mkdirSync(dir,{recursive:true});
   const safeName='Alhamd-Auto-'+formatStamp12h(new Date())+'-'+crypto.randomBytes(3).toString('hex')+'.alhbak';
   atomic(path.join(dir,safeName),require('./backup-stream-650.cjs').encrypt(committed,{secret:deviceBackupKey}));const cleanupWarning=cleanAfterBackup(path.join(dir,safeName),committed);
   startupBackupWarning=cleanupWarning;return {ok:true,filename:safeName,cleanupWarning};
  }catch(e){return {ok:false,err:e.message};}
 });
 require('./document-export-ipc.cjs').registerDocumentExports({
   ipcMain, dialog, app, shell, BrowserWindow, allowed, sessionOk, store, printCSS, getWindow: () => win
 });
 win.webContents.session.setPermissionRequestHandler((_webContents,_permission,callback)=>callback(false));
 win.webContents.session.setPermissionCheckHandler(()=>false);
 win.webContents.on('will-navigate',(event,url)=>{if(url!==APP_URL)event.preventDefault();});
 win.webContents.on('will-redirect',(event,url)=>{if(url!==APP_URL)event.preventDefault();});
 win.webContents.on('will-attach-webview',event=>event.preventDefault());
 win.webContents.session.webRequest.onBeforeRequest((details,callback)=>callback({cancel:/^https?:/i.test(details.url)}));
 win.webContents.session.webRequest.onHeadersReceived((details,callback)=>{const headers={...(details.responseHeaders||{})};if(details.url===APP_URL){headers['Content-Security-Policy']=["default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-src 'none'"];headers['X-Content-Type-Options']=['nosniff'];headers['Referrer-Policy']=['no-referrer'];headers['X-Frame-Options']=['DENY'];}callback({responseHeaders:headers});});
 win.webContents.setWindowOpenHandler(({url})=>url==='about:blank'||url===''?{action:'allow',overrideBrowserWindowOptions:{width:1000,height:800,webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,devTools:!app.isPackaged,webviewTag:false,preload:undefined}}}:{action:'deny'});
 win.webContents.on('did-create-window',child=>{child.webContents.on('will-navigate',(event,url)=>{if(url!=='about:blank')event.preventDefault();});});
 win.webContents.on('render-process-gone',()=>dialog.showErrorBox('توقف عرض البرنامج','البيانات المحفوظة موجودة. أغلق البرنامج وافتحه مجدداً.'));
 const dispatch150=action=>win.webContents.executeJavaScript('window.App150?.dispatch('+JSON.stringify(action)+')');
 let lastZoom150=0;
 const zoom150=action=>{if(action==='fullscreen')return win.setFullScreen(!win.isFullScreen());if(action==='reset'){win.webContents.setZoomFactor(1);return;}if(Date.now()-lastZoom150<60)return;lastZoom150=Date.now();win.webContents.setZoomFactor(Math.max(.5,Math.min(2.5,Math.round((win.webContents.getZoomFactor()+(action==='in'?.1:-.1))*100)/100)));};
 ipcMain.on('zoom150',(event,action)=>{allowed(event);zoom150(action);});
 require('./shortcuts-151.cjs').install({ipcMain,allowed,store,getWin:()=>win});
 ipcMain.removeAllListeners('navigation-state');
 ipcMain.on('navigation-state',(e,back,forward)=>{allowed(e);const menu=Menu.getApplicationMenu();for(const [id,on] of [['navBack',back],['navForward',forward]]){const item=menu?.getMenuItemById(id);if(item)item.enabled=on===true;}});
 const navItem=(id,label,key,delta)=>({id,label,accelerator:key,enabled:false,click:()=>win.webContents.executeJavaScript('window.WorkspaceNavigation?.move('+delta+')')});
 Menu.setApplicationMenu(Menu.buildFromTemplate([
 {label:'ملف',submenu:[{label:'طلبات العملاء…',click:()=>ordersManager.open()},{label:'مزامنة الموبايل عبر الإنترنت…',click:()=>openCloudWorkspace()},{label:'فاتورة جديدة',click:()=>dispatch150('newInvoice')},{label:'حفظ',click:()=>dispatch150('save')},{label:'حفظ PDF',click:()=>dispatch150('pdf')},{label:'تصدير صورة PNG / JPG',click:()=>dispatch150('image')},{label:'طباعة',click:()=>dispatch150('print')},{label:'فتح مجلد الخطوط والشعار',click:()=>shell.openPath(resources.base)},{label:'فتح مجلد البيانات',click:()=>shell.openPath(dataDir)},{role:'quit',label:'خروج'}]},
 {label:'تحرير',submenu:[{role:'undo',label:'تراجع'},{role:'redo',label:'إعادة'},{role:'cut',label:'قص'},{role:'copy',label:'نسخ'},{role:'paste',label:'لصق'},{role:'selectAll',label:'تحديد الكل'}]},
 {label:'عرض',submenu:[{label:'تكبير',click:()=>zoom150('in')},{label:'تصغير',click:()=>zoom150('out')},{label:'الحجم الطبيعي',click:()=>zoom150('reset')},{label:'ملء الشاشة',click:()=>zoom150('fullscreen')}]},
 {label:'مساعدة',submenu:[{label:'دليل اختصارات لوحة المفاتيح',click:()=>dispatch150('guide')},{label:'تخصيص الاختصارات',click:()=>win.webContents.executeJavaScript('window.App150?.shortcutSettings()')},{label:'حول البرنامج',click:()=>win.webContents.executeJavaScript('window.openAboutProgram?.()')},{label:'سلامة البيانات وسجل العمليات',click:()=>win.webContents.executeJavaScript('window.showReviewCenter?.()')}]},
 navItem('navBack','←','Alt+Left',-1),navItem('navForward','→','Alt+Right',1)]));
 win.webContents.on('zoom-changed',(event,direction)=>{event.preventDefault();zoom150(direction==='in'?'in':'out');});
 const logFailure=(kind,detail)=>{try{fs.appendFileSync(path.join(dataDir,'startup.log'),new Date().toISOString()+' '+kind+' '+String(detail)+'\n');}catch{}};
 win.webContents.on('preload-error',(_e,_p,error)=>logFailure('preload',error.stack||error.message));
 win.webContents.on('did-fail-load',(_e,code,desc,url,isMain)=>{if(isMain){logFailure('load',code+' '+desc);dialog.showErrorBox('تعذر تحميل واجهة البرنامج',desc+'\nبياناتك محفوظة. أغلق البرنامج وأعد تشغيله.');}});
 if(process.env.ALHAMD_QA_DATA&&!app.isPackaged){win.webContents.on('console-message',(_e,...args)=>logFailure('console',JSON.stringify(args)));win.webContents.on('did-finish-load',()=>setTimeout(async()=>{try{if(process.env.ALHAMD_QA_SCENARIO){const result=await win.webContents.executeJavaScript(fs.readFileSync(process.env.ALHAMD_QA_SCENARIO_FILE||path.join(__dirname,'../tests/ui-scenario.js'),'utf8'));fs.writeFileSync(path.join(dataDir,'qa-scenario.json'),JSON.stringify(result));}const report=await win.webContents.executeJavaScript(`JSON.stringify({api:typeof window.api,update:typeof updateAllUI,state:typeof appState==='object',body:document.body.innerText.slice(0,250),error:window.__startupError||null})`);fs.writeFileSync(path.join(dataDir,'qa-ui.json'),report);const image=await win.webContents.capturePage();fs.writeFileSync(path.join(dataDir,'qa-ui.png'),image.toPNG());}catch(e){logFailure('qa',e.stack);}finally{if(process.env.ALHAMD_QA_EXIT)app.quit();}},2500));}
 win.once('ready-to-show',()=>{const backupTimer=setTimeout(dailyBackupAfterStartup,5000);backupTimer.unref();win.show();if(process.env.ALHAMD_QA_DATA&&!app.isPackaged&&process.env.ALHAMD_QA_WIDTH){win.setMinimumSize(320,240);win.setSize(Math.max(320,Number(process.env.ALHAMD_QA_WIDTH)||1000),Math.max(240,Number(process.env.ALHAMD_QA_HEIGHT)||680));win.webContents.setZoomFactor(Number(process.env.ALHAMD_QA_ZOOM)||1);}else win.maximize();});win.loadURL(APP_URL).catch(e=>{try{fs.appendFileSync(path.join(dataDir,'startup.log'),new Date().toISOString()+' '+e.stack+'\n');}catch{}});
}
app.on('window-all-closed',()=>app.quit());app.on('will-quit',()=>{if(lanServer)lanServer.close(false);if(store)store.close();app.exit(0);});
