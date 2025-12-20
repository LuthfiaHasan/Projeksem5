"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import {
  CreditCard,
  LayoutDashboard,
  Package,
  ShoppingCart,
  FileText,
  Wallet,
  BarChart3,
  LogOut,
} from "lucide-react";

type Role = "admin" | "kasir" | null;

const menus = [
  { label: "Transaksi", href: "/dashboard/transaksi", icon: CreditCard },
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, adminOnly: true },
  { label: "Produk", href: "/dashboard/produk", icon: Package, adminOnly: true },
  { label: "Pembelian Stok", href: "/dashboard/pembelian", icon: ShoppingCart, adminOnly: true },
  { label: "Kelola Vendor", href: "/dashboard/vendor", icon: FileText, adminOnly: true },
  { label: "Modal Toko", href: "/dashboard/modal", icon: Wallet, adminOnly: true },
  { label: "Laporan PDF", href: "/dashboard/laporan", icon: BarChart3, adminOnly: true },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [sidebarVisible, setSidebarVisible] = useState(false);
  const [isHoveringEdge, setIsHoveringEdge] = useState(false);
  const [isHoveringSidebar, setIsHoveringSidebar] = useState(false);
  const hideTimeout = useRef<NodeJS.Timeout | null>(null);

  const [role, setRole] = useState<Role>(null);
  const [username, setUsername] = useState("");

  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!localStorage.getItem("isLoggedIn")) {
      router.push("/");
      return;
    }
    setRole(localStorage.getItem("role") as Role);
    setUsername(localStorage.getItem("username") || "");
  }, [router]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setIsHoveringEdge(e.clientX < 80);
    };
    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, []);

  useEffect(() => {
    if (isHoveringEdge || isHoveringSidebar) {
      if (hideTimeout.current) clearTimeout(hideTimeout.current);
      setSidebarVisible(true);
    } else {
      hideTimeout.current = setTimeout(() => setSidebarVisible(false), 600);
    }
  }, [isHoveringEdge, isHoveringSidebar]);

  const handleLogout = () => {
    localStorage.clear();
    router.push("/");
  };

  const filteredMenus = menus.filter(
    (menu) => !menu.adminOnly || role === "admin"
  );

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100">
      {/* SIDEBAR */}
      <aside
  className={`fixed inset-y-0 left-0 z-50 w-72
    transition-transform duration-500 ease-out
    shadow-[4px_0_24px_rgba(0,0,0,0.08)]
    ${sidebarVisible ? "translate-x-0" : "-translate-x-full"}`}
  onMouseEnter={() => setIsHoveringSidebar(true)}
  onMouseLeave={() => setIsHoveringSidebar(false)}
>

       {/* BASE COLOR */}
<div
  className="absolute inset-0 bg-gradient-to-b
    from-[#6EA8FF]
    via-[#7FB4FF]
    to-[#9AC6FF]
  "
/>


{/* GLASS */}
<div className="absolute inset-0 bg-white/12 backdrop-blur-lg" />


        <div className="relative h-full flex flex-col text-white shadow-xl">
          {/* LOGO */}
          <div className="px-6 py-8 border-b border-white/30">
  <h1 className="text-[22px] font-semibold tracking-tight">
    Smart<span className="opacity-70">.</span>Konter
  </h1>
  <p className="text-white/90 text-xs mt-1 font-medium">
    Point of Sale System
  </p>
</div>


          {/* MENU */}
          <nav className="flex-1 px-4 py-6 space-y-1">
            {filteredMenus.map(({ label, href, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
  key={href}
  href={href}
  className={`relative flex items-center gap-3
    px-4 py-3 rounded-xl
    text-[15px] font-medium transition-all
    ${
      active
        ? "bg-white/35 text-white backdrop-blur-sm"
        : "text-white/85 hover:bg-white/20 hover:text-white"
    }`}
>

                  {active && (
  <span
    className="absolute left-0 top-1/2 -translate-y-1/2
      w-1 h-6 rounded-full bg-white/90"
  />
)}

                  <Icon
  size={18}
  className={active ? "text-white" : "text-white/90"}
/>


                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          {/* LOGOUT */}
          <div className="px-4 pt-3 pb-5 border-t border-white/20">
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3
                px-4 py-3 rounded-xl
                text-[15px] font-semibold
                text-red-200
                bg-red-500/25
                hover:bg-red-500/40 hover:text-white
                border border-red-400/30
                transition-all duration-200"
            >
              <LogOut size={18} />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <div
        className={`flex-1 flex flex-col transition-all duration-500 ${
          sidebarVisible ? "ml-72" : "ml-0"
        }`}
      >
        {/* HEADER */}
        <header className="bg-white/70 backdrop-blur-lg shadow-sm px-8 py-6 border-b border-slate-100">
          <div>
            <p className="text-slate-500 text-sm">Selamat datang kembali</p>
            <p className="text-xl font-semibold text-slate-800">
              {username || (role === "kasir" ? "Kasir" : "Admin")}
            </p>
          </div>
        </header>

        <main className="flex-1 p-8 overflow-auto">{children}</main>
      </div>
      
    </div>
    
  );
}
