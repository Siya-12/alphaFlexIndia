"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  ArrowLeft,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ShieldCheck,
  ShoppingBag,
  Users,
  X,
} from "lucide-react";

type AdminSidebarProps = {
  adminName: string;
  adminEmail: string;
};

const NAV_ITEMS = [
  {
    label: "Dashboard",
    href: "/admin",
    icon: LayoutDashboard,
    exact: true,
  },
  {
    label: "Products",
    href: "/admin/products",
    icon: Package,
    exact: false,
  },
  {
    label: "User Access",
    href: "/admin/user-access",
    icon: Users,
    exact: false,
  },
  {
    label: "Orders",
    href: "/admin/orders",
    icon: ShoppingBag,
    exact: false,
  },
];

export default function AdminSidebar({
  adminName,
  adminEmail,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (href: string, exact: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center gap-3 border-b border-[#0E1B4D]/10 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0E1B4D] text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#0E1B4D]">Alpha Flex</p>
            <p className="text-xs font-medium text-[#6B7280]">Admin Panel</p>
          </div>
        </div>

        <nav className="space-y-1 px-3 py-4" aria-label="Admin navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                  active
                    ? "bg-[#3D3FA1] text-white shadow-sm"
                    : "text-[#0E1B4D]/80 hover:bg-[#0E1B4D]/5 hover:text-[#0E1B4D]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#0E1B4D]/10 p-4 space-y-3">
        <div className="rounded-xl bg-[#F7F8FA] px-3.5 py-2.5">
          <p className="truncate text-xs font-semibold text-[#0E1B4D]">
            {adminName}
          </p>
          <p className="truncate text-[11px] text-[#6B7280]">{adminEmail}</p>
        </div>

        <div className="flex flex-col gap-1">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#0E1B4D]/75 transition-colors hover:bg-[#0E1B4D]/5 hover:text-[#0E1B4D]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Store</span>
          </Link>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-red-600 transition-colors hover:bg-red-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="flex items-center justify-between border-b border-[#0E1B4D]/10 bg-white px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0E1B4D] text-white">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <span className="text-sm font-bold text-[#0E1B4D]">Admin Panel</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle admin menu"
          className="rounded-lg border border-[#0E1B4D]/10 p-2 text-[#0E1B4D]"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile collapsible drawer */}
      {mobileOpen && (
        <div className="border-b border-[#0E1B4D]/10 bg-white lg:hidden">
          {navContent}
        </div>
      )}

      {/* Desktop persistent sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[#0E1B4D]/10 bg-white lg:block">
        <div className="sticky top-0 h-[calc(100vh-88px)]">{navContent}</div>
      </aside>
    </>
  );
}
