import { MuiInput } from "./MuiControls.jsx";
import NoteField from "./NoteField.jsx";
import FormDialog from "./FormDialog.jsx";
import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from "@mui/material";

import { Fragment, useCallback, useMemo, useRef, useState } from "react";
import { Search, ChevronDown, ChevronUp, X, Trash2, Pencil, Save, Printer } from "lucide-react";
import { api } from "../api/baba.js";
import { printInvoice } from "../printInvoice.js";
import InfiniteLoadMore, { useBackendInfiniteList } from "./InfiniteLoadMore.jsx";
import { toInvoiceView } from "../api/invoices.js";

const money = (n) => `${Number(n || 0).toLocaleString("en-US")} ج.م`;
const invoiceKind = (invoice) => invoice.isWaste ? "تالف" : invoice.isReturn ? "مرتجع" : invoice.direction === "PURCHASE" ? "شراء" : "بيع";

export default function AllInvoices({ invoices = [], paymentSummary = {}, onRefresh, onEdit }) {
  const paymentSummaryRef = useRef(paymentSummary);
  paymentSummaryRef.current = paymentSummary;
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [itemQuantity, setItemQuantity] = useState("");
  const [itemNotes, setItemNotes] = useState("");

  const fetchPage = useCallback(async (page, size) => {
    const response = await api.invoices.page({ page, size, keyword: search.trim(), status: "CONFIRMED", excludeRetailSales: true });
    return { ...response, content: (response.content || []).map((invoice) => toInvoiceView(invoice, paymentSummaryRef.current)) };
  }, [search]);
  const { items: pageItems, totalCount: serverCount, hasMore, loading: pageLoading, error: pageError, loadMore, reload } =
    useBackendInfiniteList(fetchPage, search);
  const synthetic = useMemo(() => invoices.filter((invoice) => invoice.isReturn
    && `${invoice.id} ${invoice.invoiceNumber || ""} ${invoice.customer || ""} ${invoiceKind(invoice)}`.toLowerCase().includes(search.toLowerCase())), [invoices, search]);
  const filtered = [...pageItems, ...synthetic].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const visibleItems = filtered;
  const totalCount = serverCount + synthetic.length;

  const total = filtered.reduce(
    (sum, invoice) => sum + Number(invoice.total || 0) * (invoice.isReturn ? -1 : 1),
    0,
  );

  const paid = filtered.reduce(
    (sum, invoice) => sum + Number(invoice.paid || 0),
    0,
  );

  const remainingTotal = Math.max(0, total - paid);

  const removeInvoice = async (invoice) => {
    if (invoice.isReturn) return;
    if (!window.confirm(`حذف الفاتورة ${invoice.invoiceNumber || invoice.id} نهائيًا مع معاملاتها وإرجاع الكمية للمخزن؟`)) return;
    try {
      await api.invoices.remove(invoice.id);
      setExpanded(null);
      await onRefresh?.();
      await reload();
    } catch (error) {
      alert(error.message || "تعذر حذف الفاتورة");
    }
  };

  const saveItem = async (invoice, item) => {
    if (invoice.isReturn) return;
    try {
      await api.invoices.updateItem(invoice.id, item.id, {
        productId: item.productId,
        warehouseId: item.warehouseId,
        quantity: Number(itemQuantity),
        discount: Number(item.discount || 0),
        notes: itemNotes.trim() || null,
      });
      setEditingItem(null);
      await onRefresh?.();
      await reload();
    } catch (error) {
      alert(error.message || "تعذر تعديل الصنف");
    }
  };

  const removeItem = async (invoice, item) => {
    if (invoice.isReturn) return;
    if (invoice.items.length === 1) return removeInvoice(invoice);
    if (!window.confirm("حذف الصنف من الفاتورة؟")) return;
    try {
      await api.invoices.deleteItem(invoice.id, item.id);
      await onRefresh?.();
      await reload();
    } catch (error) {
      alert(error.message || "تعذر حذف الصنف");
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
                const remaining = Math.max(
                  0,
                  Number(inv.total || 0) - Number(inv.paid || 0),
                );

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
                          {!inv.isReturn && <Button type="button" className="small-icon danger-icon" title="حذف الفاتورة" onClick={(event) => { event.stopPropagation(); removeInvoice(inv); }}><Trash2 size={16} /></Button>}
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

                                      <TableCell>{editingItem === item.id ? <MuiInput type="number" min="1" value={itemQuantity} onChange={(event) => setItemQuantity(event.target.value)} /> : item.qty}</TableCell>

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
                                        {inv.isReturn ? <span>تعديل المرتجع من صفحة المرتجعات</span> : editingItem === item.id ? (
                                          <div className="row-actions">
                                            <Button type="button" className="btn-primary invoice-item-save-button" title="حفظ الصنف والملاحظة" onClick={() => saveItem(inv, item)}><Save size={16} /> حفظ</Button>
                                            <Button type="button" className="small-icon" title="إلغاء" onClick={() => setEditingItem(null)}><X size={16} /></Button>
                                          </div>
                                        ) : (
                                          <div className="row-actions">
                                            <Button type="button" className="small-icon" title="تعديل الصنف" onClick={() => { setEditingItem(item.id); setItemQuantity(String(item.qty)); setItemNotes(item.notes || ""); }}><Pencil size={16} /></Button>
                                            <Button type="button" className="small-icon danger-icon" title="حذف الصنف" onClick={() => removeItem(inv, item)}><Trash2 size={16} /></Button>
                                          </div>
                                        )}
                                      </TableCell>
                                    </TableRow>
                                    {(editingItem === item.id || item.notes) && (
                                      <TableRow className="note-table-row">
                                        <TableCell colSpan={6}>
                                          {editingItem === item.id
                                            ? <NoteField compact label={`ملاحظة الصنف: ${item.name}`} value={itemNotes} onChange={(event) => setItemNotes(event.target.value)} />
                                            : <><strong>ملاحظة الصنف:</strong> {item.notes}</>}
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

        {pageLoading && <p className="muted" role="status">جارٍ تحميل الفواتير...</p>}
        <InfiniteLoadMore hasMore={hasMore} onLoadMore={loadMore} loadedCount={visibleItems.length} totalCount={totalCount} />

        <div className="table-summary all-invoices-summary">
          <div>
            <span>إجمالي الفواتير المعروضة</span>
            <strong>{money(total)}</strong>
          </div>
        </div>
      </section>
    </div>
  );
}
