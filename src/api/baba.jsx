import { clearSession } from "./authSession.js";
import { beginButtonRequest } from "../buttonActionGuard.js";
const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();
const API_BASE_URL = (configuredApiUrl || (import.meta.env.DEV ? "http://localhost:8081" : ""))
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

// Pull the backend's own error text out of whatever shape it sent, so an
// Arabic message (e.g. the over-stock message) reaches the user as-is
// instead of being replaced by a generic one.
const backendErrorMessage = (body) => {
  if (!body) return "";
  if (typeof body === "string") return body;
  const candidates = [body.message, body.error, body.detail, body.title]
    .filter((value) => typeof value === "string" && value.trim());
  const list = body.errors || body.fieldErrors || body.violations;
  if (Array.isArray(list)) {
    candidates.push(...list.map((item) => typeof item === "string" ? item
      : item?.message || item?.defaultMessage || item?.detail || "")
      .filter((value) => typeof value === "string" && value.trim()));
  } else if (list && typeof list === "object") {
    candidates.push(...Object.values(list)
      .flatMap((value) => Array.isArray(value) ? value : [value])
      .filter((value) => typeof value === "string" && value.trim()));
  }
  return candidates.find((value) => /[\u0600-\u06FF]/.test(value)) || candidates[0] || "";
};

const arabicApiError = (message, status) => {
  const text = String(message || "").trim();
  if (/[\u0600-\u06FF]/.test(text)) return text;
  // Keep the backend's own reason visible instead of hiding it behind a
  // generic message (e.g. duplicate product in the same warehouse).
  const withDetail = (arabic) => text ? `${arabic} (${text})` : arabic;

  if (status === 401) return "بيانات الدخول غير صحيحة أو انتهت الجلسة.";
  if (status === 403) return "ليست لديك صلاحية لتنفيذ هذا الإجراء.";
  if (status === 429) return "محاولات كثيرة. انتظر دقيقة ثم حاول مرة أخرى.";
  const normalized = text.toLowerCase();
  if (normalized.includes("insufficient stock") || normalized.includes("stock")) {
    const requested = text.match(/requested\s+(-?[\d.]+)/i)?.[1];
    const available = text.match(/available\s+(-?[\d.]+)/i)?.[1];
    if (requested && available) {
      return `الكمية المطلوبة أكبر من المتاحة في المخزن. المطلوب ${requested} والمتاح ${available}.`;
    }
    return withDetail("الكمية المطلوبة أكبر من المتاحة في المخزن.");
  }
  if (status === 413 || normalized.includes("10 mb") || normalized.includes("too large")) {
    return "حجم الملف أكبر من المسموح. يجب ألا يتجاوز حجم الصورة 10 ميجابايت.";
  }
  if (status === 404 || normalized.includes("not found")) {
    return "السجل المطلوب غير موجود أو تم حذفه. حدّث الصفحة وحاول مرة أخرى.";
  }
  if (status === 409 || normalized.includes("already exists") || normalized.includes("duplicate")) {
    return withDetail("توجد بيانات مكررة أو متعارضة.");
  }
  if (status === 400 || normalized.includes("validation") || normalized.includes("required")
      || normalized.includes("invalid") || normalized.includes("cannot")
      || normalized.includes("must be") || normalized.includes("exceed")) {
    return withDetail("رفض الخادم البيانات المدخلة.");
  }
  if (normalized.includes("failed to fetch") || normalized.includes("networkerror")) {
    return "تعذر الاتصال بالخادم. تأكد من تشغيل الباك إند ثم حاول مرة أخرى.";
  }
  return withDetail("حدث خطأ أثناء تنفيذ الطلب.");
};

