import { useEffect, useRef, useState } from "react";
import { api } from "../api/baba.jsx";
import { MuiInput, MuiSelect } from "./MuiControls.jsx";

export default function InvoicePicker({ customerId, value, onSelect }) {
  const [keyword, setKeyword] = useState("");
  const [options, setOptions] = useState([]);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    if (!customerId) { setOptions([]); setHasMore(false); setPage(0); return undefined; }
    const currentRequest = ++requestId.current;
    const timer = setTimeout(() => {
      api.invoices.page({ customerId, status: "CONFIRMED", keyword, page: 0, size: 25 })
        .then((result) => {
          if (currentRequest !== requestId.current) return;
          setOptions(result.content || []);
          setPage(0);
          setHasMore(Boolean(result.hasNext));
          setError("");
        })
        .catch(() => { if (currentRequest === requestId.current) setError("تعذر تحميل الفواتير"); });
    }, 200);
    return () => clearTimeout(timer);
  }, [customerId, keyword]);

  const loadMore = async () => {
    if (!customerId || !hasMore || loadingMore) return;
    const currentRequest = requestId.current;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const result = await api.invoices.page({ customerId, status: "CONFIRMED", keyword, page: nextPage, size: 25 });
      if (currentRequest !== requestId.current) return;
      setOptions((current) => [...current, ...(result.content || [])]);
      setPage(nextPage);
      setHasMore(Boolean(result.hasNext));
      setError("");
    } catch {
      if (currentRequest === requestId.current) setError("تعذر تحميل المزيد من الفواتير");
    } finally {
      setLoadingMore(false);
    }
  };

  return <>
    <label>ابحث عن فاتورة للربط<MuiInput value={keyword} disabled={!customerId}
      onChange={(event) => setKeyword(event.target.value)} placeholder="رقم الفاتورة" /></label>
    <label>الفاتورة المرتبطة<MuiSelect value={String(value || "")} disabled={!customerId}
      onChange={(event) => onSelect(options.find((invoice) => String(invoice.id) === event.target.value) || null)}>
      <option value="">بدون فاتورة — دفعة على الحساب</option>
      {value && !options.some((invoice) => String(invoice.id) === String(value))
        && <option value={value}>فاتورة #{value}</option>}
      {options.map((invoice) => <option key={invoice.id} value={invoice.id}>
        {invoice.direction === "PURCHASE" ? "شراء" : "بيع"} · {invoice.invoiceNumber}
      </option>)}
    </MuiSelect>{error && <small className="error-message">{error}</small>}</label>
    {hasMore && (
      <button type="button" className="btn-secondary" onClick={loadMore} disabled={loadingMore}>
        {loadingMore ? "جارٍ التحميل..." : "عرض المزيد"}
      </button>
    )}
  </>;
}
