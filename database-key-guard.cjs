'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function hasExistingDatabase(dataDir) {
  const dbFile = path.join(dataDir, 'alhamd.sqlite');
  const cipherAnchor = dbFile + '.cipher650';
  if (fs.existsSync(cipherAnchor)) return true;
  try {
    return fs.existsSync(dbFile) && fs.statSync(dbFile).size > 0;
  } catch {
    return false;
  }
}

function resolveDatabaseKey({ dataDir, safeStorage, isPackaged, platform, atomic }) {
  const file = path.join(dataDir, 'database-key.dpapi');
  if (!safeStorage?.isEncryptionAvailable?.()) {
    if (isPackaged && platform === 'win32') {
      throw Error(
        'تعذر تفعيل حماية Windows DPAPI لمفتاح قاعدة البيانات. لم يتم فتح قاعدة البيانات لحماية بياناتك.'
      );
    }
    return null;
  }
  if (fs.existsSync(file)) {
    const packed = Buffer.from(fs.readFileSync(file, 'utf8').trim(), 'base64');
    const hex = safeStorage.decryptString(packed);
    const key = Buffer.from(hex, 'hex');
    if (key.length !== 32) {
      throw Error('ملف مفتاح قاعدة البيانات غير صالح. لا تحذفه حتى لا تفقد إمكانية فتح بياناتك.');
    }
    return key;
  }
  if (hasExistingDatabase(dataDir)) {
    throw Error(
      'ملف مفتاح قاعدة البيانات (database-key.dpapi) مفقود بينما توجد قاعدة بيانات قائمة. لم يُنشأ مفتاح جديد لحماية بياناتك؛ استعد ملف المفتاح الأصلي أو استرجع نسخة ZIP المحمولة بكلمة مرور.'
    );
  }
  const key = crypto.randomBytes(32);
  const packed = safeStorage.encryptString(key.toString('hex'));
  atomic(file, packed.toString('base64'));
  return key;
}

function createSessionTracker(ttlMs = 12 * 60 * 60 * 1000) {
  let userId = null;
  let expiresAt = 0;
  return {
    login(id, now = Date.now()) {
      userId = id;
      expiresAt = now + ttlMs;
    },
    clear() {
      userId = null;
      expiresAt = 0;
    },
    check(expectedUserId = null, renew = true, now = Date.now()) {
      if (!userId || now > expiresAt) {
        userId = null;
        expiresAt = 0;
        return false;
      }
      if (expectedUserId && String(expectedUserId) !== String(userId)) return false;
      if (renew) expiresAt = now + ttlMs;
      return true;
    },
    currentUserId() {
      return userId;
    },
    expiresAt() {
      return expiresAt;
    }
  };
}

function exportPermissionKey(kind) {
  if (kind === 'excel') return 'export';
  if (kind === 'invoice' || kind === 'purchase-request' || kind === 'work-sheet' || kind === 'ops_paper')
    return 'inv_print';
  if (kind === 'statement-client') return 'cli_statement';
  if (kind === 'statement-supplier') return 'sup_statement';
  return 'export';
}

function canExportDocument(user, kind, Permissions) {
  if (!user) return false;
  return Permissions.can(user, exportPermissionKey(kind));
}

function portableBackupStatus(config, now = Date.now()) {
  const last =
    typeof config?.lastPortableBackupAt === 'string' && config.lastPortableBackupAt
      ? config.lastPortableBackupAt
      : null;
  const parsed = last ? Date.parse(last) : NaN;
  const ageDays = Number.isFinite(parsed) ? Math.max(0, Math.floor((now - parsed) / 86400000)) : null;
  const needsReminder = !Number.isFinite(parsed) || now - parsed > 30 * 86400000;
  return {
    hasPortable: Number.isFinite(parsed),
    lastPortableBackupAt: Number.isFinite(parsed) ? last : null,
    ageDays,
    needsReminder
  };
}

module.exports = {
  hasExistingDatabase,
  resolveDatabaseKey,
  createSessionTracker,
  exportPermissionKey,
  canExportDocument,
  portableBackupStatus
};