let csrfToken = null;
let csrfPending = null;
async function ensureCsrf(force = false) {
 if (force) csrfToken = null;
 if (csrfToken) return csrfToken;
 if (!csrfPending) csrfPending = fetch(API_BASE_URL + "/api/auth/csrf", { credentials: "include", cache: "no-store" })
  .then(async response => {
   if (!response.ok) throw new Error("تعذر تهيئة الجلسة. حاول تحديث الصفحة.");
   const body = await response.json();
   if (!body.token) throw new Error("تعذر تهيئة حماية الطلب.");
   csrfToken = body.token; return csrfToken;
  }).finally(() => { csrfPending = null; });
 return csrfPending;
}
async function request(path, options = {}) {
 const finishButtonRequest = beginButtonRequest();
 try {
 const method = (options.method || "GET").toUpperCase();
 const unsafe = !["GET", "HEAD", "OPTIONS"].includes(method);
 const authRequest = ["/api/auth/login", "/api/auth/register"].includes(path);
 const headers = new Headers(options.headers);
 headers.set("X-BABA-Session", "cookie");
 if (unsafe) headers.set("X-CSRF-TOKEN", await ensureCsrf(authRequest));
 let response;
 try {
  const send = () => fetch(API_BASE_URL + path, { cache: "no-store", ...options, method, credentials: "include", headers });
  response = await send();
  if (unsafe && response.status === 403) {
   const denied = await response.clone().json().catch(() => ({}));
   if (denied.code === "CSRF_INVALID") {
    headers.set("X-CSRF-TOKEN", await ensureCsrf(true));
    response = await send();
   }
  }
 } catch {
  throw new Error("تعذر الاتصال بالخادم. تأكد من تشغيل الباك إند ثم حاول مرة أخرى.");
 }
 if (response.status === 401 && !["/api/auth/login", "/api/auth/register"].includes(path)) clearSession();
 if (response.status === 204) return null;
 const rawBody = await response.text().catch(() => "");
 let body = null;
 try { body = rawBody ? JSON.parse(rawBody) : null; } catch { body = null; }
 if (!response.ok) {
  throw new Error(arabicApiError(backendErrorMessage(body) || (body ? "" : rawBody), response.status));
 }
 return body ?? {};
 } finally {
  finishButtonRequest();
 }
}

const json = (method, body) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const query = (params = {}) => {
  const values = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") values.set(key, value);
  });
  const result = values.toString();
  return result ? `?${result}` : "";
};

