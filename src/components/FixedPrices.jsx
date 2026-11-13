import FormDialog from "./FormDialog.jsx";
﻿import { MuiInput, MuiSelect } from "./MuiControls.jsx";
import { Button, Table, TableBody, TableCell, TableHead, TableRow } from "@mui/material";

import { useMemo, useState } from "react";
import { api } from "../api/baba.js";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  ArrowRight,
} from "lucide-react";

const money = (n) =>
  `${Number(n || 0).toLocaleString("en-US")} ج.م`;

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

  const [form, setForm] = useState({
    customer: selectedCustomer?.name || customers.find((customer) => customer.category === "BIG_WHOLESALE" && customer.hasFixedPrices)?.name || "",
    product: products[0]?.name || "",
    price: "",
  });

  const activeCustomer = selectedCustomer?.name;
  const bigCustomers = customers.filter((customer) => customer.category === "BIG_WHOLESALE");
  const eligibleCustomerNames = new Set(bigCustomers.map((customer) => customer.name));
  const selectedCustomerPrices = prices.filter((price) => price.customerId === selectedCustomer?.id);
  const warehouseProductIds = new Set(warehouses.flatMap((warehouse) => warehouse.stockItems || []).map((stock) => stock.productId));
  const productRows = products.filter((product) =>
    (!warehouseProductIds.size || warehouseProductIds.has(product.id))
      && `${product.id} ${product.name}`.toLowerCase().includes(productSearch.toLowerCase()),
  );

  const saveProductPrice = async (product) => {
    if (!selectedCustomer) return;
    const existing = selectedCustomerPrices.find((price) => price.productId === product.id);
    const value = draftPrices[product.id] ?? (existing ? String(existing.price) : "");
    const numericPrice = Number(value);
    if (value === "" || !Number.isFinite(numericPrice) || numericPrice < 0) {
      alert("اكتب سعرًا صحيحًا للعميل.");
      return;
    }
    const payload = { customerId: selectedCustomer.id, productId: product.id, price: numericPrice };
    try {
      const saved = existing
        ? await api.customerPrices.update(existing.id, payload)
        : await api.customerPrices.create(payload);
      const row = { ...saved, customer: saved.customerName, product: saved.productName };
      setPrices((previous) => existing
        ? previous.map((item) => item.id === existing.id ? row : item)
        : [...previous, row]);
      setDraftPrices((previous) => ({ ...previous, [product.id]: String(numericPrice) }));
      await onRefresh?.();
    } catch (error) {
      alert(error.message || "تعذر حفظ سعر الصنف للعميل");
    }
  };

  const filtered = useMemo(
    () =>
      prices.filter(
        (price) =>
          eligibleCustomerNames.has(price.customer) &&
          (!activeCustomer ||
            price.customer === activeCustomer) &&
          `${price.product}`
            .toLowerCase()
            .includes(search.toLowerCase()),
      ),
    [prices, search, activeCustomer, eligibleCustomerNames],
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
    const numericPrice = Number(form.price);
    if (!customer || !product || !Number.isFinite(numericPrice) || numericPrice < 0) return;
    const payload = { customerId: customer.id, productId: product.id, price: numericPrice };
    try {
      const saved = editing
        ? await api.customerPrices.update(editing.id, payload)
        : await api.customerPrices.create(payload);
      const row = { ...saved, customer: saved.customerName, product: saved.productName };
      setPrices((previous) => editing
        ? previous.map((item) => item.id === row.id ? row : item)
        : [...previous, row]);
      await onRefresh?.();
      setShowForm(false);
      setEditing(null);
      setForm({ customer: activeCustomer || bigCustomers[0]?.name || "", product: products[0]?.name || "", price: "" });
    } catch (error) {
      alert(error.message || "تعذر حفظ السعر. حاول مرة أخرى.");
    }
  };

  const remove = async (price) => {
    if (!window.confirm(`حذف السعر المخصص للصنف ${price.product}؟`)) return;
    try {
      await api.customerPrices.remove(price.id);
      setPrices((previous) => previous.filter((item) => item.id !== price.id));
      await onRefresh?.();
    } catch (error) {
      alert(error.message || "تعذر حذف السعر. حاول مرة أخرى.");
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
        <FormDialog title={editing ? "تعديل السعر الثابت" : "إضافة سعر ثابت"} onClose={closeForm}><form
          className="panel form-grid fixed-prices-form"
          onSubmit={save}
        >
          {!activeCustomer && (
            <label>
              العميل

              <MuiSelect
                required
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
              required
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
              min="0"
              step="any"
              required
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
            <Button type="submit" className="btn-primary">
              {editing ? "حفظ التعديلات" : "حفظ السعر"}
            </Button>

            <Button
              type="button"
              className="btn-secondary"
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
                  const existing = selectedCustomerPrices.find((price) => price.productId === product.id);
                  const value = draftPrices[product.id] ?? (existing ? String(existing.price) : "");
                  return (
                    <TableRow key={product.id}>
                      <TableCell>{index + 1}</TableCell>
                      <TableCell><strong>{product.name}</strong></TableCell>
                      <TableCell>{money(product.wholesalePrice)}</TableCell>
                      <TableCell>{money(product.retailPrice)}</TableCell>
                      <TableCell>
                        <MuiInput type="number" min="0" step="any" value={value} onChange={(event) => setDraftPrices((previous) => ({ ...previous, [product.id]: event.target.value }))} placeholder="أدخل سعر العميل" />
                      </TableCell>
                      <TableCell>
                        <div className="row-actions">
                          <Button type="button" className="btn-primary" onClick={() => saveProductPrice(product)}>
                            {existing ? "تحديث السعر" : "حفظ السعر"}
                          </Button>
                          {existing && (
                            <Button type="button" className="small-icon danger-icon" title="حذف السعر الثابت" onClick={() => remove(existing)}>
                              <Trash2 size={17} />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {!productRows.length && <TableRow><TableCell colSpan={6} className="empty-state">لا توجد أصناف مطابقة للبحث.</TableCell></TableRow>}
              </TableBody>
            </Table>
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
            {filtered.length} سعر مخصص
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
                        title="حذف السعر"
                        aria-label="حذف السعر"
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

              {!filtered.length && (
                <TableRow>
                  <TableCell
                    colSpan={activeCustomer ? 5 : 6}
                    className="empty-state"
                  >
                    لا توجد أسعار مخصصة لهذا العميل حتى الآن.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </section>}
    </div>
  );
}



