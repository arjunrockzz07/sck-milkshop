import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const BASE = process.env.MOCK_E2E_BASE_URL || "http://localhost:3000";
const USERNAME = process.env.SUPER_ADMIN_USERNAME;
const PASSWORD = process.env.SUPER_ADMIN_PASSWORD;

if (!USERNAME || !PASSWORD) {
  console.error("Missing SUPER_ADMIN_USERNAME or SUPER_ADMIN_PASSWORD in .env.local");
  process.exit(1);
}

function todayLocal() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

async function api(path, opts = {}, cookie = "") {
  const headers = { "Content-Type": "application/json", ...(opts.headers || {}) };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${path}`, { ...opts, headers });
  const text = await res.text();
  let body = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text };
  }
  return { status: res.status, body, headers: res.headers };
}

function assert(cond, message, details) {
  if (!cond) {
    console.error(`FAIL: ${message}`);
    if (details !== undefined) console.error(details);
    process.exit(1);
  }
}

(async () => {
  const report = [];
  const testDate = todayLocal();

  const login = await api("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username: USERNAME, password: PASSWORD }),
  });
  assert(login.status === 200, "Login failed", login.body);
  const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  assert(!!cookie, "Session cookie missing after login");
  report.push("1) Login: PASS");

  const dashboard = await api("/api/dashboard?branchId=all", { method: "GET" }, cookie);
  assert(dashboard.status === 200, "Dashboard request failed", dashboard.body);
  const branchId = dashboard.body?.branchComparison?.[0]?.branchId;
  assert(!!branchId, "No active branch found in dashboard response", dashboard.body);
  report.push("2) Dashboard/Branch discovery: PASS");

  const branchProductsRes = await api(`/api/branch-products?branchId=${branchId}`, { method: "GET" }, cookie);
  assert(branchProductsRes.status === 200, "Branch products fetch failed", branchProductsRes.body);
  const branchProducts = Array.isArray(branchProductsRes.body) ? branchProductsRes.body : [];
  const enabled = branchProducts.find((bp) => bp.isEnabled && bp.product?.name);
  assert(!!enabled, "No enabled product found for branch", branchProductsRes.body);
  const productId = enabled.productId;
  const productName = enabled.product.name;
  const sellPrice = Number(enabled.sellPrice || enabled.product?.price || 0);
  assert(sellPrice >= 0, "Invalid sell price", enabled);
  report.push(`3) Product selected: PASS (${productName})`);

  const supplier = await api("/api/suppliers", {
    method: "POST",
    body: JSON.stringify({
      name: `Mock Supplier ${Date.now()}`,
      phone: "9000000001",
      branchId,
    }),
  }, cookie);
  assert(supplier.status === 200, "Supplier create failed", supplier.body);
  const supplierId = supplier.body?.id;
  assert(!!supplierId, "Supplier ID missing", supplier.body);
  report.push("4) Supplier create: PASS");

  const vendorEntry = await api("/api/vendor-entries", {
    method: "POST",
    body: JSON.stringify({
      supplierId,
      date: testDate,
      item: productName,
      quantity: 8,
      price: 10,
      productId,
      note: "mock-e2e vendor entry",
    }),
  }, cookie);
  assert(vendorEntry.status === 200, "Vendor entry create failed", vendorEntry.body);
  report.push("5) Vendor entry create: PASS");

  const purchasedLock = await api(`/api/daily-ledger/locks?branchId=${branchId}&date=${testDate}`, { method: "GET" }, cookie);
  assert(purchasedLock.status === 200, "Daily ledger locks fetch failed", purchasedLock.body);
  assert(!!purchasedLock.body?.locks?.[productId]?.purchasedLocked, "Expected purchased lock for product", purchasedLock.body);
  report.push("6) Daily ledger purchased lock: PASS");

  const manualPurchasedAttempt = await api("/api/daily-ledger", {
    method: "POST",
    body: JSON.stringify({
      branchId,
      productId,
      date: testDate,
      purchasedStock: 99,
    }),
  }, cookie);
  assert(manualPurchasedAttempt.status === 400, "Manual purchasedStock should be blocked when vendor entry exists", manualPurchasedAttempt.body);
  report.push("7) purchasedStock conflict protection: PASS");

  const customer = await api("/api/customers", {
    method: "POST",
    body: JSON.stringify({
      name: `Mock Customer ${Date.now()}`,
      phone: "9000000002",
      dailyItem: productName,
      dailyQty: 1,
      dailyPrice: sellPrice,
      advance: 0,
      branchId,
    }),
  }, cookie);
  assert(customer.status === 200, "Customer create failed", customer.body);
  const customerId = customer.body?.id;
  assert(!!customerId, "Customer ID missing", customer.body);
  report.push("8) Customer create: PASS");

  const delivery = await api("/api/customer-deliveries", {
    method: "POST",
    body: JSON.stringify({ customerId, date: testDate, delivered: true }),
  }, cookie);
  assert(delivery.status === 200, "Customer delivery toggle failed", delivery.body);
  report.push("9) Customer delivery mark: PASS");

  const ledger = await api(`/api/daily-ledger?branchId=${branchId}&productId=${productId}&date=${testDate}`, { method: "GET" }, cookie);
  assert(ledger.status === 200, "Daily ledger fetch failed", ledger.body);
  const row = ledger.body?.ledger;
  assert(!!row, "Daily ledger row missing", ledger.body);
  assert(Number(row.purchasedStock) >= 8, "Ledger purchased stock did not sync from vendor entry", row);
  assert(Number(row.homeDlvStock) >= 1, "Ledger home delivery did not sync", row);
  report.push("10) Daily ledger sync checks: PASS");

  const expense = await api("/api/expenses", {
    method: "POST",
    body: JSON.stringify({ branchId, title: "Mock expense", amount: 25, category: "shop", date: testDate }),
  }, cookie);
  assert(expense.status === 200, "Expense create failed", expense.body);
  report.push("11) Expense create: PASS");

  const audit = await api(`/api/stock-audit?branchId=${branchId}&fromDate=${testDate}&toDate=${testDate}&limit=200`, { method: "GET" }, cookie);
  assert(audit.status === 200, "Stock audit failed", audit.body);
  report.push(`12) Stock audit API: PASS (mismatches=${audit.body?.summary?.mismatches ?? "n/a"})`);

  console.log("MOCK E2E RESULT: PASS");
  for (const line of report) console.log(line);
})();
