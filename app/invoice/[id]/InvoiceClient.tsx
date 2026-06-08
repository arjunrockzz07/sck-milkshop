"use client";

import { useRef } from "react";
import html2canvas from "html2canvas-pro";

type SaleData = {
  id: string;
  invoiceNo: string;
  createdAt: string;
  totalAmount: number;
  paidAmount: number;
  paymentMode: string;
  isCredit: boolean;
  note: string | null;
  branch: { shopName: string; name: string; address: string; phone: string; email: string; logo: string | null };
  customer: { name: string; phone: string | null; address: string | null } | null;
  items: { productName: string; unit: string; quantity: number; price: number; total: number }[];
};

export default function InvoiceClient({ sale }: { sale: SaleData }) {
  const fmt = (n: number) => "₹ " + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const date = new Date(sale.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" });
  const balance = sale.totalAmount - sale.paidAmount;
  const invoiceRef = useRef<HTMLDivElement>(null);

  const handleWhatsApp = async () => {
    if (!invoiceRef.current) return;
    try {
      const canvas = await html2canvas(invoiceRef.current, { scale: 2, useCORS: true, backgroundColor: "#fff" });
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        const file = new File([blob], `invoice-${sale.invoiceNo}.png`, { type: "image/png" });
        const phone = sale.customer?.phone?.replace(/\D/g, "");
        const isMobile = /Android|iPhone|iPad/i.test(navigator.userAgent);

        if (isMobile && navigator.share && navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: `Invoice ${sale.invoiceNo}`, text: `Invoice from ${sale.branch.shopName}` });
        } else {
          // Desktop: download image + open WhatsApp Web
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url; a.download = file.name; a.click();
          URL.revokeObjectURL(url);
          const msg = `📄 Invoice #${sale.invoiceNo} - ${fmt(sale.totalAmount)}\n${sale.branch.shopName}\n\n📎 Please attach the downloaded image`;
          const waUrl = phone
            ? `https://web.whatsapp.com/send?phone=91${phone}&text=${encodeURIComponent(msg)}`
            : `https://web.whatsapp.com/`;
          setTimeout(() => window.open(waUrl, "_blank"), 500);
        }
      }, "image/png");
    } catch { /* fallback */ }
  };

  const handleDownload = async () => {
    if (!invoiceRef.current) return;
    const canvas = await html2canvas(invoiceRef.current, { scale: 2, useCORS: true, backgroundColor: "#fff" });
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url; a.download = `invoice-${sale.invoiceNo}.png`; a.click();
  };

  return (
    <>
      <style jsx global>{`
        @media print {
          .no-print { display: none !important; }
          body { background: #fff; }
          .invoice-page { margin: 0; box-shadow: none; padding: 20px; }
        }
      `}</style>

      <div className="min-h-screen bg-gray-200">
        {/* Toolbar */}
        <div className="no-print bg-gray-800 sticky top-0 z-50 px-4 py-2 flex gap-2 items-center flex-wrap">
          <button onClick={() => window.print()} className="px-4 py-1.5 bg-green-600 text-white rounded-md text-xs font-semibold">
            🖨️ Print / PDF
          </button>
          <button onClick={handleDownload} className="px-4 py-1.5 bg-blue-600 text-white rounded-md text-xs font-semibold">
            📥 Download Image
          </button>
          <button onClick={handleWhatsApp} className="px-4 py-1.5 bg-green-500 text-white rounded-md text-xs font-semibold">
            📱 WhatsApp
          </button>
          <button onClick={() => window.close()} className="px-4 py-1.5 bg-gray-600 text-white rounded-md text-xs font-semibold">
            ✕ Close
          </button>
        </div>

        {/* Invoice */}
        <div ref={invoiceRef} className="invoice-page max-w-[700px] mx-auto my-5 bg-white p-8 shadow-lg" style={{ fontFamily: "'Segoe UI', Arial, sans-serif", fontSize: "13px", color: "#000" }}>
          <h1 className="text-center text-lg font-bold mb-4 tracking-wide">Tax Invoice</h1>

          {/* Shop Header */}
          <table className="w-full border-collapse" style={{ border: "1.5px solid #000" }}>
            <tbody>
              <tr>
                <td colSpan={2} style={{ padding: 0, border: "1px solid #000" }}>
                  <div className="flex items-center gap-3 p-3">
                    <div className="w-14 h-14 rounded-lg border border-gray-300 flex items-center justify-center text-3xl">
                      {sale.branch.logo ? <img src={sale.branch.logo} alt="" className="w-full h-full object-cover rounded-lg" /> : "🐄"}
                    </div>
                    <div>
                      <h2 className="text-lg font-extrabold">{sale.branch.shopName}</h2>
                      <p className="text-xs text-gray-600 leading-relaxed">{sale.branch.address}</p>
                      <p className="text-xs text-gray-600">
                        <strong>Phone:</strong> {sale.branch.phone}
                        {sale.branch.email && <>&nbsp;&nbsp;<strong>Email:</strong> {sale.branch.email}</>}
                      </p>
                    </div>
                  </div>
                </td>
              </tr>
              <tr>
                <td style={{ width: "50%", border: "1px solid #000", padding: "6px 8px" }}><strong>Bill To:</strong></td>
                <td style={{ border: "1px solid #000", padding: "6px 8px" }}><strong>Invoice Details:</strong></td>
              </tr>
              <tr>
                <td style={{ border: "1px solid #000", padding: "6px 8px" }}>
                  {sale.customer ? (
                    <>{sale.customer.name}{sale.customer.phone && <><br />Ph: {sale.customer.phone}</>}{sale.customer.address && <><br />{sale.customer.address}</>}</>
                  ) : "Walk-in Customer"}
                </td>
                <td style={{ border: "1px solid #000", padding: "6px 8px" }}>
                  No: <strong>#{sale.invoiceNo}</strong><br />
                  Date: <strong>{date}</strong><br />
                  Branch: <strong>{sale.branch.name}</strong>
                </td>
              </tr>
            </tbody>
          </table>

          {/* Items Table */}
          <table className="w-full border-collapse" style={{ border: "1.5px solid #000", marginTop: "-1px" }}>
            <thead>
              <tr style={{ background: "#f3f4f6" }}>
                <th style={{ border: "1px solid #000", padding: "6px 8px", width: "30px", fontSize: "11px" }}>#</th>
                <th style={{ border: "1px solid #000", padding: "6px 8px", fontSize: "11px", textAlign: "left" }}>Item Name</th>
                <th style={{ border: "1px solid #000", padding: "6px 8px", width: "70px", fontSize: "11px", textAlign: "center" }}>Qty</th>
                <th style={{ border: "1px solid #000", padding: "6px 8px", width: "90px", fontSize: "11px", textAlign: "right" }}>Price (₹)</th>
                <th style={{ border: "1px solid #000", padding: "6px 8px", width: "100px", fontSize: "11px", textAlign: "right" }}>Amount (₹)</th>
              </tr>
            </thead>
            <tbody>
              {sale.items.map((item, i) => (
                <tr key={i}>
                  <td style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "center" }}>{i + 1}</td>
                  <td style={{ border: "1px solid #000", padding: "6px 8px" }}>{item.productName.toUpperCase()}</td>
                  <td style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "center" }}>{item.quantity} {item.unit}</td>
                  <td style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "right" }}>{fmt(item.price)}</td>
                  <td style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "right", fontWeight: 700 }}>{fmt(item.total)}</td>
                </tr>
              ))}
              <tr style={{ background: "#f9fafb", fontWeight: 700 }}>
                <td style={{ border: "1px solid #000", padding: "6px 8px" }}></td>
                <td style={{ border: "1px solid #000", padding: "6px 8px" }}>Total</td>
                <td style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "center" }}>{sale.items.length}</td>
                <td style={{ border: "1px solid #000", padding: "6px 8px" }}></td>
                <td style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "right" }}>{fmt(sale.totalAmount)}</td>
              </tr>
            </tbody>
          </table>

          {/* Totals */}
          <table className="w-full border-collapse" style={{ border: "1.5px solid #000", marginTop: "-1px" }}>
            <tbody>
              <tr>
                <td style={{ width: "50%", border: "1px solid #000", padding: "6px 8px", verticalAlign: "top" }} rowSpan={4}>
                  <strong>Payment:</strong> {sale.paymentMode === "credit" ? "Credit" : sale.paymentMode === "upi" ? "UPI" : "Cash"}
                  &nbsp;|&nbsp;
                  <strong>Status:</strong> {balance <= 0 ? "Paid ✅" : "Pending ⏳"}
                  {sale.note && <><br /><strong>Note:</strong> {sale.note}</>}
                </td>
                <td style={{ border: "1px solid #000", padding: "6px 8px" }}>Sub Total</td>
                <td style={{ border: "1px solid #000", padding: "6px 8px", width: "120px", textAlign: "right" }}>{fmt(sale.totalAmount)}</td>
              </tr>
              <tr style={{ background: "#f0f0f0", fontWeight: 800, fontSize: "13px" }}>
                <td style={{ border: "1px solid #000", padding: "6px 8px" }}>Total</td>
                <td style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "right" }}>{fmt(sale.totalAmount)}</td>
              </tr>
              <tr>
                <td style={{ border: "1px solid #000", padding: "6px 8px" }}>Received</td>
                <td style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "right" }}>{fmt(sale.paidAmount)}</td>
              </tr>
              <tr>
                <td style={{ border: "1px solid #000", padding: "6px 8px" }}>Balance</td>
                <td style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "right", fontWeight: 700, color: balance > 0 ? "red" : undefined }}>{fmt(balance)}</td>
              </tr>
            </tbody>
          </table>

          {/* Signatures */}
          <div className="flex justify-between mt-5">
            <div className="w-[45%]">
              <div style={{ borderTop: "1px solid #000", marginTop: "40px", paddingTop: "4px", fontSize: "11px", textAlign: "center", color: "#666" }}>Customer Signature</div>
            </div>
            <div className="w-[45%]">
              <div style={{ textAlign: "center", marginTop: "20px", fontSize: "11px" }}><strong>For {sale.branch.shopName}:</strong></div>
              <div style={{ borderTop: "1px solid #000", marginTop: "20px", paddingTop: "4px", fontSize: "11px", textAlign: "center", color: "#666" }}>Authorized Signatory</div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
