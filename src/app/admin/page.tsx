import Link from "next/link";
import {
  ArrowRight,
  AlertTriangle,
  Package,
  ShoppingBag,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getAdminUser } from "@/lib/auth/admin";

export const metadata = {
  title: "Dashboard | Admin",
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: "Order Placed",
  CONFIRMED: "Confirmed",
  PROCESSING: "Processing",
  SHIPPED: "Shipped",
  OUT_FOR_DELIVERY: "Out for Delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
};

export default async function AdminDashboardPage() {
  const admin = await getAdminUser();

  if (!admin) {
    return null;
  }

  const [
    activeProducts,
    outOfStockVariants,
    totalOrders,
    pendingOrders,
    brandAccessCount,
    recentOrders,
  ] = await Promise.all([
    prisma.product.count({ where: { deletedAt: null } }),
    prisma.productvariant.count({
      where: { deletedAt: null, isOutOfStock: true },
    }),
    prisma.order.count(),
    prisma.order.count({
      where: { status: { in: ["PENDING", "CONFIRMED", "PROCESSING"] } },
    }),
    prisma.brandaccess.count(),
    prisma.order.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        total: true,
        createdAt: true,
        user: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
    }),
  ]);

  const stats = [
    {
      label: "Active Products",
      value: activeProducts,
      sub:
        outOfStockVariants > 0
          ? `${outOfStockVariants} variant(s) out of stock`
          : "All variants in stock",
      href: "/admin/products",
      icon: Package,
    },
    {
      label: "Total Orders",
      value: totalOrders,
      sub: `${pendingOrders} awaiting fulfillment`,
      href: "/admin/orders",
      icon: ShoppingBag,
    },
    {
      label: "Brand Access Entries",
      value: brandAccessCount,
      sub: "Meesho & Valmo allowlist",
      href: "/admin/user-access",
      icon: Users,
    },
    {
      label: "Out of Stock Variants",
      value: outOfStockVariants,
      sub: "Manage stock in Products",
      href: "/admin/products",
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[#0E1B4D] sm:text-3xl">
          Admin Dashboard
        </h1>
        <p className="mt-1 text-sm text-[#6B7280]">
          Welcome back, {admin.firstName}. Manage products, brand access, and
          customer orders from one place.
        </p>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link
              key={stat.label}
              href={stat.href}
              className="group rounded-2xl border border-[#0E1B4D]/10 bg-white p-5 shadow-sm transition-all hover:border-[#3D3FA1]/40 hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                  {stat.label}
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#3D3FA1]/10 text-[#3D3FA1]">
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-[#0E1B4D]">
                {stat.value}
              </p>
              <p className="mt-1 flex items-center justify-between text-xs text-[#6B7280]">
                <span>{stat.sub}</span>
                <ArrowRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100 text-[#3D3FA1]" />
              </p>
            </Link>
          );
        })}
      </div>

      {/* Quick Actions */}
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        <Link
          href="/admin/products"
          className="rounded-2xl border border-[#0E1B4D]/10 bg-white p-5 transition-colors hover:border-[#3D3FA1]/40"
        >
          <h2 className="text-base font-bold text-[#0E1B4D]">
            Product Management
          </h2>
          <p className="mt-1 text-sm text-[#6B7280]">
            Add products, edit rates &amp; descriptions, toggle stock, or remove
            listings across Meesho, Valmo, and Plain Poly.
          </p>
        </Link>

        <Link
          href="/admin/user-access"
          className="rounded-2xl border border-[#0E1B4D]/10 bg-white p-5 transition-colors hover:border-[#3D3FA1]/40"
        >
          <h2 className="text-base font-bold text-[#0E1B4D]">User Access</h2>
          <p className="mt-1 text-sm text-[#6B7280]">
            Upload Excel sheets or add individual emails to grant access to
            Meesho and Valmo catalogs.
          </p>
        </Link>

        <Link
          href="/admin/orders"
          className="rounded-2xl border border-[#0E1B4D]/10 bg-white p-5 transition-colors hover:border-[#3D3FA1]/40"
        >
          <h2 className="text-base font-bold text-[#0E1B4D]">Order Tracking</h2>
          <p className="mt-1 text-sm text-[#6B7280]">
            Review customer orders and update tracking statuses from Order
            Placed through Delivered.
          </p>
        </Link>
      </div>

      {/* Recent Orders */}
      <div className="mt-8 rounded-2xl border border-[#0E1B4D]/10 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-[#0E1B4D]/10 px-6 py-4">
          <h2 className="text-base font-bold text-[#0E1B4D]">Recent Orders</h2>
          <Link
            href="/admin/orders"
            className="text-xs font-semibold text-[#3D3FA1] hover:underline"
          >
            View all orders
          </Link>
        </div>

        {recentOrders.length === 0 ? (
          <p className="px-6 py-8 text-center text-sm text-[#6B7280]">
            No orders placed yet.
          </p>
        ) : (
          <div className="divide-y divide-[#0E1B4D]/10">
            {recentOrders.map((order) => (
              <Link
                key={order.id}
                href={`/admin/orders/${order.id}`}
                className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-[#F7F8FA]"
              >
                <div>
                  <p className="text-sm font-semibold text-[#0E1B4D]">
                    #{order.orderNumber}
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    {order.user.firstName}
                    {order.user.lastName ? ` ${order.user.lastName}` : ""} ·{" "}
                    {order.user.email}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="rounded-full bg-[#3D3FA1]/10 px-3 py-1 text-xs font-semibold text-[#3D3FA1]">
                    {STATUS_LABELS[order.status] ?? order.status}
                  </span>
                  <span className="text-sm font-bold text-[#0E1B4D]">
                    ₹{Number(order.total).toLocaleString("en-IN")}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
