/* Media stays on this origin. A successful transaction, not a download click,
   confirms persistence. Clearing browser/site data still removes these files. */
(function (root) {
  'use strict';
  function open() {
    return new Promise(function (resolve, reject) {
      if (!root.indexedDB) return reject(new Error('Browser storage unavailable'));
      const request = root.indexedDB.open('alibi-evidence', 1);
      request.onupgradeneeded = function () { request.result.createObjectStore('media'); };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error); };
      request.onblocked = function () { reject(new Error('Close other Alibi tabs and retry')); };
    });
  }
  async function transact(mode, action) {
    const db = await open();
    try {
      return await new Promise(function (resolve, reject) {
        const tx = db.transaction('media', mode);
        const request = action(tx.objectStore('media'));
        tx.oncomplete = function () { resolve(request.result); };
        tx.onerror = tx.onabort = function () { reject(tx.error || new Error('Storage failed')); };
      });
    } finally { db.close(); }
  }
  root.AlibiEvidence = {
    put: (id, files) => transact('readwrite', store => store.put(files, id)),
    get: id => transact('readonly', store => store.get(id)),
    remove: id => transact('readwrite', store => store.delete(id))
  };
})(globalThis);
