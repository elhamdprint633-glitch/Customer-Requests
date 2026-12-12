'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { decrypt } = require('./backup-stream-650.cjs');
const daysAllowed = [7, 14, 30];
function settings(input) {
  return { enabled: input?.enabled === true, days: daysAllowed.includes(input?.days) ? input.days : 7 };
}
// Use the local calendar date encoded by the writer, independent of clock changes and file copying.
function backupDay(name) {
  const match =
    /^Alhamd-(?:Auto|daily)-(\d{4})-(\d{2})-(\d{2})(?:(?:_|T)[\d:.\-]+(?:_[صم]|Z)?(?:-[a-f\d]{6})?)?\.(?:alhbak|json)$/.exec(
      name
    );
  if (!match) return null;
  const [y, m, d] = match.slice(1).map(Number),
    stamp = new Date(Date.UTC(y, m - 1, d));
  if (stamp.getUTCFullYear() !== y || stamp.getUTCMonth() !== m - 1 || stamp.getUTCDate() !== d)
    return null;
  return stamp.getTime() / 86400000;
}
function pruneAfterWrite(dir, name, text, secret, policy) {
  const { enabled, days } = settings(policy);
  if (!enabled) return 0;
  const freshDay = backupDay(name);
  if (freshDay === null) return 0;
  const entries = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => ({ name: e.name, day: backupDay(e.name) }))
    .filter((e) => e.day !== null);
  const newest = entries.reduce((max, e) => Math.max(max, e.day), freshDay);
  // Protect both the latest dated set and the newly written verified restore point if the clock was reset.
  const old = entries.filter((e) => e.day < newest - days + 1 && e.day !== freshDay);
  if (!old.length) return 0;
  const freshPath = path.join(dir, name);
  if (
    !fs.lstatSync(freshPath).isFile() ||
    !decrypt(fs.readFileSync(freshPath), { deviceKey: secret }).equals(Buffer.from(text))
  )
    throw Error('تعذر التحقق من النسخة الجديدة قبل التنظيف');
  for (const e of old) fs.unlinkSync(path.join(dir, e.name));
  return old.length;
}
module.exports = { settings, pruneAfterWrite, backupDay, daysAllowed };
