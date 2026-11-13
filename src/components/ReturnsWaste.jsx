import { Fragment, useEffect, useMemo, useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Table, TableBody, TableCell, TableHead, TableRow } from "@mui/material";
import { AlertTriangle, Eye, Pencil, Plus, Printer, RotateCcw, Search, Trash2, X } from "lucide-react";
import { api } from "../api/baba.js";
import NoteField from "./NoteField.jsx";

const today = () => new Date().toISOString().slice(0, 10);
const money = (value) => `${Number(value || 0).toLocaleString("en-US")} ج.م`;
const emptyForm = () => ({ type: "RETURN", invoiceType: "", customerId: "", customerName: "", invoiceDate: today(), invoiceItemId: "", productId: "", warehouseId: "", quantity: "1", operationDate: today(), referenceNumber: "", notes: "" });
const typeLabel = (type) => type === "WASTE" ? "عملية تالف" : "عملية مرتجع";
const typeColor = (type) => type === "WASTE" ? "waste" : "return";

const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
function printOperation(operation) {
  const windowRef = window.open("", "_blank", "width=900,height=700");
  if (!windowRef) return alert("اسمح بفتح النوافذ المنبثقة للطباعة.");
  windowRef.document.write(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>${escapeHtml(operation.operationNumber)}</title><style>body{font-family:Arial,sans-serif;margin:32px;color:#172b4d}h1{text-align:center}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{padding:12px;border:1px solid #9aa9bb;text-align:right}.notes{margin-top:24px;white-space:pre-wrap}</style><h1>${typeLabel(operation.type)} مخزون — ${escapeHtml(operation.operationNumber)}</h1><table><tbody><tr><th>التاريخ</th><td>${escapeHtml(operation.operationDate)}</td><th>النوع</th><td>${typeLabel(operation.type)}</td></tr><tr><th>الصنف</th><td>${escapeHtml(operation.productName)}</td><th>المخزن</th><td>${escapeHtml(operation.warehouseName)}</td></tr><tr><th>الكمية</th><td>${Number(operation.quantity || 0)} ${escapeHtml(operation.unit || "")}</td><th>القيمة</th><td>${money(operation.totalValue)}</td></tr><tr><th>رقم المرجع</th><td colspan="3">${escapeHtml(operation.referenceNumber || "—")}</td></tr></tbody></table><div class="notes"><b>ملاحظات:</b> ${escapeHtml(operation.notes || "—")}</div><script>window.onload=()=>{window.focus();window.print();}</script></html>`);
  windowRef.document.close();
}

export default function ReturnsWaste({ products = [], warehouses = [], customers = [], onRefresh }) {
  const [operations, setOperations] = useState([]);
  const [tab, setTab] = useState("ALL");
  const [search, setSearch] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [details, setDetails] = useState(null);
  const [saleItems, setSaleItems] = useState([]);
  const [searchingSaleItems, setSearchingSaleItems] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [customerSearch, setCustomerSearch] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const reload = async () => setOperations(await api.returnsWaste.list());
  useEffect(() => { reload().catch((error) => alert(error.message)); }, []);

  const filtered = useMemo(() => operations.filter((operation) =>
    (tab === "ALL" || operation.type === tab)
    && (!warehouseFilter || String(operation.warehouseId) === warehouseFilter)
    && (!fromDate || operation.operationDate >= fromDate)
    && (!toDate || operation.operationDate <= toDate)
    && (!search || `${operation.operationNumber} ${operation.productName} ${operation.productCode || ""} ${operation.customerName || ""} ${operation.referenceNumber || ""} ${operation.notes || ""}`.toLocaleLowerCase("ar-EG").includes(search.trim().toLocaleLowerCase("ar-EG")))
  ), [operations, tab, warehouseFilter, fromDate, toDate, search]);

  useEffect(() => setPage(1), [tab, warehouseFilter, fromDate, toDate, search]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const wasteTotal = operations.filter((operation) => operation.type === "WASTE").reduce((sum, operation) => sum + Number(operation.totalValue || 0), 0);
  const returnCount = operations.filter((operation) => operation.type === "RETURN").length;
  const wasteCount = operations.filter((operation) => operation.type === "WASTE").length;
  const selectedProduct = products.find((product) => String(product.id) === String(form.productId));
  const selectedCustomer = customers.find((customer) => String(customer.id) === String(form.customerId));
  const estimatedUnitPrice = form.type === "RETURN"
    ? Number(selectedCustomer?.category === "BIG_WHOLESALE" ? (selectedProduct?.wholesalePrice || 0) : selectedProduct?.retailPrice || selectedProduct?.smallWholesalePrice || 0)
    : Number(selectedProduct?.costPrice || selectedProduct?.purchasePrice || 0);
  const estimatedTotal = estimatedUnitPrice * Number(form.quantity || 0);

  const openCreate = (type = "RETURN") => { setSelected(null); setSaleItems([]); setCustomerSearch(""); setProductSearch(""); setForm({ ...emptyForm(), type }); setDialogOpen(true); };
  const openEdit = (operation) => {
    setSelected(operation);
    const totalSold = Number(operation.invoiceItemQuantity || operation.quantity);
    const totalReturned = Number(operation.returnedQuantity || operation.quantity);
    const otherReturned = Math.max(0, totalReturned - Number(operation.quantity || 0));
    setSaleItems(operation.invoiceItemId ? [{
      invoiceItemId: operation.invoiceItemId, invoiceId: operation.invoiceId, invoiceNumber: operation.invoiceNumber,
      invoiceDate: operation.invoiceDate, invoiceType: operation.invoiceType, customerId: operation.customerId,
      customerName: operation.customerName, productId: operation.productId, productName: operation.productName,
      unit: operation.unit, soldQuantity: operation.invoiceItemQuantity,
      returnedQuantity: otherReturned,
      availableQuantity: Math.max(0, totalSold - totalReturned), unitPrice: operation.soldUnitPrice,
    }] : []);
    setCustomerSearch(operation.customerName || "");
    setProductSearch(operation.productName || "");
    setForm({ type: operation.type, invoiceType: operation.invoiceType || "", customerId: operation.customerId ? String(operation.customerId) : "", customerName: operation.customerName || "", invoiceDate: operation.invoiceDate || operation.operationDate, invoiceItemId: operation.invoiceItemId ? String(operation.invoiceItemId) : "", productId: String(operation.productId), warehouseId: String(operation.warehouseId), quantity: String(operation.quantity), operationDate: operation.operationDate, referenceNumber: operation.referenceNumber || "", notes: operation.notes || "" });
    setDialogOpen(true);
  };
  const closeDialog = () => { if (!busy) { setDialogOpen(false); setSelected(null); } };
  const updateForm = (key, value) => setForm((previous) => ({ ...previous, [key]: value }));

  const findInvoiceItems = async () => {
    if (!form.invoiceDate) return alert("حدد تاريخ الفاتورة أولًا.");
    if (customerSearch.trim() && !form.customerId) return alert("اختار العميل بالاسم من الاقتراحات عشان النظام يحدد نوعه تلقائيًا.");
    setSearchingSaleItems(true);
    try {
      const rows = await api.returnsWaste.saleItems({ date: form.invoiceDate, customerId: form.customerId || undefined });
      setSaleItems(rows);
      if (!rows.length) alert("مفيش أصناف متاحة للإرجاع في فواتير التاريخ والعميل المحددين.");
    } catch (error) { alert(error.message || "تعذر البحث في الفواتير."); }
    finally { setSearchingSaleItems(false); }
  };

  const chooseSaleItem = (itemId) => {
    const item = saleItems.find((row) => String(row.invoiceItemId) === String(itemId));
    const warehouseId = item?.warehouseId ? String(item.warehouseId) : "";
    setForm((previous) => ({ ...previous, invoiceItemId: itemId, productId: item ? String(item.productId) : "", customerName: item?.customerName || previous.customerName, customerId: item?.customerId ? String(item.customerId) : "", invoiceType: item?.invoiceType || "", warehouseId, referenceNumber: item?.invoiceNumber || "", quantity: "1" }));
    setCustomerSearch(item?.customerName || "قطاعي بدون اسم عميل");
  };

  const save = async (event) => {
    event.preventDefault();
    if (!form.productId || !form.warehouseId) return alert("اختار الصنف والمخزن.");
    if (customerSearch.trim() && !form.customerId) return alert("اختار العميل من الاقتراحات عشان يتسجل المرتجع على حسابه.");
    setBusy(true);
    try {
      const payload = { ...form, ...(!selected && form.type === "WASTE" ? { operationDate: today(), referenceNumber: null } : {}), productId: form.productId ? Number(form.productId) : null, warehouseId: Number(form.warehouseId), quantity: Number(form.quantity), invoiceItemId: form.type === "RETURN" && form.invoiceItemId ? Number(form.invoiceItemId) : null, customerId: form.customerId ? Number(form.customerId) : null };
      if (selected) await api.returnsWaste.update(selected.id, payload);
      else await api.returnsWaste.create(payload);
      await reload();
      await onRefresh?.();
      closeDialog();
    } catch (error) { alert(error.message || "تعذر حفظ العملية."); }
    finally { setBusy(false); }
  };

  const remove = async (operation) => {
    if (!window.confirm(`حذف عملية ${typeLabel(operation.type)} ${operation.operationNumber} وعكس تأثيرها على المخزون؟`)) return;
    try { await api.returnsWaste.remove(operation.id); await reload(); await onRefresh?.(); }
    catch (error) { alert(error.message || "تعذر حذف العملية."); }
  };

  return <div className="page-stack returns-waste-page" dir="rtl">
    <div className="page-heading returns-waste-heading">
      <div><p className="eyebrow">إدارة المخزون</p><h1>المرتجعات والتوالف</h1><p className="muted">تسجيل المرتجعات والتالف وتحديث كميات المخازن تلقائيًا.</p></div>
      <Button variant="contained" startIcon={<Plus size={18} />} onClick={() => openCreate("RETURN")}>إضافة عملية</Button>
    </div>

    <div className="stats-grid returns-waste-stats">
      <div className="stat-card"><span>المرتجعات</span><strong>{returnCount.toLocaleString("en-US")} عملية</strong><RotateCcw size={20} /></div>
      <div className="stat-card"><span>التوالف</span><strong>{wasteCount.toLocaleString("en-US")} عملية</strong><AlertTriangle size={20} /></div>
      <div className="stat-card returns-waste-loss-card"><span>إجمالي قيمة الخسائر والتوالف</span><strong>{money(wasteTotal)}</strong><AlertTriangle size={20} /></div>
    </div>

    <section className="panel returns-waste-panel">
      <div className="returns-waste-toolbar">
        <div className="returns-waste-tabs" role="tablist" aria-label="نوع العملية">
          {[ ["ALL", "الكل"], ["RETURN", "المرتجعات"], ["WASTE", "التوالف"] ].map(([key, label]) => <Button key={key} className={tab === key ? "active" : ""} onClick={() => setTab(key)}>{label}</Button>)}
        </div>
        <Button className="btn-primary" startIcon={<Plus size={17} />} onClick={() => openCreate(tab === "WASTE" ? "WASTE" : "RETURN")}>إضافة عملية</Button>
      </div>

      <div className="returns-waste-filters">
        <label className="returns-waste-search"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث برقم العملية أو الصنف أو المرجع..." />{search && <button type="button" onClick={() => setSearch("")} aria-label="مسح البحث"><X size={16} /></button>}</label>
        <label><span>النوع</span><select value={tab} onChange={(event) => setTab(event.target.value)}><option value="ALL">الكل</option><option value="RETURN">مرتجع</option><option value="WASTE">تالف</option></select></label>
        <label><span>المخزن</span><select value={warehouseFilter} onChange={(event) => setWarehouseFilter(event.target.value)}><option value="">كل المخازن</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></label>
        <label><span>من تاريخ</span><input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label>
        <label><span>إلى تاريخ</span><input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label>
        <Button className="btn-secondary" onClick={() => { setSearch(""); setTab("ALL"); setWarehouseFilter(""); setFromDate(""); setToDate(""); }}>إعادة ضبط</Button>
      </div>

      <div className="table-scroll returns-waste-table-scroll"><Table className="returns-waste-table"><TableHead><TableRow><TableCell>#</TableCell><TableCell>رقم العملية</TableCell><TableCell>النوع</TableCell><TableCell>الصنف</TableCell><TableCell>العميل</TableCell><TableCell>رقم الفاتورة / المرجع</TableCell><TableCell>الكمية</TableCell><TableCell>القيمة</TableCell><TableCell>المخزن</TableCell><TableCell>التاريخ</TableCell><TableCell>الإجراءات</TableCell></TableRow></TableHead>
        <TableBody>{visible.map((operation, index) => <Fragment key={operation.id}><TableRow>
          <TableCell>{(page - 1) * pageSize + index + 1}</TableCell><TableCell><strong>{operation.operationNumber}</strong></TableCell>
          <TableCell><span className={`returns-waste-type ${typeColor(operation.type)}`}>{operation.type === "WASTE" ? <Trash2 size={14} /> : <RotateCcw size={14} />}{typeLabel(operation.type)}</span></TableCell>
          <TableCell><strong>{operation.productName}</strong>{operation.productCode && <small>{operation.productCode}</small>}</TableCell>
          <TableCell>{operation.customerName || "—"}</TableCell><TableCell>{operation.invoiceNumber || operation.referenceNumber || "—"}</TableCell><TableCell>{Number(operation.quantity).toLocaleString("en-US")} {operation.unit}</TableCell>
          <TableCell className={operation.type === "WASTE" ? "returns-waste-money-loss" : ""}>{money(operation.totalValue)}</TableCell><TableCell>{operation.warehouseName}</TableCell><TableCell>{operation.operationDate}</TableCell>
          <TableCell><div className="returns-waste-actions"><Button title="عرض" aria-label="عرض" onClick={() => setDetails(operation)}><Eye size={17} /></Button><Button title="تعديل" aria-label="تعديل" onClick={() => openEdit(operation)}><Pencil size={17} /></Button><Button title="طباعة" aria-label="طباعة" onClick={() => printOperation(operation)}><Printer size={17} /></Button><Button title="حذف" aria-label="حذف" className="danger" onClick={() => remove(operation)}><Trash2 size={17} /></Button></div></TableCell>
        </TableRow>{operation.notes && <TableRow><TableCell colSpan={11} className="returns-waste-note"><b>ملاحظات العملية:</b> {operation.notes}</TableCell></TableRow>}</Fragment>)}
          {!visible.length && <TableRow><TableCell colSpan={11} className="empty-state">لا توجد عمليات مطابقة للفلاتر.</TableCell></TableRow>}
        </TableBody>
      </Table></div>
      <div className="returns-waste-pagination"><span>عرض {filtered.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, filtered.length)} من {filtered.length} عملية</span><div><Button disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>‹</Button><strong>{page} / {pageCount}</strong><Button disabled={page >= pageCount} onClick={() => setPage((value) => value + 1)}>›</Button></div></div>
    </section>

    <Dialog open={dialogOpen} onClose={closeDialog} fullWidth maxWidth="md" className="returns-waste-entry-dialog"><form onSubmit={save}>
      <DialogTitle>{selected ? "تعديل العملية" : "إضافة عملية مرتجع أو تالف"}</DialogTitle>
      <DialogContent className="returns-waste-form">
        <label>نوع العملية<select required value={form.type} onChange={(event) => updateForm("type", event.target.value)}><option value="RETURN">مرتجع — إضافة للمخزون</option><option value="WASTE">تالف — خصم من المخزون</option></select></label>
        {form.type === "RETURN" && <>
          <label>اسم العميل<input value={customerSearch} list="returns-waste-customer-options" placeholder="اكتب اسم العميل..." onChange={(event) => { const value = event.target.value; setCustomerSearch(value); const match = customers.find((customer) => customer.name.trim().toLocaleLowerCase("ar-EG") === value.trim().toLocaleLowerCase("ar-EG")); updateForm("customerId", match ? String(match.id) : ""); updateForm("customerName", value); updateForm("invoiceType", match?.category || ""); }} /><datalist id="returns-waste-customer-options">{customers.map((customer) => <option key={customer.id} value={customer.name} />)}</datalist></label>
          <label>اسم الصنف<input required value={productSearch} list="returns-waste-product-options" placeholder="اكتب اسم الصنف أو كوده" onChange={(event) => { const value = event.target.value; setProductSearch(value); const match = products.find((product) => product.name.trim().toLocaleLowerCase("ar-EG") === value.trim().toLocaleLowerCase("ar-EG") || String(product.code || "").trim().toLocaleLowerCase("ar-EG") === value.trim().toLocaleLowerCase("ar-EG")); updateForm("productId", match ? String(match.id) : ""); }} /><datalist id="returns-waste-product-options">{products.map((product) => <option key={product.id} value={product.name}>{product.code || ""}</option>)}</datalist></label>
          <p className="returns-waste-retail-hint">المرتجع هيتسجل كمستند فاتورة أحمر. السعر بيتحدد تلقائيًا من سعر العميل أو سعر القطاعي، ورقم المستند بيتولد عند الحفظ.</p>
          {selectedCustomer && <div className="returns-waste-balance-preview"><span>رصيد العميل الحالي</span><strong>{money(selectedCustomer.balance)}</strong><span>الرصيد بعد خصم قيمة المرتجع التقديرية</span><b>{money(Math.max(0, Number(selectedCustomer.balance || 0) - estimatedTotal))}</b></div>}
        </>}
        {form.type === "WASTE" && <>
          <label>العميل المرتبط بالمرتجع (اختياري)<input value={customerSearch} list="returns-waste-customer-options" placeholder="اكتب اسم العميل..." onChange={(event) => { const value = event.target.value; setCustomerSearch(value); const match = customers.find((customer) => customer.name.trim().toLocaleLowerCase("ar-EG") === value.trim().toLocaleLowerCase("ar-EG")); updateForm("customerId", match ? String(match.id) : ""); updateForm("customerName", value); }} /><datalist id="returns-waste-customer-options">{customers.map((customer) => <option key={customer.id} value={customer.name} />)}</datalist></label>
          <label>اسم الصنف<input required value={productSearch} list="returns-waste-product-options" placeholder="اكتب اسم الصنف أو كوده" onChange={(event) => { const value = event.target.value; setProductSearch(value); const match = products.find((product) => product.name.trim().toLocaleLowerCase("ar-EG") === value.trim().toLocaleLowerCase("ar-EG") || String(product.code || "").trim().toLocaleLowerCase("ar-EG") === value.trim().toLocaleLowerCase("ar-EG")); updateForm("productId", match ? String(match.id) : ""); }} /><datalist id="returns-waste-product-options">{products.map((product) => <option key={product.id} value={product.name}>{product.code || ""}</option>)}</datalist></label>
        </>}
        <label>المخزن المستلم<select required value={form.warehouseId} onChange={(event) => updateForm("warehouseId", event.target.value)}><option value="">اختر المخزن</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></label>
        <label>الكمية<input required type="number" min="1" step="1" value={form.quantity} onChange={(event) => updateForm("quantity", event.target.value)} /></label>
        {(form.type !== "WASTE" || selected) && <label>تاريخ تسجيل العملية<input required type="date" value={form.operationDate} onChange={(event) => updateForm("operationDate", event.target.value)} /></label>}
        {form.type === "WASTE" && selected && <label>رقم المرجع<input maxLength="120" value={form.referenceNumber} onChange={(event) => updateForm("referenceNumber", event.target.value)} placeholder="اختياري" /></label>}
        <div className={`returns-waste-cost-preview ${form.type === "RETURN" ? "return-value" : ""}`}><span>{form.type === "RETURN" ? "سعر المرتجع يتحسب من قائمة العميل عند الحفظ" : "قيمة الخسارة بسعر التكلفة"}</span><strong>{form.type === "RETURN" ? "تلقائي" : money(estimatedTotal)}</strong></div>
        <div className="returns-waste-form-notes"><NoteField label="ملاحظات العملية" rows={2} value={form.notes} onChange={(event) => updateForm("notes", event.target.value)} /></div>
      </DialogContent>
      <DialogActions><Button onClick={closeDialog} disabled={busy}>إلغاء</Button><Button type="submit" variant="contained" disabled={busy}>{busy ? "جارٍ الحفظ..." : selected ? "حفظ التعديلات" : "إضافة العملية"}</Button></DialogActions>
    </form></Dialog>

    <Dialog open={Boolean(details)} onClose={() => setDetails(null)} fullWidth maxWidth="sm"><DialogTitle>تفاصيل العملية</DialogTitle><DialogContent className="returns-waste-detail">
      {details && <><div><span>رقم العملية</span><b>{details.operationNumber}</b></div><div><span>النوع</span><b>{typeLabel(details.type)}</b></div><div><span>الصنف</span><b>{details.productName}</b></div><div><span>المخزن</span><b>{details.warehouseName}</b></div><div><span>الكمية</span><b>{details.quantity} {details.unit}</b></div><div><span>القيمة</span><b>{money(details.totalValue)}</b></div><div><span>التاريخ</span><b>{details.operationDate}</b></div><div><span>المرجع</span><b>{details.referenceNumber || "—"}</b></div><div className="wide"><span>الملاحظات</span><b>{details.notes || "—"}</b></div></>}
    </DialogContent><DialogActions><Button onClick={() => setDetails(null)}>إغلاق</Button><Button onClick={() => printOperation(details)} startIcon={<Printer size={17} />}>طباعة</Button></DialogActions></Dialog>
  </div>;
}
