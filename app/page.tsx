"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import {
  FaPhone,
  FaMapMarkerAlt,
  FaLeaf,
  FaStar,
  FaTruck,
  FaWhatsapp,
  FaArrowUp,
  FaBars,
  FaTimes,
} from "react-icons/fa";
import { GiMilkCarton, GiCow } from "react-icons/gi";

type Product = { id: string; name: string; unit: string; price: number; category: string; image: string | null };

const defaultImages: Record<string, string> = {
  milk: "/Milk.png",
  ghee: "/Ghee.jpg",
  sweets: "/Kalakand.png",
  snacks: "/Snacks.png",
  pickles: "/Snacks.png",
};

const branches = [
  {
    name: "Vasanth Nagar (Main Branch)",
    address: "Road No 15/4, Vasanth Nagar Main Rd, near Village Vanta, Hyderabad, Telangana 500085",
    phone: "6304216710",
    mapUrl: "https://maps.google.com/?q=Sri+Chennakesava+Milk+Center+Vasanth+Nagar+Hyderabad",
    isMain: true,
  },
  {
    name: "Meerpet (New Branch)",
    address: "Janapriya Mahanagar Apartments, 2nd Block, Lenin Nagar, Meerpet, Hyderabad, Telangana 500097",
    phone: "6281860714",
    mapUrl: "https://maps.google.com/?q=Janapriya+Mahanagar+Meerpet+Hyderabad",
    isMain: false,
  },
];

