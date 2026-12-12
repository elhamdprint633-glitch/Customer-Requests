'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { verifyFile } = require('./check-installer.cjs');

const rootDir = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const version = pkg.version;
const outDir = path.join(rootDir, pkg.build?.directories?.output || `dist-v${version}`);
const artifactName = `Alhamd-Print-Portable.exe`;
const portablePath = path.join(outDir, artifactName);

async function main() {
  process.env.CSC_IDENTITY_AUTO_DISCOVERY = 'false';
  const builder = require('electron-builder');
  console.log(`[portable-windows] Building ${artifactName} into ${outDir}...`);
  await builder.build({
    targets: builder.Platform.WINDOWS.createTarget(['portable'], builder.Arch.x64),
    projectDir: rootDir,
    publish: 'never',
    config: {
      publish: [],
      npmRebuild: false,
      portable: {
        artifactName,
      },
    },
  });

  if (!fs.existsSync(portablePath)) {
    throw new Error(`Expected portable executable not found: ${portablePath}`);
  }

  let crcInfo = '';
  try {
    const check = verifyFile(portablePath);
    crcInfo = `, CRC32=0x${check.computedCrc.toString(16).padStart(8, '0')}`;
  } catch (_) {}

  const buf = fs.readFileSync(portablePath);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  fs.writeFileSync(`${portablePath}.sha256`, `${sha256}  ${path.basename(portablePath)}\n`, 'utf8');
  console.log(
    `[portable-windows] Built portable: ${portablePath} (${(buf.length / (1024 * 1024)).toFixed(2)} MB${crcInfo}, SHA256=${sha256})`
  );
}

main().catch(err => {
  console.error('[portable-windows] FAILED:', err && err.stack ? err.stack : err);
  process.exit(1);
});
