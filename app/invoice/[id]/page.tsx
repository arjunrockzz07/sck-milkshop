import { prisma } from "@/lib/db";
import { notFound } from "next/navigation";
import InvoiceClient from "./InvoiceClient";

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const sale = await prisma.sale.findUnique({
    where: { id },
    include: {
      items: { include: { product: true } },
      branch: true,
      customer: true,
    },
  });

  if (!sale) notFound();

  const data = {
    id: sale.id,
    invoiceNo: sale.invoiceNo,
    createdAt: sale.createdAt.toISOString(),
    totalAmount: sale.totalAmount,
    paidAmount: sale.paidAmount,
    paymentMode: sale.paymentMode,
    isCredit: sale.isCredit,
    note: sale.note,
    branch: {
      shopName: sale.branch.shopName || sale.branch.name,
      name: sale.branch.name,
      address: sale.branch.address,
      phone: sale.branch.phone,
      email: sale.branch.email,
      logo: sale.branch.logo,
    },
    customer: sale.customer ? { name: sale.customer.name, phone: sale.customer.phone, address: sale.customer.address } : null,
    items: sale.items.map(i => ({
      productName: i.product.name,
      unit: i.product.unit,
      quantity: i.quantity,
      price: i.price,
      total: i.total,
    })),
  };

  return <InvoiceClient sale={data} />;
}
