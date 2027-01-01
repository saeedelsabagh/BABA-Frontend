import FormDialog from "./FormDialog.jsx";
import { Fragment, useCallback, useEffect, useState } from "react";
import { api } from "../api/baba.jsx";
import { overStockMessage } from "../stockCheck.jsx";
import NoteField from "./NoteField.jsx";
import InfiniteLoadMore, { useBackendInfiniteList } from "./InfiniteLoadMore.jsx";

const blankMaterial = () => ({ productId: "", warehouseId: "", quantity: 1, notes: "" });
const blankProduct = () => ({ productId: "", warehouseId: "", receivedQuantity: 1, notes: "" });
const blankReturn = () => ({ productId: "", warehouseId: "", quantity: 1, date: new Date().toISOString().slice(0, 10), notes: "" });
const blankOrder = () => ({ manufacturer: "", sourceWarehouseId: "", receivingWarehouseId: "", orderDate: new Date().toISOString().slice(0, 10), expectedDeliveryDate: "", status: "IN_PROGRESS", wastageQuantity: 0, notes: "", materials: [blankMaterial()], products: [], returns: [] });
const statusLabels = { IN_PROGRESS: "قيد التنفيذ", COMPLETED: "مكتمل", STOPPED: "متوقف", CANCELLED: "ملغي" };
const card = { background: "#fff", border: "1px solid #d8e3f0", borderRadius: 12, padding: 18, boxShadow: "0 4px 16px #102a430a" };
const field = { border: "1px solid #c9d7e8", borderRadius: 8, padding: "10px 12px", minWidth: 0, width: "100%", background: "#fff", color: "#172b4d" };
const btn = { border: 0, borderRadius: 8, padding: "10px 16px", background: "#1264e8", color: "white", cursor: "pointer", fontWeight: 700 };
const secondary = { ...btn, background: "#eef4fd", color: "#1455bb", border: "1px solid #cfddf0" };
const tableStyle = { width: "100%", borderCollapse: "collapse", minWidth: 650 };
const cellStyle = { border: "1px solid #dce5ef", padding: "9px 10px", textAlign: "right" };

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}[char]));

function printOrder(order) {
  const html = `<!doctype html><html dir="rtl"><meta charset="utf-8"><title>${escapeHtml(order.orderNumber)}</title><style>body{font-family:Arial;padding:28px;color:#172b4d}h1,h2{margin:8px 0}section{border:1px solid #bbb;padding:14px;margin:12px 0}table{border-collapse:collapse;width:100%;margin:10px 0}td,th{border:1px solid #999;padding:8px;text-align:right}header{display:flex;justify-content:space-between}</style><header><h1>أمر تصنيع خارجي ${escapeHtml(order.orderNumber)}</h1><b>${escapeHtml(statusLabels[order.status] || order.status)}</b></header><section><b>المصنع:</b> ${escapeHtml(order.manufacturer)}　 <b>التاريخ:</b> ${escapeHtml(order.orderDate)}　 <br><b>مخزن المصدر:</b> ${escapeHtml(order.sourceWarehouseName)}　 <b>مخزن الاستلام:</b> ${escapeHtml(order.receivingWarehouseName)}<p>ملاحظات: ${escapeHtml(order.notes || "—")}</p></section><h2>الخامات المرسلة</h2>${printTable(order.materials, "quantity", "الكمية المرسلة")}<h2>المنتجات الناتجة</h2>${printTable(order.products, "receivedQuantity", "الكمية المستلمة")}<h2>الخامات المرتجعة</h2>${printTable(order.returns, "quantity", "الكمية المرتجعة")}<p>الهالك: ${escapeHtml(order.wastageQuantity || 0)}</p><script>window.onload=()=>window.print()</script></html>`;
  const w = window.open("", "_blank", "width=1000,height=800");
  if (!w) return alert("اسمح بفتح النوافذ المنبثقة للطباعة");
  w.document.write(html); w.document.close();
}
function printTable(rows = [], key, label) {
  return `<table><thead><tr><th>الصنف</th><th>المخزن</th><th>${escapeHtml(label)}</th><th>الوحدة</th><th>ملاحظات</th></tr></thead><tbody>${rows.map(r => `<tr><td>${escapeHtml(r.productName || "")}</td><td>${escapeHtml(r.warehouseName || "")}</td><td>${escapeHtml(r[key] ?? "")}</td><td>${escapeHtml(r.unit || "")}</td><td>${escapeHtml(r.notes || "—")}</td></tr>`).join("")}</tbody></table>`;
}

