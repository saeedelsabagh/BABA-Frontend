import { MuiInput } from "./MuiControls.jsx";
import NoteField from "./NoteField.jsx";
import { Button, Table, TableBody, TableCell, TableHead, TableRow } from "@mui/material";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/baba.js";
import { printInvoice } from "../printInvoice.js";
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
  UserRound,
  Percent,
  Package,
} from "lucide-react";

const formatMoney = (amount) =>
  new Intl.NumberFormat("ar-EG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount) + " ج.م";

const getSubtotal = (invoice) =>
  invoice.items.reduce(
    (total, item) => total + Number(item.lineTotal ?? (
      Math.max(0, Number(item.quantity) || 0) * Math.max(0, Number(item.price) || 0)
      - Number(item.discount || 0)
    )),
    0,
  );
const getDiscount = (invoice) =>
  Math.min(getSubtotal(invoice), Math.max(0, Number(invoice.discount) || 0));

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

export default function RetailSalesInvoices({ products = [], paymentSummary = {}, onRefresh, onNavigate, focusInvoiceId, onFocusHandled }) {
  const paymentSummaryRef = useRef(paymentSummary);
  paymentSummaryRef.current = paymentSummary;
  const [expandedInvoice, setExpandedInvoice] = useState(null);
  const [search, setSearch] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [invoiceToEdit, setInvoiceToEdit] = useState(null);
  const [editForm, setEditForm] = useState(null);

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

  const groupedInvoices = useMemo(
    () =>
      visibleItems.reduce((groups, invoice) => {
        if (!groups[invoice.date]) groups[invoice.date] = [];
        groups[invoice.date].push(invoice);
        return groups;
      }, {}),
    [visibleItems],
  );

  const grandTotal = filteredInvoices.reduce(
    (total, invoice) => total + getInvoiceTotal(invoice),
    0,
  );

  const toggleInvoice = (id) => {
    setExpandedInvoice((current) => (current === id ? null : id));
  };

  const handleNewInvoice = () => {
    onNavigate("retail-sales");
  };

  const handlePrint = (invoice) => {
    printInvoice(invoice);
  };

  const handleEdit = (invoice) => {
    setInvoiceToEdit(invoice);
    setEditForm({
      ...invoice,
      customer: invoice.customer || "",
      phone: invoice.phone || "",
      date: invoice.date || getToday(),
      discount: Number(invoice.discount) || 0,
      items: invoice.items.map((item) => ({ ...item })),
    });
  };

  useEffect(() => {
    if (!focusInvoiceId) return;
    const invoice = visibleItems.find((row) => String(row.id) === String(focusInvoiceId));
    if (invoice) {
      handleEdit(invoice);
      onFocusHandled?.();
    }
  }, [focusInvoiceId, visibleItems, onFocusHandled]);

  const updateEditField = (field, value) => {
    setEditForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const updateEditItem = (itemId, field, value) => {
    setEditForm((current) => ({
      ...current,
      items: current.items.map((item) =>
        item.id === itemId
          ? {
              ...item,
              [field]:
                field === "name" || field === "notes" ? value : Math.max(0, Number(value) || 0),
            }
          : item,
      ),
    }));
  };

  const addEditItem = () => {
    setEditForm((current) => ({
      ...current,
      items: [
        ...current.items,
        {
          id: Date.now(),
          name: "",
          quantity: 1,
          price: 0,
        },
      ],
    }));
  };

  const removeEditItem = async (itemId) => {
    if (editForm.items.length === 1) {
      await handleDelete(invoiceToEdit);
      return;
    }
    setEditForm((current) => ({
      ...current,
      items: current.items.filter((item) => item.id !== itemId),
    }));
  };

  const saveEdit = async (event) => {
    event.preventDefault();
    if (!invoiceToEdit || !editForm) return;
    if (!editForm.items.length) return alert("لازم تفضل الفاتورة فيها صنف واحد على الأقل.");
    const subtotal = getSubtotal(editForm);
    const discount = Math.min(subtotal, Math.max(0, Number(editForm.discount) || 0));
    try {
      const items = editForm.items.map((item) => {
        const product = products.find((row) => row.id === item.productId || row.name === item.name.trim());
        if (!product || !item.warehouseId) throw new Error("كل صنف لازم يكون مرتبطًا بمنتج ومخزن من الفاتورة.");
        if (Number(item.price) !== Number(product.retailPrice ?? product.price ?? 0)) {
          throw new Error("سعر القطاعي يتحدد من إعدادات الصنف، عدله من صفحة الأسعار.");
        }
        return {
          productId: product.id,
          warehouseId: item.warehouseId,
          quantity: Number(item.quantity),
          discount: Number(item.discount || 0),
          notes: item.notes?.trim() || null,
        };
      });
      await api.invoices.update(invoiceToEdit.id, {
        invoiceNumber: invoiceToEdit.invoiceNumber,
        type: "SMALL_WHOLESALE",
        customerId: null,
        discount,
        notes: editForm.notes?.trim() || null,
        items,
      });
      await onRefresh?.();
      await reload();
      setInvoiceToEdit(null);
      setEditForm(null);
    } catch (error) {
      alert(error.message || "تعذر تعديل الفاتورة");
    }
  };

  const handleDelete = async (invoice) => {
    if (!window.confirm(`حذف الفاتورة ${invoice.invoiceNumber} نهائيًا مع معاملاتها وإرجاع الكميات للمخزن؟`)) return;
    try {
      await api.invoices.remove(invoice.id);
      await onRefresh?.();
      await reload();
      setExpandedInvoice(null);
      setInvoiceToEdit(null);
      setEditForm(null);
    } catch (error) {
      alert(error.message || "تعذر إلغاء الفاتورة");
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
          <span>إجمالي الفواتير المعروضة بعد الخصم</span>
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
          const dailyTotal = filteredInvoices.filter((invoice) => invoice.date === date).reduce(
            (total, invoice) => total + getInvoiceTotal(invoice),
            0,
          );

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
                        <>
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
                                  onClick={() => handleEdit(invoice)}
                                  className="retail-action-button"
                                >
                                  <Pencil size={17} />
                                </Button>

                                <Button
                                  type="button"
                                  title="حذف"
                                  aria-label="حذف الفاتورة"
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
                            <TableRow
                              key={`${invoice.id}-details`}
                              className="retail-details-row"
                            >
                              <TableCell colSpan={9}>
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
                              </TableCell>
                            </TableRow>
                          )}
                        </>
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

      {invoiceToEdit && editForm && (
        <div
          className="retail-modal-overlay"
          onClick={() => {
            setInvoiceToEdit(null);
            setEditForm(null);
          }}
        >
          <section
            className="retail-edit-modal retail-edit-modal-wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="retail-edit-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="retail-modal-heading">
              <h2 id="retail-edit-title">تعديل الفاتورة بالكامل</h2>

              <Button
                type="button"
                onClick={() => {
                  setInvoiceToEdit(null);
                  setEditForm(null);
                }}
                aria-label="إغلاق"
              >
                <X size={20} />
              </Button>
            </div>

            <p className="retail-modal-subtitle">
              فاتورة رقم #{invoiceToEdit.invoiceNumber}
            </p>

            <form onSubmit={saveEdit}>
              <div className="retail-edit-grid">
                <label className="retail-edit-field">
                  <span>اسم العميل</span>
                  <MuiInput
                    value={editForm.customer}
                    onChange={(e) =>
                      updateEditField("customer", e.target.value)
                    }
                    required
                  />
                </label>

                <label className="retail-edit-field">
                  <span>رقم التليفون</span>
                  <MuiInput
                    type="tel"
                    value={editForm.phone}
                    onChange={(e) => updateEditField("phone", e.target.value)}
                    placeholder="01xxxxxxxxx"
                  />
                </label>

                <label className="retail-edit-field">
                  <span>تاريخ الفاتورة</span>
                  <MuiInput
                    type="date"
                    value={editForm.date}
                    onChange={(e) => updateEditField("date", e.target.value)}
                    required
                  />
                </label>

                <label className="retail-edit-field">
                  <span>الخصم بالجنيه</span>
                  <MuiInput
                    type="number"
                    min="0"
                    step="0.01"
                    value={editForm.discount}
                    onChange={(e) =>
                      updateEditField("discount", e.target.value)
                    }
                  />
                </label>
                <div className="retail-edit-field">
                  <NoteField label="ملاحظات الفاتورة" value={editForm.notes || ""} onChange={(event) => updateEditField("notes", event.target.value)} rows={2} />
                </div>
              </div>

              <div className="retail-edit-items-heading">
                <h3>
                  <Package size={18} />
                  أصناف الفاتورة
                </h3>

                <Button
                  type="button"
                  className="retail-add-item-button"
                  onClick={addEditItem}
                >
                  <Plus size={16} />
                  إضافة صنف
                </Button>
              </div>

              <div className="retail-edit-items">
                {editForm.items.map((item) => (
                  <div className="retail-edit-item" key={item.id}>
                    <label>
                      <span>اسم الصنف</span>
                      <MuiInput
                        value={item.name}
                        onChange={(e) =>
                          updateEditItem(item.id, "name", e.target.value)
                        }
                        required
                      />
                    </label>
                    <NoteField label="ملاحظة الصنف" value={item.notes || ""} onChange={(event) => updateEditItem(item.id, "notes", event.target.value)} rows={2} />

                    <label>
                      <span>الكمية</span>
                      <MuiInput
                        type="number"
                        min="1"
                        step="1"
                        value={item.quantity}
                        onChange={(e) =>
                          updateEditItem(item.id, "quantity", e.target.value)
                        }
                        required
                      />
                    </label>

                    <label>
                      <span>سعر الوحدة</span>
                      <MuiInput
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.price}
                        onChange={(e) =>
                          updateEditItem(item.id, "price", e.target.value)
                        }
                        required
                      />
                    </label>

                    <div className="retail-edit-item-total">
                      <span>إجمالي الصنف</span>
                      <strong>
                        {formatMoney(
                          (Number(item.quantity) || 0) *
                            (Number(item.price) || 0),
                        )}
                      </strong>
                    </div>

                    <Button
                      type="button"
                      className="retail-remove-item"
                      onClick={() => removeEditItem(item.id)}
                      aria-label="حذف الصنف"
                      title="حذف الصنف"
                    >
                      <Trash2 size={17} />
                    </Button>
                  </div>
                ))}
              </div>

              <div className="retail-invoice-totals retail-edit-totals">
                <div>
                  <span>الإجمالي قبل الخصم</span>
                  <strong>{formatMoney(getSubtotal(editForm))}</strong>
                </div>

                <div>
                  <span>قيمة الخصم</span>
                  <strong className="retail-discount-value">
                    - {formatMoney(getDiscount(editForm))}
                  </strong>
                </div>

                <div className="retail-final-total">
                  <span>الإجمالي بعد الخصم</span>
                  <strong>{formatMoney(getInvoiceTotal(editForm))}</strong>
                </div>
              </div>

              <div className="retail-modal-actions">
                <Button
                  type="button"
                  className="retail-modal-cancel"
                  onClick={() => {
                    setInvoiceToEdit(null);
                    setEditForm(null);
                  }}
                >
                  إلغاء
                </Button>

                <Button type="submit" className="retail-modal-save">
                  حفظ التعديلات
                </Button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}



