/* Injected only into the Android APK's copy of the shared desktop renderer. */
(()=>{'use strict';if(!window.Native660)return;const listeners=new Set();let active=true,local700=JSON.parse(Native660.invoke('mode700','[]')).value?.local===true,prior700=null;
function decode(name,raw){const r=JSON.parse(raw);if(!r.ok){const e=Error(r.error);e.code=r.code;e.status=r.status||0;if(name==='save'||local700){e.name='MobileOperation660';e.expectedMobile660=true;}throw e;}return r.value;}
function call(name,...args){return decode(name,Native660.invoke(name,JSON.stringify(args)));}
const pinRequests=new Map();let pinRequestId=0;
window.receiveMobilePin10=(id,response)=>{
 const request=pinRequests.get(id);
 if(!request)return;
 pinRequests.delete(id);
 try{request.resolve(decode(request.command,response));}catch(error){request.reject(error);}
};
function auth(command,args) {
 if(typeof Native660.verifyPinAsync!=='function')return Promise.resolve().then(()=>call(command,...args));
 const id=++pinRequestId;
 return new Promise((resolve,reject)=>{
  pinRequests.set(id,{resolve,reject,command});
  try { Native660.verifyPinAsync(id,JSON.stringify(args),command); }
  catch(error) {pinRequests.delete(id);reject(error);}
 });
}
function rememberLogin(result) {
 if(result.ok&&typeof appState!=='undefined'){
  appState._public650=true;
  if(result.state)prior700=result.state;
 }
 return result;
}
function verifyPin(...args) {
 return auth('verifyPin',args).then(result=>args[2]?result:rememberLogin(result));
}
const api={nativeDesktop:true,remoteMobile660:!local700,localMobile700:local700,hashPin:pin=>call('hashPin',pin),load:()=>{const text=call('load');prior700=text||null;return text;},save:text=>{const next=JSON.parse(text);
 const mode=call('mode700');
 if(!next.isLocked&&mode.validate){
  if(!prior700)throw Error('أعد تسجيل الدخول قبل حفظ الدفتر');
  const validated=JSON.parse(text);
  const previous=JSON.parse(prior700);
  LocalGuard700.validate(previous,validated,previous.users?.find(u=>String(u.id)===String(next.currentUser)));
  if(mode.local)text=JSON.stringify(validated);
 }
 const r=call('save',text);
 if(!next.isLocked)prior700=r.state||text;if(r.state)queueMicrotask(()=>emit(r));return true;},verifyPin,deviceLogin702:(...args)=>auth('consumeDeviceLogin702',args).then(rememberLogin),appInfo:()=>call('appInfo'),resources:()=>[],folder:()=>null,backupHistory:()=>[],css:()=>call('css'),windowState:()=>({maximized:true}),recoveryStatus:()=>({hasRecoveryKey:false}),audit650Page:options=>call('audit650Page',options),invoiceDraft640Get:()=>call('invoiceDraft640Get'),invoiceDraft640Save:d=>call('invoiceDraft640Save',d),invoiceDraft640Clear:id=>call('invoiceDraft640Clear',id),onLanStateUpdated:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},onShortcut151:()=>()=>{},onWindowState:()=>()=>{},shortcutContext151:()=>{},linkStatus610:async()=>call('linkStatus610')};
for(const key of ['savePDF','saveExcel','saveImage','copyImage','copyDocumentImage','printHTML','openWhatsApp','opsAddAttachments','opsOpenAttachment','opsPickInvoiceEvidence157','opsOpenInvoiceEvidence157','opsPruneInvoiceEvidence157'])api[key]=async(...a)=>call(key,...a);
for(const key of ['snapshot','backupZip402','opsFullBackup','opsPortableBackup','opsRestoreBackup','opsVerifyBackup','writeAutoBackup','pickBackupFolder','compact','resourceConfig','openResources','issueRecoveryKey','recoverAdminPin','lanInfo','startLan','stopLan','revokeLanDevices','directMobileInfo412','directMobileStart412','directMobileStop412','tailscaleInfo413','tailscaleHelp413'])api[key]=()=>{const e=Error('استخدم هذه الوظيفة من الكمبيوتر الرئيسي. لم تتغير البيانات.');e.name='MobileOperation660';e.expectedMobile660=true;throw e;};
window.addEventListener('error',event=>{if(event.error?.expectedMobile660&&window.__stateReady){event.preventDefault();event.stopImmediatePropagation();window.showToast?.(event.error.message,'warning');}},true);
function backupState700(p){let value=p;for(let i=0;i<4;i++){if(typeof value==='string'){value=JSON.parse(value);continue;}if(value&&typeof value==='object'&&!Array.isArray(value)&&!Array.isArray(value.users)&&(value.state!==undefined||value.data!==undefined)){value=value.state??value.data;continue;}break;}if(!value||typeof value!=='object'||!Array.isArray(value.users)||!Array.isArray(value.orders))throw Error('الملف لا يحتوي دفتر حسابات صالحًا؛ لم تتغير البيانات');return normalizeState(value);}
const backupRequests=new Map();
let backupId=0;
window.receiveBackup700=(id,ok,value)=>{
 const request=backupRequests.get(id);
 if(!request)return;
 backupRequests.delete(id);
 if(ok)request.resolve(value);
 else request.reject(Error(value));
};
function pickBackup(password){
 return new Promise((resolve,reject)=>{
  const id=++backupId;
  backupRequests.set(id,{resolve,reject});
  try{Native660.pickBackupAsync(id,password||'');}
  catch(error){backupRequests.delete(id);reject(error);}
 });
}
if(local700){
 api.backupZip402=async password=>call('localBackup700',password);
 api.opsRestoreBackup=async password=>{
  const text=await pickBackup(password);
  if(!text)return {canceled:true};
  const next=backupState700(text);
  LocalGuard700.validate(null,next,null,true);
  return call('localRestore700',{state:next});
 };
 api.opsVerifyBackup=async password=>{
  const text=await pickBackup(password);
  if(!text)return {canceled:true};
  const next=backupState700(text);
  LocalGuard700.validate(null,next,null,true);
  return {ok:true,orders:next.orders.length,items:next.items.length,treasury:next.treasury.length};
 };
 api.saveExcel=async payload=>{
  const bytes=await Xlsx700.make(payload);
  let text='';
  for(let offset=0;offset<bytes.length;offset+=8192)text+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
  return call('download700','.xlsx',btoa(text));
 };
}
window.exportRejectedMobile700=async()=>{
 try{
  const password=await window.Backup402UI.secretDialog({creating:true,title:'نسخة مشفرة من المحاولة المرفوضة'});
  if(password===null)return;
  const result=call('rejectedBackup700',password);
  window.showToast?.('تم حفظ نسخة الاسترداد: '+result.name,'success');
 }catch(error){window.showToast?.(error.message,'warning');}
};
document.addEventListener('click',async e=>{const a=e.target.closest?.('a[download]');if(!a||!a.href.startsWith('blob:')&&!a.href.startsWith('data:'))return;e.preventDefault();try{const blob=await(await fetch(a.href)).blob(),reader=new FileReader();reader.onload=()=>{try{const ext='.'+a.download.split('.').pop().toLowerCase();call('download700',ext,String(reader.result).split(',')[1]);}catch(err){window.showToast?.(err.message,'danger');}};reader.readAsDataURL(blob);}catch(err){window.showToast?.(err.message,'danger');}},true);

window.api=api;function emit(r){if(!r.state)return;prior700=r.state;for(const fn of listeners)fn({state:r.state,revision:r.revision});}
function expired(){if(typeof appState!=='undefined'){window.InvoiceDraft640?.resetSession640?.();appState.isLocked=true;window.showLockScreen?.();window.showToast?.('انتهت جلسة الهاتف. أدخل PIN مجددًا؛ المسودة محفوظة.','warning');}}
function refresh(){if(!active||document.hidden||typeof appState==='undefined'||appState.isLocked)return;try{call('startPoll');}catch(e){if(e.code==='SESSION_EXPIRED')expired();}}
function receive(){const r=call('takePoll');if(r.changed)emit(r);}
window.Mobile660={refresh,receive,expired,suspend:value=>{active=!value;if(active)refresh();}};document.addEventListener('DOMContentLoaded',()=>{document.body.classList.add('mobile-native660');window.openLanSyncModal=()=>call('manage700');const settings=window.switchSettingsTab;if(typeof settings==='function')window.switchSettingsTab=function(id,...args){if(!local700&&['backupTab'].includes(id)){window.showToast?.('النسخ الكاملة لدفتر الكمبيوتر تُدار من الكمبيوتر الرئيسي.','info');return false;}return settings.call(this,id,...args);};const old=window.unlockSystem;if(typeof old==='function')window.unlockSystem=async function(...a){const r=await old.apply(this,a);if(!appState.isLocked)setTimeout(()=>{const target=window.mobileTarget660;window.mobileTarget660='';if(target==='new'&&!document.getElementById('draftRestore640'))newSale();else if(target?.startsWith('order:'))editSale(target.slice(6));},250);return r;};const style=document.createElement('style');style.textContent='body.mobile-native660 #sidebarMobileSyncBtn,body.mobile-native660 #connectionStatus610{display:none!important}body.mobile-native660 .tab-view{min-width:0!important}body.mobile-native660 button{touch-action:manipulation}body.mobile-native660 #globalSearchResults152{max-width:calc(100vw - 16px)!important}';style.textContent+='@media(max-width:700px){html body.mobile-native660 #saleLines .sale-line{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;min-width:0!important;width:100%!important;max-width:100%!important;gap:12px!important;padding:12px!important}html body.mobile-native660 #saleLines#saleLines .sale-line>div{grid-column:auto!important;grid-row:auto!important;min-width:0!important;max-width:100%!important;width:auto!important;display:block!important}html body.mobile-native660 #saleLines#saleLines .sale-line>div:first-child,html body.mobile-native660 #saleLines#saleLines .sale-line>div:has(.sl-notes){grid-column:1/-1!important}html body.mobile-native660 .sl-line-label{display:block!important;font-size:12px!important}html body.mobile-native660 #saleLines input,html body.mobile-native660 #saleLines select,html body.mobile-native660 #saleLines .choice404-input{min-height:40px!important;font-size:14px!important}html body.mobile-native660 #saleLines .sl-head-row163{flex-wrap:wrap!important;height:auto!important;min-height:28px!important}html body.mobile-native660 #salesComposer>div:first-child{flex-wrap:wrap!important;gap:6px!important}html body.mobile-native660 #saleLines .sl-notes{min-height:52px!important}html body.mobile-native660 #formSale{overflow:auto!important}}';if(!local700)style.textContent+='body.mobile-native660 [data-subtab="backupTab"]{display:none!important}';document.head.append(style);});setInterval(refresh,4000);
})();
