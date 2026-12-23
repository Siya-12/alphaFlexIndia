import { prisma } from "@/lib/prisma";
import { getAdminUser } from "@/lib/auth/admin";
import AdminProductsManager from "./AdminProductsManager";

export const metadata = {
  title: "Admin Products",
};

export default async function AdminProductsPage() {
  const admin = await getAdminUser();

  if (!admin) {
    return null;
  }

  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      slug: true,
    },
  });

  return <AdminProductsManager categories={categories} />;
}
