import FormDialog from "./FormDialog.jsx";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ClipboardList, Pencil, Plus, Printer, RefreshCw, Search, Trash2 } from "lucide-react";
import { api } from "../api/baba.jsx";
import { overStockMessage } from "../stockCheck.jsx";
import { movementNoteArabic, printStockMovementsReport } from "../printStockMovements.jsx";
import InfiniteLoadMore, { useBackendInfiniteList } from "./InfiniteLoadMore.jsx";

const today = () => new Date().toISOString().slice(0, 10);
const number = (value) => Number(value || 0);
const formatDate = (value) => value ? new Date(value).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" }) : "—";
const emptyForm = () => ({ productId: "", warehouseId: "", type: "IN", quantity: 1, createdAt: `${today()}T12:00`, notes: "" });
const isProtected = (movement) => movement.invoiceItemId != null || movement.type === "ADJUSTMENT" || /^(مرتجع مخزون |تالف مخزون )/.test(movement.notes || "");
const movementKind = (movement) => movement.notes?.startsWith("مرتجع مخزون ") ? "RETURN" : movement.type;

export default function StockMovements({ products = [], warehouses = [], onRefresh }) {
  const [search, setSearch] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [productId, setProductId] = useState("");
  const [productText, setProductText] = useState("");
  const [showProductSuggestions, setShowProductSuggestions] = useState(false);
  const [filterProductText, setFilterProductText] = useState("");
  const [showFilterProductSuggestions, setShowFilterProductSuggestions] = useState(false);
  const [type, setType] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [summary, setSummary] = useState({ total: 0, inCount: 0, outCount: 0 });
  const [printing, setPrinting] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [form, setForm] = useState(emptyForm);

  // A typed-but-not-selected product name still filters (as before) by
  // folding it into the server keyword; a selected product uses productId.
  const filterParams = useMemo(() => ({
    keyword: [search.trim(), productId ? "" : filterProductText.trim()].filter(Boolean).join(" "),
    warehouseId: warehouseId || undefined,
    productId: productId || undefined,
    type: type || undefined,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
  }), [search, filterProductText, warehouseId, productId, type, fromDate, toDate]);
  const filterKey = JSON.stringify(filterParams);

  const fetchPage = useCallback((page, size) => api.movements.page({ ...filterParams, page, size }), [filterParams]);
  const { items: visibleRows, totalCount, hasMore, loading, error, loadMore, reload: reloadMovements } =
    useBackendInfiniteList(fetchPage, filterKey);

  const loadSummary = useCallback(async () => {
    try { setSummary(await api.movements.summary(filterParams)); } catch { /* cards keep last values */ }
  }, [filterParams]);
  useEffect(() => { loadSummary(); }, [loadSummary]);

  const loadMovements = useCallback(async () => { await Promise.all([reloadMovements(), loadSummary()]); },
    [reloadMovements, loadSummary]);

  const incomingMovementsCount = Number(summary.inCount || 0);
  const outgoingMovementsCount = Number(summary.outCount || 0);

  const availableProducts = useMemo(() => {
    if (editing) return products;
    const warehouse = warehouses.find((item) => String(item.id) === String(form.warehouseId));
    if (!warehouse) return products;
    const availableIds = new Set((warehouse.stockItems || []).map((stock) => String(stock.productId)));
    return products.filter((item) => availableIds.has(String(item.id)));
  }, [editing, form.warehouseId, products, warehouses]);
  const productSuggestions = useMemo(() => {
    const term = productText.trim().toLocaleLowerCase();
    return term ? availableProducts.filter((p) => p.name.toLocaleLowerCase().includes(term)).slice(0, 8) : [];
  }, [availableProducts, productText]);
  const filterProductSuggestions = useMemo(() => {
    const term = filterProductText.trim().toLocaleLowerCase();
    return term ? products.filter((p) => p.name.toLocaleLowerCase().includes(term)).slice(0, 8) : [];
  }, [filterProductText, products]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm(), warehouseId: warehouseId || "", productId: productId || "" });
    setProductText(products.find((item) => String(item.id) === String(productId))?.name || "");
    setFormOpen(true);
  };
  const openEdit = (row) => {
    setEditing(row);
    setForm({ productId: String(row.productId), warehouseId: String(row.warehouseId), type: row.type,
      quantity: row.quantity, createdAt: String(row.createdAt || "").slice(0, 16), notes: row.notes || "" });
    setProductText(row.productName || products.find((item) => String(item.id) === String(row.productId))?.name || "");
    setFormOpen(true);
  };
  const saveMovement = async (event) => {
    event.preventDefault();
    if (!form.productId || !form.warehouseId) {
      alert("اكتب اسم الصنف واختاره من الاقتراحات، ثم اختار المخزن.");
      return;
    }
    // Early over-stock check for a new OUT movement only. When editing, the
    // warehouse quantity on screen does not include the original movement's
    // quantity, so the backend decides instead of risking a wrong block.
    if (!editing && form.type === "OUT") {
      const warehouse = warehouses.find((item) => String(item.id) === String(form.warehouseId));
      const stockItem = warehouse?.stockItems?.find((item) => String(item.productId) === String(form.productId));
      const overStock = overStockMessage([{
        productId: form.productId, warehouseId: form.warehouseId,
        name: products.find((item) => String(item.id) === String(form.productId))?.name || productText,
        warehouseName: warehouse?.name,
        quantity: form.quantity,
        available: stockItem ? stockItem.quantity : null,
      }]);
      if (overStock) return alert(overStock);
    }
    setSaving(true);
    try {
      const payload = { productId: Number(form.productId), warehouseId: Number(form.warehouseId),
        type: form.type, quantity: form.quantity === "" || form.quantity == null ? null : Number(form.quantity), createdAt: form.createdAt || null, notes: form.notes.trim() };
      if (editing) await api.movements.update(editing.id, payload);
      else await api.movements.create(payload);
      setFormOpen(false);
      setEditing(null);
      await onRefresh?.();
      await loadMovements();
    } catch (e) {
      alert(e.message || "تعذر حفظ حركة المخزون.");
    } finally {
      setSaving(false);
    }
  };
  const deleteMovement = async (row) => {
    if (!window.confirm(`تأكيد حذف حركة ${row.type === "IN" ? "إضافة" : "صرف"} الصنف «${row.productName}»؟ سيتم عكس أثرها على رصيد المخزن.`)) return;
    setDeletingId(row.id);
    try {
      await api.movements.remove(row.id);
      await onRefresh?.();
      await loadMovements();
    } catch (e) {
      alert(e.message || "تعذر حذف الحركة.");
    } finally {
      setDeletingId(null);
    }
  };
  const printResults = async () => {
    if (printing) return;
    setPrinting(true);
    try {
      const rows = [];
      let page = 0;
      let hasNext = true;
      while (hasNext) {
        const result = await api.movements.page({ ...filterParams, page, size: 100 });
        rows.push(...(result.content || []));
        hasNext = Boolean(result.hasNext);
        page += 1;
      }
      printStockMovementsReport({
        rows,
        filters: {
          warehouse: warehouses.find((item) => String(item.id) === String(warehouseId))?.name,
          product: filterProductText.trim() || products.find((item) => String(item.id) === String(productId))?.name,
          type: { IN: "إضافة", OUT: "صرف", RETURN: "مرتجع", ADJUSTMENT: "تسوية" }[type],
          fromDate,
          toDate,
          search: search.trim(),
        },
      });
    } catch (error) {
      alert(error.message || "تعذر طباعة حركات المخزون.");
    } finally {
      setPrinting(false);
    }
  };
  const resetFilters = () => { setSearch(""); setWarehouseId(""); setProductId(""); setFilterProductText(""); setShowFilterProductSuggestions(false); setType(""); setFromDate(""); setToDate(""); };

  return (
    <div className="page-stack stock-movements-page" dir="rtl">
      <div className="page-heading stock-movements-heading">
        <div><p className="eyebrow">المخازن</p><h1>حركات المخزون</h1><p className="muted">متابعة كل كميات الإضافة والصرف والتسويات المسجلة على الأصناف والمخازن.</p></div>
        <div className="stock-movements-heading-actions">
          <button type="button" className="btn-secondary" onClick={printResults} disabled={printing}><Printer size={17} /> {printing ? "جارٍ تجهيز الطباعة…" : "طباعة النتائج"}</button>
          <button type="button" className="btn-primary" onClick={openCreate}><Plus size={18} /> إضافة حركة</button>
        </div>
      </div>

      <div className="stats-grid stock-movement-stats">
        <div className="stat-card stock-movement-stat stock-balance"><div className="stat-top"><span>عدد حركات المخزون</span><Activity size={20} /></div><strong>{Number(summary.total ?? totalCount).toLocaleString("en-US")}</strong><small>عدد الحركات المطابقة للفلاتر الحالية</small></div>
        <div className="stat-card stock-movement-stat stock-in"><div className="stat-top"><span>عدد حركات الإضافة</span><ClipboardList size={20} /></div><strong>{incomingMovementsCount.toLocaleString("en-US")}</strong><small>حركة أضافت كمية للمخزون</small></div>
        <div className="stat-card stock-movement-stat stock-out"><div className="stat-top"><span>عدد حركات الصرف</span><ClipboardList size={20} /></div><strong>{outgoingMovementsCount.toLocaleString("en-US")}</strong><small>حركة صرفت كمية من المخزون</small></div>
      </div>

      {formOpen && <FormDialog title={editing ? "تعديل حركة مخزون" : "إضافة حركة مخزون"} onClose={() => setFormOpen(false)} busy={saving}><form className="panel stock-movement-form" onSubmit={saveMovement}>
        <div className="panel-heading"><div><h2>{editing ? "تعديل حركة مخزون" : "إضافة حركة مخزون"}</h2><p className="muted">سيتم تحديث رصيد المخزن تلقائيًا عند الحفظ.</p></div><button type="button" className="btn-secondary" disabled={saving} onClick={() => setFormOpen(false)}>إغلاق</button></div>
        {editing && <div className="stock-movement-info">تعديل الحركة يغيّر أثر الكمية فقط. لا يمكن نقلها إلى صنف أو مخزن آخر.</div>}
        <div className="stock-movement-form-grid">
          <label>المخزن<select value={form.warehouseId} disabled={Boolean(editing)} onChange={(e) => { setForm((old) => ({ ...old, warehouseId: e.target.value, productId: "" })); setProductText(""); }}><option value="">اختر المخزن</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
          <label className="stock-product-autocomplete">اسم الصنف<input autoComplete="off" disabled={Boolean(editing)} value={productText} placeholder="اكتب اسم الصنف" onFocus={() => setShowProductSuggestions(true)} onBlur={() => setTimeout(() => setShowProductSuggestions(false), 150)} onChange={(e) => { setProductText(e.target.value); setForm((old) => ({ ...old, productId: "" })); setShowProductSuggestions(true); }} />
            {showProductSuggestions && !editing && productText && <div className="stock-product-suggestions">{productSuggestions.length ? productSuggestions.map((p) => <button type="button" key={p.id} onMouseDown={(e) => e.preventDefault()} onClick={() => { setForm((old) => ({ ...old, productId: String(p.id) })); setProductText(p.name); setShowProductSuggestions(false); }}>{p.name}</button>) : <span>لا توجد أصناف مطابقة في المخزن</span>}</div>}
          </label>
          <label>نوع الحركة<select value={form.type} onChange={(e) => setForm((old) => ({ ...old, type: e.target.value }))}><option value="IN">إضافة للمخزون</option><option value="OUT">صرف من المخزون</option></select></label>
          <label>الكمية<input type="number" step="any" value={form.quantity} onChange={(e) => setForm((old) => ({ ...old, quantity: e.target.value }))} /></label>
          <label>التاريخ والوقت<input type="datetime-local" value={form.createdAt} onChange={(e) => setForm((old) => ({ ...old, createdAt: e.target.value }))} /></label>
          <label className="stock-movement-note-field">ملاحظات الحركة<textarea rows={2} value={form.notes} onChange={(e) => setForm((old) => ({ ...old, notes: e.target.value }))} placeholder="سبب الإضافة أو الصرف، أو أي تفاصيل مهمة" /></label>
        </div>
        <div className="stock-movement-form-actions"><span>{form.notes.length}</span><button type="submit" className="btn-primary" disabled={saving}>{saving ? "جارٍ الحفظ…" : editing ? "حفظ التعديل" : "حفظ الحركة"}</button></div>
      </form></FormDialog>}

      <section className="panel stock-movement-list-panel">
        <div className="stock-movement-filters">
          <label className="stock-movement-search"><Search size={18} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث باسم الصنف أو المخزن أو الملاحظة" /></label>
          <select aria-label="تصفية بالمخزن" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}><option value="">كل المخازن</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
          <label className="stock-filter-product stock-product-autocomplete"><input aria-label="تصفية باسم الصنف" autoComplete="off" value={filterProductText} placeholder="كل الأصناف — اكتب اسم الصنف" onFocus={() => setShowFilterProductSuggestions(true)} onBlur={() => setTimeout(() => setShowFilterProductSuggestions(false), 150)} onChange={(e) => { setFilterProductText(e.target.value); setProductId(""); setShowFilterProductSuggestions(true); }} />
            {showFilterProductSuggestions && filterProductText && <div className="stock-product-suggestions">{filterProductSuggestions.length ? filterProductSuggestions.map((p) => <button type="button" key={p.id} onMouseDown={(e) => e.preventDefault()} onClick={() => { setProductId(String(p.id)); setFilterProductText(p.name); setShowFilterProductSuggestions(false); }}>{p.name}</button>) : <span>لا توجد أصناف مطابقة</span>}</div>}
          </label>
          <select aria-label="تصفية بنوع الحركة" value={type} onChange={(e) => setType(e.target.value)}><option value="">كل الحركات</option><option value="IN">إضافة</option><option value="OUT">صرف</option><option value="RETURN">مرتجع</option><option value="ADJUSTMENT">تسوية</option></select>
          <label className="stock-movement-date">من تاريخ<input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} /></label>
          <label className="stock-movement-date">إلى تاريخ<input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} /></label>
          <button type="button" className="btn-secondary stock-filter-reset" onClick={resetFilters}><RefreshCw size={16} /> إعادة ضبط</button>
        </div>
        {error && <div className="stock-movement-error">{error}<button type="button" onClick={loadMovements}>إعادة المحاولة</button></div>}
        <div className="stock-movement-table-wrap"><table className="stock-movement-table"><thead><tr><th>م</th><th>التاريخ والوقت</th><th>نوع الحركة</th><th>الصنف</th><th>المخزن</th><th>الكمية</th><th>ملاحظات</th><th className="stock-movement-actions-col">الإجراءات</th></tr></thead>
          <tbody>{loading && !visibleRows.length ? <tr><td colSpan="8" className="empty-state">جارٍ تحميل الحركات…</td></tr> : visibleRows.length ? visibleRows.map((row, index) => <tr key={row.id}>
            <td>{index + 1}</td><td>{formatDate(row.createdAt)}</td>
            <td><span className={`movement-badge movement-${movementKind(row).toLowerCase()}`}>{movementKind(row) === "RETURN" ? "مرتجع" : row.type === "IN" ? "إضافة" : row.type === "OUT" ? "صرف" : "تسوية"}</span>{row.invoiceItemId != null && <small className="movement-source">من فاتورة</small>}{movementKind(row) === "RETURN" && <small className="movement-source">من عملية مرتجع</small>}</td>
            <td><strong>{row.productName || products.find((p) => String(p.id) === String(row.productId))?.name || "صنف محذوف"}</strong></td><td>{row.warehouseName || warehouses.find((w) => String(w.id) === String(row.warehouseId))?.name || "مخزن محذوف"}</td>
            <td className={`movement-quantity movement-quantity-${String(row.type).toLowerCase()}`}>{row.type === "IN" ? "+" : row.type === "OUT" ? "−" : "±"}{number(row.quantity).toLocaleString("en-US", { maximumFractionDigits: 20 })}</td><td className="movement-notes">{movementNoteArabic(row.notes) || "—"}</td>
            <td className="stock-movement-row-actions">{isProtected(row) ? <span className="movement-managed">حركة مرتبطة بالنظام</span> : <><button type="button" title="تعديل الحركة" onClick={() => openEdit(row)}><Pencil size={17} /></button><button type="button" className="movement-delete" title={deletingId === row.id ? "جارٍ حذف الحركة..." : "حذف الحركة"} disabled={deletingId === row.id} onClick={() => deleteMovement(row)}><Trash2 size={17} /></button></>}</td>
          </tr>) : <tr><td colSpan="8" className="empty-state">لا توجد حركات مطابقة للفلاتر.</td></tr>}</tbody>
        </table></div>
        <InfiniteLoadMore hasMore={hasMore} onLoadMore={loadMore} loadedCount={visibleRows.length} totalCount={totalCount} />
      </section>
    </div>
  );
}
