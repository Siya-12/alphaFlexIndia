import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getAdminUser } from "@/lib/auth/admin";
import AdminSidebar from "./AdminSidebar";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await auth();

  if (!session?.user) {
    redirect(`/login?callbackUrl=${encodeURIComponent("/admin")}`);
  }

  const admin = await getAdminUser();

  if (!admin) {
    return (
      <main className="flex min-h-[calc(100vh-88px)] items-center justify-center bg-[#F7F8FA] px-6 py-16">
        <div className="w-full max-w-md rounded-2xl border border-[#0E1B4D]/10 bg-white p-8 text-center shadow-sm">
          <h1 className="text-2xl font-bold text-[#0E1B4D]">
            Admin Access Required
          </h1>
          <p className="mt-2 text-sm text-[#6B7280]">
            Your account does not have permission to view the admin portal.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center justify-center rounded-xl bg-[#0E1B4D] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#3D3FA1]"
          >
            Back to Home
          </Link>
        </div>
      </main>
    );
  }

  const adminName = `${admin.firstName}${admin.lastName ? ` ${admin.lastName}` : ""}`;

  return (
    <div className="min-h-[calc(100vh-88px)] bg-[#F7F8FA] lg:flex">
      <AdminSidebar adminName={adminName} adminEmail={admin.email} />
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
