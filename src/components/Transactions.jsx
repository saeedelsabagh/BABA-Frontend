import FormDialog from "./FormDialog.jsx";
import AuthenticatedImage from "./AuthenticatedImage.jsx";
import { MuiInput, MuiSelect } from "./MuiControls.jsx";
import NoteField from "./NoteField.jsx";
import { Button, Table, TableBody, TableCell, TableHead, TableRow } from "@mui/material";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import {
  Search,
  Plus,
  Upload,
  X,
  FileImage,
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Pencil,
  Trash2,
  Printer,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { printTransaction } from "../printTransaction.js";
import InfiniteLoadMore from "./InfiniteLoadMore.jsx";
import { api } from "../api/baba.js";
import { toTransactionView, transactionTypes, transactionTypeInfo, currentLocalDateTime } from "../api/transactions.js";
import InvoicePicker from "./InvoicePicker.jsx";

const money = (value) =>
  `${Number(value || 0).toLocaleString("en-US")} ج.م`;

const emptyForm = () => ({
  customerId: "",
  invoiceId: "",
  type: "INCOME",
  method: "",
  otherMethod: "",
  amount: "",
  date: currentLocalDateTime(),
  note: "",
  reference: "",
});

export default function Transactions({
  transactions = [],
  onCreate,
  onUpdate,
  onDelete,
  customers = [],
  setCustomers,
}) {
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [activeMethod, setActiveMethod] = useState("الكل");
  const [showForm, setShowForm] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [imageName, setImageName] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [dateTouched, setDateTouched] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [previewReceipt, setPreviewReceipt] = useState(null);
  const [previewZoom, setPreviewZoom] = useState(100);
  const [pageRows, setPageRows] = useState([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [totalRows, setTotalRows] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [pageLoading, setPageLoading] = useState(false);
  const [pageError, setPageError] = useState("");
  const [listVersion, setListVersion] = useState(0);
  const pageLoadingRef = useRef(false);
  const fileRef = useRef(null);

  const [form, setForm] = useState(
    emptyForm(),
  );

  const filtered = pageRows;
  const pageFilters = {
    keyword: search.trim(),
    paymentMethod: activeMethod === "فودافون كاش" ? "VODAFONE_CASH"
      : activeMethod === "إنستا باي" ? "INSTAPAY"
        : activeMethod === "البريد" ? "POSTAL_TRANSFER" : "",
    fromDate,
    toDate,
    size: 25,
  };
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      pageLoadingRef.current = true;
      setPageLoading(true);
      setPageError("");
      try {
        const result = await api.transactions.page({ ...pageFilters, page: 0 });
        if (!active) return;
        setPageRows((result.content || []).map(toTransactionView));
        setPageIndex(0);
        setTotalRows(Number(result.totalElements || 0));
        setHasNextPage(Boolean(result.hasNext));
      } catch (error) {
        if (active) setPageError(error.message || "تعذر تحميل المعاملات");
      } finally {
        pageLoadingRef.current = false;
        if (active) setPageLoading(false);
      }
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [search, fromDate, toDate, activeMethod, listVersion]);

  const loadMore = useCallback(async () => {
    if (!hasNextPage || pageLoadingRef.current) return;
    pageLoadingRef.current = true;
    setPageLoading(true);
    try {
      const nextPage = pageIndex + 1;
      const result = await api.transactions.page({ ...pageFilters, page: nextPage });
      setPageRows((current) => [...current, ...(result.content || []).map(toTransactionView)]);
      setPageIndex(nextPage);
      setHasNextPage(Boolean(result.hasNext));
      setTotalRows(Number(result.totalElements || 0));
    } catch (error) {
      setPageError(error.message || "تعذر تحميل المزيد من المعاملات");
    } finally {
      pageLoadingRef.current = false;
      setPageLoading(false);
    }
  }, [hasNextPage, pageIndex, search, fromDate, toDate, activeMethod]);

  const save = async (event) => {
    event.preventDefault();
    setSaveError("");

    const selectedCustomer = customers.find((customer) => String(customer.id) === String(form.customerId));
    if (transactionTypeInfo(form.type).needsCustomer && !selectedCustomer) {
      setSaveError("اختار العميل أو التاجر المرتبط بالمعاملة.");
      return;
    }
    const paymentMethods = {
      "نقدي": "CASH",
      "تحويل بنكي": "BANK_TRANSFER",
      "فودافون كاش": "VODAFONE_CASH",
      "اورنج كاش": "ORANGE_CASH",
      "اتصالات كاش": "ETISALAT_CASH",
      "WE Pay": "WE_PAY",
      "إنستا باي": "INSTAPAY",
      "البريد المصري": "POSTAL_TRANSFER",
      "طريقة دفع أخرى": "OTHER",
    };

    if (!paymentMethods[form.method]) {
      setSaveError("اختر طريقة الدفع لإضافة المعاملة.");
      return;
    }
    if (form.method === "طريقة دفع أخرى" && !form.otherMethod.trim()) {
      setSaveError("أدخل اسم طريقة الدفع الأخرى.");
      return;
    }

    const amount = Number(form.amount) || 0;
    const payload = {
      customerId: selectedCustomer?.id || null,
      invoiceId: form.invoiceId ? Number(form.invoiceId) : null,
      type: form.type,
      paymentMethod: paymentMethods[form.method],
      paymentMethodDetails: form.method === "طريقة دفع أخرى"
        ? form.otherMethod.trim()
        : null,
      amount,
      createdAt: dateTouched ? (form.date.length === 16 ? `${form.date}:00` : form.date) : undefined,
      reference: form.reference.trim() || null,
      notes: form.note.trim() || null,
    };

    setSaving(true);
    try {
      if (editingTransaction) await onUpdate(editingTransaction.id, payload, imageFile);
      else await onCreate(payload, imageFile);
      setListVersion((version) => version + 1);
      setShowForm(false);
      setEditingTransaction(null);
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      setImageUrl("");
      setImageName("");
      setImageFile(null);
      setForm(emptyForm());
      setDateTouched(false);
    } catch (error) {
      setSaveError(error.message || "تعذر حفظ المعاملة");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (transaction) => {
    setDateTouched(false);
    setEditingTransaction(transaction);
    setForm({
      customerId: String(transaction.customerId || ""),
      invoiceId: String(transaction.invoiceId || ""),
      type: transaction.cashDirection === "OUT" ? "EXPENSE" : "INCOME",
      method: transaction.paymentMethod === "OTHER"
        ? "طريقة دفع أخرى"
        : transaction.method,
      otherMethod: transaction.paymentMethodDetails || "",
      amount: String(transaction.amount || ""),
      date: transaction.createdAt?.slice(0, 16) || currentLocalDateTime(),
      note: transaction.note || "",
      reference: transaction.reference || "",
    });
    setImageFile(null);
    setImageUrl("");
    setImageName("");
    setSaveError("");
    setShowForm(true);
  };

  const removeTransaction = async (transaction) => {
    if (!window.confirm(`حذف المعاملة رقم ${transaction.id}؟`)) return;
    try {
      await onDelete(transaction.id);
      setListVersion((version) => version + 1);
    } catch (error) {
      alert(error.message || "تعذر حذف المعاملة");
    }
  };
  const chooseImage = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert("اختار ملف صورة من فضلك.");
      return;
    }
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageName(file.name);
    setImageFile(file);
    setImageUrl(URL.createObjectURL(file));
    setShowForm(true);
  };
  const removeImage = () => {
    if (imageUrl) {
      URL.revokeObjectURL(imageUrl);
    }

    setImageUrl("");
    setImageName("");
    setImageFile(null);
  };

  const totalReceived = filtered
    .filter((transaction) => transaction.cashDirection === "IN")
    .reduce(
      (sum, transaction) =>
        sum + Number(transaction.amount || 0),
      0,
    );

  const totalPaid = filtered
    .filter((transaction) => transaction.cashDirection === "OUT")
    .reduce(
      (sum, transaction) =>
        sum + Number(transaction.amount || 0),
      0,
    );

  const net = totalReceived - totalPaid;

  return (
    <div className="page-stack transactions-page" dir="rtl">
      <div className="page-heading transactions-heading">
        <div>
          <p className="eyebrow">الحركة المالية</p>
          <h1>المعاملات</h1>
          <p className="muted">
            تسجيل ومراجعة المقبوضات والمصروفات والإيصالات.
          </p>
        </div>

        <div className="row-actions transactions-heading-actions">
          <Button
            type="button"
            className="btn-secondary"
            aria-label="إضافة صورة إيصال"
            title="إضافة صورة إيصال"
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={19} />
          </Button>

          <MuiInput
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={chooseImage}
          />

          <Button
            type="button"
            className="btn-primary"
            onClick={() => setShowForm((previous) => !previous)}
          >
            <Plus size={19} />
            طريقة الدفع
          </Button>ِِ
        </div>ِِ
      </div>

      {showForm && (
        <FormDialog title={editingTransaction ? "تعديل المعاملة" : "إضافة معاملة"} onClose={() => { setShowForm(false); setEditingTransaction(null); removeImage(); }} busy={saving}><form
          className="panel form-grid transactions-form"
          onSubmit={save}
        >
          {imageUrl && (
            <div className="receipt-review transactions-receipt-review">
              <div className="panel-heading">
                <h2>
                  <FileImage size={19} />
                  مراجعة صورة الإيصال
                </h2>

                <Button
                  type="button"
                  className="icon-button"
                  onClick={removeImage}
                  aria-label="إزالة الصورة"
                >
                  <X size={18} />
                </Button>
              </div>

              <AuthenticatedImage
                src={imageUrl}
                alt="صورة الإيصال المرفوع"
                className="receipt-preview transactions-receipt-preview"
              />

              <p className="muted">{imageName}</p>

              <p className="notice">
                أدخل بيانات المعاملة يدويًا. سيتم حفظ صورة الإيصال مع المعاملة.
              </p>
            </div>
          )}

          <label>
            النوع

            <MuiSelect
              value={form.type}
              onChange={(event) =>
                setForm({
                  ...form,
                  type: event.target.value,
                })
              }
            >
              {transactionTypes.filter((type) => type.value === "INCOME" || type.value === "EXPENSE").map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
            </MuiSelect>
          </label>

          <label>
            العميل

            <MuiSelect
              value={form.customerId}
              onChange={(event) =>
                setForm({
                  ...form,
                  customerId: event.target.value,
                  invoiceId: "",
                })
              }
            >
              <option value="">بدون عميل</option>

              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
            </MuiSelect>
          </label>

          <InvoicePicker customerId={form.customerId} value={form.invoiceId} onSelect={(invoice) => setForm((current) => ({
            ...current, invoiceId: invoice ? String(invoice.id) : "",
            type: invoice ? invoice.direction === "PURCHASE" ? "EXPENSE" : "INCOME" : current.type,
          }))} />

          <label>
            المبلغ

            <MuiInput
              type="number"
              min="0.01"
              step="0.01"
              required
              value={form.amount}
              onChange={(event) =>
                setForm({
                  ...form,
                  amount: event.target.value,
                })
              }
            />
          </label>

          <label>
            طريقة الدفع

            <MuiSelect
              required
              value={form.method}
              onChange={(event) =>
                setForm({
                  ...form,
                  method: event.target.value,
                  otherMethod: event.target.value === "طريقة دفع أخرى" ? form.otherMethod : "",
                })
              }
            >
              <option value="">اختر طريقة الدفع</option>
              <option>نقدي</option>
              <option>البريد المصري</option>
              <option>تحويل بنكي</option>
              <option>فودافون كاش</option>
              <option>اورنج كاش</option>
              <option>اتصالات كاش</option>
              <option>WE Pay</option>
              <option>إنستا باي</option>
              <option>طريقة دفع أخرى</option>
            </MuiSelect>
          </label>

          {form.method === "طريقة دفع أخرى" && (
            <label>
              اسم طريقة الدفع
              <MuiInput
                required
                value={form.otherMethod}
                onChange={(event) => setForm({ ...form, otherMethod: event.target.value })}
                placeholder="مثال: محفظة أو طريقة دفع أخرى"
              />
            </label>
          )}

          <label>
            التاريخ والوقت

            <MuiInput
              type="datetime-local"
              required
              value={form.date}
              onChange={(event) => {
                setDateTouched(true);
                setForm({ ...form, date: event.target.value });
              }}
            />
            <small className="muted">لو ما غيّرتش الوقت، هيتسجل وقت الحفظ تلقائيًا.</small>
          </label>

          <label>
            رقم العملية / المرجع

            <MuiInput
              value={form.reference}
              onChange={(event) =>
                setForm({
                  ...form,
                  reference: event.target.value,
                })
              }
              placeholder="تفاصيل المعاملة"
            />
          </label>

          <div className="wide-field">
            <NoteField label="ملاحظات المعاملة" value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} rows={3} placeholder="اكتب تفاصيل المعاملة" />
          </div>

          {saveError && <p className="notice" role="alert">{saveError}</p>}

          <div className="form-actions transactions-form-actions">
            <Button className="btn-primary" type="submit" disabled={saving}>
              {saving ? "جارٍ الحفظ..." : editingTransaction ? "حفظ التعديلات" : "إضافة المعاملة"}
            </Button>

            <Button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setShowForm(false);
                setEditingTransaction(null);
                removeImage();
              }}
            >
              إلغاء
            </Button>
          </div>
        </form></FormDialog>
      )}

      <section className="panel transactions-table-panel">
        {pageError && <p className="error-message" role="alert">{pageError}</p>}
        <div className="transactions-filter-bar">
          {["الكل", "فودافون كاش", "إنستا باي", "البريد"].map(
            (method) => (
              <Button
                key={method}
                type="button"
                className={
                  activeMethod === method
                    ? "btn-primary"
                    : "btn-secondary"
                }
                onClick={() => setActiveMethod(method)}
              >
                {method === "الكل" ? "كل المعاملات" : method}
              </Button>
            ),
          )}
        </div>

        <div className="table-toolbar transactions-toolbar">
          <label className="local-search transactions-search">
            <Search size={19} />

            <MuiInput
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ابحث في المعاملات..."
            />
          </label>

          <div className="transaction-date-filters">
            <label>من تاريخ<MuiInput type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label>
            <label>إلى تاريخ<MuiInput type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label>
          </div>

          <span className="muted transactions-count">
            {totalRows} معاملة
          </span>
        </div>

        <div className="table-scroll transactions-table-scroll">
          <Table className="transactions-table">
            <TableHead>
              <TableRow>
                <TableCell>م</TableCell>
                <TableCell>التاريخ</TableCell>
                <TableCell>العميل</TableCell>
                <TableCell>النوع</TableCell>
                <TableCell>المبلغ</TableCell>
                <TableCell>طريقة الدفع</TableCell>
                <TableCell>رقم العملية</TableCell>
                <TableCell>الإيصال</TableCell>
                <TableCell>الإجراءات</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {pageRows.map((transaction, index) => (
                <Fragment key={transaction.id}><TableRow>
                  <TableCell>{index + 1}</TableCell>

                  <TableCell>{transaction.date}</TableCell>

                  <TableCell>
                    {transaction.customer || "—"}
                  </TableCell>

                  <TableCell>
                    <span
                      className={`status ${
                        transaction.cashDirection === "IN"
                          ? "status-success"
                          : "status-danger"
                      }`}
                    >
                      {transaction.cashDirection === "IN" ? (
                        <ArrowDownLeft size={15} />
                      ) : (
                        <ArrowUpRight size={15} />
                      )}

                      {transaction.type}
                    </span>
                  </TableCell>

                  <TableCell>
                    <strong className="transaction-amount">
                      {money(transaction.amount)}
                    </strong>
                  </TableCell>

                  <TableCell>{transaction.method}</TableCell>

                  <TableCell>
                    {transaction.reference || "—"}
                  </TableCell>

                  <TableCell>
                    {transaction.receiptImage ? (
                      <button
                        type="button"
                        className="transaction-receipt-preview-button"
                        title="عرض صورة الإيصال"
                        onClick={() => {
                          setPreviewZoom(100);
                          setPreviewReceipt({
                            src: transaction.receiptImage,
                            alt: `إيصال المعاملة ${transaction.reference || transaction.id}`,
                          });
                        }}
                      >
                        <AuthenticatedImage src={transaction.receiptImage} alt="معاينة الإيصال" loading="lazy" />
                        <span>عرض الإيصال</span>
                      </button>
                    ) : (
                      "—"
                    )}
                  </TableCell>

                  <TableCell>
                    <div className="row-actions">
                      <Button type="button" className="small-icon" title="تعديل المعاملة" onClick={() => startEdit(transaction)}><Pencil size={16} /></Button>
                      <Button type="button" className="small-icon danger-icon" title="حذف المعاملة" onClick={() => removeTransaction(transaction)}><Trash2 size={16} /></Button>
                      <Button type="button" className="small-icon" title="طباعة المعاملة" onClick={() => printTransaction(transaction)}><Printer size={16} /></Button>
                    </div>
                  </TableCell>
                </TableRow>{transaction.note && <TableRow className="note-table-row"><TableCell colSpan={9}><strong>ملاحظات المعاملة:</strong> {transaction.note}</TableCell></TableRow>}</Fragment>
              ))}

              {pageRows.length === 0 && !pageLoading && (
                <TableRow>
                  <TableCell colSpan={9}>
                    <div className="empty-state transactions-empty">
                      لا توجد معاملات مطابقة.
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {pageLoading && <p className="muted" role="status">جارٍ تحميل المعاملات...</p>}
        <InfiniteLoadMore hasMore={hasNextPage} onLoadMore={loadMore} loadedCount={pageRows.length} totalCount={totalRows} />

        <div className="table-summary transactions-summary">
          <div className="transactions-summary-item">
            <span>
              <ArrowDownLeft size={17} />
              إجمالي الاستلام في المعاملات المحمّلة
            </span>
            <strong>{money(totalReceived)}</strong>
          </div>

          <div className="transactions-summary-item">
            <span>
              <ArrowUpRight size={17} />
              إجمالي الصرف في المعاملات المحمّلة
            </span>
            <strong>{money(totalPaid)}</strong>
          </div>

          <div className="transactions-summary-item transactions-net">
            <span>
              <Wallet size={17} />
              صافي النقدية للمعاملات المحمّلة
            </span>
            <strong>{money(net)}</strong>
          </div>
        </div>
      </section>

      {previewReceipt && (
        <div
          className="receipt-preview-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPreviewReceipt(null);
          }}
        >
          <section className="receipt-preview-dialog" role="dialog" aria-modal="true" aria-label="صورة إيصال المعاملة">
            <div className="receipt-preview-heading">
              <strong>{previewReceipt.alt}</strong>
              <div className="receipt-zoom-controls" dir="ltr">
                <Button type="button" className="small-icon" aria-label="تصغير الصورة" title="تصغير" onClick={() => setPreviewZoom((zoom) => Math.max(50, zoom - 10))}><ZoomOut size={18} /></Button>
                <input aria-label="مستوى تكبير صورة الإيصال" type="range" min="50" max="300" step="10" value={previewZoom} onChange={(event) => setPreviewZoom(Number(event.target.value))} />
                <Button type="button" className="small-icon" aria-label="تكبير الصورة" title="تكبير" onClick={() => setPreviewZoom((zoom) => Math.min(300, zoom + 10))}><ZoomIn size={18} /></Button>
                <button type="button" className="receipt-zoom-reset" onClick={() => setPreviewZoom(100)}>{previewZoom}%</button>
                <Button type="button" className="small-icon" aria-label="إغلاق صورة الإيصال" title="إغلاق" onClick={() => setPreviewReceipt(null)}><X size={18} /></Button>
              </div>
            </div>
            <div className="receipt-preview-image-viewport">
              <AuthenticatedImage src={previewReceipt.src} alt={previewReceipt.alt} style={{ width: `${previewZoom}%` }} />
            </div>
          </section>
        </div>
      )}
    </div>
  );
}