export const api = {
  request,
  dashboard: {
    summary: () => request("/api/dashboard/summary"),
  },
  customers: {
    list: () => request("/api/customers"),
    page: (params) => request(`/api/customers/page${query(params)}`),
    get: (id) => request(`/api/customers/${id}`),
    ledger: (id) => request(`/api/customers/${id}/ledger`),
    ledgerPage: (id, params) => request(`/api/customers/${id}/ledger/page${query(params)}`),
    create: (data) => request("/api/customers", json("POST", data)),
    update: (id, data) => request(`/api/customers/${id}`, json("PUT", data)),
    remove: (id) => request(`/api/customers/${id}`, { method: "DELETE" }),
    hidden: () => request("/api/customers/hidden"),
    restore: (id) => request(`/api/customers/${id}/restore`, { method: "POST" }),
  },
  products: {
    invoiceOptions: (params, options = {}) => request(`/api/products/invoice-options${query(params)}`, options),
    list: () => request("/api/products"),
    create: (data) => request("/api/products", json("POST", data)),
    update: (id, data) => request(`/api/products/${id}`, json("PUT", data)),
    remove: (id) => request(`/api/products/${id}`, { method: "DELETE" }),
    search: (params) => request(`/api/products/search${query(params)}`),
    searchWarehouse: (warehouseId, params) => request(`/api/products/search/warehouse/${warehouseId}${query(params)}`),
  },
  warehouses: {
    list: () => request("/api/warehouses"),
    create: (data) => request("/api/warehouses", json("POST", data)),
    update: (id, data) => request(`/api/warehouses/${id}`, json("PUT", data)),
    remove: (id) => request(`/api/warehouses/${id}`, { method: "DELETE" }),
    stocks: (id) => request(`/api/warehouses/${id}/items`),
    lowStockItems: () => request("/api/warehouse-stocks/low-stock"),
    lowStockCount: () => request("/api/warehouse-stocks/low-stock/count"),
    updateLowStockThreshold: (id, data) => request(`/api/warehouse-stocks/${id}/low-stock-threshold`, json("PUT", data)),
    addStock: (id, data) => request(`/api/warehouses/${id}/items`, json("POST", data)),
    createProductAndStock: (id, data) => request(`/api/warehouses/${id}/products`, json("POST", data)),
    updateProductAndStock: (id, data) => request(`/api/warehouse-stocks/${id}/product`, json("PUT", data)),
    updateStock: (id, data) => request(`/api/warehouse-stocks/${id}`, json("PUT", data)),
    valuationSuppliers: (id) => request(`/api/warehouse-stocks/${id}/valuation-suppliers`),
    setValuationSupplier: (id, data) => request(`/api/warehouse-stocks/${id}/valuation-supplier`, json("PUT", data)),
    removeStock: (id) => request(`/api/warehouse-stocks/${id}`, { method: "DELETE" }),
  },
  productPrices: {
    list: () => request("/api/product-prices"),
    create: (data) => request("/api/product-prices", json("POST", data)),
    update: (id, data) => request(`/api/product-prices/${id}`, json("PUT", data)),
    remove: (id) => request(`/api/product-prices/${id}`, { method: "DELETE" }),
  },
  customerPrices: {
    list: () => request("/api/customer-prices"),
    listForCustomer: (id) => request(`/api/customer-prices/customer/${id}`),
    create: (data) => request("/api/customer-prices", json("POST", data)),
    update: (id, data) => request(`/api/customer-prices/${id}`, json("PUT", data)),
    remove: (id) => request(`/api/customer-prices/${id}`, { method: "DELETE" }),
  },
  invoices: {
    list: () => request("/api/invoices"),
    page: (params) => request(`/api/invoices/page${query(params)}`),
    paymentSummary: () => request("/api/invoices/payment-summary"),
    forCustomer: (id) => request(`/api/customers/${id}/invoices`),
    customerSummary: (id) => request(`/api/customers/${id}/invoices/summary`),
    get: (id) => request(`/api/invoices/${id}`),
    create: (data) => request("/api/invoices", json("POST", data)),
    createRetail: (data) => request("/api/invoices/retail", json("POST", data)),
    update: (id, data) => request(`/api/invoices/${id}`, json("PUT", data)),
    remove: (id) => request(`/api/invoices/${id}`, { method: "DELETE" }),
    cancel: (id) => request(`/api/invoices/${id}/cancel`, { method: "POST" }),
    updateItem: (invoiceId, itemId, data) => request(`/api/invoices/${invoiceId}/items/${itemId}`, json("PUT", data)),
    deleteItem: (invoiceId, itemId) => request(`/api/invoices/${invoiceId}/items/${itemId}`, { method: "DELETE" }),
    confirm: (id) => request(`/api/invoices/${id}/confirm`, { method: "POST" }),
    transactions: (id) => request(`/api/invoices/${id}/transactions`),
  },
  transactions: {
    list: () => request("/api/transactions"),
    page: (params) => request(`/api/transactions/page${query(params)}`),
    forCustomer: (id, params) => request(`/api/customers/${id}/transactions${query(params)}`),
    summaryForCustomer: (id, params) => request(`/api/customers/${id}/transactions/summary${query(params)}`),
    create: (data, receipt, customerId) => upload(customerId ? `/api/customers/${customerId}/transactions` : "/api/transactions", data, receipt),
    update: (id, data, receipt, customerId) => upload(customerId ? `/api/customers/${customerId}/transactions/${id}` : `/api/transactions/${id}`, data, receipt, "PUT"),
    remove: (id, customerId) => request(customerId ? `/api/customers/${customerId}/transactions/${id}` : `/api/transactions/${id}`, { method: "DELETE" }),
  },
  receipts: {
    list: () => request("/api/receipts"),
    forCustomer: (id) => request(`/api/customers/${id}/receipts`),
    create: (data) => request("/api/receipts", json("POST", data)),
    update: (id, data) => request(`/api/receipts/${id}`, json("PUT", data)),
    remove: (id) => request(`/api/receipts/${id}`, { method: "DELETE" }),
  },
  externalManufacturing: {
    list: () => request("/api/external-manufacturing"),
    get: (id) => request("/api/external-manufacturing/" + id),
    create: (data) => request("/api/external-manufacturing", json("POST", data)),
    update: (id, data) => request("/api/external-manufacturing/" + id, json("PUT", data)),
    updateStatus: (id, status) => request("/api/external-manufacturing/" + id + "/status?status=" + encodeURIComponent(status), { method: "PATCH" }),
    remove: (id) => request("/api/external-manufacturing/" + id, { method: "DELETE" }),
  },
  returnsWaste: {
    list: () => request("/api/returns-waste"),
    saleItems: (params) => request(`/api/returns-waste/sale-items${query(params)}`),
    create: (data) => request("/api/returns-waste", json("POST", data)),
    update: (id, data) => request(`/api/returns-waste/${id}`, json("PUT", data)),
    remove: (id) => request(`/api/returns-waste/${id}`, { method: "DELETE" }),
  },
  movements: {
    list: () => request("/api/inventory-movements"),
    forWarehouse: (id) => request(`/api/inventory-movements/warehouse/${id}`),
    forProduct: (id) => request(`/api/inventory-movements/product/${id}`),
    create: (data) => request("/api/inventory-movements", json("POST", data)),
    update: (id, data) => request(`/api/inventory-movements/${id}`, json("PUT", data)),
    remove: (id) => request(`/api/inventory-movements/${id}`, { method: "DELETE" }),
  },
};

function upload(path, data, receipt, method = "POST") {
  const body = new FormData();
  body.append("transaction", new Blob([JSON.stringify(data)], { type: "application/json" }));
  if (receipt) body.append("receipt", receipt);
  return request(path, { method, body });
}

export const API_BASE_URL_VALUE = API_BASE_URL;

