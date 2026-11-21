import FormDialog from "./FormDialog.jsx";
﻿import { useState } from "react";
import { Fragment } from "react";
import { MuiInput, MuiSelect } from "./MuiControls.jsx";
import NoteField from "./NoteField.jsx";

import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from "@mui/material";

import { ArrowRight, Pencil, Trash2, Printer } from "lucide-react";
import { printTransaction } from "../printTransaction.js";
import { transactionTypes, currentLocalDateTime } from "../api/transactions.js";
import InvoicePicker from "./InvoicePicker.jsx";
import InfiniteLoadMore, { useInfiniteList } from "./InfiniteLoadMore.jsx";

const money = (n) =>
  `${Number(n || 0).toLocaleString("en-US")} ج.م`;

export default function CustomerTransactions({
  customer,
  transactions = [],
  onBack,
  onCreate,
  onUpdate,
  onDelete,
  onRefresh,
}) {
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [dateTouched, setDateTouched] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [form, setForm] = useState({ type: "CUSTOMER_PAYMENT", invoiceId: "", paymentMethod: "CASH", amount: "", reference: "", notes: "", paymentMethodDetails: "", createdAt: currentLocalDateTime() });

  const save = async (event) => {
    event.preventDefault();
    if (!Number(form.amount) || Number(form.amount) <= 0) return alert("اكتب مبلغًا صحيحًا.");
    setSaving(true);
    try {
      const payload = {
        type: form.type,
        invoiceId: form.invoiceId ? Number(form.invoiceId) : null,
        paymentMethod: form.paymentMethod,
        paymentMethodDetails: form.paymentMethod === "OTHER" ? form.paymentMethodDetails.trim() : null,
        amount: Number(form.amount),
        reference: form.reference.trim() || null,
        notes: form.notes.trim() || null,
        createdAt: dateTouched && form.createdAt ? (form.createdAt.length === 16 ? `${form.createdAt}:00` : form.createdAt) : undefined,
      };
      if (editingTransaction) await onUpdate(customer.id, editingTransaction.id, payload, receipt);
      else await onCreate(customer.id, payload, receipt);
      await onRefresh?.();
      setEditingTransaction(null);
      setForm({ type: "CUSTOMER_PAYMENT", invoiceId: "", paymentMethod: "CASH", amount: "", reference: "", notes: "", paymentMethodDetails: "", createdAt: currentLocalDateTime() });
      setReceipt(null);
      setDateTouched(false);
      setShowForm(false);
    } catch (error) {
      alert(error.message || "تعذر حفظ المعاملة");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (transaction) => {
    setDateTouched(false);
    setEditingTransaction(transaction);
    setForm({
      type: transaction.typeCode,
      invoiceId: String(transaction.invoiceId || ""),
      paymentMethod: transaction.paymentMethod || "OTHER",
      amount: String(transaction.amount || ""),
      reference: transaction.reference || "",
      notes: transaction.note || "",
      paymentMethodDetails: transaction.paymentMethodDetails || "",
      createdAt: transaction.createdAt?.slice(0, 16) || currentLocalDateTime(),
    });
    setReceipt(null);
    setShowForm(true);
  };

  const removeTransaction = async (transaction) => {
    if (!window.confirm(`حذف المعاملة رقم ${transaction.id}؟`)) return;
    try { await onDelete(transaction.id, customer.id); }
    catch (error) { alert(error.message || "تعذر حذف المعاملة"); }
  };
  const rows = customer ? transactions.filter(
    (transaction) => String(transaction.customerId) === String(customer.id)
      && (!fromDate || transaction.date >= fromDate)
      && (!toDate || transaction.date <= toDate),
  ) : [];
  const { visibleItems, hasMore, loadMore } = useInfiniteList(rows, `${customer?.id || ""}|${fromDate}|${toDate}`);

  if (!customer) {
    return (
      <div className="panel empty-state">اختار عميل من صفحة العملاء الأول.</div>
    );
  }

  const received = rows
    .filter((transaction) => transaction.cashDirection === "IN")
    .reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);

  const spent = rows
    .filter((transaction) => transaction.cashDirection === "OUT")
    .reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);

  const net = received - spent;

  return (
    <div className="page-stack customer-transactions-page">
      <Button
        type="button"
        className="back-button customer-transactions-back"
        onClick={onBack}
      >
        <ArrowRight size={19} />
        الرجوع للعملاء
      </Button>

      <div className="page-heading customer-transactions-heading">
        <div>
          <p className="eyebrow">ملف العميل</p>

          <h1>معاملات {customer.name}</h1>

          <p className="muted">كل معاملات العميل المسجلة في صفحة الأونر.</p>
        </div>
      </div>
      <div className="transaction-actions">
        <button
          type="button"
          className="transaction-add-btn"
          onClick={() => setShowForm((previous) => !previous)}
        >
          + إضافة معاملة
        </button>

        <label className="transaction-upload-btn" title="إضافة صورة إيصال" aria-label="إضافة صورة إيصال">
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                setReceipt(file);
                setShowForm(true);
              }
            }}
          />
          <span>↥</span>
        </label>
      </div>
      {showForm && (
        <FormDialog title={editingTransaction ? "تعديل معاملة العميل" : "إضافة معاملة للعميل"} onClose={() => { setShowForm(false); setEditingTransaction(null); }} busy={saving}><form className="panel form-grid" onSubmit={save}>
          <label>سبب المعاملة<MuiSelect value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>{transactionTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</MuiSelect></label>
          <InvoicePicker customerId={customer.id} value={form.invoiceId} onSelect={(invoice) => setForm((current) => ({
            ...current, invoiceId: invoice ? String(invoice.id) : "",
            type: invoice ? invoice.direction === "PURCHASE" ? "SUPPLIER_PAYMENT" : "CUSTOMER_PAYMENT" : current.type,
          }))} />
          <label>طريقة الدفع<MuiSelect value={form.paymentMethod} onChange={(event) => setForm({ ...form, paymentMethod: event.target.value })}><option value="CASH">نقدي</option><option value="VODAFONE_CASH">فودافون كاش</option><option value="ORANGE_CASH">أورنج كاش</option><option value="ETISALAT_CASH">اتصالات كاش</option><option value="WE_PAY">WE Pay</option><option value="INSTAPAY">إنستا باي</option><option value="POSTAL_TRANSFER">البريد المصري</option><option value="BANK_TRANSFER">تحويل بنكي</option><option value="OTHER">محفظة أخرى</option></MuiSelect></label>
          {form.paymentMethod === "OTHER" && <label>اسم المحفظة<MuiInput required value={form.paymentMethodDetails} onChange={(event) => setForm({ ...form, paymentMethodDetails: event.target.value })} /></label>}
          <label>التاريخ والوقت<MuiInput type="datetime-local" required value={form.createdAt} onChange={(event) => { setDateTouched(true); setForm({ ...form, createdAt: event.target.value }); }} /><small className="muted">لو ما غيّرتش الوقت، هيتسجل وقت الحفظ تلقائيًا.</small></label>
          <label>المبلغ<MuiInput type="number" min="0.01" step="0.01" required value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} /></label>
          <label>رقم العملية<MuiInput value={form.reference} onChange={(event) => setForm({ ...form, reference: event.target.value })} /></label>
          <div className="wide-field"><NoteField label="ملاحظات المعاملة" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} rows={3} /></div>
          {receipt && <span className="muted">الإيصال: {receipt.name}</span>}
          <div className="form-actions"><Button type="submit" className="btn-primary" disabled={saving}>{saving ? "جاري الحفظ..." : editingTransaction ? "حفظ التعديل" : "حفظ المعاملة"}</Button><Button type="button" className="btn-secondary" onClick={() => { setShowForm(false); setEditingTransaction(null); }}>إلغاء</Button></div>
        </form></FormDialog>
      )}
      <section className="panel customer-transactions-panel">
        <div className="customer-transactions-table-heading">
          <h2>سجل المعاملات</h2>

          <span className="muted customer-transactions-count">
            {rows.length} معاملة
          </span>
        </div>

        <div className="transaction-date-filters customer-transaction-date-filters">
          <label>من تاريخ<MuiInput type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label>
          <label>إلى تاريخ<MuiInput type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label>
        </div>

        <div className="table-scroll customer-transactions-table-scroll">
          <Table className="customer-transactions-table">
            <TableHead>
              <TableRow>
                <TableCell>م</TableCell>
                <TableCell>التاريخ</TableCell>
                <TableCell>النوع</TableCell>
                <TableCell>المبلغ</TableCell>
                <TableCell>طريقة الدفع</TableCell>
                <TableCell>رقم العملية</TableCell>
                <TableCell>الإجراءات</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {visibleItems.map((transaction, index) => (
                <Fragment key={transaction.id}><TableRow>
                  <TableCell>{index + 1}</TableCell>

                  <TableCell className="customer-transaction-date">
                    {transaction.date || "—"}
                  </TableCell>

                  <TableCell>
                    <span
                      className={`status ${
                        transaction.cashDirection === "IN"
                          ? "status-success"
                          : "status-danger"
                      }`}
                    >
                      {transaction.type}
                    </span>
                  </TableCell>

                  <TableCell>
                    <strong
                      className={
                        transaction.cashDirection === "IN"
                          ? "customer-transaction-received"
                          : "customer-transaction-spent"
                      }
                    >
                      {money(transaction.amount)}
                    </strong>
                  </TableCell>

                  <TableCell>{transaction.method || "—"}</TableCell>

                  <TableCell className="customer-transaction-reference">
                    {transaction.reference || "—"}
                  </TableCell>

                  <TableCell>
                    <div className="row-actions">
                      <Button type="button" className="small-icon" title="تعديل المعاملة" onClick={() => startEdit(transaction)}><Pencil size={16} /></Button>
                      <Button type="button" className="small-icon danger-icon" title="حذف المعاملة" onClick={() => removeTransaction(transaction)}><Trash2 size={16} /></Button>
                      <Button type="button" className="small-icon" title="طباعة المعاملة" onClick={() => printTransaction(transaction)}><Printer size={16} /></Button>
                    </div>
                  </TableCell>
                </TableRow>{transaction.note && <TableRow className="note-table-row"><TableCell colSpan={7}><strong>ملاحظات المعاملة:</strong> {transaction.note}</TableCell></TableRow>}</Fragment>
              ))}

              {!rows.length && (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="empty-state customer-transactions-empty"
                  >
                    لا توجد معاملات لهذا العميل.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <InfiniteLoadMore hasMore={hasMore} onLoadMore={loadMore} loadedCount={visibleItems.length} totalCount={rows.length} />

        <div className="table-summary customer-transactions-summary">
          <div>
            <span>إجمالي الاستلام</span>

            <strong className="customer-transaction-received">
              {money(received)}
            </strong>
          </div>

          <div>
            <span>إجمالي الصرف</span>

            <strong className="customer-transaction-spent">
              {money(spent)}
            </strong>
          </div>

          <div>
            <span>صافي حركة النقدية</span>

            <strong
              className={
                net >= 0
                  ? "customer-transaction-received"
                  : "customer-transaction-spent"
              }
            >
              {money(net)}
            </strong>
          </div>
        </div>
      </section>
    </div>
  );
}



