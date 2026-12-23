"use client";

import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { formatOrderStatus } from "@/lib/order-status";

type OrderItemSummary = {
  id: string;
  productName: string;
  variantName: string;
  unitPrice: number | string;
  quantity: number;
  totalPrice: number | string;
  productvariant?: {
    product?: {
      brand?: string | null;
    } | null;
  } | null;
};

type OrderStatusEntry = {
  id: string;
  status: string;
  createdAt: string;
};

type OrderSummary = {
  id: string;
  orderNumber: string;
  status: string;
  total: number | string;
  createdAt: string;
  updatedAt?: string;
  orderitem?: OrderItemSummary[];
  orderstatushistory?: OrderStatusEntry[];
};

const TRACKING_STEPS = [
  { key: "ORDER_PLACED", label: "Order Placed", statuses: ["PENDING", "CONFIRMED", "PROCESSING"] },
  { key: "SHIPPED", label: "Shipped", statuses: ["SHIPPED"] },
  { key: "OUT_FOR_DELIVERY", label: "Out for Delivery", statuses: ["OUT_FOR_DELIVERY"] },
  { key: "DELIVERED", label: "Delivered", statuses: ["DELIVERED"] },
] as const;

function formatBrandLabel(brand: string | null | undefined): string {
  if (brand === "MEESHO") return "Meesho";
  if (brand === "VALMO") return "Valmo";
  if (brand === "PLAIN_POLY") return "Plain Poly";
  return "—";
}

function getStepIndexForStatus(status: string): number {
  if (status === "DELIVERED") return 3;
  if (status === "OUT_FOR_DELIVERY") return 2;
  if (status === "SHIPPED") return 1;
  return 0;
}

function getStepDate(
  history: OrderStatusEntry[] | undefined,
  statuses: readonly string[],
  fallbackDate?: string
): string | null {
  const match = history?.find((entry) => statuses.includes(entry.status));
  if (match) {
    return new Date(match.createdAt).toLocaleDateString();
  }
  return fallbackDate ? new Date(fallbackDate).toLocaleDateString() : null;
}

function UserIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21C4.8 16.9 7.5 14.5 12 14.5C16.5 14.5 19.2 16.9 20 21" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="9" cy="20" r="1" />
      <circle cx="19" cy="20" r="1" />
      <path d="M3 4H5L7.2 14.2C7.4 15.2 8.3 16 9.3 16H18.4C19.3 16 20.1 15.4 20.4 14.5L22 8H6" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10 17L15 12L10 7" />
      <path d="M15 12H3" />
      <path d="M21 3V21" />
    </svg>
  );
}

