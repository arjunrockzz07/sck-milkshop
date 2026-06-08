"use client";

type Statement = {
  customer: { name: string; phone: string | null; dailyItem: string; dailyQty: number; dailyPrice: number };
  openingBalance: number;
  totalDelivered: number;
  totalAmount: number;
  totalPaid: number;
  closingBalance: number;
  deliveryMap: Record<number, boolean>;
};

type Props = {
  branch: { shopName: string; name: string; address: string; phone: string; email: string };
  month: string;
  monthLabel: string;
  daysInMonth: number;
  statements: Statement[];
};

export default function AllStatementsClient({ branch, month, monthLabel, daysInMonth, statements }: Props) {
  const fmt = (n: number) => "₹" + Math.abs(n).toLocaleString("en-IN");

  return (
    <>
      <style jsx global>{`
        @media print { .no-print { display: none !important; } body { background: #fff; } .statement-card { break-inside: avoid; page-break-inside: avoid; } }
      `}</style>

      <div className="min-h-screen bg-gray-200">
        <div className="no-print bg-gray-800 sticky top-0 z-50 px-4 py-2 flex gap-2 items-center">
          <button onClick={() => window.print()} className="px-4 py-1.5 bg-green-600 text-white rounded-md text-xs font-semibold">🖨️ Print All</button>
          <button onClick={() => window.close()} className="px-4 py-1.5 bg-gray-600 text-white rounded-md text-xs font-semibold">✕ Close</button>
          <span className="text-white text-xs ml-2">{statements.length} customers · {monthLabel}</span>
        </div>

        <div className="max-w-[700px] mx-auto my-5 space-y-6">
          {statements.map((s, idx) => (
            <div key={idx} className="statement-card bg-white p-6 shadow-lg" style={{ fontFamily: "'Segoe UI', Arial, sans-serif", fontSize: "12px", color: "#000" }}>
              {/* Header */}
              <div className="flex justify-between items-start border-b pb-2 mb-3">
                <div>
                  <h2 className="text-sm font-extrabold">{branch.shopName}</h2>
                  <p className="text-[10px] text-gray-500">{branch.name} · {branch.phone}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-gray-500">Delivery Statement</p>
                  <p className="text-xs font-bold">{monthLabel}</p>
                </div>
              </div>

              {/* Customer Info */}
              <div className="flex justify-between mb-2">
                <div>
                  <p className="font-bold text-sm">{s.customer.name}</p>
                  <p className="text-[10px] text-gray-500">{s.customer.phone || ""} · {s.customer.dailyItem} {s.customer.dailyQty}×₹{s.customer.dailyPrice}/day</p>
                </div>
              </div>

              {/* Mini Calendar */}
              <div className="flex flex-wrap gap-[2px] mb-2">
                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => {
                  const del = s.deliveryMap[day];
                  const dd = String(day).padStart(2, "0");
                  const mm = month.split("-")[1];
                  return (
                    <div key={day} className={`w-8 h-5 rounded text-[7px] flex items-center justify-center font-bold ${del === true ? "bg-green-500 text-white" : del === false ? "bg-red-100 text-red-500" : "bg-gray-100 text-gray-300"}`}>
                      {dd}-{mm}
                    </div>
                  );
                })}
              </div>

              {/* Summary Row */}
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="border px-2 py-1 text-left">Opening</th>
                    <th className="border px-2 py-1 text-left">Deliveries</th>
                    <th className="border px-2 py-1 text-left">Amount</th>
                    <th className="border px-2 py-1 text-left">Paid</th>
                    <th className="border px-2 py-1 text-left font-bold">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border px-2 py-1">{s.openingBalance > 0 ? fmt(s.openingBalance) : s.openingBalance < 0 ? `-${fmt(s.openingBalance)}` : "₹0"}</td>
                    <td className="border px-2 py-1">{s.totalDelivered} days</td>
                    <td className="border px-2 py-1">{fmt(s.totalAmount)}</td>
                    <td className="border px-2 py-1 text-green-600">{s.totalPaid > 0 ? fmt(s.totalPaid) : "—"}</td>
                    <td className="border px-2 py-1 font-bold" style={{ color: s.closingBalance > 0 ? "red" : "#16a34a" }}>
                      {s.closingBalance > 0 ? fmt(s.closingBalance) + " due" : s.closingBalance < 0 ? fmt(s.closingBalance) + " adv" : "Settled ✅"}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
