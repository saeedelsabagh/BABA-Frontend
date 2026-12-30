import { api, API_BASE_URL_VALUE } from "./baba.jsx";

const methodLabels = {
  CASH: "\u0646\u0642\u062f\u064a",
  BANK_TRANSFER: "\u062a\u062d\u0648\u064a\u0644 \u0628\u0646\u0643\u064a",
  VODAFONE_CASH: "\u0641\u0648\u062f\u0627\u0641\u0648\u0646 \u0643\u0627\u0634",
  ORANGE_CASH: "\u0623\u0648\u0631\u0646\u062c \u0643\u0627\u0634",
  ETISALAT_CASH: "\u0627\u062a\u0635\u0627\u0644\u0627\u062a \u0643\u0627\u0634",
  WE_PAY: "WE Pay",
  INSTAPAY: "\u0625\u0646\u0633\u062a\u0627 \u0628\u0627\u064a",
  POSTAL_TRANSFER: "\u0627\u0644\u0628\u0631\u064a\u062f \u0627\u0644\u0645\u0635\u0631\u064a",
};

export const transactionTypes = [
  { value: "CUSTOMER_PAYMENT", label: "تحصيل من عميل", direction: "IN", needsCustomer: true },
  { value: "SUPPLIER_PAYMENT", label: "سداد لتاجر", direction: "OUT", needsCustomer: true },
  { value: "CUSTOMER_REFUND", label: "رد مبلغ لعميل", direction: "OUT", needsCustomer: true },
  { value: "SUPPLIER_REFUND", label: "استرداد من تاجر", direction: "IN", needsCustomer: true },
  { value: "CUSTOMER_ADVANCE", label: "عربون من عميل", direction: "IN", needsCustomer: true },
  { value: "SUPPLIER_ADVANCE", label: "دفعة مقدمة لتاجر", direction: "OUT", needsCustomer: true },
  { value: "INCOME", label: "استلمنا منه", direction: "IN", needsCustomer: false },
  { value: "EXPENSE", label: "دفعنا له", direction: "OUT", needsCustomer: false },
];

export const transactionTypeInfo = (value) => transactionTypes.find((item) => item.value === value)
  || { value, label: value || "—", direction: "OUT", needsCustomer: false };

export const currentLocalDateTime = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export const toTransactionView = (transaction) => ({
  ...transaction,
  id: transaction.id,
  date: transaction.createdAt?.slice(0, 10) || "",
  customer: transaction.customerName || "",
  type: transactionTypeInfo(transaction.type).label,
  typeCode: transaction.type,
  cashDirection: transactionTypeInfo(transaction.type).direction,
  method: methodLabels[transaction.paymentMethod]
    || transaction.paymentMethodDetails
    || "\u0645\u062d\u0641\u0638\u0629 \u0625\u0644\u0643\u062a\u0631\u0648\u0646\u064a\u0629 \u0623\u062e\u0631\u0649",
  amount: Number(transaction.amount || 0),
  note: transaction.notes || "",
  reference: transaction.reference || "",
  receiptImage: transaction.receiptUrl
    ? API_BASE_URL_VALUE + transaction.receiptUrl
    : "",
});

export const listTransactions = async () =>
  (await api.transactions.list()).map(toTransactionView);

export const listCustomerTransactions = async (customerId, page = 0, size = 25, filters = {}) => {
  const result = await api.transactions.forCustomer(customerId, { ...filters, page, size });
  return { ...result, content: (result.content || []).map(toTransactionView) };
};

export const createTransaction = async (payload, receiptFile) =>
  toTransactionView(await api.transactions.create(payload, receiptFile));

export const createCustomerTransaction = async (customerId, payload, receiptFile) =>
  toTransactionView(await api.transactions.create(payload, receiptFile, customerId));

export const updateTransaction = async (id, payload, receiptFile) =>
  toTransactionView(await api.transactions.update(id, payload, receiptFile));

export const updateCustomerTransaction = async (customerId, id, payload, receiptFile) =>
  toTransactionView(await api.transactions.update(id, payload, receiptFile, customerId));
