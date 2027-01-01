import useInvoiceProductSearch from "./useInvoiceProductSearch.jsx";
import { MuiInput, MuiSelect } from "./MuiControls.jsx";
import NoteField from "./NoteField.jsx";
import { Button, Table, TableBody, TableCell, TableHead, TableRow } from "@mui/material";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Trash2, ArrowRight, Save, Search, X } from "lucide-react";
import { api } from "../api/baba.jsx";
import { overStockMessage } from "../stockCheck.jsx";

const money = (value) => `${Number(value || 0).toLocaleString("en-US", { maximumFractionDigits: 20 })} ج.م`;
const newRow = () => ({ key: `${Date.now()}-${Math.random()}`, keyword: "", options: [], stock: null, quantity: 1, notes: "" });
const invoiceRows = (invoice) => invoice?.items?.length ? invoice.items.map((item) => ({
  ...newRow(), itemId: item.id, quantity: Number(item.quantity), discount: Number(item.discount || 0), notes: item.notes || "",
  stock: { id: `${item.warehouseId}:${item.productId}`, productId: item.productId,
    warehouseId: item.warehouseId, productName: item.productName || item.name,
    warehouseName: item.warehouseName || "", unitPrice: Number(item.unitPrice || item.price || 0),
    quantity: Number.MAX_SAFE_INTEGER },
})) : [newRow()];

