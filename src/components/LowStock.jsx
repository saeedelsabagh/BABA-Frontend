import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Search, RefreshCw } from "lucide-react";
import { api } from "../api/baba.jsx";

const number = (value) => Number(value || 0).toLocaleString("en-US", { maximumFractionDigits: 20 });

export default function LowStock() {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [warehouse, setWarehouse] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadItems = async () => {
    setLoading(true);
    setError("");
    try {
      setItems(await api.warehouses.lowStockItems());
    } catch (cause) {
      setError(cause.message || "تعذر تحميل الأصناف التي قاربت على النفاد.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadItems(); }, []);

  const warehouses = useMemo(() => [...new Set(items.map((item) => item.warehouseName).filter(Boolean))], [items]);
  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return items.filter((item) => {
      const matchesText = !term || `${item.productName || ""} ${item.productCode || ""} ${item.warehouseName || ""}`.toLocaleLowerCase().includes(term);
      return matchesText && (!warehouse || item.warehouseName === warehouse);
    });
  }, [items, search, warehouse]);

  return (
    <div className="page-stack low-stock-page" dir="rtl">
      <div className="page-heading">
        <div>
          <p className="eyebrow">متابعة المخزون</p>
          <h1><AlertTriangle size={26} /> أصناف قاربت على النفاد</h1>
          <p className="muted">الأصناف التي وصلت كميتها إلى حد التنبيه المحدد في كل مخزن أو أصبحت أقل منه.</p>
        </div>
        <button type="button" className="btn-secondary" onClick={loadItems} disabled={loading}>
          <RefreshCw size={17} /> تحديث القائمة
        </button>
      </div>

      <section className="panel low-stock-panel">
        <div className="low-stock-toolbar">
          <label className="local-search">
            <Search size={18} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث باسم الصنف أو الكود أو المخزن" />
          </label>
          <select value={warehouse} onChange={(event) => setWarehouse(event.target.value)} aria-label="تصفية حسب المخزن">
            <option value="">كل المخازن</option>
            {warehouses.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <strong>{filtered.length} صنف</strong>
        </div>

        {error && <div className="empty-state">{error}</div>}
        {loading ? <div className="empty-state">جارٍ تحميل الأصناف...</div> : !error && (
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
          </div>
        )}
      </section>
    </div>
  );
}
