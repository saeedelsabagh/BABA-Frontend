import { MuiInput, MuiSelect } from "./MuiControls.jsx";
import NoteField from "./NoteField.jsx";
import { Button, Table, TableBody, TableCell, TableHead, TableRow } from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2, ArrowRight, Save, Search, X } from "lucide-react";
import { api } from "../api/baba.js";

const money = (value) => `${Number(value || 0).toLocaleString("en-US")} ج.م`;
const newRow = () => ({ key: `${Date.now()}-${Math.random()}`, keyword: "", options: [], stock: null, quantity: 1, notes: "" });

export default function InvoiceCreate({ customers = [], products = [], prices = [], warehouses = [], onCancel, onSave, initialCustomerId, returnToCustomer = false }) {
  const [direction, setDirection] = useState("SALE");
  const [customerId, setCustomerId] = useState(initialCustomerId ? String(initialCustomerId) : "");
  const [purchaseCustomerName, setPurchaseCustomerName] = useState("");
  const [purchaseCustomerId, setPurchaseCustomerId] = useState("");
  const [rows, setRows] = useState([newRow()]);
  const [productKeyword, setProductKeyword] = useState("");
  const [productOptions, setProductOptions] = useState([]);
  const [invoiceDiscount, setInvoiceDiscount] = useState("0");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [searchError, setSearchError] = useState("");
  const searchSequence = useRef(0);

  const eligibleCustomers = useMemo(
    () => customers.filter((customer) => ["BIG_WHOLESALE", "MEDIUM_WHOLESALE"].includes(customer.category)),
    [customers],
  );
  const fixedPriceCustomers = useMemo(
    () => customers.filter((customer) => customer.category === "BIG_WHOLESALE" && customer.hasFixedPrices),
    [customers],
  );
  const selectedCustomer = customers.find((customer) => String(customer.id) === String(customerId));
  const invoiceType = selectedCustomer?.category || "MEDIUM_WHOLESALE";

  useEffect(() => {
    if (eligibleCustomers.some((customer) => String(customer.id) === String(customerId))) return;
    const preferredCustomer = eligibleCustomers.find((customer) => String(customer.id) === String(initialCustomerId));
    setCustomerId(String(preferredCustomer?.id || eligibleCustomers[0]?.id || ""));
  }, [eligibleCustomers, customerId, initialCustomerId]);

  const updateRow = (key, values) => {
    setRows((previous) => previous.map((row) => row.key === key ? { ...row, ...values } : row));
  };

  const searchProducts = async (keyword) => {
    const sequence = ++searchSequence.current;
    setProductKeyword(keyword);
    setSearchError("");
    if (!keyword.trim()) { setProductOptions([]); return; }
    if (direction === "PURCHASE") {
      if (!purchaseCustomerId) {
        setProductOptions([]);
        setSearchError("اكتب اسم عميل الجملة الكبير واختره عشان تظهر أسعاره الثابتة.");
        return;
      }
      const term = keyword.trim().toLocaleLowerCase("ar-EG");
      const fixedPrices = prices.filter((price) => String(price.customerId) === String(purchaseCustomerId));
      const options = products.flatMap((product) => warehouses.map((warehouse) => {
        const stock = (warehouse.stockItems || []).find((item) => String(item.productId) === String(product.id));
        const fixedPrice = fixedPrices.find((price) => String(price.productId) === String(product.id));
        return {
          id: `purchase-${warehouse.id}-${product.id}`,
          productId: product.id,
          productName: product.name,
          code: product.code || "",
          warehouseId: warehouse.id,
          warehouseName: warehouse.name,
          quantity: Number(stock?.quantity || 0),
          unitPrice: fixedPrice ? Number(fixedPrice.price || 0) : null,
        };
      })).filter((option) => option.unitPrice !== null && `${option.productName} ${option.code}`.toLocaleLowerCase("ar-EG").includes(term));
      setProductOptions(options);
      return;
    }
    try {
      const options = await api.products.search({
        keyword: keyword.trim(),
        invoiceType,
        customerId: customerId || undefined,
      });
      if (sequence === searchSequence.current) setProductOptions(options);
    } catch (error) {
      if (sequence === searchSequence.current) {
        setProductOptions([]);
        setSearchError(error.message || "تعذر البحث عن الأصناف والأسعار.");
      }
    }
  };

  const addProduct = (stock) => {
    setRows((current) => {
      const existing = current.find((row) => row.stock?.id === stock.id);
      if (existing) {
        if (direction === "SALE" && Number(existing.quantity) >= Number(stock.quantity)) { alert("الكمية المطلوبة أكبر من المتاح في المخزن."); return current; }
        return current.map((row) => row.key === existing.key ? { ...row, quantity: Number(row.quantity) + 1 } : row);
      }
      const filled = current.filter((row) => row.stock);
      return [...filled, { ...newRow(), keyword: stock.productName, stock, quantity: 1 }];
    });
  };

  const subtotal = rows.reduce((sum, row) => {
    if (!row.stock) return sum;
    return sum + Number(row.stock.unitPrice || 0) * Number(row.quantity || 0);
  }, 0);
  const discount = Math.min(subtotal, Math.max(0, Number(invoiceDiscount) || 0));
  const total = Math.max(0, subtotal - discount);

  const save = async (event) => {
    event.preventDefault();
    if (direction === "SALE" && !customerId) return alert("اختار عميلًا من الفئة المحددة أولًا.");
    if (direction === "PURCHASE" && !purchaseCustomerId) return alert("اختار العميل الذي تشتري منه أولًا.");
    if (!rows.length || rows.some((row) => !row.stock)) return alert("اختار الصنف والمخزن لكل سطر.");
    if (rows.some((row) => !Number.isInteger(Number(row.quantity)) || Number(row.quantity) < 1)) return alert("الكمية لازم تكون عددًا صحيحًا لا يقل عن 1.");
    for (const row of rows) {
      if (direction === "PURCHASE") continue;
      const requestedQuantity = rows
        .filter((item) => item.stock.id === row.stock.id)
        .reduce((sum, item) => sum + Number(item.quantity), 0);
      if (requestedQuantity > row.stock.quantity) {
        return alert("الكمية المطلوبة أكبر من المتاح في أحد المخازن.");
      }
    }
    setSaving(true);
    try {
      await onSave({
        invoiceNumber: `${direction === "SALE" ? "INV" : "PUR"}-${Date.now()}`,
        customerId: direction === "SALE" ? Number(customerId) : Number(purchaseCustomerId),
        type: direction === "SALE" ? invoiceType : "BIG_WHOLESALE",
        direction,
        discount,
        notes: notes.trim() || null,
        items: rows.map((row) => ({
          productId: row.stock.productId,
          warehouseId: row.stock.warehouseId,
          quantity: Number(row.quantity),
          discount: 0,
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
      <Button type="button" className="back-button invoice-create-back" onClick={onCancel}>
        <ArrowRight size={20} /> {returnToCustomer ? "الرجوع لصفحة العميل" : "الرجوع للفواتير"}
      </Button>
      <div className="page-heading invoice-create-heading">
        <div>
          <p className="eyebrow">المبيعات</p>
          <h1>إنشاء فاتورة جديدة</h1>
          <p className="muted">اختار العميل، وسيُحدَّد نوع الفاتورة تلقائيًا من بياناته.</p>
        </div>
      </div>

      <form onSubmit={save} className="page-stack invoice-create-form">
        <section className="panel form-grid invoice-create-info">
          <label>
            اتجاه الفاتورة
            <MuiSelect value={direction} onChange={(event) => {
              const nextDirection = event.target.value;
              searchSequence.current += 1;
              setDirection(nextDirection);
              setProductKeyword("");
              setProductOptions([]);
              setRows([newRow()]);
              setSearchError("");
            }}>
              <option value="SALE">بيع — خصم من المخزون</option>
              <option value="PURCHASE">شراء — إضافة للمخزون</option>
            </MuiSelect>
          </label>
          {direction === "SALE" && <>
          <label>
            العميل
            <MuiSelect required value={customerId} onChange={(event) => { searchSequence.current += 1; setCustomerId(event.target.value); setProductOptions([]); setProductKeyword(""); setRows((current) => current.map((row) => ({ ...row, stock: null, options: [] }))); }}>
              <option value="" disabled>اختر العميل</option>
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
              list="purchase-fixed-price-customers"
              placeholder="اكتب اسم العميل واختره"
              onChange={(event) => {
                const value = event.target.value;
                const match = fixedPriceCustomers.find((customer) => customer.name.trim().toLocaleLowerCase("ar-EG") === value.trim().toLocaleLowerCase("ar-EG"));
                searchSequence.current += 1;
                setPurchaseCustomerName(value);
                setPurchaseCustomerId(match ? String(match.id) : "");
                setProductKeyword("");
                setProductOptions([]);
                setRows([newRow()]);
                setSearchError("");
              }}
              required
            />
            <datalist id="purchase-fixed-price-customers">
              {fixedPriceCustomers.map((customer) => <option key={customer.id} value={customer.name} />)}
            </datalist>
          </label>}
          <label>
            تاريخ الفاتورة
            <MuiInput type="date" className="invoice-create-input" value={new Date().toISOString().slice(0, 10)} disabled />
          </label>
        </section>

        <div className="invoice-create-workspace">
          <section className="panel invoice-create-products-panel">
            <div className="panel-heading"><div><h2>اختيار الأصناف</h2><p className="muted">ابحث عن الصنف واختر المخزن. {direction === "PURCHASE" ? `السعر الثابت المسجل لدى ${purchaseCustomerName || "العميل"} هو المستخدم.` : "البيع يخصم الكمية من المخزون."}</p></div></div>
            <div className="invoice-create-search-wrap">
              <label className="invoice-create-search" htmlFor="invoice-product-search">
                <Search size={19} aria-hidden="true" />
                <MuiInput id="invoice-product-search" type="search" value={productKeyword} onChange={(event) => searchProducts(event.target.value)} placeholder="ابحث باسم الصنف أو الكود..." aria-label="البحث عن صنف بالاسم أو الكود" />
                {productKeyword && <Button type="button" className="invoice-create-search-clear" title="مسح البحث" aria-label="مسح البحث" onClick={() => searchProducts("")}><X size={17} /></Button>}
              </label>
              <span className="invoice-create-search-hint">اكتب للبحث عن الصنف والمخزن والسعر</span>
            </div>
            {searchError && <p className="notice" role="alert">{searchError}</p>}
            {productOptions.length > 0 ? (
              <div className="table-scroll invoice-create-products-table-scroll">
                <Table className="invoice-create-products-table">
                  <TableHead><TableRow><TableCell>الصنف</TableCell><TableCell>المخزن</TableCell><TableCell>المتاح</TableCell><TableCell>السعر</TableCell><TableCell>إضافة</TableCell></TableRow></TableHead>
                  <TableBody>{productOptions.map((option) => <TableRow key={option.id}><TableCell>{option.productName}</TableCell><TableCell>{option.warehouseName}</TableCell><TableCell>{option.quantity}</TableCell><TableCell>{money(option.unitPrice)}</TableCell><TableCell><Button type="button" className="btn-primary" onClick={() => addProduct(option)}><Plus size={17} /> إضافة</Button></TableCell></TableRow>)}</TableBody>
                </Table>
              </div>
            ) : (
              <div className={`invoice-create-search-empty${productKeyword.trim() ? " has-query" : ""}`}>
                <span className="invoice-create-search-empty-icon"><Search size={21} /></span>
                <strong>{searchError ? "تعذر عرض الأصناف" : productKeyword.trim() ? "لا توجد نتائج مطابقة" : "ابدأ بالبحث عن صنف"}</strong>
                <span>{direction === "PURCHASE" && !purchaseCustomerId ? "اكتب واختر العميل أولًا لعرض الأصناف التي لها سعر ثابت عنده." : productKeyword.trim() ? "جرّب اسمًا أو كودًا مختلفًا." : "اكتب اسم الصنف أو الكود، وستظهر هنا المخازن والكميات والأسعار."}</span>
              </div>
            )}
          </section>
          <section className="panel invoice-create-items-panel">
            <div className="panel-heading"><div><h2>{direction === "PURCHASE" ? "فاتورة الشراء" : "فاتورة البيع"}</h2><p className="muted">الأصناف التي اخترتها.</p></div></div>
            <div className="table-scroll invoice-create-table-scroll">
              <Table className="invoice-create-table"><TableHead><TableRow><TableCell>م</TableCell><TableCell>الصنف</TableCell><TableCell>المخزن</TableCell><TableCell>الكمية</TableCell><TableCell>سعر الوحدة</TableCell><TableCell>الإجمالي</TableCell><TableCell></TableCell></TableRow></TableHead>
                <TableBody>{rows.filter((row) => row.stock).map((row, index) => <TableRow key={row.key}><TableCell>{index + 1}</TableCell><TableCell><strong>{row.stock.productName}</strong><NoteField compact label="ملاحظة الصنف" value={row.notes} onChange={(event) => updateRow(row.key, { notes: event.target.value })} /></TableCell><TableCell>{row.stock.warehouseName}</TableCell><TableCell><MuiInput type="number" min="1" max={row.stock.quantity} value={row.quantity} onChange={(event) => updateRow(row.key, { quantity: event.target.value })} /></TableCell><TableCell>{money(row.stock.unitPrice)}</TableCell><TableCell>{money(Number(row.stock.unitPrice || 0) * Number(row.quantity || 0))}</TableCell><TableCell><Button type="button" className="small-icon danger-icon" onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}><Trash2 size={18} /></Button></TableCell></TableRow>)}
                  {!rows.some((row) => row.stock) && <TableRow><TableCell colSpan={7} className="empty-state">أضف صنفًا من الجدول المجاور.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </div>
            <div className="invoice-create-notes-card">
              <NoteField label="ملاحظات الفاتورة" value={notes} onChange={(event) => setNotes(event.target.value)} rows={4} placeholder="اكتب أي تفاصيل أو تعليمات تخص الفاتورة..." />
              <span>تُحفظ الملاحظات مع الفاتورة وتظهر عند عرضها أو طباعتها.</span>
            </div>
            <p className="muted invoice-notes-save-hint">الملاحظة تُحفظ مع الفاتورة عند الضغط على زر الحفظ بالأسفل.</p>
            <div className="invoice-total invoice-create-total"><label>الخصم <MuiInput type="number" min="0" max={subtotal} step="0.01" value={invoiceDiscount} onChange={(event) => setInvoiceDiscount(event.target.value)} /></label><span>الإجمالي الكلي</span><strong>{money(total)}</strong></div>
          </section>
        </div>
        <div className="form-actions invoice-create-actions">
          <Button type="submit" className="btn-primary" disabled={saving}><Save size={20} />{saving ? "جاري الحفظ..." : "حفظ الفاتورة والملاحظات"}</Button>
          <Button type="button" className="btn-secondary" onClick={onCancel}>إلغاء</Button>
        </div>
      </form>
    </div>
  );
}







