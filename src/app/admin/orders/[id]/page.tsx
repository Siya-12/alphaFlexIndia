import { getAdminUser } from "@/lib/auth/admin";
import AdminOrderDetail from "./AdminOrderDetail";

export const metadata = {
  title: "Order Details | Admin",
};

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const admin = await getAdminUser();

  if (!admin) {
    return null;
  }

  const { id } = await params;

  return <AdminOrderDetail orderId={id} />;
}
