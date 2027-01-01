import FormDialog from "./FormDialog.jsx";
﻿import { useCallback, useEffect, useState } from "react";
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
import { printTransaction } from "../printTransaction.jsx";
import { currentLocalDateTime, listCustomerTransactions } from "../api/transactions.jsx";
import { api } from "../api/baba.jsx";
import InfiniteLoadMore, { useBackendInfiniteList } from "./InfiniteLoadMore.jsx";

const money = (n) =>
  `${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 20 })} ج.م`;

export default function CustomerTransactions({
  customer,
  onBack,
  onCreate,
  onUpdate,
  onDelete,
  onRefresh,
}) {
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [dateTouched, setDateTouched] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [form, setForm] = useState({ type: "INCOME", invoiceId: "", paymentMethod: "CASH", amount: "", reference: "", notes: "", paymentMethodDetails: "", createdAt: currentLocalDateTime() });
  const [summary, setSummary] = useState(null);
  const fetchPage = useCallback((page, size) => customer?.id
    ? listCustomerTransactions(customer.id, page, size, { fromDate, toDate })
    : Promise.resolve({ content: [], totalElements: 0, hasNext: false }), [customer?.id, fromDate, toDate]);
  const { items: rows, totalCount, hasMore, loading, error, loadMore, reload } = useBackendInfiniteList(
    fetchPage, `${customer?.id || ""}|${fromDate}|${toDate}`,
  );
  useEffect(() => {
    if (!customer?.id) return undefined;
    let active = true;
    setSummary(null);
    api.transactions.summaryForCustomer(customer.id, { fromDate, toDate })
      .then((result) => { if (active) setSummary(result); })
      .catch(() => { if (active) setSummary(null); });
    return () => { active = false; };
  }, [customer?.id, fromDate, toDate]);
  const reloadTransactions = async () => {
    await reload();
    setSummary(await api.transactions.summaryForCustomer(customer.id, { fromDate, toDate }));
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        type: form.type,
        invoiceId: form.invoiceId ? Number(form.invoiceId) : null,
        paymentMethod: form.paymentMethod,
        paymentMethodDetails: form.paymentMethod === "OTHER" ? form.paymentMethodDetails.trim() || null : null,
        amount: form.amount === "" ? null : Number(form.amount),
        reference: form.reference.trim() || null,
        notes: form.notes.trim() || null,
        createdAt: dateTouched && form.createdAt ? (form.createdAt.length === 16 ? `${form.createdAt}:00` : form.createdAt) : undefined,
      };
      if (editingTransaction) await onUpdate(customer.id, editingTransaction.id, payload, receipt);
      else await onCreate(customer.id, payload, receipt);
      await onRefresh?.();
      await reloadTransactions();
      setEditingTransaction(null);
      setForm({ type: "INCOME", invoiceId: "", paymentMethod: "CASH", amount: "", reference: "", notes: "", paymentMethodDetails: "", createdAt: currentLocalDateTime() });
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
      type: transaction.cashDirection === "OUT" ? "EXPENSE" : "INCOME",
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
    setDeletingId(transaction.id);
    try { await onDelete(transaction.id, customer.id); await reloadTransactions(); }
    catch (error) { alert(error.message || "تعذر حذف المعاملة"); }
    finally { setDeletingId(null); }
  };

  if (!customer) {
    return (
      <div className="panel empty-state">اختار عميل من صفحة العملاء الأول.</div>
    );
  }

  const received = Number(summary?.received || 0);
  const spent = Number(summary?.spent || 0);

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
          <label>حركة المبلغ<MuiSelect value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}><option value="INCOME">استلمنا منه</option><option value="EXPENSE">دفعنا له</option></MuiSelect></label>
          <label>طريقة الدفع<MuiSelect value={form.paymentMethod} onChange={(event) => setForm({ ...form, paymentMethod: event.target.value })}><option value="CASH">نقدي</option><option value="VODAFONE_CASH">فودافون كاش</option><option value="ORANGE_CASH">أورنج كاش</option><option value="ETISALAT_CASH">اتصالات كاش</option><option value="WE_PAY">WE Pay</option><option value="INSTAPAY">إنستا باي</option><option value="POSTAL_TRANSFER">البريد المصري</option><option value="BANK_TRANSFER">تحويل بنكي</option><option value="OTHER">محفظة أخرى</option></MuiSelect></label>
          {form.paymentMethod === "OTHER" && <label>اسم المحفظة<MuiInput value={form.paymentMethodDetails} onChange={(event) => setForm({ ...form, paymentMethodDetails: event.target.value })} /></label>}
          <label>التاريخ والوقت<MuiInput type="datetime-local" value={form.createdAt} onChange={(event) => { setDateTouched(true); setForm({ ...form, createdAt: event.target.value }); }} /><small className="muted">لو ما غيّرتش الوقت، هيتسجل وقت الحفظ تلقائيًا.</small></label>
          <label>المبلغ<MuiInput type="number" step="any" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} /></label>
          <label>رقم العملية<MuiInput value={form.reference} onChange={(event) => setForm({ ...form, reference: event.target.value })} /></label>
          <div className="wide-field"><NoteField label="ملاحظات المعاملة" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} rows={3} /></div>
          {receipt && <span className="muted">الإيصال: {receipt.name}</span>}
          <div className="form-actions"><Button type="submit" className="btn-primary" disabled={saving}>{saving ? "جاري الحفظ..." : editingTransaction ? "حفظ التعديل" : "حفظ المعاملة"}</Button><Button type="button" className="btn-secondary" disabled={saving} onClick={() => { setShowForm(false); setEditingTransaction(null); }}>إلغاء</Button></div>
        </form></FormDialog>
      )}
      <section className="panel customer-transactions-panel">
        <div className="customer-transactions-table-heading">
          <h2>سجل المعاملات</h2>

          <span className="muted customer-transactions-count">
            {summary?.count ?? totalCount} معاملة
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
              {rows.map((transaction, index) => (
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
                      <Button type="button" className="small-icon danger-icon" title={deletingId === transaction.id ? "جارٍ حذف المعاملة..." : "حذف المعاملة"} disabled={deletingId === transaction.id} onClick={() => removeTransaction(transaction)}><Trash2 size={16} /></Button>
                      <Button type="button" className="small-icon" title="طباعة المعاملة" onClick={() => printTransaction(transaction)}><Printer size={16} /></Button>
                    </div>
                  </TableCell>
                </TableRow>{transaction.note && <TableRow className="note-table-row"><TableCell colSpan={7}><strong>ملاحظات المعاملة:</strong> {transaction.note}</TableCell></TableRow>}</Fragment>
              ))}

              {!loading && !rows.length && (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="empty-state customer-transactions-empty"
                  >
                    {error || "لا توجد معاملات لهذا العميل."}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <InfiniteLoadMore hasMore={hasMore} onLoadMore={loadMore} loadedCount={rows.length} totalCount={totalCount} />

        <div className="table-summary customer-transactions-summary">
          <div>
            <span>إجمالي الاستلام</span>

            <strong className="customer-transaction-received">
              {summary ? money(received) : "—"}
            </strong>
          </div>

          <div>
            <span>إجمالي الصرف</span>

            <strong className="customer-transaction-spent">
              {summary ? money(spent) : "—"}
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
              {summary ? money(net) : "—"}
            </strong>
          </div>
        </div>
      </section>
    </div>
  );
}



