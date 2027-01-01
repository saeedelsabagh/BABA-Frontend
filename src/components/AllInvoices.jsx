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

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search, ChevronDown, ChevronUp, X, Trash2, Pencil, Printer } from "lucide-react";
import { api } from "../api/baba.jsx";
import { printInvoice } from "../printInvoice.jsx";
import InfiniteLoadMore, { useBackendInfiniteList } from "./InfiniteLoadMore.jsx";
import { toInvoiceView } from "../api/invoices.js";

const money = (n) => `${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 20 })} ج.م`;
const invoiceKind = (invoice) => invoice.isWaste ? "تالف" : invoice.isReturn ? "مرتجع" : invoice.direction === "PURCHASE" ? "شراء" : "بيع";

// عملية مرتجع/تالف كفاتورة اصطناعية (نفس الشكل الذي كان يبنيه App).
const toSyntheticInvoice = (operation) => ({
  id: `return-${operation.id}`, invoiceNumber: operation.operationNumber, isReturn: true,
  isWaste: operation.type === "WASTE", direction: "RETURN",
  type: operation.invoiceType || "SMALL_WHOLESALE", status: "CONFIRMED",
  customerId: operation.customerId,
  customer: operation.customerName || (operation.type === "WASTE" ? "تالف داخلي" : "عميل قطاعي"),
  customerName: operation.customerName || "", date: operation.operationDate,
  createdAt: `${operation.operationDate}T00:00:00`,
  total: operation.type === "WASTE" && operation.customerId
    ? Number(operation.soldUnitPrice || 0) * Number(operation.quantity || 0)
    : Number(operation.totalValue || 0),
  paid: 0, discount: 0, notes: operation.notes || "",
  items: [{ id: `return-item-${operation.id}`, productId: operation.productId,
    warehouseId: operation.warehouseId, name: operation.productName, productName: operation.productName,
    qty: Number(operation.quantity || 0), quantity: Number(operation.quantity || 0),
    price: operation.customerId ? Number(operation.soldUnitPrice || 0)
      : (Number(operation.quantity || 0) > 0 ? Number(operation.totalValue || 0) / Number(operation.quantity) : 0),
    unitPrice: operation.customerId ? Number(operation.soldUnitPrice || 0)
      : (Number(operation.quantity || 0) > 0 ? Number(operation.totalValue || 0) / Number(operation.quantity) : 0),
    lineTotal: operation.type === "WASTE" && operation.customerId
      ? Number(operation.soldUnitPrice || 0) * Number(operation.quantity || 0)
      : Number(operation.totalValue || 0),
    discount: 0, notes: operation.notes || "" }],
});

