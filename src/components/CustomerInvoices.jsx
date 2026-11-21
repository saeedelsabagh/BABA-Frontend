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
import { Fragment, useCallback, useEffect, useState } from "react";
import { api } from "../api/baba.js";
import { printInvoice } from "../printInvoice.js";
import InfiniteLoadMore, { useBackendInfiniteList } from "./InfiniteLoadMore.jsx";
import { toInvoiceView } from "../api/invoices.js";
import { transactionTypeInfo } from "../api/transactions.js";
import {
  ArrowRight,
  Search,
  ChevronDown,
  Pencil,
  Printer,
  Trash2,
  X,
} from "lucide-react";

const money = (n) => `${Number(n || 0).toLocaleString("en-US")} ج.م`;
const invoiceStatusLabel = (invoice) => invoice.isWaste ? "تالف" : invoice.isReturn ? "مرتجع" : invoice.direction === "PURCHASE" ? "شراء" : "بيع";
const paymentLabels = { CASH: "نقدي", BANK_TRANSFER: "تحويل بنكي", VODAFONE_CASH: "فودافون كاش",
  ORANGE_CASH: "أورنج كاش", ETISALAT_CASH: "اتصالات كاش", WE_PAY: "WE Pay",
  INSTAPAY: "إنستا باي", POSTAL_TRANSFER: "البريد المصري", OTHER: "أخرى" };

