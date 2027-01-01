import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Search, RefreshCw } from "lucide-react";
import { api } from "../api/baba.jsx";
import InfiniteLoadMore, { useBackendInfiniteList } from "./InfiniteLoadMore.jsx";

const number = (value) => Number(value || 0).toLocaleString("en-US", { maximumFractionDigits: 20 });

export default function LowStock({ warehouses: warehousesProp = [] }) {
  const [search, setSearch] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [fetchedWarehouses, setFetchedWarehouses] = useState([]);
  const warehouses = warehousesProp.length ? warehousesProp : fetchedWarehouses;

  useEffect(() => {
    if (warehousesProp.length) return;
    let active = true;
    api.warehouses.list()
      .then((rows) => { if (active) setFetchedWarehouses(rows || []); })
      .catch(() => {});
    return () => { active = false; };
  }, [warehousesProp.length]);

  const fetchPage = useCallback((page, size) => api.warehouses.lowStockPage({
    page, size, keyword: search.trim(), warehouseId: warehouseId || undefined,
  }), [search, warehouseId]);
  const { items: filtered, totalCount, hasMore, loading, error, loadMore, reload } =
    useBackendInfiniteList(fetchPage, `${search}|${warehouseId}`);

  return (
    <div className="page-stack low-stock-page" dir="rtl">
      <div className="page-heading">
        <div>
          <p className="eyebrow">متابعة المخزون</p>
          <h1><AlertTriangle size={26} /> أصناف قاربت على النفاد</h1>
          <p className="muted">الأصناف التي وصلت كميتها إلى حد التنبيه المحدد في كل مخزن أو أصبحت أقل منه.</p>
        </div>
        <button type="button" className="btn-secondary" onClick={reload} disabled={loading}>
          <RefreshCw size={17} /> تحديث القائمة
        </button>
      </div>

      <section className="panel low-stock-panel">
        <div className="low-stock-toolbar">
          <label className="local-search">
            <Search size={18} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث باسم الصنف أو الكود أو المخزن" />
          </label>
          <select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)} aria-label="تصفية حسب المخزن">
            <option value="">كل المخازن</option>
            {warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
          </select>
          <strong>{totalCount} صنف</strong>
        </div>

        {error && <div className="empty-state">{error}</div>}
        {loading && !filtered.length ? <div className="empty-state">جارٍ تحميل الأصناف...</div> : !error && (
          <div className="table-scroll">
            <table className="low-stock-table">
              <thead><tr><th>#</th><th>الصنف</th><th>الكود</th><th>المخزن</th><th>الكمية الحالية</th><th>حد التنبيه</th><th>النقص عن الحد</th></tr></thead>
              <tbody>
                {filtered.map((item, index) => (
                  <tr key={item.id}>
                    <td>{index + 1}</td>
                    <td><strong>{item.productName}</strong></td>
                    <td>{item.productCode || "—"}</td>
                    <td>{item.warehouseName}</td>
                    <td className="low-stock-current">{number(item.quantity)}</td>
                    <td>{number(item.lowStockThreshold)}</td>
                    <td>{number(Number(item.lowStockThreshold || 0) - Number(item.quantity || 0))}</td>
                  </tr>
                ))}
                {!filtered.length && <tr><td colSpan={7} className="empty-state">مفيش أصناف وصلت لحد التنبيه المحدد.</td></tr>}
              </tbody>
            </table>
            <InfiniteLoadMore hasMore={hasMore} onLoadMore={loadMore} loadedCount={filtered.length} totalCount={totalCount} />
          </div>
        )}
      </section>
    </div>
  );
}
