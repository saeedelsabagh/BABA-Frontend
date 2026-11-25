import UserManagement from "./components/UserManagement.jsx";
import RegistrationCodes from "./components/RegistrationCodes.jsx";
import BackupManagement from "./components/BackupManagement.jsx";
import { Button } from "@mui/material";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  LayoutDashboard,
  Users,
  Package,
  Factory,
  Tags,
  ReceiptText,
  ArrowLeftRight,
  ChartNoAxesCombined,
  Search,
  Bell,
  ChevronDown,
  Menu,
  ShoppingCart,
  Plus,
  LogOut,
  RotateCcw,
  ClipboardList,
  AlertTriangle,
} from "lucide-react";

import Dashboard from "./components/Dashboard.jsx";
import Customers from "./components/Customers.jsx";
import CustomerPage from "./components/CustomerPage.jsx";
import CustomerInvoices from "./components/CustomerInvoices.jsx";
import CustomerTransactions from "./components/CustomerTransactions.jsx";
import ProductsPage from "./components/ProductsPage.jsx";
import FixedPrices from "./components/FixedPrices.jsx";
import AllInvoices from "./components/AllInvoices.jsx";
import DraftInvoices from "./components/DraftInvoices.jsx";
import InvoiceCreate from "./components/InvoiceCreate";
import Transactions from "./components/Transactions.jsx";
import RetailSales from "./components/Sales.jsx";
import RetailSalesInvoices from "./components/RetailSalesInvoice.jsx";
import ExternalManufacturing from "./components/ExternalManufacturing.jsx";
import ReturnsWaste from "./components/ReturnsWaste.jsx";
import StockMovements from "./components/StockMovements.jsx";
import LowStock from "./components/LowStock.jsx";
import { api } from "./api/baba.js";
import { toInvoiceView } from "./api/invoices.js";
import { createTransaction, updateTransaction, updateCustomerTransaction, listCustomerTransactions, createCustomerTransaction } from "./api/transactions.js";

const nav = [
  ["الرئيسية", "dashboard", LayoutDashboard],
  ["العملاء", "customers", Users],
  ["المخازن", "warehouses", Package],  ["قرب النفاد", "low-stock", AlertTriangle],
  ["حركات المخزون", "stock-movements", ClipboardList],
  ["المرتجعات", "returns-waste", RotateCcw],

  ["التصنيع", "external-manufacturing", Factory],
  ["فواتير الجمله", "invoices", ReceiptText],
  ["المسودات", "draft-invoices", ReceiptText],
  ["إضافة فاتورة", "invoice-create", Plus],
  ["المعاملات", "transactions", ArrowLeftRight],
  ["اضافه فاتوره", "retail-sales", ShoppingCart],
  ["فواتير القطاعي", "retail-sales-invoices", ReceiptText],
  ["تسجيل الخروج", "logout", LogOut],
];

const customerPageKeys = ["customer-detail", "customer-prices", "customer-invoices", "customer-transactions"];
const backupManagementEnabled = import.meta.env.VITE_BACKUP_MANAGEMENT_ENABLED === "true";
const validPageKeys = new Set([...nav.map(([, key]) => key), ...customerPageKeys, "backup-management"]);
const readSavedPage = () => {
  try {
    const saved = localStorage.getItem("baba.activePage");
    return validPageKeys.has(saved) ? saved : "dashboard";
  } catch { return "dashboard"; }
};
const readSavedCustomerId = () => {
  try { return localStorage.getItem("baba.activeCustomerId") || ""; }
  catch { return ""; }
};

