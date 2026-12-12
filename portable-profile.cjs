'use strict';

const fs = require('node:fs');
const path = require('node:path');

function configurePortableProfile(app, executable = process.execPath, platform = process.platform) {
  if (platform !== 'win32' || !app.isPackaged) return;
  const candidate = process.env.PORTABLE_EXECUTABLE_DIR;
  const launcher = candidate && path.isAbsolute(candidate) ? candidate : null;
  const folder = launcher || path.dirname(executable);
  if (!launcher && !fs.existsSync(path.join(folder, 'portable.flag'))) return;

  const profile = path.join(folder, 'Data');
  try {
    fs.mkdirSync(profile, { recursive: true });
    fs.accessSync(profile, fs.constants.W_OK);
    app.setPath('userData', profile);
    app.setPath('sessionData', profile);
  } catch {
    throw Error(
      'تعذر فتح مجلد بيانات النسخة المحمولة. فك الضغط في مجلد تملك صلاحية الكتابة فيه ثم شغّل البرنامج منه.'
    );
  }
}

module.exports = { configurePortableProfile };
