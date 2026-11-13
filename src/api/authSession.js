let user = null;
let expiresAt = null;
let expiryTimer = null;
let revision = 0;
const listeners = new Set();
const channel = typeof window !== "undefined" && typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("baba-session") : null;
export const getToken = () => null; // Authentication cookie is HttpOnly; JavaScript never stores the JWT.
export const getUser = () => user;
export const getSessionExpiry = () => expiresAt;
export const getSessionRevision = () => revision;
export function setSession(session) {
 revision++;
 clearTimeout(expiryTimer);
 user = session.user; expiresAt = session.expiresAt;
 const remaining = Date.parse(expiresAt) - Date.now();
 if (!Number.isFinite(remaining) || remaining <= 0) { clearSession(); return; }
 expiryTimer = setTimeout(() => clearSession(), remaining);
 listeners.forEach(fn => fn(user));
}
export function clearSession(broadcast = true) {
 revision++;
 clearTimeout(expiryTimer); user = null; expiresAt = null;
 listeners.forEach(fn => fn(null));
 if (broadcast) channel?.postMessage("logout");
}
if (channel) channel.onmessage = event => { if (event.data === "logout") clearSession(false); };
export function subscribeSession(listener) { listeners.add(listener); return () => listeners.delete(listener); }
