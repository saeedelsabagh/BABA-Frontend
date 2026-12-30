import { Button, Stack } from "@mui/material";
import { AlertTriangle, ReceiptText, Users } from "lucide-react";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const money = (n) => `${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 20 })} ج.م`;
const invoiceNet = (invoice) => Number(invoice.total ?? 0);
const itemDiscounts = (invoice) => (invoice.items || []).reduce(
  (sum, item) => sum + Number(item.discount || 0),
  0,
);
const invoiceDiscounts = (invoice) =>
  Number(invoice.discount || 0) + itemDiscounts(invoice);
const invoiceSubtotal = (invoice) => Number(invoice.subtotal ?? invoiceNet(invoice))
  + itemDiscounts(invoice);
const invoiceDate = (value) => {
  if (!value) return null;
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
};

const COLORS = [
  "var(--chart-primary)",
  "var(--chart-secondary)",
  "var(--chart-tertiary)",
];

export default function Dashboard({
  invoices = [],
  customers = [],
  products = [],
  transactions = [],
  returnsWaste = [],
  summary = null,
  onOpenCodes,
  onOpenUsers,
  onOpenBackups,
}) {
  const dashboardInvoices = invoices.filter((invoice) =>
    (invoice.direction || "SALE") === "SALE" && (
    invoice.status === "CONFIRMED" ||
    (invoice.type === "SMALL_WHOLESALE" && invoice.status !== "CANCELLED")),
  );
  const retailInvoices = dashboardInvoices.filter(
    (invoice) => invoice.type === "SMALL_WHOLESALE",
  );
  const bigWholesaleInvoices = dashboardInvoices.filter(
    (invoice) => invoice.type === "BIG_WHOLESALE",
  );
  const mediumWholesaleInvoices = dashboardInvoices.filter(
    (invoice) => invoice.type === "MEDIUM_WHOLESALE",
  );
  const customerCounts = {
    big: Number(summary?.bigCustomers ?? customers.filter((customer) => customer.category === "BIG_WHOLESALE").length),
    medium: Number(summary?.mediumCustomers ?? customers.filter((customer) => customer.category === "MEDIUM_WHOLESALE").length),
  };
  const salesByType = (typeInvoices) =>
    typeInvoices.reduce((sum, invoice) => sum + invoiceNet(invoice), 0);

  const salesBeforeDiscount = summary ? Number(summary.salesBeforeDiscount || 0) : dashboardInvoices.reduce(
    (sum, invoice) => sum + invoiceSubtotal(invoice),
    0,
  );
  const totalDiscount = summary ? Number(summary.totalDiscount || 0) : dashboardInvoices.reduce(
    (sum, invoice) => sum + invoiceDiscounts(invoice),
    0,
  );
  const totalSales = summary ? Number(summary.totalSales || 0) : dashboardInvoices.reduce(
    (sum, invoice) => sum + invoiceNet(invoice),
    0,
  );

  const totalPaid = summary ? Number(summary.totalPaid || 0) : dashboardInvoices.reduce(
    (sum, invoice) => sum + Number(invoice.paid || 0),
    0,
  );
  const totalReceived = summary ? Number(summary.totalReceived || 0) : transactions.reduce(
    (sum, transaction) => sum + (transaction.cashDirection === "IN" ? Number(transaction.amount || 0) : 0), 0,
  );
  const totalDisbursed = summary ? Number(summary.totalDisbursed || 0) : transactions.reduce(
    (sum, transaction) => sum + (transaction.cashDirection === "OUT" ? Number(transaction.amount || 0) : 0), 0,
  );
  const cashDifference = summary ? Number(summary.cashDifference ?? totalReceived - totalDisbursed)
    : totalReceived - totalDisbursed;

  const totalReturns = summary ? Number(summary.totalReturns || 0) : returnsWaste
    .filter((operation) => operation.type === "RETURN")
    .reduce((sum, operation) => sum + Number(operation.totalValue || 0), 0);
  const outstanding = summary ? Number(summary.outstanding || 0) : Math.max(totalSales - totalPaid - totalReturns, 0);
  const totalStockLoss = summary ? Number(summary.totalStockLoss || 0) : returnsWaste
    .filter((operation) => operation.type === "WASTE")
    .reduce((sum, operation) => sum + Number(operation.totalValue || 0), 0);

  const collectionData = [
    { name: "المقبوضات", value: totalReceived },
    { name: "المدفوعات", value: totalDisbursed },
  ];

  // تجميع المبيعات الفعلية حسب الشهر من الفواتير
  const monthNames = [
    "يناير",
    "فبراير",
    "مارس",
    "أبريل",
    "مايو",
    "يونيو",
    "يوليو",
    "أغسطس",
    "سبتمبر",
    "أكتوبر",
    "نوفمبر",
    "ديسمبر",
  ];

  const monthlyData = summary?.monthlySales?.length
    ? summary.monthlySales.map((entry) => ({ month: monthNames[Number(entry.month) - 1], value: Number(entry.value || 0) }))
    : monthNames.map((month, index) => {
    const value = dashboardInvoices.reduce((sum, invoice) => {
      if (!invoice.date) return sum;

      const date = invoiceDate(invoice.date);

      if (
        Number.isNaN(date.getTime()) ||
        date.getFullYear() !== new Date().getFullYear() ||
        date.getMonth() !== index
      ) {
        return sum;
      }

      return sum + invoiceNet(invoice);
    }, 0);

    return { month, value };
  });

  const stats = [
    {
      label: "المبيعات قبل الخصم",
      value: money(salesBeforeDiscount),
      Icon: ReceiptText,
      className: "dashboard-stat-sales",
    },
    {
      label: "المبيعات بعد الخصم",
      value: money(totalSales),
      Icon: ReceiptText,
      className: "dashboard-stat-net-sales",
    },
    {
      label: "إجمالي الخصومات",
      value: money(totalDiscount),
      Icon: ReceiptText,
      className: "dashboard-stat-discounts",
    },
    {
      label: "إجمالي المقبوضات في النظام",
      value: money(totalReceived),
      Icon: ReceiptText,
      className: "dashboard-stat-paid",
    },
    {
      label: "إجمالي المدفوعات",
      value: money(totalDisbursed),
      Icon: ReceiptText,
      className: "dashboard-stat-paid",
    },
    {
      label: "الفرق بين المقبوضات والمدفوعات",
      value: money(cashDifference),
      Icon: ReceiptText,
      className: "dashboard-stat-remaining",
    },
    {
      label: "المتبقي للتحصيل",
      value: money(outstanding),
      Icon: ReceiptText,
      className: "dashboard-stat-remaining",
    },
    {
      label: "عدد العملاء",
      value: (customerCounts.big + customerCounts.medium).toLocaleString("en-US"),
      Icon: Users,
      className: "dashboard-stat-customers",
    },
  ];

  const customerTypeStats = [
    {
      label: "عدد عملاء الجملة الكبير",
      value: customerCounts.big.toLocaleString("en-US"),
      Icon: Users,
      className: "dashboard-stat-customers",
    },
    {
      label: "عدد عملاء الجملة المتوسط",
      value: customerCounts.medium.toLocaleString("en-US"),
      Icon: Users,
      className: "dashboard-stat-customers",
    },
    {
      label: "عدد فواتير القطاعي",
      value: Number(summary?.retailInvoiceCount ?? retailInvoices.length).toLocaleString("en-US"),
      Icon: ReceiptText,
      className: "dashboard-stat-customers",
    },
    {
      label: "مبيعات الجملة الكبير",
      value: money(summary ? summary.bigSales : salesByType(bigWholesaleInvoices)),
      Icon: ReceiptText,
      className: "dashboard-stat-sales",
    },
    {
      label: "مبيعات الجملة المتوسط",
      value: money(summary ? summary.mediumSales : salesByType(mediumWholesaleInvoices)),
      Icon: ReceiptText,
      className: "dashboard-stat-sales",
    },
    {
      label: "مبيعات القطاعي",
      value: money(summary ? summary.retailSales : salesByType(retailInvoices)),
      Icon: ReceiptText,
      className: "dashboard-stat-sales",
    },
  ];

  return (
    <div className="page-stack dashboard-page" dir="rtl">
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mb: 1 }}>
        <Button variant="contained" onClick={onOpenCodes}>أكواد التسجيل</Button>
        <Button variant="outlined" startIcon={<Users size={18} />} onClick={onOpenUsers}>عرض المستخدمين</Button>
        {onOpenBackups && <Button variant="outlined" onClick={onOpenBackups}>النسخ الاحتياطية</Button>}
      </Stack>
      <div className="page-heading dashboard-heading">
        <div>
          <p className="eyebrow">نظرة عامة</p>
          <h1>الرئيسية</h1>
          <p className="muted">ملخص المبيعات والتحصيل وأداء نشاطك التجاري.</p>
        </div>

        <span className="date-chip dashboard-date">
          {new Date().toLocaleDateString("ar-EG", {
            year: "numeric",
            month: "long",
            day: "numeric",
          })}
        </span>
      </div>

      {/* ملخص المؤشرات */}
      <div className="stats-grid dashboard-stats">
        {stats.map(({ label, value, Icon, className }) => (
          <div className={`stat-card dashboard-stat ${className}`} key={label}>
            <div className="stat-top">
              <span>{label}</span>
              <span className="stat-icon">
                <Icon size={22} />
              </span>
            </div>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      <div className="dashboard-loss-summary">
        <div className="stat-card dashboard-stat dashboard-stat-loss">
          <div className="stat-top"><span>إجمالي قيمة الخسائر والتوالف</span><span className="stat-icon"><AlertTriangle size={22} /></span></div>
          <strong>{money(totalStockLoss)}</strong>
        </div>
      </div>

      <section className="panel dashboard-customer-breakdown" aria-label="إحصائيات المبيعات حسب النوع">
        <div className="panel-heading dashboard-panel-heading">
          <h2>إحصائيات الجملة والقطاعي</h2>
        </div>
        <div className="stats-grid three dashboard-type-stats">
          {customerTypeStats.map(({ label, value, Icon, className }) => (
            <div className={`stat-card dashboard-stat ${className}`} key={label}>
              <div className="stat-top">
                <span>{label}</span>
                <span className="stat-icon"><Icon size={22} /></span>
              </div>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      </section>

      {/* الرسوم البيانية */}
      <div className="dashboard-grid dashboard-main-grid">
        <section className="panel chart-panel dashboard-chart-panel">
          <div className="panel-heading dashboard-panel-heading">
            <div>
              <h2>المبيعات الشهرية</h2>
              <p className="muted">
                إجمالي فواتير الجملة والقطاعي لكل شهر في السنة الحالية.
              </p>
            </div>
          </div>

          <div className="chart-wrap dashboard-chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                key={monthlyData.map((item) => item.value).join("-")}
                data={monthlyData}
                margin={{
                  top: 12,
                  right: 12,
                  left: 8,
                  bottom: 4,
                }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="var(--border-color, #e2e8f0)"
                />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12 }}
                  tickMargin={10}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12 }}
                  tickFormatter={(value) =>
                    Number(value).toLocaleString("en-US")
                  }
                  axisLine={false}
                  tickLine={false}
                  width={65}
                />
                <Tooltip
                  formatter={(value) => [money(value), "المبيعات"]}
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid var(--border-color, #e2e8f0)",
                    direction: "rtl",
                  }}
                />
                <Bar
                  dataKey="value"
                  radius={[6, 6, 0, 0]}
                  fill="var(--chart-primary)"
                  maxBarSize={42}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel dashboard-collection-panel">
          <div className="panel-heading dashboard-panel-heading">
            <div>
              <h2>حركة النقدية</h2>
              <p className="muted">المبالغ المستلمة والمدفوعة المسجلة في المعاملات.</p>
            </div>
          </div>

          <div className="chart-wrap dashboard-pie-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart key={`${totalReceived}-${totalDisbursed}`}>
                <Pie
                  data={collectionData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={3}
                  stroke="none"
                >
                  {collectionData.map((item, index) => (
                    <Cell key={item.name} fill={COLORS[index]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => money(value)}
                  contentStyle={{
                    borderRadius: 12,
                    direction: "rtl",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="dashboard-collection-legend">
            {collectionData.map((item, index) => (
              <div className="dashboard-collection-row" key={item.name}>
                <span className={`legend-dot legend-${index}`} />
                <span>{item.name}</span>
                <strong>{money(item.value)}</strong>
              </div>
            ))}
          </div>
        </section>

      </div>
    </div>
  );
}
