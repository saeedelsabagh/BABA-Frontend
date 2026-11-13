import { useEffect, useState } from "react";
import { Alert } from "@mui/material";
import { ArrowLeft, ArrowUpLeft, Eye, EyeOff, LockKeyhole, Mail, UserRound, KeyRound, Layers3, Package, ReceiptText, Users, LoaderCircle } from "lucide-react";
import "./AuthGate.css";
import App from "../App.jsx";
import { api } from "../api/baba.js";
import { clearSession, getUser, getSessionRevision, setSession, subscribeSession } from "../api/authSession.js";
export default function AuthGate() {
 const [user, setUser] = useState(getUser);
 const [register, setRegister] = useState(false);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const [showPassword, setShowPassword] = useState(false);
 const [restoring, setRestoring] = useState(true);
 useEffect(() => {
  let active = true;
  const unsubscribe = subscribeSession(value => { if (active) setUser(value); });
  async function restore() {
   const revision = getSessionRevision();
   try {
    const session = await api.request("/api/auth/session");
    if (active && revision === getSessionRevision()) { if (session?.user) setSession(session); else clearSession(false); }
   } catch (e) { if (active) setError(e.message); }
   finally { if (active) setRestoring(false); }
  }
  restore();
  const onVisible = () => { if (document.visibilityState === "visible" && getUser()) restore(); };
  document.addEventListener("visibilitychange", onVisible);
  return () => { active = false; unsubscribe(); document.removeEventListener("visibilitychange", onVisible); };
 }, []);
 async function submit(event) {
  event.preventDefault(); setBusy(true); setError("");
  const body = Object.fromEntries(new FormData(event.currentTarget).entries());
  try {
   const session = await api.request(register ? "/api/auth/register" : "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
   try { ["baba.activePage", "baba.activeCustomerId", "baba.invoiceForCustomer"].forEach(key => localStorage.removeItem(key)); } catch {}
   setSession(session);
  } catch (e) { setError(e.message); } finally { setBusy(false); }
 }
 async function logout() {
  try { await api.request("/api/auth/logout", { method: "POST" }); clearSession(); }
  catch (e) { setError(e.message); }
 }
 if (restoring) return <main className="baba-session-loading" dir="rtl" role="status"><LoaderCircle className="baba-auth-spinner" size={30} /><span>جارٍ استعادة جلستك…</span></main>;
 if (user) return <>{error && <Alert severity="error" onClose={() => setError("")}>{error}</Alert>}<App key={user.id} currentUser={user} onLogout={logout} /></>;
 return <main className="baba-auth" dir="rtl">
  <section className="baba-auth-brand" aria-label="BABA لإدارة الأعمال">
   <div className="baba-auth-wordmark"><span className="baba-auth-mark"><Layers3 size={24} strokeWidth={1.6} /></span><strong>BABA<span>®</span></strong><span className="baba-auth-brand-caption">نظام إدارة الأعمال</span></div>
   <div className="baba-auth-brand-content">
    <span className="baba-auth-eyebrow"><span /> مساحة واحدة لكل أعمالك</span>
    <h1>كل تفاصيل شغلك.<br /><span>في مكان واحد.</span></h1>
    <p>من أول عميل لآخر فاتورة، خليك متابع شغلك<br className="baba-auth-desktop-break" /> بخطوات أبسط ورؤية أوضح.</p>
    <div className="baba-auth-illustration" aria-hidden="true">
     <div className="baba-auth-orbit" /><div className="baba-auth-orbit baba-auth-orbit-inner" />
     <div className="baba-auth-feature-card baba-auth-feature-back"><Users size={21} /><span>عملاؤك</span><i /><i /></div>
     <div className="baba-auth-feature-card baba-auth-feature-middle"><Package size={21} /><span>مخزونك</span><div className="baba-auth-mini-bars"><i /><i /><i /><i /><i /></div></div>
     <div className="baba-auth-feature-card baba-auth-feature-front"><div><span className="baba-auth-feature-icon"><ReceiptText size={23} /></span><ArrowUpLeft size={18} /></div><strong>شغلك، مترتّب.</strong><span>فواتير · عملاء · مخزون</span><div className="baba-auth-mini-lines"><i /><i /><i /></div></div>
     <span className="baba-auth-illustration-label">صورة أوضح. إدارة أسهل.</span>
    </div>
   </div>
   <div className="baba-auth-brand-bottom"><span>مصمّم لتفاصيل شغلك اليومية</span><span dir="ltr">BABA / WORKSPACE</span></div>
  </section>
  <section className="baba-auth-entry" aria-labelledby="baba-auth-title">
   <div className="baba-auth-entry-top"><span>أهلًا بك في BABA</span><span className="baba-auth-workspace"><span /> بوابة فريق العمل</span></div>
   <div className="baba-auth-form-card">
    <div className="baba-auth-form-icon">{register ? <UserRound size={25} strokeWidth={1.6} /> : <LockKeyhole size={25} strokeWidth={1.6} />}</div>
    <p className="baba-auth-kicker">{register ? "بداية جديدة" : "نكمل شغلنا؟"}</p>
    <h2 id="baba-auth-title">{register ? "انضم لفريق العمل" : "أهلًا برجوعك"}<span>.</span></h2>
    <p className="baba-auth-description">{register ? "بياناتك وكود التسجيل من الأدمن، وتكون جاهز تبدأ." : "سجّل دخولك وتابع كل تفاصيل شغلك من هنا."}</p>
    <form onSubmit={submit} key={register ? "register" : "login"} className="baba-auth-form">
     {error && <Alert severity="error" className="baba-auth-error">{error}</Alert>}
     {register && <div className="baba-auth-field"><label htmlFor="baba-auth-name">الاسم بالكامل</label><div className="baba-auth-input"><UserRound size={19} /><input id="baba-auth-name" name="name" required maxLength={100} autoComplete="name" placeholder="اكتب اسمك" disabled={busy} /></div></div>}
     <div className="baba-auth-field"><label htmlFor="baba-auth-email">البريد الإلكتروني</label><div className="baba-auth-input"><Mail size={19} /><input id="baba-auth-email" name="email" type="email" autoComplete="username" required maxLength={254} placeholder="name@example.com" dir="ltr" disabled={busy} /></div></div>
     <div className="baba-auth-field"><label htmlFor="baba-auth-password">كلمة المرور</label><div className="baba-auth-input"><LockKeyhole size={19} /><input id="baba-auth-password" name="password" type={showPassword ? "text" : "password"} autoComplete={register ? "new-password" : "current-password"} required minLength={register ? 8 : 1} maxLength={register ? 8 : 64} pattern={register ? "(?=.*[A-Za-z])(?=.*[0-9])[A-Za-z0-9]{8}" : undefined} placeholder="أدخل كلمة المرور" dir="ltr" disabled={busy} aria-describedby={register ? "baba-auth-password-hint" : undefined} /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} aria-pressed={showPassword} disabled={busy}>{showPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button></div>{register && <small id="baba-auth-password-hint">8 خانات بالضبط، حروف إنجليزية وأرقام ويحتوي الاثنين.</small>}</div>
     {register && <div className="baba-auth-field"><label htmlFor="baba-auth-code">كود التسجيل<span>من الأدمن</span></label><div className="baba-auth-input"><KeyRound size={19} /><input id="baba-auth-code" name="code" required maxLength={128} autoComplete="off" placeholder="الصق كود التسجيل هنا" dir="ltr" disabled={busy} /></div></div>}
     <button type="submit" className="baba-auth-submit" disabled={busy}>{busy ? <><LoaderCircle size={20} className="baba-auth-spinner" /> جارٍ التنفيذ…</> : <>{register ? "إنشاء حسابي" : "تسجيل الدخول"}<ArrowLeft size={20} /></>}</button>
    </form>
    <div className="baba-auth-switch"><span>{register ? "عندك حساب بالفعل؟" : "أول مرة معانا؟"}</span><button type="button" disabled={busy} onClick={() => { setRegister(!register); setError(""); setShowPassword(false); }}>{register ? "سجّل دخولك" : "انضم بكود تسجيل"}<ArrowLeft size={15} /></button></div>
    <div className="baba-auth-form-note"><LockKeyhole size={14} /><span>الدخول مخصّص للحسابات المصرّح لها</span></div>
   </div>
   <footer className="baba-auth-entry-footer"><span dir="ltr">© {new Date().getFullYear()} BABA. All rights reserved.</span><span className="baba-auth-developer" dir="ltr"><span>Developed by <strong>Saeed Elsabagh</strong></span><a href="tel:01092900216">01092900216</a></span></footer>
  </section>
 </main>;
}