export default function CustomerInvoices({ customer, onBack, onRefresh, onEditInvoice }) {
  const [search, setSearch] = useState("");
  const [expandedInvoice, setExpandedInvoice] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [ledgerError, setLedgerError] = useState("");
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const reloadLedger = useCallback(async () => {
    if (!customer?.id) return;
    setLedgerLoading(true);
    try {
      setLedger(await api.customers.ledger(customer.id));
      setLedgerError("");
    } catch (error) {
      setLedger([]);
      setLedgerError(error.message || "تعذر تحميل سجل الحساب");
    } finally { setLedgerLoading(false); }
  }, [customer?.id]);
  useEffect(() => { reloadLedger(); }, [reloadLedger]);
  const [ledgerLimit, setLedgerLimit] = useState(20);
  useEffect(() => setLedgerLimit(20), [customer?.id]);
  const ledgerRows = ledger.slice(Math.max(0, ledger.length - ledgerLimit));
  const moreLedger = ledgerRows.length < ledger.length;
  const loadMoreLedger = () => setLedgerLimit((count) => count + 20);

  const fetchPage = useCallback(async (page, size) => {
    if (!customer?.id) return { content: [], totalElements: 0, hasNext: false };
    const response = await api.invoices.page({
      page, size, customerId: customer.id, status: "CONFIRMED", keyword: search.trim(),
    });
    return { ...response, content: (response.content || []).map((invoice) => toInvoiceView(invoice)) };
  }, [customer?.id, search]);
  const { items: visibleItems, totalCount: totalRows, hasMore, loading: pageLoading, error: pageError, loadMore, reload } =
    useBackendInfiniteList(fetchPage, `${customer?.id || ""}|${search}`);
  const rows = visibleItems;

  if (!customer) {
    return (
      <div className="panel empty-state">اختار عميل من صفحة العملاء الأول.</div>
    );
  }

  const toggleInvoice = (id) => {
    setExpandedInvoice((current) => (current === id ? null : id));
  };

  const removeItem = async (invoice, itemIndex) => {
    if (invoice.isReturn) return;
    if (invoice.items.length === 1) {
      await removeInvoice(invoice);
      return;
    }
    if (!window.confirm("حذف الصنف من الفاتورة؟")) return;
    const item = invoice.items[itemIndex];
    try {
      await api.invoices.deleteItem(invoice.id, item.id);
      await onRefresh?.();
      await reload();
      await reloadLedger();
    } catch (error) {
      alert(error.message || "تعذر حذف صنف الفاتورة. حاول مرة أخرى.");
    }
  };

  const removeInvoice = async (invoice) => {
    if (!window.confirm(`حذف الفاتورة ${invoice.invoiceNumber || invoice.id} نهائيًا مع معاملاتها وإرجاع الكمية للمخزن؟`)) return;
    try {
      await api.invoices.remove(invoice.id);
      await onRefresh?.();
      await reload();
      await reloadLedger();
      setExpandedInvoice(null);
    } catch (error) {
      alert(error.message || "تعذر إلغاء الفاتورة. حاول مرة أخرى.");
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
          <p className="muted">عرض وإدارة فواتير العميل.</p>
        </div>
      </div>

      <section className="panel customer-ledger-panel">
        <div className="panel-heading"><div><h2>سجل الفواتير والمعاملات</h2>
          <p className="muted">من الأقدم للأحدث؛ البيع يزيد حقك، والشراء يزيد حقه، وكل دفعة تظهر في وقتها وتغيّر الصافي.</p></div>
          {!ledgerError && <strong>{Number(ledger.at(-1)?.balance || 0) < 0 ? "عليك له" : "لك عنده"}: {money(Math.abs(Number(ledger.at(-1)?.balance || 0)))}</strong>}</div>
        {ledgerError && <p className="error-message" role="alert">{ledgerError}</p>}
        {ledgerLoading && <p className="muted" role="status">جارٍ تحميل سجل الحساب...</p>}
        {!ledgerLoading && !ledgerError && <>
          <div className="table-scroll"><Table size="small"><TableHead><TableRow>
            <TableCell>التاريخ والوقت</TableCell><TableCell>الحركة</TableCell><TableCell>المرجع</TableCell><TableCell>طريقة الدفع</TableCell>
            <TableCell>زيادة حقك (+)</TableCell><TableCell>زيادة حقه (−)</TableCell><TableCell>الصافي التراكمي</TableCell>
          </TableRow></TableHead><TableBody>
            {ledgerRows.map((entry) => <TableRow key={`${entry.kind}-${entry.id}`}>
              <TableCell dir="ltr">{entry.kind === "RETURN" ? entry.occurredAt?.slice(0, 10) : entry.occurredAt?.replace("T", " ").slice(0, 16)}</TableCell>
              <TableCell>{entry.kind === "INVOICE" ? "فاتورة بيع" : entry.kind === "PURCHASE" ? "فاتورة شراء" : entry.kind === "RETURN" ? "مرتجع / تالف" : transactionTypeInfo(entry.transactionType).label}</TableCell>
              <TableCell>{entry.reference || (entry.kind === "TRANSACTION" ? `معاملة #${entry.id}` : `#${entry.id}`)}</TableCell>
              <TableCell>{paymentLabels[entry.paymentMethod] || "—"}</TableCell>
              <TableCell>{Number(entry.debit) > 0 ? money(entry.debit) : "—"}</TableCell>
              <TableCell>{Number(entry.credit) > 0 ? money(entry.credit) : "—"}</TableCell>
              <TableCell><strong>{Number(entry.balance) < 0 ? "علينا له: " : "لنا عنده: "}{money(Math.abs(Number(entry.balance || 0)))}</strong></TableCell>
            </TableRow>)}
            {!ledger.length && <TableRow><TableCell colSpan={7} className="empty-state">لا توجد حركات مسجلة.</TableCell></TableRow>}
          </TableBody></Table></div>
          <InfiniteLoadMore hasMore={moreLedger} onLoadMore={loadMoreLedger} loadedCount={ledgerRows.length} totalCount={ledger.length} />
          <div className="table-summary"><strong>الصافي المتبقي: {Number(ledger.at(-1)?.balance || 0) < 0 ? "علينا له" : "لنا عنده"} {money(Math.abs(Number(ledger.at(-1)?.balance || 0)))}</strong></div>
        </>}
      </section>

      <section className="panel customer-invoices-panel">
        <div className="table-toolbar customer-invoices-toolbar">
          <div className="local-search customer-invoices-search">
            <Search size={20} />

            <MuiInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث برقم الفاتورة أو التاريخ"
              aria-label="البحث برقم الفاتورة أو التاريخ"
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
            {totalRows} فاتورة
          </span>
        </div>

        <div className="table-scroll customer-invoices-table-scroll">
          <Table className="customer-invoices-table">
            <TableHead>
              <TableRow>
                <TableCell>م</TableCell>
                <TableCell>رقم الفاتورة</TableCell>
                <TableCell>التاريخ</TableCell>
                <TableCell>حالة الفاتورة</TableCell>
                <TableCell>الإجمالي</TableCell>
                <TableCell>الإجراءات</TableCell>
                <TableCell>المسدّد</TableCell>
                <TableCell>المتبقي</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {visibleItems.map((invoice, index) => {
                const expanded = expandedInvoice === invoice.id;

                const editable = invoice.status !== "CANCELLED" && !invoice.isReturn;

                return (
                  <Fragment key={invoice.id}>
                    <TableRow
                      key={invoice.id}
                      className={
                        invoice.isReturn ? "return-invoice-row" : expanded
                          ? "selected-row customer-invoice-selected-row"
                          : ""
                      }
                      onClick={() => toggleInvoice(invoice.id)}
                    >
                      <TableCell>{index + 1}</TableCell>

                      <TableCell>
                        <strong className="customer-invoice-number">
                          {invoice.id}
                        </strong>
                      </TableCell>

                      <TableCell>{invoice.date}</TableCell>

                      <TableCell>
                        <span className={`customer-invoice-kind ${invoice.isReturn ? "return" : "sale"}`}>
                          {invoiceStatusLabel(invoice)}
                        </span>
                      </TableCell>

                      <TableCell><strong>{money(invoice.total)}</strong></TableCell>

                      <TableCell>
                        <div className="row-actions customer-invoice-actions">
                          {editable ? (
                            <Button
                              type="button"
                              className="btn-secondary"
                              title="تعديل الفاتورة"
                              aria-label="تعديل الفاتورة"
                              onClick={(e) => {
                                e.stopPropagation();
                                onEditInvoice?.(invoice);
                              }}
                            >
                              <Pencil size={17} />
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              className="btn-secondary"
                              title="تعديل الفاتورة"
                              aria-label="تعديل الفاتورة"
                              disabled
                            >
                              <Pencil size={17} />
                            </Button>
                          )}

                          <Button
                            type="button"
                            className="btn-secondary"
                            title="طباعة الفاتورة"
                            aria-label="طباعة الفاتورة"
                            onClick={(e) => { e.stopPropagation(); printInvoice(invoice); }}
                          >
                            <Printer size={17} />
                          </Button>

                          {!invoice.isReturn && <Button
                            type="button"
                            className="btn-secondary customer-invoice-delete"
                            title="حذف الفاتورة"
                            aria-label="حذف الفاتورة"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeInvoice(invoice);
                            }}
                          >
                            <Trash2 size={17} />
                          </Button>}

                          <ChevronDown
                            size={19}
                            className={
                              expanded
                                ? "customer-invoice-chevron is-expanded"
                                : "customer-invoice-chevron"
                            }
                          />
                        </div>
                      </TableCell>

                      <TableCell>{money(invoice.paid)}</TableCell>
                      <TableCell><strong>{money(Number(invoice.total || 0) - Number(invoice.paid || 0))}</strong></TableCell>
                    </TableRow>

                    {expanded && (
                      <FormDialog title={`تفاصيل الفاتورة ${invoice.invoiceNumber || invoice.id}`} onClose={() => setExpandedInvoice(null)} maxWidth="lg">
                          <div className="customer-invoice-details">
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
                                                title="حذف الصنف"
                                                aria-label="حذف الصنف"
                                                disabled={!editable}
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

              {pageError && <TableRow><TableCell colSpan={8} className="error-message">{pageError}</TableCell></TableRow>}
              {!rows.length && !pageLoading && (
                <TableRow>
                  <TableCell colSpan={8} className="empty-state">
                    لا توجد فواتير لهذا العميل.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {pageLoading && <p className="muted" role="status">جارٍ تحميل فواتير العميل...</p>}
        <InfiniteLoadMore hasMore={hasMore} onLoadMore={loadMore} loadedCount={visibleItems.length} totalCount={totalRows} />
      </section>
    </div>
  );
}



