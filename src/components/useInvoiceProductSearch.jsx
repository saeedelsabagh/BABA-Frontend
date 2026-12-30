import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/baba.jsx";
const empty = [];
export default function useInvoiceProductSearch({ keyword, invoiceType, direction, customerId }) {
 const params = { keyword: keyword.trim(), invoiceType, direction, customerId: customerId || undefined };
 const key = JSON.stringify(params);
 const [result, setResult] = useState({ key: "", items: empty, hasMore: false, page: 0 });
 const [loading, setLoading] = useState(false), [error, setError] = useState("");
 const sequence = useRef(0), controller = useRef(null);
 useEffect(() => {
  const current = ++sequence.current;
  controller.current?.abort();
  const abort = new AbortController(); controller.current = abort;
  setError(""); setResult({ key, items: empty, hasMore: false, page: 0 });
  const allowed = params.keyword && (direction === "SALE" && invoiceType === "SMALL_WHOLESALE" || customerId);
  if (!allowed) { setLoading(false); return; }
  setLoading(true);
  const timer = setTimeout(async () => {
   try {
    const response = await api.products.invoiceOptions({ ...params, page: 0, size: 25 }, { signal: abort.signal });
    if (current === sequence.current && !abort.signal.aborted) setResult({ key, items: response.content || empty, hasMore: Boolean(response.hasNext), page: 0 });
   } catch (e) { if (current === sequence.current && !abort.signal.aborted) setError(e.message); }
   finally { if (current === sequence.current && !abort.signal.aborted) setLoading(false); }
  }, 250);
  return () => { clearTimeout(timer); abort.abort(); controller.current?.abort(); };
 }, [key]);
 const loadMore = useCallback(async () => {
  if (loading || result.key !== key || !result.hasMore) return;
  const current = sequence.current, abort = new AbortController(); controller.current = abort;
  setLoading(true); setError("");
  try {
   const response = await api.products.invoiceOptions({ ...params, page: result.page + 1, size: 25 }, { signal: abort.signal });
   if (current === sequence.current && !abort.signal.aborted) setResult(old => ({ key, items: [...old.items, ...(response.content || [])], hasMore: Boolean(response.hasNext), page: result.page + 1 }));
  } catch (e) { if (current === sequence.current && !abort.signal.aborted) setError(e.message); }
  finally { if (current === sequence.current && !abort.signal.aborted) setLoading(false); }
 }, [key, loading, result]);
 return { items: result.key === key ? result.items : empty, hasMore: result.key === key && result.hasMore, loading, error, loadMore };
}
