import FormDialog from "./FormDialog.jsx";
import { useCallback, useState } from "react";
import { Alert, Button, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { api } from "../api/baba.jsx";
import InfiniteLoadMore, { useBackendInfiniteList } from "./InfiniteLoadMore.jsx";
const endpoint = "/api/admin/registration-codes";
export default function RegistrationCodes() {
 const [label, setLabel] = useState("");
 const [newCode, setNewCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
 const [formOpen, setFormOpen] = useState(false);
 const fetchPage = useCallback((page, size) => api.admin.registrationCodesPage({ page, size }), []);
 const { items: rows, totalCount, hasMore, loading: pageLoading, error: pageError, loadMore, reload } =
  useBackendInfiniteList(fetchPage, "registration-codes");
 async function create(event) {
  event.preventDefault(); setBusy(true); setError(""); setNewCode("");
  try {
   const result = await api.request(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ label }) });
   setNewCode(result.code); setLabel(""); await reload(); setFormOpen(false);
  } catch (e) { setError(e.message); } finally { setBusy(false); }
 }
 async function revoke(id) {
  if (!window.confirm("إلغاء الكود؟ سيتوقف إنشاء حسابات جديدة به، وستظل الحسابات الحالية فعالة.")) return;
  setBusy(true); setError("");
  try { await api.request(endpoint + "/" + id, { method: "DELETE" }); setNewCode(""); await reload(); }
  catch (e) { setError(e.message); } finally { setBusy(false); }
 }
 return <Paper dir="rtl" sx={{ p: 3 }}>
  <Typography variant="h5" gutterBottom>أكواد تسجيل الموظفين</Typography>
  <Typography sx={{ mb: 2 }}>كل كود ينشئ حساب عامل واحد فقط، ولا ينتهي قبل استخدامه أو إلغائه.</Typography>
  {(error || pageError) && <Alert severity="error">{error || pageError}</Alert>}
  {newCode && <Alert severity="success" sx={{ my: 2 }}><Typography>انسخ الكود الآن؛ لن يظهر مرة أخرى بعد مغادرة الصفحة.</Typography><TextField fullWidth value={newCode} slotProps={{ input: { readOnly: true }, htmlInput: { dir: "ltr", "aria-label": "الكود الجديد" } }} /></Alert>}
  <Button variant="contained" onClick={() => setFormOpen(true)} sx={{ my: 2 }}>إضافة كود تسجيل</Button>
  <FormDialog open={formOpen} title="توليد كود تسجيل" onClose={() => setFormOpen(false)} busy={busy} maxWidth="sm">{error && <Alert severity="error">{error}</Alert>}<Stack component="form" direction={{ xs: "column", sm: "row" }} spacing={2} onSubmit={create} sx={{ my: 2 }}>
   <TextField label="وصف الكود" value={label} onChange={e => setLabel(e.target.value)} />
   <Button type="submit" variant="contained" disabled={busy}>{busy ? "جارٍ التوليد..." : "توليد كود"}</Button>
   <Button disabled={busy} onClick={() => reload()}>تحديث</Button>
  </Stack></FormDialog>
  <TableContainer><Table><TableHead><TableRow>{["الوصف", "تاريخ الإنشاء", "عدد التسجيلات", "الحالة", "الإجراء"].map(t => <TableCell key={t}>{t}</TableCell>)}</TableRow></TableHead><TableBody>
   {rows.map(row => <TableRow key={row.id}><TableCell>{row.label}</TableCell><TableCell>{new Date(row.createdAt).toLocaleString("ar-EG")}</TableCell><TableCell>{row.useCount}</TableCell><TableCell>{row.useCount > 0 ? "مستخدم" : row.active ? "فعال" : "ملغي"}</TableCell><TableCell><Button color="error" disabled={busy || !row.active} onClick={() => revoke(row.id)}>إلغاء الكود</Button></TableCell></TableRow>)}
   {!rows.length && <TableRow><TableCell colSpan={5}>{pageLoading ? "جارٍ تحميل الأكواد..." : "لا توجد أكواد."}</TableCell></TableRow>}
  </TableBody></Table></TableContainer>
  <InfiniteLoadMore hasMore={hasMore} onLoadMore={loadMore} loadedCount={rows.length} totalCount={totalCount} />
 </Paper>;
}