export default function ExternalManufacturing({ products = [], warehouses = [], onRefresh }) {
  const [factories, setFactories] = useState([]);
  const [view, setView] = useState("list");
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(blankOrder());
  const [search, setSearch] = useState("");
  const [factoryFilter, setFactoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const filterParams = {
    keyword: search.trim(),
    factory: factoryFilter || undefined,
    status: statusFilter || undefined,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
  };
  const fetchPage = useCallback((page, size) => api.externalManufacturing.page({ ...filterParams, page, size }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [search, factoryFilter, statusFilter, fromDate, toDate]);
  const { items: filtered, totalCount, hasMore, loading: pageLoading, error: pageError, loadMore, reload: reloadPage } =
    useBackendInfiniteList(fetchPage, JSON.stringify(filterParams));
  const loadFactories = useCallback(async () => {
    try {
      const rows = await api.externalManufacturing.factories();
      setFactories((rows || []).map((row) => typeof row === "string" ? row : row?.name ?? row?.manufacturer).filter(Boolean));
    } catch { /* dropdown keeps last values */ }
  }, []);
  useEffect(() => { loadFactories(); }, [loadFactories]);
  const reload = useCallback(async () => { await Promise.all([reloadPage(), loadFactories()]); },
    [reloadPage, loadFactories]);

  const openNew = () => { setForm(blankOrder()); setSelected(null); setView("form"); };
  const fullOrder = async (o) => (o.materials && o.products && o.returns)
    ? o : api.externalManufacturing.get(o.id).catch(() => o);
  const openEdit = async (o) => { const full = await fullOrder(o); setSelected(full); setForm({ ...full, materials: (full.materials || []).map(x => ({ ...x })), products: (full.products || []).map(x => ({ ...x })), returns: (full.returns || []).map(x => ({ ...x })) }); setView("form"); };
  const showOrder = async (o) => { setSelected(await fullOrder(o)); setView("detail"); };
  const printFullOrder = async (o) => printOrder(await fullOrder(o));
  const updateField = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const updateLine = (section, index, key, value) => setForm(current => ({ ...current, [section]: current[section].map((row, i) => i === index ? { ...row, [key]: value } : row) }));
  const removeLine = (section, index) => setForm(current => ({ ...current, [section]: current[section].filter((_, i) => i !== index) }));
  const productById = id => products.find(p => String(p.id) === String(id));
  const nameProduct = row => ({ ...row, productId: Number(row.productId), productName: productById(row.productId)?.name, unit: productById(row.productId)?.unit });

  const save = async (event) => {
    event.preventDefault();
    // Early over-stock check for the sent materials of a NEW order only
    // (received products and material returns add stock). When editing, the
    // warehouse quantity on screen does not include the materials this
    // order already sent, so the backend decides instead of risking a
    // wrong block.
    if (!selected) {
      const overStock = overStockMessage(form.materials.filter(x => x.productId).map(x => {
        const warehouse = warehouses.find(w => String(w.id) === String(x.warehouseId));
        const stockItem = warehouse?.stockItems?.find(s => String(s.productId) === String(x.productId));
        return { productId: x.productId, warehouseId: x.warehouseId,
          name: productById(x.productId)?.name, warehouseName: warehouse?.name,
          quantity: x.quantity,
          available: stockItem ? stockItem.quantity : warehouse?.stock?.[x.productId] ?? null };
      }));
      if (overStock) return alert(overStock);
    }
    setBusy(true);
    try {
      const numOrNull = (value) => value === "" || value == null ? null : Number(value);
      const idOrNull = (value) => value === "" || value == null ? null : Number(value);
      const payload = { ...form, orderDate: form.orderDate || null, expectedDeliveryDate: form.expectedDeliveryDate || null, sourceWarehouseId: idOrNull(form.materials.find(x => x.productId)?.warehouseId || form.sourceWarehouseId), receivingWarehouseId: idOrNull(form.products.find(x => x.productId)?.warehouseId || form.materials.find(x => x.productId)?.warehouseId || form.receivingWarehouseId), wastageQuantity: numOrNull(form.wastageQuantity),
        materials: form.materials.filter(x => x.productId).map(x => ({ ...nameProduct(x), warehouseId: idOrNull(x.warehouseId), quantity: numOrNull(x.quantity) })),
        products: form.products.filter(x => x.productId).map(x => ({ ...nameProduct(x), warehouseId: idOrNull(x.warehouseId), expectedQuantity: numOrNull(x.receivedQuantity), receivedQuantity: numOrNull(x.receivedQuantity) })),
        returns: form.returns.filter(x => x.productId).map(x => ({ ...nameProduct(x), warehouseId: idOrNull(x.warehouseId), quantity: numOrNull(x.quantity), date: x.date || null })) };
      const saved = selected ? await api.externalManufacturing.update(selected.id, payload) : await api.externalManufacturing.create(payload);
      await reload(); await onRefresh?.(); setSelected(saved); setView("detail");
    } catch (e) { alert(e.message || "تعذر حفظ أمر التصنيع"); } finally { setBusy(false); }
  };
  const deleteOrder = async (o) => {
    if (!window.confirm(`حذف أمر التصنيع ${o.orderNumber} وعكس تأثيره على المخزون؟`)) return;
    setActionBusy(true);
    try { await api.externalManufacturing.remove(o.id); setView("list"); setSelected(null); await reload(); await onRefresh?.(); }
    catch (e) { alert(e.message || "تعذر الحذف؛ قد تكون المنتجات المستلمة قد صُرفت من المخزن"); }
    finally { setActionBusy(false); }
  };
  const removeDetailLine = async (order, section, rowId) => {
    if (!window.confirm("حذف هذا الصف وتحديث حركة المخزون المرتبطة به؟")) return;
    const payload = {
      ...order,
      materials: section === "materials" ? order.materials.filter(row => row.id !== rowId) : order.materials,
      products: section === "products" ? order.products.filter(row => row.id !== rowId) : order.products,
      returns: section === "materials"
        ? order.returns.filter(row => !order.materials.find(m => m.id === rowId && m.productId === row.productId))
        : order.returns,
    };
    setActionBusy(true);
    try {
      const saved = await api.externalManufacturing.update(order.id, payload);
      await reload(); await onRefresh?.(); setSelected(saved);
    } catch (e) { alert(e.message || "تعذر حذف الصف أو عكس حركته من المخزن"); }
    finally { setActionBusy(false); }
  };  const changeStatus = async (o, status) => {
    setActionBusy(true);
    try { await api.externalManufacturing.updateStatus(o.id, status); await reload(); await onRefresh?.(); const fresh = await api.externalManufacturing.get(o.id); setSelected(fresh); }
    catch (e) { alert(e.message || "تعذر تحديث الحالة"); }
    finally { setActionBusy(false); }
  };
  const freshSelected = selected && ((selected.materials ? selected : filtered.find(o => o.id === selected.id)) || selected);
  const input = (value, onChange, props = {}) => <input style={field} value={value ?? ""} onChange={e => onChange(e.target.value)} {...props} />;
  const lineNotes = section => <section style={{ ...card, overflowX: "auto" }}><table style={tableStyle}><thead><tr><th style={cellStyle}>الصنف</th><th style={cellStyle}>ملاحظة الصنف</th></tr></thead><tbody>{form[section].map((row, index) => <tr key={`${section}-${row.id || index}`}><td style={cellStyle}>{productById(row.productId)?.name || `الصنف ${index + 1}`}</td><td style={cellStyle}><NoteField compact label={`ملاحظة الصنف — ${productById(row.productId)?.name || `الصنف ${index + 1}`}`} value={row.notes} onChange={event => updateLine(section, index, "notes", event.target.value)} /></td></tr>)}{!form[section].length && <tr><td style={cellStyle} colSpan={2}>لا توجد أصناف</td></tr>}</tbody></table></section>;
  const selectWarehouse = (value, onChange) => <select style={field} value={value ?? ""} onChange={e => onChange(e.target.value)}><option value="">اختر المخزن</option>{warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select>;

  const lineTable = (section, title, addText, template, productList = products) => <section className={`external-manufacturing-${section}`} style={card}>
    <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}><h3 style={{ margin: 0 }}>{title}</h3><button type="button" style={secondary} onClick={() => setForm(c => ({ ...c, [section]: [...c[section], template()] }))}>＋ {addText}</button></header>
    <div style={{ overflowX: "auto" }}><table style={tableStyle}><thead><tr>{section === "materials" ? <><th style={cellStyle}>الصنف</th><th style={cellStyle}>المخزن</th><th style={cellStyle}>المتاح</th><th style={cellStyle}>الكمية المرسلة</th><th style={cellStyle}>الوحدة</th></> : section === "products" ? <><th style={cellStyle}>المنتج الناتج</th><th style={cellStyle}>مخزن الدخول</th><th style={cellStyle}>الكمية المستلمة</th><th style={cellStyle}>الوحدة</th></> : <><th style={cellStyle}>الخامة المرتجعة</th><th style={cellStyle}>الكمية</th><th style={cellStyle}>تاريخ الإرجاع</th><th style={cellStyle}>ملاحظات</th></>}<th style={cellStyle}>إجراء</th></tr></thead>
    <tbody>{form[section].map((row, i) => { const p = productById(row.productId); const source = warehouses.find(w => String(w.id) === String(row.warehouseId)); const stock = source?.stock?.[row.productId] ?? source?.stockItems?.find(s => String(s.productId) === String(row.productId))?.quantity ?? "—";
      return <tr key={i}>{section === "materials" ? <><td style={cellStyle}><select style={field} value={row.productId} onChange={e => updateLine(section, i, "productId", e.target.value)}><option value="">اختر الصنف</option>{productList.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></td><td style={cellStyle}><select style={field} value={row.warehouseId || ""} onChange={e => updateLine(section, i, "warehouseId", e.target.value)}><option value="">اختر مخزن الخروج</option>{warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></td><td style={cellStyle}>{stock}</td><td style={cellStyle}>{input(row.quantity, v => updateLine(section, i, "quantity", v), { type: "number", step: "any" })}</td><td style={cellStyle}>{p?.unit || "—"}</td></> : section === "products" ? <><td style={cellStyle}><select style={field} value={row.productId} onChange={e => updateLine(section, i, "productId", e.target.value)}><option value="">اختر المنتج</option>{productList.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></td><td style={cellStyle}><select style={field} value={row.warehouseId || ""} onChange={e => updateLine(section, i, "warehouseId", e.target.value)}><option value="">اختر مخزن الدخول</option>{warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></td><td style={cellStyle}>{input(row.receivedQuantity, v => updateLine(section, i, "receivedQuantity", v), { type: "number", step: "any" })}</td><td style={cellStyle}>{p?.unit || "—"}</td></> : <><td style={cellStyle}><select style={field} value={row.productId && row.warehouseId ? row.productId + ":" + row.warehouseId : ""} onChange={e => { const [productId, warehouseId] = e.target.value.split(":"); updateLine(section, i, "productId", productId); updateLine(section, i, "warehouseId", warehouseId); }}><option value="">اختر الخامة والمخزن</option>{form.materials.filter(m => m.productId && m.warehouseId).map(m => <option key={m.productId + "-" + m.warehouseId} value={m.productId + ":" + m.warehouseId}>{productById(m.productId)?.name} — {warehouses.find(w => String(w.id) === String(m.warehouseId))?.name}</option>)}</select></td><td style={cellStyle}>{input(row.quantity, v => updateLine(section, i, "quantity", v), { type: "number", step: "any" })}</td><td style={cellStyle}>{input(row.date, v => updateLine(section, i, "date", v), { type: "date" })}</td><td style={cellStyle}>{input(row.notes, v => updateLine(section, i, "notes", v))}</td></>}<td style={cellStyle}><button type="button" style={{ ...secondary, color: "#d93025" }} onClick={() => removeLine(section, i)}>حذف</button></td></tr>;
    })}{!form[section].length && <tr><td style={cellStyle} colSpan={5}>لا توجد بيانات بعد</td></tr>}</tbody></table></div>
  </section>;

  return <div className="external-manufacturing-page" dir="rtl" style={{ display: "grid", gap: 18, color: "#142b50" }}>
    {(view === "list" || (view === "form" && !selected)) && <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}><div><small style={{ color: "#58708e" }}>إدارة ومتابعة عمليات التصنيع الخارجي</small><h1 style={{ margin: "4px 0" }}>التصنيع الخارجي</h1></div><button style={btn} onClick={openNew}>＋ عملية تصنيع جديدة</button></div>
      <section className="external-manufacturing-filters" style={{ ...card, display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr 1fr auto", gap: 12, alignItems: "end" }}>
        <label>بحث<input style={field} placeholder="رقم العملية أو اسم المصنع" value={search} onChange={e => setSearch(e.target.value)} /></label>
        <label>المصنع<select style={field} value={factoryFilter} onChange={e => setFactoryFilter(e.target.value)}><option value="">كل المصانع</option>{factories.map(f => <option key={f}>{f}</option>)}</select></label>
        <label>الحالة<select style={field} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="">كل الحالات</option>{Object.entries(statusLabels).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label>من تاريخ<input style={field} type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} /></label><label>إلى تاريخ<input style={field} type="date" value={toDate} onChange={e => setToDate(e.target.value)} /></label><button style={secondary} onClick={() => { setSearch(""); setFactoryFilter(""); setStatusFilter(""); setFromDate(""); setToDate(""); }}>إعادة ضبط</button>
      </section>
      <section style={{ ...card, overflowX: "auto" }}><table style={tableStyle}><thead><tr>{["#", "رقم العملية", "تاريخ الخروج", "المصنع", "مخزن المصدر", "مخزن الاستلام", "الخامات", "المنتجات", "الحالة", "الإجراءات"].map(h => <th style={cellStyle} key={h}>{h}</th>)}</tr></thead><tbody>{filtered.map((o, i) => <Fragment key={o.id}><tr><td style={cellStyle}>{i + 1}</td><td style={cellStyle}>{o.orderNumber}</td><td style={cellStyle}>{o.orderDate}</td><td style={cellStyle}>{o.manufacturer}</td><td style={cellStyle}>{o.sourceWarehouseName}</td><td style={cellStyle}>{o.receivingWarehouseName}</td><td style={cellStyle}>{o.materials?.length ?? o.materialsCount ?? 0}</td><td style={cellStyle}>{o.products?.length ?? o.productsCount ?? 0}</td><td style={cellStyle}>{statusLabels[o.status]}</td><td style={{ ...cellStyle, whiteSpace: "nowrap" }}><button style={secondary} onClick={() => showOrder(o)}>عرض</button> <button style={secondary} onClick={() => openEdit(o)}>تعديل</button> <button style={{ ...secondary, color: "#c5221f" }} disabled={actionBusy} onClick={() => deleteOrder(o)}>{actionBusy ? "جارٍ التنفيذ..." : "حذف"}</button> <button style={secondary} onClick={() => printFullOrder(o)}>طباعة</button></td></tr>{o.notes && <tr className="note-table-row"><td style={cellStyle} colSpan={10}><strong>ملاحظات العملية:</strong> {o.notes}</td></tr>}</Fragment>)}{!filtered.length && <tr><td style={cellStyle} colSpan={10}>{pageError || (pageLoading ? "جارٍ تحميل عمليات التصنيع..." : "لا توجد عمليات تصنيع مطابقة")}</td></tr>}</tbody></table><InfiniteLoadMore hasMore={hasMore} onLoadMore={loadMore} loadedCount={filtered.length} totalCount={totalCount} /></section>
    </>}
    {view === "form" && <FormDialog title={selected ? "تعديل أمر التصنيع" : "إنشاء أمر تصنيع جديد"} onClose={() => setView(selected ? "detail" : "list")} busy={busy} maxWidth="lg"><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><h1>{selected ? "تعديل أمر التصنيع " + selected.orderNumber : "إنشاء أمر تصنيع جديد"}</h1><button style={secondary} disabled={busy} onClick={() => setView(selected ? "detail" : "list")}>رجوع</button></div>
      <form onSubmit={save} style={{ display: "grid", gap: 14 }}>
        <section className="external-manufacturing-order-fields" style={{ ...card, display: "grid", gridTemplateColumns: "repeat(3,minmax(160px,1fr))", gap: 14 }}>
          <label>اسم المصنع{input(form.manufacturer, v => updateField("manufacturer", v))}</label><div style={{ gridColumn: "span 2", color: "#526983", alignSelf: "center" }}>{selected ? "أضف المنتجات التي وصلت فعلًا وحدد مخزن دخولها وكميتها. يمكن استخدام نفس المخزن أو عدة مخازن." : "سجّل الخامات المرسلة ومخزن خروج كل خامة فقط. أضف المنتجات ومخازن دخولها لاحقًا عند وصولها."}</div><label>تاريخ الأمر{input(form.orderDate, v => updateField("orderDate", v), { type: "date" })}</label><label>الحالة<select style={field} value={form.status} onChange={e => updateField("status", e.target.value)}>{Object.entries(statusLabels).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label><label>كمية الهالك{input(form.wastageQuantity, v => updateField("wastageQuantity", v), { type: "number", step: "any" })}</label><label style={{ gridColumn: "span 2" }}>ملاحظات{input(form.notes, v => updateField("notes", v))}</label>
        </section>
        <div style={card}><NoteField label="ملاحظات العملية" value={form.notes} onChange={event => updateField("notes", event.target.value)} rows={2} /></div>
        {lineTable("materials", "الخامات المرسلة للمصنع", "إضافة خامة", blankMaterial)}
        {lineNotes("materials")}
        {selected && lineTable("products", "المنتجات التي وصلت للمخزن", "تسجيل منتج وصل", blankProduct)}
        {selected && lineNotes("products")}
        {selected && lineTable("returns", "مرتجعات الخامات من المصنع", "إضافة مرتجع", blankReturn)}
        {selected && lineNotes("returns")}
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-start" }}><button type="submit" style={btn} disabled={busy}>{busy ? "جارٍ الحفظ..." : "حفظ أمر التصنيع"}</button><button type="button" style={secondary} disabled={busy} onClick={() => setView(selected ? "detail" : "list")}>إلغاء</button></div>
      </form>
    </FormDialog>}
    {(view === "detail" || (view === "form" && selected)) && freshSelected && <><div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}><div><small>التصنيع الخارجي</small><h1 style={{ margin: "4px 0" }}>أمر التصنيع رقم {freshSelected.orderNumber}</h1><b>{statusLabels[freshSelected.status]}</b></div><div style={{ display: "flex", gap: 8, alignItems: "center" }}><button style={secondary} onClick={() => setView("list")}>رجوع</button><button style={secondary} onClick={() => openEdit(freshSelected)}>{freshSelected.products.length ? "تعديل الاستلام" : "تسجيل وصول المنتجات"}</button><button style={secondary} onClick={() => printOrder(freshSelected)}>طباعة</button>{freshSelected.status !== "CANCELLED" && <button style={{ ...btn, background: "#d93025" }} disabled={actionBusy} onClick={() => changeStatus(freshSelected, "CANCELLED")}>{actionBusy ? "جارٍ التنفيذ..." : "إلغاء العملية"}</button>}{freshSelected.status === "CANCELLED" && <button style={btn} disabled={actionBusy} onClick={() => changeStatus(freshSelected, "IN_PROGRESS")}>{actionBusy ? "جارٍ التنفيذ..." : "إعادة تفعيل"}</button>}</div></div>
      <section style={card}><h3>البيانات الأساسية</h3><div className="external-manufacturing-fields" style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 16 }}><div>رقم الأمر: <b>{freshSelected.orderNumber}</b></div><div>المصنع: <b>{freshSelected.manufacturer}</b></div><div>مخزن المصدر: <b>{freshSelected.sourceWarehouseName}</b></div><div>تاريخ الأمر: <b>{freshSelected.orderDate}</b></div><div>مخزن الاستلام: <b>{freshSelected.receivingWarehouseName}</b></div><div>الحالة: <b>{statusLabels[freshSelected.status]}</b></div><div>الهالك: <b>{freshSelected.wastageQuantity}</b></div></div>{freshSelected.notes && <table style={tableStyle}><tbody><tr className="note-table-row"><th style={cellStyle}>ملاحظات العملية</th><td style={cellStyle}>{freshSelected.notes}</td></tr></tbody></table>}</section>
      <div className="external-manufacturing-fields" style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 14 }}>
        {[["الخامات المرسلة للمصنع", freshSelected.materials, "quantity", "materials"], ["المنتجات الناتجة من التصنيع", freshSelected.products, "receivedQuantity", "products"], ["الخامات المتبقية عند المصنع", freshSelected.materials, "remainingQuantity", null], ["مرتجعات الخامات من المصنع", freshSelected.returns, "quantity", null]].map(([title, rows, key, editableSection]) => <section style={card} key={title}><h3 style={{ marginTop: 0 }}>{title}</h3><div style={{ overflowX: "auto" }}><table style={tableStyle}><thead><tr><th style={cellStyle}>الصنف</th><th style={cellStyle}>المخزن</th><th style={cellStyle}>الكمية</th><th style={cellStyle}>الوحدة</th>{title.includes("مرتجعات") && <th style={cellStyle}>التاريخ</th>}{editableSection && <th style={cellStyle}>الإجراءات</th>}</tr></thead><tbody>{rows.map((r, i) => <tr key={r.id || i}><td style={cellStyle}>{r.productName}</td><td style={cellStyle}>{r.warehouseName}</td><td style={cellStyle}>{r[key] ?? r.expectedQuantity}</td><td style={cellStyle}>{r.unit}</td>{title.includes("مرتجعات") && <td style={cellStyle}>{r.date}</td>}{editableSection && <td style={{ ...cellStyle, whiteSpace: "nowrap" }}><button type="button" style={secondary} onClick={() => openEdit(freshSelected)}>تعديل</button> <button type="button" style={{ ...secondary, color: "#c5221f" }} disabled={actionBusy} onClick={() => removeDetailLine(freshSelected, editableSection, r.id)}>{actionBusy ? "جارٍ الحذف..." : "حذف"}</button></td>}</tr>)}{!rows.length && <tr><td style={cellStyle} colSpan={editableSection ? 5 : 4}>لا توجد بيانات</td></tr>}</tbody></table></div></section>)}
      </div><section style={card}><h3 style={{ marginTop: 0 }}>ملاحظات الأصناف</h3><div style={{ overflowX: "auto" }}><table style={tableStyle}><thead><tr><th style={cellStyle}>القسم</th><th style={cellStyle}>الصنف</th><th style={cellStyle}>الملاحظة</th></tr></thead><tbody>{[["الخامات المرسلة", freshSelected.materials], ["المنتجات الناتجة", freshSelected.products], ["مرتجعات الخامات", freshSelected.returns]].flatMap(([sectionTitle, rows]) => rows.filter(row => row.notes).map((row, index) => <tr key={`${sectionTitle}-${row.id || index}`} className="note-table-row"><td style={cellStyle}>{sectionTitle}</td><td style={cellStyle}>{row.productName || `الصنف ${index + 1}`}</td><td style={cellStyle}>{row.notes}</td></tr>))}{!freshSelected.materials.some(row => row.notes) && !freshSelected.products.some(row => row.notes) && !freshSelected.returns.some(row => row.notes) && <tr><td style={cellStyle} colSpan={3}>لا توجد ملاحظات على الأصناف.</td></tr>}</tbody></table></div></section>
    </>}
  </div>;
}
