"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  FaBoxes, FaPlus, FaSignOutAlt,
  FaStore, FaChartBar, FaUsers,
  FaTruck, FaSearch, FaCog,
  FaCalendarDay, FaMoneyBillWave,
  FaBars, FaTimes, FaFileInvoiceDollar,
} from "react-icons/fa";
import { GiCow } from "react-icons/gi";

type Branch = { id: string; name: string; shopName: string; address: string; phone: string; email: string; logo: string | null; isMain: boolean; isActive: boolean };
type Product = { id: string; name: string; unit: string; price: number; costPrice: number; category: string; image: string | null };
type Customer = { id: string; name: string; phone: string | null; balance: number; dailyItem: string; dailyQty: number; dailyPrice: number; advance: number; branchId: string | null; isActive: boolean };
type Supplier = { id: string; name: string; phone: string | null; balance: number; branchId: string | null };
type Stock = { id: string; quantity: number; minAlert: number; product: Product; branch: Branch; branchId: string; productId: string };
type StockLog = { id: string; type: string; quantity: number; note: string | null; product: Product; branch: Branch; createdAt: string };

type AdminUser = { id: string; username: string; name: string; role: string; branchId: string | null; branch?: Branch | null };

interface Props {
  branches: Branch[]; products: Product[]; stocks: Stock[]; customers: Customer[];
  suppliers: Supplier[]; recentLogs: StockLog[];
  lowStockCount: number; todayRevenue: number; totalReceivables: number;
  monthlyExpenses: number;
  currentUser: { id: string; username: string; name: string; role: string; branchId: string | null };
  users: AdminUser[];
}

type Tab = "dashboard" | "daily" | "summary" | "reports" | "customers" | "vendors" | "expenses" | "stock" | "users" | "invoice";

function getLocalDateString() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function AdminDashboard(props: Props) {
  const { branches, products, stocks, customers, suppliers, recentLogs, lowStockCount, todayRevenue, totalReceivables, monthlyExpenses, currentUser, users } = props;
  const router = useRouter();
  const [activeBranch, setActiveBranch] = useState(branches.find(b => b.isActive !== false)?.id || branches[0]?.id || "");
  const [activeTab, setActiveTab] = useState<Tab>("daily");
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dashboardRefreshKey, setDashboardRefreshKey] = useState(0);
  const isAdmin = currentUser.role === "admin";

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  };

  const branchStocks = stocks.filter((s) => s.branchId === activeBranch);

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: "daily", label: "Daily Entry", icon: <FaCalendarDay /> },
    { key: "customers", label: "Customers", icon: <FaUsers /> },
    { key: "stock", label: "Products", icon: <FaBoxes /> },
    { key: "vendors", label: "Vendors", icon: <FaTruck /> },
    { key: "expenses", label: "Expenses", icon: <FaMoneyBillWave /> },
    { key: "invoice", label: "Invoice", icon: <FaFileInvoiceDollar /> },
    { key: "summary", label: "Summary", icon: <FaChartBar /> },
    ...(isAdmin ? [
      { key: "reports" as Tab, label: "Reports", icon: <FaChartBar /> },
      { key: "users" as Tab, label: "Settings", icon: <FaCog /> },
    ] : []),
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Sidebar Overlay (mobile) */}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/40 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Left Sidebar */}
      <aside className={`fixed lg:sticky top-0 left-0 h-screen z-50 lg:z-30 bg-brand-dark text-white flex flex-col transition-transform duration-200 ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"} w-56 lg:w-52 shrink-0`}>
        {/* Logo */}
        <div className="px-4 py-4 flex items-center gap-3 border-b border-white/10">
          <div className="w-8 h-8 bg-brand-blue rounded-full flex items-center justify-center shrink-0">
            <GiCow className="text-white text-sm" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold truncate">Sri Chennakesava</h1>
            <p className="text-[10px] text-gray-400">Milk Center</p>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden ml-auto text-gray-400 hover:text-white">
            <FaTimes />
          </button>
        </div>

        {/* Nav Items */}
        <nav className="flex-1 overflow-y-auto py-2 px-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => { setActiveTab(t.key); setSidebarOpen(false); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition mb-0.5 ${
                activeTab === t.key ? "bg-brand-blue text-white" : "text-gray-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="text-base">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </nav>

        {/* User Info at bottom */}
        <div className="px-3 py-3 border-t border-white/10 text-xs">
          <div className="flex items-center gap-2 mb-2">
            <span className="truncate text-gray-300">{currentUser.name || currentUser.username}</span>
            {isAdmin ? <span className="bg-brand-gold text-brand-dark px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0">Admin</span> : <span className="bg-gray-600 px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0">Staff</span>}
          </div>
          <div className="flex gap-2">
            <button onClick={() => setShowChangePassword(true)} className="text-gray-400 hover:text-white transition text-[11px]">🔑 Password</button>
            <button onClick={handleLogout} className="text-gray-400 hover:text-red-400 transition text-[11px] flex items-center gap-1"><FaSignOutAlt /> Logout</button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0">
        {/* Top Bar (mobile hamburger + branch dropdown) */}
        <div className="bg-white border-b sticky top-0 z-30">
          <div className="px-4 py-3 flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="lg:hidden text-gray-600 text-lg">
              <FaBars />
            </button>
            <div className="flex-1 flex items-center gap-3">
              <div className="relative">
                <select
                  value={activeBranch}
                  onChange={(e) => setActiveBranch(e.target.value)}
                  disabled={!isAdmin && branches.length <= 1}
                  className="appearance-none bg-brand-blue text-white pl-4 pr-9 py-2.5 rounded-xl text-sm font-semibold shadow-lg shadow-brand-blue/20 cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-blue/40 disabled:opacity-70 disabled:cursor-default"
                >
                  {branches.filter(b => b.isActive !== false).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} {b.isMain ? "⭐" : ""}
                    </option>
                  ))}
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
                  <svg className="w-3.5 h-3.5 text-white/80" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" /></svg>
                </div>
              </div>
              <span className="text-[10px] text-gray-400 hidden sm:inline">
                {branches.find(b => b.id === activeBranch)?.address?.split(",")[0] || ""}
              </span>
            </div>
            <a href="/" className="text-gray-400 hover:text-brand-blue transition text-sm hidden sm:flex items-center gap-1">
              <FaStore /> Site
            </a>
          </div>
        </div>

        <div className="p-4 lg:p-6">
        {activeTab === "daily" && (
          <DailyLedgerTab activeBranch={activeBranch} products={products} />
        )}

        {activeTab === "summary" && (
          <>
            <DashboardTab activeBranch={activeBranch} branches={branches} isAdmin={isAdmin} refreshKey={dashboardRefreshKey} />
            <div className="mt-6">
              <SummaryTab activeBranch={activeBranch} products={products} />
            </div>
          </>
        )}

        {activeTab === "reports" && (
          <ReportsTab activeBranch={activeBranch} branches={branches} isAdmin={isAdmin} customers={customers.filter(c => c.branchId === activeBranch)} suppliers={suppliers} />
        )}

        {activeTab === "customers" && (
          <CustomersTab customers={customers.filter(c => c.branchId === activeBranch)} router={router} activeBranch={activeBranch} onSettle={() => setDashboardRefreshKey(k => k + 1)} />
        )}

        {activeTab === "vendors" && (
          <VendorsTab suppliers={suppliers} products={products} router={router} activeBranch={activeBranch} branches={branches} isAdmin={isAdmin} />
        )}

        {activeTab === "expenses" && (
          <ExpensesTab activeBranch={activeBranch} />
        )}

        {activeTab === "invoice" && (
          <InvoiceTab activeBranch={activeBranch} branches={branches} />
        )}

        {activeTab === "stock" && (
          <StockTab stocks={branchStocks} products={products} activeBranch={activeBranch}
            recentLogs={recentLogs.filter((l) => l.branch.id === activeBranch)} router={router} />
        )}
        {activeTab === "users" && isAdmin && (
          <UsersTab users={users} branches={branches} router={router} currentUserId={currentUser.id} />
        )}
        </div>
      </div>

      {/* Change Password Modal */}
      {showChangePassword && (
        <ChangePasswordModal onClose={() => setShowChangePassword(false)} />
      )}
    </div>
  );
}

