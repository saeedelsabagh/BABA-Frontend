const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]);

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? escapeHtml(value)
    : escapeHtml(date.toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" }));
};

const movementLabel = (row) => {
  if (String(row.notes || "").startsWith("مرتجع مخزون ")) return "مرتجع";
  return { IN: "إضافة", OUT: "صرف", ADJUSTMENT: "تسوية" }[row.type] || "حركة مخزون";
};

export const movementNoteArabic = (value) => {
  const note = String(value || "");
  const fixed = {
    "Initial stock added to warehouse": "إضافة رصيد أولي للمخزن",
    "Manual warehouse stock adjustment": "تعديل يدوي لكمية المخزن",
  };
  if (fixed[note]) return fixed[note];
  const prefixes = [
    ["Stock correction for edited invoice ", "تصحيح مخزون لفاتورة معدلة "],
    ["Cancellation of invoice ", "إلغاء الفاتورة "],
    ["Edited invoice ", "تعديل الفاتورة "],
    ["Invoice ", "فاتورة "],
  ];
  const prefix = prefixes.find(([english]) => note.startsWith(english));
  return prefix ? prefix[1] + note.slice(prefix[0].length) : note;
};

export function buildStockMovementsPrintHtml({ rows, filters, printedAt = new Date() }) {
  const entries = Array.isArray(rows) ? rows : [];
  const details = [
    ["المخزن", filters.warehouse || "كل المخازن"],
    ["الصنف", filters.product || "كل الأصناف"],
    ["نوع الحركة", filters.type || "كل الحركات"],
    ["من تاريخ", filters.fromDate || "بداية السجل"],
    ["إلى تاريخ", filters.toDate || "تاريخ الطباعة"],
    ["البحث", filters.search || "بدون بحث"],
  ];
  const filterHtml = details.map(([label, value]) =>
    '<div><strong>' + escapeHtml(label) + ':</strong> ' + escapeHtml(value) + '</div>'
  ).join("");
  const body = entries.length
    ? entries.map((row, index) => {
      const source = row.invoiceItemId != null ? "فاتورة" :
        movementLabel(row) === "مرتجع" ? "عملية مرتجع" : "حركة يدوية";
      const quantity = Number(row.quantity || 0);
      return '<tr><td>' + (index + 1).toLocaleString("ar-EG") +
        '</td><td>' + formatDate(row.createdAt) +
        '</td><td>' + escapeHtml(movementLabel(row)) +
        '</td><td>' + escapeHtml(row.productName || "صنف محذوف") +
        '</td><td>' + escapeHtml(row.warehouseName || "مخزن محذوف") +
        '</td><td>' + (Number.isFinite(quantity) ? quantity.toLocaleString("ar-EG", { maximumFractionDigits: 20 }) : "—") +
        '</td><td>' + escapeHtml(source) +
        '</td><td class="notes">' + escapeHtml(movementNoteArabic(row.notes) || "—") + '</td></tr>';
    }).join("")
    : '<tr><td colspan="8" class="empty">لا توجد حركات مطابقة للفلاتر.</td></tr>';
  const added = entries.filter((row) => row.type === "IN").length;
  const removed = entries.filter((row) => row.type === "OUT").length;
  return [
    '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير حركات المخزون</title>',
    '<style>@page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}',
    'body{margin:0;font-family:Tahoma,Arial,sans-serif;color:#17243a;background:#fff;font-size:12px}',
    'header{display:flex;align-items:start;justify-content:space-between;border-bottom:2px solid #2459d6;padding-bottom:12px}',
    'h1{margin:0;font-size:22px}header small{color:#53647b}',
    '.filters{display:grid;grid-template-columns:repeat(3,1fr);gap:8px 16px;margin:15px 0;padding:12px;background:#f2f6fc;border:1px solid #dbe4f0;border-radius:8px}',
    '.summary{display:flex;gap:18px;margin-bottom:12px;font-weight:bold}',
    'table{width:100%;border-collapse:collapse}th,td{border:1px solid #aebbd0;padding:7px;text-align:right;vertical-align:top}',
    'th{background:#eaf1fb}tr{break-inside:avoid}thead{display:table-header-group}',
    '.notes{white-space:pre-wrap;overflow-wrap:anywhere;max-width:280px}.empty{text-align:center;padding:20px}',
    'footer{margin-top:16px;color:#53647b}',
    '@media screen{body{max-width:1200px;margin:24px auto;padding:20px}}</style></head><body>',
    '<header><h1>تقرير حركات المخزون</h1><small>تاريخ الطباعة: ' + formatDate(printedAt) + '</small></header>',
    '<section class="filters" aria-label="فلاتر التقرير">' + filterHtml + '</section>',
    '<div class="summary"><span>إجمالي الحركات: ' + entries.length.toLocaleString("ar-EG") +
      '</span><span>حركات الإضافة: ' + added.toLocaleString("ar-EG") +
      '</span><span>حركات الصرف: ' + removed.toLocaleString("ar-EG") + '</span></div>',
    '<table><thead><tr><th>م</th><th>التاريخ والوقت</th><th>نوع الحركة</th><th>الصنف</th><th>المخزن</th><th>الكمية</th><th>المصدر</th><th>الملاحظات</th></tr></thead><tbody>' + body + '</tbody></table>',
    '<footer>يشمل التقرير كل الحركات المطابقة للفلاتر، وليس الصفحة المعروضة فقط.</footer></body></html>',
  ].join("");
}

export function printStockMovementsReport(options) {
  const printWindow = window.open("", "_blank");
  if (!printWindow) throw new Error("تعذر فتح صفحة الطباعة. اسمح بالنوافذ المنبثقة ثم حاول مرة أخرى.");
  printWindow.opener = null;
  printWindow.addEventListener("load", () => {
    printWindow.focus();
    printWindow.print();
  }, { once: true });
  printWindow.document.open();
  printWindow.document.write(buildStockMovementsPrintHtml(options));
  printWindow.document.close();
}
