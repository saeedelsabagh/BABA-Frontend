import { useCallback, useState } from "react";
import { Alert, Button, Dialog, DialogTitle, DialogContent, DialogActions, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { api } from "../api/baba.jsx";
import { clearSession } from "../api/authSession.js";
import InfiniteLoadMore, { useBackendInfiniteList } from "./InfiniteLoadMore.jsx";
import { Eye, EyeOff, Mail, LockKeyhole, ShieldCheck, X } from "lucide-react";
const passwordPattern = /^(?=.*[A-Za-z])(?=.*[0-9])[A-Za-z0-9]{8}$/;
function CredentialField({ id, label, value, onChange, password = false, hint, required = false, disabled, autoComplete, maxLength, autoFocus }) {
 const [visible, setVisible] = useState(false);
 return <div className="credential-field">
  <label htmlFor={id}>{label}{required && <span className="credential-required"> *</span>}</label>
  <div className="credential-input-wrap">
   <span className="credential-field-icon" aria-hidden="true">{password ? <LockKeyhole size={19} /> : <Mail size={19} />}</span>
   <input id={id} type={password ? visible ? "text" : "password" : "email"} dir="ltr" value={value} onChange={onChange} required={required} disabled={disabled} autoComplete={autoComplete} maxLength={maxLength} autoFocus={autoFocus} aria-describedby={id + "-hint"} spellCheck={false} />
   {password && <button className="credential-eye" type="button" disabled={disabled} onClick={() => setVisible(!visible)} aria-label={(visible ? "إخفاء " : "إظهار ") + label} aria-pressed={visible}>{visible ? <EyeOff size={19} /> : <Eye size={19} />}</button>}
  </div>
  <small id={id + "-hint"}>{hint}</small>
 </div>;
}
export default function UserManagement({ currentUser }) {
 const [busy, setBusy] = useState(false), [error, setError] = useState("");
 const [editing, setEditing] = useState(null), [email, setEmail] = useState("");
 const [newPassword, setNewPassword] = useState(""), [currentPassword, setCurrentPassword] = useState("");
 const [editError, setEditError] = useState(""), [success, setSuccess] = useState("");
 const fetchPage = useCallback((page, size) => api.admin.usersPage({ page, size }), []);
 const { items: users, totalCount, hasMore, loading: pageLoading, error: pageError, loadMore, reload } =
  useBackendInfiniteList(fetchPage, "users");
 function openEditor(user) {
  setEditing(user); setEmail(user.email); setNewPassword(""); setCurrentPassword(""); setEditError(""); setSuccess("");
 }
 function closeEditor() { if (busy) return; setEditing(null); setNewPassword(""); setCurrentPassword(""); setEditError(""); }
 async function save(event) {
  event.preventDefault(); setEditError("");
  if (newPassword && !passwordPattern.test(newPassword)) { setEditError("الباسورد الجديد 8 خانات بالضبط، حروف إنجليزية وأرقام ويحتوي الاثنين."); return; }
  setBusy(true);
  try {
   await api.request("/api/admin/users/" + editing.id + "/credentials", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: email.trim(), newPassword, currentPassword }) });
   const self = editing.id === currentUser.id;
   setEditing(null); setNewPassword(""); setCurrentPassword("");
   if (self) { window.alert("تم تحديث بياناتك. سجّل الدخول بالبيانات الجديدة."); clearSession(); return; }
   setSuccess("تم تحديث بيانات المستخدم وإلغاء جلساته القديمة."); await reload();
  } catch (e) { setEditError(e.message); } finally { setBusy(false); }
 }
 async function remove(user) {
  if (!window.confirm("حذف حساب " + user.email + " نهائيًا من قاعدة البيانات؟ سيفقد الوصول للنظام، ولا يمكن التراجع من هنا.")) return;
  setBusy(true); setError(""); setSuccess("");
  try { await api.request("/api/admin/users/" + user.id, { method: "DELETE" }); await reload(); }
  catch (e) { setError(e.message); } finally { setBusy(false); }
 }
 return <Paper className="user-management-page" dir="rtl" sx={{ p: { xs: 2, sm: 3 } }}>
  <Typography variant="h5" gutterBottom>إدارة المستخدمين</Typography>
  <Typography sx={{ mb: 2 }}>تعديل الإيميل أو الباسورد يلغي جلسات الحساب القديمة. الحذف يزيل حساب الدخول، والفواتير والسجلات التجارية تظل محفوظة.</Typography>
  {(error || pageError) && <Alert severity="error">{error || pageError}</Alert>}
  {success && <Alert severity="success">{success}</Alert>}
  <Button disabled={busy} onClick={() => reload()}>تحديث</Button>
  <TableContainer><Table><TableHead><TableRow>{["الاسم", "البريد الإلكتروني", "نوع الحساب", "الإجراء"].map(t => <TableCell key={t}>{t}</TableCell>)}</TableRow></TableHead><TableBody>
   {users.map(user => <TableRow key={user.id}><TableCell>{user.name}</TableCell><TableCell>{user.email}</TableCell><TableCell>{user.role === "ADMIN" ? "أدمن" : "عامل"}</TableCell><TableCell><Stack direction="row" spacing={1}><Button disabled={busy} onClick={() => openEditor(user)}>تعديل بيانات الدخول</Button><Button color="error" disabled={busy || user.id === currentUser.id} onClick={() => remove(user)}>حذف نهائي</Button></Stack></TableCell></TableRow>)}
   {!users.length && <TableRow><TableCell colSpan={4}>{pageLoading ? "جارٍ تحميل المستخدمين..." : "لا يوجد مستخدمون."}</TableCell></TableRow>}
  </TableBody></Table></TableContainer>
  <InfiniteLoadMore hasMore={hasMore} onLoadMore={loadMore} loadedCount={users.length} totalCount={totalCount} />
  <Dialog className="credentials-dialog" open={Boolean(editing)} onClose={closeEditor} fullWidth maxWidth="sm" dir="rtl" aria-labelledby="credentials-title">
   <div className="credentials-header">
    <div className="credentials-heading-icon"><ShieldCheck size={25} /></div>
    <div><DialogTitle id="credentials-title" sx={{ p: 0, fontSize: { xs: 18, sm: 21 }, fontWeight: 800 }}>تعديل بيانات الدخول</DialogTitle><p>{editing?.name} · {editing?.role === "ADMIN" ? "حساب أدمن" : "حساب عامل"}</p></div>
    <button type="button" className="credentials-close" onClick={closeEditor} disabled={busy} aria-label="إغلاق النافذة"><X size={21} /></button>
   </div>
   <form onSubmit={save} className="credentials-form">
    <DialogContent>
     {editError && <Alert severity="error" sx={{ mb: 2 }}>{editError}</Alert>}
     <div className="credentials-section-title">بيانات الحساب</div>
     <CredentialField key={"email-" + editing?.id} id="credential-email" label="إيميل تسجيل الدخول" required autoFocus value={email} onChange={e => setEmail(e.target.value)} disabled={busy} autoComplete="off" hint="الإيميل المستخدم لتسجيل الدخول إلى الحساب." />
     <CredentialField key={"new-" + editing?.id} id="credential-new-password" label="كلمة المرور الجديدة" password value={newPassword} onChange={e => setNewPassword(e.target.value)} disabled={busy} maxLength={8} autoComplete="new-password" hint="اتركها فارغة لو هتغيّر الإيميل فقط." />
     <div className="credential-password-rules" aria-live="polite">
      <span className={newPassword.length === 8 ? "valid" : ""}>8 خانات بالضبط</span><span className={/[A-Za-z]/.test(newPassword) ? "valid" : ""}>حروف إنجليزية</span><span className={/[0-9]/.test(newPassword) ? "valid" : ""}>أرقام</span>
     </div>
     <div className="credentials-confirm-section">
      <div className="credentials-section-title">تأكيد هويتك كأدمن</div>
      <CredentialField key={"current-" + editing?.id} id="credential-current-password" label="كلمة مرور حسابك الحالي" password required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} disabled={busy} autoComplete="current-password" hint="اكتب باسورد حسابك أنت، حتى لو بتعدّل بيانات عامل." />
     </div>
     <p className="credentials-session-note"><ShieldCheck size={17} />بعد الحفظ، الحساب المعدّل هيحتاج يسجّل دخول من جديد.</p>
    </DialogContent>
    <DialogActions><Button onClick={closeEditor} disabled={busy} variant="outlined">إلغاء</Button><Button type="submit" variant="contained" disabled={busy || !currentPassword || (email.trim() === editing?.email && !newPassword)}>{busy ? "جارٍ الحفظ…" : "حفظ التغييرات"}</Button></DialogActions>
   </form>
  </Dialog>
 </Paper>;
}
