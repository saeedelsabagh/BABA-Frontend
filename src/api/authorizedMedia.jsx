import { API_BASE_URL_VALUE } from "./baba.jsx";
import { clearSession } from "./authSession.js";
export async function authorizedMedia(url, signal) {
 const target = new URL(url, window.location.href);
 const base = new URL(API_BASE_URL_VALUE, window.location.href);
 if (target.origin !== base.origin) throw new Error("عنوان المرفق غير مسموح.");
 const response = await fetch(target.href, { signal, credentials: "include" });
 if (response.status === 401) clearSession();
 if (!response.ok) throw new Error("تعذر تحميل المرفق.");
 const blob = await response.blob();
 if (!/^image\/(png|jpeg|gif|webp|bmp)$/.test(blob.type)) throw new Error("نوع صورة غير مدعوم.");
 return blob;
}
