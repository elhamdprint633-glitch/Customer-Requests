'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const version = pkg.version;
const outDir = path.join(rootDir, pkg.build?.directories?.output || `dist-v${version}`);
const stageDir = path.join(outDir, `Alhamd-Print-Release`);
const finalZip = path.join(outDir, `Alhamd-Print-Complete.zip`);

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.alloc(1024 * 1024);
  try {
    let bytes;
    while ((bytes = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(buf.subarray(0, bytes));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

function runPythonZip(pyCode, args) {
  const res = spawnSync('python3', ['-c', pyCode, ...args], { cwd: rootDir, stdio: 'inherit' });
  if (res.status !== 0) throw new Error(`Zip helper failed (${res.status})`);
}

function buildSourceZip(targetZip, includePaths, excludeTop) {
  const script = `
import os, sys, zipfile
target = sys.argv[1]
includes = sys.argv[2].split('|')
excludes = set(sys.argv[3].split('|')) if sys.argv[3] else set()
with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for item in includes:
        if not os.path.exists(item):
            continue
        if os.path.isfile(item):
            zf.write(item, item)
        else:
            for root, dirs, files in os.walk(item):
                dirs[:] = [d for d in dirs if d not in excludes and not d.startswith('dist-')]
                for f in files:
                    if f.endswith('.log'):
                        continue
                    full = os.path.join(root, f)
                    zf.write(full, full)
`;
  runPythonZip(script, [targetZip, includePaths.join('|'), excludeTop.join('|')]);
}

function buildFinalReleaseZip(srcFolder, targetZip) {
  const script = `
import os, sys, zipfile
src = sys.argv[1]
target = sys.argv[2]
stored_exts = {'.exe', '.apk', '.zip', '.7z', '.png', '.jpg', '.ico', '.woff2'}
with zipfile.ZipFile(target, 'w', allowZip64=True) as zf:
    base = os.path.basename(src)
    for root, dirs, files in os.walk(src):
        dirs.sort()
        files.sort()
        for f in files:
            full = os.path.join(root, f)
            arc = os.path.join(base, os.path.relpath(full, src))
            ext = os.path.splitext(f)[1].lower()
            comp = zipfile.ZIP_STORED if ext in stored_exts else zipfile.ZIP_DEFLATED
            zf.write(full, arc, compress_type=comp)
`;
  runPythonZip(script, [srcFolder, targetZip]);
}

function main() {
  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.rmSync(finalZip, { force: true });
  const docsDir = path.join(stageDir, 'docs');
  const sourceDir = path.join(stageDir, 'source');
  fs.mkdirSync(docsDir, { recursive: true });
  fs.mkdirSync(sourceDir, { recursive: true });

  // 1. Copy compiled binaries & their individual .sha256 files
  const binaries = [
    `Alhamd-Print-Setup.exe`,
    `Alhamd-Print-Portable.exe`,
    `Alhamd-Print.apk`,
  ];
  for (const name of binaries) {
    const src = path.join(outDir, name);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing required release artifact: ${src}`);
    }
    fs.copyFileSync(src, path.join(stageDir, name));
    if (fs.existsSync(`${src}.sha256`)) {
      fs.copyFileSync(`${src}.sha256`, path.join(stageDir, `${name}.sha256`));
    }
  }

  // 2. Build clean source archives (Desktop + Android)
  buildSourceZip(
    path.join(sourceDir, `Alhamd-Print-Desktop-Source.zip`),
    ['src', 'package-lock.json', 'build', 'tests', '.github', 'package.json', '.gitignore', 'README.md', `RELEASE-${version}-AR.md`],
    ['node_modules', '.git']
  );
  buildSourceZip(
    path.join(sourceDir, `Alhamd-Print-Android-Source.zip`),
    ['android', 'src', 'build', 'package.json', 'package-lock.json', 'README.md'],
    ['.git']
  );

  buildSourceZip(path.join(sourceDir, 'Alhamd-Print-Full-Source.zip'),
    ['src','android','build','tests','package.json','package-lock.json','README.md','AUDIT-FIXES-AR.md','.github','.gitignore'],
    ['node_modules','.git']);

  // 3. Copy user guides, release notes, and manuals
  const docFiles = [
    ['app/USER_GUIDE_AR.txt', 'USER_GUIDE_AR.txt'],
    [`RELEASE-${version}-AR.md`, `RELEASE-${version}-AR.md`],
    ['RELEASE-7.0.0-AR.md', 'RELEASE-7.0.0-AR.md'],
    ['README.md', 'README.md'],
    ['BUILD_WINDOWS_4.0.11_AR.md', 'BUILD_WINDOWS_4.0.11_AR.md'],
    ['ANDROID-VIEWER-4.0.3-AR.md', 'ANDROID-VIEWER-4.0.3-AR.md'],
    ['build/license.txt', 'LICENSE.txt'],
  ];
  for (const [rel, outName] of docFiles) {
    const full = path.join(rootDir, rel);
    if (fs.existsSync(full)) fs.copyFileSync(full, path.join(docsDir, outName));
  }

  // 4. Generate master SHA256SUMS.txt covering every file in the release folder
  const relFiles = [];
  const walk = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile() && !e.name.endsWith('.sha256')) relFiles.push(p);
    }
  };
  walk(stageDir);
  relFiles.sort();

  const lines = [
    `# Alhamd Print ${version} — SHA-256 Fingerprints / ملف بصمات التحقق`,
    `# Generated: ${new Date().toISOString()}`,
    '',
  ];
  for (const file of relFiles) {
    const rel = path.relative(stageDir, file).split(path.sep).join('/');
    const size = fs.statSync(file).size;
    const hash = sha256File(file);
    lines.push(`${hash}  ${rel}  (${(size / (1024 * 1024)).toFixed(2)} MB)`);
  }
  fs.writeFileSync(path.join(stageDir, 'SHA256SUMS.txt'), lines.join('\n') + '\n', 'utf8');

  // 5. Pack final complete ZIP archive
  console.log(`[package-release] Packing ${finalZip}...`);
  buildFinalReleaseZip(stageDir, finalZip);
  const zipSize = fs.statSync(finalZip).size;
  const zipSha = sha256File(finalZip);
  fs.writeFileSync(`${finalZip}.sha256`, `${zipSha}  ${path.basename(finalZip)}\n`, 'utf8');
  console.log(
    `[package-release] READY: ${finalZip} (${(zipSize / (1024 * 1024)).toFixed(2)} MB, SHA256=${zipSha})`
  );
}

main();
