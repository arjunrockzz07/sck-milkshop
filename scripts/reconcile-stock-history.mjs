import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const args = process.argv.slice(2);

function argValue(flag, fallback) {
  const hit = args.find((a) => a.startsWith(`${flag}=`));
  if (!hit) return fallback;
  return hit.slice(flag.length + 1);
}

function hasFlag(flag) {
  return args.includes(flag);
}

const baseUrl = argValue("--baseUrl", "http://localhost:3000");
const branchId = argValue("--branchId", "all");
const fromMonth = argValue("--from", new Date().toISOString().slice(0, 7));
const toMonth = argValue("--to", fromMonth);
const withAudit = hasFlag("--audit");

const username = process.env.SUPER_ADMIN_USERNAME;
const password = process.env.SUPER_ADMIN_PASSWORD;

if (!username || !password) {
  console.error("Missing SUPER_ADMIN_USERNAME or SUPER_ADMIN_PASSWORD in .env.local");
  process.exit(1);
}

function monthList(startMonth, endMonth) {
  const out = [];
  const start = new Date(`${startMonth}-01T00:00:00.000Z`);
  const end = new Date(`${endMonth}-01T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return out;
  const cursor = new Date(start);
  while (cursor <= end) {
    out.push(cursor.toISOString().slice(0, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return out;
}

async function api(path, options = {}, cookie = "") {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (cookie) headers.Cookie = cookie;

  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text };
  }

  return { status: res.status, body, headers: res.headers };
}

function monthStart(month) {
  return `${month}-01`;
}

function monthEnd(month) {
  const d = new Date(`${month}-01T00:00:00.000Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
}

(async () => {
  const months = monthList(fromMonth, toMonth);
  if (!months.length) {
    console.error("Invalid --from / --to month values. Use YYYY-MM format.");
    process.exit(1);
  }

  console.log(`Logging in to ${baseUrl} as admin user...`);
  const login = await api("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });

  if (login.status !== 200) {
    console.error("Login failed:", login.body);
    process.exit(1);
  }

  const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  if (!cookie) {
    console.error("No session cookie from login response.");
    process.exit(1);
  }

  console.log(`Reconciling ${months.length} month(s) for branchId=${branchId}`);

  for (const month of months) {
    const result = await api(
      "/api/recalculate",
      {
        method: "POST",
        body: JSON.stringify({ branchId, month }),
      },
      cookie
    );

    if (result.status !== 200) {
      console.error(`Month ${month} failed:`, result.body);
      process.exit(1);
    }

    const { synced, cascaded, errorCount } = result.body;
    console.log(`Month ${month}: synced=${synced} cascaded=${cascaded} errors=${errorCount}`);
  }

  if (withAudit) {
    const auditFrom = monthStart(months[0]);
    const auditTo = monthEnd(months[months.length - 1]);
    const query = `/api/stock-audit?branchId=${encodeURIComponent(branchId)}&fromDate=${auditFrom}&toDate=${auditTo}&limit=1000`;
    const audit = await api(query, { method: "GET" }, cookie);

    if (audit.status === 200) {
      console.log("Audit summary:", audit.body.summary);
      const sample = Array.isArray(audit.body.mismatches) ? audit.body.mismatches.slice(0, 10) : [];
      if (sample.length) console.log("Sample mismatches:", sample);
    } else {
      console.error("Audit call failed:", audit.body);
    }
  }

  console.log("Reconciliation completed.");
})();
