import { Fragment, useCallback, useRef, useState } from "react";
import { Button, Table, TableBody, TableCell, TableHead, TableRow } from "@mui/material";
import { Check, ChevronDown, ChevronUp, Search, X, Pencil, Trash2, Save, Printer } from "lucide-react";
import { MuiInput } from "./MuiControls.jsx";
import NoteField from "./NoteField.jsx";
import FormDialog from "./FormDialog.jsx";
import { api } from "../api/baba.js";
import { printInvoice } from "../printInvoice.js";
import InfiniteLoadMore, { useBackendInfiniteList } from "./InfiniteLoadMore.jsx";
import { toInvoiceView } from "../api/invoices.js";

const money = (value) => `${Number(value || 0).toLocaleString("en-US")} ج.م`;
const invoiceTypeLabel = (type) =>
  type === "BIG_WHOLESALE" ? "جملة كبير" :
  type === "MEDIUM_WHOLESALE" ? "جملة متوسط" : "قطاعي";
const invoiceKindLabel = (invoice) => invoice.direction === "PURCHASE" ? "شراء" : invoiceTypeLabel(invoice.type);

export default function DraftInvoices({ paymentSummary = {}, onConfirm, onCancelInvoice, onEditInvoice, onRefresh }) {
  const paymentSummaryRef = useRef(paymentSummary);
  paymentSummaryRef.current = paymentSummary;
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [editingItemId, setEditingItemId] = useState(null);
  const [itemQuantity, setItemQuantity] = useState("");
  const [itemNotes, setItemNotes] = useState("");
  const fetchPage = useCallback(async (page, size) => {
    const response = await api.invoices.page({ page, size, keyword: search.trim(), status: "DRAFT", excludeRetailSales: true });
    return { ...response, content: (response.content || []).map((invoice) => toInvoiceView(invoice, paymentSummaryRef.current)) };
  }, [search]);
  const { items: visibleItems, totalCount: draftsCount, hasMore, loading: pageLoading, error: pageError, loadMore, reload } =
    useBackendInfiniteList(fetchPage, search);
  const drafts = visibleItems;

  const confirm = async (invoice) => {
    if (!window.confirm(`تأكيد الفاتورة ${invoice.id}؟`)) return;
    setBusyId(invoice.id);
    try { await onConfirm(invoice.id); await reload(); }
    catch (error) { alert(error.message || "تعذر تأكيد الفاتورة"); }
    finally { setBusyId(null); }
  };

  const cancel = async (invoice) => {
    if (!window.confirm(`إلغاء المسودة ${invoice.id} وإرجاع الكمية للمخزن؟`)) return;
    setBusyId(invoice.id);
    try { await onCancelInvoice(invoice.id); await reload(); }
    catch (error) { alert(error.message || "تعذر إلغاء المسودة"); }
    finally { setBusyId(null); }
  };

  const deleteInvoice = async (invoice) => {
    if (!window.confirm(`حذف الفاتورة ${invoice.invoiceNumber || invoice.id} نهائيًا وإرجاع الكمية للمخزن؟`)) return;
    setBusyId(invoice.id);
    try { await api.invoices.remove(invoice.id); await onRefresh?.(); await reload(); }
    catch (error) { alert(error.message || "تعذر حذف الفاتورة"); }
    finally { setBusyId(null); }
  };

  const saveItem = async (invoice, item) => {
    try {
      await api.invoices.updateItem(invoice.id, item.id, {
        productId: item.productId,
        warehouseId: item.warehouseId,
        quantity: Number(itemQuantity),
        discount: Number(item.discount || 0),
        notes: itemNotes.trim() || null,
      });
      setEditingItemId(null);
      await onRefresh?.();
      await reload();
    } catch (error) { alert(error.message || "تعذر تعديل الصنف"); }
  };

  const deleteItem = async (invoice, item) => {
    if (invoice.items.length === 1) return deleteInvoice(invoice);
    if (!window.confirm("حذف الصنف من الفاتورة؟")) return;
    try { await api.invoices.deleteItem(invoice.id, item.id); await onRefresh?.(); await reload(); }
    catch (error) { alert(error.message || "تعذر حذف الصنف"); }
  };

  return (
    <div className="page-stack draft-invoices-page">
      <div className="page-heading all-invoices-heading">
        <div>
          <p className="eyebrow">المبيعات</p>
          <h1>مسودات الفواتير</h1>
          <p className="muted">راجع الفواتير المحفوظة كمسودة، ثم أكدها أو ألغها.</p>
        </div>
      </div>
      <section className="panel all-invoices-panel">
        <div className="table-toolbar all-invoices-toolbar">
          <div className="local-search all-invoices-search">
            <Search size={20} />
            <MuiInput value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث برقم الفاتورة أو العميل..." aria-label="البحث في المسودات" />
            {search && <Button type="button" className="all-invoices-clear-search" title="مسح البحث" aria-label="مسح البحث" onClick={() => setSearch("")}><X size={17} /></Button>}
          </div>
          <span className="muted all-invoices-count">{draftsCount} مسودة</span>
        </div>
        <div className="table-scroll all-invoices-table-scroll">
          <Table className="all-invoices-table">
            <TableHead><TableRow>
              <TableCell>م</TableCell><TableCell>رقم الفاتورة</TableCell><TableCell>العميل</TableCell><TableCell>النوع</TableCell><TableCell>التاريخ</TableCell><TableCell>الإجمالي</TableCell><TableCell>الإجراءات</TableCell>
            </TableRow></TableHead>
            <TableBody>
              {visibleItems.map((invoice, index) => {
                const expanded = expandedId === invoice.id;
                const busy = busyId === invoice.id;
                return (
                  <Fragment key={invoice.id}>
                    <TableRow key={invoice.id}>
                      <TableCell>{index + 1}</TableCell>
                      <TableCell><strong>{invoice.id}</strong></TableCell>
              <TableCell>{invoice.customer || (invoice.direction === "PURCHASE" ? "مورد" : "عميل قطاعي")}</TableCell>
              <TableCell>{invoiceKindLabel(invoice)}</TableCell>
                      <TableCell>{invoice.date || "—"}</TableCell>
                      <TableCell><strong>{money(invoice.total)}</strong></TableCell>
                      <TableCell><div className="row-actions">
                        <Button type="button" className="small-icon" title="عرض التفاصيل" aria-label="عرض التفاصيل" onClick={() => setExpandedId(expanded ? null : invoice.id)}>{expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}</Button>
                        <Button type="button" className="small-icon" title="تعديل الفاتورة" onClick={() => onEditInvoice?.(invoice)}><Pencil size={16} /></Button>
                        <Button type="button" className="small-icon" title="طباعة الفاتورة" onClick={() => printInvoice(invoice)}><Printer size={16} /></Button>
                        <Button type="button" className="small-icon danger-icon" title="حذف الفاتورة" disabled={busy} onClick={() => deleteInvoice(invoice)}><Trash2 size={16} /></Button>
                        <Button type="button" className="btn-primary" disabled={busy} onClick={() => confirm(invoice)}><Check size={17} /> تأكيد</Button>
                        <Button type="button" className="btn-secondary" disabled={busy} onClick={() => cancel(invoice)}>إلغاء المسودة</Button>
                      </div></TableCell>
                    </TableRow>
                    {expanded && <FormDialog title={`تفاصيل الفاتورة ${invoice.invoiceNumber || invoice.id}`} onClose={() => setExpandedId(null)} maxWidth="lg">
                      <div className="invoice-expanded all-invoices-expanded">
                        <h3>أصناف الفاتورة {invoice.id}</h3>
                        <div className="table-scroll draft-invoice-items-scroll">
                          <Table className="all-invoices-items-table">
                            <TableHead><TableRow>
                              <TableCell>م</TableCell><TableCell>الصنف</TableCell><TableCell>الكمية</TableCell><TableCell>سعر الوحدة</TableCell><TableCell>الإجمالي</TableCell><TableCell>الإجراءات</TableCell>
                            </TableRow></TableHead>
                            <TableBody>
                              {(invoice.items || []).map((item, itemIndex) => {
                                const editing = editingItemId === item.id;
                                const quantity = editing ? Number(itemQuantity || 0) : Number(item.qty || 0);
                                return <Fragment key={item.id || itemIndex}><TableRow>
                                  <TableCell>{itemIndex + 1}</TableCell>
                                  <TableCell>{item.name}</TableCell>
                                  <TableCell>{editing ? <MuiInput type="number" min="1" value={itemQuantity} onChange={(event) => setItemQuantity(event.target.value)} /> : item.qty}</TableCell>
                                  <TableCell>{money(item.price)}</TableCell>
                                  <TableCell>{money(quantity * Number(item.price || 0))}</TableCell>
                                  <TableCell><div className="row-actions">
                                    {editing ? <><Button type="button" className="btn-primary invoice-item-save-button" title="حفظ الصنف والملاحظة" onClick={() => saveItem(invoice, item)}><Save size={16} /> حفظ</Button><Button type="button" className="small-icon" title="إلغاء" onClick={() => setEditingItemId(null)}><X size={16} /></Button></> : <Button type="button" className="small-icon" title="تعديل الصنف" onClick={() => { setEditingItemId(item.id); setItemQuantity(String(item.qty)); setItemNotes(item.notes || ""); }}><Pencil size={16} /></Button>}
                                    <Button type="button" className="small-icon danger-icon" title="حذف الصنف" onClick={() => deleteItem(invoice, item)}><Trash2 size={16} /></Button>
                                  </div></TableCell>
                                </TableRow>{(editing || item.notes) && <TableRow className="note-table-row"><TableCell colSpan={6}>{editing ? <NoteField compact label={`ملاحظة الصنف: ${item.name}`} value={itemNotes} onChange={(event) => setItemNotes(event.target.value)} /> : <><strong>ملاحظة الصنف:</strong> {item.notes}</>}</TableCell></TableRow>}</Fragment>;
                              })}
                              {invoice.notes && <TableRow className="note-table-row invoice-header-note-row"><TableCell colSpan={6}><strong>ملاحظات الفاتورة:</strong> {invoice.notes}</TableCell></TableRow>}
                              {!(invoice.items || []).length && <TableRow><TableCell colSpan={6} className="empty-state">لا توجد أصناف بالفاتورة.</TableCell></TableRow>}
                            </TableBody>
                          </Table>
                        </div>
                      </div>
                    </FormDialog>}
                  </Fragment>
                );
              })}
              {pageError && <TableRow><TableCell colSpan={7} className="error-message">{pageError}</TableCell></TableRow>}
              {!drafts.length && !pageLoading && <TableRow><TableCell colSpan={7} className="empty-state">لا توجد مسودات فواتير.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>
        {pageLoading && <p className="muted" role="status">جارٍ تحميل المسودات...</p>}
        <InfiniteLoadMore hasMore={hasMore} onLoadMore={loadMore} loadedCount={visibleItems.length} totalCount={draftsCount} />
      </section>
    </div>
  );
}
