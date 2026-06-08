"use client";
import { useRef } from "react";
import html2canvas from "html2canvas-pro";

type Props = {
  data: {
    customer: { name: string; phone: string | null; dailyItem: string; dailyQty: number; dailyPrice: number };
    branch: { shopName: string; name: string; address: string; phone: string; email: string; logo: string | null };
    month: string;
    monthLabel: string;
    daysInMonth: number;
    deliveryMap: Record<number, { delivered: boolean; qty: number; price: number }>;
    openingBalance: number;
    totalDelivered: number;
    totalAmount: number;
    payments: { date: string; amount: number; mode: string; note: string | null }[];
    totalPaid: number;
    closingBalance: number;
  };
};

export default function CustomerInvoiceClient({ data }: Props) {
  const { customer, branch, monthLabel, daysInMonth, deliveryMap, openingBalance, totalDelivered, totalAmount, payments, totalPaid, closingBalance } = data;
  const fmt = (n: number) => "₹ " + Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const invoiceRef = useRef<HTMLDivElement>(null);

  const handleWhatsApp = async () => {
    if (!invoiceRef.current) return;
    try {
      const canvas = await html2canvas(invoiceRef.current, { scale: 2, useCORS: true, backgroundColor: "#fff" });
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        const file = new File([blob], `statement-${customer.name.replace(/\s+/g, "-")}-${data.month}.png`, { type: "image/png" });
        const phone = customer.phone?.replace(/\D/g, "");
        const isMobile = /Android|iPhone|iPad/i.test(navigator.userAgent);

        // Try native share (works on mobile)
        if (isMobile && navigator.share && navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: `Delivery Statement - ${customer.name}`, text: `${monthLabel} statement from ${branch.shopName}` });
        } else {
          // Desktop: download image + open WhatsApp Web
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url; a.download = file.name; a.click();
          URL.revokeObjectURL(url);
          const msg = `📄 Delivery Statement - ${customer.name} - ${monthLabel}\nBalance: ${closingBalance > 0 ? fmt(closingBalance) + " due" : "Settled ✅"}\n\n📎 Please attach the downloaded image`;
          const waUrl = phone
            ? `https://web.whatsapp.com/send?phone=91${phone}&text=${encodeURIComponent(msg)}`
            : `https://web.whatsapp.com/`;
          setTimeout(() => window.open(waUrl, "_blank"), 500);
        }
      }, "image/png");
    } catch { /* fallback to text */ }
  };

  const handleDownload = async () => {
    if (!invoiceRef.current) return;
    const canvas = await html2canvas(invoiceRef.current, { scale: 2, useCORS: true, backgroundColor: "#fff" });
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url; a.download = `statement-${customer.name.replace(/\s+/g, "-")}-${data.month}.png`; a.click();
  };

  return (
    <>
      <style jsx global>{`
        @media print { .no-print { display: none !important; } body { background: #fff; } .invoice-page { margin: 0; box-shadow: none; padding: 20px; } }
      `}</style>

      <div className="min-h-screen bg-gray-200">
        <div className="no-print bg-gray-800 sticky top-0 z-50 px-4 py-2 flex gap-2 items-center">
          <button onClick={() => window.print()} className="px-4 py-1.5 bg-green-600 text-white rounded-md text-xs font-semibold">🖨️ Print / PDF</button>
          <button onClick={handleDownload} className="px-4 py-1.5 bg-blue-600 text-white rounded-md text-xs font-semibold">📥 Download Image</button>
          <button onClick={handleWhatsApp} className="px-4 py-1.5 bg-green-500 text-white rounded-md text-xs font-semibold">📱 WhatsApp</button>
          <button onClick={() => window.close()} className="px-4 py-1.5 bg-gray-600 text-white rounded-md text-xs font-semibold">✕ Close</button>
        </div>

        <div ref={invoiceRef} className="invoice-page max-w-[700px] mx-auto my-5 bg-white p-8 shadow-lg" style={{ fontFamily: "'Segoe UI', Arial, sans-serif", fontSize: "13px", color: "#000" }}>
          <h1 className="text-center text-lg font-bold mb-4 tracking-wide">Delivery Statement</h1>

          {/* Shop Header */}
          <table className="w-full border-collapse" style={{ border: "1.5px solid #000" }}>
            <tbody>
              <tr>
                <td colSpan={2} style={{ padding: 0, border: "1px solid #000" }}>
                  <div className="flex items-center gap-3 p-3">
                    <div className="w-14 h-14 rounded-lg border border-gray-300 flex items-center justify-center text-3xl">
                      {branch.logo ? <img src={branch.logo} alt="" className="w-full h-full object-cover rounded-lg" /> : "🐄"}
                    </div>
                    <div>
                      <h2 className="text-lg font-extrabold">{branch.shopName}</h2>
                      <p className="text-xs text-gray-600">{branch.address}</p>
                      <p className="text-xs text-gray-600"><strong>Phone:</strong> {branch.phone}{branch.email && <>&nbsp;&nbsp;<strong>Email:</strong> {branch.email}</>}</p>
                    </div>
                  </div>
                </td>
              </tr>
              <tr>
                <td style={{ width: "50%", border: "1px solid #000", padding: "6px 8px" }}>
                  <strong>Customer:</strong><br />
                  {customer.name}{customer.phone && <><br />Ph: {customer.phone}</>}
                </td>
                <td style={{ border: "1px solid #000", padding: "6px 8px" }}>
                  <strong>Period:</strong> {monthLabel}<br />
                  <strong>Item:</strong> {customer.dailyItem}<br />
                  <strong>Rate:</strong> {customer.dailyQty} × ₹{customer.dailyPrice}/day
                </td>
              </tr>
            </tbody>
          </table>

          {/* Delivery Calendar */}
          <table className="w-full border-collapse" style={{ border: "1.5px solid #000", marginTop: "-1px" }}>
            <thead>
              <tr style={{ background: "#f3f4f6" }}>
                <th style={{ border: "1px solid #000", padding: "4px", fontSize: "11px" }} colSpan={7}>Delivery Calendar</th>
              </tr>
              <tr style={{ background: "#f9fafb" }}>
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => (
                  <th key={d} style={{ border: "1px solid #000", padding: "3px", fontSize: "10px", width: "14.28%" }}>{d}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(() => {
                const [yr, mo] = data.month.split("-").map(Number);
                const firstDay = new Date(yr, mo - 1, 1).getDay();
                const cells: React.ReactNode[] = [];
                for (let i = 0; i < firstDay; i++) cells.push(<td key={`e${i}`} style={{ border: "1px solid #eee", padding: "4px" }}></td>);
                for (let d = 1; d <= daysInMonth; d++) {
                  const del = deliveryMap[d];
                  const bg = del?.delivered ? "#dcfce7" : del && !del.delivered ? "#fee2e2" : "#fff";
                  const sym = del?.delivered ? "✓" : del && !del.delivered ? "✕" : "";
                  const dd = String(d).padStart(2, "0");
                  const mm = String(mo).padStart(2, "0");
                  cells.push(
                    <td key={d} style={{ border: "1px solid #ddd", padding: "2px 4px", textAlign: "center", background: bg, fontSize: "11px" }}>
                      <div style={{ fontWeight: 600 }}>{dd}-{mm}</div>
                      <div style={{ fontSize: "10px", color: del?.delivered ? "#16a34a" : "#ef4444" }}>{sym}</div>
                    </td>
                  );
                }
                const rows: React.ReactNode[] = [];
                for (let i = 0; i < cells.length; i += 7) {
                  const row = cells.slice(i, i + 7);
                  while (row.length < 7) row.push(<td key={`p${row.length}`} style={{ border: "1px solid #eee", padding: "4px" }}></td>);
                  rows.push(<tr key={i}>{row}</tr>);
                }
                return rows;
              })()}
            </tbody>
          </table>

          {/* Summary */}
          <table className="w-full border-collapse" style={{ border: "1.5px solid #000", marginTop: "-1px" }}>
            <tbody>
              <tr>
                <td style={{ border: "1px solid #000", padding: "6px 8px", width: "50%" }}>Opening Balance</td>
                <td style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "right" }}>{openingBalance > 0 ? fmt(openingBalance) : openingBalance < 0 ? `-${fmt(openingBalance)} (advance)` : "₹ 0.00"}</td>
              </tr>
              <tr>
                <td style={{ border: "1px solid #000", padding: "6px 8px" }}>Deliveries ({totalDelivered} days × ₹{customer.dailyPrice})</td>
                <td style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "right" }}>{fmt(totalAmount)}</td>
              </tr>
              {payments.length > 0 && payments.map((p, i) => (
                <tr key={i}>
                  <td style={{ border: "1px solid #000", padding: "6px 8px", color: "#16a34a" }}>
                    Payment — {new Date(p.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })} ({p.mode}){p.note && ` · ${p.note}`}
                  </td>
                  <td style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "right", color: "#16a34a" }}>-{fmt(p.amount)}</td>
                </tr>
              ))}
              {totalPaid > 0 && (
                <tr>
                  <td style={{ border: "1px solid #000", padding: "6px 8px" }}>Total Paid</td>
                  <td style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "right", color: "#16a34a" }}>-{fmt(totalPaid)}</td>
                </tr>
              )}
              <tr style={{ background: "#f0f0f0", fontWeight: 800, fontSize: "14px" }}>
                <td style={{ border: "1px solid #000", padding: "8px" }}>
                  {closingBalance > 0 ? "Balance Due" : closingBalance < 0 ? "Advance Remaining" : "Settled ✅"}
                </td>
                <td style={{ border: "1px solid #000", padding: "8px", textAlign: "right", color: closingBalance > 0 ? "red" : "#16a34a" }}>
                  {fmt(closingBalance)}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Signatures */}
          <div className="flex justify-between mt-5">
            <div className="w-[45%]">
              <div style={{ borderTop: "1px solid #000", marginTop: "40px", paddingTop: "4px", fontSize: "11px", textAlign: "center", color: "#666" }}>Customer Signature</div>
            </div>
            <div className="w-[45%]">
              <div style={{ textAlign: "center", marginTop: "20px", fontSize: "11px" }}><strong>For {branch.shopName}:</strong></div>
              <div style={{ borderTop: "1px solid #000", marginTop: "20px", paddingTop: "4px", fontSize: "11px", textAlign: "center", color: "#666" }}>Authorized Signatory</div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
