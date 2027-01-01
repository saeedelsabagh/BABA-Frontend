import { MuiInput } from "./MuiControls.jsx";
import FormDialog from "./FormDialog.jsx";
import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from "@mui/material";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/baba.jsx";
import { printInvoice } from "../printInvoice.jsx";
import InfiniteLoadMore from "./InfiniteLoadMore.jsx";
import { toInvoiceView } from "../api/invoices.js";
import { transactionTypeInfo } from "../api/transactions.jsx";
import {
  ArrowRight,
  Search,
  Pencil,
  Printer,
  Trash2,
  X,
} from "lucide-react";

const money = (n) => `${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 20 })} ج.م`;
const movementLabel = (entry) => entry.kind === "INVOICE" ? "فاتورة بيع"
  : entry.kind === "PURCHASE" ? "فاتورة شراء"
    : entry.kind === "RETURN" ? "مرتجع / تالف" : transactionTypeInfo(entry.transactionType).label;
const balanceLabel = (value) => Number(value) < 0 ? `علينا له: ${money(Math.abs(Number(value)))}`
  : Number(value) > 0 ? `لنا عنده: ${money(Number(value))}` : "الحساب متعادل";
const paymentLabels = { CASH: "نقدي", BANK_TRANSFER: "تحويل بنكي", VODAFONE_CASH: "فودافون كاش",
  ORANGE_CASH: "أورنج كاش", ETISALAT_CASH: "اتصالات كاش", WE_PAY: "WE Pay",
  INSTAPAY: "إنستا باي", POSTAL_TRANSFER: "البريد المصري", OTHER: "أخرى" };

