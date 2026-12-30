import useInvoiceProductSearch from "./useInvoiceProductSearch.js";
import { MuiInput, MuiSelect } from "./MuiControls.jsx";
import NoteField from "./NoteField.jsx";
import { Button, Table, TableBody, TableCell, TableHead, TableRow } from "@mui/material";

import { Fragment, useEffect, useMemo, useState } from "react";
import { api } from "../api/baba.js";
import {
  Search,
  ArrowRight,
  Plus,
  Trash2,
  ShoppingCart,
  Banknote,
  Receipt,
  CheckCircle2,
  X,
} from "lucide-react";

const money = (value) =>
  `${Number(value || 0).toLocaleString("en-US")} ج.م`;

const normalizeSearch = (value = "") => String(value)
  .normalize("NFKC")
  .toLocaleLowerCase("ar-EG")
  .replace(/[\u064B-\u065F\u0670]/g, "")
  .replace(/[أإآ]/g, "ا")
  .replace(/ى/g, "ي")
  .trim();

const paymentMethods = [
  "نقدي",
  "فودافون كاش",
  "إنستا باي",
  "تحويل بنكي",
  "البريد المصري",
];
const existingCart = (invoice) => invoice?.items?.map((item) => ({
  id: `${item.warehouseId}:${item.productId}`, itemId: item.id, productId: item.productId,
  warehouseId: item.warehouseId, warehouseName: item.warehouseName || "",
  name: item.productName || item.name, price: Number(item.unitPrice || item.price || 0),
  catalogPrice: Number(item.unitPrice || item.price || 0), quantity: Number(item.quantity),
  stock: Number.MAX_SAFE_INTEGER, discount: Number(item.discount || 0), notes: item.notes || "",
})) || [];

