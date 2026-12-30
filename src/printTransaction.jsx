import { authorizedMedia } from "./api/authorizedMedia.jsx";
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}[char]));

const money = (value) => `${Number(value || 0).toLocaleString("ar-EG", { maximumFractionDigits: 20 })} ج.م`;

export async function printTransaction(transaction) {
  const printWindow = window.open("", "_blank", "width=800,height=650");
  if (!printWindow) {
    alert("اسمح بفتح نافذة الطباعة للمتصفح ثم حاول مرة أخرى.");
    return;
  }
  let receiptImage = "";
  if (transaction.receiptImage) {
    try {
      const blob = await authorizedMedia(transaction.receiptImage);
      receiptImage = await new Promise((resolve, reject) => {
        const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(blob);
      });
    } catch (e) { printWindow.close(); alert(e.message || "تعذر تحميل صورة الإيصال."); return; }
  }
  const receipt = receiptImage
    ? `<div class="receipt"><h2>صورة الإيصال</h2><img src="${escapeHtml(receiptImage)}" alt="صورة الإيصال"></div>`
    : "";
  printWindow.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>معاملة ${escapeHtml(transaction.id)}</title><style>body{font-family:Arial,sans-serif;margin:36px;color:#111}h1{text-align:center;margin-bottom:28px}.row{border-bottom:1px solid #ccc;padding:12px;display:flex;justify-content:space-between}.amount{font-size:24px;font-weight:bold}.receipt{margin-top:24px}.receipt img{max-width:100%;max-height:65vh;object-fit:contain}@media print{body{margin:12mm}}</style></head><body><h1>إيصال معاملة</h1><div class="row"><strong>رقم المعاملة</strong><span>${escapeHtml(transaction.id)}</span></div><div class="row"><strong>التاريخ</strong><span>${escapeHtml(transaction.date ?? transaction.createdAt ?? "")}</span></div><div class="row"><strong>العميل</strong><span>${escapeHtml(transaction.customer ?? transaction.customerName ?? "بدون عميل")}</span></div><div class="row"><strong>النوع</strong><span>${escapeHtml(transaction.type ?? "")}</span></div><div class="row"><strong>طريقة الدفع</strong><span>${escapeHtml(transaction.method ?? transaction.paymentMethodDetails ?? "")}</span></div><div class="row"><strong>رقم العملية</strong><span>${escapeHtml(transaction.reference ?? "")}</span></div><div class="row amount"><strong>المبلغ</strong><span>${money(transaction.amount)}</span></div>${transaction.note || transaction.notes ? `<div class="row"><strong>ملاحظات</strong><span>${escapeHtml(transaction.note ?? transaction.notes)}</span></div>` : ""}${receipt}<script>window.onload=()=>{window.focus();window.print();};</script></body></html>`);
  printWindow.document.close();
}
