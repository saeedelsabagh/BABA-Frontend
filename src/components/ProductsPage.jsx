import FormDialog from "./FormDialog.jsx";
﻿
import { useEffect, useMemo, useState } from "react";
import { api } from "../api/baba.js";
import {
  Plus,
  Search,
  Warehouse as WarehouseIcon,
  Package,
  Trash2,
  ArrowRight,
  X,
  Pencil,
  Check,
  MapPin,
} from "lucide-react";

const money = (value) =>
  `${Number(value || 0).toLocaleString("en-US")} ج.م`;

const createId = () =>
  `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export default function Warehouses({
  isAdmin = false,
  products = [],
  setProducts,
  warehouses = [],
  setWarehouses,
  onRefresh,
}) {
  const [selectedWarehouseId, setSelectedWarehouseId] = useState(null);
  const [warehouseSearch, setWarehouseSearch] = useState("");
  const [globalSearch, setGlobalSearch] = useState("");
  const [searchMode, setSearchMode] = useState("local");
  const [showWarehouseForm, setShowWarehouseForm] = useState(false);
  const [showProductForm, setShowProductForm] = useState(false);
  const [productMode, setProductMode] = useState("existing");
  const [existingProductId, setExistingProductId] = useState("");
  const [warehouseName, setWarehouseName] = useState("");
  const [editingPriceId, setEditingPriceId] = useState(null);
  const [editingSupplierId, setEditingSupplierId] = useState(null);
  const [supplierOptions, setSupplierOptions] = useState([]);

  const [priceForm, setPriceForm] = useState({
    wholesalePrice: "",
    retailPrice: "",
  });

  const [productForm, setProductForm] = useState({
    name: "",
    unit: "قطعة",
    purchasePrice: "",
    wholesalePrice: "",
    retailPrice: "",
    quantity: "",
  });

  useEffect(() => {
    if (selectedWarehouseId == null && warehouses.length) {
      setSelectedWarehouseId(warehouses[0].id);
    }
  }, [selectedWarehouseId, warehouses]);

  const selectedWarehouse = warehouses.find(
    (warehouse) => warehouse.id === selectedWarehouseId,
  );

  const getQuantity = (warehouse, productId) =>
    Number(warehouse?.stock?.[productId] || 0);

  // البحث العام عن الصنف في جميع المخازن.
  const globalResults = useMemo(() => {
    const query = globalSearch.trim().toLowerCase();

    if (!query) return [];

    return products
      .filter((product) =>
        `${product.id} ${product.name} ${product.unit}`
          .toLowerCase()
          .includes(query),
      )
      .map((product) => ({
        ...product,
        locations: warehouses
          .map((warehouse) => ({
            id: warehouse.id,
            name: warehouse.name,
            quantity: getQuantity(warehouse, product.id),
          }))
          .filter((location) => location.quantity > 0),
      }));
  }, [globalSearch, products, warehouses]);

  // الأصناف الموجودة في المخزن المحدد فقط.
  const localProducts = useMemo(() => {
    if (!selectedWarehouse) return [];

    const query = warehouseSearch.trim().toLowerCase();

    return products.filter((product) => {
      const quantity = getQuantity(selectedWarehouse, product.id);

      const matchesSearch = `${product.id} ${product.name} ${product.unit}`
        .toLowerCase()
        .includes(query);

      return quantity > 0 && matchesSearch;
    });
  }, [products, selectedWarehouse, warehouseSearch]);

  const stockValuation = (warehouse) => {
    const rows = (warehouse?.stockItems || []).filter((row) => Number(row.quantity) > 0);
    return {
      total: rows.reduce((sum, row) => sum + Number(row.stockValue || 0), 0),
      missing: rows.filter((row) => row.stockValue == null).length,
    };
  };

  const startSupplierEdit = async (stock) => {
    try {
      const options = await api.warehouses.valuationSuppliers(stock.id);
      setSupplierOptions(options);
      setEditingSupplierId(stock.id);
    } catch (error) {
      alert(error.message || "تعذر جلب أسعار التجار");
    }
  };

  const saveSupplier = async (stock, supplierId) => {
    try {
      await api.warehouses.setValuationSupplier(stock.id, {
        supplierId: supplierId ? Number(supplierId) : null,
        version: stock.version,
      });
      setEditingSupplierId(null);
      await onRefresh?.();
    } catch (error) {
      alert(error.message || "تعذر حفظ تاجر الصنف");
      await onRefresh?.();
    }
  };

  const addWarehouse = async (event) => {
    event.preventDefault();
    const name = warehouseName.trim();
    if (!name) return;
    try {
      const warehouse = await api.warehouses.create({ name });
      await onRefresh?.();
      setSelectedWarehouseId(warehouse.id);
      setWarehouseName("");
      setShowWarehouseForm(false);
      setWarehouseSearch("");
    } catch (error) {
      alert(error.message || "تعذر إضافة المخزن");
    }
  };

  const addProduct = async (event) => {
    event.preventDefault();
    if (!selectedWarehouse) return alert("اختار مخزن الأول.");
    const name = productForm.name.trim();
    const quantity = Number(productForm.quantity);
    const purchasePrice = Number(productForm.purchasePrice);
    const wholesalePrice = Number(productForm.wholesalePrice);
    const retailPrice = Number(productForm.retailPrice);
    if (!Number.isSafeInteger(quantity) || quantity <= 0
        || (productMode === "new" && (!name || products.some((item) => item.name.trim().toLowerCase() === name.toLowerCase())
        || !Number.isFinite(purchasePrice) || purchasePrice < 0
        || !Number.isFinite(wholesalePrice) || wholesalePrice < 0
        || !Number.isFinite(retailPrice) || retailPrice < 0))) {
      return alert("أدخل كمية أكبر من صفر وراجع اسم الصنف والأسعار. إذا كان الصنف موجودًا، اختر إضافته من القائمة.");
    }
    try {
      if (productMode === "new") {
        await api.warehouses.createProductAndStock(selectedWarehouse.id, {
          name,
          unit: productForm.unit.trim() || "قطعة",
          purchasePrice,
          wholesalePrice,
          retailPrice,
          quantity,
        });
      } else {
        const product = products.find((item) => String(item.id) === existingProductId);
        if (!product) return alert("اختر صنفًا موجودًا.");
        const stock = selectedWarehouse.stockItems?.find((row) => row.productId === product.id);
        if (stock) {
          const newQuantity = Number(stock.quantity) + quantity;
          if (!Number.isSafeInteger(newQuantity)) return alert("الكمية الناتجة كبيرة جدًا.");
          await api.warehouses.updateStock(stock.id, {
            warehouseId: selectedWarehouse.id,
            productId: product.id,
            quantity: newQuantity,
            version: stock.version,
          });
        } else {
          await api.warehouses.addStock(selectedWarehouse.id, { productId: product.id, quantity });
        }
      }
      await onRefresh?.();
      setProductForm({ name: "", unit: "قطعة", purchasePrice: "", wholesalePrice: "", retailPrice: "", quantity: "" });
      setExistingProductId("");
      setShowProductForm(false);
    } catch (error) {
      alert(error.message || "تعذر إضافة الصنف للمخزن");
      await onRefresh?.();
    }
  };

  const updateQuantity = async (warehouseId, productId, value) => {
    const quantity = Number(value);
    const warehouse = warehouses.find((item) => item.id === warehouseId);
    const stock = warehouse?.stockItems?.find((item) => item.productId === productId);
    if (!stock || !Number.isInteger(quantity) || quantity < 0) return alert("الكمية لازم تكون صفر أو أكبر.");
    try {
      await api.warehouses.updateStock(stock.id, {
        warehouseId,
        productId,
        quantity,
        version: stock.version,
      });
      await onRefresh?.();
    } catch (error) {
      alert(error.message || "تعذر تحديث كمية المخزون");
      await onRefresh?.();
    }
  };

  const savePrices = async (product) => {
    const wholesalePrice = Number(priceForm.wholesalePrice);
    const retailPrice = Number(priceForm.retailPrice);
    if (![wholesalePrice, retailPrice].every((value) => Number.isFinite(value) && value >= 0)) return alert("راجع الأسعار.");
    try {
      const currentPrices = await api.productPrices.list();
      for (const value of [
        { category: "MEDIUM_WHOLESALE", price: wholesalePrice },
        { category: "SMALL_WHOLESALE", price: retailPrice },
      ]) {
        const existing = currentPrices.find((row) => row.productId === product.id && row.category === value.category);
        const payload = { productId: product.id, ...value };
        if (existing) await api.productPrices.update(existing.id, payload);
        else await api.productPrices.create(payload);
      }
      await api.products.update(product.id, {
        name: product.name,
        unit: product.unit || "قطعة",
        code: product.code || null,
        description: product.description || null,
        purchasePrice: Number(product.purchasePrice || 0),
        wholesalePrice,
      });
      await onRefresh?.();
      setEditingPriceId(null);
    } catch (error) {
      alert(error.message || "تعذر تحديث الأسعار");
    }
  };

  const removeFromWarehouse = async (product) => {
    if (!selectedWarehouse) return;
    if (!window.confirm(`إزالة ${product.name} من ${selectedWarehouse.name}؟ سيتم ضبط الكمية إلى صفر مع الاحتفاظ بحركة المخزون.`)) return;
    const stock = selectedWarehouse.stockItems?.find((row) => row.productId === product.id);
    if (!stock) return;
    try {
      await api.warehouses.updateStock(stock.id, {
        warehouseId: selectedWarehouse.id,
        productId: product.id,
        quantity: 0,
        version: stock.version,
      });
      await onRefresh?.();
    } catch (error) {
      alert(error.message || "تعذر إزالة الصنف من المخزن");
    }
  };

  const deleteWarehouse = async (warehouse) => {
    if (!window.confirm(`حذف المخزن "${warehouse.name}"؟`)) return;
    try {
      await api.warehouses.remove(warehouse.id);
      await onRefresh?.();
      if (selectedWarehouseId === warehouse.id) setSelectedWarehouseId(null);
    } catch (error) {
      alert(error.message || "تعذر حذف المخزن");
    }
  };
  const totalStock = (productId) =>
    warehouses.reduce(
      (sum, warehouse) =>
        sum + getQuantity(warehouse, productId),
      0,
    );

  return (
    <div className="page-stack warehouses-page" dir="rtl">
      <div className="page-heading warehouses-heading">
        <div>
          <p className="eyebrow">إدارة المخزون</p>
          <h1>المخازن</h1>
          <p className="muted">
            كل مخزن له كمياته، وأسعار الأصناف موحّدة في النظام كله.
          </p>
        </div>

        <button
          type="button"
          className="btn-primary"
          onClick={() =>
            setShowWarehouseForm((value) => !value)
          }
        >
          <Plus size={19} />
          إضافة مخزن
        </button>
      </div>

      {showWarehouseForm && (
        <FormDialog title="إضافة مخزن" onClose={() => setShowWarehouseForm(false)}><form
          className="panel form-grid warehouses-form"
          onSubmit={addWarehouse}
        >
          <label>
            اسم المخزن

            <input
              autoFocus
              required
              value={warehouseName}
              onChange={(event) =>
                setWarehouseName(event.target.value)
              }
              placeholder="مثال: المخزن الرئيسي"
            />
          </label>

          <div className="form-actions">
            <button className="btn-primary" type="submit">
              <Check size={18} />
              حفظ المخزن
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowWarehouseForm(false)}
            >
              إلغاء
            </button>
          </div>
        </form></FormDialog>
      )}

      <section className="panel warehouses-list-panel">
        <div className="table-toolbar warehouses-section-heading">
          <h2>قائمة المخازن</h2>

          <span className="muted">
            {warehouses.length} مخزن
          </span>
        </div>

        {warehouses.length === 0 ? (
          <div className="empty warehouses-empty">
            <WarehouseIcon size={28} />
            <span>
              لسه مفيش مخازن. اضغط «إضافة مخزن» للبدء.
            </span>
          </div>
        ) : (
          <div className="warehouse-cards warehouses-cards">
            {warehouses.map((warehouse) => (
              <div
                className={`warehouse-card warehouses-card ${
                  selectedWarehouseId === warehouse.id
                    ? "selected"
                    : ""
                }`}
                key={warehouse.id}
              >
                <button
                  type="button"
                  className="warehouse-open"
                  onClick={() => {
                    setSelectedWarehouseId(warehouse.id);
                    setSearchMode("local");
                    setWarehouseSearch("");
                  }}
                >
                  <span className="warehouse-icon">
                    <WarehouseIcon size={25} />
                  </span>

                  <span className="warehouse-card-info">
                    <strong>{warehouse.name}</strong>

                    <small>
                      {
                        Object.values(warehouse.stock || {}).filter(
                          (quantity) => Number(quantity) > 0,
                        ).length
                      }{" "}
                      صنف
                      {isAdmin && <> · قيمة الجرد {money(stockValuation(warehouse).total)}
                        {stockValuation(warehouse).missing > 0 && ` · ${stockValuation(warehouse).missing} غير مُقيّم`}</>}
                    </small>
                  </span>

                  <ArrowRight size={19} />
                </button>

                <button
                  type="button"
                  className="small-icon danger-icon"
                  title="حذف المخزن"
                  aria-label={`حذف المخزن ${warehouse.name}`}
                  onClick={() => deleteWarehouse(warehouse)}
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel warehouses-search-panel">
        <div className="table-toolbar warehouses-section-heading">
          <h2>البحث عن الأصناف</h2>

          <div className="warehouse-search-modes">
            <button
              type="button"
              className={
                searchMode === "local" ? "chosen" : ""
              }
              onClick={() => setSearchMode("local")}
            >
              بحث داخل مخزن
            </button>

            <button
              type="button"
              className={
                searchMode === "global" ? "chosen" : ""
              }
              onClick={() => setSearchMode("global")}
            >
              بحث عام
            </button>
          </div>
        </div>

        {searchMode === "local" ? (
          <>
            <label className="local-search warehouses-search">
              <Search size={19} />

              <input
                value={warehouseSearch}
                onChange={(event) =>
                  setWarehouseSearch(event.target.value)
                }
                placeholder="ابحث عن صنف داخل المخزن المختار..."
              />
            </label>

            {!selectedWarehouse ? (
              <div className="empty">
                اختار مخزن من القائمة بالأعلى الأول.
              </div>
            ) : (
              <div className="warehouse-selected-title">
                <WarehouseIcon size={21} />
                <strong>{selectedWarehouse.name}</strong>
              </div>
            )}
          </>
        ) : (
          <>
            <label className="local-search warehouses-search">
              <Search size={19} />

              <input
                value={globalSearch}
                onChange={(event) =>
                  setGlobalSearch(event.target.value)
                }
                placeholder="ابحث عن الصنف في كل المخازن..."
              />
            </label>

            <p className="muted warehouses-search-hint">
              البحث العام يعرض أماكن وجود الصنف والكميات في كل مخزن.
            </p>
          </>
        )}

        {searchMode === "local" && selectedWarehouse && (
          <>
            <div className="table-toolbar warehouse-toolbar warehouses-products-toolbar">
              <span className="muted">
                {localProducts.length} صنف
              </span>

              <button
                type="button"
                className="btn-primary"
                onClick={() =>
                  setShowProductForm((value) => !value)
                }
              >
                <Plus size={18} />
                إضافة صنف للمخزن
              </button>
            </div>

            {showProductForm && (
              <FormDialog title="إضافة صنف للمخزن" onClose={() => setShowProductForm(false)}><form
                className="panel form-grid warehouse-product-form warehouses-product-form"
                onSubmit={addProduct}
              >
                <label>نوع الإضافة
                  <select value={productMode} onChange={(event) => setProductMode(event.target.value)}>
                    <option value="existing">إضافة كمية لصنف موجود</option>
                    <option value="new">إنشاء صنف جديد وإضافته</option>
                  </select>
                </label>
                {productMode === "existing" && <label>الصنف الموجود
                  <select required value={existingProductId} onChange={(event) => setExistingProductId(event.target.value)}>
                    <option value="">اختر الصنف</option>
                    {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
                  </select>
                </label>}
                {productMode === "new" && <>
                <label>
                  اسم الصنف

                  <input
                    required
                    value={productForm.name}
                    onChange={(event) =>
                      setProductForm({
                        ...productForm,
                        name: event.target.value,
                      })
                    }
                    placeholder="اسم الصنف"
                  />
                </label>

                <label>
                  الوحدة

                  <input
                    value={productForm.unit}
                    onChange={(event) =>
                      setProductForm({
                        ...productForm,
                        unit: event.target.value,
                      })
                    }
                    placeholder="قطعة، كرتونة..."
                  />
                </label>

                <label>
                  سعر الشراء
                  <input type="number" min="0" step="0.01" required value={productForm.purchasePrice} onChange={(event) => setProductForm({ ...productForm, purchasePrice: event.target.value })} />
                </label>
                <label>
                  سعر الجملة

                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={productForm.wholesalePrice}
                    onChange={(event) =>
                      setProductForm({
                        ...productForm,
                        wholesalePrice: event.target.value,
                      })
                    }
                  />
                </label>

                <label>
                  سعر القطاعي

                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={productForm.retailPrice}
                    onChange={(event) =>
                      setProductForm({
                        ...productForm,
                        retailPrice: event.target.value,
                      })
                    }
                  />
                </label>
                </>}

                <label>
                  {productMode === "existing" ? "الكمية المراد إضافتها" : "الكمية في هذا المخزن"}

                  <input
                    type="number"
                    min="1"
                    required
                    value={productForm.quantity}
                    onChange={(event) =>
                      setProductForm({
                        ...productForm,
                        quantity: event.target.value,
                      })
                    }
                  />
                </label>

                <div className="form-actions">
                  <button className="btn-primary" type="submit">
                    حفظ الصنف
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setShowProductForm(false)}
                  >
                    إلغاء
                  </button>
                </div>
              </form></FormDialog>
            )}

            {isAdmin && <div className="panel warehouse-valuation-summary" role="status">
              <strong>قيمة البضاعة في {selectedWarehouse.name}: {money(stockValuation(selectedWarehouse).total)}</strong>
              {stockValuation(selectedWarehouse).missing > 0 && (
                <span>القيمة جزئية: {stockValuation(selectedWarehouse).missing} صنف بدون سعر تاجر محدد.</span>
              )}
            </div>}

            <div className="table-scroll warehouses-table-scroll">
              <table className="warehouses-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>الصنف</th>
                    <th>الوحدة</th>
                    <th>الكمية</th>
                    {isAdmin && <th>تاجر الشراء</th>}
                    {isAdmin && <th>سعر الشراء</th>}
                    {isAdmin && <th>قيمة البضاعة</th>}
                    <th>سعر الجملة</th>
                    <th>سعر القطاعي</th>
                    <th>إجراءات</th>
                  </tr>
                </thead>

                <tbody>
                  {localProducts.map((product, index) => (
                    <tr key={product.id}>
                      <td>{index + 1}</td>

                      <td>
                        <strong className="warehouse-product-name">
                          {product.name}
                        </strong>
                      </td>

                      <td>{product.unit || "قطعة"}</td>

                      <td>
                        <input
                          className="warehouse-quantity-input"
                          type="number"
                          min="0"
                          value={getQuantity(
                            selectedWarehouse,
                            product.id,
                          )}
                          onChange={(event) =>
                            updateQuantity(
                              selectedWarehouse.id,
                              product.id,
                              event.target.value,
                            )
                          }
                          aria-label={`كمية ${product.name}`}
                        />
                      </td>

                      {isAdmin && <td>
                        {(() => {
                          const stock = selectedWarehouse.stockItems?.find((row) => row.productId === product.id);
                          if (!stock) return "—";
                          return editingSupplierId === stock.id ? (
                            supplierOptions.length === 0 ? <span className="muted">سجل سعر التاجر للصنف أولًا</span> : <select
                              autoFocus
                              aria-label={`تاجر شراء ${product.name}`}
                              value={stock.valuationSupplierId || ""}
                              onChange={(event) => saveSupplier(stock, event.target.value)}
                              onBlur={() => setEditingSupplierId(null)}
                            >
                              <option value="">اختر التاجر</option>
                              {supplierOptions.map((option) => (
                                <option key={option.supplierId} value={option.supplierId}>
                                  {option.supplierName} · {money(option.price)}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <button type="button" className="btn-secondary warehouse-supplier-button"
                              onClick={() => startSupplierEdit(stock)}
                              title="تحديد تاجر الشراء لهذا الصنف">
                              {stock.valuationSupplierName || "حدد التاجر"}
                            </button>
                          );
                        })()}
                      </td>}
                      {isAdmin && <td>{(() => {
                        const stock = selectedWarehouse.stockItems?.find((row) => row.productId === product.id);
                        return stock?.purchaseUnitCost == null ? "—" : money(stock.purchaseUnitCost);
                      })()}</td>}
                      {isAdmin && <td>{(() => {
                        const stock = selectedWarehouse.stockItems?.find((row) => row.productId === product.id);
                        return stock?.stockValue == null ? "غير مُقيّم" : money(stock.stockValue);
                      })()}</td>}

                      <td>
                        {money(
                          product.wholesalePrice ?? product.price,
                        )}
                      </td>

                      <td>
                        {money(
                          product.retailPrice ?? product.price,
                        )}
                      </td>

                      <td>
                        <div className="warehouse-row-actions">
                          <button
                            type="button"
                            className="small-icon"
                            title="تعديل أسعار الصنف في كل المخازن"
                            aria-label={`تعديل أسعار ${product.name}`}
                            onClick={() => {
                              setEditingPriceId(product.id);

                              setPriceForm({
                                wholesalePrice: String(
                                  product.wholesalePrice ??
                                    product.price ??
                                    0,
                                ),
                                retailPrice: String(
                                  product.retailPrice ??
                                    product.price ??
                                    0,
                                ),
                              });
                            }}
                          >
                            <Pencil size={17} />
                          </button>

                          <button
                            type="button"
                            className="small-icon danger-icon"
                            title="إزالة الصنف من هذا المخزن"
                            aria-label={`إزالة ${product.name} من المخزن`}
                            onClick={() =>
                              removeFromWarehouse(product)
                            }
                          >
                            <Trash2 size={17} />
                          </button>
                        </div>

                        {editingPriceId === product.id && (
                          <div className="warehouse-price-editor">
                            <label>
                              سعر الجملة

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={priceForm.wholesalePrice}
                                onChange={(event) =>
                                  setPriceForm({
                                    ...priceForm,
                                    wholesalePrice:
                                      event.target.value,
                                  })
                                }
                              />
                            </label>

                            <label>
                              سعر القطاعي

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={priceForm.retailPrice}
                                onChange={(event) =>
                                  setPriceForm({
                                    ...priceForm,
                                    retailPrice:
                                      event.target.value,
                                  })
                                }
                              />
                            </label>

                            <div className="warehouse-row-actions">
                              <button
                                type="button"
                                className="small-icon"
                                title="حفظ الأسعار لكل المخازن"
                                onClick={() => savePrices(product)}
                              >
                                <Check size={17} />
                              </button>

                              <button
                                type="button"
                                className="small-icon"
                                title="إلغاء"
                                onClick={() =>
                                  setEditingPriceId(null)
                                }
                              >
                                <X size={17} />
                              </button>
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}

                  {localProducts.length === 0 && (
                    <tr>
                      <td colSpan={isAdmin ? 10 : 7}>
                        <div className="empty">
                          <Package size={23} />
                          مفيش أصناف مطابقة للبحث في المخزن ده.
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {searchMode === "global" && globalSearch.trim() && (
          <div className="table-scroll warehouses-table-scroll">
            <table className="warehouses-table warehouses-global-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>الصنف</th>
                  <th>إجمالي الكمية</th>
                  <th>سعر الجملة</th>
                  <th>سعر القطاعي</th>
                  <th>مكان وجود الصنف</th>
                </tr>
              </thead>

              <tbody>
                {globalResults.map((product, index) => (
                  <tr key={product.id}>
                    <td>{index + 1}</td>

                    <td>
                      <strong className="warehouse-product-name">
                        {product.name}
                      </strong>
                    </td>

                    <td>{totalStock(product.id)}</td>

                    <td>
                      {money(
                        product.wholesalePrice ?? product.price,
                      )}
                    </td>

                    <td>
                      {money(
                        product.retailPrice ?? product.price,
                      )}
                    </td>

                    <td>
                      {product.locations.length ? (
                        <div className="warehouse-location-list">
                          {product.locations.map((location) => (
                            <button
                              type="button"
                              key={location.id}
                              className="warehouse-location"
                              onClick={() => {
                                setSelectedWarehouseId(location.id);
                                setSearchMode("local");
                                setWarehouseSearch(product.name);
                              }}
                            >
                              <MapPin size={16} />
                              {location.name}: {location.quantity}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <span className="muted">
                          غير متوفر بالمخازن
                        </span>
                      )}
                    </td>
                  </tr>
                ))}

                {globalResults.length === 0 && (
                  <tr>
                    <td colSpan="6">
                      <div className="empty">
                        مفيش صنف بالاسم ده.
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {searchMode === "global" && !globalSearch.trim() && (
          <div className="empty warehouses-global-empty">
            اكتب اسم الصنف عشان تبحث عنه في كل المخازن.
          </div>
        )}
      </section>
    </div>
  );
}


