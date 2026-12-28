import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { product_brand } from "@/generated/prisma/enums";

export const NOT_ELIGIBLE_MESSAGE = "You are not eligible for this brand.";

export const RESTRICTED_BRANDS: product_brand[] = [
  product_brand.MEESHO,
  product_brand.VALMO,
];

/**
 * Normalize an email for matching: remove spaces, lowercase, and auto-rectify
 * common Gmail typos (missing dot before "com" or missing ".com").
 */
export function normalizeAccessEmail(email: string): string {
  let clean = email.replace(/\s+/g, "").toLowerCase();
  clean = clean.replace(/@gmail,?com$/i, "@gmail.com");
  clean = clean.replace(/@gmail\.?$/i, "@gmail.com");
  clean = clean.replace(/@googlemail,?com$/i, "@googlemail.com");
  clean = clean.replace(/@googlemail\.?$/i, "@googlemail.com");
  return clean;
}

export function isValidAccessEmail(email: string): boolean {
  const normalized = normalizeAccessEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
}

/**
 * Returns the brands the current visitor/user is allowed to view.
 * - Unauthenticated visitors: only PLAIN_POLY
 * - Authenticated users: PLAIN_POLY + any restricted brand matching their email
 */
export async function getCurrentUserBrandAccess(): Promise<{
  isAuthenticated: boolean;
  userId: string | null;
  email: string | null;
  allowedBrands: product_brand[];
}> {
  const session = await auth();

  if (!session?.user?.id) {
    return {
      isAuthenticated: false,
      userId: null,
      email: null,
      allowedBrands: [product_brand.PLAIN_POLY],
    };
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      role: true,
      isActive: true,
    },
  });

  if (!dbUser || !dbUser.isActive) {
    return {
      isAuthenticated: false,
      userId: null,
      email: null,
      allowedBrands: [product_brand.PLAIN_POLY],
    };
  }

  const normalizedEmail = normalizeAccessEmail(dbUser.email);

  if (dbUser.role === "ADMIN") {
    return {
      isAuthenticated: true,
      userId: dbUser.id,
      email: normalizedEmail,
      allowedBrands: [product_brand.PLAIN_POLY, ...RESTRICTED_BRANDS],
    };
  }

  const entries = await prisma.brandaccess.findMany({
    where: {
      email: normalizedEmail,
      brand: {
        in: RESTRICTED_BRANDS,
      },
    },
    select: {
      brand: true,
    },
  });

  const allowedSet = new Set<product_brand>([product_brand.PLAIN_POLY]);
  for (const entry of entries) {
    allowedSet.add(entry.brand);
  }

  return {
    isAuthenticated: true,
    userId: dbUser.id,
    email: normalizedEmail,
    allowedBrands: Array.from(allowedSet),
  };
}

/**
 * Server-side check whether the current user/visitor can view or buy a brand.
 */
export async function isCurrentUserEligibleForBrand(
  brand: product_brand | null | undefined
): Promise<boolean> {
  if (!brand || brand === product_brand.PLAIN_POLY) {
    return true;
  }

  const { allowedBrands } = await getCurrentUserBrandAccess();
  return allowedBrands.includes(brand);
}