/* ==================== DASHBOARD TAB ==================== */
function DashboardTab({ activeBranch, branches, isAdmin, refreshKey }: { activeBranch: string; branches: Branch[]; isAdmin: boolean; refreshKey?: number }) {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const bid = isAdmin ? "all" : activeBranch;
    fetch(`/api/dashboard?branchId=${bid}`)
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [activeBranch, isAdmin, refreshKey]);

  if (loading) return <div className="text-center py-12 text-gray-400 animate-pulse">Loading dashboard...</div>;
  if (!data) return <div className="text-center py-12 text-gray-400">Failed to load</div>;

  const d = data as {
    todaySales: number; todayRevenue: number; monthSales: number; monthRevenue: number; todayExpenseTotal: number; monthExpenseTotal: number;
    totalReceivables: number; customersWithDues: number; lowStockCount: number; criticalCount: number;
    vendorDues: number; dailyChart: Record<string, number>; branchComparison: { branchId: string; name: string; sales: number; expenses: number }[];
    topReceivables: { name: string; balance: number; branchId: string | null }[];
    stockAlerts: { product: string; branch: string; quantity: number; minAlert: number; critical: boolean }[];
  };

  const fmt = (n: number) => "₹" + n.toLocaleString("en-IN");
  const chartDays = Object.keys(d.dailyChart);
  const chartValues = Object.values(d.dailyChart);
  const maxChart = Math.max(...chartValues, 1);

  const handleCSVExport = (type: "daily" | "monthly") => {
    const today = new Date().toISOString().slice(0, 10);
    const currentMonth = new Date().toISOString().slice(0, 7);
    const bid = isAdmin ? "all" : activeBranch;
    const url = type === "daily"
      ? `/api/reports/daily?branchId=${bid}&date=${today}&format=csv`
      : `/api/reports/monthly?branchId=${bid}&month=${currentMonth}&format=csv`;
    window.open(url);
  };

  return (
    <div>
      {/* CSV Export Buttons */}
      <div className="flex gap-2 mb-4">
        <button onClick={() => handleCSVExport("daily")} className="px-4 py-2 bg-white border rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition">📊 Daily CSV</button>
        <button onClick={() => handleCSVExport("monthly")} className="px-4 py-2 bg-white border rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition">📊 Monthly CSV</button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <div className="bg-white rounded-xl border p-4 text-center">
          <div className="text-[10px] text-gray-400 uppercase font-semibold tracking-wide">Today&apos;s Sales</div>
          <div className="text-2xl font-extrabold text-blue-600 mt-1">{fmt(d.todayRevenue || d.todaySales)}</div>
          <div className="text-[10px] text-gray-400 mt-0.5">Expenses: {fmt(d.todayExpenseTotal)}</div>
        </div>
        <div className="bg-white rounded-xl border p-4 text-center">
          <div className="text-[10px] text-gray-400 uppercase font-semibold tracking-wide">This Month</div>
          <div className="text-2xl font-extrabold text-green-600 mt-1">{fmt(d.monthRevenue || d.monthSales)}</div>
          <div className="text-[10px] text-gray-400 mt-0.5">Expenses: {fmt(d.monthExpenseTotal)}</div>
        </div>
        <div className="bg-white rounded-xl border p-4 text-center">
          <div className="text-[10px] text-gray-400 uppercase font-semibold tracking-wide">Receivables</div>
          <div className="text-2xl font-extrabold text-red-500 mt-1">{fmt(d.totalReceivables)}</div>
          <div className="text-[10px] text-gray-400 mt-0.5">{d.customersWithDues} customers</div>
        </div>
        <div className="bg-white rounded-xl border p-4 text-center">
          <div className="text-[10px] text-gray-400 uppercase font-semibold tracking-wide">Low Stock</div>
          <div className="text-2xl font-extrabold text-yellow-600 mt-1">{d.lowStockCount} items</div>
          <div className="text-[10px] text-red-500 mt-0.5">{d.criticalCount} critical</div>
        </div>
      </div>

      {/* Sales Chart */}
      <div className="bg-white rounded-xl border p-4 mb-4">
        <h3 className="text-sm font-bold text-gray-800 mb-3">📈 Daily Sales — Last 30 Days</h3>
        <div className="flex items-end gap-[2px] h-32">
          {chartDays.map((day, i) => {
            const val = chartValues[i];
            const h = maxChart > 0 ? (val / maxChart) * 100 : 0;
            const label = day.slice(8, 10);
            return (
              <div key={day} className="flex-1 flex flex-col items-center group relative">
                <div className="w-full bg-blue-500 rounded-t-sm transition-all hover:bg-blue-600" style={{ height: `${Math.max(h, 1)}%` }} title={`${day}: ${fmt(val)}`} />
                {i % 3 === 0 && <span className="text-[8px] text-gray-400 mt-1">{label}</span>}
                <div className="absolute -top-6 bg-gray-800 text-white text-[9px] px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 whitespace-nowrap pointer-events-none">{fmt(val)}</div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        {/* Branch Comparison or Category breakdown */}
        {d.branchComparison.length > 0 ? (
          <div className="bg-white rounded-xl border p-4">
            <h3 className="text-sm font-bold text-gray-800 mb-3">🏪 Branch Comparison — Today</h3>
            <table className="w-full text-xs">
              <thead><tr className="text-gray-400"><th className="text-left py-1">Branch</th><th className="text-right">Sales</th><th className="text-right">Expenses</th><th className="text-right">Net</th></tr></thead>
              <tbody>
                {d.branchComparison.map(b => (
                  <tr key={b.branchId} className="border-t border-gray-50">
                    <td className="py-1.5">{b.name}</td>
                    <td className="text-right text-green-600 font-semibold">{fmt(b.sales)}</td>
                    <td className="text-right text-red-500">{fmt(b.expenses)}</td>
                    <td className="text-right font-bold">{fmt(b.sales - b.expenses)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-gray-200 bg-green-50 font-bold">
                  <td className="py-1.5">Total</td>
                  <td className="text-right text-green-600">{fmt(d.branchComparison.reduce((s, b) => s + b.sales, 0))}</td>
                  <td className="text-right text-red-500">{fmt(d.branchComparison.reduce((s, b) => s + b.expenses, 0))}</td>
                  <td className="text-right">{fmt(d.branchComparison.reduce((s, b) => s + b.sales - b.expenses, 0))}</td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <div className="bg-white rounded-xl border p-4">
            <h3 className="text-sm font-bold text-gray-800 mb-3">📊 Today&apos;s Summary</h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-gray-500">Sales</span><span className="font-bold text-green-600">{fmt(d.todayRevenue || d.todaySales)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Expenses</span><span className="font-bold text-red-500">{fmt(d.todayExpenseTotal)}</span></div>
              <div className="flex justify-between border-t pt-2"><span className="text-gray-700 font-semibold">Net</span><span className="font-bold">{fmt((d.todayRevenue || d.todaySales) - d.todayExpenseTotal)}</span></div>
            </div>
          </div>
        )}

        {/* Stock Alerts */}
        <div className="bg-white rounded-xl border p-4">
          <h3 className="text-sm font-bold text-gray-800 mb-3">⚠️ Stock Alerts</h3>
          {d.stockAlerts.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-4">All stock levels are healthy ✅</p>
          ) : (
            <table className="w-full text-xs">
              <thead><tr className="text-gray-400"><th className="text-left py-1">Product</th><th className="text-left">Branch</th><th className="text-right">Qty</th><th className="text-center">Status</th></tr></thead>
              <tbody>
                {d.stockAlerts.map((s, i) => (
                  <tr key={i} className="border-t border-gray-50">
                    <td className="py-1.5">{s.product}</td>
                    <td className="text-gray-500">{s.branch}</td>
                    <td className={`text-right font-bold ${s.critical ? "text-red-500" : "text-yellow-600"}`}>{s.quantity}</td>
                    <td className="text-center"><span className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold ${s.critical ? "bg-red-100 text-red-600" : "bg-yellow-100 text-yellow-700"}`}>{s.critical ? "Critical" : "Low"}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Top Receivables */}
        <div className="bg-white rounded-xl border p-4">
          <h3 className="text-sm font-bold text-gray-800 mb-3">💰 Top Receivables</h3>
          {d.topReceivables.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-4">No pending receivables 🎉</p>
          ) : (
            <table className="w-full text-xs">
              <thead><tr className="text-gray-400"><th className="text-left py-1">Customer</th><th className="text-right">Due</th></tr></thead>
              <tbody>
                {d.topReceivables.map((c, i) => (
                  <tr key={i} className="border-t border-gray-50">
                    <td className="py-1.5 font-medium">{c.name}</td>
                    <td className="text-right font-bold text-red-500">{fmt(c.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="flex justify-between text-xs mt-2 pt-2 border-t">
            <span className="text-gray-400">Total</span>
            <span className="font-extrabold text-red-500">{fmt(d.totalReceivables)}</span>
          </div>
        </div>

        {/* Vendor Dues */}
        <div className="bg-white rounded-xl border p-4">
          <h3 className="text-sm font-bold text-gray-800 mb-3">🚚 Vendor Dues</h3>
          <div className="text-center py-4">
            <div className="text-2xl font-extrabold text-red-500">{fmt(d.vendorDues)}</div>
            <div className="text-[10px] text-gray-400 mt-1">Total outstanding to vendors</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==================== CHANGE PASSWORD MODAL ==================== */
function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [currentPw, setCurrentPw] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    if (!currentPw) { toast.error("Current password required"); return; }
    if (newPw && newPw.length < 6) { toast.error("Password must be at least 6 characters"); return; }
    if (newPw && newPw !== confirmPw) { toast.error("Passwords don't match"); return; }
    if (!newUsername && !newPw) { toast.error("Enter new username or password"); return; }
    setSaving(true);
    try {
      const body: Record<string, string> = { currentPassword: currentPw };
      if (newUsername) body.newUsername = newUsername;
      if (newPw) body.newPassword = newPw;
      const res = await fetch("/api/auth/change-password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) { toast.success("Profile updated"); onClose(); }
      else { const d = await res.json(); toast.error(d.error || "Failed"); }
    } catch { toast.error("Failed"); }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl">
        <h2 className="text-lg font-bold text-gray-800 mb-4">🔑 Update Profile</h2>
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">New Username (leave blank to keep)</label>
            <input type="text" value={newUsername} onChange={(e) => setNewUsername(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="New username" />
          </div>
          <hr className="border-gray-100" />
          <div>
            <label className="block text-xs text-gray-500 mb-1">New Password (leave blank to keep)</label>
            <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Min 6 characters" />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Confirm New Password</label>
            <input type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Re-enter new password" />
          </div>
          <hr className="border-gray-100" />
          <div>
            <label className="block text-xs text-gray-500 mb-1">Current Password (required)</label>
            <input type="password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Enter current password" />
          </div>
        </div>
        <div className="flex gap-3 mt-4">
          <button onClick={onClose} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button>
          <button onClick={handleSubmit} disabled={saving}
            className="flex-1 py-3 rounded-xl bg-brand-blue text-white font-medium disabled:opacity-50">
            {saving ? "..." : "Update"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== PRODUCTS TAB ==================== */
function StockTab({ stocks, products, activeBranch, recentLogs, router }: {
  stocks: Stock[]; products: Product[]; activeBranch: string; recentLogs: StockLog[];
  router: ReturnType<typeof useRouter>;
}) {
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newUnit, setNewUnit] = useState("packet");
  const [newCat, setNewCat] = useState("snacks");
  const [newPrice, setNewPrice] = useState("");
  const [adding, setAdding] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editUnit, setEditUnit] = useState("");
  const [editCat, setEditCat] = useState("");
  const [editSellPrice, setEditSellPrice] = useState("");
  const [editCostPrice, setEditCostPrice] = useState("");
  const [filter, setFilter] = useState("all");
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showBulk, setShowBulk] = useState(false);
  const [bulkSellPrice, setBulkSellPrice] = useState("");
  const [bulkCostPrice, setBulkCostPrice] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);
  type BPData = { productId: string; sellPrice: number; costPrice: number; isEnabled: boolean };
  const [branchPrices, setBranchPrices] = useState<Record<string, BPData>>({});

  // Fetch branch-specific prices
  useEffect(() => {
    if (!activeBranch) return;
    setEditId(null); setSelected(new Set()); setShowBulk(false);
    fetch(`/api/branch-products?branchId=${activeBranch}`).then(r => r.ok ? r.json() : []).then((data: { productId: string; sellPrice: number; costPrice: number; isEnabled: boolean }[]) => {
      const map: Record<string, BPData> = {};
      if (Array.isArray(data)) data.forEach(bp => { map[bp.productId] = { productId: bp.productId, sellPrice: bp.sellPrice, costPrice: bp.costPrice, isEnabled: bp.isEnabled }; });
      setBranchPrices(map);
    }).catch(() => {});
  }, [activeBranch]);

  const handleImageUpload = async (productId: string, file: File) => {
    setUploadingId(productId);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("productId", productId);
      const uploadRes = await fetch("/api/upload", { method: "POST", body: formData });
      if (uploadRes.ok) {
        const { path } = await uploadRes.json();
        await fetch("/api/products", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: productId, image: path }) });
        toast.success("Image updated");
        router.refresh();
      } else toast.error("Upload failed");
    } catch { toast.error("Upload failed"); }
    setUploadingId(null);
  };

  const categoryOrder: Record<string, number> = { milk: 0, ghee: 1, snacks: 2, sweets: 3, pickles: 4 };
  const categories = [...new Set(products.map(p => p.category))].sort((a, b) => (categoryOrder[a] ?? 99) - (categoryOrder[b] ?? 99));
  const filtered = filter === "all" ? [...products].sort((a, b) => {
    const catA = categoryOrder[a.category] ?? 99;
    const catB = categoryOrder[b.category] ?? 99;
    if (catA !== catB) return catA - catB;
    return a.name.localeCompare(b.name);
  }) : products.filter(p => p.category === filter).sort((a, b) => a.name.localeCompare(b.name));

  const handleAdd = async () => {
    if (!newName) { toast.error("Name required"); return; }
    setAdding(true);
    try {
      const res = await fetch("/api/products", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newName, unit: newUnit, category: newCat, price: Number(newPrice) || 0, costPrice: 0 }) });
      if (res.ok) { toast.success("Added"); setShowAdd(false); setNewName(""); setNewPrice(""); router.refresh(); }
      else { const d = await res.json(); toast.error(d.error || "Failed"); }
    } catch { toast.error("Failed"); }
    setAdding(false);
  };

  const handleEdit = async (id: string) => {
    try {
      // Update product name/unit/category
      const res = await fetch("/api/products", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, name: editName, unit: editUnit, category: editCat }) });
      if (!res.ok) { toast.error("Failed to update product"); return; }
      // Update branch-specific prices
      await fetch("/api/branch-products", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ branchId: activeBranch, items: [{ productId: id, sellPrice: Number(editSellPrice) || 0, costPrice: Number(editCostPrice) || 0 }] }) });
      toast.success("Updated");
      setEditId(null);
      setBranchPrices(prev => ({ ...prev, [id]: { ...prev[id], sellPrice: Number(editSellPrice) || 0, costPrice: Number(editCostPrice) || 0, productId: id, isEnabled: prev[id]?.isEnabled ?? true } }));
      router.refresh();
    } catch { toast.error("Failed"); }
  };

  const toggleSelect = (id: string) => {
    setSelected(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };
  const selectAll = () => {
    if (selected.size === filtered.length) setSelected(new Set());
    else setSelected(new Set(filtered.map(p => p.id)));
  };

  const handleBulkUpdate = async () => {
    if (selected.size === 0) return;
    setBulkSaving(true);
    try {
      const items = [...selected].map(productId => {
        const upd: { productId: string; sellPrice?: number; costPrice?: number } = { productId };
        if (bulkSellPrice !== "") upd.sellPrice = Number(bulkSellPrice);
        if (bulkCostPrice !== "") upd.costPrice = Number(bulkCostPrice);
        return upd;
      });
      const res = await fetch("/api/branch-products", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ branchId: activeBranch, items }) });
      if (res.ok) {
        const d = await res.json();
        toast.success(`Updated ${d.updated} products`);
        const newPrices = { ...branchPrices };
        for (const id of selected) {
          if (!newPrices[id]) newPrices[id] = { productId: id, sellPrice: 0, costPrice: 0, isEnabled: true };
          if (bulkSellPrice !== "") newPrices[id].sellPrice = Number(bulkSellPrice);
          if (bulkCostPrice !== "") newPrices[id].costPrice = Number(bulkCostPrice);
        }
        setBranchPrices(newPrices);
        setSelected(new Set());
        setShowBulk(false);
        setBulkSellPrice("");
        setBulkCostPrice("");
      } else toast.error("Failed");
    } catch { toast.error("Failed"); }
    setBulkSaving(false);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div className="flex gap-2 flex-wrap items-center">
          <button onClick={() => setFilter("all")} className={`px-3 py-1 rounded-full text-xs font-medium ${filter === "all" ? "bg-brand-blue text-white" : "bg-gray-100 text-gray-600"}`}>All ({products.length})</button>
          {categories.map(c => <button key={c} onClick={() => setFilter(c)} className={`px-3 py-1 rounded-full text-xs font-medium capitalize ${filter === c ? "bg-brand-blue text-white" : "bg-gray-100 text-gray-600"}`}>{c}</button>)}
        </div>
        <div className="flex gap-2">
          {selected.size > 0 && (
            <button onClick={() => setShowBulk(true)} className="flex items-center gap-1 bg-green-600 text-white px-3 py-2 rounded-xl text-xs font-medium hover:bg-green-700">
              Set Price ({selected.size})
            </button>
          )}
          <button onClick={() => setShowAdd(true)} className="flex items-center gap-1 bg-brand-blue text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-brand-dark">
            <FaPlus /> Add Item
          </button>
        </div>
      </div>

      <div className="mb-3 flex items-center gap-2 text-xs text-gray-400">
        <span className="bg-blue-50 text-blue-600 px-2 py-0.5 rounded">Buy/Sell prices are per-branch</span>
        <span>Select items to set price in bulk</span>
      </div>

      <div className="bg-white rounded-2xl border overflow-hidden">
        <table className="w-full text-sm">
          <thead><tr className="bg-gray-50 text-left">
            <th className="px-2 py-2.5 text-xs font-semibold text-gray-500 w-8"><input type="checkbox" checked={selected.size === filtered.length && filtered.length > 0} onChange={selectAll} className="rounded" /></th>
            <th className="px-2 py-2.5 text-xs font-semibold text-gray-500 w-14">Photo</th>
            <th className="px-4 py-2.5 text-xs font-semibold text-gray-500">Product</th>
            <th className="px-3 py-2.5 text-xs font-semibold text-gray-500">Category</th>
            <th className="px-3 py-2.5 text-xs font-semibold text-gray-500 text-right">Buy ₹</th>
            <th className="px-3 py-2.5 text-xs font-semibold text-gray-500 text-right">Sell ₹</th>
            <th className="px-3 py-2.5 text-xs font-semibold text-gray-500 text-right">Stock</th>
            <th className="px-3 py-2.5 text-xs font-semibold text-gray-500 text-center w-16"></th>
          </tr></thead>
          <tbody className="divide-y divide-gray-50">
            {filtered.map((p) => {
              const stock = stocks.find(s => s.product.id === p.id);
              const qty = stock?.quantity ?? 0;
              const bp = branchPrices[p.id];
              const sellPrice = bp?.sellPrice ?? p.price;
              const costPr = bp?.costPrice ?? p.costPrice;
              const isEd = editId === p.id;
              return (
                <tr key={p.id} className={`hover:bg-gray-50 ${selected.has(p.id) ? "bg-blue-50/50" : ""}`}>
                  {isEd ? (
                    <>
                      <td className="px-2 py-2"></td>
                      <td className="px-2 py-2"></td>
                      <td className="px-4 py-2"><input type="text" value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full px-2 py-1 rounded border text-sm text-gray-800 outline-none focus:border-brand-blue" /></td>
                      <td className="px-3 py-2"><select value={editCat} onChange={(e) => setEditCat(e.target.value)} className="px-2 py-1 rounded border text-xs text-gray-800 outline-none">{categories.map(c => <option key={c} value={c}>{c}</option>)}</select></td>
                      <td className="px-3 py-2"><input type="number" value={editCostPrice} onChange={(e) => setEditCostPrice(e.target.value)} className="w-16 px-2 py-1 rounded border text-sm text-right text-gray-800 outline-none focus:border-brand-blue" placeholder="Buy" /></td>
                      <td className="px-3 py-2"><input type="number" value={editSellPrice} onChange={(e) => setEditSellPrice(e.target.value)} className="w-16 px-2 py-1 rounded border text-sm text-right text-gray-800 outline-none focus:border-brand-blue" /></td>
                      <td className="px-3 py-2 text-right text-sm font-medium">{qty}</td>
                      <td className="px-3 py-2 text-center">
                        <button onClick={() => handleEdit(p.id)} className="text-xs bg-green-500 text-white px-2 py-1 rounded mr-1">✓</button>
                        <button onClick={() => setEditId(null)} className="text-xs text-gray-400">✕</button>
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="px-2 py-1.5"><input type="checkbox" checked={selected.has(p.id)} onChange={() => toggleSelect(p.id)} className="rounded" /></td>
                      <td className="px-2 py-1.5">
                        <label className="cursor-pointer block w-10 h-10 rounded-lg overflow-hidden bg-gray-100 border border-gray-200 hover:border-brand-blue transition relative group">
                          {p.image ? (
                            <img src={`${p.image}?t=${Date.now()}`} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <span className="w-full h-full flex items-center justify-center text-gray-300 text-lg">📷</span>
                          )}
                          <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white text-[9px] font-medium">
                            {uploadingId === p.id ? "..." : "📤"}
                          </span>
                          <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImageUpload(p.id, f); e.target.value = ""; }} />
                        </label>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-medium text-gray-800">{p.name}</span>
                        <span className="text-xs text-gray-400 ml-1">({p.unit})</span>
                      </td>
                      <td className="px-3 py-2.5"><span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full capitalize">{p.category}</span></td>
                      <td className="px-3 py-2.5 text-right font-medium text-red-400">{costPr > 0 ? `₹${costPr}` : "—"}</td>
                      <td className="px-3 py-2.5 text-right font-medium text-green-600">₹{sellPrice}</td>
                      <td className="px-3 py-2.5 text-right"><span className={`font-bold ${qty <= 0 ? "text-red-500" : qty <= 5 ? "text-yellow-500" : "text-gray-800"}`}>{qty}</span></td>
                      <td className="px-3 py-2.5 text-center flex gap-2 justify-center">
                        <button onClick={() => { setEditId(p.id); setEditName(p.name); setEditUnit(p.unit); setEditCat(p.category); setEditSellPrice(String(sellPrice)); setEditCostPrice(String(costPr || '')); }}
                          className="text-xs text-blue-500 hover:text-blue-700 font-medium">Edit</button>
                        <button onClick={async () => { if (!confirm(`Delete ${p.name}?`)) return; await fetch("/api/products", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: p.id, isActive: false }) }); router.refresh(); }}
                          className="text-xs text-red-400 hover:text-red-600 font-medium">Del</button>
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add Product Modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl">
            <h2 className="text-lg font-bold text-gray-800 mb-4">Add New Item</h2>
            <div className="space-y-3">
              <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Item name" />
              <div className="grid grid-cols-2 gap-3">
                <select value={newUnit} onChange={(e) => setNewUnit(e.target.value)} className="px-4 py-3 rounded-xl border text-gray-800">
                  <option value="packet">Packet</option><option value="liter">Liter</option><option value="kg">Kg</option><option value="250g">250g</option><option value="½ kg">½ Kg</option><option value="box">Box</option><option value="pack">Pack</option><option value="piece">Piece</option>
                </select>
                <select value={newCat} onChange={(e) => setNewCat(e.target.value)} className="px-4 py-3 rounded-xl border text-gray-800">
                  {categories.map(c => <option key={c} value={c}>{c}</option>)}<option value="other">Other</option>
                </select>
              </div>
              <input type="number" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Sell price ₹" />
            </div>
            <div className="flex gap-3 mt-4">
              <button onClick={() => setShowAdd(false)} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button>
              <button onClick={handleAdd} disabled={adding} className="flex-1 py-3 rounded-xl bg-brand-blue text-white font-medium disabled:opacity-50">{adding ? "..." : "Add"}</button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Price Modal */}
      {showBulk && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl">
            <h2 className="text-lg font-bold text-gray-800 mb-1">Bulk Set Price</h2>
            <p className="text-xs text-gray-400 mb-4">{selected.size} products selected — leave blank to skip</p>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-gray-500 mb-1 block">Buy Price ₹</label>
                <input type="number" value={bulkCostPrice} onChange={(e) => setBulkCostPrice(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Leave blank to skip" />
              </div>
              <div>
                <label className="text-xs text-gray-500 mb-1 block">Sell Price ₹</label>
                <input type="number" value={bulkSellPrice} onChange={(e) => setBulkSellPrice(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Leave blank to skip" />
              </div>
            </div>
            <div className="flex gap-3 mt-4">
              <button onClick={() => { setShowBulk(false); setBulkSellPrice(""); setBulkCostPrice(""); }} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button>
              <button onClick={handleBulkUpdate} disabled={bulkSaving || (bulkSellPrice === "" && bulkCostPrice === "")} className="flex-1 py-3 rounded-xl bg-green-600 text-white font-medium disabled:opacity-50">{bulkSaving ? "..." : "Apply"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}



/* ==================== CUSTOMERS TAB ==================== */
function CustomersTab({ customers, router, activeBranch, onSettle }: { customers: Customer[]; router: ReturnType<typeof useRouter>; activeBranch: string; onSettle?: () => void }) {
  const [showAdd, setShowAdd] = useState(false);
  const [editModal, setEditModal] = useState<Customer | null>(null);
  const [settleModal, setSettleModal] = useState<Customer | null>(null);
  const [settleAmount, setSettleAmount] = useState("");
  const [settling, setSettling] = useState(false);
  const [newName, setNewName] = useState(""); const [newPhone, setNewPhone] = useState("");
  const [newItem, setNewItem] = useState("1L Milk"); const [newQty, setNewQty] = useState("1");
  const [newPrice, setNewPrice] = useState("85"); const [newAdvance, setNewAdvance] = useState("");
  const [adding, setAdding] = useState(false);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [calendars, setCalendars] = useState<Record<string, Record<string, boolean>>>({});
  const [loadingCal, setLoadingCal] = useState(false);
  const [summaries, setSummaries] = useState<Record<string, { totalDelivered: number; totalAmount: number; advance: number; remaining: number }>>({});
  const [adHocModal, setAdHocModal] = useState<{ customerId: string; day: number } | null>(null);
  const [adHocItem, setAdHocItem] = useState(""); const [adHocQty, setAdHocQty] = useState("1"); const [adHocPrice, setAdHocPrice] = useState("");
  const [dayDetailModal, setDayDetailModal] = useState<{ customerId: string; day: number; items: { item: string; qty: number; price: number; delivered: boolean }[] } | null>(null);
  const yr = Number(month.split("-")[0]); const mo = Number(month.split("-")[1]);
  const daysInMonth = new Date(yr, mo, 0).getDate();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setEditModal(null); loadAll(); }, [month, activeBranch, customers.length]);
  async function loadAll() { setLoadingCal(true); const cals: typeof calendars = {}; const sums: typeof summaries = {}; for (const c of customers) { try { const res = await fetch(`/api/customer-deliveries?customerId=${c.id}&month=${month}`); if (res.ok) { const data = await res.json(); const dayMap: Record<string, boolean> = {}; for (const d of data.days) { const dayNum = String(new Date(d.date).getUTCDate()); if (d.delivered) dayMap[dayNum] = true; else if (dayMap[dayNum] === undefined) dayMap[dayNum] = false; } cals[c.id] = dayMap; sums[c.id] = data; } } catch { /* */ } } setCalendars(cals); setSummaries(sums); setLoadingCal(false); }
  async function toggleDay(cid: string, day: number) { const k = String(day); const cur = calendars[cid]?.[k]; const nv = cur === true ? false : true; setCalendars(p => ({ ...p, [cid]: { ...p[cid], [k]: nv } })); await fetch("/api/customer-deliveries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerId: cid, date: `${month}-${String(day).padStart(2,"0")}`, delivered: nv }) }); const res = await fetch(`/api/customer-deliveries?customerId=${cid}&month=${month}`); if (res.ok) { const d = await res.json(); setSummaries(p => ({ ...p, [cid]: d })); const dayMap: Record<string, boolean> = {}; for (const dd of d.days) { const dayNum = String(new Date(dd.date).getUTCDate()); if (dd.delivered) dayMap[dayNum] = true; else if (dayMap[dayNum] === undefined) dayMap[dayNum] = false; } setCalendars(p => ({ ...p, [cid]: dayMap })); } }
  async function addAdHocItem() { if (!adHocModal || !adHocItem || !adHocPrice) { toast.error("Fill item and price"); return; } await fetch("/api/customer-deliveries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerId: adHocModal.customerId, date: `${month}-${String(adHocModal.day).padStart(2,"0")}`, item: adHocItem, qty: Number(adHocQty) || 1, price: Number(adHocPrice) || 0 }) }); toast.success("Item added"); setAdHocModal(null); setAdHocItem(""); setAdHocQty("1"); setAdHocPrice(""); const res = await fetch(`/api/customer-deliveries?customerId=${adHocModal.customerId}&month=${month}`); if (res.ok) { const d = await res.json(); setSummaries(p => ({ ...p, [adHocModal.customerId]: d })); const dayMap: Record<string, boolean> = {}; for (const dd of d.days) { const dayNum = String(new Date(dd.date).getUTCDate()); if (dd.delivered) dayMap[dayNum] = true; else if (dayMap[dayNum] === undefined) dayMap[dayNum] = false; } setCalendars(p => ({ ...p, [adHocModal.customerId]: dayMap })); } router.refresh(); }
  function showDayDetail(cid: string, day: number) { const sum = summaries[cid]; if (!sum) return; const dateStr = `${month}-${String(day).padStart(2,"0")}`; const dayDate = new Date(dateStr).getUTCDate(); const dayItems = ((sum as any).days || []).filter((d: any) => new Date(d.date).getUTCDate() === dayDate).map((d: any) => ({ item: d.item || "Milk", qty: d.qty, price: d.price, delivered: d.delivered })); if (dayItems.length > 0) setDayDetailModal({ customerId: cid, day, items: dayItems }); else setAdHocModal({ customerId: cid, day }); }
  const handleAdd = async () => { if (!newName) { toast.error("Name required"); return; } setAdding(true); try { const res = await fetch("/api/customers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newName, phone: newPhone, dailyItem: newItem, dailyQty: Number(newQty), dailyPrice: Number(newPrice), advance: Number(newAdvance) || 0, branchId: activeBranch }) }); if (res.ok) { toast.success("Added"); setShowAdd(false); setNewName(""); setNewPhone(""); setNewItem("1L Milk"); setNewQty("1"); setNewPrice("85"); setNewAdvance(""); router.refresh(); } } catch { toast.error("Failed"); } setAdding(false); };
  const handleEdit = async () => { if (!editModal) return; try { await fetch("/api/customers", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: editModal.id, name: editModal.name, phone: editModal.phone, dailyItem: editModal.dailyItem, dailyQty: editModal.dailyQty, dailyPrice: editModal.dailyPrice, advance: editModal.advance }) }); toast.success("Updated"); setEditModal(null); router.refresh(); } catch { toast.error("Failed"); } };
  const handleDelete = async (id: string, name: string) => { if (!confirm(`Delete ${name}?`)) return; try { await fetch("/api/customers", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }); toast.success("Deleted"); router.refresh(); } catch { toast.error("Failed"); } };
  const handleSettle = async () => { if (!settleModal || !settleAmount) return; setSettling(true); try { const payAmt = Number(settleAmount); const advance = settleModal.advance || 0; const totalSettlement = payAmt + advance; /* Record payment for cash amount */ const res = await fetch("/api/customer-payments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerId: settleModal.id, date: new Date().toISOString().slice(0,10), amount: totalSettlement, mode: "cash", note: advance > 0 ? `Cash ₹${payAmt} + Advance ₹${advance}` : undefined }) }); if (res.ok) { toast.success(`Settled! Cash ₹${payAmt}${advance > 0 ? ` + Advance ₹${advance}` : ""}`); /* Reset advance to 0 after settlement */ if (advance > 0) { await fetch("/api/customers", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: settleModal.id, advance: 0 }) }); } setSettleModal(null); setSettleAmount(""); router.refresh(); onSettle?.(); } else { const d = await res.json(); toast.error(d.error || "Failed"); } } catch { toast.error("Failed"); } setSettling(false); };
  const handleToggleActive = async (c: Customer) => { const newStatus = !c.isActive; try { await fetch("/api/customers", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: c.id, isActive: newStatus }) }); toast.success(newStatus ? `${c.name} resumed` : `${c.name} paused`); router.refresh(); } catch { toast.error("Failed"); } };
  const prevMonth = () => { const d = new Date(month + "-01"); d.setMonth(d.getMonth() - 1); setMonth(d.toISOString().slice(0, 7)); };
  const nextMonth = () => { const d = new Date(month + "-01"); d.setMonth(d.getMonth() + 1); setMonth(d.toISOString().slice(0, 7)); };
  const monthLabel = new Date(month + "-01").toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const activeCustomers = customers.filter(c => c.isActive !== false);
  const pausedCustomers = customers.filter(c => c.isActive === false);
  const totalCollect = customers.reduce((s, c) => s + Math.max(0, c.balance - (c.advance || 0)), 0);
  const totalAdvance = customers.reduce((s, c) => s + (c.advance || 0), 0);
  const monthTotal = Object.values(summaries).reduce((s, sum) => s + (sum.totalAmount || 0), 0);
  return (<div>
    <div className="flex items-center justify-between mb-4"><div className="flex items-center gap-3"><button onClick={prevMonth} className="w-8 h-8 rounded-lg border flex items-center justify-center text-gray-500 hover:bg-gray-50">‹</button><span className="text-sm font-semibold text-gray-800 min-w-[140px] text-center">{monthLabel}</span><button onClick={nextMonth} className="w-8 h-8 rounded-lg border flex items-center justify-center text-gray-500 hover:bg-gray-50">›</button></div><div className="flex items-center gap-3 flex-wrap">{monthTotal > 0 && <span className="text-sm text-gray-500">This Month: <span className="font-bold text-blue-600">₹{monthTotal.toLocaleString("en-IN")}</span></span>}<span className="text-sm text-gray-500">Due: <span className="font-bold text-red-500">₹{totalCollect.toLocaleString("en-IN")}</span></span>{totalAdvance > 0 && <span className="text-sm text-gray-400">Adv: <span className="font-bold text-green-600">₹{totalAdvance.toLocaleString("en-IN")}</span></span>}<button onClick={() => setShowAdd(true)} className="flex items-center gap-1 bg-brand-blue text-white px-4 py-2 rounded-xl text-sm font-medium"><FaPlus /> Add Customer</button>{customers.length > 0 && <button onClick={() => { const ids = customers.map(c => c.id).join(','); window.open(`/invoice/customer/all?branchId=${activeBranch}&month=${month}&ids=${ids}`, '_blank'); }} className="flex items-center gap-1 bg-green-600 text-white px-3 py-2 rounded-xl text-xs font-medium">📄 All Statements</button>}</div></div>
    {loadingCal && customers.length > 0 && <p className="text-center text-gray-400 py-8 animate-pulse">Loading...</p>}
    {/* Active Customers — show all active customers regardless of delivery data */}
    <div className="space-y-4">{activeCustomers.map((c) => { const cal = calendars[c.id] || {}; const sum = summaries[c.id] || { totalDelivered: 0, totalAmount: 0, advance: c.advance, remaining: 0 }; return (<div key={c.id} className="bg-white rounded-xl border p-4">
      <div className="flex items-center justify-between mb-3">
        <div><p className="font-semibold text-gray-800">{c.name} <span className="text-xs text-gray-400 ml-1">{c.phone || ""}</span></p><p className="text-xs text-gray-500">{c.dailyItem || "Milk"} · {c.dailyQty || 1}L = ₹{((c.dailyQty || 1) * (c.dailyPrice || 0)).toLocaleString("en-IN")}/day</p></div>
        <div className="flex items-center gap-2">
          <button onClick={() => { setSettleModal(c); setSettleAmount(String(Math.max(0, c.balance - (c.advance || 0)) || "")); }} className="text-xs bg-teal-50 text-teal-700 px-2 py-1 rounded-lg font-medium hover:bg-teal-100">💰 Settle</button>
          <button onClick={() => handleToggleActive(c)} className="text-xs bg-orange-50 text-orange-600 px-2 py-1 rounded-lg font-medium hover:bg-orange-100">⏸ Pause</button>
          <button onClick={() => window.open(`/invoice/customer/${c.id}?month=${month}`, '_blank')} className="text-xs text-green-600 hover:underline">📄</button>
          <button onClick={() => setEditModal({...c})} className="text-xs text-blue-500 hover:underline">Edit</button>
          <button onClick={() => handleDelete(c.id, c.name)} className="text-xs text-red-400 hover:underline">✕</button>
          <div className="text-right text-xs ml-2">{c.balance > 0 ? <p className="text-red-500 font-bold">₹{Math.max(0, c.balance - (c.advance || 0)).toLocaleString("en-IN")}{c.advance > 0 && <span className="text-green-500 font-normal ml-1">(adv ₹{c.advance})</span>}</p> : <p className="text-green-500 font-medium">Settled</p>}</div>
        </div>
      </div>
      <div className="flex flex-wrap gap-1">{Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => { const del = cal[String(day)] === true; const miss = cal[String(day)] === false; const dt = `${String(day).padStart(2,"0")}-${String(mo).padStart(2,"0")}`; return (<button key={day} onClick={() => toggleDay(c.id, day)} onContextMenu={(e) => { e.preventDefault(); showDayDetail(c.id, day); }} title={`${dt} (right-click to add item)`} className={`w-9 h-7 rounded text-[10px] font-medium transition ${del ? "bg-green-500 text-white" : miss ? "bg-red-100 text-red-500 border border-red-200" : "bg-gray-50 text-gray-400 border border-gray-100 hover:bg-gray-100"}`}>{dt}</button>); })}</div>
      <div className="flex items-center gap-4 mt-2 text-xs text-gray-500"><span>Delivered: <span className="font-bold text-gray-700">{sum.totalDelivered}</span></span><span>Amount: <span className="font-bold text-gray-700">₹{sum.totalAmount}</span></span><span>Days: <span className="font-bold text-gray-700">{Object.values(cal).filter(v => v === true).length}</span></span><button onClick={() => setAdHocModal({ customerId: c.id, day: new Date().getDate() })} className="text-[10px] bg-purple-50 text-purple-600 px-2 py-0.5 rounded font-medium hover:bg-purple-100">+ Extra Item</button></div>
    </div>); })}{activeCustomers.length === 0 && pausedCustomers.length === 0 && <div className="bg-white rounded-2xl border p-12 text-center text-gray-400"><p>No delivery customers yet</p></div>}</div>
    {/* Paused Customers */}
    {pausedCustomers.length > 0 && (<div className="mt-6"><h3 className="text-sm font-semibold text-gray-500 mb-3">⏸ Paused ({pausedCustomers.length})</h3><div className="space-y-2">{pausedCustomers.map(c => (<div key={c.id} className="bg-gray-50 rounded-xl border border-gray-200 p-3 flex items-center justify-between"><div><p className="font-medium text-gray-600">{c.name} <span className="text-xs text-gray-400">{c.phone || ""}</span></p><p className="text-[10px] text-gray-400">{c.dailyItem} · {c.dailyQty}L</p></div><div className="flex items-center gap-2">{c.balance > 0 && <span className="text-xs font-bold text-red-500">₹{c.balance.toLocaleString("en-IN")}</span>}{c.balance > 0 && <button onClick={() => { setSettleModal(c); setSettleAmount(String(c.balance)); }} className="text-xs bg-teal-50 text-teal-700 px-2 py-1 rounded-lg font-medium">💰 Settle</button>}<button onClick={() => handleToggleActive(c)} className="text-xs bg-green-50 text-green-600 px-2 py-1 rounded-lg font-medium">▶ Resume</button><button onClick={() => handleDelete(c.id, c.name)} className="text-xs text-red-400">✕</button></div></div>))}</div></div>)}
    {/* Ad-hoc Item Modal */}
    {adHocModal && (<div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"><h2 className="text-lg font-bold text-gray-800 mb-1">➕ Add Extra Item</h2><p className="text-sm text-gray-500 mb-4">For {customers.find(c => c.id === adHocModal.customerId)?.name} on {String(adHocModal.day).padStart(2,"0")}-{String(mo).padStart(2,"0")}-{yr}</p><div className="space-y-3"><input type="text" value={adHocItem} onChange={(e) => setAdHocItem(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Item (e.g. Ice Cream, Snack Box)" autoFocus /><div className="grid grid-cols-2 gap-3"><input type="number" value={adHocQty} onChange={(e) => setAdHocQty(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Qty" /><input type="number" value={adHocPrice} onChange={(e) => setAdHocPrice(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Price ₹" /></div>{adHocQty && adHocPrice && <div className="bg-purple-50 rounded-xl p-2 text-center text-xs text-gray-600">{adHocQty} × ₹{adHocPrice} = <span className="font-bold text-purple-700">₹{(Number(adHocQty)*Number(adHocPrice)).toLocaleString("en-IN")}</span></div>}</div><div className="flex gap-3 mt-4"><button onClick={() => { setAdHocModal(null); setAdHocItem(""); setAdHocQty("1"); setAdHocPrice(""); }} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button><button onClick={addAdHocItem} className="flex-1 py-3 rounded-xl bg-purple-600 text-white font-medium">Add</button></div></div></div>)}
    {/* Day Detail Modal */}
    {dayDetailModal && (<div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"><h2 className="text-lg font-bold text-gray-800 mb-1">📦 Day Details</h2><p className="text-sm text-gray-500 mb-4">{customers.find(c => c.id === dayDetailModal.customerId)?.name} — {String(dayDetailModal.day).padStart(2,"0")}/{String(mo).padStart(2,"0")}/{yr}</p><div className="space-y-2">{dayDetailModal.items.map((it, i) => (<div key={i} className={`flex items-center justify-between p-2 rounded-lg ${it.delivered ? "bg-green-50" : "bg-red-50"}`}><span className="text-sm text-gray-800">{it.item || "Milk"}</span><span className="text-xs text-gray-500">{it.qty} × ₹{it.price} = <span className="font-bold">₹{(it.qty*it.price).toLocaleString("en-IN")}</span></span></div>))}<div className="border-t pt-2 mt-2 text-right text-sm font-bold text-gray-800">Total: ₹{dayDetailModal.items.filter(i => i.delivered).reduce((s, i) => s + i.qty*i.price, 0).toLocaleString("en-IN")}</div></div><div className="flex gap-3 mt-4"><button onClick={() => setDayDetailModal(null)} className="flex-1 py-3 rounded-xl border text-gray-600">Close</button><button onClick={() => { setDayDetailModal(null); setAdHocModal({ customerId: dayDetailModal.customerId, day: dayDetailModal.day }); }} className="flex-1 py-3 rounded-xl bg-purple-600 text-white font-medium">+ Add Item</button></div></div></div>)}
    {/* Settle Modal */}
    {settleModal && (()=>{ const netDue = Math.max(0, settleModal.balance - (settleModal.advance || 0)); return (<div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"><h2 className="text-lg font-bold text-gray-800 mb-1">💰 Settle Payment</h2><p className="text-sm text-gray-500 mb-1">{settleModal.name}</p><div className="text-xs text-gray-500 mb-4 space-y-0.5"><p>Total Deliveries: <span className="font-bold text-gray-800">₹{settleModal.balance.toLocaleString("en-IN")}</span></p>{settleModal.advance > 0 && <p>Advance Already Paid: <span className="font-bold text-green-600">- ₹{settleModal.advance.toLocaleString("en-IN")}</span></p>}<p className="text-sm pt-1">Net to Collect: <span className="font-bold text-orange-600">₹{netDue.toLocaleString("en-IN")}</span></p>{settleModal.advance > 0 && <p className="text-[10px] text-gray-400 pt-1">Advance will reset to ₹0 after full settlement</p>}</div><div className="space-y-3"><input type="number" value={settleAmount} onChange={(e) => setSettleAmount(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800 text-lg font-bold text-center" placeholder="₹ Amount" autoFocus /><div className="flex gap-2 flex-wrap">{[netDue, settleModal.balance, 500, 1000].filter((v, i, a) => v > 0 && a.indexOf(v) === i).map(v => (<button key={v} onClick={() => setSettleAmount(String(v))} className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${settleAmount === String(v) ? "bg-teal-500 text-white" : "bg-gray-50 text-gray-600"}`}>₹{v.toLocaleString("en-IN")}</button>))}</div></div><div className="flex gap-3 mt-4"><button onClick={() => { setSettleModal(null); setSettleAmount(""); }} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button><button onClick={handleSettle} disabled={settling || !settleAmount} className="flex-1 py-3 rounded-xl bg-teal-600 text-white font-medium disabled:opacity-50">{settling ? "..." : "Record Payment"}</button></div></div></div>); })()}
    {showAdd && (<div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"><h2 className="text-lg font-bold text-gray-800 mb-4">Add Delivery Customer</h2><div className="space-y-3"><input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Customer name" /><input type="text" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Phone (optional)" /><div><label className="block text-xs text-gray-500 mb-1">Item</label><input type="text" value={newItem} onChange={(e) => setNewItem(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="e.g. Milk" /></div><div><label className="block text-xs text-gray-500 mb-1">Quantity per day (in liters or packets)</label><div className="flex gap-2 mb-2">{[0.5, 1, 1.5, 2].map(q => (<button key={q} type="button" onClick={() => setNewQty(String(q))} className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${newQty === String(q) ? "bg-brand-blue text-white border-brand-blue" : "bg-gray-50 text-gray-600"}`}>{q}L</button>))}</div><input type="number" step="0.5" value={newQty} onChange={(e) => setNewQty(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Or type custom qty" /></div><div className="grid grid-cols-2 gap-3"><div><label className="block text-xs text-gray-500 mb-1">Price per day ₹</label><input type="number" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="₹85" /></div><div><label className="block text-xs text-gray-500 mb-1">Advance ₹</label><input type="number" value={newAdvance} onChange={(e) => setNewAdvance(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="₹0" /></div></div>{newQty && newPrice && <div className="bg-blue-50 rounded-xl p-2 text-center text-xs text-gray-600">{newQty}L × ₹{newPrice}/day = <span className="font-bold text-blue-700">₹{(Number(newQty) * Number(newPrice)).toLocaleString("en-IN")}/day</span></div>}</div><div className="flex gap-3 mt-4"><button onClick={() => setShowAdd(false)} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button><button onClick={handleAdd} disabled={adding} className="flex-1 py-3 rounded-xl bg-brand-blue text-white font-medium disabled:opacity-50">{adding ? "..." : "Add"}</button></div></div></div>)}
    {editModal && (<div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"><h2 className="text-lg font-bold text-gray-800 mb-4">Edit Customer</h2><div className="space-y-3"><input type="text" value={editModal.name} onChange={(e) => setEditModal({...editModal, name: e.target.value})} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Name" /><input type="text" value={editModal.phone || ""} onChange={(e) => setEditModal({...editModal, phone: e.target.value})} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Phone" /><input type="text" value={editModal.dailyItem} onChange={(e) => setEditModal({...editModal, dailyItem: e.target.value})} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Item" /><div><label className="block text-xs text-gray-500 mb-1">Quantity per day</label><div className="flex gap-2 mb-2">{[0.5, 1, 1.5, 2].map(q => (<button key={q} type="button" onClick={() => setEditModal({...editModal, dailyQty: q})} className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${editModal.dailyQty === q ? "bg-brand-blue text-white border-brand-blue" : "bg-gray-50 text-gray-600"}`}>{q}L</button>))}</div><input type="number" step="0.5" value={editModal.dailyQty} onChange={(e) => setEditModal({...editModal, dailyQty: Number(e.target.value)})} className="w-full px-4 py-3 rounded-xl border text-gray-800" /></div><div className="grid grid-cols-2 gap-3"><div><label className="block text-xs text-gray-500 mb-1">Price/day ₹</label><input type="number" value={editModal.dailyPrice} onChange={(e) => setEditModal({...editModal, dailyPrice: Number(e.target.value)})} className="w-full px-4 py-3 rounded-xl border text-gray-800" /></div><div><label className="block text-xs text-gray-500 mb-1">Advance ₹</label><input type="number" value={editModal.advance} onChange={(e) => setEditModal({...editModal, advance: Number(e.target.value)})} className="w-full px-4 py-3 rounded-xl border text-gray-800" /></div></div></div><div className="flex gap-3 mt-4"><button onClick={() => setEditModal(null)} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button><button onClick={handleEdit} className="flex-1 py-3 rounded-xl bg-brand-blue text-white font-medium">Save</button></div></div></div>)}
  </div>);
}

/* ==================== INVOICE TAB ==================== */
function InvoiceTab({ activeBranch, branches }: { activeBranch: string; branches: Branch[] }) {
  const branch = branches.find(b => b.id === activeBranch);
  const [billTo, setBillTo] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("1");
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [items, setItems] = useState<{ name: string; hsn: string; qty: string; price: string; gstPct: string }[]>([{ name: "", hsn: "", qty: "", price: "", gstPct: "0" }]);
  const [received, setReceived] = useState("0");
  const [terms, setTerms] = useState("Thanks for doing business with us!");
  const [signatory, setSignatory] = useState("");

  const addRow = () => setItems([...items, { name: "", hsn: "", qty: "", price: "", gstPct: "0" }]);
  const removeRow = (i: number) => setItems(items.filter((_, idx) => idx !== i));
  const updateItem = (i: number, field: string, value: string) => { const n = [...items]; (n[i] as any)[field] = value; setItems(n); };

  const calculated = items.map(it => {
    const qty = Number(it.qty) || 0;
    const price = Number(it.price) || 0;
    const gstPct = Number(it.gstPct) || 0;
    const amount = qty * price;
    const gstAmt = Math.round(amount * gstPct / 100 * 100) / 100;
    return { ...it, qty, price, gstPct, amount, gstAmt, total: amount + gstAmt };
  });

  const subTotal = calculated.reduce((s, it) => s + it.amount, 0);
  const totalGst = calculated.reduce((s, it) => s + it.gstAmt, 0);
  const grandTotal = subTotal + totalGst;
  const totalQty = calculated.reduce((s, it) => s + it.qty, 0);
  const balance = grandTotal - (Number(received) || 0);

  function numberToWords(num: number): string {
    if (num === 0) return "Zero rupees only.";
    const ones = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
    const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
    function convert(n: number): string {
      if (n < 20) return ones[n];
      if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
      if (n < 1000) return ones[Math.floor(n / 100)] + " hundred" + (n % 100 ? " and " + convert(n % 100) : "");
      if (n < 100000) return convert(Math.floor(n / 1000)) + " thousand" + (n % 1000 ? " " + convert(n % 1000) : "");
      if (n < 10000000) return convert(Math.floor(n / 100000)) + " lakh" + (n % 100000 ? " " + convert(n % 100000) : "");
      return convert(Math.floor(n / 10000000)) + " crore" + (n % 10000000 ? " " + convert(n % 10000000) : "");
    }
    const rupees = Math.floor(num);
    const paise = Math.round((num - rupees) * 100);
    let result = convert(rupees) + " rupees";
    if (paise > 0) result += " and " + convert(paise) + " paise";
    return result.charAt(0).toUpperCase() + result.slice(1) + " only.";
  }

  const handlePrint = () => { window.print(); };

  return (<div>
    {/* Entry Form */}
    <div className="bg-white rounded-2xl border p-6 mb-6 print:hidden">
      <h2 className="text-lg font-bold text-gray-800 mb-4">📄 Generate Tax Invoice</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
        <div><label className="block text-xs text-gray-500 mb-1">Bill To (Customer/Company)</label><input type="text" value={billTo} onChange={e => setBillTo(e.target.value)} className="w-full px-3 py-2 rounded-xl border text-sm text-gray-800" placeholder="e.g. Planet Production Service Pvt Ltd" /></div>
        <div><label className="block text-xs text-gray-500 mb-1">Invoice No</label><input type="text" value={invoiceNo} onChange={e => setInvoiceNo(e.target.value)} className="w-full px-3 py-2 rounded-xl border text-sm text-gray-800" /></div>
        <div><label className="block text-xs text-gray-500 mb-1">Date</label><input type="date" value={invoiceDate} onChange={e => setInvoiceDate(e.target.value)} className="w-full px-3 py-2 rounded-xl border text-sm text-gray-800" /></div>
      </div>

      <h3 className="text-sm font-semibold text-gray-700 mb-2">Items</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-xs mb-3">
          <thead><tr className="text-gray-500 bg-gray-50"><th className="px-2 py-2 text-left">#</th><th className="px-2 py-2 text-left">Item Name</th><th className="px-2 py-2">HSN/SAC</th><th className="px-2 py-2">Qty</th><th className="px-2 py-2">Price/Unit ₹</th><th className="px-2 py-2">GST %</th><th className="px-2 py-2">Amount</th><th className="px-2 py-2"></th></tr></thead>
          <tbody>{items.map((it, i) => (<tr key={i} className="border-t"><td className="px-2 py-1 text-gray-500">{i + 1}</td><td className="px-1 py-1"><input type="text" value={it.name} onChange={e => updateItem(i, "name", e.target.value)} className="w-full px-2 py-1.5 rounded border text-sm" placeholder="Buffalo Milk" /></td><td className="px-1 py-1"><input type="text" value={it.hsn} onChange={e => updateItem(i, "hsn", e.target.value)} className="w-20 px-2 py-1.5 rounded border text-sm text-center" placeholder="" /></td><td className="px-1 py-1"><input type="number" value={it.qty} onChange={e => updateItem(i, "qty", e.target.value)} className="w-16 px-2 py-1.5 rounded border text-sm text-center" /></td><td className="px-1 py-1"><input type="number" value={it.price} onChange={e => updateItem(i, "price", e.target.value)} className="w-20 px-2 py-1.5 rounded border text-sm text-center" /></td><td className="px-1 py-1"><input type="number" value={it.gstPct} onChange={e => updateItem(i, "gstPct", e.target.value)} className="w-14 px-2 py-1.5 rounded border text-sm text-center" /></td><td className="px-2 py-1 text-right font-medium">₹{((Number(it.qty)||0)*(Number(it.price)||0)).toLocaleString("en-IN")}</td><td className="px-1 py-1">{items.length > 1 && <button onClick={() => removeRow(i)} className="text-red-400 hover:text-red-600">✕</button>}</td></tr>))}</tbody>
        </table>
      </div>
      <button onClick={addRow} className="text-xs text-blue-600 hover:underline mb-4">+ Add Row</button>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
        <div><label className="block text-xs text-gray-500 mb-1">Amount Received ₹</label><input type="number" value={received} onChange={e => setReceived(e.target.value)} className="w-full px-3 py-2 rounded-xl border text-sm text-gray-800" /></div>
        <div><label className="block text-xs text-gray-500 mb-1">Terms & Conditions</label><input type="text" value={terms} onChange={e => setTerms(e.target.value)} className="w-full px-3 py-2 rounded-xl border text-sm text-gray-800" /></div>
        <div><label className="block text-xs text-gray-500 mb-1">Signatory Name</label><input type="text" value={signatory} onChange={e => setSignatory(e.target.value)} className="w-full px-3 py-2 rounded-xl border text-sm text-gray-800" placeholder="e.g. Arjun" /></div>
      </div>

      <button onClick={handlePrint} className="mt-4 px-6 py-2.5 bg-brand-blue text-white rounded-xl text-sm font-medium hover:opacity-90">🖨️ Print Invoice</button>
    </div>

    {/* Print Preview */}
    <div className="bg-white rounded-2xl border p-8 max-w-[210mm] mx-auto print:border-none print:rounded-none print:p-4 print:max-w-none" id="invoice-print">
      <h1 className="text-center text-xl font-bold text-gray-900 mb-4">Tax Invoice</h1>

      {/* Header */}
      <div className="border p-4 mb-4">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center flex-shrink-0"><GiCow className="text-3xl text-orange-600" /></div>
          <div className="flex-1">
            <h2 className="text-xl font-bold text-gray-900">{branch?.shopName || branch?.name || "SRI CHENNAKESAVA MILK CENTER"}</h2>
            <p className="text-xs text-gray-600">{branch?.address || ""}</p>
            <div className="flex gap-8 mt-1 text-xs text-gray-600">
              {branch?.phone && <span>Phone: {branch.phone}</span>}
              {branch?.email && <span>Email: <span className="text-blue-600">{branch.email}</span></span>}
            </div>
          </div>
        </div>
      </div>

      {/* Bill To + Invoice Details */}
      <div className="grid grid-cols-2 border mb-4">
        <div className="p-3 border-r"><p className="text-[10px] text-gray-500 font-semibold">Bill To:</p><p className="text-sm font-semibold text-gray-800 mt-1">{billTo || "—"}</p></div>
        <div className="p-3"><p className="text-[10px] text-gray-500 font-semibold">Invoice Details:</p><p className="text-xs text-gray-700 mt-1">No: {invoiceNo}</p><p className="text-xs text-gray-700">Date: {new Date(invoiceDate).toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" })}</p></div>
      </div>

      {/* Items Table */}
      <table className="w-full text-xs border-collapse border mb-4">
        <thead><tr className="bg-gray-100"><th className="border px-2 py-1.5 text-left">#</th><th className="border px-2 py-1.5 text-left">Item name</th><th className="border px-2 py-1.5 text-center">HSN/SAC</th><th className="border px-2 py-1.5 text-center">Quantity</th><th className="border px-2 py-1.5 text-center">Price/Unit(₹)</th><th className="border px-2 py-1.5 text-center">GST(₹)</th><th className="border px-2 py-1.5 text-right">Amount(₹)</th></tr></thead>
        <tbody>
          {calculated.filter(it => it.name).map((it, i) => (<tr key={i}><td className="border px-2 py-1.5">{i + 1}</td><td className="border px-2 py-1.5 font-medium">{it.name}</td><td className="border px-2 py-1.5 text-center">{it.hsn || ""}</td><td className="border px-2 py-1.5 text-center">{it.qty}</td><td className="border px-2 py-1.5 text-center">{it.price}</td><td className="border px-2 py-1.5 text-center">{it.gstAmt > 0 ? `${it.gstAmt.toFixed(2)} ₹(${it.gstPct}%)` : `0.00 ₹(0%)`}</td><td className="border px-2 py-1.5 text-right">{it.amount.toLocaleString("en-IN")} ₹</td></tr>))}
          <tr className="font-bold bg-gray-50"><td className="border px-2 py-1.5"></td><td className="border px-2 py-1.5">Total</td><td className="border px-2 py-1.5"></td><td className="border px-2 py-1.5 text-center">{totalQty}</td><td className="border px-2 py-1.5"></td><td className="border px-2 py-1.5 text-center">{totalGst > 0 ? `${totalGst.toFixed(2)} ₹` : "0.00 ₹(0%)"}</td><td className="border px-2 py-1.5 text-right">{grandTotal.toLocaleString("en-IN")} ₹</td></tr>
        </tbody>
      </table>

      {/* Tax Summary + Totals */}
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div className="border p-3">
          <p className="text-[10px] font-bold text-gray-700 mb-2">Tax Summary:</p>
          <table className="w-full text-[10px]">
            <thead><tr className="text-gray-500"><th className="py-1">HSN/SAC</th><th>Taxable amount (₹)</th><th>CGST Rate</th><th>CGST Amt</th><th>SGST Rate</th><th>SGST Amt</th><th>Total Tax</th></tr></thead>
            <tbody><tr className="text-center"><td></td><td>{subTotal.toLocaleString("en-IN")} ₹</td><td>{totalGst > 0 ? (calculated[0]?.gstPct / 2) : 0}%</td><td>{(totalGst / 2).toFixed(2)}</td><td>{totalGst > 0 ? (calculated[0]?.gstPct / 2) : 0}%</td><td>{(totalGst / 2).toFixed(2)}</td><td>{totalGst.toFixed(2)}</td></tr><tr className="font-bold text-center border-t"><td>TOTAL</td><td>{subTotal.toLocaleString("en-IN")} ₹</td><td></td><td>{(totalGst / 2).toFixed(2)}</td><td></td><td>{(totalGst / 2).toFixed(2)}</td><td>{totalGst.toFixed(2)}</td></tr></tbody>
          </table>
        </div>
        <div className="border p-3 text-xs">
          <div className="flex justify-between py-1"><span className="text-gray-500">Sub Total :</span><span>{subTotal.toLocaleString("en-IN")} ₹</span></div>
          <div className="flex justify-between py-1 font-bold border-t"><span>Total :</span><span>{grandTotal.toLocaleString("en-IN")} ₹</span></div>
          <div className="mt-2 pt-2 border-t"><p className="text-[10px] text-gray-500 font-semibold">Invoice Amount in Words:</p><p className="text-[10px] text-gray-700 italic mt-0.5">{numberToWords(grandTotal)}</p></div>
          <div className="mt-2 pt-2 border-t space-y-1">
            <div className="flex justify-between"><span className="text-gray-500">Received :</span><span>{Number(received).toLocaleString("en-IN")} ₹</span></div>
            <div className="flex justify-between font-bold"><span>Balance :</span><span className={balance > 0 ? "text-red-600" : "text-green-600"}>{balance.toLocaleString("en-IN")} ₹</span></div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="border p-3 mb-4"><p className="text-[10px] font-bold text-gray-700">Terms & Conditions:</p><p className="text-[10px] text-gray-600 mt-1">{terms}</p></div>
      <div className="flex justify-end"><div className="border p-4 w-64 text-center"><p className="text-[10px] font-bold text-gray-700">For {branch?.shopName || branch?.name || "SRI CHENNAKESAVA"}:</p><div className="h-12 flex items-end justify-center">{signatory && <p className="text-sm italic text-gray-600">{signatory}</p>}</div><p className="text-[10px] text-gray-500 border-t pt-1">Authorized Signatory</p></div></div>
    </div>
  </div>);
}

/* ==================== VENDORS TAB ==================== */
function VendorsTab({ suppliers, products, router, activeBranch, branches, isAdmin }: { suppliers: Supplier[]; products: Product[]; router: ReturnType<typeof useRouter>; activeBranch: string; branches: Branch[]; isAdmin: boolean }) {
  const [showAdd, setShowAdd] = useState(false); const [newName, setNewName] = useState(""); const [newPhone, setNewPhone] = useState(""); const [adding, setAdding] = useState(false);
  const [selectedBranches, setSelectedBranches] = useState<string[]>([activeBranch]);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [vendorData, setVendorData] = useState<Record<string, { entries: { id: string; date: string; item: string; productId?: string | null; product?: { id: string; name: string } | null; quantity: number; price: number; total: number }[]; payments: { id: string; date: string; amount: number; note: string | null }[]; totalBilled: number; totalPaid: number; remaining: number }>>({});
  const [billModal, setBillModal] = useState<Supplier | null>(null);
  const [payModal, setPayModal] = useState<Supplier | null>(null);
  const [billDate, setBillDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [billProductId, setBillProductId] = useState(""); const [billItem, setBillItem] = useState(""); const [billQty, setBillQty] = useState(""); const [billPrice, setBillPrice] = useState(""); const [billing, setBilling] = useState(false);
  const [billSearch, setBillSearch] = useState(""); const [showItemDropdown, setShowItemDropdown] = useState(false);
  const [branchProducts, setBranchProducts] = useState<{ id: string; productId: string; sellPrice: number; costPrice: number; product: { id: string; name: string; unit: string; category: string } }[]>([]);
  useEffect(() => { if (!activeBranch) return; fetch(`/api/products?branchId=${activeBranch}`).then(r => r.ok ? r.json() : []).then(data => { if (Array.isArray(data)) setBranchProducts(data); }).catch(() => {}); }, [activeBranch]);
  const [editEntry, setEditEntry] = useState<{ id: string; type: string; date: string; item: string; count: string; price: string; amount: string; note: string; supplierId: string } | null>(null);
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payAmount, setPayAmount] = useState(""); const [payNote, setPayNote] = useState(""); const [paying, setPaying] = useState(false);
  const [subTab, setSubTab] = useState<"bills" | "payments">("bills");
  const [search, setSearch] = useState("");
  const branchSuppliers = suppliers.filter(s => s.branchId === activeBranch);
  const filtered = branchSuppliers.filter(s => s.name.toLowerCase().includes(search.toLowerCase()));
  const totalOwed = branchSuppliers.reduce((s, c) => s + Math.max(0, c.balance), 0);
  const prevMonth = () => { const d = new Date(month + "-01"); d.setMonth(d.getMonth() - 1); setMonth(d.toISOString().slice(0, 7)); };
  const nextMonth = () => { const d = new Date(month + "-01"); d.setMonth(d.getMonth() + 1); setMonth(d.toISOString().slice(0, 7)); };
  const monthLabel = new Date(month + "-01").toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  async function loadData(sid: string) { try { const res = await fetch(`/api/vendor-entries?supplierId=${sid}&month=${month}`); if (res.ok) { const d = await res.json(); setVendorData(p => ({ ...p, [sid]: d })); } } catch { /* */ } }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (expandedId) loadData(expandedId); }, [month]);
  useEffect(() => { setExpandedId(null); setVendorData({}); setSelectedBranches([activeBranch]); setBillModal(null); setPayModal(null); setEditEntry(null); }, [activeBranch]);
  const toggleExpand = (id: string) => { if (expandedId === id) { setExpandedId(null); return; } setExpandedId(id); setSubTab("bills"); loadData(id); };
  const handleAdd = async () => { if (!newName) { toast.error("Name required"); return; } if (selectedBranches.length === 0) { toast.error("Select at least one branch"); return; } setAdding(true); try { for (const bid of selectedBranches) { await fetch("/api/suppliers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newName, phone: newPhone, branchId: bid }) }); } toast.success(`Added to ${selectedBranches.length} branch${selectedBranches.length > 1 ? "es" : ""}`); setShowAdd(false); setNewName(""); setNewPhone(""); setSelectedBranches([activeBranch]); router.refresh(); } catch { toast.error("Failed"); } setAdding(false); };
  const handleDeleteVendor = async (id: string, name: string) => { if (!confirm(`Delete ${name} and all bills?`)) return; try { await fetch("/api/suppliers", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }); toast.success("Deleted"); router.refresh(); } catch { toast.error("Failed"); } };
  const handleBill = async () => { if ((!billProductId && !billItem) || !billQty || !billPrice) { toast.error("Fill all"); return; } setBilling(true); try { await fetch("/api/vendor-entries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ supplierId: billModal?.id, date: billDate, item: billItem, productId: billProductId || null, quantity: Number(billQty), price: Number(billPrice) }) }); toast.success("Bill added"); setBillModal(null); setBillItem(""); setBillProductId(""); setBillQty(""); setBillPrice(""); if (expandedId) loadData(expandedId); router.refresh(); } catch { toast.error("Failed"); } setBilling(false); };
  const handlePay = async () => { if (!payAmount) { toast.error("Enter amount"); return; } setPaying(true); try { await fetch("/api/vendor-payments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ supplierId: payModal?.id, date: payDate, amount: Number(payAmount), note: payNote }) }); toast.success("Payment recorded"); setPayModal(null); setPayAmount(""); setPayNote(""); if (expandedId) loadData(expandedId); router.refresh(); } catch { toast.error("Failed"); } setPaying(false); };
  const handleDeleteEntry = async (id: string, type: string) => { if (!confirm("Delete this entry?")) return; await fetch("/api/vendor-entries", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, type }) }); if (expandedId) loadData(expandedId); router.refresh(); };
  const handleEditEntry = async () => { if (!editEntry) return; try { await fetch("/api/vendor-entries", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(editEntry) }); toast.success("Updated"); setEditEntry(null); if (expandedId) loadData(expandedId); router.refresh(); } catch { toast.error("Failed"); } };

  return (<div>
    <div className="flex items-center justify-between mb-4"><div className="flex items-center gap-3"><button onClick={prevMonth} className="w-8 h-8 rounded-lg border flex items-center justify-center text-gray-500 hover:bg-gray-50">‹</button><span className="text-sm font-semibold text-gray-800 min-w-[140px] text-center">{monthLabel}</span><button onClick={nextMonth} className="w-8 h-8 rounded-lg border flex items-center justify-center text-gray-500 hover:bg-gray-50">›</button></div><div className="flex items-center gap-3"><span className="text-sm text-gray-500">You owe: <span className="font-bold text-orange-500">₹{totalOwed.toLocaleString("en-IN")}</span></span><button onClick={() => setShowAdd(true)} className="flex items-center gap-1 bg-brand-blue text-white px-4 py-2 rounded-xl text-sm font-medium"><FaPlus /> Add Vendor</button></div></div>
    <div className="flex items-center gap-3 mb-4"><div className="flex-1 relative"><FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm" /><input type="text" value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-9 pr-4 py-2.5 rounded-xl border text-sm text-gray-800" placeholder="Search vendors..." /></div></div>
    <div className="space-y-3">{filtered.map((s) => { const isExp = expandedId === s.id; const data = vendorData[s.id]; return (<div key={s.id} className="bg-white rounded-xl border overflow-hidden">
      <div className="p-3 flex items-center gap-3 cursor-pointer hover:bg-gray-50" onClick={() => toggleExpand(s.id)}>
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${s.balance > 0 ? "bg-orange-50" : "bg-gray-50"}`}><FaTruck className={s.balance > 0 ? "text-orange-500 text-sm" : "text-gray-400 text-sm"} /></div>
        <div className="flex-1"><p className="font-medium text-gray-800 text-sm">{s.name}</p><p className="text-xs text-gray-400">{s.phone || ""}</p></div>
        <div className="text-right mr-1">{s.balance > 0 ? <p className="text-sm font-bold text-orange-500">₹{s.balance.toLocaleString("en-IN")} due</p> : <p className="text-xs text-gray-400">Settled</p>}</div>
        <button onClick={(e) => { e.stopPropagation(); setBillModal(s); setBillDate(new Date().toISOString().slice(0,10)); }} className="text-xs bg-blue-50 text-blue-600 px-2 py-1.5 rounded-lg font-medium">+ Bill</button>
        <button onClick={(e) => { e.stopPropagation(); setPayModal(s); setPayDate(new Date().toISOString().slice(0,10)); }} className="text-xs bg-green-50 text-green-600 px-2 py-1.5 rounded-lg font-medium">₹ Pay</button>
        <button onClick={(e) => { e.stopPropagation(); handleDeleteVendor(s.id, s.name); }} className="text-xs text-red-400 hover:text-red-600">✕</button>
        <span className="text-gray-300 text-sm">{isExp ? "▲" : "▼"}</span>
      </div>
      {isExp && data && (<div className="border-t bg-gray-50 p-3">
        <div className="flex gap-3 mb-3 text-xs flex-wrap">
          <span className="bg-orange-50 text-orange-700 px-3 py-1 rounded-full font-medium">Billed: ₹{data.totalBilled.toLocaleString("en-IN")}</span>
          <span className="bg-green-50 text-green-700 px-3 py-1 rounded-full font-medium">Paid: ₹{data.totalPaid.toLocaleString("en-IN")}</span>
          <span className="bg-red-50 text-red-700 px-3 py-1 rounded-full font-medium">Remaining: ₹{data.remaining.toLocaleString("en-IN")}</span>
        </div>
        <table className="w-full text-xs"><thead><tr className="text-left text-gray-400 border-b"><th className="py-2 pr-2">Date</th><th className="py-2 pr-2">Item</th><th className="py-2 pr-2 text-right">Count</th><th className="py-2 pr-2 text-right">Price</th><th className="py-2 pr-2 text-right">Total</th><th className="py-2 w-12"></th></tr></thead><tbody className="divide-y divide-gray-100">
        {data.entries.map((e) => (<tr key={e.id} className="hover:bg-white"><td className="py-2 pr-2 text-gray-600">{new Date(e.date).toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit" })}</td><td className="py-2 pr-2 text-gray-800 font-medium">{e.product?.name || e.item || "—"}</td><td className="py-2 pr-2 text-right text-gray-600">{e.quantity}</td><td className="py-2 pr-2 text-right text-gray-600">₹{e.price}</td><td className="py-2 pr-2 text-right font-medium text-orange-600">₹{e.total.toLocaleString("en-IN")}</td><td className="py-2 flex gap-1 justify-end"><button onClick={() => setEditEntry({ id: e.id, type: "bill", date: new Date(e.date).toISOString().slice(0,10), item: e.product?.name || e.item || "", count: String(e.quantity), price: String(e.price), amount: "", note: "", supplierId: s.id })} className="text-blue-400 hover:text-blue-600 text-[10px]">✎</button><button onClick={() => handleDeleteEntry(e.id, "bill")} className="text-red-400 hover:text-red-600 text-[10px]">✕</button></td></tr>))}
        {data.entries.length === 0 && <tr><td colSpan={6} className="py-3 text-center text-gray-400">No bills</td></tr>}
        {data.payments.length > 0 && <tr><td colSpan={6} className="py-2 text-xs font-semibold text-green-700 bg-green-50/50">💰 Payments</td></tr>}
        {data.payments.map((p) => (<tr key={p.id} className="hover:bg-white bg-green-50/30"><td className="py-2 pr-2 text-gray-600">{new Date(p.date).toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit" })}</td><td className="py-2 pr-2 text-green-700 font-medium" colSpan={3}>{p.note || "Payment"}</td><td className="py-2 pr-2 text-right font-medium text-green-600">₹{p.amount.toLocaleString("en-IN")}</td><td className="py-2 flex gap-1 justify-end"><button onClick={() => setEditEntry({ id: p.id, type: "payment", date: new Date(p.date).toISOString().slice(0,10), item: "", count: "", price: "", amount: String(p.amount), note: p.note || "", supplierId: s.id })} className="text-blue-400 hover:text-blue-600 text-[10px]">✎</button><button onClick={() => handleDeleteEntry(p.id, "payment")} className="text-red-400 hover:text-red-600 text-[10px]">✕</button></td></tr>))}
        </tbody></table>
      </div>)}
    </div>); })}{filtered.length === 0 && <div className="bg-white rounded-2xl border p-12 text-center text-gray-400"><p>No vendors yet</p></div>}</div>
    {showAdd && (<div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"><h2 className="text-lg font-bold text-gray-800 mb-4">Add Vendor</h2><div className="space-y-3"><input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Vendor name" /><input type="text" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Phone (optional)" /><div><label className="block text-xs text-gray-500 mb-2">Add to branch{isAdmin ? "es" : ""}</label><div className="space-y-2">{branches.filter(b => b.isActive !== false).filter(b => isAdmin || b.id === activeBranch).map(b => (<label key={b.id} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer"><input type="checkbox" checked={selectedBranches.includes(b.id)} onChange={(e) => { if (e.target.checked) setSelectedBranches(prev => [...prev, b.id]); else setSelectedBranches(prev => prev.filter(id => id !== b.id)); }} className="rounded" />{b.name} {b.isMain && "⭐"}</label>))}</div></div></div><div className="flex gap-3 mt-4"><button onClick={() => { setShowAdd(false); setSelectedBranches([activeBranch]); }} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button><button onClick={handleAdd} disabled={adding} className="flex-1 py-3 rounded-xl bg-brand-blue text-white font-medium disabled:opacity-50">{adding ? "..." : `Add${selectedBranches.length > 1 ? ` to ${selectedBranches.length} branches` : ""}`}</button></div></div></div>)}
    {billModal && (<div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"><h2 className="text-lg font-bold text-gray-800 mb-1">Add Bill — {billModal.name}</h2><div className="space-y-3 mt-4"><input type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" />
      <div className="relative"><input type="text" value={billItem} onChange={(e) => { setBillItem(e.target.value); setBillSearch(e.target.value); setBillProductId(""); setShowItemDropdown(true); }} onFocus={() => setShowItemDropdown(true)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Search product (Milk, Ghee...)" autoComplete="off" />
        {showItemDropdown && (<div className="absolute z-10 w-full mt-1 bg-white border rounded-xl shadow-lg max-h-48 overflow-y-auto">{(branchProducts.length > 0 ? branchProducts : []).filter(bp => bp.product.name.toLowerCase().includes((billSearch || "").toLowerCase())).map(bp => (<button key={bp.productId} onClick={() => { setBillProductId(bp.productId); setBillItem(bp.product.name); setBillPrice(String(bp.costPrice > 0 ? bp.costPrice : '')); setShowItemDropdown(false); }} className="w-full px-4 py-2.5 text-left hover:bg-brand-light text-sm flex items-center justify-between"><span className="text-gray-800">{bp.product.name}</span><span className="text-xs text-gray-400">{bp.product.category} · Cost ₹{bp.costPrice > 0 ? bp.costPrice : '—'} · Sell ₹{bp.sellPrice}</span></button>))}{(branchProducts.length > 0 ? branchProducts : []).filter(bp => bp.product.name.toLowerCase().includes((billSearch || "").toLowerCase())).length === 0 && <p className="px-4 py-3 text-xs text-gray-400">No match</p>}</div>)}
      </div>
      <div className="grid grid-cols-2 gap-3"><input type="number" value={billQty} onChange={(e) => setBillQty(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Count" /><input type="number" value={billPrice} onChange={(e) => setBillPrice(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Price ₹" /></div>{billQty && billPrice && (<div className="bg-orange-50 rounded-xl p-3 text-center"><p className="text-sm">{billQty} × ₹{billPrice} = <span className="text-lg font-bold text-orange-600">₹{(Number(billQty)*Number(billPrice)).toLocaleString("en-IN")}</span></p></div>)}</div><div className="flex gap-3 mt-4"><button onClick={() => { setBillModal(null); setShowItemDropdown(false); setBillProductId(""); }} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button><button onClick={() => { handleBill(); setShowItemDropdown(false); }} disabled={billing} className="flex-1 py-3 rounded-xl bg-orange-500 text-white font-medium disabled:opacity-50">{billing ? "..." : "Add Bill"}</button></div></div></div>)}
    {payModal && (<div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"><h2 className="text-lg font-bold text-gray-800 mb-1">Pay {payModal.name}</h2><p className="text-sm text-gray-400 mb-4">Balance: ₹{payModal.balance.toLocaleString("en-IN")} due</p><div className="space-y-3"><input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" /><input type="number" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Amount ₹" /><input type="text" value={payNote} onChange={(e) => setPayNote(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Note (optional)" /></div><div className="flex gap-3 mt-4"><button onClick={() => setPayModal(null)} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button><button onClick={handlePay} disabled={paying} className="flex-1 py-3 rounded-xl bg-green-500 text-white font-medium disabled:opacity-50">{paying ? "..." : "Pay"}</button></div></div></div>)}
    {editEntry && (<div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"><h2 className="text-lg font-bold text-gray-800 mb-4">Edit {editEntry.type === "payment" ? "Payment" : "Bill"}</h2><div className="space-y-3"><input type="date" value={editEntry.date} onChange={(e) => setEditEntry({...editEntry, date: e.target.value})} className="w-full px-4 py-3 rounded-xl border text-gray-800" />{editEntry.type === "bill" && (<><input type="text" value={editEntry.item} onChange={(e) => setEditEntry({...editEntry, item: e.target.value})} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Item" /><div className="grid grid-cols-2 gap-3"><input type="number" value={editEntry.count} onChange={(e) => setEditEntry({...editEntry, count: e.target.value})} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Count" /><input type="number" value={editEntry.price} onChange={(e) => setEditEntry({...editEntry, price: e.target.value})} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Price ₹" /></div>{editEntry.count && editEntry.price && <div className="bg-orange-50 rounded-xl p-2 text-center text-sm">{editEntry.count} × ₹{editEntry.price} = <span className="font-bold text-orange-600">₹{(Number(editEntry.count)*Number(editEntry.price)).toLocaleString("en-IN")}</span></div>}</>)}{editEntry.type === "payment" && (<><input type="number" value={editEntry.amount} onChange={(e) => setEditEntry({...editEntry, amount: e.target.value})} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Amount ₹" /><input type="text" value={editEntry.note} onChange={(e) => setEditEntry({...editEntry, note: e.target.value})} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Note" /></>)}</div><div className="flex gap-3 mt-4"><button onClick={() => setEditEntry(null)} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button><button onClick={handleEditEntry} className="flex-1 py-3 rounded-xl bg-brand-blue text-white font-medium">Save</button></div></div></div>)}
  </div>);
}

function DailyLedgerTab({ activeBranch, products }: { activeBranch: string; products: Product[] }) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [expandedDate, setExpandedDate] = useState<string | null>(() => new Date().toISOString().split("T")[0]);
  type DailyLedgerRow = { opening: number; purchasedStock: number; sold: number; homeDlv: number; production: number; personal: number; damaged: number; saleAmt: number; revenue: number; note: string; saved: boolean };
  type DailyLedgerLock = { soldLocked: boolean; purchasedLocked: boolean };
  const [rows, setRows] = useState<Record<string, DailyLedgerRow>>({});
  const [rowLocks, setRowLocks] = useState<Record<string, DailyLedgerLock>>({});
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("all");
  const [cashAmt, setCashAmt] = useState(0);
  const [onlineAmt, setOnlineAmt] = useState(0);
  const cashAmtRef = React.useRef(0);
  const onlineAmtRef = React.useRef(0);
  const [homeDlvAmt, setHomeDlvAmt] = useState(0);
  const [homeDlvQty, setHomeDlvQty] = useState(0);
  const [dayExpenses, setDayExpenses] = useState<{ id: string; title: string; amount: number; category: string }[]>([]);
  const [dayExpenseTotal, setDayExpenseTotal] = useState(0);
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [expTitle, setExpTitle] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [daySummaries, setDaySummaries] = useState<Record<string, { totalSale: number; totalGiven: number; hasData: boolean }>>({});
  const [loadingSummaries, setLoadingSummaries] = useState(false);
  const [monthStats, setMonthStats] = useState<{ purchases: { item: string; qty: number; cost: number }[]; totalPurchase: number; counterSale: number; homeDlvRevenue: number; personalLoss: number; damageLoss: number; curdFromMilk: number; totalDays: number; stockRemaining: { name: string; qty: number; unit: string; value: number }[]; monthExpenses: number; expenseItems: { title: string; amount: number }[]; soldItems: { name: string; qty: number; amount: number; cost: number }[]; totalSold: number; totalCost: number } | null>(null);
  const [showMonthStats, setShowMonthStats] = useState(false);
  const [recalcDayLoading, setRecalcDayLoading] = useState(false);
  const autoSaveTimers = React.useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const rowsRef = React.useRef(rows);
  const baselineRowsRef = React.useRef<Record<string, DailyLedgerRow>>({});
  const lockToastRef = React.useRef<Record<string, number>>({});
  React.useEffect(() => { rowsRef.current = rows; }, [rows]);
  React.useEffect(() => { cashAmtRef.current = cashAmt; }, [cashAmt]);
  React.useEffect(() => { onlineAmtRef.current = onlineAmt; }, [onlineAmt]);

  const categoryOrder: Record<string, number> = { milk: 0, pickles: 1, ghee: 2, snacks: 3, sweets: 4 };
  const categories = [...new Set(products.map(p => p.category))].sort((a, b) => (categoryOrder[a] ?? 99) - (categoryOrder[b] ?? 99));
  const yr = Number(month.split("-")[0]);
  const mo = Number(month.split("-")[1]);
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const today = getLocalDateString();

  useEffect(() => { loadMonthSummaries(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [activeBranch, month]);
  useEffect(() => { if (expandedDate) loadDay(expandedDate); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [activeBranch, expandedDate]);
  // Clear pending auto-save timers when branch changes to prevent cross-branch writes
  useEffect(() => {
    return () => { for (const key of Object.keys(autoSaveTimers.current)) clearTimeout(autoSaveTimers.current[key]); autoSaveTimers.current = {}; };
  }, [activeBranch]);
  async function loadMonthSummaries() {
    setLoadingSummaries(true);
    const sums: typeof daySummaries = {};
    let counterSale = 0, personalLoss = 0, damageLoss = 0, curdFromMilk = 0, homeDlvRevenue = 0, totalDays = 0;
    const soldItems: { name: string; qty: number; amount: number; cost: number }[] = [];
    const soldByProduct: Record<string, { name: string; qty: number; amount: number; cost: number }> = {};
    try {
      const res = await fetch(`/api/daily-ledger?branchId=${activeBranch}&month=${month}`);
      if (res.ok) {
        const data = await res.json();
        const datesWithData = new Set<string>();
        for (const e of (data.entries || [])) {
          const dateStr = new Date(e.date).toISOString().split("T")[0];
          if (!sums[dateStr]) sums[dateStr] = { totalSale: 0, totalGiven: 0, hasData: false };
          const product = products.find(p => p.id === e.productId);
          const soldAmt = e.revenue || ((e.soldStock || 0) * (product?.price || 0));
          sums[dateStr].totalSale += soldAmt;
          // Track cash+online given (same value across all entries for a day)
          if (e.cashGiven > 0 || e.onlineGiven > 0) {
            sums[dateStr].totalGiven = (e.cashGiven || 0) + (e.onlineGiven || 0);
          }
          if (e.soldStock > 0 || e.purchasedStock > 0 || e.usedForProduction > 0) { sums[dateStr].hasData = true; datesWithData.add(dateStr); }
          counterSale += soldAmt;
          personalLoss += (e.personalUse || 0) * (product?.price || 0);
          damageLoss += (e.damagedStock || 0) * (product?.costPrice || 0);
          curdFromMilk += e.usedForProduction || 0;
          homeDlvRevenue += (e.homeDlvStock || 0) * (product?.price || 0);
          // Track sold per product
          if (e.soldStock > 0 && product) {
            if (!soldByProduct[e.productId]) soldByProduct[e.productId] = { name: product.name, qty: 0, amount: 0, cost: 0 };
            soldByProduct[e.productId].qty += e.soldStock;
            soldByProduct[e.productId].amount += soldAmt;
            soldByProduct[e.productId].cost += e.soldStock * (product.costPrice || 0);
          }
        }
        totalDays = datesWithData.size;
      }
    } catch { /* ignore */ }
    for (const v of Object.values(soldByProduct)) soldItems.push(v);
    soldItems.sort((a, b) => b.amount - a.amount);
    const totalSold = soldItems.reduce((s, i) => s + i.amount, 0);
    const totalCost = soldItems.reduce((s, i) => s + i.cost, 0);
    // Fetch vendor purchases for the month
    const purchases: { item: string; qty: number; cost: number }[] = [];
    let totalPurchase = 0;
    try {
      const supRes = await fetch(`/api/suppliers`);
      if (supRes.ok) {
        const allSups = await supRes.json();
        const branchSups = (Array.isArray(allSups) ? allSups : []).filter((s: any) => s.branchId === activeBranch);
        for (const s of branchSups) {
          const vRes = await fetch(`/api/vendor-entries?supplierId=${s.id}&month=${month}`);
          if (vRes.ok) {
            const vData = await vRes.json();
            for (const e of (vData.entries || [])) {
              const existing = purchases.find(p => p.item === (e.item || e.productId));
              if (existing) { existing.qty += e.quantity; existing.cost += e.total; }
              else purchases.push({ item: e.item || e.productId, qty: e.quantity, cost: e.total });
              totalPurchase += e.total;
            }
          }
        }
      }
    } catch { /* ignore */ }
    // Get remaining stock from latest daily ledger entries
    const stockRemaining: { name: string; qty: number; unit: string; value: number }[] = [];
    try {
      // Use the last day's data from the month entries we already fetched
      const res2 = await fetch(`/api/daily-ledger?branchId=${activeBranch}&month=${month}`);
      if (res2.ok) {
        const data2 = await res2.json();
        // Find the latest entry per product
        const latestByProduct: Record<string, any> = {};
        for (const e of (data2.entries || [])) {
          const dateStr = new Date(e.date).toISOString().split("T")[0];
          if (!latestByProduct[e.productId] || dateStr > latestByProduct[e.productId].date) {
            latestByProduct[e.productId] = { ...e, date: dateStr };
          }
        }
        for (const [pid, entry] of Object.entries(latestByProduct)) {
          const prod = products.find(p => p.id === pid);
          const closing = (entry as any).closingStock || 0;
          if (prod && closing > 0) stockRemaining.push({ name: prod.name, qty: Math.round(closing * 10) / 10, unit: prod.unit, value: Math.round(closing * prod.price) });
        }
      }
    } catch { /* ignore */ }
    // Fetch monthly expenses
    let monthExpenses = 0;
    const expenseItems: { title: string; amount: number }[] = [];
    try {
      const expRes = await fetch(`/api/expenses?branchId=${activeBranch}&month=${month}`);
      if (expRes.ok) { const d = await expRes.json(); monthExpenses = d.total || 0; for (const e of (d.expenses || [])) expenseItems.push({ title: e.title, amount: e.amount }); }
    } catch { /* ignore */ }
    setMonthStats({ purchases, totalPurchase, counterSale, homeDlvRevenue, personalLoss, damageLoss, curdFromMilk, totalDays, stockRemaining, monthExpenses, expenseItems, soldItems, totalSold, totalCost });
    setDaySummaries(sums);
    setLoadingSummaries(false);
  }

  async function loadDay(dateStr: string) {
    if (autoSaveTimers.current["__cash"]) clearTimeout(autoSaveTimers.current["__cash"]);
    setLoading(true);
    const newRows: typeof rows = {};
    const bulkRes = await fetch(`/api/daily-ledger?branchId=${activeBranch}&date=${dateStr}`);
    const bulkData = bulkRes.ok ? await bulkRes.json() : { entries: [] };
    const entryMap: Record<string, any> = {};
    for (const e of bulkData.entries) entryMap[e.productId] = e;
    for (const p of products) {
      if (entryMap[p.id]) {
        const e = entryMap[p.id];
        newRows[p.id] = { opening: e.openingStock, purchasedStock: e.purchasedStock, sold: e.soldStock, homeDlv: e.homeDlvStock || 0, production: e.usedForProduction, personal: e.personalUse, damaged: e.damagedStock, saleAmt: e.saleAmount || 0, revenue: e.revenue || 0, note: e.note || "", saved: true };
      } else {
        const res = await fetch(`/api/daily-ledger?branchId=${activeBranch}&productId=${p.id}&date=${dateStr}`);
        const data = res.ok ? await res.json() : { previousClosingStock: 0 };
        newRows[p.id] = { opening: data.previousClosingStock || 0, purchasedStock: 0, sold: 0, homeDlv: 0, production: 0, personal: 0, damaged: 0, saleAmt: 0, revenue: 0, note: "", saved: true };
      }
    }
    // No auto curd calculation — friend enters curd produced manually in Curd (Home Made) row
    setRows(newRows);
    baselineRowsRef.current = { ...newRows };
    try {
      const lockRes = await fetch(`/api/daily-ledger/locks?branchId=${activeBranch}&date=${dateStr}`);
      if (lockRes.ok) {
        const lockData = await lockRes.json();
        setRowLocks(lockData.locks || {});
      } else {
        setRowLocks({});
      }
    } catch {
      setRowLocks({});
    }
    try {
      const dlvRes = await fetch(`/api/customer-deliveries?branchId=${activeBranch}&date=${dateStr}`);
      if (dlvRes.ok) {
        const d = await dlvRes.json();
        setHomeDlvAmt(d.totalAmount || 0);
        setHomeDlvQty(d.totalQty || 0);
        // Always sync home delivery qty on milk product from customer deliveries
        const milkP = products.find(p => p.category === "milk" && p.name.toLowerCase().includes("milk"));
        if (milkP && newRows[milkP.id]) {
          newRows[milkP.id].homeDlv = d.totalQty || 0;
          newRows[milkP.id].saved = false;
          setRows({ ...newRows });
          // Auto-save the updated homeDlv
          scheduleAutoSave(milkP.id);
        }
      }
    } catch { /* ignore */ }
    // Fetch expenses for this day
    try {
      const expRes = await fetch(`/api/expenses?branchId=${activeBranch}&date=${dateStr}`);
      if (expRes.ok) { const d = await expRes.json(); setDayExpenses(d.expenses || []); setDayExpenseTotal(d.total || 0); }
    } catch { /* ignore */ }
    // Load cashGiven/onlineGiven from the first ledger entry
    const firstEntry = bulkData.entries?.[0];
    const loadedCash = Number(firstEntry?.cashGiven || 0);
    const loadedOnline = Number(firstEntry?.onlineGiven || 0);
    setCashAmt(loadedCash);
    setOnlineAmt(loadedOnline);
    cashAmtRef.current = loadedCash;
    onlineAmtRef.current = loadedOnline;
    setLoading(false);
  }

  function getClosing(pid: string) { const r = rows[pid]; if (!r) return 0; return Math.round((r.opening + r.purchasedStock - r.sold - r.homeDlv - r.production - r.personal - r.damaged) * 100) / 100; }

  function scheduleAutoSave(pid: string) {
    if (autoSaveTimers.current[pid]) clearTimeout(autoSaveTimers.current[pid]);
    autoSaveTimers.current[pid] = setTimeout(() => doSave(pid), 1000);
  }

  function scheduleCashSave() {
    if (autoSaveTimers.current["__cash"]) clearTimeout(autoSaveTimers.current["__cash"]);
    autoSaveTimers.current["__cash"] = setTimeout(() => saveCashGiven(), 1000);
  }

  async function saveCashGiven() {
    if (!expandedDate) return;
    try {
      await fetch("/api/daily-ledger", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId: activeBranch, date: expandedDate, cashGiven: cashAmtRef.current, onlineGiven: onlineAmtRef.current }),
      });
    } catch { /* silent */ }
  }

  async function doSave(pid: string) {
    let r = rowsRef.current[pid];
    if (!r || !expandedDate) return;

    const baseline = baselineRowsRef.current[pid];
    if (baseline) {
      const soldChanged = r.sold !== baseline.sold;
      const purchasedChanged = r.purchasedStock !== baseline.purchasedStock;

      if (soldChanged || purchasedChanged) {
        try {
          const lockRes = await fetch(`/api/daily-ledger/locks?branchId=${activeBranch}&date=${expandedDate}`);
          if (lockRes.ok) {
            const lockData = await lockRes.json();
            const latestLocks = lockData.locks || {};
            setRowLocks(latestLocks);
            const lock = latestLocks[pid] as DailyLedgerLock | undefined;

            let patched = false;
            if (soldChanged && lock?.soldLocked) {
              r = { ...r, sold: baseline.sold, saleAmt: Math.round(baseline.sold * (products.find((p) => p.id === pid)?.price || 0)), revenue: Math.round(baseline.sold * (products.find((p) => p.id === pid)?.price || 0)) };
              patched = true;
              toast.error("Sold is locked for this date because sales records exist");
            }
            if (purchasedChanged && lock?.purchasedLocked) {
              r = { ...r, purchasedStock: baseline.purchasedStock };
              patched = true;
              toast.error("+New is locked for this date because vendor entries exist");
            }

            if (patched) {
              setRows((prev) => ({ ...prev, [pid]: { ...r, saved: false } }));
              rowsRef.current = { ...rowsRef.current, [pid]: { ...r, saved: false } };
            }
          }
        } catch {
          // If lock check fails, server-side validation still protects data.
        }
      }
    }

    try {
      const res = await fetch("/api/daily-ledger", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId: activeBranch, productId: pid, date: expandedDate, openingStock: r.opening, purchasedStock: r.purchasedStock, soldStock: r.sold, homeDlvStock: r.homeDlv, usedForProduction: r.production, personalUse: r.personal, damagedStock: r.damaged, saleAmount: r.saleAmt, note: r.note }),
      });
      if (res.ok) {
        setRows(prev => ({ ...prev, [pid]: { ...prev[pid], saved: true } }));
        baselineRowsRef.current = { ...baselineRowsRef.current, [pid]: { ...r, saved: true } };
        setDaySummaries(prev => {
          const curRows = rowsRef.current;
          const totalSale = products.reduce((s, p) => s + (curRows[p.id]?.revenue || (curRows[p.id]?.sold || 0) * p.price), 0);
          return { ...prev, [expandedDate!]: { totalSale, totalGiven: prev[expandedDate!]?.totalGiven || 0, hasData: true } };
        });
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to save ledger row");
      }
    } catch {
      toast.error("Failed to save ledger row");
    }
  }

  function updateRow(pid: string, field: string, value: number | string): boolean {
    if ((field === "sold" && rowLocks[pid]?.soldLocked) || (field === "purchasedStock" && rowLocks[pid]?.purchasedLocked)) {
      const key = `${pid}:${field}`;
      const now = Date.now();
      const last = lockToastRef.current[key] || 0;
      if (now - last > 1500) {
        toast.error(field === "sold" ? "Sold is managed by sales for this date" : "+New is managed by vendor entries for this date");
        lockToastRef.current[key] = now;
      }
      return false;
    }

    setRows(prev => {
      const updated = { ...prev, [pid]: { ...prev[pid], [field]: value, saved: false } };
      if (field === "production") {
        // Milk -> homemade curd transfer is auto-applied on NEXT day server-side.
        // Do not write same-day curd +NEW here.
      }
      return updated;
    });
    scheduleAutoSave(pid);
    return true;
  }

  const sortedProducts = [...products].sort((a, b) => { const catA = categoryOrder[a.category] ?? 99; const catB = categoryOrder[b.category] ?? 99; if (catA !== catB) return catA - catB; return a.name.localeCompare(b.name); });
  const filteredProducts = filter === "all" ? sortedProducts : sortedProducts.filter(p => p.category === filter);
  const totalSaleAmt = products.reduce((s, p) => s + (rows[p.id]?.revenue || (rows[p.id]?.sold || 0) * p.price), 0);
  const prevMonth = () => { const d = new Date(month + "-01"); d.setMonth(d.getMonth() - 1); setMonth(d.toISOString().slice(0, 7)); setExpandedDate(null); };
  const nextMonth = () => { const d = new Date(month + "-01"); d.setMonth(d.getMonth() + 1); setMonth(d.toISOString().slice(0, 7)); setExpandedDate(null); };
  const monthLabel = new Date(month + "-01").toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  function toggleDate(dateStr: string) { setExpandedDate(prev => prev === dateStr ? null : dateStr); }

  async function recalculateExpandedDay() {
    if (!expandedDate) {
      toast.error("Expand a day first");
      return;
    }
    setRecalcDayLoading(true);
    try {
      const res = await fetch("/api/recalculate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId: activeBranch, date: expandedDate }),
      });
      if (!res.ok) {
        const err = await res.json();
        toast.error(err.error || "Day recalculation failed");
        setRecalcDayLoading(false);
        return;
      }

      const out = await res.json();
      if (out.errorCount > 0) toast.error(`Recalculated with ${out.errorCount} errors`);
      else toast.success("Day recalculated");

      await loadDay(expandedDate);
      await loadMonthSummaries();
    } catch {
      toast.error("Day recalculation failed");
    }
    setRecalcDayLoading(false);
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-xl font-bold text-gray-800">📋 Daily Ledger</h2>
          <p className="text-sm text-gray-400">Click a date to expand · Auto-saves on edit</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={recalculateExpandedDay}
            disabled={recalcDayLoading || !expandedDate}
            className="px-3 py-2 rounded-xl text-sm font-medium bg-orange-500 text-white disabled:opacity-50"
          >
            {recalcDayLoading ? "Recalculating..." : "Recalculate Day"}
          </button>
          <button onClick={prevMonth} className="w-8 h-8 rounded-lg border flex items-center justify-center text-gray-500 hover:bg-gray-50">‹</button>
          <span className="text-sm font-semibold text-gray-800 min-w-[140px] text-center">{monthLabel}</span>
          <button onClick={nextMonth} className="w-8 h-8 rounded-lg border flex items-center justify-center text-gray-500 hover:bg-gray-50">›</button>
        </div>
      </div>

      {/* Monthly Summary */}
      {monthStats && !loadingSummaries && (
        <div className="mb-4">
          <button onClick={() => setShowMonthStats(!showMonthStats)} className="w-full flex items-center justify-between bg-white border rounded-xl px-4 py-3 hover:bg-gray-50 transition">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-gray-800">📊 Month Summary</span>
              <span className="text-xs text-gray-400">{monthStats.totalDays} days</span>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-xs"><span className="text-red-500">Spent ₹{monthStats.totalPurchase.toLocaleString("en-IN")}</span></span>
              <span className="text-xs"><span className="text-green-600">Earned ₹{(monthStats.counterSale + monthStats.homeDlvRevenue).toLocaleString("en-IN")}</span></span>
              <span className="text-xs"><span className="text-teal-600">Given ₹{Object.values(daySummaries).reduce((s, d) => s + (d.totalGiven || 0), 0).toLocaleString("en-IN")}</span></span>
              {(() => { const stockVal = monthStats.stockRemaining.reduce((s, r) => s + r.value, 0); const actual = Math.round(monthStats.counterSale + monthStats.homeDlvRevenue + stockVal - monthStats.totalPurchase - monthStats.personalLoss - monthStats.damageLoss); return (
              <span className={`text-xs font-bold ${actual >= 0 ? "text-green-700" : "text-red-600"}`}>
                {actual >= 0 ? "+" : ""}₹{actual.toLocaleString("en-IN")}
              </span>); })()}
              <span className={`text-gray-400 text-xs transition ${showMonthStats ? "rotate-180" : ""}`}>▼</span>
            </div>
          </button>
          {showMonthStats && (
            <div className="bg-white border border-t-0 rounded-b-xl px-4 pb-4 -mt-1">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-3">
                {/* Purchases */}
                <div className="bg-red-50 rounded-lg p-3">
                  <p className="text-[10px] font-semibold text-red-600 uppercase mb-2">💸 Purchased (Vendor Bills)</p>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-[10px] text-gray-400 border-b">
                        <th className="text-left pb-1 font-medium">Item</th>
                        <th className="text-right pb-1 font-medium">Qty</th>
                        <th className="text-right pb-1 font-medium">₹</th>
                      </tr>
                    </thead>
                    <tbody>
                      {monthStats.purchases.map((p, i) => (
                        <tr key={i} className="text-gray-700">
                          <td className="py-0.5">{p.item}</td>
                          <td className="text-right text-gray-400">{p.qty}</td>
                          <td className="text-right font-medium">{p.cost.toLocaleString("en-IN")}</td>
                        </tr>
                      ))}
                    </tbody>
                    {monthStats.purchases.length > 0 && <tfoot>
                      <tr className="border-t font-bold text-red-700">
                        <td className="pt-1" colSpan={2}>Total Spent</td>
                        <td className="text-right pt-1">₹{monthStats.totalPurchase.toLocaleString("en-IN")}</td>
                      </tr>
                    </tfoot>}
                  </table>
                  {monthStats.purchases.length === 0 && <p className="text-xs text-gray-400">No purchases</p>}
                </div>
                {/* Sold */}
                <div className="bg-emerald-50 rounded-lg p-3">
                  <p className="text-[10px] font-semibold text-emerald-600 uppercase mb-2">🛒 Sold (Counter + Delivery)</p>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-[10px] text-gray-400 border-b">
                        <th className="text-left pb-1 font-medium">Item</th>
                        <th className="text-right pb-1 font-medium">Qty</th>
                        <th className="text-right pb-1 font-medium">Buy ₹</th>
                        <th className="text-right pb-1 font-medium">Sell ₹</th>
                      </tr>
                    </thead>
                    <tbody>
                      {monthStats.soldItems.map((s, i) => (
                        <tr key={i} className="text-gray-700">
                          <td className="py-0.5">{s.name}</td>
                          <td className="text-right text-gray-400">{s.qty % 1 === 0 ? s.qty : s.qty.toFixed(1)}</td>
                          <td className="text-right text-gray-400">{Math.round(s.cost).toLocaleString("en-IN")}</td>
                          <td className="text-right font-medium">{Math.round(s.amount).toLocaleString("en-IN")}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t font-bold text-emerald-700">
                        <td className="pt-1" colSpan={2}>Total</td>
                        <td className="text-right pt-1 text-gray-500">{Math.round(monthStats.totalCost).toLocaleString("en-IN")}</td>
                        <td className="text-right pt-1">{Math.round(monthStats.totalSold).toLocaleString("en-IN")}</td>
                      </tr>
                      <tr className="font-bold text-green-600">
                        <td colSpan={3}>Profit</td>
                        <td className="text-right">₹{Math.round(monthStats.totalSold - monthStats.totalCost).toLocaleString("en-IN")}</td>
                      </tr>
                    </tfoot>
                  </table>
                  {monthStats.soldItems.length === 0 && <p className="text-xs text-gray-400">No sales</p>}
                </div>
                {/* Revenue & Profit */}
                <div className="bg-green-50 rounded-lg p-3">
                  <p className="text-[10px] font-semibold text-green-600 uppercase mb-2">💰 Revenue & Profit</p>
                  <div className="flex justify-between text-xs text-gray-700 mb-1"><span>Counter Sales</span><span className="font-medium">₹{monthStats.counterSale.toLocaleString("en-IN")}</span></div>
                  <div className="flex justify-between text-xs text-gray-700 mb-1"><span>Home Delivery</span><span className="font-medium">₹{monthStats.homeDlvRevenue.toLocaleString("en-IN")}</span></div>
                  <div className="border-t mt-2 pt-1 flex justify-between text-xs font-bold text-green-700">
                    <span>Total Earned</span><span>₹{(monthStats.counterSale + monthStats.homeDlvRevenue).toLocaleString("en-IN")}</span>
                  </div>
                  <div className="border-t mt-2 pt-2">
                    <div className="flex justify-between text-xs text-gray-700 mb-1"><span>💵 Cash+Online Given</span><span className="font-bold text-teal-600">₹{Object.values(daySummaries).reduce((s, d) => s + (d.totalGiven || 0), 0).toLocaleString("en-IN")}</span></div>
                  </div>
                  <div className="border-t mt-2 pt-2">
                    <div className="flex justify-between text-xs text-gray-700 mb-1"><span>Personal Use</span><span className="font-medium text-orange-600">-₹{monthStats.personalLoss.toLocaleString("en-IN")}</span></div>
                    {monthStats.damageLoss > 0 && <div className="flex justify-between text-xs text-gray-700 mb-1"><span>Damage/Waste</span><span className="font-medium text-red-500">-₹{monthStats.damageLoss.toLocaleString("en-IN")}</span></div>}
                    {monthStats.monthExpenses > 0 && <div className="flex justify-between text-xs text-gray-700 mb-1"><span>Shop Expenses</span><span className="font-medium text-red-500">-₹{monthStats.monthExpenses.toLocaleString("en-IN")}</span></div>}
                  </div>
                  {(() => { const stockValue = monthStats.stockRemaining.reduce((s, r) => s + r.value, 0); const actualPosition = Math.round(monthStats.counterSale + monthStats.homeDlvRevenue + stockValue - monthStats.totalPurchase - monthStats.personalLoss - monthStats.damageLoss - monthStats.monthExpenses); return (
                  <div className="border-t mt-2 pt-2 flex justify-between text-xs font-bold">
                    <span>📊 Actual Position</span>
                    <span className={actualPosition >= 0 ? "text-green-700" : "text-red-600"}>₹{actualPosition.toLocaleString("en-IN")}</span>
                  </div>
                  ); })()}
                </div>
                {/* Stock Remaining */}
                <div className="bg-blue-50 rounded-lg p-3">
                  <p className="text-[10px] font-semibold text-blue-600 uppercase mb-2">📦 Stock Remaining</p>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-[10px] text-gray-400 border-b">
                        <th className="text-left pb-1 font-medium">Item</th>
                        <th className="text-right pb-1 font-medium">Qty</th>
                        <th className="text-right pb-1 font-medium">₹</th>
                      </tr>
                    </thead>
                    <tbody>
                      {monthStats.stockRemaining.map((s, i) => (
                        <tr key={i} className="text-gray-700">
                          <td className="py-0.5">{s.name}</td>
                          <td className="text-right text-gray-400">{s.qty} {s.unit}</td>
                          <td className="text-right font-medium text-blue-700">{s.value.toLocaleString("en-IN")}</td>
                        </tr>
                      ))}
                    </tbody>
                    {monthStats.stockRemaining.length > 0 && <tfoot>
                      <tr className="border-t font-bold text-blue-700">
                        <td className="pt-1" colSpan={2}>Total Stock Value</td>
                        <td className="text-right pt-1">₹{monthStats.stockRemaining.reduce((s, r) => s + r.value, 0).toLocaleString("en-IN")}</td>
                      </tr>
                    </tfoot>}
                  </table>
                  {monthStats.stockRemaining.length === 0 && <p className="text-xs text-gray-400">No stock</p>}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {loadingSummaries ? (<div className="text-center py-10 text-gray-400 animate-pulse">Loading month...</div>) : (
        <div className="space-y-1">{Array.from({ length: daysInMonth }, (_, i) => {
          const day = i + 1; const dateStr = `${month}-${String(day).padStart(2, "0")}`;
          const isExpanded = expandedDate === dateStr; const isToday = dateStr === today; const isFuture = dateStr > today;
          const sum = daySummaries[dateStr]; const dayName = new Date(dateStr).toLocaleDateString("en-IN", { weekday: "short" });
          const isSunday = new Date(dateStr).getDay() === 0;
          return (<div key={dateStr} className={`rounded-xl border transition ${isExpanded ? "border-brand-blue shadow-md" : "border-gray-100"} ${isFuture ? "opacity-40" : ""}`}>
            <button onClick={() => !isFuture && toggleDate(dateStr)} className={`w-full flex items-center justify-between px-4 py-2.5 text-left transition rounded-xl ${isExpanded ? "bg-brand-blue/5" : "hover:bg-gray-50"} ${isFuture ? "cursor-default" : "cursor-pointer"}`}>
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold ${isToday ? "bg-brand-blue text-white" : isSunday ? "bg-red-50 text-red-500" : "bg-gray-100 text-gray-600"}`}>{day}</div>
                <div><span className={`text-sm font-medium ${isToday ? "text-brand-blue" : "text-gray-700"}`}>{dayName}, {String(day).padStart(2, "0")}-{String(mo).padStart(2, "0")}</span>{isToday && <span className="ml-2 text-[10px] bg-brand-blue text-white px-2 py-0.5 rounded-full">Today</span>}</div>
              </div>
              <div className="flex items-center gap-4">
                {sum?.hasData && <span className="text-[10px] font-medium text-teal-600">Given ₹{Math.round(sum.totalGiven).toLocaleString("en-IN")}</span>}
                {sum?.hasData && <span className="text-xs font-medium text-green-600">₹{Math.round(sum.totalSale).toLocaleString("en-IN")}</span>}
                {!sum?.hasData && !isFuture && <span className="text-[10px] text-gray-300">No entry</span>}
                {!isFuture && <span className={`text-gray-400 text-xs transition ${isExpanded ? "rotate-180" : ""}`}>▼</span>}
              </div>
            </button>
            {isExpanded && (<div className="px-4 pb-4">
              <div className="flex gap-2 mb-3 flex-wrap">
                <button onClick={() => setFilter("all")} className={`px-3 py-1 rounded-full text-[10px] font-medium transition ${filter === "all" ? "bg-brand-blue text-white" : "bg-gray-100 text-gray-600"}`}>All</button>
                {categories.map(c => (<button key={c} onClick={() => setFilter(c)} className={`px-3 py-1 rounded-full text-[10px] font-medium capitalize transition ${filter === c ? "bg-brand-blue text-white" : "bg-gray-100 text-gray-600"}`}>{c}</button>))}
              </div>
              {(() => { const personalVal = products.reduce((s, p) => { const r = rows[p.id]; return s + (r?.personal || 0) * p.price; }, 0); const curdL = products.filter(p => p.category === "milk").reduce((s, p) => s + (rows[p.id]?.production || 0), 0); const counterSale = totalSaleAmt; const totalGiven = cashAmt + onlineAmt; return (
                <div className="bg-gray-50 rounded-lg p-3 mb-3">
                  <div className="grid grid-cols-3 md:grid-cols-7 gap-2 text-center mb-2">
                    <div className="bg-white rounded-lg p-1.5"><p className="text-[9px] text-gray-400">Counter Sale</p><p className="text-xs font-bold text-green-700">₹{counterSale.toLocaleString("en-IN")}</p></div>
                    <div className="bg-white rounded-lg p-1.5"><p className="text-[9px] text-gray-400">Home Dlvy</p><p className="text-xs font-bold text-teal-600">₹{homeDlvAmt.toLocaleString("en-IN")}</p>{homeDlvQty > 0 && <p className="text-[8px] text-teal-400">{homeDlvQty}L · credit</p>}</div>
                    <div className="bg-white rounded-lg p-1.5"><p className="text-[9px] text-gray-400">Personal</p><p className="text-xs font-bold text-orange-600">₹{personalVal.toLocaleString("en-IN")}</p></div>
                    <div className="bg-white rounded-lg p-1.5"><p className="text-[9px] text-gray-400">Curd</p><p className="text-xs font-bold text-purple-600">{curdL}L</p></div>
                    <div className="bg-green-50 rounded-lg p-1.5 border border-green-200"><p className="text-[9px] text-green-600 font-semibold">💰 Give Cash</p><p className="text-sm font-bold text-green-700">₹{totalGiven.toLocaleString("en-IN")}</p></div>
                    <div className="bg-white rounded-lg p-1.5"><p className="text-[9px] text-gray-400">💵 Cash</p><p className="text-xs font-bold text-blue-700">₹{cashAmt.toLocaleString("en-IN")}</p></div>
                    <div className="bg-white rounded-lg p-1.5"><p className="text-[9px] text-gray-400">📱 Online</p><p className="text-xs font-bold text-purple-700">₹{onlineAmt.toLocaleString("en-IN")}</p></div>
                  </div>
                  <div className="flex items-center gap-3 justify-center">
                    <div className="flex items-center gap-1"><span className="text-[10px] text-gray-400">💵</span><input type="number" value={cashAmt || ""} onChange={(e) => { const v = Number(e.target.value) || 0; setCashAmt(v); cashAmtRef.current = v; scheduleCashSave(); }} className="w-16 px-1 py-0.5 rounded border text-[10px] text-center text-gray-800 outline-none" placeholder="₹0" /></div>
                    <div className="flex items-center gap-1"><span className="text-[10px] text-gray-400">📱</span><input type="number" value={onlineAmt || ""} onChange={(e) => { const v = Number(e.target.value) || 0; setOnlineAmt(v); onlineAmtRef.current = v; scheduleCashSave(); }} className="w-16 px-1 py-0.5 rounded border text-[10px] text-center text-gray-800 outline-none" placeholder="₹0" /></div>
                    <span className="text-[10px] text-gray-400">= ₹{(cashAmt + onlineAmt).toLocaleString("en-IN")}</span>
                  </div>
                </div>); })()}
              {loading ? (<div className="text-center py-8 text-gray-400 animate-pulse text-sm">Loading...</div>) : (
              <div className="bg-white rounded-lg border overflow-x-auto"><table className="w-full border-collapse"><thead><tr className="bg-gray-50 text-[10px] font-semibold uppercase">
                <th className="px-2 py-1.5 text-left text-gray-500 sticky left-0 bg-gray-50">Item</th>
                <th className="py-1.5 text-center text-gray-400 w-[52px]">Stock</th><th className="py-1.5 text-center text-blue-500 w-[52px]">+New</th>
                <th className="py-1.5 text-center text-green-600 w-[52px]">Sold</th><th className="py-1.5 text-center text-teal-500 w-[52px]">H.Dlv</th>
                <th className="py-1.5 text-center text-orange-500 w-[52px]">Pers</th>
                <th className="py-1.5 text-center text-red-500 w-[52px]">Dmg</th><th className="py-1.5 text-center text-gray-800 w-[44px]">Left</th>
                <th className="py-1.5 text-center text-green-600 w-[56px]">₹ Sale</th>
              </tr></thead><tbody>{(() => {
                const catIcons: Record<string, string> = { milk: "🥛", ghee: "🧈", snacks: "🍪", sweets: "🍬", pickles: "🫙" };
                const grouped: Record<string, typeof filteredProducts> = {}; for (const p of filteredProducts) { if (!grouped[p.category]) grouped[p.category] = []; grouped[p.category].push(p); }
                const orderedCats = Object.keys(grouped).sort((a, b) => (categoryOrder[a] ?? 99) - (categoryOrder[b] ?? 99));
                return orderedCats.map(cat => (<React.Fragment key={"grp-" + cat}>
                  {filter === "all" && <tr><td colSpan={9} className="px-2 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-500 bg-gray-50/50 border-t border-gray-200">{catIcons[cat] || "📦"} {cat}</td></tr>}
                  {grouped[cat].map(p => { const r = rows[p.id]; if (!r) return null; const closing = getClosing(p.id); const autoSale = r.revenue > 0 ? Math.round(r.revenue) : Math.round(r.sold * p.price); const isMilk = p.category === "milk"; const saving = !r.saved; const lock = rowLocks[p.id];
                    return (<React.Fragment key={p.id}>
                      <tr className={`border-t border-gray-100 ${saving ? "bg-yellow-50/30" : ""}`}>
                        <td className="px-2 py-0.5 sticky left-0 bg-white text-[11px] font-medium text-gray-800">{p.name} <span className="text-[9px] text-gray-400 font-normal">{p.unit}</span>{saving && <span className="text-[8px] text-yellow-500 ml-1">saving...</span>}{(lock?.soldLocked || lock?.purchasedLocked) && <span className="text-[8px] text-amber-500 ml-1">lock</span>}</td>
                        <td className="p-0.5"><input type="number" step="0.5" value={r.opening ? Math.round(r.opening * 100) / 100 : ""} onChange={(e) => updateRow(p.id, "opening", Number(e.target.value) || 0)} className="w-full h-6 rounded border text-center text-[11px] text-gray-700 outline-none focus:border-brand-blue" /></td>
                        <td className="p-0.5"><input type="number" step="0.5" value={r.purchasedStock || ""} disabled={!!lock?.purchasedLocked} onChange={(e) => updateRow(p.id, "purchasedStock", Number(e.target.value) || 0)} className={`w-full h-6 rounded border border-blue-100 text-center text-[11px] text-blue-700 outline-none focus:border-blue-400 bg-blue-50/20 ${lock?.purchasedLocked ? "opacity-60 cursor-not-allowed" : ""}`} /></td>
                        <td className="p-0.5"><input type="number" step="0.5" value={r.sold || ""} disabled={!!lock?.soldLocked} onChange={(e) => { const v = Number(e.target.value) || 0; const changed = updateRow(p.id, "sold", v); if (changed) { updateRow(p.id, "saleAmt", Math.round(v * p.price)); updateRow(p.id, "revenue", Math.round(v * p.price)); } }} className={`w-full h-6 rounded border border-green-100 text-center text-[11px] text-green-700 outline-none focus:border-green-400 bg-green-50/20 ${lock?.soldLocked ? "opacity-60 cursor-not-allowed" : ""}`} /></td>
                        <td className="p-0.5 text-center"><span className="text-[11px] text-teal-600 font-medium">{r.homeDlv > 0 ? r.homeDlv : ""}</span></td>
                        <td className="p-0.5"><input type="number" step="0.5" value={r.personal || ""} onChange={(e) => updateRow(p.id, "personal", Number(e.target.value) || 0)} className="w-full h-6 rounded border border-orange-100 text-center text-[11px] text-orange-600 outline-none focus:border-orange-400 bg-orange-50/20" /></td>
                        <td className="p-0.5"><input type="number" step="0.5" value={r.damaged || ""} onChange={(e) => updateRow(p.id, "damaged", Number(e.target.value) || 0)} className="w-full h-6 rounded border border-red-100 text-center text-[11px] text-red-600 outline-none focus:border-red-400 bg-red-50/20" /></td>
                        <td className="text-center"><span className={`text-[11px] font-bold ${closing <= 0 ? "text-red-500" : "text-gray-800"}`}>{closing}</span></td>
                        <td className="text-center"><span className="text-[11px] font-medium text-green-600">{autoSale > 0 ? `₹${autoSale}` : ""}</span></td>
                      </tr>
                      {isMilk && p.name.toLowerCase().includes("milk") && <tr className="border-t border-purple-100 bg-purple-50/20"><td className="px-2 py-0 text-[9px] text-purple-500 sticky left-0 bg-purple-50/20">↳ for Curd</td><td colSpan={2} className="p-0.5"><input type="number" step="0.5" value={r.production || ""} onChange={(e) => updateRow(p.id, "production", Number(e.target.value) || 0)} className="w-full h-5 rounded border border-purple-200 text-center text-[10px] text-purple-700 outline-none bg-purple-50/30" /></td><td colSpan={6} className="text-[9px] text-purple-400 px-1">{r.production > 0 ? `${r.production}L milk used` : ""}</td></tr>}
                    </React.Fragment>); })}
                </React.Fragment>)); })()}</tbody></table></div>)}
              {/* Expenses */}
              <div className="mt-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-gray-500">💸 Expenses {dayExpenseTotal > 0 && <span className="text-red-500">₹{dayExpenseTotal}</span>}</span>
                  <button onClick={() => setShowAddExpense(!showAddExpense)} className="text-[10px] bg-gray-100 text-gray-600 px-2 py-1 rounded-lg hover:bg-gray-200">+ Add</button>
                </div>
                {showAddExpense && (
                  <div className="flex gap-2 mb-2">
                    <input type="text" value={expTitle} onChange={(e) => setExpTitle(e.target.value)} className="flex-1 px-2 py-1 rounded border text-xs text-gray-800" placeholder="What? (Stove, Pots...)" />
                    <input type="number" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} className="w-20 px-2 py-1 rounded border text-xs text-gray-800" placeholder="₹" />
                    <button onClick={async () => { if (!expTitle || !expAmount || !expandedDate) return; await fetch("/api/expenses", { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({ branchId: activeBranch, title: expTitle, amount: Number(expAmount), date: expandedDate }) }); setExpTitle(""); setExpAmount(""); setShowAddExpense(false); const r = await fetch(`/api/expenses?branchId=${activeBranch}&date=${expandedDate}`); if (r.ok) { const d = await r.json(); setDayExpenses(d.expenses || []); setDayExpenseTotal(d.total || 0); } }} className="text-[10px] bg-brand-blue text-white px-3 py-1 rounded-lg">Add</button>
                  </div>
                )}
                {dayExpenses.map(e => (
                  <div key={e.id} className="flex items-center justify-between text-xs py-1 border-b border-gray-50">
                    <span className="text-gray-700">{e.title}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-red-500 font-medium">₹{e.amount}</span>
                      <button onClick={async () => { await fetch("/api/expenses", { method: "DELETE", headers: {"Content-Type":"application/json"}, body: JSON.stringify({ id: e.id }) }); if (expandedDate) { const r = await fetch(`/api/expenses?branchId=${activeBranch}&date=${expandedDate}`); if (r.ok) { const d = await r.json(); setDayExpenses(d.expenses || []); setDayExpenseTotal(d.total || 0); } } }} className="text-[9px] text-red-300 hover:text-red-500">✕</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>)}
          </div>); })}</div>)}
    </div>
  );
}


function SummaryProductCard({ product: p, days, totals, daysInMonth, month, mo }: { product: Product; days: Record<string, any>; totals: any; daysInMonth: number; month: string; mo: number }) {
  const [expanded, setExpanded] = useState(false);
  const hasHomeDlv = totals.totalHomeDlv > 0;
  const hasCurd = totals.totalProduction > 0;
  return (
    <div className="bg-white rounded-xl border overflow-hidden">
      <button onClick={() => setExpanded(!expanded)} className="w-full px-4 py-3 flex items-center justify-between hover:bg-gray-50 transition">
        <div><span className="font-semibold text-gray-800 text-sm">{p.name}</span> <span className="text-xs text-gray-400">{p.unit}</span> <span className="text-xs text-red-400 ml-1">Buy ₹{p.costPrice || '—'}</span> <span className="text-xs text-green-500">Sell ₹{p.price}</span></div>
        <div className="flex items-center gap-3 text-xs">
          <span className="text-green-600 font-medium">Sold: {totals.totalSold}</span>
          <span className="font-bold text-gray-800">Left: {totals.lastClosing}</span>
          <span className="text-green-700 font-bold">₹{(totals.totalRevenue || Math.round(totals.totalSold * p.price)).toLocaleString("en-IN")}</span>
          <span className={`text-gray-400 transition ${expanded ? "rotate-180" : ""}`}>▼</span>
        </div>
      </button>
      {expanded && (
      <div className="overflow-x-auto border-t">
        <table className="w-full text-xs border-collapse">
          <thead><tr className="bg-gray-50 text-[10px] font-semibold uppercase text-gray-500">
            <th className="px-3 py-1.5 text-left">Date</th>
            <th className="py-1.5 text-center w-12">Stock</th>
            <th className="py-1.5 text-center w-12 text-blue-500">+New</th>
            <th className="py-1.5 text-center w-12 text-green-600">Sold</th>
            {hasHomeDlv && <th className="py-1.5 text-center w-12 text-teal-500">H.Dlv</th>}
            {hasCurd && <th className="py-1.5 text-center w-12 text-purple-500">Curd</th>}
            <th className="py-1.5 text-center w-12 text-orange-500">Pers</th>
            <th className="py-1.5 text-center w-12 text-red-500">Dmg</th>
            <th className="py-1.5 text-center w-12">Left</th>
            <th className="py-1.5 text-center w-16 text-green-600">₹ Sale</th>
          </tr></thead>
          <tbody>
            {Array.from({ length: daysInMonth }, (_, i) => { const day = i + 1; const dateStr = `${month}-${String(day).padStart(2, "0")}`; const d = days[dateStr]; if (!d) return null; const dayName = new Date(dateStr).toLocaleDateString("en-IN", { weekday: "short" }); return (
              <tr key={dateStr} className="border-t border-gray-50 hover:bg-gray-50">
                <td className="px-3 py-1.5 text-gray-600">{dayName} {String(day).padStart(2, "0")}-{String(mo).padStart(2, "0")}</td>
                <td className="py-1.5 text-center text-gray-500">{d.opening || ""}</td>
                <td className="py-1.5 text-center text-blue-600 font-medium">{d.purchasedStock || ""}</td>
                <td className="py-1.5 text-center text-green-600 font-medium">{d.sold || ""}</td>
                {hasHomeDlv && <td className="py-1.5 text-center text-teal-500">{d.homeDlv || ""}</td>}
                {hasCurd && <td className="py-1.5 text-center text-purple-500">{d.production || ""}</td>}
                <td className="py-1.5 text-center text-orange-500">{d.personal || ""}</td>
                <td className="py-1.5 text-center text-red-500">{d.damaged || ""}</td>
                <td className="py-1.5 text-center font-bold text-gray-800">{Math.round(d.closing * 10) / 10}</td>
                <td className="py-1.5 text-center text-green-600 font-medium">{d.sold > 0 ? `₹${Math.round(d.revenue || d.sold * p.price)}` : ""}</td>
              </tr>); })}
            <tr className="border-t-2 border-gray-300 bg-gray-50 font-bold text-xs">
              <td className="px-3 py-2 text-gray-800">TOTAL</td><td></td>
              <td className="py-2 text-center text-blue-600">{totals.totalNew}</td>
              <td className="py-2 text-center text-green-600">{totals.totalSold}</td>
              {hasHomeDlv && <td className="py-2 text-center text-teal-500">{totals.totalHomeDlv}</td>}
              {hasCurd && <td className="py-2 text-center text-purple-500">{totals.totalProduction}</td>}
              <td className="py-2 text-center text-orange-500">{totals.totalPersonal || ""}</td>
              <td className="py-2 text-center text-red-500">{totals.totalMisc || ""}</td>
              <td className="py-2 text-center text-gray-800">{totals.lastClosing}</td>
              <td className="py-2 text-center text-green-700">₹{(totals.totalRevenue || Math.round(totals.totalSold * p.price)).toLocaleString("en-IN")}</td>
            </tr>
          </tbody>
        </table>
      </div>)}
    </div>);
}

/* ==================== SUMMARY TAB ==================== */
function SummaryTab({ activeBranch, products }: { activeBranch: string; products: Product[] }) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [loading, setLoading] = useState(false);
  const [entries, setEntries] = useState<any[]>([]);
  const [purchases, setPurchases] = useState<{ item: string; qty: number; cost: number }[]>([]);
  const [totalPurchase, setTotalPurchase] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [monthExpenses, setMonthExpenses] = useState(0);

  const yr = Number(month.split("-")[0]);
  const mo = Number(month.split("-")[1]);
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const prevMonth = () => { const d = new Date(month + "-01"); d.setMonth(d.getMonth() - 1); setMonth(d.toISOString().slice(0, 7)); };
  const nextMonth = () => { const d = new Date(month + "-01"); d.setMonth(d.getMonth() + 1); setMonth(d.toISOString().slice(0, 7)); };
  const monthLabel = new Date(month + "-01").toLocaleDateString("en-IN", { month: "long", year: "numeric" });

  useEffect(() => { loadData(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [activeBranch, month]);

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch(`/api/daily-ledger?branchId=${activeBranch}&month=${month}`);
      if (res.ok) { const d = await res.json(); setEntries(d.entries || []); }
    } catch { /* */ }
    // Load vendor purchases
    const purch: typeof purchases = [];
    let totalP = 0;
    try {
      const supRes = await fetch(`/api/suppliers`);
      if (supRes.ok) {
        const allSups = await supRes.json();
        const branchSups = (Array.isArray(allSups) ? allSups : []).filter((s: any) => s.branchId === activeBranch);
        for (const s of branchSups) {
          const vRes = await fetch(`/api/vendor-entries?supplierId=${s.id}&month=${month}`);
          if (vRes.ok) { const vData = await vRes.json(); for (const e of (vData.entries || [])) { const ex = purch.find(p => p.item === (e.item || e.productId)); if (ex) { ex.qty += e.quantity; ex.cost += e.total; } else purch.push({ item: e.item || e.productId, qty: e.quantity, cost: e.total }); totalP += e.total; } }
        }
      }
    } catch { /* */ }
    setPurchases(purch);
    setTotalPurchase(totalP);
    // Load expenses
    try {
      const expRes = await fetch(`/api/expenses?branchId=${activeBranch}&month=${month}`);
      if (expRes.ok) { const d = await expRes.json(); setMonthExpenses(d.total || 0); }
    } catch { /* */ }
    setLoading(false);
  }

  // Build per-product, per-day data
  const productDayData: Record<string, Record<string, { opening: number; purchasedStock: number; sold: number; homeDlv: number; production: number; personal: number; damaged: number; closing: number; revenue: number }>> = {};
  for (const e of entries) {
    const pid = e.productId;
    const dateStr = new Date(e.date).toISOString().split("T")[0];
    if (!productDayData[pid]) productDayData[pid] = {};
    productDayData[pid][dateStr] = { opening: e.openingStock, purchasedStock: e.purchasedStock, sold: e.soldStock, homeDlv: e.homeDlvStock || 0, production: e.usedForProduction, personal: e.personalUse, damaged: e.damagedStock, closing: e.closingStock, revenue: e.revenue || 0 };
  }

  // Products that have any data
  const activeProducts = products.filter(p => productDayData[p.id] && Object.keys(productDayData[p.id]).length > 0);
  const activeCategories = [...new Set(activeProducts.map(p => p.category))];
  const displayProducts = selectedCategory === "all" ? activeProducts : activeProducts.filter(p => p.category === selectedCategory);

  // Monthly totals per product
  function getProductTotals(pid: string) {
    const days = productDayData[pid] || {};
    let totalNew = 0, totalSold = 0, totalHomeDlv = 0, totalProduction = 0, totalPersonal = 0, totalMisc = 0, totalRevenue = 0;
    for (const d of Object.values(days)) { totalNew += d.purchasedStock; totalSold += d.sold; totalHomeDlv += d.homeDlv; totalProduction += d.production; totalPersonal += d.personal; totalMisc += d.damaged; totalRevenue += d.revenue || 0; }
    const latestDate = Object.keys(days).sort().at(-1);
    const lastDay = latestDate ? days[latestDate] : undefined;
    return { totalNew: Math.round(totalNew * 10) / 10, totalSold: Math.round(totalSold * 10) / 10, totalHomeDlv: Math.round(totalHomeDlv * 10) / 10, totalProduction: Math.round(totalProduction * 10) / 10, totalPersonal: Math.round(totalPersonal * 10) / 10, totalMisc: Math.round(totalMisc * 10) / 10, lastClosing: lastDay ? Math.round(lastDay.closing * 10) / 10 : 0, totalRevenue: Math.round(totalRevenue) };
  }

  // Grand totals
  const grandTotals = { counterSale: 0, homeDlvRevenue: 0, personalLoss: 0, damageLoss: 0, stockValue: 0 };
  for (const p of activeProducts) {
    const t = getProductTotals(p.id);
    grandTotals.counterSale += t.totalRevenue || (t.totalSold * p.price);
    grandTotals.homeDlvRevenue += t.totalHomeDlv * p.price;
    grandTotals.personalLoss += t.totalPersonal * p.price;
    grandTotals.damageLoss += t.totalMisc * (p.costPrice || 0);
    grandTotals.stockValue += t.lastClosing * p.price;
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
        <div><h2 className="text-xl font-bold text-gray-800">📊 Monthly Summary</h2><p className="text-sm text-gray-400">30-day product breakdown</p></div>
        <div className="flex items-center gap-3">
          <button onClick={prevMonth} className="w-8 h-8 rounded-lg border flex items-center justify-center text-gray-500 hover:bg-gray-50">‹</button>
          <span className="text-sm font-semibold text-gray-800 min-w-[140px] text-center">{monthLabel}</span>
          <button onClick={nextMonth} className="w-8 h-8 rounded-lg border flex items-center justify-center text-gray-500 hover:bg-gray-50">›</button>
        </div>
      </div>

      {/* Money Overview — Donut Chart + KPIs */}
      {!loading && (
        <div className="bg-white rounded-2xl border p-4 mb-4">
          <div className="flex flex-col md:flex-row items-center gap-6">
            {/* Donut Chart */}
            <div className="relative w-48 h-48 shrink-0">
              {(() => {
                const segments = [
                  { label: "Counter Sale", value: Math.round(grandTotals.counterSale), color: "#16a34a" },
                  { label: "Home Dlvy", value: Math.round(grandTotals.homeDlvRevenue), color: "#0d9488" },
                  { label: "Stock Value", value: Math.round(grandTotals.stockValue), color: "#2563eb" },
                  { label: "Purchased", value: totalPurchase, color: "#ef4444" },
                  { label: "Personal", value: Math.round(grandTotals.personalLoss), color: "#f97316" },
                  ...(monthExpenses > 0 ? [{ label: "Expenses", value: monthExpenses, color: "#dc2626" }] : []),
                ].filter(s => s.value > 0);
                const total = segments.reduce((s, seg) => s + seg.value, 0);
                if (total === 0) return <div className="w-full h-full flex items-center justify-center text-gray-300 text-sm">No data</div>;
                let cumulative = 0;
                const arcs = segments.map(seg => {
                  const pct = (seg.value / total) * 100;
                  const start = cumulative;
                  cumulative += pct;
                  return { ...seg, pct, start };
                });
                // Build conic-gradient
                const stops = arcs.map(a => `${a.color} ${a.start}% ${a.start + a.pct}%`).join(", ");
                const position = Math.round(grandTotals.counterSale + grandTotals.homeDlvRevenue + grandTotals.stockValue - totalPurchase - grandTotals.personalLoss - grandTotals.damageLoss - monthExpenses);
                return (
                  <>
                    <div className="w-48 h-48 rounded-full" style={{ background: `conic-gradient(${stops})` }} />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-28 h-28 rounded-full bg-white flex flex-col items-center justify-center shadow-inner">
                        <span className="text-[9px] text-gray-400 font-medium">POSITION</span>
                        <span className={`text-lg font-extrabold ${position >= 0 ? "text-green-600" : "text-red-600"}`}>₹{position.toLocaleString("en-IN")}</span>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
            {/* Legend + Values */}
            <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 gap-3 w-full">
              {[
                { label: "Purchased", value: totalPurchase, color: "#ef4444", bg: "bg-red-50" },
                { label: "Counter Sale", value: Math.round(grandTotals.counterSale), color: "#16a34a", bg: "bg-green-50" },
                { label: "Home Dlvy", value: Math.round(grandTotals.homeDlvRevenue), color: "#0d9488", bg: "bg-teal-50" },
                { label: "Personal", value: Math.round(grandTotals.personalLoss), color: "#f97316", bg: "bg-orange-50" },
                ...(monthExpenses > 0 ? [{ label: "Expenses", value: monthExpenses, color: "#dc2626", bg: "bg-red-50" }] : []),
                { label: "Stock Value", value: Math.round(grandTotals.stockValue), color: "#2563eb", bg: "bg-blue-50" },
              ].map((item, i) => (
                <div key={i} className={`${item.bg} rounded-xl p-3 flex items-center gap-2`}>
                  <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                  <div>
                    <p className="text-[9px] text-gray-400 leading-tight">{item.label}</p>
                    <p className="text-sm font-bold" style={{ color: item.color }}>₹{item.value.toLocaleString("en-IN")}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Category filter */}
      <div className="flex gap-2 mb-4 flex-wrap">
        <button onClick={() => setSelectedCategory("all")} className={`px-3 py-1 rounded-full text-[10px] font-medium transition ${selectedCategory === "all" ? "bg-brand-blue text-white" : "bg-gray-100 text-gray-600"}`}>All</button>
        {activeCategories.map(c => (<button key={c} onClick={() => setSelectedCategory(c)} className={`px-3 py-1 rounded-full text-[10px] font-medium capitalize transition ${selectedCategory === c ? "bg-brand-blue text-white" : "bg-gray-100 text-gray-600"}`}>{c}</button>))}
      </div>

      {loading ? (<div className="text-center py-20 text-gray-400 animate-pulse">Loading...</div>) : (
        <div>
          {/* Compact bar chart view */}
          <div className="bg-white rounded-xl border overflow-hidden mb-4">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-gray-50 text-[10px] font-semibold uppercase text-gray-400 border-b">
                  <th className="px-3 py-2 text-left">Product</th>
                  <th className="py-2 text-center w-20">Sold</th>
                  <th className="py-2 text-left" style={{ width: "40%" }}>Stock Bar</th>
                  <th className="py-2 text-center w-16">Left</th>
                  <th className="py-2 text-right w-20 pr-3">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {displayProducts.map(p => {
                  const t = getProductTotals(p.id);
                  const maxStock = Math.max(...displayProducts.map(pp => { const tt = getProductTotals(pp.id); return tt.totalSold + tt.lastClosing; }), 1);
                  const soldW = ((t.totalSold / maxStock) * 100);
                  const leftW = ((t.lastClosing / maxStock) * 100);
                  return (
                    <tr key={p.id} className="border-t border-gray-50 hover:bg-gray-50 cursor-pointer" onClick={() => {
                      const el = document.getElementById(`product-detail-${p.id}`);
                      if (el) el.classList.toggle('hidden');
                    }}>
                      <td className="px-3 py-2">
                        <span className="font-medium text-gray-800">{p.name}</span>
                        <span className="text-gray-400 ml-1">{p.unit}</span>
                      </td>
                      <td className="py-2 text-center font-bold text-green-600">{t.totalSold || '—'}</td>
                      <td className="py-2 pr-2">
                        <div className="flex h-4 rounded-full overflow-hidden bg-gray-100">
                          {soldW > 0 && <div className="bg-green-500 rounded-l-full" style={{ width: `${soldW}%` }} title={`Sold: ${t.totalSold}`} />}
                          {leftW > 0 && <div className="bg-blue-400" style={{ width: `${leftW}%` }} title={`Left: ${t.lastClosing}`} />}
                        </div>
                      </td>
                      <td className="py-2 text-center font-bold text-blue-600">{t.lastClosing}</td>
                      <td className="py-2 text-right pr-3 font-bold text-green-700">
                        {(t.totalRevenue || Math.round(t.totalSold * p.price)) > 0
                          ? `₹${(t.totalRevenue || Math.round(t.totalSold * p.price)).toLocaleString("en-IN")}`
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {/* Expandable detail cards (hidden by default, toggled by clicking row) */}
          {displayProducts.map(p => (
            <div key={p.id} id={`product-detail-${p.id}`} className="hidden">
              <SummaryProductCard product={p} days={productDayData[p.id] || {}} totals={getProductTotals(p.id)} daysInMonth={daysInMonth} month={month} mo={mo} />
            </div>
          ))}
          {displayProducts.length === 0 && <div className="text-center py-20 text-gray-400">No data for this month</div>}
        </div>
      )}
    </div>
  );
}

/* ==================== EXPENSES TAB ==================== */
function ExpensesTab({ activeBranch }: { activeBranch: string }) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [expenses, setExpenses] = useState<{ id: string; title: string; amount: number; category: string; createdAt: string; note: string | null }[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("shop");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState("all");

  const prevMonth = () => { const d = new Date(month + "-01"); d.setMonth(d.getMonth() - 1); setMonth(d.toISOString().slice(0, 7)); };
  const nextMonth = () => { const d = new Date(month + "-01"); d.setMonth(d.getMonth() + 1); setMonth(d.toISOString().slice(0, 7)); };
  const monthLabel = new Date(month + "-01").toLocaleDateString("en-IN", { month: "long", year: "numeric" });

  const categories = ["shop", "transport", "salary", "rent", "maintenance", "other"];

  useEffect(() => { loadExpenses(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [activeBranch, month]);

  async function loadExpenses() {
    setLoading(true);
    try {
      const res = await fetch(`/api/expenses?branchId=${activeBranch}&month=${month}`);
      if (res.ok) { const d = await res.json(); setExpenses(d.expenses || []); setTotal(d.total || 0); }
    } catch { /* ignore */ }
    setLoading(false);
  }

  const handleAdd = async () => {
    if (!title || !amount) { toast.error("Title & amount required"); return; }
    setAdding(true);
    try {
      const res = await fetch("/api/expenses", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ branchId: activeBranch, title, amount: Number(amount), category, note: note || null, date }) });
      if (res.ok) { toast.success("Expense added"); setShowAdd(false); setTitle(""); setAmount(""); setNote(""); loadExpenses(); }
      else toast.error("Failed");
    } catch { toast.error("Failed"); }
    setAdding(false);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this expense?")) return;
    try {
      await fetch("/api/expenses", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      toast.success("Deleted");
      loadExpenses();
    } catch { toast.error("Failed"); }
  };

  const filtered = filter === "all" ? expenses : expenses.filter(e => e.category === filter);
  const catTotals: Record<string, number> = {};
  for (const e of expenses) { catTotals[e.category] = (catTotals[e.category] || 0) + e.amount; }

  return (
    <div>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-xl font-bold text-gray-800">💸 Expenses</h2>
          <p className="text-sm text-gray-400">Track shop expenses by month</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={prevMonth} className="w-8 h-8 rounded-lg border flex items-center justify-center text-gray-500 hover:bg-gray-50">‹</button>
          <span className="text-sm font-semibold text-gray-800 min-w-[140px] text-center">{monthLabel}</span>
          <button onClick={nextMonth} className="w-8 h-8 rounded-lg border flex items-center justify-center text-gray-500 hover:bg-gray-50">›</button>
          <button onClick={() => setShowAdd(true)} className="flex items-center gap-1 bg-brand-blue text-white px-4 py-2 rounded-xl text-sm font-medium"><FaPlus /> Add Expense</button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <div className="bg-red-50 rounded-xl p-3 border border-red-100">
          <p className="text-[10px] text-red-500 font-semibold uppercase">Total This Month</p>
          <p className="text-lg font-bold text-red-600">₹{total.toLocaleString("en-IN")}</p>
        </div>
        {Object.entries(catTotals).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([cat, amt]) => (
          <div key={cat} className="bg-white rounded-xl p-3 border">
            <p className="text-[10px] text-gray-400 font-semibold uppercase capitalize">{cat}</p>
            <p className="text-sm font-bold text-gray-800">₹{amt.toLocaleString("en-IN")}</p>
          </div>
        ))}
      </div>

      {/* Category Filter */}
      <div className="flex gap-2 mb-4 flex-wrap">
        <button onClick={() => setFilter("all")} className={`px-3 py-1 rounded-full text-xs font-medium ${filter === "all" ? "bg-brand-blue text-white" : "bg-gray-100 text-gray-600"}`}>All ({expenses.length})</button>
        {categories.filter(c => catTotals[c]).map(c => (
          <button key={c} onClick={() => setFilter(c)} className={`px-3 py-1 rounded-full text-xs font-medium capitalize ${filter === c ? "bg-brand-blue text-white" : "bg-gray-100 text-gray-600"}`}>{c} ({expenses.filter(e => e.category === c).length})</button>
        ))}
      </div>

      {loading ? <p className="text-center text-gray-400 py-8 animate-pulse">Loading...</p> : (
        <div className="bg-white rounded-2xl border overflow-hidden">
          <table className="w-full text-sm">
            <thead><tr className="bg-gray-50 text-left">
              <th className="px-4 py-2.5 text-xs font-semibold text-gray-500">Date</th>
              <th className="px-3 py-2.5 text-xs font-semibold text-gray-500">Title</th>
              <th className="px-3 py-2.5 text-xs font-semibold text-gray-500">Category</th>
              <th className="px-3 py-2.5 text-xs font-semibold text-gray-500 text-right">Amount</th>
              <th className="px-3 py-2.5 text-xs font-semibold text-gray-500">Note</th>
              <th className="px-3 py-2.5 w-12"></th>
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map(e => (
                <tr key={e.id} className="hover:bg-gray-50">
                  <td className="px-4 py-2.5 text-gray-600 text-xs">{new Date(e.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</td>
                  <td className="px-3 py-2.5 font-medium text-gray-800">{e.title}</td>
                  <td className="px-3 py-2.5"><span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full capitalize">{e.category}</span></td>
                  <td className="px-3 py-2.5 text-right font-bold text-red-500">₹{e.amount.toLocaleString("en-IN")}</td>
                  <td className="px-3 py-2.5 text-xs text-gray-400">{e.note || "—"}</td>
                  <td className="px-3 py-2.5 text-center"><button onClick={() => handleDelete(e.id)} className="text-xs text-red-400 hover:text-red-600">✕</button></td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-gray-400">No expenses this month</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Expense Modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl">
            <h2 className="text-lg font-bold text-gray-800 mb-4">Add Expense</h2>
            <div className="space-y-3">
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" />
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="What? (Stove gas, Pots, Rent...)" />
              <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Amount ₹" />
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800">
                {categories.map(c => <option key={c} value={c} className="capitalize">{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
              </select>
              <input type="text" value={note} onChange={(e) => setNote(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Note (optional)" />
            </div>
            <div className="flex gap-3 mt-4">
              <button onClick={() => setShowAdd(false)} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button>
              <button onClick={handleAdd} disabled={adding} className="flex-1 py-3 rounded-xl bg-red-500 text-white font-medium disabled:opacity-50">{adding ? "..." : "Add Expense"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== REPORTS TAB ==================== */
function ReportsTab({ activeBranch, branches, isAdmin, customers, suppliers }: {
  activeBranch: string; branches: Branch[]; isAdmin: boolean; customers: Customer[]; suppliers: Supplier[];
}) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reportBranch, setReportBranch] = useState(isAdmin ? "all" : activeBranch);
  const [dailyData, setDailyData] = useState<Record<string, unknown> | null>(null);
  const [monthlyData, setMonthlyData] = useState<Record<string, unknown> | null>(null);
  const [loadingDaily, setLoadingDaily] = useState(false);
  const [loadingMonthly, setLoadingMonthly] = useState(false);
  const [custId, setCustId] = useState("");
  const [custStatement, setCustStatement] = useState<Record<string, unknown> | null>(null);
  const [loadingCust, setLoadingCust] = useState(false);
  const [vendorId, setVendorId] = useState("");
  const [vendorStatement, setVendorStatement] = useState<Record<string, unknown> | null>(null);
  const [loadingVendor, setLoadingVendor] = useState(false);
  const [recalcLoading, setRecalcLoading] = useState(false);

  const fmt = (n: number) => "₹" + n.toLocaleString("en-IN");
  const bid = reportBranch;

  const runRecalculation = async () => {
    if (!confirm(`Recalculate ${bid === "all" ? "ALL branches" : "this branch"} for ${month}? This may take some time.`)) return;
    setRecalcLoading(true);
    try {
      const res = await fetch("/api/recalculate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId: bid, month }),
      });

      if (!res.ok) {
        const err = await res.json();
        toast.error(err.error || "Recalculation failed");
        setRecalcLoading(false);
        return;
      }

      const out = await res.json();
      if (out.errorCount > 0) {
        toast.error(`Recalculated with ${out.errorCount} errors`);
      } else {
        toast.success("Recalculation complete");
      }

      await loadDaily();
      await loadMonthly();
      if (custId) await loadCustStatement();
      if (vendorId) await loadVendorStatement();
    } catch {
      toast.error("Recalculation failed");
    }
    setRecalcLoading(false);
  };

  useEffect(() => { setReportBranch(isAdmin ? "all" : activeBranch); setCustId(""); setVendorId(""); setCustStatement(null); setVendorStatement(null); setDailyData(null); setMonthlyData(null); }, [activeBranch, isAdmin]);

  const loadDaily = async () => {
    setLoadingDaily(true);
    try {
      const res = await fetch(`/api/reports/daily?branchId=${bid}&date=${selectedDate}`);
      if (res.ok) setDailyData(await res.json());
      else toast.error("Failed to load daily report");
    } catch { toast.error("Failed"); }
    setLoadingDaily(false);
  };

  const loadMonthly = async () => {
    setLoadingMonthly(true);
    try {
      const res = await fetch(`/api/reports/monthly?branchId=${bid}&month=${month}`);
      if (res.ok) setMonthlyData(await res.json());
      else toast.error("Failed to load monthly report");
    } catch { toast.error("Failed"); }
    setLoadingMonthly(false);
  };

  useEffect(() => { loadDaily(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [selectedDate, bid]);
  useEffect(() => { loadMonthly(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [month, bid]);

  const loadCustStatement = async () => {
    if (!custId) { toast.error("Select a customer"); return; }
    setLoadingCust(true);
    try {
      const res = await fetch(`/api/reports/customer-statement?customerId=${custId}&month=${month}`);
      if (res.ok) setCustStatement(await res.json());
      else toast.error("Failed");
    } catch { toast.error("Failed"); }
    setLoadingCust(false);
  };

  const loadVendorStatement = async () => {
    if (!vendorId) { toast.error("Select a vendor"); return; }
    setLoadingVendor(true);
    try {
      const res = await fetch(`/api/reports/vendor-statement?supplierId=${vendorId}&month=${month}`);
      if (res.ok) setVendorStatement(await res.json());
      else toast.error("Failed");
    } catch { toast.error("Failed"); }
    setLoadingVendor(false);
  };

  const daily = dailyData as { products?: { productName: string; unit: string; openingStock: number; purchasedStock: number; soldStock: number; homeDlvStock: number; closingStock: number; revenue: number; costOfGoodsSold: number; profit: number }[]; totalRevenue?: number; totalCOGS?: number; grossProfit?: number; totalExpenses?: number; netProfit?: number } | null;
  const monthly = monthlyData as { dailySummaries?: { date: string; revenue: number; cogs: number; expenses: number; given: number; grossProfit: number; netProfit: number }[]; totalRevenue?: number; totalCOGS?: number; grossProfit?: number; totalExpenses?: number; netProfit?: number; topProducts?: { name: string; soldStock: number; revenue: number; profit: number }[] } | null;
  const cs = custStatement as { customer?: { name: string }; openingBalance?: number; deliveries?: { date: string; qty: number; price: number }[]; deliveryCharges?: number; creditSalesCharges?: number; totalCharges?: number; payments?: { date: string; amount: number; mode?: string }[]; totalPayments?: number; closingBalance?: number } | null;
  const vs = vendorStatement as { supplier?: { name: string }; openingBalance?: number; entries?: { date: string; item?: string; quantity: number; price: number; total: number; product?: { name: string } | null }[]; totalPurchases?: number; payments?: { date: string; amount: number }[]; totalPayments?: number; closingBalance?: number } | null;

  return (
    <div>
      {/* Controls */}
      <div className="flex flex-wrap gap-3 mb-4 items-end">
        <div>
          <label className="block text-xs text-gray-500 mb-1">Month</label>
          <input type="month" value={month} onChange={e => setMonth(e.target.value)} className="px-3 py-2 rounded-xl border text-sm text-gray-800" />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Date (Daily)</label>
          <input type="date" value={selectedDate} onChange={e => setSelectedDate(e.target.value)} className="px-3 py-2 rounded-xl border text-sm text-gray-800" />
        </div>
        {isAdmin && (
          <div>
            <label className="block text-xs text-gray-500 mb-1">Branch</label>
            <select value={reportBranch} onChange={e => setReportBranch(e.target.value)} className="px-3 py-2 rounded-xl border text-sm text-gray-800">
              <option value="all">All Branches</option>
              {branches.filter(b => b.isActive).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <button
            onClick={runRecalculation}
            disabled={recalcLoading}
            className="px-3 py-2 rounded-xl text-sm font-medium bg-orange-500 text-white disabled:opacity-50"
          >
            {recalcLoading ? "Recalculating..." : "Recalculate Month"}
          </button>
        </div>
      </div>

      {/* Daily Report */}
      <div className="bg-white rounded-2xl border p-4 mb-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-gray-800">📋 Daily Report — {selectedDate}</h3>
          <button onClick={() => window.open(`/api/reports/daily?branchId=${bid}&date=${selectedDate}&format=csv`)} className="text-xs px-3 py-1.5 bg-green-50 text-green-700 rounded-lg font-medium hover:bg-green-100">Download CSV</button>
        </div>
        {loadingDaily ? <p className="text-center text-gray-400 py-4 animate-pulse">Loading...</p> : daily?.products ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="bg-gray-50 text-gray-500"><th className="px-2 py-2 text-left">Product</th><th className="px-2 py-2 text-right">Open</th><th className="px-2 py-2 text-right">Purchased</th><th className="px-2 py-2 text-right">Sold</th><th className="px-2 py-2 text-right">Home Dlv</th><th className="px-2 py-2 text-right">Closing</th><th className="px-2 py-2 text-right">Revenue</th><th className="px-2 py-2 text-right">Profit</th></tr></thead>
                <tbody>
                  {daily.products.map((p, i) => (
                    <tr key={i} className="border-t border-gray-50">
                      <td className="px-2 py-1.5 font-medium">{p.productName} <span className="text-gray-400">({p.unit})</span></td>
                      <td className="px-2 py-1.5 text-right">{p.openingStock}</td>
                      <td className="px-2 py-1.5 text-right">{p.purchasedStock}</td>
                      <td className="px-2 py-1.5 text-right">{p.soldStock}</td>
                      <td className="px-2 py-1.5 text-right">{p.homeDlvStock}</td>
                      <td className="px-2 py-1.5 text-right">{p.closingStock}</td>
                      <td className="px-2 py-1.5 text-right text-green-600 font-semibold">{fmt(p.revenue)}</td>
                      <td className="px-2 py-1.5 text-right font-bold">{fmt(p.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex gap-4 mt-3 pt-3 border-t text-xs">
              <span>Revenue: <strong className="text-green-600">{fmt(daily.totalRevenue ?? 0)}</strong></span>
              <span>COGS: <strong className="text-red-500">{fmt(daily.totalCOGS ?? 0)}</strong></span>
              <span>Expenses: <strong className="text-red-500">{fmt(daily.totalExpenses ?? 0)}</strong></span>
              <span>Net Profit: <strong className={`${(daily.netProfit ?? 0) >= 0 ? "text-green-600" : "text-red-500"}`}>{fmt(daily.netProfit ?? 0)}</strong></span>
            </div>
          </>
        ) : <p className="text-center text-gray-400 py-4">No data</p>}
      </div>

      {/* Monthly Summary */}
      <div className="bg-white rounded-2xl border p-4 mb-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-gray-800">📊 Monthly Summary — {month}</h3>
          <button onClick={() => window.open(`/api/reports/monthly?branchId=${bid}&month=${month}&format=csv`)} className="text-xs px-3 py-1.5 bg-green-50 text-green-700 rounded-lg font-medium hover:bg-green-100">Download CSV</button>
        </div>
        {loadingMonthly ? <p className="text-center text-gray-400 py-4 animate-pulse">Loading...</p> : monthly?.dailySummaries ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="bg-gray-50 text-gray-500"><th className="px-2 py-2 text-left">Date</th><th className="px-2 py-2 text-right">Revenue</th><th className="px-2 py-2 text-right text-teal-600">Given</th><th className="px-2 py-2 text-right">COGS</th><th className="px-2 py-2 text-right">Expenses</th><th className="px-2 py-2 text-right">Gross</th><th className="px-2 py-2 text-right">Net</th></tr></thead>
                <tbody>
                  {monthly.dailySummaries.map((d, i) => (
                    <tr key={i} className="border-t border-gray-50">
                      <td className="px-2 py-1.5 font-medium">{d.date}</td>
                      <td className="px-2 py-1.5 text-right text-green-600">{fmt(d.revenue)}</td>
                      <td className="px-2 py-1.5 text-right text-teal-600 font-medium">{fmt(d.given || 0)}</td>
                      <td className="px-2 py-1.5 text-right text-red-500">{fmt(d.cogs)}</td>
                      <td className="px-2 py-1.5 text-right text-red-500">{fmt(d.expenses)}</td>
                      <td className="px-2 py-1.5 text-right">{fmt(d.grossProfit)}</td>
                      <td className="px-2 py-1.5 text-right font-bold">{fmt(d.netProfit)}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-gray-300 bg-gray-50 font-bold">
                    <td className="px-2 py-2">TOTAL</td>
                    <td className="px-2 py-2 text-right text-green-600">{fmt(monthly.totalRevenue ?? 0)}</td>
                    <td className="px-2 py-2 text-right text-teal-600">{fmt(monthly.dailySummaries?.reduce((s: number, d: any) => s + (d.given || 0), 0) ?? 0)}</td>
                    <td className="px-2 py-2 text-right text-red-500">{fmt(monthly.totalCOGS ?? 0)}</td>
                    <td className="px-2 py-2 text-right text-red-500">{fmt(monthly.totalExpenses ?? 0)}</td>
                    <td className="px-2 py-2 text-right">{fmt(monthly.grossProfit ?? 0)}</td>
                    <td className="px-2 py-2 text-right">{fmt(monthly.netProfit ?? 0)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            {monthly.topProducts && monthly.topProducts.length > 0 && (
              <div className="mt-4">
                <h4 className="text-xs font-bold text-gray-600 mb-2">Top Products</h4>
                <div className="flex flex-wrap gap-2">
                  {monthly.topProducts.slice(0, 5).map((p, i) => (
                    <span key={i} className="text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded-lg">{p.name}: {fmt(p.revenue)} ({p.soldStock} sold)</span>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : <p className="text-center text-gray-400 py-4">No data</p>}
      </div>

      {/* Customer Statement */}
      <div className="bg-white rounded-2xl border p-4 mb-4">
        <h3 className="text-sm font-bold text-gray-800 mb-3">👤 Customer Statement</h3>
        <div className="flex gap-2 items-end mb-3">
          <div className="flex-1">
            <select value={custId} onChange={e => setCustId(e.target.value)} className="w-full px-3 py-2 rounded-xl border text-sm text-gray-800">
              <option value="">Select Customer</option>
              {customers.map(c => <option key={c.id} value={c.id}>{c.name} {c.balance > 0 ? `(₹${c.balance})` : ""}</option>)}
            </select>
          </div>
          <button onClick={loadCustStatement} disabled={loadingCust} className="px-4 py-2 bg-brand-blue text-white rounded-xl text-sm font-medium disabled:opacity-50">
            {loadingCust ? "..." : "Generate Statement"}
          </button>
        </div>
        {cs && (
          <div className="border rounded-xl p-3 text-xs">
            <div className="font-bold text-gray-800 mb-2">{cs.customer?.name} — {month}</div>
            <div className="flex gap-4 mb-2">
              <span>Opening: <strong>{fmt(cs.openingBalance ?? 0)}</strong></span>
              <span>Charges: <strong className="text-red-500">{fmt(cs.totalCharges ?? 0)}</strong></span>
              <span>Payments: <strong className="text-green-600">{fmt(cs.totalPayments ?? 0)}</strong></span>
              <span>Closing: <strong className={`${(cs.closingBalance ?? 0) > 0 ? "text-red-500" : "text-green-600"}`}>{fmt(cs.closingBalance ?? 0)}</strong></span>
            </div>
            {cs.deliveries && cs.deliveries.length > 0 && (
              <details className="mb-2">
                <summary className="cursor-pointer text-gray-500 font-medium">Deliveries ({cs.deliveries.length})</summary>
                <table className="w-full mt-1"><tbody>
                  {cs.deliveries.map((d, i) => <tr key={i} className="border-t border-gray-50"><td className="py-1">{new Date(d.date).toLocaleDateString("en-IN")}</td><td className="text-right">{d.qty} × ₹{d.price} = {fmt(d.qty * d.price)}</td></tr>)}
                </tbody></table>
              </details>
            )}
            {cs.payments && cs.payments.length > 0 && (
              <details>
                <summary className="cursor-pointer text-gray-500 font-medium">Payments ({cs.payments.length})</summary>
                <table className="w-full mt-1"><tbody>
                  {cs.payments.map((p, i) => <tr key={i} className="border-t border-gray-50"><td className="py-1">{new Date(p.date).toLocaleDateString("en-IN")}</td><td className="text-right text-green-600">{fmt(p.amount)}</td></tr>)}
                </tbody></table>
              </details>
            )}
          </div>
        )}
      </div>

      {/* Vendor Statement */}
      <div className="bg-white rounded-2xl border p-4">
        <h3 className="text-sm font-bold text-gray-800 mb-3">🚚 Vendor Statement</h3>
        <div className="flex gap-2 items-end mb-3">
          <div className="flex-1">
            <select value={vendorId} onChange={e => setVendorId(e.target.value)} className="w-full px-3 py-2 rounded-xl border text-sm text-gray-800">
              <option value="">Select Vendor</option>
              {suppliers.filter(s => s.branchId === activeBranch).map(s => <option key={s.id} value={s.id}>{s.name} {s.balance > 0 ? `(₹${s.balance})` : ""}</option>)}
            </select>
          </div>
          <button onClick={loadVendorStatement} disabled={loadingVendor} className="px-4 py-2 bg-brand-blue text-white rounded-xl text-sm font-medium disabled:opacity-50">
            {loadingVendor ? "..." : "Generate Statement"}
          </button>
        </div>
        {vs && (
          <div className="border rounded-xl p-3 text-xs">
            <div className="font-bold text-gray-800 mb-2">{vs.supplier?.name} — {month}</div>
            <div className="flex gap-4 mb-2">
              <span>Opening: <strong>{fmt(vs.openingBalance ?? 0)}</strong></span>
              <span>Purchases: <strong className="text-red-500">{fmt(vs.totalPurchases ?? 0)}</strong></span>
              <span>Payments: <strong className="text-green-600">{fmt(vs.totalPayments ?? 0)}</strong></span>
              <span>Closing: <strong className={`${(vs.closingBalance ?? 0) > 0 ? "text-red-500" : "text-green-600"}`}>{fmt(vs.closingBalance ?? 0)}</strong></span>
            </div>
            {vs.entries && vs.entries.length > 0 && (
              <details className="mb-2">
                <summary className="cursor-pointer text-gray-500 font-medium">Entries ({vs.entries.length})</summary>
                <table className="w-full mt-1"><tbody>
                  {vs.entries.map((e, i) => <tr key={i} className="border-t border-gray-50"><td className="py-1">{new Date(e.date).toLocaleDateString("en-IN")}</td><td>{e.product?.name || e.item}</td><td className="text-right">{e.quantity} × ₹{e.price} = {fmt(e.total)}</td></tr>)}
                </tbody></table>
              </details>
            )}
            {vs.payments && vs.payments.length > 0 && (
              <details>
                <summary className="cursor-pointer text-gray-500 font-medium">Payments ({vs.payments.length})</summary>
                <table className="w-full mt-1"><tbody>
                  {vs.payments.map((p, i) => <tr key={i} className="border-t border-gray-50"><td className="py-1">{new Date(p.date).toLocaleDateString("en-IN")}</td><td className="text-right text-green-600">{fmt(p.amount)}</td></tr>)}
                </tbody></table>
              </details>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== SETTINGS TAB ==================== */
function UsersTab({ users, branches, router, currentUserId }: {
  users: AdminUser[]; branches: Branch[];
  router: ReturnType<typeof useRouter>; currentUserId: string;
}) {
  const [settingsTab, setSettingsTab] = useState<"users" | "branches">("branches");
  const [showAddUser, setShowAddUser] = useState(false);
  const [username, setUsername] = useState(""); const [password, setPassword] = useState(""); const [uName, setUName] = useState(""); const [role, setRole] = useState("user"); const [uBranch, setUBranch] = useState(branches[0]?.id || ""); const [submitting, setSubmitting] = useState(false);
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetPw, setResetPw] = useState("");
  const [resetting, setResetting] = useState(false);
  const [editUser, setEditUser] = useState<{ id: string; name: string; role: string; branchId: string | null } | null>(null);
  const [editUserSaving, setEditUserSaving] = useState(false);
  const [showAddBranch, setShowAddBranch] = useState(false);
  const [bName, setBName] = useState(""); const [bShopName, setBShopName] = useState(""); const [bAddr, setBAddr] = useState(""); const [bPhone, setBPhone] = useState(""); const [bEmail, setBEmail] = useState(""); const [addingBranch, setAddingBranch] = useState(false);
  const [cloneFrom, setCloneFrom] = useState(branches[0]?.id || "");
  const [editBranch, setEditBranch] = useState<Branch | null>(null);

  const handleAddUser = async () => { if (!username || !password) { toast.error("Username and password required"); return; } setSubmitting(true); try { const res = await fetch("/api/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password, name: uName || username, role, branchId: role === "user" ? uBranch : null }) }); if (res.ok) { toast.success("Created"); setShowAddUser(false); setUsername(""); setPassword(""); setUName(""); router.refresh(); } else { const d = await res.json(); toast.error(d.error || "Failed"); } } catch { toast.error("Failed"); } setSubmitting(false); };
  const handleDeleteUser = async (id: string, name: string) => { if (!confirm(`Delete "${name}"?`)) return; try { await fetch("/api/users", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }); toast.success("Deleted"); router.refresh(); } catch { toast.error("Failed"); } };
  const handleResetPassword = async () => { if (!resetUserId || !resetPw) { toast.error("Password required"); return; } if (resetPw.length < 6) { toast.error("Min 6 characters"); return; } setResetting(true); try { const res = await fetch("/api/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: resetUserId, password: resetPw }) }); if (res.ok) { toast.success("Password reset"); setResetUserId(null); setResetPw(""); } else { const d = await res.json(); toast.error(d.error || "Failed"); } } catch { toast.error("Failed"); } setResetting(false); };
  const handleEditUser = async () => { if (!editUser) return; setEditUserSaving(true); try { const res = await fetch("/api/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: editUser.id, name: editUser.name, role: editUser.role, branchId: editUser.role === "admin" ? null : editUser.branchId }) }); if (res.ok) { toast.success("User updated"); setEditUser(null); router.refresh(); } else { const d = await res.json(); toast.error(d.error || "Failed"); } } catch { toast.error("Failed"); } setEditUserSaving(false); };
  const handleAddBranch = async () => { if (!bName) { toast.error("Name required"); return; } setAddingBranch(true); try { await fetch("/api/branches", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: bName, shopName: bShopName || bName, address: bAddr, phone: bPhone, email: bEmail, cloneFromBranchId: cloneFrom || null }) }); toast.success("Branch created with pricing cloned"); setShowAddBranch(false); setBName(""); setBShopName(""); setBAddr(""); setBPhone(""); setBEmail(""); router.refresh(); } catch { toast.error("Failed"); } setAddingBranch(false); };
  const handleEditBranch = async () => { if (!editBranch) return; try { await fetch("/api/branches", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: editBranch.id, name: editBranch.name, shopName: editBranch.shopName, address: editBranch.address, phone: editBranch.phone, email: editBranch.email }) }); toast.success("Updated"); setEditBranch(null); router.refresh(); } catch { toast.error("Failed"); } };
  const toggleBranch = async (id: string, isActive: boolean) => { await fetch("/api/branches", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, isActive }) }); router.refresh(); };
  const handleDeleteBranch = async (id: string, name: string) => { if (!confirm(`Delete "${name}"? This will remove all stock data for this branch.`)) return; try { await fetch("/api/branches", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }); toast.success("Deleted"); router.refresh(); } catch { toast.error("Failed"); } };

  return (<div>
    <div className="flex gap-2 mb-6">
      <button onClick={() => setSettingsTab("branches")} className={`px-4 py-2 rounded-xl text-sm font-medium ${settingsTab === "branches" ? "bg-brand-blue text-white" : "bg-gray-100 text-gray-600"}`}>🏪 Branches</button>
      <button onClick={() => setSettingsTab("users")} className={`px-4 py-2 rounded-xl text-sm font-medium ${settingsTab === "users" ? "bg-brand-blue text-white" : "bg-gray-100 text-gray-600"}`}>👤 Users</button>
    </div>

    {settingsTab === "branches" && (<div>
      <div className="flex items-center justify-between mb-4"><h2 className="text-lg font-bold text-gray-800">Branches</h2><button onClick={() => setShowAddBranch(true)} className="flex items-center gap-1 bg-brand-blue text-white px-4 py-2 rounded-xl text-sm font-medium"><FaPlus /> Add Branch</button></div>
      <div className="space-y-3">{branches.map((b) => (
        <div key={b.id} className={`bg-white rounded-xl border p-4 flex items-center gap-4 ${!b.isActive ? "opacity-50" : ""}`}>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${b.isMain ? "bg-yellow-50" : "bg-blue-50"}`}><FaStore className={b.isMain ? "text-yellow-500" : "text-blue-500"} /></div>
          <div className="flex-1"><p className="font-semibold text-gray-800">{b.name} {b.isMain && <span className="text-xs bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full ml-1">Main</span>} {!b.isActive && <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-full ml-1">Disabled</span>}</p><p className="text-xs text-gray-400">{b.shopName && b.shopName !== b.name ? `${b.shopName} · ` : ""}{b.address} · {b.phone}</p></div>
          <div className="flex gap-2">
            <button onClick={() => setEditBranch({...b})} className="text-xs text-blue-500 hover:underline">Edit</button>
            <button onClick={() => toggleBranch(b.id, !b.isActive)} className={`text-xs ${b.isActive ? "text-orange-500" : "text-green-500"} hover:underline`}>{b.isActive ? "Disable" : "Enable"}</button>
            {!b.isMain && <button onClick={() => handleDeleteBranch(b.id, b.name)} className="text-xs text-red-400 hover:underline">Delete</button>}
          </div>
        </div>
      ))}</div>
      {showAddBranch && (<div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"><h2 className="text-lg font-bold text-gray-800 mb-4">Add Branch</h2><div className="space-y-3"><input type="text" value={bName} onChange={(e) => setBName(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Branch name (e.g. Meerpet)" /><input type="text" value={bShopName} onChange={(e) => setBShopName(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Shop name (for invoices)" /><input type="text" value={bAddr} onChange={(e) => setBAddr(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Address" /><input type="text" value={bPhone} onChange={(e) => setBPhone(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Phone" /><input type="email" value={bEmail} onChange={(e) => setBEmail(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Email (optional)" /><div><label className="block text-xs text-gray-500 mb-1">Clone products &amp; pricing from</label><select value={cloneFrom} onChange={(e) => setCloneFrom(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800">{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select><p className="text-[10px] text-gray-400 mt-1">All products, sell prices, and cost prices will be copied. You can change them later.</p></div></div><div className="flex gap-3 mt-4"><button onClick={() => setShowAddBranch(false)} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button><button onClick={handleAddBranch} disabled={addingBranch} className="flex-1 py-3 rounded-xl bg-brand-blue text-white font-medium disabled:opacity-50">{addingBranch ? "..." : "Create"}</button></div></div></div>)}
      {editBranch && (<div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"><h2 className="text-lg font-bold text-gray-800 mb-4">Edit Branch</h2><div className="space-y-3"><input type="text" value={editBranch.name} onChange={(e) => setEditBranch({...editBranch, name: e.target.value})} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Branch name" /><input type="text" value={editBranch.shopName || ""} onChange={(e) => setEditBranch({...editBranch, shopName: e.target.value})} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Shop name (for invoices)" /><input type="text" value={editBranch.address} onChange={(e) => setEditBranch({...editBranch, address: e.target.value})} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Address" /><input type="text" value={editBranch.phone} onChange={(e) => setEditBranch({...editBranch, phone: e.target.value})} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Phone" /><input type="email" value={editBranch.email || ""} onChange={(e) => setEditBranch({...editBranch, email: e.target.value})} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Email" /></div><div className="flex gap-3 mt-4"><button onClick={() => setEditBranch(null)} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button><button onClick={handleEditBranch} className="flex-1 py-3 rounded-xl bg-brand-blue text-white font-medium">Save</button></div></div></div>)}
    </div>)}

    {settingsTab === "users" && (<div>
      <div className="flex items-center justify-between mb-4"><h2 className="text-lg font-bold text-gray-800">Users</h2><button onClick={() => setShowAddUser(true)} className="flex items-center gap-1 bg-brand-blue text-white px-4 py-2 rounded-xl text-sm font-medium"><FaPlus /> Add User</button></div>
      <div className="space-y-3">{users.map((u) => (
        <div key={u.id} className="bg-white rounded-xl border p-4 flex items-center gap-4">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${u.role === "admin" ? "bg-yellow-50" : "bg-blue-50"}`}><FaUsers className={u.role === "admin" ? "text-yellow-500" : "text-blue-500"} /></div>
          <div className="flex-1"><p className="font-semibold text-gray-800">{u.name || u.username} <span className={`text-xs px-2 py-0.5 rounded-full ml-1 ${u.role === "admin" ? "bg-yellow-100 text-yellow-700" : "bg-blue-100 text-blue-700"}`}>{u.role}</span></p><p className="text-xs text-gray-400">@{u.username} {u.branch ? `· ${u.branch.name}` : u.role === "admin" ? "· All" : ""}</p></div>
          <div className="flex gap-2">
            <button onClick={() => setEditUser({ id: u.id, name: u.name || u.username, role: u.role, branchId: u.branchId || null })} className="text-xs bg-gray-50 text-gray-600 px-3 py-1.5 rounded-lg hover:bg-gray-100">Edit</button>
            <button onClick={() => { setResetUserId(u.id); setResetPw(""); }} className="text-xs bg-blue-50 text-blue-500 px-3 py-1.5 rounded-lg hover:bg-blue-100">Reset Pwd</button>
            {u.id !== currentUserId && <button onClick={() => handleDeleteUser(u.id, u.username)} className="text-xs bg-red-50 text-red-500 px-3 py-1.5 rounded-lg hover:bg-red-100">Delete</button>}
          </div>
        </div>
      ))}</div>
      {showAddUser && (<div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"><h2 className="text-lg font-bold text-gray-800 mb-4">Add User</h2><div className="space-y-3"><input type="text" value={uName} onChange={(e) => setUName(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Display name" /><input type="text" value={username} onChange={(e) => setUsername(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Username" /><input type="text" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Password" /><select value={role} onChange={(e) => setRole(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800"><option value="user">Staff</option><option value="admin">Admin</option></select>{role === "user" && <select value={uBranch} onChange={(e) => setUBranch(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800">{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}</div><div className="flex gap-3 mt-4"><button onClick={() => setShowAddUser(false)} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button><button onClick={handleAddUser} disabled={submitting} className="flex-1 py-3 rounded-xl bg-brand-blue text-white font-medium disabled:opacity-50">{submitting ? "..." : "Create"}</button></div></div></div>)}
      {resetUserId && (<div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"><h2 className="text-lg font-bold text-gray-800 mb-4">🔑 Reset Password</h2><p className="text-sm text-gray-500 mb-3">Set a new password for <span className="font-semibold text-gray-700">{users.find(u => u.id === resetUserId)?.username}</span></p><div className="space-y-3"><input type="text" value={resetPw} onChange={(e) => setResetPw(e.target.value)} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="New password (min 6 chars)" /></div><div className="flex gap-3 mt-4"><button onClick={() => { setResetUserId(null); setResetPw(""); }} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button><button onClick={handleResetPassword} disabled={resetting} className="flex-1 py-3 rounded-xl bg-brand-blue text-white font-medium disabled:opacity-50">{resetting ? "..." : "Reset"}</button></div></div></div>)}
      {editUser && (<div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"><h2 className="text-lg font-bold text-gray-800 mb-4">✏️ Edit User</h2><div className="space-y-3"><div><label className="block text-xs text-gray-500 mb-1">Display Name</label><input type="text" value={editUser.name} onChange={(e) => setEditUser({...editUser, name: e.target.value})} className="w-full px-4 py-3 rounded-xl border text-gray-800" placeholder="Display name" /></div><div><label className="block text-xs text-gray-500 mb-1">Role</label><select value={editUser.role} onChange={(e) => setEditUser({...editUser, role: e.target.value})} className="w-full px-4 py-3 rounded-xl border text-gray-800" disabled={editUser.id === currentUserId}><option value="user">Staff</option><option value="admin">Admin</option></select>{editUser.id === currentUserId && <p className="text-[10px] text-orange-500 mt-1">Cannot change your own role</p>}</div>{editUser.role === "user" && <div><label className="block text-xs text-gray-500 mb-1">Assigned Branch</label><select value={editUser.branchId || ""} onChange={(e) => setEditUser({...editUser, branchId: e.target.value || null})} className="w-full px-4 py-3 rounded-xl border text-gray-800"><option value="">No branch</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>}</div><div className="flex gap-3 mt-4"><button onClick={() => setEditUser(null)} className="flex-1 py-3 rounded-xl border text-gray-600">Cancel</button><button onClick={handleEditUser} disabled={editUserSaving} className="flex-1 py-3 rounded-xl bg-brand-blue text-white font-medium disabled:opacity-50">{editUserSaving ? "..." : "Save"}</button></div></div></div>)}
    </div>)}
  </div>);
}
