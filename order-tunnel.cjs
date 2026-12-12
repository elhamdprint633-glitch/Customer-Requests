'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');

const tryHost = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.trycloudflare\.com$/;
const downloads = 'https://developers.cloudflare.com/tunnel/downloads/';

function onlineHost(folder) {
  try {
    const {host, owner, tunnel} = JSON.parse(fs.readFileSync(path.join(folder,'temporary-link.json'),'utf8'));
    if (!tryHost.test(host) || !Number.isSafeInteger(owner) || owner<1 || !Number.isSafeInteger(tunnel) || tunnel<1) return null;
    process.kill(owner,0);
    process.kill(tunnel,0);
    return host;
  } catch { return null; }
}

function createTunnel(folder, port) {
  const stateFile=path.join(folder,'temporary-link.json');
  const privateConfig=path.join(folder,'cloudflared-test.yml');
  let running=null, host='', error='', timer;
  function clear() {
    clearTimeout(timer);
    host='';
    fs.rmSync(stateFile,{force:true});
  }
  function stop() {
    const child=running;
    running=null;
    clear();
    if(child)child.kill();
  }
  function start(executable) {
    if(running)return;
    fs.mkdirSync(folder,{recursive:true});
    clear();
    fs.writeFileSync(privateConfig,'{}\n',{mode:0o600});
    error='';
    const child=spawn(executable, ['tunnel','--config',privateConfig,'--url','http://127.0.0.1:'+port],
      {windowsHide:true,stdio:['ignore','pipe','pipe']});
    running=child;
    let report='';
    function output(chunk){
      if(running!==child||host)return;
      report=(report+String(chunk)).slice(-12000);
      for(const part of report.split('\n').slice(0,-1)){
        const match=part.match(/https:\/\/([a-z0-9-]+\.trycloudflare\.com)(?=[ /|\r]|$)/);
        if(!match||!tryHost.test(match[1]))continue;
        try{
          const temp=stateFile+'.'+process.pid+'.tmp';
          fs.writeFileSync(temp,JSON.stringify({host:match[1],owner:process.pid,tunnel:child.pid}),{mode:0o600});
          fs.renameSync(temp,stateFile);
          host=match[1];clearTimeout(timer);
        }catch{error='تعذر حفظ رابط الاختبار.';stop();}
        break;
      }
    }
    child.stdout.on('data',output);
    child.stderr.on('data',output);
    child.once('error',reason=>{
      if(running!==child)return;
      error=reason.code==='ENOENT'?'ثبّت cloudflared أو اختَر ملفه ثم أعد المحاولة.':'تعذّر تشغيل cloudflared.';
      stop();
    });
    child.once('exit',()=>{
      if(running!==child)return;
      error=host?'توقّف رابط الاختبار. شغّله مرة أخرى عند الحاجة.':'تعذّر الحصول على الرابط. راجع اتصال الإنترنت أو حدّث cloudflared.';
      stop();
    });
    timer=setTimeout(()=>{
      if(running!==child||host)return;
      error='لم يتم توليد رابط الاختبار في الوقت المتوقع. راجع اتصال الإنترنت ثم أعد المحاولة.';
      stop();
    },55000);
  }
  return {
    start, stop,
    info:()=>({status:error||(host?'رابط الاختبار جاهز.':running?'جارٍ إنشاء رابط اختبار…':'رابط الاختبار متوقف.'),running:!!running,url:host?'https://'+host:''})
  };
}

module.exports={onlineHost,createTunnel,downloads};
