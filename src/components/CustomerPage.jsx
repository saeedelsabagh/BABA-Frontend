import { useEffect, useState } from "react";
import { Button } from "@mui/material";
import { api } from "../api/baba.jsx";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import {
  User,
  Plus,
  Phone,
  Mail,
  Wallet,
  CreditCard,
  ArrowRight,
  ReceiptText,
  Tags,
  TrendingUp,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";
const money = (n) => `${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 20 })} ج.م`;

export default function CustomerPage({
  customer,
  invoices = [],
  invoiceSummary = null,
  transactionSummary = null,
  accountEntries = [],
  onBack,
  onOpenPrices,
  onAddInvoice,
}) {
  // أول صفحة من ledger/page تكفي للبطاقات: purchasesTotal + currentBalance.
  const [ledgerSummary, setLedgerSummary] = useState(null);
  useEffect(() => {
    setLedgerSummary(null);
    if (!customer?.id) return undefined;
    let active = true;
    api.customers.ledgerPage(customer.id, { page: 0, size: 25 })
      .then((result) => { if (active) setLedgerSummary(result); })
      .catch(() => { if (active) setLedgerSummary(null); });
    return () => { active = false; };
  }, [customer?.id]);

  if (!customer) {
    return (
      <div className="panel empty-state">اختار عميل من صفحة العملاء الأول.</div>
    );
  }

  const customerInvoices = invoices.filter(
    (invoice) => String(invoice.customerId || "") === String(customer.id) && invoice.status !== "CANCELLED",
  );
  const paymentDetails = [
    ["البنك", customer.bankName],
    ["رقم الحساب البنكي", customer.bankAccountNumber],
    ["فودافون كاش", customer.vodafoneCashNumber],
    ["أورنج كاش", customer.orangeCashNumber],
    ["اتصالات كاش", customer.etisalatCashNumber],
    ["WE Pay", customer.wePayNumber],
    ["إنستا باي", customer.instaPayAddress],
    [customer.otherWalletName || "محفظة أخرى", customer.otherWalletNumber],
  ].filter(([, value]) => value);

  const invoiceTotal = invoiceSummary ? Number(invoiceSummary.invoiceTotal || 0) : customerInvoices.filter((invoice) => !invoice.isReturn).reduce(
    (sum, invoice) => sum + Number(invoice.total || 0),
    0,
  );
  const returnTotal = invoiceSummary ? Number(invoiceSummary.returnTotal || 0) : customerInvoices.filter((invoice) => invoice.isReturn).reduce(
    (sum, invoice) => sum + Number(invoice.total || 0),
    0,
  );
  const netInvoiceTotal = invoiceTotal - returnTotal;
  const purchaseTotal = ledgerSummary
    ? Number(ledgerSummary.purchasesTotal || 0)
    : accountEntries.filter((entry) => entry.kind === "PURCHASE")
      .reduce((sum, entry) => sum + Number(entry.credit || 0), 0);
  const accountNet = ledgerSummary
    ? Number(ledgerSummary.currentBalance || 0)
    : Number(accountEntries.at(-1)?.balance || 0);
  const paidTotal = invoiceSummary ? Number(invoiceSummary.paidTotal || 0) : customerInvoices.reduce(
    (sum, invoice) => sum + Number(invoice.paid || 0),
    0,
  );
  const invoiceRemaining = Math.max(accountNet, 0);
  const receiptTotal = Number(transactionSummary?.received || 0);
  const transactionCount = Number(transactionSummary?.count || 0);
  const paymentRate = netInvoiceTotal > 0 ? Math.min(100, Math.round((paidTotal / netInvoiceTotal) * 100)) : null;
  const hasHistory = Number(invoiceSummary?.invoiceCount ?? customerInvoices.length) > 0
    || transactionCount > 0 || purchaseTotal > 0;
  const rating = !hasHistory
    ? { label: "بيانات غير كافية", tone: "neutral", description: "سجّل فواتير أو معاملات للعميل عشان يظهر تقييم واقعي." }
    : netInvoiceTotal <= 0
      ? { label: "تعامل شراء", tone: "neutral", description: "تابع المستحقات والمدفوعات للتاجر من صافي الحساب وسجل الفواتير." }
    : (paymentRate !== null && paymentRate >= 90 && invoiceRemaining <= 0)
      ? { label: "عميل ملتزم", tone: "good", description: "نسبة السداد مرتفعة ومفيش رصيد متبقّي مسجل." }
      : (paymentRate !== null && paymentRate >= 60)
        ? { label: "متابعة عادية", tone: "medium", description: "فيه سداد مسجل، لكن راجع الفواتير والرصيد قبل تحديد موقف العميل." }
        : { label: "يحتاج متابعة", tone: "needs", description: "راجع المبالغ المتبقية ومواعيد السداد مع العميل." };
  const paymentChart = [
    { name: "المسدّد", value: paidTotal },
    { name: "المتبقي من فواتير البيع", value: Math.max(netInvoiceTotal - paidTotal, 0) },
  ];
  const transactionChart = [
    { name: "صافي الفواتير", value: netInvoiceTotal },
    { name: "التحصيلات", value: receiptTotal },
    { name: "الرصيد المتبقي", value: invoiceRemaining },
  ];
  const chartColors = ["#16845b", "#e8a23a"];

  return (
    <div className="page-stack customer-profile-page">
      <Button
        type="button"
        className="back-button customer-profile-back"
        onClick={onBack}
      >
        <ArrowRight size={19} />
        الرجوع للعملاء
      </Button>

      <div className="page-heading customer-profile-heading">
        <div className="customer-profile-title">
          <p className="eyebrow">ملف العميل</p>

          <h1>{customer.name}</h1>

          <p className="muted">
            بيانات العميل والفواتير والمعاملات المرتبطة به.
          </p>
        </div>

        <div className="row-actions customer-profile-actions">
          <Button type="button" className="btn-primary" onClick={onAddInvoice}><Plus size={17} /> إضافة فاتورة</Button>
          {customer.category === "BIG_WHOLESALE" && (
            <Button
              type="button"
              className="btn-secondary"
              onClick={onOpenPrices}
            >
              <Tags size={18} />
              الأسعار الثابتة
            </Button>
          )}

          <span className="status status-success">نشط</span>
        </div>
      </div>

      <div className="stats-grid customer-profile-stats">
        <div className="stat-card customer-profile-stat">
          <div className="stat-top"><span>صافي الحساب</span><Wallet size={21} /></div>
          <strong>{money(Math.abs(accountNet))}</strong>
          <span>{accountNet < 0 ? "علينا للتاجر" : accountNet > 0 ? "لنا عند العميل" : "الحساب متعادل"}</span>
        </div>
        <div className="stat-card customer-profile-stat">
          <div className="stat-top"><span>مشترياتنا منه</span><ReceiptText size={21} /></div>
          <strong>{money(purchaseTotal)}</strong>
          <span>فواتير الشراء المؤكدة</span>
        </div>
        <div className="stat-card customer-profile-stat">
          <div className="stat-top"><span>إجمالي فواتير البيع</span><ReceiptText size={21} /></div>
          <strong>{money(invoiceTotal)}</strong>
          <span>{Number(invoiceSummary?.invoiceCount ?? customerInvoices.filter((invoice) => !invoice.isReturn).length)} فاتورة بيع</span>
        </div>
        <div className="stat-card customer-profile-stat customer-profile-return-stat">
          <div className="stat-top"><span>إجمالي المرتجعات</span><ReceiptText size={21} /></div>
          <strong>− {money(returnTotal)}</strong>
          <span>{Number(invoiceSummary?.returnCount ?? customerInvoices.filter((invoice) => invoice.isReturn).length)} عملية مرتجع</span>
        </div>
        <div className="stat-card customer-profile-stat">
          <div className="stat-top"><span>الصافي بعد المرتجعات</span><Wallet size={21} /></div>
          <strong>{money(netInvoiceTotal)}</strong>
          <span>إجمالي البيع مطروحًا منه المرتجعات</span>
        </div>
        <div className="stat-card customer-profile-stat">
          <div className="stat-top"><span>إجمالي المقبوضات</span><TrendingUp size={21} /></div>
          <strong>{money(receiptTotal)}</strong>
          <span>كل معاملات الاستلام المسجلة لهذا الشخص</span>
        </div>
        <div className="stat-card customer-profile-stat">
          <div className="stat-top"><span>المتبقي لنا عنده</span><Wallet size={21} /></div>
          <strong>{money(invoiceRemaining)}</strong>
          <span>صافي البيع والشراء والمعاملات</span>
        </div>
        <div className="stat-card customer-profile-stat">
          <div className="stat-top"><span>عدد المعاملات</span><ReceiptText size={21} /></div>
          <strong>{transactionCount}</strong>
          <span>تحصيلات وحركات مسجلة</span>
        </div>
      </div>

      <section className={`panel customer-health-panel customer-health-${rating.tone}`}>
        <div className="customer-health-icon">
          {rating.tone === "good" ? <ShieldCheck size={24} /> : <AlertCircle size={24} />}
        </div>
        <div className="customer-health-copy">
          <div className="customer-health-title">
            <h2>مؤشر تعامل العميل</h2>
            <span className={`customer-health-badge ${rating.tone}`}>{rating.label}</span>
          </div>
          <p>{rating.description}</p>
          <small>التقييم إرشادي ويعتمد على البيانات المسجلة في النظام، وليس حكمًا نهائيًا على العميل.</small>
        </div>
      </section>

      <div className="customer-analytics-grid">
        <section className="panel">
          <div className="panel-heading">
            <div><h2>حالة سداد الفواتير</h2><p className="muted">مقارنة المبالغ المسددة بالمتبقية.</p></div>
          </div>
          {netInvoiceTotal > 0 ? (
            <>
              <div className="chart-wrap customer-analytics-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart key={paymentChart.map((item) => item.value).join("-")}>
                    <Pie data={paymentChart} dataKey="value" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={3}>
                      {paymentChart.map((entry, index) => <Cell key={entry.name} fill={chartColors[index]} />)}
                    </Pie>
                    <Tooltip formatter={(value) => money(value)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="customer-chart-legend">
                {paymentChart.map((item, index) => (
                  <div key={item.name}><span className={`customer-legend-dot dot-${index}`} />{item.name}<strong>{money(item.value)}</strong></div>
                ))}
              </div>
            </>
          ) : <div className="empty-state">لا توجد فواتير كفاية لعرض الرسم البياني.</div>}
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div><h2>ملخص التعامل المالي</h2><p className="muted">الفواتير والتحصيلات والرصيد المسجل.</p></div>
          </div>
          <div className="chart-wrap customer-analytics-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart key={transactionChart.map((item) => item.value).join("-")} data={transactionChart} margin={{ top: 10, right: 8, left: 8, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11 }} width={55} axisLine={false} tickLine={false} />
                <Tooltip formatter={(value) => money(value)} />
                <Bar dataKey="value" name="القيمة" fill="#3478df" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="customer-receipt-note">إجمالي التحصيلات المسجلة: <strong>{money(receiptTotal)}</strong></div>
        </section>
      </div>

      <section className="panel customer-profile-details">
        <div className="customer-profile-section-heading">
          <h2>بيانات العميل</h2>
        </div>

        <div className="detail-grid customer-profile-detail-grid">
          <div className="customer-profile-detail-item"><User size={20} /><span className="customer-profile-detail-label">الاسم</span><strong>{customer.name || "غير مسجل"}</strong></div>
          <div className="customer-profile-detail-item"><Phone size={20} /><span className="customer-profile-detail-label">رقم الهاتف</span><strong>{customer.phone || "غير مسجل"}</strong></div>
          <div className="customer-profile-detail-item"><CreditCard size={20} /><span className="customer-profile-detail-label">نوع العميل</span><strong>{customer.category === "BIG_WHOLESALE" ? "جملة كبير" : customer.category === "MEDIUM_WHOLESALE" ? "جملة متوسط" : "قطاعي"}</strong></div>
          <div className="customer-profile-detail-item"><Mail size={20} /><span className="customer-profile-detail-label">العنوان</span><strong>{customer.address || "غير مسجل"}</strong></div>
          <div className="customer-profile-detail-item"><Wallet size={20} /><span className="customer-profile-detail-label">صافي الفواتير والمعاملات</span><strong>{money(accountNet)}</strong></div>
        </div>
      </section>

      {paymentDetails.length > 0 && (
        <section className="panel customer-payment-details-panel">
          <div className="customer-profile-section-heading">
            <h2>الحسابات البنكية والمحافظ</h2>
          </div>
          <div className="customer-payment-display">
            {paymentDetails.map(([label, value]) => (
              <div className="customer-payment-detail" key={label}>
                <span>{label}</span>
                <strong dir="ltr">{value}</strong>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}


