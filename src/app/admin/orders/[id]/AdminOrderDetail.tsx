"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import {
  ADMIN_ORDER_STATUS_OPTIONS,
  formatOrderStatus,
  normalizeAdminSelectStatus,
} from "@/lib/order-status";

type OrderDetail = {
  id: string;
  orderNumber: string;
  status: string;
  total: number | string;
  subtotal: number | string;
  createdAt: string;
  user: {
    firstName: string;
    lastName: string | null;
    email: string;
    phone: string | null;
  };
  address: {
    firstName: string;
    lastName: string | null;
    phone: string;
    addressLine1: string;
    city: string;
    state: string;
    postalCode: string;
  } | null;
  orderitem: {
    id: string;
    productName: string;
    variantName: string;
    sku: string;
    unitPrice: number | string;
    quantity: number;
    totalPrice: number | string;
  }[];
  payment: {
    method: string;
    status: string;
  } | null;
  orderstatushistory: {
    id: string;
    status: string;
    note: string | null;
    createdAt: string;
  }[];
};

export default function AdminOrderDetail({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [selectedStatus, setSelectedStatus] = useState("CONFIRMED");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const loadOrder = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(`/api/admin/orders/${orderId}`, {
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to load order details");
      }

      setOrder(result.order);
      setSelectedStatus(normalizeAdminSelectStatus(result.order.status));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load order details"
      );
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    let cancelled = false;

    fetch(`/api/admin/orders/${orderId}`, { cache: "no-store" })
      .then((res) =>
        res.json().then((result) => ({ ok: res.ok, result }))
      )
      .then(({ ok, result }) => {
        if (cancelled) return;
        if (!ok || !result?.success) {
          throw new Error(result?.message || "Failed to load order details");
        }
        setOrder(result.order);
        setSelectedStatus(normalizeAdminSelectStatus(result.order.status));
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load order details"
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
  }, [orderId]);

  async function handleUpdateStatus(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    try {
      setSaving(true);
      setError("");
      setFeedback("");

      const response = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: selectedStatus,
          note: note.trim() || undefined,
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to update order status");
      }

      setNote("");
      setFeedback(result.message || "Order status updated.");
      await loadOrder();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update order status"
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-[calc(100vh-136px)] bg-[#F7F8FA] flex items-center justify-center px-6">
        <div className="flex items-center text-sm text-[#6B7280]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading order details...
        </div>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="min-h-[calc(100vh-136px)] bg-[#F7F8FA] flex items-center justify-center px-6">
        <div className="text-center">
          <p className="text-sm text-red-700">{error || "Order not found"}</p>
          <Link
            href="/admin/orders"
            className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#3D3FA1] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Orders
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-136px)] bg-[#F7F8FA] px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <Link
          href="/admin/orders"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#3D3FA1] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Orders
        </Link>

        {/* HEADER */}
        <div className="rounded-2xl border border-[#0E1B4D]/10 bg-white p-6 shadow-sm flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[#0E1B4D]">
              {order.orderNumber}
            </h1>
            <p className="mt-1 text-xs text-[#6B7280]">
              Placed on {new Date(order.createdAt).toLocaleString()}
            </p>
          </div>

          <span className="self-start sm:self-auto rounded-full border border-[#0E1B4D]/15 bg-[#F7F8FA] px-4 py-1.5 text-xs font-bold text-[#0E1B4D]">
            {formatOrderStatus(order.status)}
          </span>
        </div>

        {/* UPDATE STATUS */}
        <form
          onSubmit={handleUpdateStatus}
          className="rounded-2xl border border-[#0E1B4D]/10 bg-white p-6 shadow-sm space-y-4"
        >
          <h2 className="text-base font-bold text-[#0E1B4D]">
            Update Order Tracking Status
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="order-status-select"
                className="mb-1.5 block text-xs font-semibold text-[#0E1B4D]"
              >
                Status
              </label>
              <select
                id="order-status-select"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#0E1B4D]/15 bg-white px-4 text-sm text-[#0E1B4D] outline-none transition focus:border-[#3D3FA1] focus:ring-2 focus:ring-[#3D3FA1]/15"
              >
                {ADMIN_ORDER_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="order-status-note"
                className="mb-1.5 block text-xs font-semibold text-[#0E1B4D]"
              >
                Note (optional)
              </label>
              <input
                id="order-status-note"
                type="text"
                placeholder="e.g. Dispatched via Delhivery"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#0E1B4D]/15 bg-white px-4 text-sm text-[#0E1B4D] placeholder:text-[#97A0AC] outline-none transition focus:border-[#3D3FA1] focus:ring-2 focus:ring-[#3D3FA1]/15"
              />
            </div>
          </div>

          {feedback && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {feedback}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-[#0E1B4D] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#3D3FA1] disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Status"}
          </button>
        </form>

        {/* STATUS HISTORY */}
        <div className="rounded-2xl border border-[#0E1B4D]/10 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-[#0E1B4D] mb-4">
            Status History
          </h2>

          <div className="space-y-3">
            {order.orderstatushistory.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-col gap-1 border-l-2 border-[#3D3FA1]/30 pl-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-semibold text-[#0E1B4D]">
                    {formatOrderStatus(entry.status)}
                  </p>
                  {entry.note && (
                    <p className="text-xs text-[#6B7280]">{entry.note}</p>
                  )}
                </div>
                <span className="text-xs text-[#6B7280]">
                  {new Date(entry.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* ITEMS */}
        <div className="rounded-2xl border border-[#0E1B4D]/10 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-[#0E1B4D] mb-4">Items</h2>

          <div className="space-y-3">
            {order.orderitem.map((item) => (
              <div
                key={item.id}
                className="flex justify-between text-sm text-[#0E1B4D]"
              >
                <span>
                  {item.productName} ({item.variantName}) × {item.quantity}
                </span>
                <span className="font-medium">
                  ₹{Number(item.totalPrice).toFixed(2)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 border-t border-[#0E1B4D]/10 pt-4 flex justify-between font-bold text-[#0E1B4D]">
            <span>Total</span>
            <span>₹{Number(order.total).toFixed(2)}</span>
          </div>
        </div>

        {/* CUSTOMER & ADDRESS */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#0E1B4D]/10 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-[#0E1B4D] mb-3">
              Customer
            </h2>
            <p className="text-sm text-[#0E1B4D]">
              {order.user.firstName} {order.user.lastName ?? ""}
            </p>
            <p className="text-sm text-[#6B7280]">{order.user.email}</p>
            {order.user.phone && (
              <p className="text-sm text-[#6B7280]">{order.user.phone}</p>
            )}
          </div>

          {order.address && (
            <div className="rounded-2xl border border-[#0E1B4D]/10 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#0E1B4D] mb-3">
                Delivery Address
              </h2>
              <p className="text-sm text-[#0E1B4D]">
                {order.address.firstName} {order.address.lastName ?? ""}
              </p>
              <p className="text-sm text-[#6B7280]">{order.address.phone}</p>
              <p className="text-sm text-[#6B7280]">
                {order.address.addressLine1}
              </p>
              <p className="text-sm text-[#6B7280]">
                {order.address.city}, {order.address.state}{" "}
                {order.address.postalCode}
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
