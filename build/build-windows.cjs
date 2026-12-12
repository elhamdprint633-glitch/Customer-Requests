'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { verifyFile } = require('./check-installer.cjs');

const rootDir = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const version = pkg.version;
const outDir = path.join(rootDir, pkg.build?.directories?.output || `dist-v${version}`);
const artifactName = pkg.build?.nsis?.artifactName || `Alhamd-Print-Setup-${version}.exe`;
const installerPath = path.join(outDir, artifactName);

function hasWine() {
  if (process.platform === 'win32') return true;
  const r = spawnSync('which', ['wine'], { stdio: 'ignore' });
  return r.status === 0;
}

async function main() {
  process.env.CSC_IDENTITY_AUTO_DISCOVERY = 'false';
  process.env.ELECTRON_BUILDER_COMPRESSION_LEVEL ??= '3';

  if (process.platform !== 'win32' && !hasWine()) {
    const macosVersion = require('app-builder-lib/out/util/macosVersion');
    macosVersion.isMacOsCatalina = () => true;
    console.log('[build-windows] Wine not detected; using built-in pure-JS NSIS UninstallerReader.');
  }

  const builder = require('electron-builder');
  console.log(`[build-windows] Building ${artifactName} into ${outDir}...`);
  await builder.build({
    targets: builder.Platform.WINDOWS.createTarget(),
    projectDir: rootDir,
    publish: 'never',
    config: { publish: [] },
  });

  if (!fs.existsSync(installerPath)) {
    throw new Error(`Expected installer not found: ${installerPath}`);
  }

  const check = verifyFile(installerPath);
  const shaFile = `${installerPath}.sha256`;
  fs.writeFileSync(shaFile, `${check.sha256}  ${path.basename(installerPath)}\n`, 'utf8');
  console.log(
    `[build-windows] Verified installer: ${installerPath} (${(check.actualSize / (1024 * 1024)).toFixed(2)} MB, CRC32=0x${check.computedCrc.toString(16).padStart(8, '0')}, SHA256=${check.sha256})`
  );
}

main().catch(err => {
  console.error('[build-windows] FAILED:', err && err.stack ? err.stack : err);
  process.exit(1);
});
