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
  Pencil,
  Check,
  MapPin,
} from "lucide-react";

const money = (value) =>
  `${Number(value || 0).toLocaleString("en-US")} ج.م`;
const emptyProduct = { name: "", unit: "قطعة", code: "", description: "", purchasePrice: "", wholesalePrice: "", retailPrice: "", quantity: "", lowStockThreshold: "0" };
const compactName = (name) => name.replace(/\s+/g, "");
const normalizeName = (name) => name.trim().replace(/\s+/g, " ");
const matchesProductSearch = (product, query) =>
  `${product.id} ${product.name} ${product.unit}`.toLowerCase().includes(query) ||
  compactName(product.name.toLowerCase()).includes(compactName(query));

export default function Warehouses({
  isAdmin = false,
  products = [],
  warehouses = [],
  onRefresh,
}) {
  const [selectedWarehouseId, setSelectedWarehouseId] = useState(null);
  const [warehouseSearch, setWarehouseSearch] = useState("");
  const [globalSearch, setGlobalSearch] = useState("");
  const [searchMode, setSearchMode] = useState("local");
  const [showWarehouseForm, setShowWarehouseForm] = useState(false);
  const [showProductForm, setShowProductForm] = useState(false);
  const [warehouseName, setWarehouseName] = useState("");
  const [editingProduct, setEditingProduct] = useState(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState(null);
  const [supplierOptions, setSupplierOptions] = useState([]);
  const [savingThresholdId, setSavingThresholdId] = useState(null);

  const [productForm, setProductForm] = useState(emptyProduct);

  useEffect(() => {
    if (selectedWarehouseId == null && warehouses.length) {
      setSelectedWarehouseId(warehouses[0].id);
    }
  }, [selectedWarehouseId, warehouses]);

  useEffect(() => setEditingProduct(null), [selectedWarehouseId]);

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
      .filter((product) => matchesProductSearch(product, query))
      .map((product) => ({
        ...product,
        locations: warehouses
          .filter((warehouse) => warehouse.stockItems?.some((row) => row.productId === product.id))
          .map((warehouse) => ({
            id: warehouse.id,
            name: warehouse.name,
            quantity: getQuantity(warehouse, product.id),
          })),
      }));
  }, [globalSearch, products, warehouses]);

  // الأصناف الموجودة في المخزن المحدد فقط.
  const localProducts = useMemo(() => {
    if (!selectedWarehouse) return [];

    const query = warehouseSearch.trim().toLowerCase();

    return products.filter((product) => {
      const matchesSearch = matchesProductSearch(product, query);

      return selectedWarehouse.stockItems?.some((row) => row.productId === product.id) && matchesSearch;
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
    const name = normalizeName(productForm.name);
    const quantity = Number(productForm.quantity);
    const purchasePrice = productForm.purchasePrice === "" ? null : Number(productForm.purchasePrice);
    const wholesalePrice = productForm.wholesalePrice === "" ? null : Number(productForm.wholesalePrice);
    const retailPrice = Number(productForm.retailPrice);
    const lowStockThreshold = Number(productForm.lowStockThreshold || 0);
    if (!Number.isFinite(quantity) || quantity < 0
        || !Number.isFinite(lowStockThreshold) || lowStockThreshold < 0
        || !name || products.some((item) => normalizeName(item.name) === name)
        || (purchasePrice !== null && (!Number.isFinite(purchasePrice) || purchasePrice < 0))
        || (wholesalePrice !== null && (!Number.isFinite(wholesalePrice) || wholesalePrice < 0))
        || !Number.isFinite(retailPrice) || retailPrice < 0) {
      return alert("أدخل صنفًا جديدًا وكمية صفر أو أكثر، وراجع الأسعار.");
    }
    try {
      await api.warehouses.createProductAndStock(selectedWarehouse.id, {
        name,
        unit: productForm.unit.trim() || "قطعة",
        code: productForm.code.trim() || null,
        description: productForm.description.trim() || null,
        purchasePrice,
        wholesalePrice,
        retailPrice,
        quantity,
        lowStockThreshold,
      });
      await onRefresh?.();
      setProductForm(emptyProduct);
      setShowProductForm(false);
    } catch (error) {
      alert(error.message || "تعذر إضافة الصنف للمخزن");
      await onRefresh?.();
    }
  };

  const openProductEditor = (product) => {
    const stock = selectedWarehouse?.stockItems?.find((row) => row.productId === product.id);
    if (!stock) return;
    setShowProductForm(false);
    setEditingProduct({
      stockId: stock.id, productId: product.id, version: stock.version, name: product.name,
      unit: product.unit || "قطعة", code: product.code || "",
      description: product.description || "",
      purchasePrice: product.purchasePrice == null ? "" : String(product.purchasePrice),
      wholesalePrice: product.wholesalePrice == null ? "" : String(product.wholesalePrice),
      retailPrice: String(product.retailPrice ?? 0),
      quantity: String(stock.quantity),
      lowStockThreshold: String(stock.lowStockThreshold || 0),
    });
  };

  const changeProductField = (field, value) =>
    setEditingProduct((current) => ({ ...current, [field]: value }));

  const saveProduct = async (event) => {
    event.preventDefault();
    const name = normalizeName(editingProduct.name);
    const quantity = Number(editingProduct.quantity);
    const purchasePrice = editingProduct.purchasePrice === "" ? null : Number(editingProduct.purchasePrice);
    const wholesalePrice = editingProduct.wholesalePrice === "" ? null : Number(editingProduct.wholesalePrice);
    const retailPrice = Number(editingProduct.retailPrice);
    const lowStockThreshold = Number(editingProduct.lowStockThreshold || 0);
    if (!name || products.some((item) => item.id !== editingProduct.productId && normalizeName(item.name) === name)
        || !Number.isFinite(quantity) || quantity < 0
        || !Number.isFinite(lowStockThreshold) || lowStockThreshold < 0
        || (purchasePrice !== null && (!Number.isFinite(purchasePrice) || purchasePrice < 0))
        || (wholesalePrice !== null && (!Number.isFinite(wholesalePrice) || wholesalePrice < 0))
        || !Number.isFinite(retailPrice) || retailPrice < 0) {
      return alert("راجع الاسم والكمية والأسعار.");
    }
    setSavingProduct(true);
    try {
      await api.warehouses.updateProductAndStock(editingProduct.stockId, {
        name, unit: editingProduct.unit.trim() || "قطعة",
        code: editingProduct.code.trim() || null,
        description: editingProduct.description.trim() || null,
        purchasePrice, wholesalePrice, retailPrice, quantity, lowStockThreshold,
        version: editingProduct.version,
      });
      setEditingProduct(null);
      await onRefresh?.();
    } catch (error) {
      alert(error.message || "تعذر تعديل الصنف. حدّث الصفحة وحاول مرة أخرى.");
      await onRefresh?.();
    } finally {
      setSavingProduct(false);
    }
  };

  const saveLowStockThreshold = async (stock, rawValue) => {
    const threshold = Number(rawValue);
    if (!Number.isFinite(threshold) || threshold < 0) {
      alert("حد التنبيه لازم يكون رقمًا يبدأ من صفر.");
      await onRefresh?.();
      return;
    }
    if (threshold === Number(stock.lowStockThreshold || 0)) return;
    setSavingThresholdId(stock.id);
    try {
      await api.warehouses.updateLowStockThreshold(stock.id, { threshold, version: stock.version });
      await onRefresh?.();
    } catch (error) {
      alert(error.message || "تعذر حفظ حد التنبيه.");
      await onRefresh?.();
    } finally {
      setSavingThresholdId(null);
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
                onClick={() => { setEditingProduct(null); setShowProductForm(true); }}
              >
                <Plus size={18} />
                إنشاء صنف جديد
              </button>
            </div>

            {(showProductForm || editingProduct) && (
              <FormDialog title={editingProduct ? "تعديل الصنف" : "إنشاء صنف جديد"}
                onClose={() => { setShowProductForm(false); setEditingProduct(null); }} busy={savingProduct}>
                <form className="panel form-grid warehouse-product-form warehouses-product-form"
                  onSubmit={editingProduct ? saveProduct : addProduct}>
                  {editingProduct && <p className="muted wide-field">الاسم والأسعار لكل المخازن؛ الكمية في {selectedWarehouse.name} فقط.</p>}
                  {[
                    ["name", "اسم الصنف", "text", 150], ["unit", "الوحدة", "text", 80],
                    ["code", "الكود", "text", 80], ["description", "الوصف", "text", 255],
                    ["purchasePrice", "سعر التاجر اليدوي (عند غياب السعر التلقائي)", "number"], ["wholesalePrice", "سعر الجملة", "number"],
                    ["retailPrice", "سعر القطاعي", "number"], ["quantity", `الكمية في ${selectedWarehouse.name}`, "number"],
                    ["lowStockThreshold", "حد التنبيه عند قرب النفاد", "number"],
                  ].map(([field, label, type, maxLength]) => (
                    <label key={field}>{label}<input
                      autoFocus={field === "name"} type={type} maxLength={maxLength}
                      min={type === "number" ? "0" : undefined}
                      step={type === "number" ? (field === "quantity" || field === "lowStockThreshold" ? "any" : "0.01") : undefined}
                      required={["name", "retailPrice", "quantity"].includes(field)}
                      value={(editingProduct || productForm)[field]}
                      onChange={(event) => editingProduct
                        ? changeProductField(field, event.target.value)
                        : setProductForm((current) => ({ ...current, [field]: event.target.value }))}
                    /></label>
                  ))}
                  <div className="form-actions wide-field">
                    <button className="btn-primary" type="submit" disabled={savingProduct}>
                      {savingProduct ? "جارٍ الحفظ..." : "حفظ"}
                    </button>
                  </div>
                </form>
              </FormDialog>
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
                    <th>حد التنبيه</th>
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
                    <tr
                      key={product.id}
                      className={editingProduct?.stockId === selectedWarehouse.stockItems?.find((row) => row.productId === product.id)?.id ? "warehouse-row-editing" : ""}
                      onClick={(event) => {
                        if (!event.target.closest("button, input, select, a")) openProductEditor(product);
                      }}
                      onKeyDown={(event) => {
                        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                          event.preventDefault();
                          openProductEditor(product);
                        }
                      }}
                      tabIndex={0}
                      aria-label={`تعديل ${product.name}`}
                    >
                      <td>{index + 1}</td>

                      <td>
                        <strong className="warehouse-product-name">
                          {product.name}
                        </strong>
                      </td>

                      <td>{product.unit || "قطعة"}</td>

                      <td>
                        <strong>{getQuantity(selectedWarehouse, product.id)}</strong>
                      </td>
                      <td>{(() => {
                        const stock = selectedWarehouse.stockItems?.find((row) => row.productId === product.id);
                        if (!stock) return "—";
                        return <input
                          className="warehouse-low-stock-input"
                          key={`${stock.id}-${stock.version}`}
                          type="number"
                          min="0"
                          step="any"
                          aria-label={`حد التنبيه للصنف ${product.name}`}
                          title="احفظ القيمة بمغادرة الحقل"
                          defaultValue={stock.lowStockThreshold || 0}
                          disabled={savingThresholdId === stock.id}
                          onBlur={(event) => saveLowStockThreshold(stock, event.target.value)}
                          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                          onClick={(event) => event.stopPropagation()}
                        />;
                      })()}</td>

                      {isAdmin && <td>
                        {(() => {
                          const stock = selectedWarehouse.stockItems?.find((row) => row.productId === product.id);
                          if (!stock) return "—";
                          return editingSupplierId === stock.id ? (
                            supplierOptions.length === 0 ? <span className="muted">لا يوجد تجار جملة متاحون</span> : <select
                              autoFocus
                              aria-label={`تاجر شراء ${product.name}`}
                              value={stock.valuationSupplierId || ""}
                              onChange={(event) => saveSupplier(stock, event.target.value)}
                              onBlur={() => setEditingSupplierId(null)}
                            >
                              <option value="">اختر التاجر</option>
                              {supplierOptions.map((option) => (
                                <option key={option.supplierId} value={option.supplierId}>
                                  {option.supplierName} · {option.price == null ? "سعر يدوي" : money(option.price)}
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
                        return <button type="button" className="btn-secondary warehouse-supplier-button"
                          title="إدخال سعر التاجر اليدوي من تعديل الصنف" onClick={() => openProductEditor(product)}>
                          {stock?.purchaseUnitCost == null ? "أدخل السعر" : money(stock.purchaseUnitCost)}
                          {stock?.valuationStatus === "MANUAL_PRICE" ? " (يدوي)" : ""}
                        </button>;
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
                            title="تعديل بيانات الصنف وكميته"
                            aria-label={`تعديل ${product.name}`}
                            onClick={() => openProductEditor(product)}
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

                      </td>
                    </tr>
                  ))}

                  {localProducts.length === 0 && (
                    <tr>
                      <td colSpan={isAdmin ? 11 : 8}>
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


