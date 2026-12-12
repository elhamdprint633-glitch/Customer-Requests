'use strict';

const fs = require('node:fs');
const crypto = require('node:crypto');

const NSIS_MAGIC = Buffer.from('efbeadde4e756c6c736f6674496e7374', 'hex');
const FH_FLAGS_NO_CRC = 4;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buffer, seed = 0) {
  let crc = (seed ^ 0xffffffff) >>> 0;
  for (let i = 0; i < buffer.length; i++) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function findNsisHeader(buf) {
  for (let offset = 512; offset + 28 <= buf.length; offset += 512) {
    if (buf.subarray(offset + 4, offset + 20).equals(NSIS_MAGIC)) return offset;
  }
  const idx = buf.indexOf(NSIS_MAGIC);
  return idx >= 4 ? idx - 4 : -1;
}

function inspect(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 544) throw new Error('NSIS installer buffer is too small or invalid');
  const offset = findNsisHeader(buf);
  if (offset < 0) throw new Error('NSIS NullsoftInst header not found in installer');
  const flags = buf.readUInt32LE(offset);
  if ((flags & FH_FLAGS_NO_CRC) !== 0) throw new Error('NSIS CRC check is disabled in installer header');
  const headerLength = buf.readUInt32LE(offset + 20);
  const archiveSize = buf.readUInt32LE(offset + 24);
  if (archiveSize < 32) throw new Error('NSIS archive size is invalid');
  const expectedSize = offset + archiveSize;
  if (buf.length < expectedSize) throw new Error(`NSIS installer is truncated (expected ${expectedSize} bytes, got ${buf.length})`);
  if (expectedSize < 516) throw new Error('NSIS installer payload is too small for CRC verification');
  const storedCrc = buf.readUInt32LE(expectedSize - 4);
  const computedCrc = crc32(buf.subarray(512, expectedSize - 4));
  if (storedCrc !== computedCrc) {
    throw new Error(`NSIS CRC mismatch (expected 0x${storedCrc.toString(16).padStart(8, '0')}, computed 0x${computedCrc.toString(16).padStart(8, '0')})`);
  }
  return { offset, flags, headerLength, archiveSize, expectedSize, actualSize: buf.length, storedCrc, computedCrc, crcPassed: true };
}

function verifyFile(filePath) {
  const buf = fs.readFileSync(filePath);
  const info = inspect(buf);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  return { ...info, filePath, sha256 };
}

module.exports = { crc32, inspect, verifyFile };

if (require.main === module) {
  const target = process.argv[2];
  if (!target) {
    console.error('Usage: node build/check-installer.cjs <installer.exe>');
    process.exit(1);
  }
  try {
    const res = verifyFile(target);
    console.log(`[check-installer] OK: ${res.filePath} (${(res.actualSize / (1024 * 1024)).toFixed(2)} MB, CRC32=0x${res.computedCrc.toString(16).padStart(8, '0')}, SHA256=${res.sha256})`);
  } catch (err) {
    console.error('[check-installer] FAILED:', err.message);
    process.exit(1);
  }
}
