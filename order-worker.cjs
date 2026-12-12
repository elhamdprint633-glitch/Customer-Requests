'use strict';
const fs=require('node:fs'),path=require('node:path');
const {onlineHost}=require('./order-tunnel.cjs');
const {Orders}=require('./order-store.cjs'),{PORT,createServer}=require('./order-server.cjs');
function run(app,dir,assets){
 if(!dir||!path.isAbsolute(dir)||!fs.existsSync(path.join(dir,'orders.sqlite'))){app.exit(1);return;}
 const profile=path.join(dir,'runtime');fs.mkdirSync(profile,{recursive:true});app.setPath('userData',profile);app.disableHardwareAcceleration();
 if(!app.requestSingleInstanceLock()){app.exit(0);return;}
 let db,server,lan,timer,busy=false;
 function status(ready,message){const dst=path.join(dir,'listener.json'),tmp=dst+'.'+process.pid+'.tmp';fs.writeFileSync(tmp,JSON.stringify({ready,message,pid:process.pid,at:Date.now()}));fs.renameSync(tmp,dst);}
 async function close(){if(server?.listening)await new Promise(r=>{server.close(r);server.closeAllConnections();});}
 async function tick(){if(busy)return;busy=true;try{const c=db.config();
  if(!c.enabled){clearInterval(timer);await close();status(false,'متوقف');app.quit();return;}
  if(!server?.listening||lan!==c.lan){await close();server=createServer(db,assets,()=>onlineHost(dir));await new Promise((ok,no)=>{server.once('error',no);server.listen(PORT,c.lan?'0.0.0.0':'127.0.0.1',ok);});lan=c.lan;}
  status(true,'بوابة الطلبات تستقبل الآن.');
 }catch(e){status(false,e.code==='EADDRINUSE'?'منفذ البوابة مستخدم في برنامج أو نسخة أخرى.':'تعذّر تشغيل الاستقبال.');}finally{busy=false;}}
 app.on('window-all-closed',()=>{});app.on('will-quit',()=>{clearInterval(timer);server?.close();db?.close();});
 app.whenReady().then(()=>{db=new Orders(path.join(dir,'orders.sqlite'));timer=setInterval(tick,3500);return tick();}).catch(()=>app.exit(1));
}
module.exports={run};