export default function RetailSales({
  products = [],
  warehouses = [],
  customers = [],
  onCompleteSale,
  onBack,
  initialInvoice,
}) {
  const [direction, setDirection] = useState(initialInvoice?.direction || "SALE");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState(() => existingCart(initialInvoice));
  const [openNoteId, setOpenNoteId] = useState(null);
  const [discount, setDiscount] = useState(String(initialInvoice?.discount ?? 0));
  const [payments, setPayments] = useState([
    { method: "نقدي", amount: "" },
  ]);
  const [saving, setSaving] = useState(false);
const [customer, setCustomer] = useState(initialInvoice?.customerName || (initialInvoice ? "عميل قطاعي" : ""));
const [phone, setPhone] = useState("");
const [purchaseCustomerName, setPurchaseCustomerName] = useState("");
const [purchaseCustomerId, setPurchaseCustomerId] = useState("");
  const [saleNotes, setSaleNotes] = useState(initialInvoice?.notes || "");
  useEffect(() => {
    if (!initialInvoice || direction !== "SALE") return;
    let active = true;
    const ids = [...new Set(initialInvoice.items.map((item) => item.warehouseId).filter(Boolean))];
    Promise.all(ids.map((id) => api.warehouses.stocks(id))).then((groups) => {
      if (!active) return;
      const stocks = groups.flat();
      setCart((current) => current.map((row) => {
        const stock = stocks.find((item) => item.warehouseId === row.warehouseId && item.productId === row.productId);
        return stock ? { ...row, warehouseName: stock.warehouseName,
          stock: Number(stock.quantity) + row.quantity } : row;
      }));
    }).catch(() => {});
    return () => { active = false; };
  }, [initialInvoice, direction]);
  const matchedPurchaseCustomer = customers.find(
    (row) => String(row.id) === String(purchaseCustomerId),
  );
  const remoteProducts = useInvoiceProductSearch({ keyword: search, invoiceType: "SMALL_WHOLESALE", direction, customerId: direction === "PURCHASE" ? purchaseCustomerId : null });
  const availableProducts = useMemo(() => remoteProducts.items.map(option => ({ ...option, name: option.productName, price: Number(option.unitPrice), retailPrice: Number(option.unitPrice), purchaseUnitPrice: Number(option.unitPrice), quantity: direction === "PURCHASE" ? 2147483647 : Number(option.quantity) })), [remoteProducts.items, direction]);
  const subtotal = cart.reduce(
    (sum, item) => sum + item.price * item.quantity - Number(item.discount || 0),
    0,
  );

  const discountAmount = Math.min(
    subtotal,
    Math.max(0, Number(discount) || 0),
  );

  const total = Math.max(0, subtotal - discountAmount);

  const paid = initialInvoice ? Number(initialInvoice.paid || 0) : payments.reduce(
    (sum, payment) =>
      sum + Math.max(0, Number(payment.amount) || 0),
    0,
  );

  const remaining = Math.max(0, total - paid);
  const overpaid = Math.max(0, paid - total);

  const addProduct = (product) => {
    const price = Number(direction === "PURCHASE"
      ? product.purchaseUnitPrice ?? 0
      : product.retailPrice ?? product.price ?? 0);
    const stock = Number(product.quantity || 0);
    setCart((previous) => {
      const existing = previous.find((item) => item.productId === product.productId && item.warehouseId === product.warehouseId);
      if (existing) {
        if (direction === "SALE" && existing.quantity >= stock) {
          alert("الكمية المطلوبة غير متاحة في المخزون.");
          return previous;
        }
        return previous.map((item) => item.productId === product.productId && item.warehouseId === product.warehouseId
          ? { ...item, quantity: item.quantity + 1 }
          : item);
      }
      return [...previous, {
        id: product.id,
        productId: product.productId,
        warehouseId: product.warehouseId,
        warehouseName: product.warehouseName,
        name: product.name,
        price,
        catalogPrice: price,
        quantity: 1,
        stock,
      }];
    });
  };
  const updateQuantity = (id, value) => {
    const quantity = Number(value);
    const item = cart.find((row) => row.id === id);

    if (!item) return;

    if (!Number.isFinite(quantity) || quantity <= 0) {
      return;
    }

    if (direction === "SALE" && quantity > item.stock) {
      alert("الكمية أكبر من المتاح في المخزون.");
      return;
    }

    setCart((previous) =>
      previous.map((row) =>
        row.id === id ? { ...row, quantity } : row,
      ),
    );
  };

  const updatePayment = (index, field, value) => {
    setPayments((previous) =>
      previous.map((payment, i) =>
        i === index
          ? { ...payment, [field]: value }
          : payment,
      ),
    );
  };

  const addPayment = () => {
    setPayments((previous) => [
      ...previous,
      { method: "فودافون كاش", amount: "" },
    ]);
  };

  const removePayment = (index) => {
    setPayments((previous) =>
      previous.filter((_, i) => i !== index),
    );
  };

  const completeSale = async () => {
    if (!cart.length) {
      alert("أضف صنفًا واحدًا على الأقل.");
      return;
    }

    if (direction === "PURCHASE" && !purchaseCustomerId) {
      alert("اكتب واختر العميل الذي تشتري منه أولًا.");
      return;
    }

    if (discountAmount > subtotal) {
      alert("الخصم لا يمكن أن يتجاوز إجمالي الأصناف.");
      return;
    }

    if (direction === "SALE" && !initialInvoice && overpaid > 0) {
      alert("المبلغ المدفوع أكبر من صافي الفاتورة.");
      return;
    }

    if (direction === "SALE" && !initialInvoice && paid < total) {
      alert("المبلغ المدفوع أكبر من صافي الفاتورة.");
      return;
    }

    if (typeof onCompleteSale !== "function") {
      alert(
        "الواجهة جاهزة، لكن لازم توصيل دالة حفظ البيع بالمشروع.",
      );
      return;
    }

    const sale = {
      id: Date.now(),
      date: new Date().toISOString().slice(0, 10),
      type: direction === "PURCHASE" ? "شراء" : "قطاعي",
      direction,
      purchaseCustomerId: direction === "PURCHASE" ? Number(purchaseCustomerId) : null,
      purchaseCustomerName: direction === "PURCHASE" ? matchedPurchaseCustomer?.name : null,
      customer, phone, notes: saleNotes.trim() || null,
      items: cart.map((item, index) => ({
        ...(item.itemId ? { id: item.itemId } : {}),
        productId: item.productId,
        warehouseId: item.warehouseId,
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        catalogPrice: item.catalogPrice ?? item.price,
        discount: Number(item.discount || 0),
        notes: item.notes?.trim() || null,
        total: item.price * item.quantity,
      })),
      subtotal,
      discount: discountAmount,
      total,
      payments: direction === "PURCHASE" ? [] : payments
        .filter((payment) => Number(payment.amount) > 0)
        .map((payment) => ({
          method: payment.method,
          amount: Number(payment.amount),
        })),
      paid,
      remaining: total - paid,
    };

    try {
      setSaving(true);

      await onCompleteSale(sale);

      setCart([]);
      setOpenNoteId(null);
      setDiscount("0");
      setPayments([{ method: "نقدي", amount: "" }]);
      setSaleNotes("");

      alert(initialInvoice ? "تم حفظ تعديل الفاتورة." : direction === "PURCHASE" ? "تم تسجيل فاتورة الشراء وإضافة الكميات للمخزون." : "تم تسجيل البيع بنجاح.");
    } catch (error) {
      console.error(error);
      alert(error.message || (initialInvoice ? "تعذر حفظ تعديل الفاتورة." : direction === "PURCHASE" ? "حصل خطأ أثناء تسجيل الشراء." : "حصل خطأ أثناء تسجيل البيع."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-stack retail-sales-page" dir="rtl"><Button type="button" className="back-button invoice-create-back" onClick={onBack}><ArrowRight size={20} /> الرجوع للفواتير</Button>
      <div className="page-heading retail-sales-heading">
        <div>
          <p className="eyebrow">{direction === "PURCHASE" ? "المشتريات" : "المبيعات"}</p>
          <h1>{initialInvoice ? `تعديل الفاتورة ${initialInvoice.invoiceNumber}` : direction === "PURCHASE" ? "فاتورة شراء" : "إنشاء فاتورة قطاعي جديدة"}</h1>
          <p className="muted">
            {direction === "PURCHASE" ? "إضافة الأصناف للمخزون بسعر الشراء المسجل." : "بيع سريع للعملاء داخل المحل."}
          </p>
        </div>

        <div className="row-actions retail-sales-cart-count">
          <ShoppingCart size={24} />
          <strong>{cart.length} أصناف</strong>
        </div>
      </div>

      {initialInvoice && <p className="muted">اسم العميل ورقم هاتفه غير محفوظين في فواتير القطاعي القديمة؛ تعديل الدفعات من صفحة المعاملات.</p>}

      <section className="panel form-grid invoice-editor-info"><label className="retail-direction-field">
        اتجاه الفاتورة
        <MuiSelect value={direction} disabled={Boolean(initialInvoice)} onChange={(event) => {
          setDirection(event.target.value);
          setCart([]);
          setOpenNoteId(null);
          setSearch("");
          setDiscount("0");
        }}>
          <option value="SALE">بيع — خصم من المخزون</option>
          <option value="PURCHASE">شراء — إضافة للمخزون</option>
        </MuiSelect>
      </label>{direction === "PURCHASE" && <label className="retail-purchase-customer-field">
        العميل الذي تشتري منه
        <MuiInput
          value={purchaseCustomerName}
          list="retail-purchase-customers"
          placeholder="اكتب اسم الشخص الذي تشتري منه"
          onChange={(event) => {
            const value = event.target.value;
            const match = customers.find((row) => normalizeSearch(row.name) === normalizeSearch(value));
            setPurchaseCustomerName(value);
            setPurchaseCustomerId(match ? String(match.id) : "");
            setCart([]);
            setSearch("");
          }}
          aria-label="العميل الذي تشتري منه"
        />
        <datalist id="retail-purchase-customers">
          {customers.map((row) => <option key={row.id} value={row.name} />)}
        </datalist>
      </label>}{direction === "SALE" && <><div className="retail-form-field">
  <label htmlFor="customerName">اسم العميل</label>
  <MuiInput
    id="customerName"
    type="text"
    name="customer"
    placeholder="اكتب اسم العميل"
    value={customer}
    onChange={(e) => setCustomer(e.target.value)}
    disabled={Boolean(initialInvoice)}
    required
  />
</div><div className="retail-form-field">
  <label htmlFor="customerPhone">رقم تليفون العميل</label>
  <MuiInput
    id="customerPhone"
    type="tel"
    name="phone"
    placeholder={initialInvoice ? "غير مسجل" : "مثال: 01012345678"}
    value={phone}
    onChange={(e) => setPhone(e.target.value)}
    disabled={Boolean(initialInvoice)}
    dir="ltr"
    autoComplete="tel"
  />
</div></>}<div className="invoice-editor-static-field"><span>تاريخ الفاتورة</span><strong>{initialInvoice?.date || new Date().toLocaleDateString("ar-EG")}</strong></div></section>

      <div className="retail-sales-grid invoice-editor-workspace">
        {/* اختيار الأصناف */}
        <section className="panel retail-products-panel invoice-editor-products">
          <div className="panel-heading retail-sales-panel-heading">
            <div>
              <h2>
                <Search size={20} />
                اختيار الأصناف
              </h2>
              <p className="muted">
                {direction === "PURCHASE"
                  ? "تظهر أصناف المخزن، ويُستخدم السعر الخاص بالشخص إن وُجد وإلا سعر الشراء المسجل."
                  : "اكتب اسم الصنف أو الكود للبحث فورًا وإضافته إلى الفاتورة."}
              </p>
            </div>
          </div>

          <label className="local-search retail-products-search">
            <Search size={19} />

            <MuiInput
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="اكتب اسم الصنف أو الكود للبحث فورًا..."
              aria-label="البحث عن صنف بالاسم أو الكود"
            />
            {search && <Button type="button" className="small-icon" title="مسح البحث" aria-label="مسح البحث" onClick={() => setSearch("")}><X size={17} /></Button>}
          </label>

          <div className="table-scroll invoice-editor-results-scroll"><Table className="invoice-editor-results-table"><TableHead><TableRow><TableCell>الصنف</TableCell><TableCell>المخزن</TableCell><TableCell>المتاح</TableCell><TableCell>السعر</TableCell></TableRow></TableHead><TableBody>
            {availableProducts.map((product) => {
              const price = Number(
                product.retailPrice ??
                  product.retail_price ??
                  product.sectorPrice ??
                  product.price ??
                  0,
              );

              const stock = Number(
                product.quantity ?? product.stock ?? 0,
              );

              const available = direction === "PURCHASE" || stock > 0;
              return (
                <TableRow key={product.id} className="invoice-product-choice" tabIndex={available ? 0 : -1}
                  aria-disabled={!available} title={available ? "اضغط لإضافة الصنف للفاتورة" : "الصنف غير متاح"}
                  onClick={() => { if (available) addProduct(product); }}
                  onKeyDown={(event) => { if (available && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); addProduct(product); } }}>
                  <TableCell><strong>{product.name}</strong></TableCell><TableCell>{product.warehouseName || "—"}</TableCell>
                  <TableCell>{direction === "SALE" ? stock : "—"}</TableCell>
                  <TableCell>{money(direction === "PURCHASE" ? product.purchaseUnitPrice : price)}</TableCell>
                </TableRow>
              );
            })}

            {!availableProducts.length && (
              <TableRow><TableCell colSpan={4}><div className="empty-state retail-products-empty">
                <PackageEmpty />
                لا توجد أصناف مطابقة للبحث.
              </div></TableCell></TableRow>
            )}
          </TableBody></Table></div>
        {remoteProducts.error && <p className="notice" role="alert">{remoteProducts.error}</p>}{remoteProducts.loading && <p className="invoice-search-status" role="status">جارٍ تحميل الأصناف…</p>}{remoteProducts.hasMore && <Button type="button" onClick={remoteProducts.loadMore} disabled={remoteProducts.loading}>عرض المزيد من الأصناف</Button>}</section>

        {/* سلة البيع والحسابات */}
        <section className="panel retail-invoice-panel invoice-editor-cart">
          <div className="panel-heading retail-sales-panel-heading">
            <div>
              <h2>
                <Receipt size={20} />
                {direction === "PURCHASE" ? "فاتورة الشراء" : "فاتورة البيع"}
              </h2>
              <p className="muted">
                راجع الكميات والأسعار، واضغط على صف الصنف لعرض ملاحظته.
              </p>
            </div>
          </div>

          <div className="table-scroll retail-cart-table-scroll">
            <Table className="retail-cart-table">
              <TableHead><TableRow><TableCell>م</TableCell><TableCell>الصنف</TableCell><TableCell>المخزن</TableCell><TableCell>الكمية</TableCell><TableCell>سعر الوحدة</TableCell><TableCell>الإجمالي</TableCell><TableCell></TableCell></TableRow></TableHead>

              <TableBody>
                {cart.map((item, index) => (
                  <Fragment key={item.id}><TableRow className="invoice-cart-item-row" tabIndex={0}
                    aria-expanded={openNoteId === item.id} title="اضغط لعرض أو تعديل ملاحظة الصنف"
                    onClick={() => setOpenNoteId((current) => current === item.id ? null : item.id)}
                    onKeyDown={(event) => {
                      if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                        event.preventDefault();
                        setOpenNoteId((current) => current === item.id ? null : item.id);
                      }
                    }}><TableCell>{index + 1}</TableCell><TableCell>
                      <strong>{item.name}</strong>
                      {item.notes && <small className="invoice-item-note-indicator">ملاحظة محفوظة</small>}
                    </TableCell><TableCell>{item.warehouseName || "—"}</TableCell><TableCell>
                      <MuiInput
                        className="retail-quantity-input"
                        type="number"
                        min="0.001"
                        step="any"
                        max={item.stock}
                        value={item.quantity}
                        onClick={(event) => event.stopPropagation()}
                        onChange={(event) =>
                          updateQuantity(
                            item.id,
                            event.target.value,
                          )
                        }
                        aria-label={`كمية ${item.name}`}
                      />
                    </TableCell><TableCell>
                      <strong className="retail-fixed-unit-price" aria-label={`سعر الوحدة ${item.name}`}>
                        {money(item.price)}
                      </strong>
                    </TableCell><TableCell>
                      <strong>
                        {money(item.price * item.quantity)}
                      </strong>
                    </TableCell><TableCell>
                      <Button
                        type="button"
                        className="small-icon danger-icon"
                        aria-label={`حذف ${item.name}`}
                        title="حذف الصنف"
                        onClick={(event) => {
                          event.stopPropagation();
                          setCart((previous) => previous.filter((row) => row.id !== item.id));
                          setOpenNoteId((current) => current === item.id ? null : current);
                        }}
                      >
                        <Trash2 size={18} />
                      </Button>
                    </TableCell></TableRow>{openNoteId === item.id && <TableRow className="note-table-row"><TableCell colSpan={7}><NoteField compact label={`ملاحظة الصنف: ${item.name}`} value={item.notes} onChange={(event) => setCart((rows) => rows.map((row) => row.id === item.id ? { ...row, notes: event.target.value } : row))} /></TableCell></TableRow>}</Fragment>
                ))}

                {!cart.length && (
                  <TableRow>
                    <TableCell colSpan={7}>
                      <div className="empty-state">
                        أضف الأصناف لبدء {direction === "PURCHASE" ? "الشراء" : "البيع"}.
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {/* الإجمالي والخصم */}
          <div className="invoice-create-notes-card invoice-editor-notes"><NoteField label="ملاحظات الفاتورة" value={saleNotes} onChange={(event) => setSaleNotes(event.target.value)} rows={2} /></div><div className="retail-calculations invoice-editor-summary">
            <div className="retail-calculation-row">
              <span>إجمالي الأصناف</span>
              <strong>{money(subtotal)}</strong>
            </div>

            <label className="retail-discount-field">
              الخصم (جنيه)

              <MuiInput
                type="number"
                min="0"
                max={subtotal}
                step="0.01"
                value={discount}
                onChange={(event) =>
                  setDiscount(event.target.value)
                }
                placeholder="اكتب قيمة الخصم المتفق عليها"
              />
            </label>

            <div className="retail-calculation-row retail-discount-row">
              <span>قيمة الخصم</span>
              <strong>{money(discountAmount)}</strong>
            </div>

            <div className="retail-net-total">
              <strong>صافي الفاتورة</strong>
              <strong>{money(total)}</strong>
            </div>
          </div>



          {/* تقسيم الدفع */}
          {initialInvoice && <div className="panel retail-payment-summary">المدفوع: {money(paid)} — تعديل الدفعات من صفحة المعاملات.</div>}
          <div className="retail-payments-section">
            {direction === "SALE" && !initialInvoice && <>
            <div className="retail-payments-heading">
              <Banknote size={21} />
              <h3>طرق الدفع</h3>
            </div>

            <div className="retail-payments-list">
              {payments.map((payment, index) => (
                <div
                  className="retail-payment-row"
                  key={index}
                >
                  <MuiSelect
                    value={payment.method}
                    onChange={(event) =>
                      updatePayment(
                        index,
                        "method",
                        event.target.value,
                      )
                    }
                    aria-label="طريقة الدفع"
                  >
                    {paymentMethods.map((method) => (
                      <option key={method} value={method}>
                        {method}
                      </option>
                    ))}
                  </MuiSelect>

                  <MuiInput
                    type="number"
                    min="0"
                    step="0.01"
                    value={payment.amount}
                    placeholder="المبلغ"
                    onChange={(event) =>
                      updatePayment(
                        index,
                        "amount",
                        event.target.value,
                      )
                    }
                    aria-label="مبلغ الدفع"
                  />

                  <Button
                    type="button"
                    className="small-icon danger-icon"
                    disabled={payments.length === 1}
                    onClick={() => removePayment(index)}
                    aria-label="حذف طريقة الدفع"
                    title="حذف طريقة الدفع"
                  >
                    <Trash2 size={17} />
                  </Button>
                </div>
              ))}

              <Button
                type="button"
                className="btn-secondary retail-add-payment"
                onClick={addPayment}
              >
                <Plus size={18} />
                إضافة طريقة دفع
              </Button>
            </div>

            <div className="retail-payment-summary">
              <div className="retail-calculation-row">
                <span>إجمالي المدفوع</span>
                <strong>{money(paid)}</strong>
              </div>

              <div
                className={`retail-calculation-row ${
                  remaining > 0
                    ? "retail-remaining"
                    : "retail-paid-in-full"
                }`}
              >
                <span>المتبقي</span>
                <strong>{money(remaining)}</strong>
              </div>





              {overpaid > 0 && (
                <p className="retail-overpaid-warning">
                  المبلغ المدفوع أكبر من قيمة الفاتورة.
                </p>
              )}
            </div>
            </>}


            </div>
        </section>
      </div><div className="form-actions invoice-create-actions invoice-editor-actions"><Button
                type="button"
                className="btn-primary retail-confirm-sale"
                disabled={
                  saving ||
                  !cart.length ||
                  (direction === "SALE" && !initialInvoice && (paid !== total || overpaid > 0))
                }
                onClick={completeSale}
              >
                <CheckCircle2 size={20} />
                {saving ? "جارٍ الحفظ..." : initialInvoice ? "حفظ التعديلات" : direction === "PURCHASE" ? "تأكيد الشراء" : "تأكيد البيع"}
              </Button><Button type="button" className="btn-secondary" onClick={onBack}>إلغاء</Button></div>
    </div>
  );
}

function PackageEmpty() {
  return <ShoppingCart size={22} />;
}





