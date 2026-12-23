import { getAdminUser } from "@/lib/auth/admin";
import AdminOrdersList from "./AdminOrdersList";

export const metadata = {
  title: "Orders | Admin",
};

export default async function AdminOrdersPage() {
  const admin = await getAdminUser();

  if (!admin) {
    return null;
  }

  return <AdminOrdersList />;
}