export default function AllInvoices({ paymentSummary = {}, onRefresh, onEdit }) {
  const paymentSummaryRef = useRef(paymentSummary);
  paymentSummaryRef.current = paymentSummary;
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(null);
  const [summaryTotal, setSummaryTotal] = useState({ count: 0, total: 0 });
  const [operationsSummary, setOperationsSummary] = useState(null);
  const [busyInvoiceId, setBusyInvoiceId] = useState(null);
  const [busyItemKey, setBusyItemKey] = useState(null);
  const [summaryVersion, setSummaryVersion] = useState(0);

  const fetchPage = useCallback(async (page, size) => {
    const response = await api.invoices.page({ page, size, keyword: search.trim(), status: "CONFIRMED", excludeRetailSales: true });
    return { ...response, content: (response.content || []).map((invoice) => toInvoiceView(invoice, paymentSummaryRef.current)) };
  }, [search]);
  const { items: pageItems, totalCount: serverCount, hasMore: invoicesHasMore, loading: pageLoading, error: pageError, loadMore: loadMoreInvoices, reload } =
    useBackendInfiniteList(fetchPage, search);

  // العمليات الاصطناعية (مرتجع/تالف) من returns-waste/page بدل جلب الكل.
  const fetchSyntheticPage = useCallback(async (page, size) => {
    const response = await api.returnsWaste.page({ page, size, keyword: search.trim() });
    return { ...response, content: (response.content || []).map(toSyntheticInvoice) };
  }, [search]);
  const { items: synthetic, totalCount: syntheticCount, hasMore: syntheticHasMore, loading: syntheticLoading, loadMore: loadMoreSynthetic, reload: reloadSynthetic } =
    useBackendInfiniteList(fetchSyntheticPage, search);

  const hasMore = invoicesHasMore || syntheticHasMore;
  const loadMore = useCallback(() => {
    if (invoicesHasMore) loadMoreInvoices();
    if (syntheticHasMore) loadMoreSynthetic();
  }, [invoicesHasMore, syntheticHasMore, loadMoreInvoices, loadMoreSynthetic]);

  // الإجمالي على كل الفواتير المطابقة من summary-total بنفس الفلاتر،
  // مطروحًا منه قيمة العمليات الاصطناعية (مرتجع/تالف) المطابقة لنفس
  // البحث من returns-waste/summary، لأنها معروضة في القائمة كفواتير
  // اصطناعية لكن قيمتها لا تُضاف لإجمالي الفواتير بل تُخصم منه.
  useEffect(() => {
    let active = true;
    api.invoices.summaryTotal({ keyword: search.trim(), status: "CONFIRMED", excludeRetailSales: true })
      .then((result) => { if (active) setSummaryTotal(result || { count: 0, total: 0 }); })
      .catch(() => {});
    api.returnsWaste.summary({ keyword: search.trim() })
      .then((result) => { if (active) setOperationsSummary(result || null); })
      .catch(() => { if (active) setOperationsSummary(null); });
    return () => { active = false; };
  }, [search, summaryVersion]);

  const filtered = useMemo(
    () => [...pageItems, ...synthetic].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))),
    [pageItems, synthetic],
  );
  const visibleItems = filtered;
  // قيمة كل العمليات الاصطناعية المطابقة (مرتجع + تالف)؛ returnsTotalValue
  // احتياطي لو الباك لم يرسل operationsTotalValue بعد.
  const operationsTotalValue = Number(
    operationsSummary?.operationsTotalValue ?? operationsSummary?.returnsTotalValue ?? 0,
  );
  const operationsCount = operationsSummary
    ? Number(operationsSummary.returnsCount || 0) + Number(operationsSummary.wasteCount || 0)
    : syntheticCount;
  // العدّاد والإجمالي على نفس الأساس: فواتير حقيقية + عمليات اصطناعية.
  const totalCount = Number(summaryTotal.count || serverCount) + operationsCount;
  const total = Number(summaryTotal.total || 0) - operationsTotalValue;
  const reloadAll = useCallback(async () => {
    setSummaryVersion((version) => version + 1);
    await Promise.all([reload(), reloadSynthetic()]);
  }, [reload, reloadSynthetic]);

  const removeInvoice = async (invoice) => {
    if (invoice.isReturn) return;
    if (!window.confirm(`حذف الفاتورة ${invoice.invoiceNumber || invoice.id} نهائيًا مع معاملاتها وإرجاع الكمية للمخزن؟`)) return;
    setBusyInvoiceId(invoice.id);
    try {
      await api.invoices.remove(invoice.id);
      setExpanded(null);
      await onRefresh?.();
      await reloadAll();
    } catch (error) {
      alert(error.message || "تعذر حذف الفاتورة");
    } finally {
      setBusyInvoiceId(null);
    }
  };

  const removeItem = async (invoice, item) => {
    if (invoice.isReturn) return;
    if (invoice.items.length === 1) return removeInvoice(invoice);
    if (!window.confirm("حذف الصنف من الفاتورة؟")) return;
    setBusyItemKey(`${invoice.id}:${item.id}`);
    try {
      await api.invoices.deleteItem(invoice.id, item.id);
      await onRefresh?.();
      await reloadAll();
    } catch (error) {
      alert(error.message || "تعذر حذف الصنف");
    } finally {
      setBusyItemKey(null);
    }
  };

  return (
    <div className="page-stack all-invoices-page">
      <div className="page-heading all-invoices-heading">
        <div>
          <p className="eyebrow">المبيعات</p>
          <h1>آخر الفواتير</h1>
          <p className="muted">
            استعرض الفواتير وابحث فيها؛ يتم إظهار المزيد تدريجيًا أثناء التمرير.
          </p>
        </div>
      </div>

      <section className="panel all-invoices-panel">
        <div className="table-toolbar all-invoices-toolbar">
          <div className="local-search all-invoices-search">
            <Search size={20} />

            <MuiInput
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث برقم الفاتورة أو العميل..."
              aria-label="البحث برقم الفاتورة أو اسم العميل"
            />

            {search && (
              <Button
                type="button"
                className="all-invoices-clear-search"
                title="مسح البحث"
                aria-label="مسح البحث"
                onClick={() => setSearch("")}
              >
                <X size={17} />
              </Button>
            )}
          </div>

          <span className="muted all-invoices-count">
            {totalCount} فاتورة مطابقة
          </span>
        </div>

        <div className="table-scroll all-invoices-table-scroll">
          <Table className="all-invoices-table">
            <TableHead>
              <TableRow>
                <TableCell>م</TableCell>
                <TableCell>رقم الفاتورة</TableCell>
                <TableCell>العميل / المورد</TableCell>
                <TableCell>نوع الفاتورة</TableCell>
                <TableCell>التاريخ</TableCell>
                <TableCell>الإجمالي</TableCell>
              <TableCell>الإجراءات</TableCell></TableRow>
            </TableHead>

            <TableBody>
              {visibleItems.map((inv, index) => {
                const remaining = Number(inv.total || 0) - Number(inv.paid || 0);

                const isExpanded = expanded === inv.id;

                return (
                  <Fragment key={inv.id}>
                    <TableRow
                      key={inv.id}
                      hover
                      onClick={() =>
                        setExpanded((prev) => (prev === inv.id ? null : inv.id))
                      }
                      className={
                        inv.isReturn ? "return-invoice-row" : isExpanded
                          ? "selected-row all-invoices-selected-row"
                          : "all-invoices-clickable-row"
                      }
                      sx={{
                        cursor: "pointer",
                        "&:hover": { backgroundColor: "#f1f5f9" },
                      }}
                    >
                      <TableCell>{index + 1}</TableCell>

                      <TableCell>
                        <strong className="all-invoices-number">
                          {inv.invoiceNumber || inv.id}
                        </strong>
                      </TableCell>

                      <TableCell>
                        <span className="all-invoices-customer">
                          {inv.customer || (inv.direction === "PURCHASE" ? "مورد" : "عميل قطاعي")}
                        </span>
                      </TableCell>

                      <TableCell>{invoiceKind(inv)}</TableCell>

                      <TableCell>{inv.date}</TableCell>

                      <TableCell>
                        <strong>{money(inv.total)}</strong>
                      </TableCell>
                      <TableCell>
                        <div className="row-actions">
                          {!inv.isReturn && <Button type="button" className="small-icon" title="تعديل الفاتورة" onClick={(event) => { event.stopPropagation(); onEdit?.(inv); }}><Pencil size={16} /></Button>}
                          <Button type="button" className="small-icon" title="طباعة الفاتورة" onClick={(event) => { event.stopPropagation(); printInvoice(inv); }}><Printer size={16} /></Button>
                          {!inv.isReturn && <Button type="button" className="small-icon danger-icon" title={busyInvoiceId === inv.id ? "جارٍ حذف الفاتورة..." : "حذف الفاتورة"} disabled={busyInvoiceId === inv.id} onClick={(event) => { event.stopPropagation(); removeInvoice(inv); }}><Trash2 size={16} /></Button>}
                        </div>
                      </TableCell>
                    </TableRow>

                    {isExpanded && (
                      <FormDialog title={`تفاصيل الفاتورة ${inv.invoiceNumber || inv.id}`} onClose={() => setExpanded(null)} maxWidth="lg">
                          <div className="invoice-expanded all-invoices-expanded">
                            <div className="expanded-heading">
                              <div>
                                <h3>تفاصيل الفاتورة {inv.id}</h3>

                                <p className="muted">
                                  {inv.customer} · {inv.date}
                                </p>
                              </div>

                              <Button
                                type="button"
                                className="btn-close-details"
                                onClick={() => setExpanded(null)}
                              >
                                <X size={17} />
                                إغلاق التفاصيل
                              </Button>
                            </div>

                            <div className="table-scroll all-invoices-items-scroll">
                              <Table className="all-invoices-items-table">
                                <TableHead>
                                  <TableRow>
                                    <TableCell>م</TableCell>
                                    <TableCell>اسم الصنف</TableCell>
                                    <TableCell>الكمية</TableCell>
                                    <TableCell>سعر الوحدة</TableCell>
                                    <TableCell>الإجمالي</TableCell>
                                  <TableCell>الإجراءات</TableCell></TableRow>
                                </TableHead>

                                <TableBody>
                                  {(inv.items || []).map((item, itemIndex) => (
                                    <Fragment key={item.id ?? `${inv.id}-item-${itemIndex}`}>
                                    <TableRow className={Number(item.returnedQuantity || 0) > 0 ? "invoice-item-returned" : ""}>
                                      <TableCell>{itemIndex + 1}</TableCell>

                                      <TableCell>
                                        <strong>{item.name}</strong>
                                        {Number(item.returnedQuantity || 0) > 0 && <small className="invoice-returned-label">مرتجع: {item.returnedQuantity} من {item.qty}</small>}
                                      </TableCell>

                                      <TableCell>{item.qty}</TableCell>

                                      <TableCell>{money(item.price)}</TableCell>

                                      <TableCell>
                                        <strong>
                                          {money(
                                            Number(item.qty || 0) *
                                              Number(item.price || 0),
                                          )}
                                        </strong>
                                      </TableCell>
                                      <TableCell>
                                        {inv.isReturn ? <span>تعديل المرتجع من صفحة المرتجعات</span> : (
                                          <div className="row-actions">
                                            <Button type="button" className="small-icon" title="تعديل الصنف" onClick={() => onEdit?.(inv)}><Pencil size={16} /></Button>
                                            <Button type="button" className="small-icon danger-icon" title={busyItemKey === `${inv.id}:${item.id}` || busyInvoiceId === inv.id ? "جارٍ الحذف..." : "حذف الصنف"} disabled={busyItemKey === `${inv.id}:${item.id}` || busyInvoiceId === inv.id} onClick={() => removeItem(inv, item)}><Trash2 size={16} /></Button>
                                          </div>
                                        )}
                                      </TableCell>
                                    </TableRow>
                                    {item.notes && (
                                      <TableRow className="note-table-row">
                                        <TableCell colSpan={6}>
                                          <strong>ملاحظة الصنف:</strong> {item.notes}
                                        </TableCell></TableRow>
                                    )}
                                    </Fragment>
                                  ))}

                                  {(inv.notes || inv.note) && (
                                    <TableRow className="note-table-row invoice-header-note-row">
                                      <TableCell colSpan={6}><strong>ملاحظات الفاتورة:</strong> {inv.notes || inv.note}</TableCell>
                                    </TableRow>
                                  )}

                                  {!(inv.items || []).length && (
                                    <TableRow>
                                      <TableCell colSpan={6}>
                                        لا توجد أصناف مسجلة في هذه الفاتورة.
                                      </TableCell>
                                    </TableRow>
                                  )}
                                </TableBody>
                              </Table>
                            </div>

                            <div className="table-summary invoice-summary all-invoices-detail-summary">
                              <div>
                                <span>الإجمالي</span>
                                <strong>{money(inv.total)}</strong>
                              </div>

                            </div>
                          </div>
                        </FormDialog>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>

          {pageError && <div className="empty-state all-invoices-empty">{pageError}</div>}
          {!filtered.length && !pageLoading && (
            <div className="empty-state all-invoices-empty">
              لا توجد فواتير مطابقة للبحث.
            </div>
          )}
        </div>

        {(pageLoading || syntheticLoading) && <p className="muted" role="status">جارٍ تحميل الفواتير...</p>}
        <InfiniteLoadMore hasMore={hasMore} onLoadMore={loadMore} loadedCount={visibleItems.length} totalCount={totalCount} />

        <div className="table-summary all-invoices-summary">
          <div>
            <span>إجمالي الفواتير المطابقة للبحث</span>
            <strong>{money(total)}</strong>
          </div>
        </div>
      </section>
    </div>
  );
}
