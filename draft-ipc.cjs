'use strict';
const Permissions166 = require('./server-permissions-166.cjs');
function registerDrafts({ dataDir, store, atomic, sessionOk, desktopSession, sync }) {
  const drafts640 = new (require('./invoice-draft-640.cjs').InvoiceDraft640)({
    dir: dataDir,
    store,
    atomic
  });
  const draftOwner640 = () => {
    if (!sessionOk()) throw Error('سجّل الدخول لاستعادة المسودة');
    const u = store.readRecord('users', desktopSession.currentUserId());
    if (!u || (!Permissions166.can(u, 'inv_create') && !Permissions166.can(u, 'inv_edit')))
      throw Error('لا توجد صلاحية فاتورة');
    return String(u.id);
  };
  sync('invoice-draft640-get', () => drafts640.get(draftOwner640()));
  sync('invoice-draft640-save', (data) => drafts640.save(draftOwner640(), data));
  sync('invoice-draft640-clear', (id) => drafts640.clear(draftOwner640(), id));
}
module.exports = { registerDrafts };
