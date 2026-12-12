'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { NtExecutable, NtExecutableResource, Resource, Data } = require('resedit');

module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  for (const language of ['ar', 'en-US']) {
    const locale = path.join(context.appOutDir, 'locales', language + '.pak');
    if (!fs.existsSync(locale) || fs.statSync(locale).size === 0) {
      throw new Error('Missing Electron runtime locale: ' + locale);
    }
  }
  const projectDir = context.packager.projectDir;
  const pkg = JSON.parse(fs.readFileSync(path.join(projectDir, 'package.json'), 'utf8'));
  const productFilename = context.packager.appInfo.productFilename;
  const exePath = path.join(context.appOutDir, `${productFilename}.exe`);
  if (!fs.existsSync(exePath)) return;

  const iconPath = path.join(projectDir, 'build', 'icon.ico');
  const buf = fs.readFileSync(exePath);
  const exe = NtExecutable.from(buf, { ignoreCert: true });
  const res = NtExecutableResource.from(exe);

  const viList = Resource.VersionInfo.fromEntries(res.entries);
  const versionStr = String(pkg.version || '1.0.0');
  const [major = 0, minor = 0, patch = 0] = versionStr.split('.').map(n => parseInt(n, 10) || 0);
  let lang = 1033;
  let codepage = 1200;

  if (viList.length > 0) {
    const vi = viList[0];
    const langs = vi.getAllLanguagesForStringValues();
    if (langs.length > 0) {
      lang = langs[0].lang;
      codepage = langs[0].codepage;
    }
    vi.setFileVersion(major, minor, patch, 0, lang);
    vi.setProductVersion(major, minor, patch, 0, lang);
    vi.setStringValues(
      { lang, codepage },
      {
        CompanyName: pkg.author || 'Alhamd Print',
        FileDescription: pkg.build?.productName || 'Alhamd Print',
        ProductName: pkg.build?.productName || 'Alhamd Print',
        InternalName: productFilename,
        OriginalFilename: `${productFilename}.exe`,
        FileVersion: versionStr,
        ProductVersion: versionStr,
        LegalCopyright: `Copyright © ${pkg.author || 'Alhamd Print'}`,
      }
    );
    vi.outputToResourceEntries(res.entries);
  }

  if (fs.existsSync(iconPath)) {
    const iconFile = Data.IconFile.from(fs.readFileSync(iconPath));
    const existingGroups = Resource.IconGroupEntry.fromEntries(res.entries);
    const groupId = existingGroups.length > 0 ? existingGroups[0].id : 1;
    const iconLang = existingGroups.length > 0 ? existingGroups[0].lang : lang;
    Resource.IconGroupEntry.replaceIconsForResource(
      res.entries,
      groupId,
      iconLang,
      iconFile.icons.map(item => item.data)
    );
  }

  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
};
