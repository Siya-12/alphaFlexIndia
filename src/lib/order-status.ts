import { order_status } from "@/generated/prisma/enums";

export type AdminOrderStatusOption = {
  value: order_status;
  label: string;
};

/**
 * The 5 tracking statuses managed in the admin portal.
 * PENDING and CONFIRMED both display as "Order Placed" so new orders
 * start as "Order Placed" without changing existing DB records.
 */
export const ADMIN_ORDER_STATUS_OPTIONS: AdminOrderStatusOption[] = [
  { value: order_status.CONFIRMED, label: "Order Placed" },
  { value: order_status.SHIPPED, label: "Shipped" },
  { value: order_status.OUT_FOR_DELIVERY, label: "Out for Delivery" },
  { value: order_status.DELIVERED, label: "Delivered" },
  { value: order_status.CANCELLED, label: "Cancelled" },
];

export const ALLOWED_ADMIN_ORDER_STATUSES = new Set<order_status>(
  ADMIN_ORDER_STATUS_OPTIONS.map((opt) => opt.value)
);

const STATUS_LABELS: Record<string, string> = {
  PENDING: "Order Placed",
  CONFIRMED: "Order Placed",
  PROCESSING: "Order Placed",
  SHIPPED: "Shipped",
  OUT_FOR_DELIVERY: "Out for Delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
};

export function formatOrderStatus(status: string | null | undefined): string {
  if (!status) return "Order Placed";
  return STATUS_LABELS[status] ?? status;
}

/**
 * Maps an order status to the selectable admin dropdown value.
 */
export function normalizeAdminSelectStatus(status: string): order_status {
  if (
    status === order_status.SHIPPED ||
    status === order_status.OUT_FOR_DELIVERY ||
    status === order_status.DELIVERED ||
    status === order_status.CANCELLED
  ) {
    return status;
  }

  return order_status.CONFIRMED;
}
