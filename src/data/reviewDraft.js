import { decryptReview, sealReview } from "./reviewKey.js";

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("pillows-inventory", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("drafts");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onblocked = () => {
      request.onsuccess = () => request.result.close();
      reject(new Error("Another tab is blocking local storage."));
    };
  });
}

// Keep the revision check and write in one transaction. Awaiting Web Crypto
// inside it would let the browser commit before the write is ready.
async function accessDraft(assetUrl, next) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("drafts", next ? "readwrite" : "readonly");
      const store = tx.objectStore("drafts");
      const read = store.get(assetUrl);
      tx.oncomplete = () => resolve(read.result);
      tx.onabort = () => reject(tx.error || new Error("Local storage was interrupted."));
      if (!next) return;
      read.onsuccess = () => {
        const revision = read.result === undefined ? 0 : read.result?.revision;
        if (revision !== next.revision - 1) {
          const error = new Error("Another tab has changed this inventory.");
          error.code = "STALE_DRAFT";
          reject(error);
          return;
        }
        store.put(next, assetUrl);
      };
    });
  } finally {
    db.close();
  }
}

// Authenticate the snapshot and revision together with the inventory.
function header(assetUrl, revision) {
  return JSON.stringify([assetUrl, revision]) + "\n";
}

export async function loadDraft(assetUrl, key) {
  const draft = await accessDraft(assetUrl);
  if (draft === undefined) return { text: null, revision: 0 };
  const { bytes, revision } = draft;
  const payload = await decryptReview(bytes, key);
  const prefix = header(assetUrl, revision);
  if (!payload.startsWith(prefix)) throw new Error("The saved inventory does not match this snapshot.");
  return { text: payload.slice(prefix.length), revision };
}

export async function saveDraft(assetUrl, key, text, expectedRevision) {
  const revision = expectedRevision + 1;
  if (!Number.isSafeInteger(revision) || revision < 1) throw new Error("Invalid draft revision.");
  const bytes = await sealReview(header(assetUrl, revision) + text, key);
  await accessDraft(assetUrl, { bytes, revision });
  return revision;
}
