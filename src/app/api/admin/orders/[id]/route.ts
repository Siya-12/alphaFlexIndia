import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  order_status,
  orderstatushistory_status,
  shipment_status,
  trackingevent_status,
} from "@/generated/prisma/enums";
import { requireAdmin } from "@/lib/auth/admin";
import {
  ALLOWED_ADMIN_ORDER_STATUSES,
  formatOrderStatus,
} from "@/lib/order-status";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const authResult = await requireAdmin();
    if (!authResult.ok) {
      return authResult.response;
    }

    const { id } = await context.params;

    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
          },
        },
        address: true,
        orderitem: true,
        payment: true,
        orderstatushistory: {
          orderBy: { createdAt: "asc" },
        },
        shipment: {
          include: {
            trackingevent: {
              orderBy: { eventTime: "asc" },
            },
          },
        },
      },
    });

    if (!order) {
      return NextResponse.json(
        { success: false, message: "Order not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      order,
    });
  } catch (error) {
    console.error("GET /api/admin/orders/[id] error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch order details" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const authResult = await requireAdmin();
    if (!authResult.ok) {
      return authResult.response;
    }

    const { id } = await context.params;
    const body = await request.json();

    const nextStatus =
      typeof body?.status === "string"
        ? (body.status.trim().toUpperCase() as order_status)
        : undefined;
    const note =
      typeof body?.note === "string" ? body.note.trim() || null : null;

    if (!nextStatus || !ALLOWED_ADMIN_ORDER_STATUSES.has(nextStatus)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Invalid status. Choose Order Placed, Shipped, Out for Delivery, Delivered, or Cancelled.",
        },
        { status: 400 }
      );
    }

    const existingOrder = await prisma.order.findUnique({
      where: { id },
      include: { shipment: true },
    });

    if (!existingOrder) {
      return NextResponse.json(
        { success: false, message: "Order not found" },
        { status: 404 }
      );
    }

    const now = new Date();

    const updatedOrder = await prisma.$transaction(async (tx) => {
      const order = await tx.order.update({
        where: { id },
        data: {
          status: nextStatus,
          updatedAt: now,
        },
      });

      await tx.orderstatushistory.create({
        data: {
          id: crypto.randomUUID(),
          orderId: id,
          status: nextStatus as unknown as orderstatushistory_status,
          note: note || `Updated to ${formatOrderStatus(nextStatus)}`,
          createdAt: now,
        },
      });

      // Keep shipment & tracking events in sync when applicable
      const shipmentMap: Partial<Record<order_status, shipment_status>> = {
        CONFIRMED: shipment_status.NOT_SHIPPED,
        SHIPPED: shipment_status.SHIPPED,
        OUT_FOR_DELIVERY: shipment_status.OUT_FOR_DELIVERY,
        DELIVERED: shipment_status.DELIVERED,
      };

      const targetShipmentStatus = shipmentMap[nextStatus];

      if (targetShipmentStatus) {
        const shipmentData: {
          status: shipment_status;
          shippedAt?: Date;
          deliveredAt?: Date;
          updatedAt: Date;
        } = {
          status: targetShipmentStatus,
          updatedAt: now,
        };

        if (
          nextStatus === order_status.SHIPPED &&
          !existingOrder.shipment?.shippedAt
        ) {
          shipmentData.shippedAt = now;
        }

        if (nextStatus === order_status.DELIVERED) {
          shipmentData.deliveredAt = now;
        }

        let shipmentId = existingOrder.shipment?.id;

        if (shipmentId) {
          await tx.shipment.update({
            where: { id: shipmentId },
            data: shipmentData,
          });
        } else {
          shipmentId = crypto.randomUUID();
          await tx.shipment.create({
            data: {
              id: shipmentId,
              orderId: id,
              ...shipmentData,
            },
          });
        }

        await tx.trackingevent.create({
          data: {
            id: crypto.randomUUID(),
            shipmentId,
            status: targetShipmentStatus as unknown as trackingevent_status,
            description: note || formatOrderStatus(nextStatus),
            eventTime: now,
          },
        });
      }

      return order;
    });

    return NextResponse.json({
      success: true,
      message: `Order status updated to ${formatOrderStatus(nextStatus)}`,
      order: updatedOrder,
    });
  } catch (error) {
    console.error("PATCH /api/admin/orders/[id] error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to update order status" },
      { status: 500 }
    );
  }
}
