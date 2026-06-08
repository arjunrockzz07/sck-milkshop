import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "react-hot-toast";

export const metadata: Metadata = {
  title: "Sri Chennakesava Milk Center | Pure Buffalo Milk, Ghee & Sweets",
  description:
    "Pure Buffalo Milk, Ghee, Curd and Junnu. No Preservatives, No Chemicals. Serving Hyderabad from Vasanth Nagar & Meerpet.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <Toaster position="top-right" />
        {children}
      </body>
    </html>
  );
}