export default function AccountPage() {
  const router = useRouter();

  const { data: session, status } = useSession();

  // null = still loading, [] = no orders
  const [orders, setOrders] = useState<OrderSummary[] | null>(null);

  /* -----------------------------
     REDIRECT IF NOT LOGGED IN
  ----------------------------- */
  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    }
  }, [status, router]);

  /* -----------------------------
     LOAD THIS USER'S ORDERS
  ----------------------------- */
  useEffect(() => {
    if (status !== "authenticated") {
      return;
    }

    let cancelled = false;

    fetch("/api/orders", { cache: "no-store" })
      .then((response) => response.json())
      .then((result) => {
        if (!cancelled) {
          setOrders(result?.success ? result.data : []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setOrders([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [status]);

  /* -----------------------------
     LOGOUT
  ----------------------------- */
  function handleLogout() {
    // Don't leave one person's guest cart behind for the next login
    localStorage.removeItem("guestCart");

    signOut({
      callbackUrl: "/",
    });
  }

  /* -----------------------------
     LOADING
  ----------------------------- */
  if (status === "loading") {
    return (
      <main className="min-h-screen bg-[#f8f9fc] flex items-center justify-center">
        <div className="text-gray-500 text-sm">
          Loading your account...
        </div>
      </main>
    );
  }

  /* -----------------------------
     NOT AUTHENTICATED
  ----------------------------- */
  if (!session?.user) {
    return null;
  }

  const userName =
    session.user.name ||
    session.user.email?.split("@")[0] ||
    "User";

  const userInitial = userName.charAt(0).toUpperCase();

  return (
    <main
      className="min-h-screen bg-[#f8f9fc]"
      style={{ fontFamily: "'Times New Roman', Times, serif" }}
    >

      {/* HEADER */}
      <section className="bg-white border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-6 py-10">

          <p className="text-sm text-gray-500 mb-2">
            My Account
          </p>

          <h1 className="text-3xl md:text-4xl font-semibold text-[#111827]">
            Welcome, {userName}
          </h1>

          <p className="text-gray-500 mt-2">
            Manage your account and shopping activity.
          </p>

        </div>
      </section>

      {/* MAIN CONTENT */}
      <section className="max-w-6xl mx-auto px-6 py-10">

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* PROFILE CARD */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">

            <div className="px-6 py-6 border-b border-gray-100">

              <h2 className="text-lg font-semibold text-gray-900">
                Profile Information
              </h2>

              <p className="text-sm text-gray-500 mt-1">
                Your account information.
              </p>

            </div>

            <div className="p-6">

              <div className="flex items-center gap-5">

                {/* AVATAR */}
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-[#a946c2] text-white text-3xl font-semibold">
                  {userInitial}
                </div>

                {/* DETAILS */}
                <div className="min-w-0">

                  <h3 className="text-xl font-semibold text-gray-900">
                    {userName}
                  </h3>

                  <p className="text-gray-500 mt-1 break-all">
                    {session.user.email}
                  </p>

                </div>

              </div>

              {/* DETAILS BOX */}
              <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-5">

                <div className="rounded-xl bg-gray-50 p-4">
                  <p className="text-xs uppercase tracking-wide text-gray-400">
                    Full Name
                  </p>

                  <p className="mt-1 text-sm font-medium text-gray-900">
                    {userName}
                  </p>
                </div>

                <div className="rounded-xl bg-gray-50 p-4">
                  <p className="text-xs uppercase tracking-wide text-gray-400">
                    Email Address
                  </p>

                  <p className="mt-1 text-sm font-medium text-gray-900 break-all">
                    {session.user.email}
                  </p>
                </div>

              </div>

            </div>
          </div>

          {/* QUICK ACTIONS */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">

            <div className="px-6 py-6 border-b border-gray-100">

              <h2 className="text-lg font-semibold text-gray-900">
                Quick Actions
              </h2>

            </div>

            <div className="p-3">

              {/* CART */}
              <Link
                href="/cart"
                className="flex items-center gap-4 rounded-xl px-4 py-4 hover:bg-gray-50 transition-colors"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                  <CartIcon />
                </div>

                <div>
                  <p className="text-sm font-semibold text-gray-900">
                    Shopping Cart
                  </p>

                  <p className="text-xs text-gray-500 mt-0.5">
                    View your selected products
                  </p>
                </div>
              </Link>

              {/* PROFILE */}
              <div className="flex items-center gap-4 rounded-xl px-4 py-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-purple-50 text-purple-600">
                  <UserIcon />
                </div>

                <div>
                  <p className="text-sm font-semibold text-gray-900">
                    Account
                  </p>

                  <p className="text-xs text-gray-500 mt-0.5">
                    Your profile information
                  </p>
                </div>
              </div>

              {/* LOGOUT */}
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-4 rounded-xl px-4 py-4 text-left hover:bg-red-50 transition-colors"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-red-600">
                  <LogoutIcon />
                </div>

                <div>
                  <p className="text-sm font-semibold text-red-600">
                    Logout
                  </p>

                  <p className="text-xs text-gray-500 mt-0.5">
                    Sign out of your account
                  </p>
                </div>
              </button>

            </div>
          </div>

        </div>

        {/* ORDERS SECTION */}
        <div className="mt-6 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">

          <div className="px-6 py-6 border-b border-gray-100 flex items-start justify-between gap-4">

            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                My Orders
              </h2>

              <p className="text-sm text-gray-500 mt-1">
                Track your orders until delivery.
              </p>
            </div>

            {orders && orders.length > 0 && (
              <Link
                href="/orders"
                className="text-sm font-semibold text-[#315cff] hover:underline whitespace-nowrap"
              >
                View all
              </Link>
            )}

          </div>

          {/* LOADING */}
          {orders === null && (
            <div className="px-6 py-12 text-center text-sm text-gray-500">
              Loading your orders...
            </div>
          )}

          {/* EMPTY */}
          {orders !== null && orders.length === 0 && (
            <div className="px-6 py-12 text-center">

              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 text-gray-400">
                <CartIcon />
              </div>

              <h3 className="mt-4 text-base font-semibold text-gray-900">
                No orders yet
              </h3>

              <p className="mt-1 text-sm text-gray-500">
                Start shopping to see your orders here.
              </p>

              <Link
                href="/#products"
                className="inline-flex mt-5 px-6 py-2.5 rounded-full bg-navy text-white text-sm font-semibold hover:bg-indigo transition-colors"
              >
                Browse Products
              </Link>

            </div>
          )}

          {/* ORDER LIST */}
          {orders !== null && orders.length > 0 && (
            <div className="divide-y divide-gray-100">
              {orders.map((order) => {
                const isCancelled =
                  order.status === "CANCELLED" || order.status === "REFUNDED";
                const currentStepIndex = getStepIndexForStatus(order.status);
                const cancelledDate = getStepDate(
                  order.orderstatushistory,
                  ["CANCELLED", "REFUNDED"],
                  order.updatedAt || order.createdAt
                );

                return (
                  <div key={order.id} className="px-6 py-5 space-y-4">
                    {/* ORDER HEADER */}
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <Link
                          href={`/orders/${order.id}`}
                          className="text-sm font-semibold text-gray-900 hover:text-[#315cff] hover:underline"
                        >
                          {order.orderNumber}
                        </Link>

                        <p className="text-xs text-gray-500 mt-0.5">
                          {new Date(order.createdAt).toLocaleDateString()}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-sm font-semibold text-gray-900">
                          ₹{Number(order.total).toFixed(2)}
                        </p>

                        <span
                          className={`inline-block mt-1 text-xs font-medium px-3 py-1 rounded-full ${
                            isCancelled
                              ? "bg-red-50 text-red-700"
                              : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {formatOrderStatus(order.status)}
                        </span>
                      </div>
                    </div>

                    {/* ORDER PRODUCTS */}
                    {order.orderitem && order.orderitem.length > 0 && (
                      <div className="overflow-x-auto rounded-xl border border-gray-100 bg-gray-50/60">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-gray-100 text-gray-500 uppercase">
                              <th className="py-2.5 px-3 font-medium">Product</th>
                              <th className="py-2.5 px-3 font-medium">Brand</th>
                              <th className="py-2.5 px-3 font-medium text-right">Qty</th>
                              <th className="py-2.5 px-3 font-medium text-right">Rate</th>
                              <th className="py-2.5 px-3 font-medium text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 bg-white">
                            {order.orderitem.map((item) => (
                              <tr key={item.id}>
                                <td className="py-2.5 px-3 text-gray-900 font-medium">
                                  {item.productName}
                                  {item.variantName ? ` (${item.variantName})` : ""}
                                </td>
                                <td className="py-2.5 px-3 text-gray-600">
                                  {formatBrandLabel(
                                    item.productvariant?.product?.brand
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right text-gray-700">
                                  {item.quantity}
                                </td>
                                <td className="py-2.5 px-3 text-right text-gray-700">
                                  ₹{Number(item.unitPrice).toFixed(2)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-semibold text-gray-900">
                                  ₹{Number(item.totalPrice).toFixed(2)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* ORDER TRACKING */}
                    {isCancelled ? (
                      <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 flex items-center justify-between text-xs">
                        <span className="font-semibold text-red-700">
                          {formatOrderStatus(order.status)}
                        </span>
                        {cancelledDate && (
                          <span className="text-red-600">{cancelledDate}</span>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-4">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {TRACKING_STEPS.map((step, index) => {
                            const reached = index <= currentStepIndex;
                            const stepDate = reached
                              ? getStepDate(
                                  order.orderstatushistory,
                                  step.statuses,
                                  index === 0 ? order.createdAt : undefined
                                )
                              : null;

                            return (
                              <div
                                key={step.key}
                                className="flex flex-col gap-1"
                              >
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                                      reached ? "bg-indigo-600" : "bg-gray-300"
                                    }`}
                                  />
                                  <span
                                    className={`text-xs font-semibold ${
                                      reached ? "text-gray-900" : "text-gray-400"
                                    }`}
                                  >
                                    {step.label}
                                  </span>
                                </div>
                                <span className="pl-4 text-[11px] text-gray-500">
                                  {stepDate ?? "Pending"}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

        </div>

      </section>

    </main>
  );
}