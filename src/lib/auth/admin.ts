import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export type AdminUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string | null;
  role: "ADMIN";
};

/**
 * Verifies the current session and re-checks the user's ADMIN role and active
 * status directly against the database.
 */
export async function getAdminUser(): Promise<AdminUser | null> {
  const session = await auth();

  if (!session?.user?.id) {
    return null;
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      isActive: true,
    },
  });

  if (!dbUser || !dbUser.isActive || dbUser.role !== "ADMIN") {
    return null;
  }

  return {
    id: dbUser.id,
    email: dbUser.email,
    firstName: dbUser.firstName,
    lastName: dbUser.lastName,
    role: "ADMIN",
  };
}

/**
 * Server-side guard for admin API routes.
 */
export async function requireAdmin(): Promise<
  | { ok: true; admin: AdminUser }
  | { ok: false; response: NextResponse }
> {
  const session = await auth();

  if (!session?.user?.id) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, message: "Authentication required" },
        { status: 401 }
      ),
    };
  }

  const admin = await getAdminUser();

  if (!admin) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, message: "Admin access required" },
        { status: 403 }
      ),
    };
  }

  return { ok: true, admin };
}