export default function App({ currentUser, onLogout }) {
  const isAdmin = currentUser?.role === "ADMIN";
  const [page, updatePage] = useState(() => {
    const saved = readSavedPage();
    if (saved === "backup-management" && !backupManagementEnabled) return isAdmin ? "dashboard" : "customers";
    return !isAdmin && ["dashboard", "stock-movements", "registration-codes", "user-management", "backup-management"].includes(saved) ? "customers" : saved;
  });
  const setPage = (nextPage) => {
    updatePage(!backupManagementEnabled && nextPage === "backup-management" ? "dashboard"
      : !isAdmin && ["dashboard", "stock-movements", "registration-codes", "user-management", "backup-management"].includes(nextPage) ? "customers" : nextPage);
  };
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState(readSavedCustomerId);
  const [invoiceForCustomer, setInvoiceForCustomer] = useState(() => {
    try { return localStorage.getItem("baba.invoiceForCustomer") === "true"; }
    catch { return false; }
  });
  const [pricesCustomer, setPricesCustomer] = useState(null);
  const [invoiceToEdit, setInvoiceToEdit] = useState(null);
  const [invoiceEditReturnPage, setInvoiceEditReturnPage] = useState("invoices");
  useEffect(() => {
    if (page !== "invoice-create" && page !== "retail-sales") setInvoiceToEdit(null);
  }, [page]);
  const [mobileNav, setMobileNav] = useState(false);

  const [customerInvoiceSummary, setCustomerInvoiceSummary] = useState(null);
  const [operationInvoices, setOperationInvoices] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [customerPrices, setCustomerPrices] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [returnsWaste, setReturnsWaste] = useState([]);
  const [dashboardSummary, setDashboardSummary] = useState(null);
  const [invoicePaymentSummary, setInvoicePaymentSummary] = useState({});
  const [customerTransactions, setCustomerTransactions] = useState([]);
  const [customerAccountEntries, setCustomerAccountEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const initialLoadStarted = useRef(false);

  const refreshData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const needsProducts = [ "warehouses", "stock-movements", "external-manufacturing", "returns-waste", "customer-prices", "prices"].includes(page);
      const needsWarehouses = [ "warehouses", "stock-movements", "external-manufacturing", "returns-waste", "customer-prices", "prices"].includes(page);
      const needsStocks = [ "warehouses", "external-manufacturing", "returns-waste", "customer-prices", "prices"].includes(page);
      const needsCustomers = ["retail-sales", "returns-waste", "customer-prices", "prices", "invoice-create", "transactions"].includes(page);
      const needsProductPrices = [ "warehouses"].includes(page);
      const needsCustomerPrices = [ "customer-prices", "prices"].includes(page);
      const needsOperations = page === "invoices";

      const [productRows, warehouseRows, productPriceRows, customerPriceRows, customerPage, operations, summary, lowStockTotal] = await Promise.all([
        needsProducts ? api.products.list() : Promise.resolve(null),
        needsWarehouses ? api.warehouses.list() : Promise.resolve(null),
        needsProductPrices ? api.productPrices.list() : Promise.resolve([]),
        needsCustomerPrices ? api.customerPrices.list() : Promise.resolve(null),
        needsCustomers ? api.customers.page({ page: 0, size: 100 }) : Promise.resolve(null),
        needsOperations ? api.returnsWaste.list() : Promise.resolve(null),
        page === "dashboard" ? api.dashboard.summary() : Promise.resolve(null),
        api.warehouses.lowStockCount().catch(() => null),
      ]);

      if (productRows) {
        const nextProducts = productRows.map((product) => {
          const mediumPrice = productPriceRows.find((price) => price.productId === product.id && price.category === "MEDIUM_WHOLESALE");
          const smallPrice = productPriceRows.find((price) => price.productId === product.id && price.category === "SMALL_WHOLESALE");
          return {
            ...product,
            unit: product.unit || "قطعة",
            wholesalePrice: Number(mediumPrice?.price ?? product.wholesalePrice ?? 0),
            retailPrice: Number(smallPrice?.price ?? product.wholesalePrice ?? 0),
            price: Number(mediumPrice?.price ?? product.wholesalePrice ?? 0),
          };
        });
        setProducts(nextProducts);
      }
      if (warehouseRows) {
        const stockRows = needsStocks
          ? await Promise.all(warehouseRows.map((warehouse) => api.warehouses.stocks(warehouse.id)))
          : warehouseRows.map(() => []);
        setWarehouses(warehouseRows.map((warehouse, index) => {
          const rows = stockRows[index] || [];
          return { ...warehouse, stockItems: rows, stock: Object.fromEntries(rows.map((row) => [row.productId, row.quantity])) };
        }));
      }
      if (customerPage) setCustomers(customerPage.content || []);
      if (customerPriceRows) setCustomerPrices(customerPriceRows.map((price) => ({
        ...price, customer: price.customerName, product: price.productName,
      })));
      if (summary) setDashboardSummary(summary);
      if (lowStockTotal !== null) setLowStockCount(Number(lowStockTotal || 0));
      if (needsOperations) {
        const returnInvoices = operations.filter((operation) => operation.type === "RETURN" || operation.type === "WASTE").map((operation) => ({
          id: `return-${operation.id}`, invoiceNumber: operation.operationNumber, isReturn: true, isWaste: operation.type === "WASTE",
          direction: "RETURN", type: operation.invoiceType || "SMALL_WHOLESALE", status: "CONFIRMED",
          customerId: operation.customerId, customer: operation.customerName || (operation.type === "WASTE" ? "تالف داخلي" : "عميل قطاعي"),
          customerName: operation.customerName || "", date: operation.operationDate,
          createdAt: `${operation.operationDate}T00:00:00`, total: operation.type === "WASTE" && operation.customerId ? Number(operation.soldUnitPrice || 0) * Number(operation.quantity || 0) : Number(operation.totalValue || 0), paid: 0, discount: 0,
          notes: operation.notes || "", items: [{ id: `return-item-${operation.id}`, productId: operation.productId,
            warehouseId: operation.warehouseId, name: operation.productName, productName: operation.productName,
            qty: Number(operation.quantity || 0), quantity: Number(operation.quantity || 0),
            price: operation.customerId ? Number(operation.soldUnitPrice || 0) : Number(operation.totalValue || 0) / Math.max(1, Number(operation.quantity || 0)), unitPrice: operation.customerId ? Number(operation.soldUnitPrice || 0) : Number(operation.totalValue || 0) / Math.max(1, Number(operation.quantity || 0)),
            lineTotal: operation.type === "WASTE" && operation.customerId ? Number(operation.soldUnitPrice || 0) * Number(operation.quantity || 0) : Number(operation.totalValue || 0), discount: 0, notes: operation.notes || "" }],
        }));
        setOperationInvoices(returnInvoices.sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))));
      }
      if (page === "transactions") setTransactions([]);
      if (page === "dashboard") setInvoicePaymentSummary({});

      const customerContextActive = customerPageKeys.includes(page)
        || (page === "invoice-create" && invoiceForCustomer);
      const customerIdToRefresh = customerContextActive
        ? selectedCustomer?.id || selectedCustomerId
        : null;
      if (customerIdToRefresh) {
        const refreshedCustomer = await api.customers.get(customerIdToRefresh).catch(() => null);
        if (refreshedCustomer) {
          setSelectedCustomer(refreshedCustomer);
          setSelectedCustomerId(String(refreshedCustomer.id));
          setPricesCustomer((current) => current?.id === refreshedCustomer.id ? refreshedCustomer : current);
          if (["customer-detail", "customer-transactions"].includes(page)) {
            setCustomerTransactions(await listCustomerTransactions(refreshedCustomer.id));
          }
          if (page === "customer-detail") {
            setCustomerAccountEntries(await api.customers.ledger(refreshedCustomer.id));
          }
          if (page === "customer-detail") {
            setCustomerInvoiceSummary(await api.invoices.customerSummary(refreshedCustomer.id));
          }
        } else {
          setSelectedCustomer(null);
          setSelectedCustomerId("");
          setPricesCustomer(null);
          setCustomerTransactions([]);
          setCustomerAccountEntries([]);
          setCustomerInvoiceSummary(null);
        }
      }
    } catch (error) {
      console.error("Could not load backend data", error);
      setLoadError(error.message || "تعذر الاتصال بالخادم. تأكد من تشغيل الباك إند وحاول مرة أخرى.");
    } finally {
      setLoading(false);
    }
  }, [selectedCustomer?.id, selectedCustomerId, page, invoiceForCustomer]);

  useEffect(() => {
    if (!initialLoadStarted.current) {
      initialLoadStarted.current = true;
      refreshData();
    } else refreshData();
  }, [page, refreshData]);
  useEffect(() => {
    try { localStorage.setItem("baba.activePage", page); } catch { /* storage may be unavailable */ }
  }, [page]);
  useEffect(() => {
    try {
      if (selectedCustomerId) localStorage.setItem("baba.activeCustomerId", selectedCustomerId);
      else localStorage.removeItem("baba.activeCustomerId");
    } catch { /* storage may be unavailable */ }
  }, [selectedCustomerId]);
  useEffect(() => {
    try { localStorage.setItem("baba.invoiceForCustomer", String(invoiceForCustomer)); }
    catch { /* storage may be unavailable */ }
  }, [invoiceForCustomer]);
  useEffect(() => {
    if (!loading && customerPageKeys.includes(page) && !selectedCustomer) setPage("customers");
  }, [loading, page, selectedCustomer]);
  const addTransaction = async (payload, receiptFile) => {
    const savedTransaction = await createTransaction(payload, receiptFile);
    setTransactions((previous) => [savedTransaction, ...previous]);
    await refreshData();
    return savedTransaction;
  };
  const editTransaction = async (id, payload, receiptFile) => {
    const saved = await updateTransaction(id, payload, receiptFile);
    await refreshData();
    return saved;
  };
  const editCustomerTransaction = async (customerId, id, payload, receiptFile) => {
    const saved = await updateCustomerTransaction(customerId, id, payload, receiptFile);
    await refreshData();
    return saved;
  };
  const removeTransaction = async (id, customerId = null) => {
    await api.transactions.remove(id, customerId);
    await refreshData();
  };
  const openCustomer = (customer, destination) => {
    setSelectedCustomer(customer);
    setSelectedCustomerId(String(customer.id));
    setCustomerInvoiceSummary(null);
    if (destination === "prices") {
      setPricesCustomer(customer);
      setPage("customer-prices");
    } else {
      setPage("customer-detail");
    }
  };

  const openInvoiceEditor = async (invoice) => {
    if (invoice.customerId) {
      try {
        const customer = customers.find((row) => String(row.id) === String(invoice.customerId))
          || await api.customers.get(invoice.customerId);
        const fullInvoice = toInvoiceView(await api.invoices.get(invoice.id));
        setSelectedCustomer(customer);
        setSelectedCustomerId(String(customer.id));
        setInvoiceToEdit(fullInvoice);
        setInvoiceEditReturnPage(page);
        setPage("invoice-create");
      } catch (error) {
        alert(error.message || "تعذر فتح الفاتورة للتعديل");
      }
    } else {
      try {
        const [saved, payments] = await Promise.all([api.invoices.get(invoice.id), api.invoices.paymentSummary()]);
        setInvoiceToEdit({ ...toInvoiceView(saved), paid: Number(payments[saved.id] || 0) });
        setInvoiceEditReturnPage(page);
        setPage("retail-sales");
      } catch (error) {
        alert(error.message || "تعذر فتح الفاتورة للتعديل");
      }
    }
  };

  const addInvoice = async (invoice, keepCustomerContext = false) => {
    await api.invoices.create(invoice);
    if (invoice.direction === "PURCHASE") setPage("all-invoices");
    else if (keepCustomerContext && selectedCustomerId) setPage("customer-invoices");
    else setPage("draft-invoices");
    setInvoiceForCustomer(false);
  };

  const confirmDraft = async (invoiceId) => {
    await api.invoices.confirm(invoiceId);
    await refreshData();
  };

  const cancelDraft = async (invoiceId) => {
    await api.invoices.cancel(invoiceId);
    await refreshData();
  };

  const completeRetailSale = async (sale) => {
    if (sale.direction === "PURCHASE") {
      const invoice = await api.invoices.create({
        invoiceNumber: `PUR-${Date.now()}`,
        type: customers.find((row) => row.id === sale.purchaseCustomerId)?.category || "BIG_WHOLESALE",
        direction: "PURCHASE",
        customerId: sale.purchaseCustomerId,
        discount: sale.discount,
        notes: sale.notes || null,
        items: sale.items.map((item) => ({
          productId: item.productId,
          warehouseId: item.warehouseId,
          quantity: item.quantity,
          discount: 0,
          notes: item.notes || null,
        })),
      });
      await refreshData();
      return invoice;
    }
    const methods = {
      "\u0646\u0642\u062f\u064a": "CASH",
      "\u0641\u0648\u062f\u0627\u0641\u0648\u0646 \u0643\u0627\u0634": "VODAFONE_CASH",
      "\u0625\u0646\u0633\u062a\u0627 \u0628\u0627\u064a": "INSTAPAY",
      "\u062a\u062d\u0648\u064a\u0644 \u0628\u0646\u0643\u064a": "BANK_TRANSFER",
      "\u0627\u0644\u0628\u0631\u064a\u062f \u0627\u0644\u0645\u0635\u0631\u064a": "POSTAL_TRANSFER",
    };
    const items = sale.items.map((item) => {
      const product = products.find((row) => row.id === item.productId);
      const catalogPrice = Number(item.catalogPrice ?? product?.retailPrice ?? item.price ?? 0);
      if (item.price > catalogPrice) {
        throw new Error("سعر البيع لا يمكن أن يكون أعلى من سعر الصنف المحدد.");
      }
      return {
        productId: item.productId,
        warehouseId: item.warehouseId,
        quantity: item.quantity,
        discount: Math.max(0, (catalogPrice - item.price) * item.quantity),
          notes: item.notes || null,
      };
    });
    const paymentRows = sale.payments.map((payment) => {
      const paymentMethod = methods[payment.method];
      if (!paymentMethod) throw new Error("طريقة الدفع المحددة غير مدعومة.");
      return { type: "INCOME", paymentMethod, amount: payment.amount };
    });
    const invoice = await api.invoices.createRetail({
      invoice: {
        invoiceNumber: `RET-${Date.now()}`,
        type: "SMALL_WHOLESALE",
        discount: sale.discount,
          notes: sale.notes || null,
        items,
      },
      payments: paymentRows,
    });
    await refreshData();
    return invoice;
  };

  const customerNav = [
    ["الرئيسية", "dashboard", LayoutDashboard],
    ["بيانات العميل", "customer-detail", Users],
    ["الأسعار الثابتة", "customer-prices", Tags],
    ["فواتير العميل", "customer-invoices", ReceiptText],
    ["إضافة فاتورة", "invoice-create", ReceiptText],
    ["معاملات العميل", "customer-transactions", ArrowLeftRight],
];

  const insideCustomer = [
    "customer-detail",
    "customer-prices",
    "customer-invoices",
    "customer-transactions",
    ...(page === "invoice-create" && invoiceForCustomer ? ["invoice-create"] : []),
  ].includes(page);

  const visibleNav = (insideCustomer
    ? customerNav.filter(([, key]) => key !== "customer-prices" || selectedCustomer?.category === "BIG_WHOLESALE")
    : nav).filter(([, key]) => isAdmin || !["dashboard", "stock-movements"].includes(key));

  const content = {
      "user-management": currentUser?.role === "ADMIN" ? <UserManagement currentUser={currentUser} /> : null,
      "registration-codes": currentUser?.role === "ADMIN" ? <RegistrationCodes /> : null,
      dashboard: isAdmin ? (
        <Dashboard
          onOpenCodes={() => setPage("registration-codes")}
          onOpenUsers={() => setPage("user-management")}
          onOpenBackups={backupManagementEnabled ? () => setPage("backup-management") : null}
          invoices={[]}
          customers={customers}
          products={products}
          transactions={transactions}
          returnsWaste={returnsWaste}
          summary={dashboardSummary}
        />
      ) : null,

      "retail-sales": (
        <RetailSales
          initialInvoice={invoiceToEdit?.type === "SMALL_WHOLESALE" ? invoiceToEdit : null}
          onBack={() => { if (invoiceToEdit) { setInvoiceToEdit(null); setPage(invoiceEditReturnPage); } else setPage("retail-sales-invoices"); }}
          products={products}
          warehouses={warehouses}
          customers={customers}
          onCompleteSale={async (sale) => { if (invoiceToEdit) {
            await api.invoices.update(invoiceToEdit.id, {
              invoiceNumber: invoiceToEdit.invoiceNumber, direction: invoiceToEdit.direction,
              type: invoiceToEdit.type, discount: sale.discount, notes: sale.notes || "",
              items: sale.items.map((item) => ({ id: item.id, productId: item.productId,
                warehouseId: item.warehouseId, quantity: item.quantity,
                discount: item.discount, notes: item.notes || null })),
            });
            await refreshData(); setInvoiceToEdit(null); setPage(invoiceEditReturnPage);
          } else await completeRetailSale(sale); }}
        />
      ),

      warehouses: (
        <ProductsPage
          isAdmin={isAdmin}
          products={products}
          warehouses={warehouses}
          onRefresh={refreshData}
        />
      ),
      "low-stock": <LowStock />,
      "stock-movements": <StockMovements products={products} warehouses={warehouses} onRefresh={refreshData} />,
      "retail-sales-invoices": (
        <RetailSalesInvoices paymentSummary={invoicePaymentSummary} onRefresh={refreshData} onNavigate={(page) => setPage(page)} onEditInvoice={openInvoiceEditor} />
      ),
      customers: (
        <Customers
          currentUser={currentUser}
          setCustomers={setCustomers}
          onOpenCustomer={openCustomer} onRefresh={refreshData}
        />
      ),

      "customer-detail": (
        <CustomerPage
          customer={selectedCustomer}
          invoiceSummary={customerInvoiceSummary}
          transactions={customerTransactions}
          accountEntries={customerAccountEntries}
          onBack={() => setPage("customers")}
          onOpenPrices={() => {
            setPricesCustomer(selectedCustomer);
            setPage("customer-prices");
          }}
          onAddInvoice={() => { setInvoiceForCustomer(true); setPage("invoice-create"); }}
        />
      ),

      "customer-prices": (
        <FixedPrices
          customers={customers}
          products={products}
          warehouses={warehouses}
          prices={customerPrices}
          setPrices={setCustomerPrices}
          onRefresh={refreshData}
          selectedCustomer={pricesCustomer || selectedCustomer}
          onBack={() => setPage("customer-detail")}
        />
      ),

      "customer-invoices": (
        <CustomerInvoices
          customer={selectedCustomer}
          onRefresh={refreshData}
          onEditInvoice={openInvoiceEditor}
          onBack={() => setPage("customer-detail")}
        />
      ),

      "customer-transactions": (
        <CustomerTransactions
          customer={selectedCustomer}
          transactions={customerTransactions}
          onBack={() => setPage("customer-detail")} onCreate={createCustomerTransaction} onUpdate={editCustomerTransaction} onDelete={removeTransaction} onRefresh={refreshData}
        />
      ),
      "external-manufacturing": <ExternalManufacturing products={products} warehouses={warehouses} onRefresh={refreshData} />,

      "returns-waste": <ReturnsWaste products={products} warehouses={warehouses} customers={customers} onRefresh={refreshData} />,

      prices: (
        <FixedPrices
          customers={customers}
          products={products}
          warehouses={warehouses}
          prices={customerPrices}
          setPrices={setCustomerPrices}
          onRefresh={refreshData}
        />
      ),

      "draft-invoices": (
        <DraftInvoices
          paymentSummary={invoicePaymentSummary}
          onConfirm={confirmDraft}
          onCancelInvoice={cancelDraft}
          onEditInvoice={openInvoiceEditor}
          onRefresh={refreshData}
        />
      ),

      invoices: <AllInvoices invoices={operationInvoices} paymentSummary={invoicePaymentSummary} onRefresh={refreshData} onEdit={openInvoiceEditor} />,

      "invoice-create": (
        <InvoiceCreate
          customers={customers}
          initialCustomerId={invoiceToEdit?.customerId || (invoiceForCustomer ? selectedCustomer?.id : undefined)}
          initialInvoice={invoiceToEdit}
          returnToCustomer={invoiceToEdit ? invoiceEditReturnPage === "customer-invoices" : invoiceForCustomer}
          onCancel={() => { if (invoiceToEdit) { setInvoiceToEdit(null); setPage(invoiceEditReturnPage); } else { const returnToCustomer = invoiceForCustomer; setInvoiceForCustomer(false); setPage(returnToCustomer ? "customer-detail" : "invoices"); } }}
          onSave={async (invoice) => { if (invoiceToEdit) { await api.invoices.update(invoiceToEdit.id, invoice); await refreshData(); setInvoiceToEdit(null); setPage(invoiceEditReturnPage); } else await addInvoice(invoice, invoiceForCustomer); }}
        />
      ),

      transactions: (
        <Transactions
          transactions={transactions}
          onCreate={addTransaction}
          onUpdate={editTransaction}
          onDelete={removeTransaction}
          customers={customers}
          setCustomers={setCustomers}
        />
      ),
    }[page] || null;

  return (
    <div className="app-shell owner-shell">
      <main className="main-area">
        <header className="owner-navbar">
          <nav className="nav-list owner-nav-list">
            {visibleNav.map(([label, key, Icon], index) => (
              <Button
                key={`${key}-${label}`}
                className={`nav-item ${page === key ? "active" : ""}`}
                onClick={() => {
                  if (key === "logout") { onLogout(); return; }
                  if (key === "invoice-create" && insideCustomer) setInvoiceForCustomer(true);
                  else if (key !== "invoice-create") setInvoiceForCustomer(false);
                  setPage(key);
                }}
              >
                <Icon size={17} />
                <span>{label}</span>
                {key === "low-stock" && lowStockCount > 0 && <span className="low-stock-nav-badge" aria-label={`${lowStockCount} صنف قرب النفاد`}>{lowStockCount > 99 ? "99+" : lowStockCount}</span>}
              </Button>
            ))}
          </nav>
        </header>

        <section className="page-content">{isAdmin && ["registration-codes", "user-management", "backup-management"].includes(page) && <Button variant="outlined" startIcon={<LayoutDashboard size={18} />} onClick={() => setPage("dashboard")} sx={{ mb: 2 }}>الرجوع للرئيسية</Button>}{isAdmin && backupManagementEnabled && <BackupManagement active={page === "backup-management"} onOpen={() => setPage("backup-management")} accountKey={String(currentUser?.id || currentUser?.email || "admin")} />}{loadError && <div className="panel empty-state">{loadError}</div>}{loading && !dashboardSummary && <div className="panel empty-state">جارٍ تحميل البيانات...</div>}{content}</section>
      </main>
    </div>
  );
}










