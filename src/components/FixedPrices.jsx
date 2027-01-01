import FormDialog from "./FormDialog.jsx";
﻿import { MuiInput, MuiSelect } from "./MuiControls.jsx";
import { Button, Table, TableBody, TableCell, TableHead, TableRow } from "@mui/material";

import { useCallback, useMemo, useState } from "react";
import { api } from "../api/baba.jsx";
import InfiniteLoadMore, { useBackendInfiniteList } from "./InfiniteLoadMore.jsx";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  ArrowRight,
} from "lucide-react";

const money = (n) =>
  `${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 20 })} ج.م`;

export default function FixedPrices({
  customers = [],
  products = [],
  warehouses = [],
  prices = [],
  setPrices,
  selectedCustomer,

  onBack,
  onRefresh,
}) {
  const [search, setSearch] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [draftPrices, setDraftPrices] = useState({});
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savingProductId, setSavingProductId] = useState(null);
  const [removingPriceId, setRemovingPriceId] = useState(null);

  const [form, setForm] = useState({
    customer: selectedCustomer?.name || customers.find((customer) => customer.category === "BIG_WHOLESALE" && customer.hasFixedPrices)?.name || "",
    product: products[0]?.name || "",
    price: "",
  });

  const activeCustomer = selectedCustomer?.name;
  const bigCustomers = customers.filter((customer) => customer.category === "BIG_WHOLESALE");
  const eligibleCustomerNames = useMemo(
    () => new Set(bigCustomers.map((customer) => customer.name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [customers],
  );
  const selectedCustomerPrices = prices.filter((price) => price.customerId === selectedCustomer?.id);

  // وضع العميل المختار: صفوف الأصناف مع سعر العميل من الخادم.
  const fetchProductRows = useCallback((page, size) => !selectedCustomer
    ? Promise.resolve({ content: [], totalElements: 0, hasNext: false })
    : api.customerPrices.productRowsPage({ page, size, customerId: selectedCustomer.id, keyword: productSearch.trim() }),
  [selectedCustomer, productSearch]);
  const { items: productRowItems, totalCount: productRowsTotal, hasMore: productRowsHasMore,
    loading: productRowsLoading, error: productRowsError, loadMore: loadMoreProductRows, reload: reloadProductRows } =
    useBackendInfiniteList(fetchProductRows, `${selectedCustomer?.id || ""}|${productSearch}`);
  const productRows = useMemo(() => productRowItems.map((row) => {
    const productId = row.productId ?? row.id;
    const product = products.find((item) => String(item.id) === String(productId)) || {};
    return {
      ...product,
      id: productId,
      name: row.productName || row.name || product.name || "",
      wholesalePrice: row.wholesalePrice ?? product.wholesalePrice,
      retailPrice: row.retailPrice ?? product.retailPrice,
      customerPrice: row.customerPrice ?? null,
      customerPriceId: row.customerPriceId ?? row.priceId ?? null,
    };
  }), [productRowItems, products]);

  // وضع كل الأسعار من الخادم.
  const fetchAllPrices = useCallback((page, size) => selectedCustomer
    ? Promise.resolve({ content: [], totalElements: 0, hasNext: false })
    : api.customerPrices.page({ page, size, keyword: search.trim() }),
  [selectedCustomer, search]);
  const { items: allPriceItems, totalCount: allPricesTotal, hasMore: allPricesHasMore,
    loading: allPricesLoading, error: allPricesError, loadMore: loadMoreAllPrices, reload: reloadAllPrices } =
    useBackendInfiniteList(fetchAllPrices, `${selectedCustomer?.id || "all"}|${search}`);

  const saveProductPrice = async (product) => {
    if (!selectedCustomer) return;
    const existing = product.customerPriceId
      ? { id: product.customerPriceId, price: product.customerPrice }
      : selectedCustomerPrices.find((price) => price.productId === product.id);
    const value = draftPrices[product.id]
      ?? (product.customerPrice != null ? String(product.customerPrice) : existing ? String(existing.price) : "");
    const numericPrice = value === "" ? null : Number(value);
    const payload = { customerId: selectedCustomer.id, productId: product.id, price: numericPrice };
    setSavingProductId(product.id);
    try {
      const saved = existing
        ? await api.customerPrices.update(existing.id, payload)
        : await api.customerPrices.create(payload);
      const row = { ...saved, customer: saved.customerName, product: saved.productName };
      setPrices((previous) => existing
        ? previous.map((item) => item.id === existing.id ? row : item)
        : [...previous, row]);
      setDraftPrices((previous) => ({ ...previous, [product.id]: value }));
      await onRefresh?.();
      await reloadProductRows();
    } catch (error) {
      alert(error.message || "تعذر حفظ سعر الصنف للعميل");
    } finally {
      setSavingProductId(null);
    }
  };

  const filtered = useMemo(
    () => allPriceItems
      .map((price) => ({ ...price, customer: price.customerName || price.customer, product: price.productName || price.product }))
      .filter((price) => eligibleCustomerNames.has(price.customer)),
    [allPriceItems, eligibleCustomerNames],
  );

  const startEdit = (price) => {
    setEditing(price);

    setForm({
      customer: price.customer,
      product: price.product,
      price: String(price.price),
    });

    setShowForm(true);
  };

  const save = async (e) => {
    e.preventDefault();
    const customer = (selectedCustomer || bigCustomers.find((item) => item.name === form.customer));
    const product = products.find((item) => item.name === form.product.trim());
    const numericPrice = form.price === "" ? null : Number(form.price);
    if (!customer || !product) return;
    const payload = { customerId: customer.id, productId: product.id, price: numericPrice };
    setSaving(true);
    try {
      const saved = editing
        ? await api.customerPrices.update(editing.id, payload)
        : await api.customerPrices.create(payload);
      const row = { ...saved, customer: saved.customerName, product: saved.productName };
      setPrices((previous) => editing
        ? previous.map((item) => item.id === row.id ? row : item)
        : [...previous, row]);
      await onRefresh?.();
      await reloadAllPrices();
      setShowForm(false);
      setEditing(null);
      setForm({ customer: activeCustomer || bigCustomers[0]?.name || "", product: products[0]?.name || "", price: "" });
    } catch (error) {
      alert(error.message || "تعذر حفظ السعر. حاول مرة أخرى.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (price) => {
    if (!window.confirm(`حذف السعر المخصص للصنف ${price.product}؟`)) return;
    setRemovingPriceId(price.id);
    try {
      await api.customerPrices.remove(price.id);
      setPrices((previous) => previous.filter((item) => item.id !== price.id));
      if (price.productId != null) {
        setDraftPrices((previous) => ({ ...previous, [price.productId]: "" }));
      }
      await onRefresh?.();
      await Promise.all([reloadAllPrices(), reloadProductRows()]);
    } catch (error) {
      alert(error.message || "تعذر حذف السعر. حاول مرة أخرى.");
    } finally {
      setRemovingPriceId(null);
    }
  };
  const openForm = () => {
    setEditing(null);

    setForm({
      customer: activeCustomer || bigCustomers[0]?.name || "",
      product: products[0]?.name || "",
      price: "",
    });

    setShowForm((current) => !current);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditing(null);
  };

  return (
    <div className="page-stack fixed-prices-page">
      {selectedCustomer && (
        <Button
          type="button"
          className="back-button fixed-prices-back"
          onClick={onBack}
        >
          <ArrowRight size={19} />
          الرجوع لصفحة العميل
        </Button>
      )}

      <div className="page-heading fixed-prices-heading">
        <div>
          <p className="eyebrow">تسعير مخصص</p>

          <h1>
            الأسعار الثابتة
            {selectedCustomer
              ? ` — ${selectedCustomer.name}`
              : ""}
          </h1>

          <p className="muted">
            كل عميل له أسعار خاصة بأصنافه، وتُطبّق تلقائيًا
            عند إنشاء الفاتورة.
          </p>
        </div>

        {!selectedCustomer && (
          <Button type="button" className="btn-primary" onClick={openForm}>
            <Plus size={19} /> إضافة سعر
          </Button>
        )}
      </div>

      {showForm && !selectedCustomer && (
        <FormDialog title={editing ? "تعديل السعر الثابت" : "إضافة سعر ثابت"} onClose={closeForm} busy={saving}><form
          className="panel form-grid fixed-prices-form"
          onSubmit={save}
        >
          {!activeCustomer && (
            <label>
              العميل

              <MuiSelect
                value={form.customer}
                onChange={(e) =>
                  setForm({
                    ...form,
                    customer: e.target.value,
                  })
                }
              >
                {bigCustomers.map((customer) => (
                  <option
                    key={customer.id}
                    value={customer.name}
                  >
                    {customer.name}
                  </option>
                ))}
              </MuiSelect>
            </label>
          )}

          <label>
            الصنف

            <MuiInput
              type="text"
              list="fixed-price-products"
              value={form.product}
              onChange={(e) =>
                setForm({
                  ...form,
                  product: e.target.value,
                })
              }
              placeholder="اكتب اسم الصنف"
            />

            <datalist id="fixed-price-products">
              {products.map((product) => (
                <option
                  key={product.id}
                  value={product.name}
                />
              ))}
            </datalist>
          </label>

          <label>
            السعر المخصص

            <MuiInput
              type="number"
              step="any"
              value={form.price}
              onChange={(e) =>
                setForm({
                  ...form,
                  price: e.target.value,
                })
              }
              placeholder="0.00"
            />
          </label>

          <div className="form-actions fixed-prices-form-actions">
            <Button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "جارٍ الحفظ..." : editing ? "حفظ التعديلات" : "حفظ السعر"}
            </Button>

            <Button
              type="button"
              className="btn-secondary"
              disabled={saving}
              onClick={closeForm}
            >
              إلغاء
            </Button>
          </div>
        </form></FormDialog>
      )}

      {selectedCustomer && (
        <section className="panel fixed-prices-panel">
          <div className="panel-heading">
            <div>
              <h2>أصناف المخزن وأسعار العميل</h2>
              <p className="muted">الأصناف موجودة من قبل؛ أدخل سعر العميل الكبير فقط واحفظه.</p>
            </div>
            <div className="local-search fixed-prices-search">
              <Search size={20} />
              <MuiInput value={productSearch} onChange={(event) => setProductSearch(event.target.value)} placeholder="ابحث عن صنف..." />
            </div>
          </div>
          <div className="table-scroll fixed-prices-table-scroll">
            <Table className="fixed-prices-table">
              <TableHead>
                <TableRow>
                  <TableCell>م</TableCell>
                  <TableCell>الصنف الموجود بالمخزن</TableCell>
                  <TableCell>سعر الجملة</TableCell>
                  <TableCell>سعر القطاعي</TableCell>
                  <TableCell>سعر العميل الكبير</TableCell>
                  <TableCell>الإجراء</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {productRows.map((product, index) => {
                  const existing = product.customerPriceId
                    ? { id: product.customerPriceId, productId: product.id, product: product.name }
                    : selectedCustomerPrices.find((price) => price.productId === product.id);
                  const value = draftPrices[product.id]
                    ?? (product.customerPrice != null ? String(product.customerPrice) : existing ? String(existing.price ?? "") : "");
                  return (
                    <TableRow key={product.id}>
                      <TableCell>{index + 1}</TableCell>
                      <TableCell><strong>{product.name}</strong></TableCell>
                      <TableCell>{money(product.wholesalePrice)}</TableCell>
                      <TableCell>{money(product.retailPrice)}</TableCell>
                      <TableCell>
                        <MuiInput type="number" step="any" value={value} onChange={(event) => setDraftPrices((previous) => ({ ...previous, [product.id]: event.target.value }))} placeholder="أدخل سعر العميل" />
                      </TableCell>
                      <TableCell>
                        <div className="row-actions">
                          <Button type="button" className="btn-primary" disabled={savingProductId === product.id || removingPriceId === existing?.id} onClick={() => saveProductPrice(product)}>
                            {savingProductId === product.id ? "جارٍ الحفظ..." : existing ? "تحديث السعر" : "حفظ السعر"}
                          </Button>
                          {existing && (
                            <Button type="button" className="small-icon danger-icon" title={removingPriceId === existing.id ? "جارٍ حذف السعر..." : "حذف السعر الثابت"} disabled={removingPriceId === existing.id || savingProductId === product.id} onClick={() => remove(existing)}>
                              <Trash2 size={17} />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {!productRows.length && <TableRow><TableCell colSpan={6} className="empty-state">{productRowsError || (productRowsLoading ? "جارٍ تحميل الأصناف..." : "لا توجد أصناف مطابقة للبحث.")}</TableCell></TableRow>}
              </TableBody>
            </Table>
            <InfiniteLoadMore hasMore={productRowsHasMore} onLoadMore={loadMoreProductRows} loadedCount={productRows.length} totalCount={productRowsTotal} />
          </div>
        </section>
      )}

      {!selectedCustomer && <section className="panel fixed-prices-panel">
        <div className="table-toolbar fixed-prices-toolbar">
          <div className="local-search fixed-prices-search">
            <Search size={20} />

            <MuiInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث عن صنف..."
              aria-label="البحث عن صنف"
            />
          </div>

          <span className="muted fixed-prices-count">
            {allPricesTotal} سعر مخصص
          </span>
        </div>

        <div className="table-scroll fixed-prices-table-scroll">
          <Table className="fixed-prices-table">
            <TableHead>
              <TableRow>
                <TableCell>م</TableCell>
                {!activeCustomer && <TableCell>اسم العميل</TableCell>}
                <TableCell>اسم الصنف</TableCell>
                <TableCell>السعر المخصص</TableCell>
                <TableCell>الإجراءات</TableCell>
                <TableCell>تاريخ آخر تعديل</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {filtered.map((price, index) => (
                <TableRow
                  key={price.id}
                >
                  <TableCell>{index + 1}</TableCell>

                  {!activeCustomer && (
                    <TableCell>
                      <strong>{price.customer}</strong>
                    </TableCell>
                  )}

                  <TableCell>
                    <strong className="fixed-price-product-name">
                      {price.product}
                    </strong>
                  </TableCell>

                  <TableCell>
                    <strong className="fixed-price-value">
                      {money(price.price)}
                    </strong>
                  </TableCell>

                  <TableCell>
                    <div className="row-actions fixed-price-actions">
                      <Button
                        type="button"
                        className="small-icon"
                        title="تعديل السعر"
                        aria-label="تعديل السعر"
                        onClick={() => startEdit(price)}
                      >
                        <Pencil size={19} />
                      </Button>

                      <Button
                        type="button"
                        className="small-icon danger-icon"
                        title={removingPriceId === price.id ? "جارٍ حذف السعر..." : "حذف السعر"}
                        aria-label="حذف السعر"
                        disabled={removingPriceId === price.id}
                        onClick={() => remove(price)}
                      >
                        <Trash2 size={19} />
                      </Button>
                    </div>
                  </TableCell>

                  <TableCell>
                    {price.updatedAt || "—"}
                  </TableCell>
                </TableRow>
              ))}

              {!filtered.length && !allPricesLoading && (
                <TableRow>
                  <TableCell
                    colSpan={activeCustomer ? 5 : 6}
                    className="empty-state"
                  >
                    {allPricesError || "لا توجد أسعار مخصصة لهذا العميل حتى الآن."}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <InfiniteLoadMore hasMore={allPricesHasMore} onLoadMore={loadMoreAllPrices} loadedCount={filtered.length} totalCount={allPricesTotal} />
        </div>
      </section>}
    </div>
  );
}



