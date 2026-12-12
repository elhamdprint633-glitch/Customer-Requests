import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const here=path.dirname(fileURLToPath(import.meta.url));
try{
 if(Number(process.versions.node.split('.')[0])<22)throw Error('استخدم Node.js 22 أو أحدث.');
 const cfg=JSON.parse(fs.readFileSync(path.join(here,'wrangler.jsonc'),'utf8'));
 if(!/^[a-f0-9-]{36}$/i.test(cfg.d1_databases?.[0]?.database_id||''))throw Error('انسخ ملف wrangler.jsonc من إعداد بوابتك الحالي إلى هذا المجلد أولًا، مع الاحتفاظ بمعرف قاعدة D1 الحالية. لا تُنشئ قاعدة أو مفاتيح بديلة.');
 console.log('تحديث كود البوابة والواجهة فقط. قاعدة البيانات والمفاتيح المحفوظة تظل كما هي.');
 const windows=process.platform==='win32';
 const result=spawnSync(windows?(process.env.ComSpec||'cmd.exe'):'npx',windows?['/d','/s','/c','npx --yes wrangler@4 deploy']:['--yes','wrangler@4','deploy'],{cwd:here,stdio:'inherit'});
 if(result.error||result.status!==0)throw Error('تعذّر النشر. راجع تسجيل دخول حساب Cloudflare وصلاحيات المشروع الحالي.');
 console.log('اكتمل تحديث البوابة. افتح البرنامج واضغط نشر الخدمات والأسعار.');
}catch(e){console.error(e.message);process.exitCode=1;}
