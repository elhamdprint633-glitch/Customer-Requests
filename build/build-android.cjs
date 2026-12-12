'use strict';

const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { version } = require('../package.json');

const root = path.resolve(__dirname, '..');
const destination = process.argv[2] || path.join(root, 'dist-v'+version, 'Alhamd-Print.apk');
const result = spawnSync('bash', [path.join(root, 'android/build-apk.sh'), path.resolve(destination)], {
  cwd: root,
  stdio: 'inherit'
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
