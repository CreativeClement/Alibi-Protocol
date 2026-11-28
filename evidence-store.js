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
    // ArrayBuffers avoid Blob structured-clone failures in some WebKit builds.
    // Convert before opening a transaction so awaits cannot deactivate it.
    put: async (id, files) => {
      const stored = await Promise.all(files.map(async file => {
        const {blob, ...metadata} = file;
        return {...metadata, bytes: await blob.arrayBuffer(), mimeType: blob.type};
      }));
      return transact('readwrite', store => store.put(stored, id));
    },
    get: async id => {
      const files = await transact('readonly', store => store.get(id));
      return files?.map(file => {
        if (!(file.bytes instanceof ArrayBuffer)) return file; // Existing Blob records.
        const {bytes, mimeType, ...metadata} = file;
        return {...metadata, blob: new Blob([bytes], {type: mimeType})};
      });
    },
    remove: id => transact('readwrite', store => store.delete(id))
  };
})(globalThis);
