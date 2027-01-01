import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Card, CardContent, FormControlLabel, Stack, Switch, Typography } from "@mui/material";
import { backups, directoryHandle, saveDirectoryHandle, saveVerifiedBackup } from "../api/backups.jsx";
import InfiniteLoadMore, { useInfiniteList } from "./InfiniteLoadMore.jsx";

const formatSize = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export default function BackupManagement({ active, onOpen, accountKey }) {
  const [ready, setReady] = useState(false);
  const [auto, setAuto] = useState(false);
  const [pending, setPending] = useState([]);
  const [all, setAll] = useState([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const autoRef = useRef(false);
  const readyRef = useRef(false);
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    const [nextPending, nextAll] = await Promise.all([backups.pending(), backups.all()]);
    if (mounted.current) { setPending(nextPending); setAll(nextAll); }
    return nextPending;
  }, []);

  const process = useCallback(async (items, enabled) => {
    if (!enabled || running.current || !items.length) return;
    const directory = await directoryHandle(accountKey);
    if (!directory || await directory.queryPermission({ mode: "readwrite" }) !== "granted") {
      if (mounted.current) setMessage("اسمح بالوصول إلى مجلد النسخ من الصفحة لاستكمال التنزيل التلقائي.");
      return;
    }
    running.current = true;
    if (mounted.current) setBusy(true);
    try {
      for (const entry of items) await saveVerifiedBackup(entry, directory, accountKey);
      await refresh();
      if (mounted.current) setMessage("اكتمل تنزيل النسخ والتحقق منها.");
    } catch (error) {
      if (mounted.current) setMessage(error.message || "تعذر تنزيل نسخة احتياطية.");
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [refresh, accountKey]);

  useEffect(() => {
    mounted.current = true;
    let stopped = false;
    const poll = async () => {
      try {
        const items = await refresh();
        if (!stopped) await process(items, autoRef.current);
      } catch (error) {
        if (!stopped) setMessage(error.message || "تعذر قراءة قائمة النسخ.");
      }
    };
    backups.register().then(async state => {
      if (stopped) return;
      setReady(true);
      readyRef.current = true;
      setAuto(state.autoDownload);
      autoRef.current = state.autoDownload;
      await poll();
    }).catch(() => { if (!stopped) setMessage("إدارة النسخ غير مفعّلة على الخادم حاليًا."); });
    const timer = setInterval(() => { if (!document.hidden && readyRef.current) poll(); }, 60000);
    const visible = () => { if (!document.hidden && readyRef.current) poll(); };
    document.addEventListener("visibilitychange", visible);
    return () => { stopped = true; mounted.current = false; readyRef.current = false; clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
  }, [process, refresh]);

  const chooseDirectory = async () => {
    if (!window.showDirectoryPicker) { setMessage("المتصفح لا يدعم حفظ النسخ تلقائيًا في مجلد. استخدم Chrome أو Edge حديثًا."); return; }
    setBusy(true);
    try {
      const directory = await window.showDirectoryPicker({ mode: "readwrite" });
      await saveDirectoryHandle(directory, accountKey);
      await backups.preference(true);
      setAuto(true); autoRef.current = true;
      setMessage("تم تفعيل التنزيل التلقائي لهذا الجهاز.");
      await process(pending, true);
    } catch (error) { setMessage(error.message || "لم يتم اختيار مجلد."); }
    finally { if (!running.current) setBusy(false); }
  };

  const toggleAuto = async (enabled) => {
    if (enabled) return chooseDirectory();
    setBusy(true);
    try { await backups.preference(false); setAuto(false); autoRef.current = false; }
    catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };

  const downloadOne = async (entry) => {
    setBusy(true);
    let directory = await directoryHandle(accountKey);
    if (!directory || await directory.queryPermission({ mode: "readwrite" }) !== "granted") {
      if (!window.showDirectoryPicker) { setBusy(false); setMessage("المتصفح لا يدعم التنزيل الآمن إلى مجلد. استخدم Chrome أو Edge حديثًا."); return; }
      try {
        directory = await window.showDirectoryPicker({ mode: "readwrite" });
      } catch (error) { setBusy(false); setMessage(error.message || "لم يتم اختيار مجلد."); return; }
      await saveDirectoryHandle(directory, accountKey);
    }
    try { await saveVerifiedBackup(entry, directory, accountKey); await refresh(); setMessage("اكتمل الحفظ والتحقق من الملف."); }
    catch (error) { setMessage(error.message || "فشل التنزيل."); }
    finally { setBusy(false); }
  };

  const { visibleItems: visibleBackups, hasMore: hasMoreBackups, loadMore: loadMoreBackups } =
    useInfiniteList(all, "", 20, 20);

  if (!active) return ready && pending.length > 0 ? (
    <Alert severity="info" action={<Button onClick={onOpen}>عرض النسخ</Button>} sx={{ mb: 2 }}>
      لديك {pending.length} نسخة احتياطية لم تُنزّل على هذا الجهاز.
    </Alert>
  ) : null;

  return <div className="page-stack" dir="rtl">
    <div className="page-heading"><div><h1>النسخ الاحتياطية</h1><p className="muted">النسخ المؤكدة فقط؛ تُحفظ على هذا الجهاز بعد التحقق من الحجم والبصمة.</p></div></div>
    {message && <Alert severity="info" onClose={() => setMessage("")}>{message}</Alert>}
    <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems="center">
      <FormControlLabel control={<Switch checked={auto} disabled={!ready || busy} onChange={(_, value) => toggleAuto(value)} />} label="تنزيل تلقائي عند فتح الموقع" />
      <Button variant="outlined" onClick={chooseDirectory} disabled={!ready || busy}>اختيار مجلد الحفظ</Button>
      <Button variant="outlined" onClick={() => refresh().catch(error => setMessage(error.message))} disabled={!ready || busy}>تحديث القائمة</Button>
    </Stack>
    <Typography variant="body2">غير منزّلة على هذا الجهاز: {pending.length}. المتاح بحسب سياسة الاحتفاظ: {all.length} نسخ.</Typography>
    <Stack spacing={1}>
      {visibleBackups.map(entry => {
        const waiting = pending.some(item => item.name === entry.name);
        return <Card key={entry.name} variant="outlined"><CardContent>
          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} spacing={1}>
            <div><Typography sx={{ overflowWrap: "anywhere" }}>{entry.name}</Typography><Typography variant="body2" color="text.secondary">{formatSize(entry.sizeBytes)} · {entry.localAvailable ? "محليًا وعلى R2" : "على R2"} · {waiting ? "لم تُنزّل" : "مُنزلّة"}</Typography></div>
            {waiting && <Button variant="contained" disabled={busy} onClick={() => downloadOne(entry)}>تنزيل</Button>}
          </Stack>
        </CardContent></Card>;
      })}
    </Stack>
    <InfiniteLoadMore hasMore={hasMoreBackups} onLoadMore={loadMoreBackups} loadedCount={visibleBackups.length} totalCount={all.length} />
  </div>;
}
