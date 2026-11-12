export const toInvoiceView = (invoice, paymentSummary = {}) => {
  const legacySale = (Boolean(invoice.customerId) && !String(invoice.invoiceNumber || "").startsWith("PUR-"))
    || /^(RET-|DEMO-RETAIL)/.test(invoice.invoiceNumber || "");
  const direction = legacySale ? "SALE" : invoice.direction || "SALE";
  return {
    ...invoice,
    direction,
    customer: invoice.customerName || (direction === "PURCHASE" ? "مورد" : "عميل قطاعي"),
    date: invoice.createdAt?.slice(0, 10) || "",
    total: Number(invoice.total || 0),
    paid: Number(invoice.paid ?? paymentSummary?.[invoice.id] ?? 0),
    items: (invoice.items || []).map((item) => ({
      ...item,
      name: item.productName || "",
      qty: Number(item.quantity || 0),
      quantity: Number(item.quantity || 0),
      price: Number(item.unitPrice || 0),
    })),
  };
};