export default function InvoiceCreate({ customers = [], onCancel, onSave, initialCustomerId, initialInvoice, returnToCustomer = false }) {
  const [direction, setDirection] = useState(initialInvoice?.direction || "SALE");
  const [customerId, setCustomerId] = useState(String(initialInvoice?.customerId || initialCustomerId || ""));
  const [purchaseCustomerName, setPurchaseCustomerName] = useState(initialInvoice?.direction === "PURCHASE" ? initialInvoice.customerName || "" : "");
  const [purchaseCustomerId, setPurchaseCustomerId] = useState(initialInvoice?.direction === "PURCHASE" ? String(initialInvoice.customerId || "") : "");
  const [rows, setRows] = useState(() => invoiceRows(initialInvoice));
  const [openNoteKey, setOpenNoteKey] = useState(null);
  const [productKeyword, setProductKeyword] = useState("");
  const [productOptions, setProductOptions] = useState([]);
  const [invoiceDiscount, setInvoiceDiscount] = useState(String(initialInvoice?.discount ?? 0));
  const [notes, setNotes] = useState(initialInvoice?.notes || "");
  const [saving, setSaving] = useState(false);
  const [searchError, setSearchError] = useState("");
  const searchSequence = useRef(0);

  const eligibleCustomers = useMemo(
    () => customers.filter((customer) => ["BIG_WHOLESALE", "MEDIUM_WHOLESALE"].includes(customer.category)),
    [customers],
  );
  const selectedCustomer = customers.find((customer) => String(customer.id) === String(customerId));
  const selectedPurchaseCustomer = customers.find((customer) => String(customer.id) === String(purchaseCustomerId));
  const invoiceType = initialInvoice?.type || selectedCustomer?.category || "MEDIUM_WHOLESALE";
  const remoteProducts = useInvoiceProductSearch({ keyword: productKeyword, invoiceType, direction, customerId: direction === "PURCHASE" ? purchaseCustomerId : customerId });
  useEffect(() => {
    setProductOptions(remoteProducts.items.map(option => ({ ...option, quantity: direction === "PURCHASE" ? 2147483647 : option.quantity })));
    setSearchError(remoteProducts.error);
  }, [remoteProducts.items, remoteProducts.error, direction]);

  useEffect(() => {
    if (initialInvoice) return;
    if (eligibleCustomers.some((customer) => String(customer.id) === String(customerId))) return;
    const preferredCustomer = eligibleCustomers.find((customer) => String(customer.id) === String(initialCustomerId));
    setCustomerId(String(preferredCustomer?.id || eligibleCustomers[0]?.id || ""));
  }, [eligibleCustomers, customerId, initialCustomerId, initialInvoice]);

  useEffect(() => {
    if (!initialInvoice) return;
    let active = true;
    const ids = [...new Set(initialInvoice.items.map((item) => item.warehouseId).filter(Boolean))];
    Promise.all(ids.map((id) => api.warehouses.stocks(id))).then((groups) => {
      if (!active) return;
      const stocks = groups.flat();
      setRows((current) => current.map((row) => {
        const stock = stocks.find((item) => item.warehouseId === row.stock?.warehouseId && item.productId === row.stock?.productId);
        return stock ? { ...row, stock: { ...row.stock, warehouseName: stock.warehouseName,
          quantity: direction === "SALE" ? Number(stock.quantity) + Number(initialInvoice.items.find((item) => item.id === row.itemId)?.quantity || 0) : Number.MAX_SAFE_INTEGER } } : row;
      }));
    }).catch(() => {});
    return () => { active = false; };
  }, [initialInvoice, direction]);

  const updateRow = (key, values) => {
    setRows((previous) => previous.map((row) => row.key === key ? { ...row, ...values } : row));
  };

  const searchProducts = (keyword) => { searchSequence.current += 1; setProductKeyword(keyword); setProductOptions([]); setSearchError(""); };

  const addProduct = (stock) => {
    setRows((current) => {
      const existing = current.find((row) => row.stock?.warehouseId === stock.warehouseId && row.stock?.productId === stock.productId);
      if (existing) {
        return current.map((row) => row.key === existing.key ? { ...row, quantity: Number(row.quantity) + 1 } : row);
      }
      const filled = current.filter((row) => row.stock);
      return [...filled, { ...newRow(), keyword: stock.productName, stock, quantity: 1 }];
    });
  };

  const subtotal = rows.reduce((sum, row) => {
    if (!row.stock) return sum;
    return sum + Number(row.stock.unitPrice || 0) * Number(row.quantity || 0) - Number(row.discount || 0);
  }, 0);
  const discount = Number(invoiceDiscount || 0);
  const total = subtotal - discount;

  const save = async (event) => {
    event.preventDefault();
    if (direction === "SALE" && !customerId) return alert("اختار عميلًا من الفئة المحددة أولًا.");
    if (direction === "PURCHASE" && !purchaseCustomerId) return alert("اختار العميل الذي تشتري منه أولًا.");
    if (!rows.length || rows.some((row) => !row.stock)) return alert("اختار الصنف والمخزن لكل سطر.");
    if (direction === "SALE") {
      // Early over-stock check only (no other validation). When editing,
      // each original row's stored available already includes its own
      // original quantity, so rebuild it as current stock + every original
      // row of the same product/warehouse before grouping; a row added
      // during editing carries current stock, so add the original total
      // back. Rows whose available quantity is still unknown are skipped
      // and left for the backend to decide.
      const originalTotals = new Map();
      const originalByItemId = new Map();
      for (const item of initialInvoice?.items || []) {
        const key = `${item.warehouseId}:${item.productId}`;
        originalTotals.set(key, (originalTotals.get(key) || 0) + Number(item.quantity || 0));
        originalByItemId.set(item.id, Number(item.quantity || 0));
      }
      const overStock = overStockMessage(rows.map((row) => {
        const key = `${row.stock.warehouseId}:${row.stock.productId}`;
        const stored = Number(row.stock.quantity);
        const known = Number.isFinite(stored) && stored < Number.MAX_SAFE_INTEGER;
        const available = !known ? null
          : row.itemId && originalByItemId.has(row.itemId)
            ? stored - originalByItemId.get(row.itemId) + (originalTotals.get(key) || 0)
            : stored + (originalTotals.get(key) || 0);
        return { productId: row.stock.productId, warehouseId: row.stock.warehouseId,
          name: row.stock.productName, warehouseName: row.stock.warehouseName,
          quantity: row.quantity, available };
      }));
      if (overStock) return alert(overStock);
    }
    setSaving(true);
    try {
      await onSave({
        invoiceNumber: initialInvoice?.invoiceNumber || `${direction === "SALE" ? "INV" : "PUR"}-${Date.now()}`,
        ...(initialInvoice?.createdAt ? { createdAt: initialInvoice.createdAt } : {}),
        customerId: direction === "SALE" ? Number(customerId) : Number(purchaseCustomerId),
        type: direction === "SALE" ? invoiceType : (selectedPurchaseCustomer?.category || initialInvoice?.type),
        direction,
        discount: invoiceDiscount === "" ? null : discount,
        notes: initialInvoice ? notes.trim() : notes.trim() || null,
        items: rows.map((row) => ({
          ...(row.itemId ? { id: row.itemId } : {}),
          productId: row.stock.productId,
          warehouseId: row.stock.warehouseId,
          quantity: row.quantity === "" || row.quantity == null ? null : Number(row.quantity),
          discount: row.discount === "" || row.discount == null ? null : Number(row.discount),
          notes: row.notes.trim() || null,
        })),
      });
    } catch (error) {
      alert(error.message || "تعذر حفظ الفاتورة");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-stack invoice-create-page" dir="rtl">
      <Button type="button" className="back-button invoice-create-back" disabled={saving} onClick={onCancel}>
        <ArrowRight size={20} /> {returnToCustomer ? "الرجوع لصفحة العميل" : "الرجوع للفواتير"}
      </Button>
      <div className="page-heading invoice-create-heading">
        <div>
          <p className="eyebrow">المبيعات</p>
          <h1>{initialInvoice ? `تعديل الفاتورة ${initialInvoice.invoiceNumber}` : "إنشاء فاتورة جملة جديدة"}</h1>
          <p className="muted">اختار العميل، وسيُحدَّد نوع الفاتورة تلقائيًا من بياناته.</p>
        </div>
      </div>

      <form onSubmit={save} className="page-stack invoice-create-form">
        <section className="panel form-grid invoice-create-info invoice-editor-info">
          <label>
            اتجاه الفاتورة
            <MuiSelect value={direction} disabled={Boolean(initialInvoice)} onChange={(event) => {
              const nextDirection = event.target.value;
              searchSequence.current += 1;
              setDirection(nextDirection);
              setProductKeyword("");
              setProductOptions([]);
              setRows([newRow()]);
              setOpenNoteKey(null);
              setSearchError("");
            }}>
              <option value="SALE">بيع — خصم من المخزون</option>
              <option value="PURCHASE">شراء — إضافة للمخزون</option>
            </MuiSelect>
          </label>
          {direction === "SALE" && <>
          <label>
            العميل
            <MuiSelect value={customerId} disabled={Boolean(initialInvoice)} onChange={(event) => { searchSequence.current += 1; setCustomerId(event.target.value); setProductOptions([]); setProductKeyword(""); setRows((current) => current.map((row) => ({ ...row, stock: null, options: [] }))); }}>
              <option value="" disabled>اختر العميل</option>
              {initialInvoice && !eligibleCustomers.some((customer) => String(customer.id) === String(initialInvoice.customerId)) && <option value={initialInvoice.customerId}>{initialInvoice.customerName}</option>}
              {eligibleCustomers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
            </MuiSelect>
          </label>
          {selectedCustomer && (
            <label>
              نوع الفاتورة (تلقائي من نوع العميل)
              <MuiInput value={selectedCustomer.category === "BIG_WHOLESALE" ? "جملة كبير" : "جملة متوسط"} disabled readOnly />
            </label>
          )}
          </>}
          {direction === "PURCHASE" && <label>
            العميل الذي تشتري منه
            <MuiInput
              value={purchaseCustomerName}
              disabled={Boolean(initialInvoice)}
              list="purchase-customers"
              placeholder="اكتب اسم العميل واختره"
              onChange={(event) => {
                const value = event.target.value;
                const match = customers.find((customer) => customer.name.trim().toLocaleLowerCase("ar-EG") === value.trim().toLocaleLowerCase("ar-EG"));
                searchSequence.current += 1;
                setPurchaseCustomerName(value);
                setPurchaseCustomerId(match ? String(match.id) : "");
                setProductKeyword("");
                setProductOptions([]);
                setRows([newRow()]);
                setSearchError("");
              }}
            />
            <datalist id="purchase-customers">
              {customers.map((customer) => <option key={customer.id} value={customer.name} />)}
            </datalist>
          </label>}
          <label>
            تاريخ الفاتورة
            <MuiInput type="date" className="invoice-create-input" value={new Date().toISOString().slice(0, 10)} disabled />
          </label>
        </section>

        <div className="invoice-create-workspace invoice-editor-workspace">
          <section className="panel invoice-create-products-panel invoice-editor-products">
            <div className="panel-heading"><div><h2>اختيار الأصناف</h2><p className="muted">ابحث عن الصنف واختر المخزن. {direction === "PURCHASE" ? "يُستخدم سعر الشخص المحدد إن وُجد، وإلا سعر الشراء المسجل للصنف." : "البيع يخصم الكمية من المخزون."}</p></div></div>
            <div className="invoice-create-search-wrap">
              <label className="invoice-create-search" htmlFor="invoice-product-search">
                <Search size={19} aria-hidden="true" />
                <MuiInput id="invoice-product-search" type="search" value={productKeyword} onChange={(event) => searchProducts(event.target.value)} placeholder="ابحث باسم الصنف أو الكود..." aria-label="البحث عن صنف بالاسم أو الكود" />
                {productKeyword && <Button type="button" className="invoice-create-search-clear" title="مسح البحث" aria-label="مسح البحث" onClick={() => searchProducts("")}><X size={17} /></Button>}
              </label>
              <span className="invoice-create-search-hint">اكتب للبحث عن الصنف والمخزن والسعر</span>
            </div>
            {searchError && <p className="notice" role="alert">{searchError}</p>}
            {<div className="table-scroll invoice-create-products-table-scroll">
                <Table className="invoice-create-products-table">
                  <TableHead><TableRow><TableCell>الصنف</TableCell><TableCell>المخزن</TableCell><TableCell>المتاح</TableCell><TableCell>السعر</TableCell></TableRow></TableHead>
                  <TableBody>{productOptions.map((option) => {
                    return <TableRow key={option.id} className="invoice-product-choice" tabIndex={0}
                      title="اضغط لإضافة الصنف للفاتورة"
                      onClick={() => addProduct(option)}
                      onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); addProduct(option); } }}>
                      <TableCell>{option.productName}</TableCell><TableCell>{option.warehouseName}</TableCell>
                      <TableCell>{direction === "PURCHASE" ? "—" : option.quantity}</TableCell><TableCell>{money(option.unitPrice)}</TableCell>
                    </TableRow>;
                  })}{productOptions.length === 0 && <TableRow><TableCell colSpan={4}><div className={`invoice-create-search-empty${productKeyword.trim() ? " has-query" : ""}`}>
                <span className="invoice-create-search-empty-icon"><Search size={21} /></span>
                <strong>{searchError ? "تعذر عرض الأصناف" : productKeyword.trim() ? "لا توجد نتائج مطابقة" : "ابدأ بالبحث عن صنف"}</strong>
                <span>{direction === "PURCHASE" && !purchaseCustomerId ? "اكتب واختر الشخص الذي تشتري منه أولًا." : productKeyword.trim() ? "جرّب اسمًا أو كودًا مختلفًا." : "اكتب اسم الصنف أو الكود، وستظهر هنا المخازن والكميات والأسعار."}</span>
              </div></TableCell></TableRow>}</TableBody>
                </Table>
              </div>}
          {remoteProducts.loading && <p className="invoice-search-status" role="status">جارٍ تحميل الأصناف…</p>}{remoteProducts.hasMore && <Button type="button" onClick={remoteProducts.loadMore} disabled={remoteProducts.loading}>عرض المزيد من الأصناف</Button>}</section>
          <section className="panel invoice-create-items-panel invoice-editor-cart">
            <div className="panel-heading"><div><h2>{direction === "PURCHASE" ? "فاتورة الشراء" : "فاتورة البيع"}</h2><p className="muted">الأصناف التي اخترتها. اضغط على صف الصنف لعرض ملاحظته.</p></div></div>
            <div className="table-scroll invoice-create-table-scroll">
              <Table className="invoice-create-table"><TableHead><TableRow><TableCell>م</TableCell><TableCell>الصنف</TableCell><TableCell>المخزن</TableCell><TableCell>الكمية</TableCell><TableCell>سعر الوحدة</TableCell><TableCell>الإجمالي</TableCell><TableCell></TableCell></TableRow></TableHead>
                <TableBody>{rows.filter((row) => row.stock).map((row, index) => (
                  <Fragment key={row.key}>
                    <TableRow className="invoice-cart-item-row" tabIndex={0} aria-expanded={openNoteKey === row.key}
                      title="اضغط لعرض أو تعديل ملاحظة الصنف"
                      onClick={() => setOpenNoteKey((current) => current === row.key ? null : row.key)}
                      onKeyDown={(event) => {
                        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                          event.preventDefault();
                          setOpenNoteKey((current) => current === row.key ? null : row.key);
                        }
                      }}>
                      <TableCell>{index + 1}</TableCell>
                      <TableCell><strong>{row.stock.productName}</strong>{row.notes && <small className="invoice-item-note-indicator">ملاحظة محفوظة</small>}</TableCell>
                      <TableCell>{row.stock.warehouseName}</TableCell>
                      <TableCell><MuiInput type="number" step="any" value={row.quantity}
                        onClick={(event) => event.stopPropagation()}
                        onChange={(event) => updateRow(row.key, { quantity: event.target.value })} /></TableCell>
                      <TableCell>{money(row.stock.unitPrice)}</TableCell>
                      <TableCell>{money(Number(row.stock.unitPrice || 0) * Number(row.quantity || 0))}</TableCell>
                      <TableCell><Button type="button" className="small-icon danger-icon" title="حذف الصنف"
                        onClick={(event) => {
                          event.stopPropagation();
                          setRows((current) => current.filter((item) => item.key !== row.key));
                          setOpenNoteKey((current) => current === row.key ? null : current);
                        }}><Trash2 size={18} /></Button></TableCell>
                    </TableRow>
                    {openNoteKey === row.key && <TableRow className="note-table-row"><TableCell colSpan={7}>
                      <NoteField compact label="ملاحظة الصنف" value={row.notes}
                        onChange={(event) => updateRow(row.key, { notes: event.target.value })} />
                    </TableCell></TableRow>}
                  </Fragment>
                ))}
                  {!rows.some((row) => row.stock) && <TableRow><TableCell colSpan={7} className="empty-state">أضف صنفًا من الجدول المجاور.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </div>
            <div className="invoice-create-notes-card invoice-editor-notes">
              <NoteField label="ملاحظات الفاتورة" value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} placeholder="اكتب أي تفاصيل أو تعليمات تخص الفاتورة..." />
              <span>تُحفظ الملاحظات مع الفاتورة وتظهر عند عرضها أو طباعتها.</span>
            </div>
            <p className="muted invoice-notes-save-hint">الملاحظة تُحفظ مع الفاتورة عند الضغط على زر الحفظ بالأسفل.</p>
            <div className="retail-calculations invoice-editor-summary"><div className="retail-calculation-row"><span>إجمالي الأصناف</span><strong>{money(subtotal)}</strong></div><label>الخصم <MuiInput type="number" step="any" value={invoiceDiscount} onChange={(event) => setInvoiceDiscount(event.target.value)} /></label><div className="retail-calculation-row retail-discount-row"><span>قيمة الخصم</span><strong>{money(Number(invoiceDiscount || 0))}</strong></div><div className="retail-net-total"><strong>صافي الفاتورة</strong><strong>{money(total)}</strong></div></div>
          </section>
        </div>
        <div className="form-actions invoice-create-actions invoice-editor-actions">
          <Button type="submit" className="btn-primary" disabled={saving}><Save size={20} />{saving ? "جاري الحفظ..." : initialInvoice ? "حفظ التعديلات" : "حفظ الفاتورة والملاحظات"}</Button>
          <Button type="button" className="btn-secondary" disabled={saving} onClick={onCancel}>إلغاء</Button>
        </div>
      </form>
    </div>
  );
}







