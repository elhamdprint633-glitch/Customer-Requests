import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';

const here=path.dirname(fileURLToPath(import.meta.url));
const configPath=path.join(here,'wrangler.jsonc');
const expected=JSON.parse(fs.readFileSync(configPath,'utf8'));
const database=expected.d1_databases[0].database_name;
const windows=process.platform==='win32';
const records=path.join(windows?(process.env.LOCALAPPDATA||os.homedir()):os.homedir(),windows?'Alhamd-CloudSetup':'.alhamd-cloud-setup');
const keyFile=path.join(records,'portal-keys.json');

function wrangler(args,{input,capture=false}={}){
 const cmd=windows?(process.env.ComSpec||'cmd.exe'):'npx';
 const invoke=windows?['/d','/s','/c','npx --yes wrangler@4 '+args.join(' ')]:['--yes','wrangler@4',...args];
 const result=spawnSync(cmd,invoke,{cwd:here,encoding:'utf8',input,stdio:[input==null?'inherit':'pipe',capture?'pipe':'inherit','inherit']});
 if(result.error||result.status!==0)throw Error('تعذّر إكمال أمر Cloudflare. راجع الرسالة أعلاه ثم أعد المحاولة.');
 return result.stdout||'';
}
function ownedKeys(){
 fs.mkdirSync(records,{recursive:true,mode:0o700});
 if(fs.existsSync(keyFile)){
  const old=JSON.parse(fs.readFileSync(keyFile,'utf8'));
  if(old.databaseId!==expected.d1_databases[0].database_id)throw Error('ملف مفاتيح سابق يخص قاعدة أخرى. احتفظ به باسم مختلف قبل إنشاء ربط جديد.');
  if(!/^[a-f0-9]{64}$/.test(old.desktop)||!/^[a-f0-9]{64}$/.test(old.phone)||old.desktop===old.phone)throw Error('ملف المفاتيح الموجود غير صالح.');
  return old;
 }
 const keys={databaseId:expected.d1_databases[0].database_id,desktop:randomBytes(32).toString('hex'),phone:randomBytes(32).toString('hex')};
 fs.writeFileSync(keyFile,JSON.stringify(keys,null,2),{flag:'wx',mode:0o600});
 return keys;
}
try{
 if(Number(process.versions.node.split('.')[0])<22)throw Error('استخدم Node.js 22 أو أحدث.');
 console.log('سجّل الدخول لحساب Cloudflare الخاص بالمطبعة من صفحة المتصفح.');
 wrangler(['login']);
 const databases=JSON.parse(wrangler(['d1','list','--json'],{capture:true}).trim());
 const existing=databases.find(item=>item.name===database);
 if(existing)expected.d1_databases[0].database_id=existing.uuid||existing.id;
 else {
  const result=wrangler(['d1','create','alhamd-orders'],{capture:true});
  expected.d1_databases[0].database_id=result.match(/database_id["']?\s*[:=]\s*["']([0-9a-f-]{36})/i)?.[1];
  if(!expected.d1_databases[0].database_id)throw Error('القاعدة اتطلب إنشاؤها. أعد التشغيل علشان يلتقط اسمها من الحساب.');
 }
 if(!/^[a-f0-9-]{36}$/i.test(expected.d1_databases[0].database_id||''))throw Error('معرف قاعدة Cloudflare D1 غير صالح.');
 fs.writeFileSync(configPath,JSON.stringify(expected,null,2)+'\n');
 const keys=ownedKeys();
 wrangler(['d1','migrations','apply','alhamd-orders','--remote']);
 const output=wrangler(['deploy'],{capture:true});
 console.log(output);
 const url=output.match(/https:\/\/alhamd-orders\.[a-z0-9-]+\.workers\.dev\b/i)?.[0];
 if(!url)throw Error('انشر رابط workers.dev لحسابك أولًا من إعدادات Worker، ثم أعد التشغيل.');
 wrangler(['secret','put','ALHAMD_ADMIN_KEY'],{input:keys.desktop+'\n'});
 wrangler(['secret','put','ALHAMD_MOBILE_KEY'],{input:keys.phone+'\n'});
 keys.url=url;
 fs.writeFileSync(keyFile,JSON.stringify(keys,null,2),{mode:0o600});
 console.log('رابط البوابة الثابت  '+url);
 console.log('ملف مفاتيح الربط الخاص بك  '+keyFile);
}catch(e){console.error(e.message);process.exitCode=1;}
