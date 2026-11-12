import { MuiInput } from "./MuiControls.jsx";
import NoteField from "./NoteField.jsx";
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
import {
  ArrowRight,
  Search,
  ChevronDown,
  Pencil,
  Printer,
  Trash2,
  Save,
  X,
} from "lucide-react";

const money = (n) => `${Number(n || 0).toLocaleString("en-US")} ج.م`;
const invoiceStatusLabel = (invoice) => invoice.isWaste ? "تالف" : invoice.isReturn ? "مرتجع" : invoice.direction === "PURCHASE" ? "شراء" : "بيع";

export default function CustomerInvoices({ customer, invoiceSummary = null, paymentSummary = {}, products = [], onBack, onRefresh, focusInvoiceId, onFocusHandled }) {
  const [search, setSearch] = useState("");
  const [expandedInvoice, setExpandedInvoice] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editingInvoice, setEditingInvoice] = useState(null);
  const [invoiceForm, setInvoiceForm] = useState({});

  const fetchPage = useCallback(async (page, size) => {
    if (!customer?.id) return { content: [], totalElements: 0, hasNext: false };
    const response = await api.invoices.page({
      page, size, customerId: customer.id, direction: "SALE", excludeCancelled: true, keyword: search.trim(),
    });
    return { ...response, content: (response.content || []).map((invoice) => toInvoiceView(invoice)) };
  }, [customer?.id, search]);
  const { items: visibleItems, totalCount: totalRows, hasMore, loading: pageLoading, error: pageError, loadMore, reload } =
    useBackendInfiniteList(fetchPage, `${customer?.id || ""}|${search}`);
  const rows = visibleItems;

  useEffect(() => {
    if (!focusInvoiceId) return;
    const invoice = rows.find((row) => String(row.id) === String(focusInvoiceId));
    if (!invoice) return;
    setExpandedInvoice(invoice.id);
    setEditingInvoice(invoice.id);
    setInvoiceForm({ discount: String(invoice.discount || 0), date: invoice.date || "" });
    onFocusHandled?.();
  }, [focusInvoiceId, rows, onFocusHandled]);

  const total = !search && invoiceSummary ? Number(invoiceSummary.invoiceTotal || 0) : rows.reduce(
    (sum, invoice) => sum + Number(invoice.total || 0) * (invoice.isReturn ? -1 : 1),
    0,
  );

  const paid = !search && invoiceSummary ? Number(invoiceSummary.paidTotal || 0) : rows.reduce(
    (sum, invoice) => sum + Number(invoice.paid || 0),
    0,
  );

  const remainingTotal = Math.max(0, total - paid);

  if (!customer) {
    return (
      <div className="panel empty-state">اختار عميل من صفحة العملاء الأول.</div>
    );
  }

  const toggleInvoice = (id) => {
    setExpandedInvoice((current) => (current === id ? null : id));
  };

  const updateItem = async (invoice, itemIndex, updatedItem) => {
    if (invoice.isReturn) return;
    const current = invoice.items[itemIndex];
    const product = products.find((row) => row.name === String(updatedItem.name || "").trim());
    const productId = product?.id || current.productId;
    try {
      await api.invoices.updateItem(invoice.id, current.id, {
        productId,
        warehouseId: current.warehouseId,
        quantity: Number(updatedItem.quantity ?? updatedItem.qty),
        discount: Number(current.discount || 0),
        notes: updatedItem.notes?.trim() || null,
      });
      await onRefresh?.();
      await reload();
      setEditingItem(null);
    } catch (error) {
      alert(error.message || "تعذر تعديل صنف الفاتورة. حاول مرة أخرى.");
    }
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
      setExpandedInvoice(null);
    } catch (error) {
      alert(error.message || "تعذر إلغاء الفاتورة. حاول مرة أخرى.");
    }
  };

  const saveInvoice = async (invoice) => {
    const newDiscount = Number(invoiceForm.discount);
    const subtotal = invoice.items.reduce((sum, item) => sum + Number(item.lineTotal ?? (Number(item.quantity ?? item.qty) * Number(item.price))), 0);
    if (!Number.isFinite(newDiscount) || newDiscount < 0 || newDiscount > subtotal) return alert("راجع قيمة الخصم.");
    try {
      await api.invoices.update(invoice.id, {
        invoiceNumber: invoice.invoiceNumber,
        createdAt: invoiceForm.date ? `${invoiceForm.date}T00:00:00` : undefined,
        customerId: invoice.customerId,
        type: invoice.type,
        discount: newDiscount,
        notes: invoiceForm.notes ?? invoice.notes ?? null,
        items: invoice.items.map((item) => ({
          productId: item.productId,
          warehouseId: item.warehouseId,
          quantity: Number(item.quantity ?? item.qty),
          discount: Number(item.discount || 0),
          notes: item.notes || null,
        })),
      });
      await onRefresh?.();
      await reload();
      setEditingInvoice(null);
    } catch (error) {
      alert(error.message || "تعذر تعديل الفاتورة. حاول مرة أخرى.");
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
            {search ? totalRows : Number(invoiceSummary?.invoiceCount ?? totalRows)} فاتورة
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
                <TableCell>نوع الدفع</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {visibleItems.map((invoice, index) => {
                const expanded = expandedInvoice === invoice.id;

                const editing = editingInvoice === invoice.id;
                const editable = invoice.status !== "CANCELLED" && !invoice.isReturn;

                const remaining = Math.max(
                  0,
                  Number(invoice.total || 0) - Number(invoice.paid || 0),
                );

                return (
                  <>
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

                      <TableCell>
                        {editing ? (
                          <MuiInput
                            type="date"
                            value={invoiceForm.date || invoice.date || ""}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              setInvoiceForm({
                                ...invoiceForm,
                                date: e.target.value,
                              })
                            }
                          />
                        ) : (
                          invoice.date
                        )}
                      </TableCell>

                      <TableCell>
                        <span className={`customer-invoice-kind ${invoice.isReturn ? "return" : "sale"}`}>
                          {invoiceStatusLabel(invoice)}
                        </span>
                      </TableCell>

                      <TableCell>
                        {editing ? (
                          <>
                          <MuiInput
                            type="number"
                            min="0"
                            value={invoiceForm.discount}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              setInvoiceForm({
                                ...invoiceForm,
                                discount: e.target.value,
                              })
                            }
                          />
                            <NoteField compact label="ملاحظات الفاتورة" value={invoiceForm.notes || ""} onChange={(e) => setInvoiceForm({ ...invoiceForm, notes: e.target.value })} />
                          </>
                        ) : (
                          <strong>{money(invoice.total)}</strong>
                        )}
                      </TableCell>

                      <TableCell>
                        <div className="row-actions customer-invoice-actions">
                          {editing ? (
                            <>
                              <Button
                                type="button"
                                className="btn-primary"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  saveInvoice(invoice);
                                }}
                              >
                                <Save size={17} />
                                حفظ
                              </Button>

                              <Button
                                type="button"
                                className="btn-secondary"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingInvoice(null);
                                }}
                              >
                                <X size={17} />
                                إلغاء
                              </Button>
                            </>
                          ) : editable ? (
                            <Button
                              type="button"
                              className="btn-secondary"
                              title="تعديل الفاتورة"
                              aria-label="تعديل الفاتورة"
                              onClick={(e) => {
                                e.stopPropagation();

                                setInvoiceForm({
                                  discount: String(invoice.discount || 0),
                                  date: invoice.date || "",
                                  notes: invoice.notes || "",
                                });

                                setEditingInvoice(invoice.id);
                                setExpandedInvoice(invoice.id);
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

                      <TableCell>
                        <strong className="customer-invoice-number">
                          نقدي
                        </strong>
                      </TableCell>
                    </TableRow>

                    {expanded && (
                      <TableRow key={`${invoice.id}-items`}>
                        <TableCell
                          colSpan={7}
                          className="customer-invoice-details-cell"
                        >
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
                                      const itemKey = `${invoice.id}-${itemIndex}`;

                                      const isEditingItem =
                                        editingItem === itemKey;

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
                                            {isEditingItem ? (
                                              <MuiInput value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
                                            ) : (
                                              <>{item.name ?? item.product ?? item.productName ?? "—"}{Number(item.returnedQuantity || 0) > 0 && <small className="invoice-returned-label">مرتجع: {item.returnedQuantity} من {quantity}</small>}</>
                                            )}
                                          </TableCell>

                                          <TableCell>
                                            {isEditingItem ? (
                                              <MuiInput
                                                type="number"
                                                min="0"
                                                value={editForm.quantity}
                                                onChange={(e) =>
                                                  setEditForm({
                                                    ...editForm,
                                                    quantity: e.target.value,
                                                  })
                                                }
                                              />
                                            ) : (
                                              quantity
                                            )}
                                          </TableCell>

                                          <TableCell>
                                            {isEditingItem ? (
                                              <MuiInput
                                                type="number"
                                                min="0"
                                                value={editForm.price}
                                                readOnly
                                                onChange={(e) =>
                                                  setEditForm({
                                                    ...editForm,
                                                    price: e.target.value,
                                                  })
                                                }
                                              />
                                            ) : (
                                              money(price)
                                            )}
                                          </TableCell>

                                          <TableCell>
                                            {money(
                                              isEditingItem
                                                ? Number(
                                                    editForm.quantity || 0,
                                                  ) *
                                                    Number(editForm.price || 0)
                                                : (item.total ??
                                                    quantity * price),
                                            )}
                                          </TableCell>

                                          <TableCell>
                                            <div className="row-actions customer-invoice-item-actions">
                                              {isEditingItem ? (
                                                <>
                                                  <Button
                                                    type="button"
                                                    className="btn-primary"
                                                    onClick={() =>
                                                      updateItem(
                                                        invoice,
                                                        itemIndex,
                                                        {
                                                          ...item,
                                                          name: editForm.name,
                                                          notes: editForm.notes,
                                                          quantity: Number(
                                                            editForm.quantity,
                                                          ),
                                                          qty: Number(
                                                            editForm.quantity,
                                                          ),
                                                          price: Number(
                                                            editForm.price,
                                                          ),
                                                          total:
                                                            Number(
                                                              editForm.quantity,
                                                            ) *
                                                            Number(
                                                              editForm.price,
                                                            ),
                                                        },
                                                      )
                                                    }
                                                  >
                                                    <Save size={16} />
                                                    حفظ
                                                  </Button>

                                                  <Button
                                                    type="button"
                                                    className="btn-secondary"
                                                    onClick={() =>
                                                      setEditingItem(null)
                                                    }
                                                  >
                                                    <X size={16} />
                                                    إلغاء
                                                  </Button>
                                                </>
                                              ) : editable ? (
                                                <Button
                                                  type="button"
                                                  className="btn-secondary"
                                                  title="تعديل الصنف"
                                                  aria-label="تعديل الصنف"
                                                  onClick={() => {
                                                    setEditForm({
                                                      name:
                                                        item.name ??
                                                        item.product ??
                                                        item.productName ??
                                                        "",
                                                      quantity:
                                                        String(quantity),
                                                      price: String(price),
                                                      notes: item.notes || "",
                                                    });

                                                    setEditingItem(itemKey);
                                                  }}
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
                                        {(isEditingItem || item.notes) && (
                                          <TableRow className="note-table-row">
                                            <TableCell colSpan={6}>
                                              {isEditingItem
                                                ? <NoteField compact label={`ملاحظة الصنف: ${item.name ?? item.productName ?? ""}`} value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} />
                                                : <><strong>ملاحظة الصنف:</strong> {item.notes}</>}
                                            </TableCell>
                                          </TableRow>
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
                        </TableCell>
                      </TableRow>
                    )}
                  </>
                );
              })}

              {pageError && <TableRow><TableCell colSpan={8} className="error-message">{pageError}</TableCell></TableRow>}
              {!rows.length && !pageLoading && (
                <TableRow>
                  <TableCell colSpan={7} className="empty-state">
                    لا توجد فواتير لهذا العميل.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {pageLoading && <p className="muted" role="status">جارٍ تحميل فواتير العميل...</p>}
        <InfiniteLoadMore hasMore={hasMore} onLoadMore={loadMore} loadedCount={visibleItems.length} totalCount={search ? totalRows : Number(invoiceSummary?.invoiceCount ?? totalRows)} />

        <div className="table-summary customer-invoices-summary">
          <div>
            <span>الإجمالي</span>
            <strong>{money(total)}</strong>
          </div>
        </div>
      </section>
    </div>
  );
}



