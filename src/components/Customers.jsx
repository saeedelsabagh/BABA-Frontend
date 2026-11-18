import FormDialog from "./FormDialog.jsx";
﻿import { MuiInput } from "./MuiControls.jsx";
import { api } from "../api/baba.js";
import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from "@mui/material";

import { useCallback, useState } from "react";
import { Plus, Search, Pencil, Trash2, X, Tags } from "lucide-react";
import InfiniteLoadMore, { useBackendInfiniteList } from "./InfiniteLoadMore.jsx";

const money = (n) => `${Number(n || 0).toLocaleString("en-US")} ج.م`;

export default function Customers({ customers, setCustomers, onOpenCustomer, onRefresh, currentUser }) {
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [hiddenCustomers, setHiddenCustomers] = useState(null);

  const [form, setForm] = useState({
    name: "",
    phone: "",
    address: "",
    bankName: "",
    bankAccountNumber: "",
    vodafoneCashNumber: "",
    orangeCashNumber: "",
    etisalatCashNumber: "",
    wePayNumber: "",
    instaPayAddress: "",
    otherWalletName: "",
    otherWalletNumber: "",
    category: "MEDIUM_WHOLESALE",
    adminOnly: false, hasFixedPrices: false,
  });

  const fetchCustomerPage = useCallback((page, size) => api.customers.page({
    page, size, keyword: search.trim(), wholesaleOnly: true,
  }), [search]);
  const { items: visibleItems, totalCount, hasMore, loading: pageLoading, error: pageError, loadMore, reload } =
    useBackendInfiniteList(fetchCustomerPage, search);
  const filtered = visibleItems;

  const add = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        bankName: form.bankName.trim() || null,
        bankAccountNumber: form.bankAccountNumber.trim() || null,
        vodafoneCashNumber: form.vodafoneCashNumber.trim() || null,
        orangeCashNumber: form.orangeCashNumber.trim() || null,
        etisalatCashNumber: form.etisalatCashNumber.trim() || null,
        wePayNumber: form.wePayNumber.trim() || null,
        instaPayAddress: form.instaPayAddress.trim() || null,
        otherWalletName: form.otherWalletName.trim() || null,
        otherWalletNumber: form.otherWalletNumber.trim() || null,
        category: form.category,
        hasFixedPrices: form.category === "BIG_WHOLESALE" && form.hasFixedPrices,
        ...(currentUser?.role === "ADMIN" ? { adminOnly: Boolean(form.adminOnly) } : {}),
      };
      const saved = editingCustomer
        ? await api.customers.update(editingCustomer.id, payload)
        : await api.customers.create(payload);
      setCustomers((previous) => editingCustomer
        ? previous.map((customer) => customer.id === saved.id ? saved : customer)
        : [...previous, saved]);
      await onRefresh?.();
      await reload();
      setEditingCustomer(null);
      setForm({ name: "", phone: "", address: "", bankName: "", bankAccountNumber: "", vodafoneCashNumber: "", orangeCashNumber: "", etisalatCashNumber: "", wePayNumber: "", instaPayAddress: "", otherWalletName: "", otherWalletNumber: "", category: "MEDIUM_WHOLESALE", adminOnly: false, hasFixedPrices: false });
      setShowForm(false);
      if (saved.category === "BIG_WHOLESALE") {
        await onOpenCustomer(saved, "prices");
      }
    } catch (error) {
      alert(error.message || "تعذر حفظ بيانات العميل. حاول مرة أخرى.");
    }
  };

  const edit = (customer) => {
    setEditingCustomer(customer);
    setForm({
      name: customer.name || "",
      phone: customer.phone || "",
      address: customer.address || "",
      bankName: customer.bankName || "",
      bankAccountNumber: customer.bankAccountNumber || "",
      vodafoneCashNumber: customer.vodafoneCashNumber || "",
      orangeCashNumber: customer.orangeCashNumber || "",
      etisalatCashNumber: customer.etisalatCashNumber || "",
      wePayNumber: customer.wePayNumber || "",
      instaPayAddress: customer.instaPayAddress || "",
      otherWalletName: customer.otherWalletName || "",
      otherWalletNumber: customer.otherWalletNumber || "",
      category: customer.category,
      hasFixedPrices: Boolean(customer.hasFixedPrices),
      adminOnly: Boolean(customer.adminOnly),
    });
    setShowForm(true);
  };

  const cancelForm = () => {
    setEditingCustomer(null);
    setShowForm(false);
    setForm({ name: "", phone: "", address: "", bankName: "", bankAccountNumber: "", vodafoneCashNumber: "", orangeCashNumber: "", etisalatCashNumber: "", wePayNumber: "", instaPayAddress: "", otherWalletName: "", otherWalletNumber: "", category: "MEDIUM_WHOLESALE", adminOnly: false, hasFixedPrices: false });
  };

  const remove = async (id) => {
    if (!window.confirm("إخفاء العميل من القائمة؟ ستبقى فواتيره ومعاملاته وسجلاته محفوظة، ويمكن استرجاعه لاحقًا.")) return;
    try {
      await api.customers.remove(id);
      setCustomers((prev) => prev.filter((customer) => customer.id !== id));
      await onRefresh?.();
      await reload();
      if (hiddenCustomers !== null) setHiddenCustomers(await api.customers.hidden());
    } catch (error) {
      alert(error.message || "تعذر حذف العميل. حاول مرة أخرى.");
    }
  };
  const toggleHidden = async () => {
    if (hiddenCustomers !== null) return setHiddenCustomers(null);
    try { setHiddenCustomers(await api.customers.hidden()); }
    catch (error) { alert(error.message || "تعذر تحميل العملاء المخفيين."); }
  };
  const restoreCustomer = async (id) => {
    try {
      await api.customers.restore(id);
      setHiddenCustomers(await api.customers.hidden());
      await reload();
      await onRefresh?.();
    } catch (error) { alert(error.message || "تعذر استرجاع العميل."); }
  };
  const totalBalance = filtered.reduce(
    (sum, customer) => sum + Number(customer.balance || 0),
    0,
  );

  return (
    <div className="page-stack customers-page">
      <div className="page-heading customers-heading">
        <div>
          <p className="eyebrow">إدارة العملاء</p>
          <h1>العملاء</h1>
          <p className="muted">عرض بيانات العملاء وأرصدتهم وأسعارهم المخصصة.</p>
        </div>

        <Button
          type="button"
          className="btn-primary"
          onClick={() => { if (showForm) cancelForm(); else setShowForm(true); }}
        >
          <Plus size={19} />
          {showForm ? (editingCustomer ? "إلغاء التعديل" : "إلغاء الإضافة") : "إضافة عميل جديد"}
        </Button>
      </div>

      {currentUser?.role === "ADMIN" && <section className="panel">
        <Button type="button" className="btn-secondary" onClick={toggleHidden}>
          {hiddenCustomers === null ? "عرض العملاء المخفيين" : "إخفاء قائمة العملاء المخفيين"}
        </Button>
        {hiddenCustomers !== null && <div className="page-stack">
          {hiddenCustomers.length === 0 ? <p className="muted">لا يوجد عملاء مخفيون.</p>
            : hiddenCustomers.map((customer) => <div key={customer.id} className="row-actions">
              <span>{customer.name}</span>
              <Button type="button" className="btn-secondary" onClick={() => restoreCustomer(customer.id)}>استرجاع</Button>
            </div>)}
        </div>}
      </section>}

      {showForm && (
        <FormDialog title={editingCustomer ? "تعديل بيانات العميل" : "إضافة عميل جديد"} onClose={cancelForm}><form className="panel form-grid customers-form" onSubmit={add}>
          <label>
            اسم العميل
            <MuiInput
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="اسم العميل"
            />
          </label>

          <label>
            رقم الهاتف
            <MuiInput
              type="tel"
              dir="ltr"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="01xxxxxxxxx"
            />
          </label>

          <label>
            العنوان
            <MuiInput
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="عنوان العميل"
            />
          </label>
          <div className="customer-category-field">
            <span>نوع العميل</span>
            <div className="form-actions" role="group" aria-label="نوع العميل">
              <Button
                type="button"
                className={form.category === "BIG_WHOLESALE" ? "btn-primary" : "btn-secondary"}
                aria-pressed={form.category === "BIG_WHOLESALE"}
                onClick={() => setForm({ ...form, category: "BIG_WHOLESALE", hasFixedPrices: form.category === "BIG_WHOLESALE" ? form.hasFixedPrices : true })}
              >
                عميل جملة كبير
              </Button>
              <Button
                type="button"
                className={form.category === "MEDIUM_WHOLESALE" ? "btn-primary" : "btn-secondary"}
                aria-pressed={form.category === "MEDIUM_WHOLESALE"}
                onClick={() => setForm({ ...form, category: "MEDIUM_WHOLESALE", hasFixedPrices: false })}
              >
                عميل جملة متوسط
              </Button>
            </div>
          </div>

          {form.category === "BIG_WHOLESALE" && (
            <label className="customer-fixed-prices-toggle">
              <input
                type="checkbox"
                checked={Boolean(form.hasFixedPrices)}
                onChange={(event) => setForm({ ...form, hasFixedPrices: event.target.checked })}
              />
              للعميل قائمة أسعار ثابتة خاصة
              <small className="muted">لو فعّلتها هتظهر صفحة الأسعار الثابتة، وفواتيره هتستخدم الأسعار المسجلة له تلقائيًا.</small>
            </label>
          )}

          

          

          

          <div className="customer-payment-fields">
            <h3>بيانات الحسابات والمحافظ الإلكترونية</h3>
            <label>اسم البنك<MuiInput value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} placeholder="اسم البنك" /></label>
            <label>رقم الحساب البنكي<MuiInput dir="ltr" value={form.bankAccountNumber} onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })} placeholder="رقم الحساب" /></label>
            <label>فودافون كاش<MuiInput type="tel" dir="ltr" value={form.vodafoneCashNumber} onChange={(e) => setForm({ ...form, vodafoneCashNumber: e.target.value })} placeholder="رقم المحفظة" /></label>
            <label>أورنج كاش<MuiInput type="tel" dir="ltr" value={form.orangeCashNumber} onChange={(e) => setForm({ ...form, orangeCashNumber: e.target.value })} placeholder="رقم المحفظة" /></label>
            <label>اتصالات كاش<MuiInput type="tel" dir="ltr" value={form.etisalatCashNumber} onChange={(e) => setForm({ ...form, etisalatCashNumber: e.target.value })} placeholder="رقم المحفظة" /></label>
            <label>WE Pay<MuiInput type="tel" dir="ltr" value={form.wePayNumber} onChange={(e) => setForm({ ...form, wePayNumber: e.target.value })} placeholder="رقم المحفظة" /></label>
            <label>عنوان إنستا باي<MuiInput dir="ltr" value={form.instaPayAddress} onChange={(e) => setForm({ ...form, instaPayAddress: e.target.value })} placeholder="رقم الهاتف أو عنوان الدفع" /></label>
            <label>اسم محفظة أخرى<MuiInput value={form.otherWalletName} onChange={(e) => setForm({ ...form, otherWalletName: e.target.value })} placeholder="اسم المحفظة" /></label>
            <label>رقم المحفظة الأخرى<MuiInput type="tel" dir="ltr" value={form.otherWalletNumber} onChange={(e) => setForm({ ...form, otherWalletNumber: e.target.value })} placeholder="رقم المحفظة" /></label>
          </div>
          {currentUser?.role === "ADMIN" && <label className="customer-privacy-option">
            <input type="checkbox" checked={Boolean(form.adminOnly)} onChange={event => setForm({ ...form, adminOnly: event.target.checked })} />
            <span><strong>هذا العميل خاص بالأدمن</strong><small>العامل لن يرى العميل أو فواتيره أو معاملاته أو بياناته المرتبطة.</small></span>
          </label>}
          <div className="form-actions customers-form-actions">
            <Button type="submit" className="btn-primary">
              {editingCustomer ? "حفظ التعديلات" : "حفظ العميل"}
            </Button>

            <Button
              type="button"
              className="btn-secondary"
              onClick={cancelForm}
            >
              <X size={17} />
              إلغاء
            </Button>
          </div>
        </form></FormDialog>
      )}

      <section className="panel customers-panel">
        <div className="table-toolbar customers-toolbar">
          <div className="local-search customers-search">
            <Search size={20} />

            <MuiInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث باسم العميل أو الهاتف..."
              aria-label="البحث عن عميل"
            />

            {search && (
              <Button
                type="button"
                className="customers-clear-search"
                title="مسح البحث"
                aria-label="مسح البحث"
                onClick={() => setSearch("")}
              >
                <X size={17} />
              </Button>
            )}
          </div>

          <span className="muted customers-count">{totalCount} عميل</span>
        </div>

        <div className="table-scroll customers-table-scroll">
          <Table className="customers-table">
            <TableHead>
              <TableRow>
                <TableCell>م</TableCell>
                <TableCell>اسم العميل</TableCell>
                <TableCell>نوع العميل</TableCell>
                <TableCell>رقم الهاتف</TableCell>
                <TableCell>رصيد الحساب المسجل</TableCell>
                <TableCell>الإجراءات</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {pageError && <TableRow><TableCell colSpan={6} className="error-message">{pageError}</TableCell></TableRow>}
              {visibleItems.map((customer, index) => (
                <TableRow key={customer.id} hover onClick={() => onOpenCustomer(customer)} sx={{ cursor: "pointer" }}>
                  <TableCell>{index + 1}</TableCell>

                  <TableCell>
                    <strong className="customer-name">{customer.name}</strong>
                    {currentUser?.role === "ADMIN" && customer.adminOnly && <small className="customer-private-badge">خاص بالأدمن</small>}
                  </TableCell>

                  <TableCell>
                    {customer.category === "BIG_WHOLESALE" ? "جملة كبير" : customer.category === "MEDIUM_WHOLESALE" ? "جملة متوسط" : "قطاعي"}
                  </TableCell>
                  <TableCell dir="ltr" className="customer-phone">
                    {customer.phone || "—"}
                  </TableCell>

                  <TableCell>
                    <strong className="customer-balance">
                      {money(customer.balance)}
                    </strong>
                  </TableCell>

                  <TableCell>
                    <div className="row-actions customers-row-actions">
                      <Button
                        type="button"
                        className="small-icon"
                        title="تعديل بيانات العميل"
                        aria-label="تعديل بيانات العميل"
                        onClick={(event) => { event.stopPropagation(); edit(customer); }}
                      >
                        <Pencil size={18} />
                      </Button>

                      {customer.category === "BIG_WHOLESALE" && (
                        <Button
                          type="button"
                          className="small-icon"
                          title="الأسعار الثابتة للعميل"
                          aria-label="الأسعار الثابتة للعميل"
                          onClick={(event) => { event.stopPropagation(); onOpenCustomer(customer, "prices"); }}
                        >
                          <Tags size={18} />
                        </Button>
                      )}

                      {currentUser?.role === "ADMIN" && <Button
                        type="button"
                        className="small-icon danger-icon"
                        title="إخفاء العميل"
                        aria-label="إخفاء العميل"
                        onClick={(event) => { event.stopPropagation(); remove(customer.id); }}
                      >
                        <Trash2 size={19} />
                      </Button>}
                    </div>
                  </TableCell>
                </TableRow>
              ))}

              {filtered.length === 0 && !pageLoading && (
                <TableRow>
                  <TableCell colSpan={6} className="empty-state">
                    مفيش عملاء مطابقين للبحث.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {pageLoading && <p className="muted" role="status">جارٍ تحميل العملاء...</p>}
        <InfiniteLoadMore hasMore={hasMore} onLoadMore={loadMore} loadedCount={visibleItems.length} totalCount={totalCount} />

        <div className="table-summary customers-summary">
          <div>
            <span>إجمالي المتبقي للعملاء المحمّلين</span>
            <strong>{money(totalBalance)}</strong>
          </div>
        </div>
      </section>
    </div>
  );
}





