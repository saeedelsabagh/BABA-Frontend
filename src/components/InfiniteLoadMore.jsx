import { useCallback, useEffect, useRef, useState } from "react";

export function useBackendInfiniteList(fetchPage, queryKey, pageSize = 25) {
  const [items, setItems] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const requestId = useRef(0);

  const loadPage = useCallback(async (nextPage, reset = false) => {
    if (busy.current && !reset) return;
    busy.current = true;
    setLoading(true);
    setError("");
    const currentRequest = reset ? ++requestId.current : requestId.current;
    try {
      const result = await fetchPage(nextPage, pageSize);
      if (currentRequest !== requestId.current) return;
      setItems((current) => reset ? (result.content || []) : [...current, ...(result.content || [])]);
      setPage(nextPage);
      setTotalCount(Number(result.totalElements || 0));
      setHasMore(Boolean(result.hasNext));
    } catch (cause) {
      if (currentRequest === requestId.current) setError(cause.message || "تعذر تحميل البيانات");
    } finally {
      if (currentRequest === requestId.current) {
        busy.current = false;
        setLoading(false);
      }
    }
  }, [fetchPage, pageSize]);

  useEffect(() => {
    busy.current = false;
    setItems([]);
    loadPage(0, true);
  }, [queryKey, loadPage]);

  const loadMore = useCallback(() => {
    if (hasMore && !busy.current) loadPage(page + 1);
  }, [hasMore, loadPage, page]);
  const reload = useCallback(() => loadPage(0, true), [loadPage]);
  return { items, totalCount, hasMore, loading, error, loadMore, reload };
}

export function useInfiniteList(items = [], resetKey = "", initialCount = 20, step = 20) {
  const [limit, setLimit] = useState(initialCount);
  useEffect(() => setLimit(initialCount), [resetKey, initialCount]);
  const loadMore = useCallback(() => {
    setLimit((current) => Math.min(current + step, items.length));
  }, [items.length, step]);
  return { visibleItems: items.slice(0, limit), hasMore: limit < items.length, loadMore };
}

export default function InfiniteLoadMore({ hasMore, onLoadMore, loadedCount, totalCount, className = "" }) {
  const target = useRef(null);
  useEffect(() => {
    if (!hasMore || !target.current || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) onLoadMore();
    }, { rootMargin: "280px" });
    observer.observe(target.current);
    return () => observer.disconnect();
  }, [hasMore, onLoadMore]);

  return (
    <div ref={target} className={`infinite-load-status ${className}`} aria-live="polite">
      {hasMore ? `عرض ${loadedCount} من ${totalCount} — جاري تحميل المزيد عند الوصول لأسفل القائمة` : `تم عرض ${totalCount} نتيجة`}
    </div>
  );
}
