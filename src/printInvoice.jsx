const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}[char]));

const money = (value) => `${Number(value || 0).toLocaleString("ar-EG", { maximumFractionDigits: 20 })} ج.م`;

export function printInvoice(invoice) {
  const isPurchase = invoice.direction === "PURCHASE";
  const printWindow = window.open("", "_blank", "width=900,height=700");
  if (!printWindow) {
    alert("اسمح بفتح نافذة الطباعة للمتصفح ثم حاول مرة أخرى.");
    return;
  }

  const rows = (invoice.items || []).map((item, index) => {
    const quantity = Number(item.quantity ?? item.qty ?? 0);
    const price = Number(item.unitPrice ?? item.price ?? 0);
    const total = Number(item.lineTotal ?? item.total ?? quantity * price);
    return `<tr><td>${index + 1}</td><td>${escapeHtml(item.productName ?? item.name ?? item.product)}</td><td>${quantity}</td><td>${money(price)}</td><td>${money(total)}</td><td>${escapeHtml(item.notes || "—")}</td></tr>`;
  }).join("");

  printWindow.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>فاتورة ${escapeHtml(invoice.invoiceNumber ?? invoice.id)}</title><style>body{font-family:Arial,sans-serif;margin:32px;color:#111}h1{text-align:center;margin:0 0 24px}.meta{display:flex;justify-content:space-between;margin-bottom:20px}.meta div{margin:4px}table{width:100%;border-collapse:collapse;margin:18px 0}th,td{border:1px solid #777;padding:9px;text-align:right}th{background:#eee}.total{font-size:20px;font-weight:bold;margin-top:18px;text-align:left}.notes{margin-top:24px;white-space:pre-wrap}@media print{body{margin:12mm}}</style></head><body><h1>فاتورة ${isPurchase ? "شراء" : "بيع"}</h1><div class="meta"><div>رقم الفاتورة: ${escapeHtml(invoice.invoiceNumber ?? invoice.id)}</div><div>التاريخ: ${escapeHtml(invoice.date ?? invoice.createdAt ?? "")}</div><div>${isPurchase ? "المورد" : "العميل"}: ${escapeHtml(invoice.customerName ?? invoice.customer ?? (isPurchase ? "مورد" : "عميل قطاعي"))}</div></div><table><thead><tr><th>م</th><th>الصنف</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th><th>ملاحظة الصنف</th></tr></thead><tbody>${rows}</tbody></table><div class="total">الإجمالي: ${money(invoice.total)}</div>${invoice.discount ? `<div>الخصم: ${money(invoice.discount)}</div>` : ""}${invoice.notes ? `<div class="notes">ملاحظات: ${escapeHtml(invoice.notes)}</div>` : ""}<script>window.onload=()=>{window.focus();window.print();};</script></body></html>`);
  printWindow.document.close();
}
