import FormDialog from "./FormDialog.jsx";
﻿
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api/baba.jsx";
import InfiniteLoadMore, { useBackendInfiniteList } from "./InfiniteLoadMore.jsx";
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
  `${Number(value || 0).toLocaleString("en-US", { maximumFractionDigits: 20 })} ج.م`;
const emptyProduct = { name: "", unit: "قطعة", code: "", description: "", purchasePrice: "", wholesalePrice: "", retailPrice: "", quantity: "", lowStockThreshold: "0" };
const normalizeName = (name) => name.trim().replace(/\s+/g, " ");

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
  const [savingWarehouse, setSavingWarehouse] = useState(false);
  const [deletingWarehouseId, setDeletingWarehouseId] = useState(null);
  const [removingProductId, setRemovingProductId] = useState(null);
  const [savingSupplierId, setSavingSupplierId] = useState(null);
  const [loadingSupplierId, setLoadingSupplierId] = useState(null);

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

  // جدول أصناف المخزن المختار من الخادم (بحث + infinite scroll).
  const fetchItemsPage = useCallback((page, size) => selectedWarehouseId == null
    ? Promise.resolve({ content: [], totalElements: 0, hasNext: false })
    : api.warehouses.itemsPage(selectedWarehouseId, { page, size, keyword: warehouseSearch.trim() }),
  [selectedWarehouseId, warehouseSearch]);
  const { items: itemRows, totalCount: localTotalCount, hasMore: localHasMore,
    loading: localLoading, error: localError, loadMore: loadMoreLocal, reload: reloadItems } =
    useBackendInfiniteList(fetchItemsPage, `${selectedWarehouseId}|${warehouseSearch}`);

  // Merge each stock row with the product data from props (forms/editing
  // keep using props exactly as before).
  const localProducts = useMemo(() => itemRows.map((row) => {
    const productId = row.productId ?? row.id;
    const product = products.find((item) => String(item.id) === String(productId)) || {};
    const stock = row.productId != null ? row
      : selectedWarehouse?.stockItems?.find((item) => String(item.productId) === String(productId));
    return {
      ...product,
      id: productId,
      name: row.productName || row.name || product.name || "",
      unit: row.unit || product.unit || "قطعة",
      code: row.productCode || row.code || product.code || "",
      description: row.description ?? product.description ?? "",
      purchasePrice: product.purchasePrice ?? row.purchasePrice,
      wholesalePrice: product.wholesalePrice ?? row.wholesalePrice,
      retailPrice: product.retailPrice ?? row.retailPrice,
      stock,
    };
  }), [itemRows, products, selectedWarehouse]);

  // البحث العام عن الصنف في جميع المخازن من الخادم.
  const fetchGlobalPage = useCallback((page, size) => !globalSearch.trim()
    ? Promise.resolve({ content: [], totalElements: 0, hasNext: false })
    : api.products.page({ page, size, keyword: globalSearch.trim() }),
  [globalSearch]);
  const { items: globalRows, totalCount: globalTotalCount, hasMore: globalHasMore,
    loading: globalLoading, error: globalError, loadMore: loadMoreGlobal } =
    useBackendInfiniteList(fetchGlobalPage, globalSearch);
  const globalResults = useMemo(() => globalRows.map((product) => ({
    ...product,
    totalQuantity: product.totalQuantity ?? warehouses.reduce(
      (sum, warehouse) => sum + getQuantity(warehouse, product.id), 0),
    locations: product.locations || warehouses
      .filter((warehouse) => warehouse.stockItems?.some((row) => row.productId === product.id))
      .map((warehouse) => ({
        id: warehouse.id,
        name: warehouse.name,
        quantity: getQuantity(warehouse, product.id),
      })),
  })), [globalRows, warehouses]);

  // عدّادات وقيمة جرد كل مخزن من items/summary.
  const [warehouseSummaries, setWarehouseSummaries] = useState({});
  const loadSummaries = useCallback(async () => {
    if (!warehouses.length) return;
    const entries = await Promise.all(warehouses.map(async (warehouse) => {
      try { return [warehouse.id, await api.warehouses.itemsSummary(warehouse.id)]; }
      catch { return [warehouse.id, null]; }
    }));
    setWarehouseSummaries(Object.fromEntries(entries.filter(([, summary]) => summary)));
  }, [warehouses]);
  useEffect(() => { loadSummaries(); }, [loadSummaries]);
  const reloadLists = useCallback(async () => {
    await Promise.all([reloadItems(), loadSummaries()]);
  }, [reloadItems, loadSummaries]);

  const stockValuation = (warehouse) => {
    const rows = (warehouse?.stockItems || []).filter((row) => Number(row.quantity) > 0);
    return {
      total: rows.reduce((sum, row) => sum + Number(row.stockValue || 0), 0),
      missing: rows.filter((row) => row.stockValue == null).length,
    };
  };
  const valuationFor = (warehouse) => {
    const summary = warehouse ? warehouseSummaries[warehouse.id] : null;
    if (summary) return {
      total: Number(summary.stockValue || 0),
      missing: Number(summary.unvaluedCount || 0),
      inStock: Number(summary.inStockCount || 0),
      itemCount: Number(summary.itemCount || 0),
    };
    return {
      ...stockValuation(warehouse),
      inStock: Object.values(warehouse?.stock || {}).filter((quantity) => Number(quantity) > 0).length,
      itemCount: warehouse?.stockItems?.length || 0,
    };
  };

  const startSupplierEdit = async (stock) => {
    setLoadingSupplierId(stock.id);
    try {
      const options = await api.warehouses.valuationSuppliers(stock.id);
      setSupplierOptions(options);
      setEditingSupplierId(stock.id);
    } catch (error) {
      alert(error.message || "تعذر جلب أسعار التجار");
    } finally {
      setLoadingSupplierId(null);
    }
  };

  const saveSupplier = async (stock, supplierId) => {
    setSavingSupplierId(stock.id);
    try {
      await api.warehouses.setValuationSupplier(stock.id, {
        supplierId: supplierId ? Number(supplierId) : null,
        version: stock.version,
      });
      setEditingSupplierId(null);
      await onRefresh?.();
      await reloadLists();
    } catch (error) {
      alert(error.message || "تعذر حفظ تاجر الصنف");
      await onRefresh?.();
      await reloadLists();
    } finally {
      setSavingSupplierId(null);
    }
  };

  const addWarehouse = async (event) => {
    event.preventDefault();
    const name = warehouseName.trim();
    setSavingWarehouse(true);
    try {
      const warehouse = await api.warehouses.create({ name });
      await onRefresh?.();
      await reloadLists();
      setSelectedWarehouseId(warehouse.id);
      setWarehouseName("");
      setShowWarehouseForm(false);
      setWarehouseSearch("");
    } catch (error) {
      alert(error.message || "تعذر إضافة المخزن");
    } finally {
      setSavingWarehouse(false);
    }
  };

  const addProduct = async (event) => {
    event.preventDefault();
    if (!selectedWarehouse) return alert("اختار مخزن الأول.");
    const name = normalizeName(productForm.name);
    const quantity = productForm.quantity === "" ? null : Number(productForm.quantity);
    const purchasePrice = productForm.purchasePrice === "" ? null : Number(productForm.purchasePrice);
    const wholesalePrice = productForm.wholesalePrice === "" ? null : Number(productForm.wholesalePrice);
    const retailPrice = productForm.retailPrice === "" ? null : Number(productForm.retailPrice);
    const lowStockThreshold = productForm.lowStockThreshold === "" ? null : Number(productForm.lowStockThreshold);
    setSavingProduct(true);
    try {
      await api.warehouses.createProductAndStock(selectedWarehouse.id, {
        name,
        unit: productForm.unit.trim(),
        code: productForm.code.trim() || null,
        description: productForm.description.trim() || null,
        purchasePrice,
        wholesalePrice,
        retailPrice,
        quantity,
        lowStockThreshold,
      });
      await onRefresh?.();
      await reloadLists();
      setProductForm(emptyProduct);
      setShowProductForm(false);
    } catch (error) {
      alert(error.message || "تعذر إضافة الصنف للمخزن");
      await onRefresh?.();
      await reloadLists();
    } finally {
      setSavingProduct(false);
    }
  };

  const openProductEditor = (product) => {
    const stock = product.stock || selectedWarehouse?.stockItems?.find((row) => row.productId === product.id);
    if (!stock) return;
    setShowProductForm(false);
    setEditingProduct({
      stockId: stock.id, productId: product.id, version: stock.version, name: product.name,
      unit: product.unit || "قطعة", code: product.code || "",
      description: product.description || "",
      purchasePrice: product.purchasePrice == null ? "" : String(product.purchasePrice),
      wholesalePrice: product.wholesalePrice == null ? "" : String(product.wholesalePrice),
      retailPrice: product.retailPrice == null ? "" : String(product.retailPrice),
      quantity: stock.quantity == null ? "" : String(stock.quantity),
      lowStockThreshold: stock.lowStockThreshold == null ? "" : String(stock.lowStockThreshold),
    });
  };

  const changeProductField = (field, value) =>
    setEditingProduct((current) => ({ ...current, [field]: value }));

  const saveProduct = async (event) => {
    event.preventDefault();
    const name = normalizeName(editingProduct.name);
    const quantity = editingProduct.quantity === "" ? null : Number(editingProduct.quantity);
    const purchasePrice = editingProduct.purchasePrice === "" ? null : Number(editingProduct.purchasePrice);
    const wholesalePrice = editingProduct.wholesalePrice === "" ? null : Number(editingProduct.wholesalePrice);
    const retailPrice = editingProduct.retailPrice === "" ? null : Number(editingProduct.retailPrice);
    const lowStockThreshold = editingProduct.lowStockThreshold === "" ? null : Number(editingProduct.lowStockThreshold);
    setSavingProduct(true);
    try {
      await api.warehouses.updateProductAndStock(editingProduct.stockId, {
        name, unit: editingProduct.unit.trim(),
        code: editingProduct.code.trim() || null,
        description: editingProduct.description.trim() || null,
        purchasePrice, wholesalePrice, retailPrice, quantity, lowStockThreshold,
        version: editingProduct.version,
      });
      setEditingProduct(null);
      await onRefresh?.();
      await reloadLists();
    } catch (error) {
      alert(error.message || "تعذر تعديل الصنف. حدّث الصفحة وحاول مرة أخرى.");
      await onRefresh?.();
      await reloadLists();
    } finally {
      setSavingProduct(false);
    }
  };

  const saveLowStockThreshold = async (stock, rawValue) => {
    const threshold = rawValue === "" ? null : Number(rawValue);
    if (threshold === (stock.lowStockThreshold == null ? null : Number(stock.lowStockThreshold))) return;
    setSavingThresholdId(stock.id);
    try {
      await api.warehouses.updateLowStockThreshold(stock.id, { threshold, version: stock.version });
      await onRefresh?.();
      await reloadLists();
    } catch (error) {
      alert(error.message || "تعذر حفظ حد التنبيه.");
      await onRefresh?.();
      await reloadLists();
    } finally {
      setSavingThresholdId(null);
    }
  };

  const removeFromWarehouse = async (product) => {
    if (!selectedWarehouse) return;
    if (!window.confirm(`إزالة ${product.name} من ${selectedWarehouse.name}؟ سيتم ضبط الكمية إلى صفر مع الاحتفاظ بحركة المخزون.`)) return;
    const stock = product.stock || selectedWarehouse.stockItems?.find((row) => row.productId === product.id);
    if (!stock) return;
    setRemovingProductId(product.id);
    try {
      await api.warehouses.updateStock(stock.id, {
        warehouseId: selectedWarehouse.id,
        productId: product.id,
        quantity: 0,
        version: stock.version,
      });
      await onRefresh?.();
      await reloadLists();
    } catch (error) {
      alert(error.message || "تعذر إزالة الصنف من المخزن");
    } finally {
      setRemovingProductId(null);
    }
  };

  const deleteWarehouse = async (warehouse) => {
    if (!window.confirm(`حذف المخزن "${warehouse.name}"؟`)) return;
    setDeletingWarehouseId(warehouse.id);
    try {
      await api.warehouses.remove(warehouse.id);
      await onRefresh?.();
      await reloadLists();
      if (selectedWarehouseId === warehouse.id) setSelectedWarehouseId(null);
    } catch (error) {
      alert(error.message || "تعذر حذف المخزن");
    } finally {
      setDeletingWarehouseId(null);
    }
  };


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
        <FormDialog title="إضافة مخزن" onClose={() => setShowWarehouseForm(false)} busy={savingWarehouse}><form
          className="panel form-grid warehouses-form"
          onSubmit={addWarehouse}
        >
          <label>
            اسم المخزن

            <input
              autoFocus
              value={warehouseName}
              onChange={(event) =>
                setWarehouseName(event.target.value)
              }
              placeholder="مثال: المخزن الرئيسي"
            />
          </label>

          <div className="form-actions">
            <button className="btn-primary" type="submit" disabled={savingWarehouse}>
              <Check size={18} />
              {savingWarehouse ? "جارٍ الحفظ..." : "حفظ المخزن"}
            </button>

            <button
              type="button"
              className="btn-secondary"
              disabled={savingWarehouse}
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
                      {valuationFor(warehouse).inStock}{" "}
                      صنف
                      {isAdmin && <> · قيمة الجرد {money(valuationFor(warehouse).total)}
                        {valuationFor(warehouse).missing > 0 && ` · ${valuationFor(warehouse).missing} غير مُقيّم`}</>}
                    </small>
                  </span>

                  <ArrowRight size={19} />
                </button>

                <button
                  type="button"
                  className="small-icon danger-icon"
                  title={deletingWarehouseId === warehouse.id ? "جارٍ حذف المخزن..." : "حذف المخزن"}
                  aria-label={`حذف المخزن ${warehouse.name}`}
                  disabled={deletingWarehouseId === warehouse.id}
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
                {localTotalCount} صنف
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
                    ["name", "اسم الصنف", "text"], ["unit", "الوحدة", "text"],
                    ["code", "الكود", "text"], ["description", "الوصف", "text"],
                    ["purchasePrice", "سعر التاجر اليدوي (عند غياب السعر التلقائي)", "number"], ["wholesalePrice", "سعر الجملة", "number"],
                    ["retailPrice", "سعر القطاعي", "number"], ["quantity", `الكمية في ${selectedWarehouse.name}`, "number"],
                    ["lowStockThreshold", "حد التنبيه عند قرب النفاد", "number"],
                  ].map(([field, label, type]) => (
                    <label key={field}>{label}<input
                      autoFocus={field === "name"} type={type}
                      step={type === "number" ? "any" : undefined}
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
              <strong>قيمة البضاعة في {selectedWarehouse.name}: {money(valuationFor(selectedWarehouse).total)}</strong>
              {valuationFor(selectedWarehouse).missing > 0 && (
                <span>القيمة جزئية: {valuationFor(selectedWarehouse).missing} صنف بدون سعر تاجر محدد.</span>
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
                      className={editingProduct?.stockId === product.stock?.id ? "warehouse-row-editing" : ""}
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
                        <strong>{product.stock?.quantity ?? getQuantity(selectedWarehouse, product.id)}</strong>
                      </td>
                      <td>{(() => {
                        const stock = product.stock;
                        if (!stock) return "—";
                        return <input
                          className="warehouse-low-stock-input"
                          key={`${stock.id}-${stock.version}`}
                          type="number"
                          step="any"
                          aria-label={`حد التنبيه للصنف ${product.name}`}
                          title="احفظ القيمة بمغادرة الحقل"
                          defaultValue={stock.lowStockThreshold ?? ""}
                          disabled={savingThresholdId === stock.id}
                          onBlur={(event) => saveLowStockThreshold(stock, event.target.value)}
                          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                          onClick={(event) => event.stopPropagation()}
                        />;
                      })()}</td>

                      {isAdmin && <td>
                        {(() => {
                          const stock = product.stock;
                          if (!stock) return "—";
                          return editingSupplierId === stock.id ? (
                            supplierOptions.length === 0 ? <span className="muted">لا يوجد تجار جملة متاحون</span> : <select
                              autoFocus
                              aria-label={`تاجر شراء ${product.name}`}
                              disabled={savingSupplierId === stock.id}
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
                              disabled={loadingSupplierId === stock.id}
                              title="تحديد تاجر الشراء لهذا الصنف">
                              {loadingSupplierId === stock.id ? "جارٍ التحميل..." : stock.valuationSupplierName || "حدد التاجر"}
                            </button>
                          );
                        })()}
                      </td>}
                      {isAdmin && <td>{(() => {
                        const stock = product.stock;
                        return <button type="button" className="btn-secondary warehouse-supplier-button"
                          title="إدخال سعر التاجر اليدوي من تعديل الصنف" onClick={() => openProductEditor(product)}>
                          {stock?.purchaseUnitCost == null ? "أدخل السعر" : money(stock.purchaseUnitCost)}
                          {stock?.valuationStatus === "MANUAL_PRICE" ? " (يدوي)" : ""}
                        </button>;
                      })()}</td>}
                      {isAdmin && <td>{(() => {
                        const stock = product.stock;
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
                            title={removingProductId === product.id ? "جارٍ إزالة الصنف..." : "إزالة الصنف من هذا المخزن"}
                            aria-label={`إزالة ${product.name} من المخزن`}
                            disabled={removingProductId === product.id}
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
                          {localError || (localLoading ? "جارٍ تحميل الأصناف..." : "مفيش أصناف مطابقة للبحث في المخزن ده.")}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <InfiniteLoadMore hasMore={localHasMore} onLoadMore={loadMoreLocal} loadedCount={localProducts.length} totalCount={localTotalCount} />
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

                    <td>{product.totalQuantity}</td>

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
                        {globalError || (globalLoading ? "جارٍ البحث..." : "مفيش صنف بالاسم ده.")}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <InfiniteLoadMore hasMore={globalHasMore} onLoadMore={loadMoreGlobal} loadedCount={globalResults.length} totalCount={globalTotalCount} />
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