export default function HomePage() {
  const [activeCategory, setActiveCategory] = useState("all");
  const [showScroll, setShowScroll] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showPhonePopup, setShowPhonePopup] = useState(false);
  const [showWaPopup, setShowWaPopup] = useState(false);

  useEffect(() => {
    fetch("/api/products").then(r => r.json()).then(setProducts).catch(() => {});
  }, []);

  useEffect(() => {
    const handleScroll = () => setShowScroll(window.scrollY > 300);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Close mobile menu on scroll
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const close = () => setMobileMenuOpen(false);
    window.addEventListener("scroll", close);
    return () => window.removeEventListener("scroll", close);
  }, [mobileMenuOpen]);

  // Close popups on outside click
  useEffect(() => {
    if (!showPhonePopup && !showWaPopup) return;
    const close = () => { setShowPhonePopup(false); setShowWaPopup(false); };
    const timer = setTimeout(() => document.addEventListener("click", close), 100);
    return () => { clearTimeout(timer); document.removeEventListener("click", close); };
  }, [showPhonePopup, showWaPopup]);

  const categories = ["all", ...Array.from(new Set(products.map(p => p.category)))];
  const categoryOrder: Record<string, number> = { milk: 0, ghee: 1, snacks: 2, sweets: 3, pickles: 4 };
  categories.sort((a, b) => { if (a === "all") return -1; if (b === "all") return 1; return (categoryOrder[a] ?? 99) - (categoryOrder[b] ?? 99); });

  const filtered =
    activeCategory === "all" ? products : products.filter((p) => p.category === activeCategory);

  const handleNavClick = () => setMobileMenuOpen(false);

  return (
    <div className="min-h-screen bg-white">

      {/* Navbar */}
      <nav className="fixed top-0 w-full z-50 glass shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-brand-blue rounded-full flex items-center justify-center flex-shrink-0">
              <GiCow className="text-white text-lg sm:text-xl" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-brand-blue leading-tight">Sri Chennakesava</h1>
              <p className="text-[10px] sm:text-xs text-gray-500">Milk Center</p>
            </div>
          </div>
          <div className="hidden md:flex items-center gap-6 text-sm font-medium text-gray-600">
            <a href="#products" className="hover:text-brand-blue transition">Products</a>
            <a href="#branches" className="hover:text-brand-blue transition">Branches</a>
            <a href="#contact" className="hover:text-brand-blue transition">Contact</a>
            <a href="/admin" className="hover:text-brand-blue transition">Admin</a>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                const isMobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
                if (isMobile) { window.location.href = "tel:6304216710"; }
                else { setShowPhonePopup(!showPhonePopup); }
              }}
              className="bg-brand-blue text-white px-3 py-2 sm:px-4 rounded-full text-xs sm:text-sm font-medium hover:bg-brand-dark transition flex items-center gap-1.5 relative"
            >
              <FaPhone className="text-[10px] sm:text-xs" /> <span className="hidden sm:inline">Call Now</span><span className="sm:hidden">Call</span>
              {showPhonePopup && (
                <div className="absolute top-full right-0 mt-2 bg-white text-gray-800 rounded-xl shadow-2xl border p-4 min-w-[220px] z-50" onClick={(e) => e.stopPropagation()}>
                  <p className="text-xs text-gray-400 mb-2 font-semibold">📞 Call us</p>
                  {branches.map((b, i) => (
                    <a key={i} href={`tel:${b.phone}`} className="flex items-center justify-between py-2 border-b last:border-0 hover:text-brand-blue transition">
                      <span className="text-xs font-medium">{b.name.split("(")[0].trim()}</span>
                      <span className="text-sm font-bold">+91 {b.phone.replace(/(\d{5})(\d{5})/, "$1 $2")}</span>
                    </a>
                  ))}
                </div>
              )}
            </button>
            {/* Mobile hamburger */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden w-10 h-10 flex items-center justify-center text-brand-blue text-xl"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <FaTimes /> : <FaBars />}
            </button>
          </div>
        </div>

        {/* Mobile dropdown menu */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-t shadow-lg animate-fade-in-up">
            <div className="px-4 py-3 flex flex-col gap-1">
              <a href="#products" onClick={handleNavClick} className="py-3 px-4 text-sm font-medium text-gray-700 hover:bg-brand-light rounded-xl transition">🛒 Products</a>
              <a href="#branches" onClick={handleNavClick} className="py-3 px-4 text-sm font-medium text-gray-700 hover:bg-brand-light rounded-xl transition">📍 Branches</a>
              <a href="#contact" onClick={handleNavClick} className="py-3 px-4 text-sm font-medium text-gray-700 hover:bg-brand-light rounded-xl transition">📞 Contact</a>
              <a href="/admin" onClick={handleNavClick} className="py-3 px-4 text-sm font-medium text-gray-700 hover:bg-brand-light rounded-xl transition">⚙️ Admin</a>
            </div>
          </div>
        )}
      </nav>

      {/* Hero */}
      <section className="relative pt-24 sm:pt-28 pb-12 sm:pb-16 flex items-center justify-center">
        <div className="absolute inset-0 bg-gradient-to-br from-[#0b2031] via-brand-dark to-brand-blue" />
        
        <div className="relative z-10 w-full max-w-4xl mx-auto px-4 text-center flex flex-col items-center">
          
          <div className="inline-flex items-center gap-2 bg-white/5 border border-white/10 text-brand-gold px-3 sm:px-4 py-1.5 rounded-full text-[10px] sm:text-xs font-medium tracking-wide mb-6 sm:mb-8 backdrop-blur-sm opacity-0 animate-fade-in-up">
            <FaLeaf className="text-brand-gold" /> 100% PURE & NATURAL
          </div>
          
          <h1 className="font-greek text-3xl sm:text-4xl md:text-6xl font-bold text-white leading-tight mb-2 tracking-wide opacity-0 animate-fade-in-up [animation-delay:200ms]">
            Sri Chennakesava{" "}
            <span className="text-brand-gold">Milk Center</span>
          </h1>
          
          <div className="flex items-center justify-center gap-2 sm:gap-4 mb-4 sm:mb-5 opacity-0 animate-fade-in-up [animation-delay:400ms]">
            <span className="h-[1px] w-8 sm:w-12 bg-brand-gold/50"></span>
            <h2 className="font-greek text-xs sm:text-base md:text-lg text-blue-200/80 tracking-[0.15em] sm:tracking-[0.2em] font-medium uppercase">
              Pure Buffalo Milk & Ghee
            </h2>
            <span className="h-[1px] w-8 sm:w-12 bg-brand-gold/50"></span>
          </div>
          
          <p className="text-blue-200/60 text-xs sm:text-sm md:text-base mb-6 sm:mb-8 max-w-md mx-auto font-light leading-relaxed opacity-0 animate-fade-in-up [animation-delay:600ms]">
            No Preservatives. No Chemicals. Fresh dairy products delivered directly from our farms to your home in Hyderabad.
          </p>
          
          <div className="flex flex-wrap justify-center gap-3 sm:gap-4 opacity-0 animate-fade-in-up [animation-delay:800ms]">
            <a
              href="#products"
              className="bg-brand-gold text-brand-dark px-6 sm:px-8 py-2.5 sm:py-3 rounded-full text-sm font-semibold tracking-wide hover:bg-yellow-400 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300"
            >
              View Products
            </a>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-8 sm:py-12 bg-white">
        <div className="max-w-7xl mx-auto px-4 grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-6">
          {[
            { icon: <GiCow className="text-2xl sm:text-3xl" />, title: "Farm Fresh", desc: "Direct from farms" },
            { icon: <FaLeaf className="text-2xl sm:text-3xl" />, title: "No Chemicals", desc: "100% natural" },
            { icon: <FaTruck className="text-2xl sm:text-3xl" />, title: "Daily Supply", desc: "Fresh every day" },
            { icon: <FaStar className="text-2xl sm:text-3xl" />, title: "2 Branches", desc: "Across Hyderabad" },
          ].map((f, i) => (
            <div key={i} className="text-center p-4 sm:p-6 rounded-2xl bg-brand-light hover:shadow-lg transition group">
              <div className="text-brand-blue group-hover:text-brand-gold transition mb-2 sm:mb-3 flex justify-center">
                {f.icon}
              </div>
              <h3 className="font-semibold text-gray-800 text-xs sm:text-sm">{f.title}</h3>
              <p className="text-[10px] sm:text-xs text-gray-500 mt-1">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Products */}
      <section id="products" className="py-10 sm:py-16 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4">
          <div className="text-center mb-8 sm:mb-12">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-brand-blue">Our Products</h2>
            <p className="text-gray-500 mt-1 sm:mt-2 text-sm">Fresh dairy products at best prices</p>
          </div>
          {/* Scrollable category pills on mobile */}
          <div className="flex gap-2 mb-8 sm:mb-10 overflow-x-auto pb-2 sm:flex-wrap sm:justify-center scrollbar-hide -mx-4 px-4 sm:mx-0 sm:px-0">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-4 sm:px-5 py-2 rounded-full text-sm font-medium capitalize transition whitespace-nowrap flex-shrink-0 ${
                  activeCategory === cat
                    ? "bg-brand-blue text-white shadow-lg shadow-brand-blue/30"
                    : "bg-white text-gray-600 hover:bg-brand-light border"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          {/* 2-column grid on mobile for compact product cards */}
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
            {filtered.map((p) => {
              const img = p.image || defaultImages[p.category] || "/Snacks.png";
              return (
              <div
                key={p.id}
                className="bg-white rounded-xl sm:rounded-2xl shadow-sm hover:shadow-xl transition group border border-gray-100 relative overflow-hidden"
              >
                <div className="h-32 sm:h-48 bg-brand-light overflow-hidden relative">
                  <img
                    src={img}
                    alt={p.name}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-110 transition duration-500"
                  />
                </div>
                <div className="p-3 sm:p-5">
                  <h3 className="font-bold text-gray-800 text-sm sm:text-lg leading-tight">{p.name}</h3>
                  <p className="text-gray-400 text-[10px] sm:text-sm mt-0.5 sm:mt-1">Per {p.unit}</p>
                  <div className="mt-2 sm:mt-3 flex items-end gap-0.5 sm:gap-1">
                    <span className="text-xl sm:text-3xl font-extrabold text-brand-blue">₹{p.price}</span>
                    <span className="text-gray-400 text-[10px] sm:text-sm mb-0.5 sm:mb-1">/{p.unit}</span>
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Branches */}
      <section id="branches" className="py-10 sm:py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4">
          <div className="text-center mb-8 sm:mb-12">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-brand-blue">Our Branches</h2>
            <p className="text-gray-500 mt-1 sm:mt-2 text-sm">Visit us at any of our locations</p>
          </div>
          <div className="grid md:grid-cols-2 gap-4 sm:gap-8">
            {branches.map((b, i) => (
              <div
                key={i}
                className="relative bg-gradient-to-br from-brand-light to-white rounded-xl sm:rounded-2xl p-5 sm:p-8 border border-blue-100 hover:shadow-xl transition"
              >
                {b.isMain && (
                  <span className="absolute top-3 sm:top-4 right-3 sm:right-4 bg-brand-blue text-white text-[10px] sm:text-xs font-bold px-2.5 sm:px-3 py-1 rounded-full">
                    Main Branch
                  </span>
                )}
                {!b.isMain && (
                  <span className="absolute top-3 sm:top-4 right-3 sm:right-4 bg-green-500 text-white text-[10px] sm:text-xs font-bold px-2.5 sm:px-3 py-1 rounded-full">
                    New Branch
                  </span>
                )}
                <h3 className="font-bold text-lg sm:text-xl text-brand-blue mb-3 sm:mb-4 pr-20 sm:pr-24">{b.name}</h3>
                <div className="space-y-2 sm:space-y-3">
                  <div className="flex items-start gap-2 sm:gap-3">
                    <FaMapMarkerAlt className="text-brand-gold mt-1 flex-shrink-0 text-sm" />
                    <p className="text-gray-600 text-xs sm:text-sm">{b.address}</p>
                  </div>
                  <div className="flex items-center gap-2 sm:gap-3">
                    <FaPhone className="text-brand-gold flex-shrink-0 text-sm" />
                    <a href={`tel:${b.phone}`} className="text-gray-600 text-xs sm:text-sm hover:text-brand-blue">
                      {b.phone}
                    </a>
                  </div>
                </div>
                <div className="mt-4 sm:mt-6 flex flex-wrap gap-2">
                  <a
                    href={b.mapUrl}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 sm:gap-2 bg-brand-blue text-white px-4 sm:px-6 py-2 sm:py-2.5 rounded-full text-xs sm:text-sm font-medium hover:bg-brand-dark transition"
                  >
                    <FaMapMarkerAlt /> Directions
                  </a>
                  <a
                    href={`tel:${b.phone}`}
                    className="inline-flex items-center gap-1.5 sm:gap-2 bg-green-500 text-white px-4 sm:px-6 py-2 sm:py-2.5 rounded-full text-xs sm:text-sm font-medium hover:bg-green-600 transition md:hidden"
                  >
                    <FaPhone /> Call
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact / Footer */}
      <footer id="contact" className="bg-brand-dark text-white py-10 sm:py-16">
        <div className="max-w-7xl mx-auto px-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-8 sm:gap-12">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-brand-gold rounded-full flex items-center justify-center">
                  <GiCow className="text-brand-dark text-xl" />
                </div>
                <div>
                  <h3 className="font-bold text-lg">Sri Chennakesava</h3>
                  <p className="text-blue-300 text-xs">Milk Center</p>
                </div>
              </div>
              <p className="text-blue-300 text-sm leading-relaxed">
                Pure Buffalo Milk, Ghee, Curd and Junnu available. No Preservatives, No Chemicals.
              </p>
            </div>
            <div>
              <h4 className="font-semibold mb-3 sm:mb-4 text-brand-gold">Quick Links</h4>
              <div className="space-y-2 text-sm text-blue-300">
                <a href="#products" className="block hover:text-white transition">Products & Prices</a>
                <a href="#branches" className="block hover:text-white transition">Our Branches</a>
                <a href={`https://wa.me/91${branches[0].phone}`} target="_blank" className="block hover:text-white transition">WhatsApp Order</a>
              </div>
            </div>
            <div>
              <h4 className="font-semibold mb-3 sm:mb-4 text-brand-gold">Contact Us</h4>
              <div className="space-y-3 text-sm text-blue-300">
                <div className="flex items-center gap-2">
                  <FaPhone className="text-brand-gold" />
                  <span>{branches.map(b => b.phone.replace(/(\d{5})(\d{5})/, "$1 $2")).join(" / ")}</span>
                </div>
                <div className="flex items-center gap-2">
                  <FaWhatsapp className="text-brand-gold" />
                  <a href={`https://wa.me/91${branches[0].phone}`} target="_blank" className="hover:text-white transition">
                    WhatsApp Us
                  </a>
                </div>
              </div>
            </div>
          </div>
          <div className="border-t border-blue-800 mt-8 sm:mt-12 pt-6 sm:pt-8 text-center text-blue-400 text-xs sm:text-sm">
            © 2026 Sri Chennakesava Milk Center. All rights reserved.
          </div>
        </div>
      </footer>

      {/* Scroll to top */}
      {showScroll && (
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed bottom-20 right-4 sm:bottom-6 sm:right-6 bg-brand-blue text-white w-10 h-10 sm:w-12 sm:h-12 rounded-full shadow-lg flex items-center justify-center hover:bg-brand-dark transition z-50"
          aria-label="Scroll to top"
        >
          <FaArrowUp />
        </button>
      )}

      {/* WhatsApp floating button */}
      <div className="fixed bottom-4 left-4 sm:bottom-6 sm:left-6 z-50">
        <button
          onClick={() => setShowWaPopup(!showWaPopup)}
          className="bg-green-500 text-white w-12 h-12 sm:w-14 sm:h-14 rounded-full shadow-lg flex items-center justify-center hover:bg-green-600 transition"
          aria-label="Chat on WhatsApp"
        >
          <FaWhatsapp className="text-xl sm:text-2xl" />
        </button>
        {showWaPopup && (
          <div className="absolute bottom-full left-0 mb-2 bg-white text-gray-800 rounded-xl shadow-2xl border p-3 min-w-[220px]" onClick={(e) => e.stopPropagation()}>
            <p className="text-[10px] text-gray-400 mb-1 font-semibold">💬 WhatsApp</p>
            {branches.map((b, i) => (
              <a key={i} href={`https://wa.me/91${b.phone}`} target="_blank" className="flex items-center justify-between py-1.5 border-b last:border-0 hover:text-green-600 transition text-xs">
                <span className="font-medium">{b.name.split("(")[0].trim()}</span>
                <span className="font-bold text-green-600">+91 {b.phone.replace(/(\d{5})(\d{5})/, "$1 $2")}</span>
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
