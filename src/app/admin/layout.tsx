import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getAdminUser } from "@/lib/auth/admin";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await auth();

  if (!session?.user) {
    redirect(`/login?callbackUrl=${encodeURIComponent("/admin/products")}`);
  }

  const admin = await getAdminUser();

  if (!admin) {
    return (
      <main className="min-h-[calc(100vh-88px)] bg-[#F7F8FA] flex items-center justify-center px-6 py-16">
        <div className="max-w-md w-full rounded-2xl border border-[#0E1B4D]/10 bg-white p-8 text-center shadow-sm">
          <h1 className="text-2xl font-bold text-[#0E1B4D]">
            Admin Access Required
          </h1>
          <p className="mt-2 text-sm text-[#6B7280]">
            Your account does not have permission to view the admin portal.
          </p>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
