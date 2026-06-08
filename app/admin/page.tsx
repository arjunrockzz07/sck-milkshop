import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import AdminDashboard from "./AdminDashboard";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const currentUser = await getCurrentUser();
  if (!currentUser) redirect("/admin/login");

  const isAdmin = currentUser.role === "admin";

  const branches = isAdmin
    ? await prisma.branch.findMany({ orderBy: { isMain: "desc" } })
    : currentUser.branchId
      ? await prisma.branch.findMany({ where: { id: currentUser.branchId } })
      : [];

  if (!isAdmin && branches.length === 0) redirect("/admin/login");

  const branchIds = branches.map((b) => b.id);

  const products = await prisma.product.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, unit: true, price: true, costPrice: true, category: true, image: true } });
  const stocks = await prisma.stock.findMany({
    where: { branchId: { in: branchIds } },
    include: { product: true, branch: true },
  });
  const customers = await prisma.customer.findMany({ where: { branchId: { in: branchIds } }, orderBy: { name: "asc" } });
  const suppliers = await prisma.supplier.findMany({ where: { OR: [{ branchId: { in: branchIds } }, { branchId: null }] }, orderBy: { name: "asc" } });

  const recentLogs = await prisma.stockLog.findMany({
    where: { branchId: { in: branchIds } },
    include: { product: true, branch: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  const totalReceivables = customers.reduce((s, c) => s + c.balance, 0);

  const users = isAdmin
    ? await prisma.admin.findMany({ include: { branch: true }, orderBy: { username: "asc" } })
    : [];

  const j = (d: unknown) => JSON.parse(JSON.stringify(d));

  return (
    <AdminDashboard
      branches={j(branches)}
      products={j(products)}
      stocks={j(stocks)}
      customers={j(customers)}
      suppliers={j(suppliers)}
      recentLogs={j(recentLogs)}
      lowStockCount={stocks.filter((s) => s.quantity <= s.minAlert).length}
      todayRevenue={0}
      totalReceivables={totalReceivables}
      monthlyExpenses={0}
      currentUser={j({ id: currentUser.id, username: currentUser.username, name: currentUser.name, role: currentUser.role, branchId: currentUser.branchId })}
      users={j(users.map(({ password, ...u }) => u))}
    />
  );
}