export default function CustomerInvoices({ customer, onBack, onRefresh, onEditInvoice }) {
  const [search, setSearch] = useState("");
  const [expandedInvoice, setExpandedInvoice] = useState(null);
  const [openingInvoice, setOpeningInvoice] = useState(false);
  const [deletingInvoiceId, setDeletingInvoiceId] = useState(null);
  const [deletingItemKey, setDeletingItemKey] = useState(null);
  const [ledgerRows, setLedgerRows] = useState([]);
  const [ledgerError, setLedgerError] = useState("");
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [page, setPage] = useState(0);
  const [totalRows, setTotalRows] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [currentBalance, setCurrentBalance] = useState(0);
  const requestId = useRef(0);
  const busy = useRef(false);
  const loadLedgerPage = useCallback(async (nextPage, reset = false) => {
    if (!customer?.id) return;
    if (busy.current && !reset) return;
    busy.current = true;
    const currentRequest = reset ? ++requestId.current : requestId.current;
    setLedgerLoading(true);
    try {
      const result = await api.customers.ledgerPage(customer.id, {
        page: nextPage, size: 25, keyword: search.trim(),
      });
      if (currentRequest !== requestId.current) return;
      setLedgerRows((current) => reset ? result.content : [...result.content, ...current]);
      setPage(nextPage);
      setTotalRows(Number(result.totalElements || 0));
      setHasMore(Boolean(result.hasNext));
      setCurrentBalance(Number(result.currentBalance || 0));
      setLedgerError("");
    } catch (error) {
      if (currentRequest === requestId.current) setLedgerError(error.message || "تعذر تحميل سجل الحساب");
    } finally {
      if (currentRequest === requestId.current) { busy.current = false; setLedgerLoading(false); }
    }
  }, [customer?.id, search]);
  useEffect(() => {
    setLedgerRows([]);
    setPage(0);
    setHasMore(false);
    loadLedgerPage(0, true);
  }, [loadLedgerPage]);
  const reloadLedger = () => loadLedgerPage(0, true);
  const loadMore = () => {
    if (hasMore && !busy.current) loadLedgerPage(page + 1);
  };

  if (!customer) {
    return (
      <div className="panel empty-state">اختار عميل من صفحة العملاء الأول.</div>
    );
  }

  const toggleInvoice = async (id) => {
    if (expandedInvoice?.id === id) return setExpandedInvoice(null);
    if (openingInvoice) return;
    setOpeningInvoice(true);
    try { setExpandedInvoice(toInvoiceView(await api.invoices.get(id))); }
    catch (error) { alert(error.message || "تعذر فتح الفاتورة"); }
    finally { setOpeningInvoice(false); }
  };

  const removeItem = async (invoice, itemIndex) => {
    if (invoice.isReturn) return;
    if (invoice.items.length === 1) {
      await removeInvoice(invoice);
      return;
    }
    if (!window.confirm("حذف الصنف من الفاتورة؟")) return;
    const item = invoice.items[itemIndex];
    setDeletingItemKey(`${invoice.id}:${item.id}`);
    try {
      await api.invoices.deleteItem(invoice.id, item.id);
      await onRefresh?.();
      await reloadLedger();
      setExpandedInvoice(toInvoiceView(await api.invoices.get(invoice.id)));
    } catch (error) {
      alert(error.message || "تعذر حذف صنف الفاتورة. حاول مرة أخرى.");
    } finally {
      setDeletingItemKey(null);
    }
  };

  const removeInvoice = async (invoice) => {
    if (!window.confirm(`حذف الفاتورة ${invoice.invoiceNumber || invoice.reference || invoice.id} نهائيًا مع معاملاتها وإرجاع الكمية للمخزن؟`)) return;
    setDeletingInvoiceId(invoice.id);
    try {
      await api.invoices.remove(invoice.id);
      await onRefresh?.();
      await reloadLedger();
      setExpandedInvoice(null);
    } catch (error) {
      alert(error.message || "تعذر إلغاء الفاتورة. حاول مرة أخرى.");
    } finally {
      setDeletingInvoiceId(null);
    }
  };

  return (
    <div className="page-stack customer-invoices-page">
      <Button className="back-button" onClick={onBack}>
        <ArrowRight size={19} />
        الرجوع للعملاء
      </Button>

      <div className="page-heading customer-invoices-heading">
        <div>
          <p className="eyebrow">ملف العميل</p>
          <h1>فواتير {customer.name}</h1>
          <p className="muted">الفواتير والمعاملات مرتبة حسب وقت تسجيلها.</p>
        </div>
      </div>

      <section className="panel customer-invoices-panel">
        <div className="panel-heading"><div><h2>سجل الفواتير والمعاملات</h2>
          <p className="muted">من الأقدم للأحدث؛ البيع يزيد المستحق، والشراء والدفعات تغيّره حسب اتجاهها.</p></div></div>
        <div className="table-toolbar customer-invoices-toolbar">
          <div className="local-search customer-invoices-search">
            <Search size={20} />

            <MuiInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالمرجع أو التاريخ أو الملاحظات"
              aria-label="البحث بالمرجع أو التاريخ أو الملاحظات"
            />

            {search && (
              <Button
                type="button"
                className="customer-invoices-clear-search"
                aria-label="مسح البحث"
                title="مسح البحث"
                onClick={() => setSearch("")}
              >
                <X size={17} />
              </Button>
            )}
          </div>

          <span className="muted customer-invoices-count">
            {totalRows} حركة
          </span>
        </div>

        <div className="table-scroll customer-invoices-table-scroll">
          <Table className="customer-invoices-table">
            <TableHead>
              <TableRow>
                <TableCell>التاريخ والوقت</TableCell>
                <TableCell>الحركة</TableCell>
                <TableCell>المرجع</TableCell>
                <TableCell>طريقة الدفع</TableCell>
                <TableCell>زيادة المستحق</TableCell>
                <TableCell>نقص المستحق</TableCell>
                <TableCell>الرصيد بعد الحركة</TableCell>
                <TableCell>الإجراءات</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {ledgerRows.map((entry) => {
                const invoiceEntry = entry.kind === "INVOICE" || entry.kind === "PURCHASE";
                const invoice = expandedInvoice?.id === entry.id && invoiceEntry ? expandedInvoice : null;
                const expanded = Boolean(invoice);
                const editable = invoiceEntry && !invoice?.isReturn;

                return (
                  <Fragment key={`${entry.kind}-${entry.id}`}>
                    <TableRow
                      className={expanded ? "selected-row customer-invoice-selected-row" : ""}
                      onClick={invoiceEntry ? () => toggleInvoice(entry.id) : undefined}
                      sx={invoiceEntry ? { cursor: "pointer" } : undefined}
                    >
                      <TableCell dir="ltr">{entry.occurredAt?.replace("T", " ").slice(0, 16)}</TableCell>
                      <TableCell>{movementLabel(entry)}</TableCell>
                      <TableCell>{entry.reference || `#${entry.id}`}</TableCell>
                      <TableCell>{paymentLabels[entry.paymentMethod] || "—"}</TableCell>
                      <TableCell>{Number(entry.debit) > 0 ? money(entry.debit) : "—"}</TableCell>
                      <TableCell>{Number(entry.credit) > 0 ? money(entry.credit) : "—"}</TableCell>
                      <TableCell><strong>{balanceLabel(entry.balance)}</strong></TableCell>
                      <TableCell>
                        <div className="row-actions customer-invoice-actions">
                          {invoiceEntry && (
                            <Button
                              type="button"
                              className="btn-secondary"
                              title="تعديل الفاتورة"
                              aria-label="تعديل الفاتورة"
                              onClick={(e) => {
                                e.stopPropagation();
                                onEditInvoice?.({ id: entry.id, customerId: customer.id });
                              }}
                            >
                              <Pencil size={17} />
                            </Button>
                          )}
                          {invoiceEntry && <Button
                            type="button"
                            className="btn-secondary"
                            title="عرض الفاتورة وطباعتها"
                            aria-label="عرض الفاتورة وطباعتها"
                            onClick={(e) => { e.stopPropagation(); toggleInvoice(entry.id); }}
                          >
                            <Printer size={17} />
                          </Button>}
                          {invoiceEntry && <Button
                            type="button"
                            className="btn-secondary customer-invoice-delete"
                            title={deletingInvoiceId === entry.id ? "جارٍ حذف الفاتورة..." : "حذف الفاتورة"}
                            aria-label="حذف الفاتورة"
                            disabled={deletingInvoiceId === entry.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              removeInvoice({ id: entry.id, invoiceNumber: entry.reference });
                            }}
                          >
                            <Trash2 size={17} />
                          </Button>}
                        </div>
                      </TableCell>
                    </TableRow>

                    {expanded && (
                      <FormDialog title={`تفاصيل الفاتورة ${invoice.invoiceNumber || invoice.id}`} onClose={() => setExpandedInvoice(null)} maxWidth="lg">
                          <div className="customer-invoice-details">
                            <Button type="button" className="btn-secondary" onClick={() => printInvoice(invoice)}>
                              <Printer size={17} /> طباعة الفاتورة
                            </Button>
                            <h3>أصناف الفاتورة {invoice.id}</h3>

                            <div className="table-scroll customer-invoice-items-scroll">
                              <Table className="customer-invoice-items-table">
                                <TableHead>
                                  <TableRow>
                                    <TableCell>م</TableCell>
                                    <TableCell>الصنف</TableCell>
                                    <TableCell>الكمية</TableCell>
                                    <TableCell>السعر</TableCell>
                                    <TableCell>الإجمالي</TableCell>
                                    <TableCell>الإجراءات</TableCell>
                                  </TableRow>
                                </TableHead>

                                <TableBody>
                                  {(invoice.items || []).map(
                                    (item, itemIndex) => {
                                      const quantity = Number(
                                        item.quantity ?? item.qty ?? 0,
                                      );

                                      const price = Number(
                                        item.price ?? item.unitPrice ?? 0,
                                      );

                                      return (
                                        <Fragment key={item.id ?? itemIndex}>
                                        <TableRow className={Number(item.returnedQuantity || 0) > 0 ? "invoice-item-returned" : ""}>
                                          <TableCell>{itemIndex + 1}</TableCell>

                                          <TableCell>
                                            {item.name ?? item.product ?? item.productName ?? "—"}{Number(item.returnedQuantity || 0) > 0 && <small className="invoice-returned-label">مرتجع: {item.returnedQuantity} من {quantity}</small>}
                                          </TableCell>

                                          <TableCell>{quantity}</TableCell>

                                          <TableCell>{money(price)}</TableCell>

                                          <TableCell>{money(item.total ?? quantity * price)}</TableCell>

                                          <TableCell>
                                            <div className="row-actions customer-invoice-item-actions">
                                              {editable ? (
                                                <Button
                                                  type="button"
                                                  className="btn-secondary"
                                                  title="تعديل الصنف"
                                                  aria-label="تعديل الصنف"
                                                  onClick={() => onEditInvoice?.(invoice)}
                                                >
                                                  <Pencil size={16} />
                                                </Button>
                                              ) : (
                                                <Button
                                                  type="button"
                                                  className="btn-secondary"
                                                  title="تعديل الصنف"
                                                  aria-label="تعديل الصنف"
                                                  disabled
                                                >
                                                  <Pencil size={16} />
                                                </Button>
                                              )}

                                              <Button
                                                type="button"
                                                className="btn-secondary customer-invoice-delete"
                                                title={deletingItemKey === `${invoice.id}:${item.id}` || deletingInvoiceId === invoice.id ? "جارٍ الحذف..." : "حذف الصنف"}
                                                aria-label="حذف الصنف"
                                                disabled={!editable || deletingItemKey === `${invoice.id}:${item.id}` || deletingInvoiceId === invoice.id}
                                                onClick={() =>
                                                  removeItem(invoice, itemIndex)
                                                }
                                              >
                                                <Trash2 size={16} />
                                              </Button>
                                            </div>
                                          </TableCell>
                                        </TableRow>
                                        {item.notes && (
                                          <TableRow className="note-table-row">
                                            <TableCell colSpan={6}>
                                              <strong>ملاحظة الصنف:</strong> {item.notes}
                                            </TableCell></TableRow>
                                    )}
                                    </Fragment>
                                      );
                                    },
                                  )}

                                  {invoice.notes && <TableRow className="note-table-row invoice-header-note-row"><TableCell colSpan={6}><strong>ملاحظات الفاتورة:</strong> {invoice.notes}</TableCell></TableRow>}

                                  {!invoice.items?.length && (
                                    <TableRow>
                                      <TableCell colSpan={6}>
                                        لا توجد أصناف داخل الفاتورة.
                                      </TableCell>
                                    </TableRow>
                                  )}
                                </TableBody>
                              </Table>
                            </div>
                          </div>
                        </FormDialog>
                    )}
                  </Fragment>
                );
              })}

              {ledgerError && <TableRow><TableCell colSpan={8} className="error-message">{ledgerError}</TableCell></TableRow>}
              {!ledgerRows.length && !ledgerLoading && !ledgerError && (
                <TableRow>
                  <TableCell colSpan={8} className="empty-state">
                    لا توجد حركات لهذا العميل.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {ledgerLoading && <p className="muted" role="status">جارٍ تحميل الحركات...</p>}
        <InfiniteLoadMore hasMore={hasMore} onLoadMore={loadMore} loadedCount={ledgerRows.length} totalCount={totalRows} />
        <div className="table-summary"><strong>الرصيد النهائي: {balanceLabel(currentBalance)}</strong></div>
      </section>
    </div>
  );
}



