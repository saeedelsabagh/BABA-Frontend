import { MuiInput } from "./MuiControls.jsx";
import FormDialog from "./FormDialog.jsx";
import { Button, Table, TableBody, TableCell, TableHead, TableRow } from "@mui/material";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/baba.jsx";
import { printInvoice } from "../printInvoice.jsx";
import InfiniteLoadMore, { useBackendInfiniteList } from "./InfiniteLoadMore.jsx";
import { toInvoiceView } from "../api/invoices.js";
import {
  ShoppingCart,
  Plus,
  Search,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Eye,
  Printer,
  Pencil,
  Trash2,
  X,
  Phone,
} from "lucide-react";

const formatMoney = (amount) =>
  new Intl.NumberFormat("ar-EG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 20,
  }).format(amount) + " ج.م";

const getSubtotal = (invoice) =>
  invoice.items.reduce(
    (total, item) => total + Number(item.lineTotal ?? (
      Number(item.quantity || 0) * Number(item.price || 0)
      - Number(item.discount || 0)
    )),
    0,
  );
const getDiscount = (invoice) => Number(invoice.discount || 0);

const getInvoiceTotal = (invoice) =>
  getSubtotal(invoice) - getDiscount(invoice);

const formatDate = (dateString) =>
  new Intl.DateTimeFormat("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(dateString + "T12:00:00"));

const getToday = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function RetailSalesInvoices({ paymentSummary = {}, onRefresh, onNavigate, onEditInvoice }) {
  const paymentSummaryRef = useRef(paymentSummary);
  paymentSummaryRef.current = paymentSummary;
  const [expandedInvoice, setExpandedInvoice] = useState(null);
  const [deletingInvoiceId, setDeletingInvoiceId] = useState(null);
  const [search, setSearch] = useState("");
  const [selectedDate, setSelectedDate] = useState("");

  const fetchPage = useCallback(async (page, size) => {
    const response = await api.invoices.page({
      page, size, keyword: search.trim(), status: "CONFIRMED", type: "SMALL_WHOLESALE", direction: "SALE",
      fromDate: selectedDate, toDate: selectedDate,
    });
    return { ...response, content: (response.content || []).map((invoice) => toInvoiceView(invoice, paymentSummaryRef.current)) };
  }, [search, selectedDate]);
  const { items: visibleItems, totalCount: totalInvoiceCount, hasMore, loading: pageLoading, error: pageError, loadMore, reload } =
    useBackendInfiniteList(fetchPage, `${search}|${selectedDate}`);
  const filteredInvoices = visibleItems;
  const [summaryTotal, setSummaryTotal] = useState({ count: 0, total: 0 });
  const [dayTotals, setDayTotals] = useState({});
  const [summaryVersion, setSummaryVersion] = useState(0);
  const retailParams = useCallback((fromDate, toDate) => ({
    keyword: search.trim(), status: "CONFIRMED", type: "SMALL_WHOLESALE", direction: "SALE",
    fromDate: fromDate || undefined, toDate: toDate || undefined,
  }), [search]);

  // الإجمالي على كل الفواتير المطابقة للفلاتر من summary-total.
  useEffect(() => {
    let active = true;
    api.invoices.summaryTotal(retailParams(selectedDate, selectedDate))
      .then((result) => { if (active) setSummaryTotal(result || { count: 0, total: 0 }); })
      .catch(() => {});
    return () => { active = false; };
  }, [retailParams, selectedDate, summaryVersion]);

  // إجمالي كل يوم معروض (ومنها اليوم) من summary-total بتاريخ ذلك اليوم.
  const loadedDates = useMemo(
    () => [...new Set(visibleItems.map((invoice) => invoice.date).filter(Boolean))],
    [visibleItems],
  );
  const loadedDatesKey = loadedDates.join(",");
  useEffect(() => {
    if (!loadedDates.length) return undefined;
    let active = true;
    Promise.all(loadedDates.map(async (date) => {
      try {
        const result = await api.invoices.summaryTotal(retailParams(date, date));
        return [date, Number(result?.total || 0)];
      } catch { return [date, null]; }
    })).then((entries) => {
      if (!active) return;
      setDayTotals((current) => ({
        ...current,
        ...Object.fromEntries(entries.filter(([, total]) => total != null)),
      }));
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedDatesKey, retailParams, summaryVersion]);

  const groupedInvoices = useMemo(
    () =>
      visibleItems.reduce((groups, invoice) => {
        if (!groups[invoice.date]) groups[invoice.date] = [];
        groups[invoice.date].push(invoice);
        return groups;
      }, {}),
    [visibleItems],
  );

  const grandTotal = Number(summaryTotal.total || 0);

  const toggleInvoice = (id) => {
    setExpandedInvoice((current) => (current === id ? null : id));
  };

  const handleNewInvoice = () => {
    onNavigate("retail-sales");
  };

  const handlePrint = (invoice) => {
    printInvoice(invoice);
  };

  const handleDelete = async (invoice) => {
    if (!window.confirm(`حذف الفاتورة ${invoice.invoiceNumber} نهائيًا مع معاملاتها وإرجاع الكميات للمخزن؟`)) return;
    setDeletingInvoiceId(invoice.id);
    try {
      await api.invoices.remove(invoice.id);
      await onRefresh?.();
      setSummaryVersion((version) => version + 1);
      await reload();
      setExpandedInvoice(null);
    } catch (error) {
      alert(error.message || "تعذر إلغاء الفاتورة");
    } finally {
      setDeletingInvoiceId(null);
    }
  };
  return (
    <main className="retail-sales-page" dir="rtl">
      <header className="retail-page-heading">
        <div className="retail-heading-info">
          <div className="retail-heading-icon">
            <ShoppingCart size={25} />
          </div>

          <div>
            <h1>فواتير البيع القطاعي</h1>
            <p>إدارة الفواتير ومراجعة إجمالي المبيعات اليومية</p>
          </div>
        </div>

        <Button
          type="button"
          className="retail-primary-button"
          onClick={() => onNavigate("retail-sales")}
        >
          <Plus size={19} />
          فاتورة جديدة
        </Button>
      </header>

      <section className="retail-summary">
        <div className="retail-summary-icon">
          <ShoppingCart size={23} />
        </div>

        <div className="retail-summary-content">
          <span>إجمالي الفواتير المطابقة للفلاتر بعد الخصم</span>
          <strong>{formatMoney(grandTotal)}</strong>
        </div>

        <div className="retail-summary-count">
          <span>{totalInvoiceCount}</span>
          <small>فاتورة</small>
        </div>
      </section>

      <section className="retail-filters">
        <div className="retail-search-box">
          <Search size={19} />
          <MuiInput
            type="search"
            placeholder="ابحث برقم الفاتورة أو العميل أو التليفون..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          {search && (
            <Button
              type="button"
              className="retail-clear-button"
              onClick={() => setSearch("")}
              aria-label="مسح البحث"
            >
              <X size={17} />
            </Button>
          )}
        </div>

        <label className="retail-date-filter">
          <CalendarDays size={19} />
          <MuiInput
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            aria-label="اختر التاريخ"
          />
        </label>

        {selectedDate && (
          <Button
            type="button"
            className="retail-reset-button"
            onClick={() => setSelectedDate("")}
          >
            عرض كل الأيام
          </Button>
        )}
      </section>

      <section className="retail-days-list">
        {Object.entries(groupedInvoices).map(([date, dayInvoices]) => {
          const dailyTotal = dayTotals[date] ?? filteredInvoices
            .filter((invoice) => invoice.date === date)
            .reduce((total, invoice) => total + getInvoiceTotal(invoice), 0);

          const isToday = date === getToday();

          return (
            <article className="retail-day-card" key={date}>
              <div className="retail-day-header">
                <div className="retail-day-title">
                  <div className="retail-calendar-icon">
                    <CalendarDays size={21} />
                  </div>

                  <div>
                    <h2>{formatDate(date)}</h2>
                    <span>
                      {dayInvoices.length} فاتورة
                      {isToday ? " · اليوم" : ""}
                    </span>
                  </div>
                </div>

                <div className="retail-day-total">
                  <span>إجمالي اليوم بعد الخصم</span>
                  <strong>{formatMoney(dailyTotal)}</strong>
                </div>
              </div>

              <div className="retail-table-wrapper">
                <Table className="retail-table">
                  <TableHead>
                    <TableRow>
                      <TableCell>#</TableCell>
                      <TableCell>رقم الفاتورة</TableCell>
                      <TableCell>وقت الإصدار</TableCell>
                      <TableCell>العميل / التليفون</TableCell>
                      <TableCell>عدد القطع</TableCell>
                      <TableCell>قبل الخصم</TableCell>
                      <TableCell>الخصم</TableCell>
                      <TableCell>بعد الخصم</TableCell>
                      <TableCell className="retail-actions-heading">الإجراءات</TableCell>
                    </TableRow>
                  </TableHead>

                  <TableBody>
                    {dayInvoices.map((invoice, index) => {
                      const isExpanded = expandedInvoice === invoice.id;
                      const itemsCount = invoice.items.reduce(
                        (total, item) => total + (Number(item.quantity) || 0),
                        0,
                      );

                      return (
                        <Fragment key={invoice.id}>
                          <TableRow
                            key={invoice.id}
                            className={`retail-invoice-row ${
                              isExpanded ? "is-expanded" : ""
                            }`}
                            onClick={() => toggleInvoice(invoice.id)}
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                toggleInvoice(invoice.id);
                              }
                            }}
                            aria-expanded={isExpanded}
                            title="اضغط لعرض تفاصيل الفاتورة"
                          >
                            <TableCell>{index + 1}</TableCell>

                            <TableCell>
                              <span className="retail-invoice-number">
                                #{invoice.invoiceNumber}
                              </span>
                            </TableCell>

                            <TableCell>{invoice.time}</TableCell>

                            <TableCell>
                              <div className="retail-customer-cell">
                                <strong>{invoice.customer}</strong>
                                <span>
                                  <Phone size={12} />
                                  {invoice.phone || "غير مسجل"}
                                </span>
                              </div>
                            </TableCell>

                            <TableCell>{itemsCount}</TableCell>

                            <TableCell>{formatMoney(getSubtotal(invoice))}</TableCell>

                            <TableCell className="retail-discount-value">
                              {formatMoney(getDiscount(invoice))}
                            </TableCell>

                            <TableCell className="retail-amount">
                              {formatMoney(getInvoiceTotal(invoice))}
                            </TableCell>

                            <TableCell>
                              <div
                                className="retail-row-actions"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <Button
                                  type="button"
                                  title="عرض التفاصيل"
                                  aria-label="عرض التفاصيل"
                                  onClick={() => toggleInvoice(invoice.id)}
                                  className="retail-action-button"
                                >
                                  <Eye size={17} />
                                </Button>

                                <Button
                                  type="button"
                                  title="طباعة"
                                  aria-label="طباعة الفاتورة"
                                  onClick={() => handlePrint(invoice)}
                                  className="retail-action-button"
                                >
                                  <Printer size={17} />
                                </Button>

                                <Button
                                  type="button"
                                  title="تعديل"
                                  aria-label="تعديل الفاتورة"
                                  onClick={() => onEditInvoice?.(invoice)}
                                  className="retail-action-button"
                                >
                                  <Pencil size={17} />
                                </Button>

                                <Button
                                  type="button"
                                  title={deletingInvoiceId === invoice.id ? "جارٍ حذف الفاتورة..." : "حذف"}
                                  aria-label="حذف الفاتورة"
                                  disabled={deletingInvoiceId === invoice.id}
                                  onClick={() => handleDelete(invoice)}
                                  className="retail-action-button retail-delete-button"
                                >
                                  <Trash2 size={17} />
                                </Button>

                                {isExpanded ? (
                                  <ChevronUp
                                    size={17}
                                    className="retail-row-chevron"
                                  />
                                ) : (
                                  <ChevronDown
                                    size={17}
                                    className="retail-row-chevron"
                                  />
                                )}
                              </div>
                            </TableCell>
                          </TableRow>

                          {isExpanded && (
                            <FormDialog title={`تفاصيل الفاتورة ${invoice.invoiceNumber || invoice.id}`} onClose={() => setExpandedInvoice(null)} maxWidth="lg">
                                <div className="retail-invoice-details">
                                  <div className="retail-details-heading">
                                    <div>
                                      <h3>تفاصيل الفاتورة</h3>
                                      <p>
                                        رقم الفاتورة: #{invoice.invoiceNumber}
                                      </p>
                                    </div>

                                    <span className="retail-details-date">
                                      {formatDate(invoice.date)} ·{" "}
                                      {invoice.time}
                                    </span>
                                  </div>

                                  <div className="retail-details-meta">
                                    <div>
                                      <span>اسم العميل</span>
                                      <strong>{invoice.customer}</strong>
                                    </div>

                                    <div>
                                      <span>رقم التليفون</span>
                                      <strong dir="ltr">
                                        {invoice.phone || "غير مسجل"}
                                      </strong>
                                    </div>

                                    <div>
                                      <span>عدد القطع</span>
                                      <strong>{itemsCount}</strong>
                                    </div>
                                  </div>

                                  <div className="retail-items-wrapper">
                                    <Table className="retail-items-table">
                                      <TableHead>
                                        <TableRow>
                                          <TableCell>الصنف</TableCell>
                                          <TableCell>الكمية</TableCell>
                                          <TableCell>سعر الوحدة</TableCell>
                                          <TableCell>الإجمالي</TableCell>
                                        </TableRow>
                                      </TableHead>

                                      <TableBody>
                                        {invoice.notes && <TableRow className="note-table-row invoice-header-note-row"><TableCell colSpan={4}><strong>ملاحظات الفاتورة:</strong> {invoice.notes}</TableCell></TableRow>}
                                        {invoice.items.map((item, itemIndex) => (
                                          <Fragment key={item.id ?? itemIndex}><TableRow className={Number(item.returnedQuantity || 0) > 0 ? "invoice-item-returned" : ""}>
                                            <TableCell>{item.name}{Number(item.returnedQuantity || 0) > 0 && <small className="invoice-returned-label">مرتجع: {item.returnedQuantity} من {item.quantity}</small>}</TableCell>
                                            <TableCell>{item.quantity}</TableCell>
                                            <TableCell>{formatMoney(item.price)}</TableCell>
                                            <TableCell>
                                              {formatMoney(
                                                item.quantity * item.price,
                                              )}
                                            </TableCell>
                                          </TableRow>{item.notes && <TableRow className="note-table-row"><TableCell colSpan={4}><strong>ملاحظة الصنف:</strong> {item.notes}</TableCell></TableRow>}</Fragment>
                                        ))}
                                      </TableBody>
                                    </Table>
                                  </div>

                                  <div className="retail-invoice-totals">
                                    <div>
                                      <span>الإجمالي قبل الخصم</span>
                                      <strong>
                                        {formatMoney(getSubtotal(invoice))}
                                      </strong>
                                    </div>

                                    <div>
                                      <span>قيمة الخصم</span>
                                      <strong className="retail-discount-value">
                                        - {formatMoney(getDiscount(invoice))}
                                      </strong>
                                    </div>

                                    <div className="retail-final-total">
                                      <span>الإجمالي بعد الخصم</span>
                                      <strong>
                                        {formatMoney(getInvoiceTotal(invoice))}
                                      </strong>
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
              </div>
            </article>
          );
        })}

        {pageError && <div className="empty-state">{pageError}</div>}
        {filteredInvoices.length === 0 && !pageLoading && (
          <div className="retail-empty-state">
            <div className="retail-empty-icon">
              <ShoppingCart size={30} />
            </div>
            <h3>مفيش فواتير مطابقة</h3>
            <p>جرّب تغيّر البحث أو تختار تاريخ تاني.</p>

            <Button
              type="button"
              className="retail-reset-button"
              onClick={() => {
                setSearch("");
                setSelectedDate("");
              }}
            >
              مسح الفلاتر
            </Button>
          </div>
        )}
      </section>

        {pageLoading && <p className="muted" role="status">جارٍ تحميل فواتير القطاعي...</p>}
        <InfiniteLoadMore hasMore={hasMore} onLoadMore={loadMore} loadedCount={visibleItems.length} totalCount={totalInvoiceCount} />

    </main>
  );
}



