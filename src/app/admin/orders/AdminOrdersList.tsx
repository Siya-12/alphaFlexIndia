"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { formatOrderStatus } from "@/lib/order-status";

type AdminOrderRow = {
  id: string;
  orderNumber: string;
  status: string;
  total: number | string;
  createdAt: string;
  user: {
    firstName: string;
    lastName: string | null;
    email: string;
  };
  payment: {
    status: string;
    method: string;
  } | null;
  _count: {
    orderitem: number;
  };
};

export default function AdminOrdersList() {
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    fetch("/api/admin/orders", { cache: "no-store" })
      .then((res) =>
        res.json().then((result) => ({ ok: res.ok, result }))
      )
      .then(({ ok, result }) => {
        if (cancelled) return;
        if (!ok || !result?.success) {
          throw new Error(result?.message || "Failed to load orders");
        }
        setOrders(result.orders || []);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load orders"
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="min-h-[calc(100vh-136px)] bg-[#F7F8FA] px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#3D3FA1]">
            Admin Portal
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#0E1B4D]">
            Orders &amp; Tracking
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Click an Order ID to view full order details and update its tracking
            status.
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#0E1B4D]/10 bg-white shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-sm text-[#6B7280]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading orders...
            </div>
          ) : error ? (
            <div className="p-6 text-sm text-red-700">{error}</div>
          ) : orders.length === 0 ? (
            <div className="px-6 py-16 text-center text-sm text-[#6B7280]">
              No orders found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#0E1B4D]/10 bg-[#F7F8FA] text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                  <tr>
                    <th className="py-3.5 px-5">Order ID</th>
                    <th className="py-3.5 px-5">Customer</th>
                    <th className="py-3.5 px-5">Placed On</th>
                    <th className="py-3.5 px-5">Items</th>
                    <th className="py-3.5 px-5">Total</th>
                    <th className="py-3.5 px-5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0E1B4D]/5">
                  {orders.map((order) => (
                    <tr key={order.id} className="hover:bg-[#F7F8FA]/80">
                      <td className="py-3.5 px-5 font-semibold">
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="text-[#3D3FA1] hover:underline"
                        >
                          {order.orderNumber}
                        </Link>
                      </td>
                      <td className="py-3.5 px-5">
                        <p className="font-medium text-[#0E1B4D]">
                          {order.user.firstName}{" "}
                          {order.user.lastName ?? ""}
                        </p>
                        <p className="text-xs text-[#6B7280]">
                          {order.user.email}
                        </p>
                      </td>
                      <td className="py-3.5 px-5 text-xs text-[#6B7280]">
                        {new Date(order.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-5 text-[#0E1B4D]">
                        {order._count.orderitem}
                      </td>
                      <td className="py-3.5 px-5 font-semibold text-[#0E1B4D]">
                        ₹{Number(order.total).toFixed(2)}
                      </td>
                      <td className="py-3.5 px-5">
                        <span className="inline-block rounded-full border border-[#0E1B4D]/10 bg-[#F7F8FA] px-3 py-1 text-xs font-semibold text-[#0E1B4D]">
                          {formatOrderStatus(order.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
