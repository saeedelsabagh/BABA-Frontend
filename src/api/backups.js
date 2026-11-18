import { createSHA256 } from "hash-wasm";
import { api, API_BASE_URL_VALUE } from "./baba.js";
import { clearSession } from "./authSession.js";

const base = "/api/admin/backups";
const namePath = (name) => {
  if (!/^baba-\d{8}T\d{6}Z-[0-9a-f]{32}\.sql\.gz$/.test(name)) throw new Error("اسم النسخة غير صالح");
  return `${base}/${encodeURIComponent(name)}`;
};

export const backups = {
  register: () => api.request(`${base}/devices`, { method: "POST" }),
  preference: (autoDownload) => api.request(`${base}/devices/me`, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ autoDownload }),
  }),
  pending: () => api.request(`${base}/pending`),
  all: () => api.request(base),
  claim: (name) => api.request(`${namePath(name)}/claim`, { method: "POST" }),
  complete: (name, claim) => api.request(`${namePath(name)}/complete`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: claim.token, sizeBytes: claim.sizeBytes, sha256: claim.sha256 }),
  }),
  release: (name, claim) => api.request(`${namePath(name)}/claim`, {
    method: "DELETE", headers: { "X-BABA-Backup-Claim": claim.token },
  }),
};

const openDatabase = () => new Promise((resolve, reject) => {
  const request = indexedDB.open("baba-backup-device", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("settings");
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export async function directoryHandle(accountKey) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("settings", "readonly");
    const req = tx.objectStore("settings").get(`directory:${accountKey}`);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

export async function saveDirectoryHandle(handle, accountKey) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("settings", "readwrite");
    tx.objectStore("settings").put(handle, `directory:${accountKey}`);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function saveVerifiedBackup(entry, directory, accountKey) {
  const run = async () => {
    const storageKey = `baba.backupClaim.${accountKey}.${entry.name}`;
    let claim;
    try { claim = JSON.parse(localStorage.getItem(storageKey) || "null"); } catch { claim = null; }
    if (claim) {
      try {
        const file = await (await directory.getFileHandle(entry.name)).getFile();
        const hash = await createSHA256();
        const reader = file.stream().getReader();
        let size = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          hash.update(value);
        }
        if (size === claim.sizeBytes && hash.digest() === claim.sha256) {
          await backups.complete(entry.name, claim);
          localStorage.removeItem(storageKey);
          return;
        }
      } catch { /* Missing or incomplete local file; release and retry. */ }
      await backups.release(entry.name, claim);
      localStorage.removeItem(storageKey);
    }
    claim = await backups.claim(entry.name);
    localStorage.setItem(storageKey, JSON.stringify(claim));
    let writer;
    let saved = false;
    try {
      const response = await fetch(`${API_BASE_URL_VALUE}${namePath(entry.name)}/download`, {
        credentials: "include", cache: "no-store", headers: { "X-BABA-Backup-Claim": claim.token },
      });
      if (response.status === 401) clearSession();
      if (!response.ok || !response.body) throw new Error("تعذر تنزيل النسخة الاحتياطية");
      const handle = await directory.getFileHandle(entry.name, { create: true });
      writer = await handle.createWritable();
      const hash = await createSHA256();
      const reader = response.body.getReader();
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > claim.sizeBytes) throw new Error("حجم النسخة غير مطابق");
        hash.update(value);
        await writer.write(value);
      }
      if (size !== claim.sizeBytes || hash.digest() !== claim.sha256) throw new Error("فشل التحقق من النسخة بعد التنزيل");
      await writer.close();
      saved = true;
      for (let attempt = 0; attempt < 3; attempt++) {
        try { await backups.complete(entry.name, claim); break; }
        catch (error) {
          if (attempt === 2) throw error;
          await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
        }
      }
      localStorage.removeItem(storageKey);
    } catch (error) {
      if (!saved) {
        if (writer) await writer.abort().catch(() => {});
        try { await backups.release(entry.name, claim); localStorage.removeItem(storageKey); } catch { /* Retry recovery later. */ }
      }
      throw error;
    }
  };
  if (navigator.locks?.request) return navigator.locks.request(`baba-backup-${entry.name}`, run);
  return run();
}
