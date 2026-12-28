import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { product_brand } from "@/generated/prisma/enums";
import { requireAdmin } from "@/lib/auth/admin";
import {
  isValidAccessEmail,
  normalizeAccessEmail,
} from "@/lib/auth/brand-access";

type AccessEntryInput = {
  externalUserId?: string | null;
  email?: string;
  contact?: string | null;
};

function parseRestrictedBrand(
  value: string | null | undefined
): product_brand | null {
  if (!value) return null;
  const upper = value.trim().toUpperCase();
  if (upper === "MEESHO") return product_brand.MEESHO;
  if (upper === "VALMO") return product_brand.VALMO;
  return null;
}

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAdmin();
    if (!authResult.ok) {
      return authResult.response;
    }

    const { searchParams } = new URL(request.url);
    const brandParam = searchParams.get("brand");

    if (brandParam?.trim().toUpperCase() === "PLAIN_POLY") {
      return NextResponse.json({
        success: true,
        brand: "PLAIN_POLY",
        entries: [],
      });
    }

    const brand = parseRestrictedBrand(brandParam);
    if (!brand) {
      return NextResponse.json(
        {
          success: false,
          message: "Valid brand is required (MEESHO or VALMO).",
        },
        { status: 400 }
      );
    }

    const entries = await prisma.brandaccess.findMany({
      where: { brand },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      success: true,
      brand,
      entries,
    });
  } catch (error) {
    console.error("GET /api/admin/user-access error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to load access list" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAdmin();
    if (!authResult.ok) {
      return authResult.response;
    }

    const body = await request.json();
    const brand = parseRestrictedBrand(body?.brand);

    if (!brand) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Access list can only be managed for MEESHO or VALMO. Plain Poly needs no list.",
        },
        { status: 400 }
      );
    }

    const mode: "add" | "replace" =
      body?.mode === "replace" ? "replace" : "add";
    const rawEntries: AccessEntryInput[] = Array.isArray(body?.entries)
      ? body.entries
      : [];

    if (rawEntries.length === 0) {
      return NextResponse.json(
        { success: false, message: "At least one email entry is required." },
        { status: 400 }
      );
    }

    const cleanEntries: {
      externalUserId: string | null;
      email: string;
      contact: string | null;
    }[] = [];

    for (const row of rawEntries) {
      const rawEmail = typeof row?.email === "string" ? row.email : "";
      const email = normalizeAccessEmail(rawEmail);

      if (!email || !isValidAccessEmail(email)) {
        return NextResponse.json(
          {
            success: false,
            message: `Invalid email address: "${rawEmail || "(empty)"}"`,
          },
          { status: 400 }
        );
      }

      cleanEntries.push({
        externalUserId:
          typeof row?.externalUserId === "string" && row.externalUserId.trim()
            ? row.externalUserId.trim()
            : null,
        email,
        contact:
          typeof row?.contact === "string" && row.contact.trim()
            ? row.contact.trim()
            : null,
      });
    }

    const now = new Date();
    const BATCH_SIZE = 1000;

    const result = await prisma.$transaction(
      async (tx) => {
        if (mode === "replace") {
          await tx.brandaccess.deleteMany({
            where: { brand },
          });
        }

        for (let i = 0; i < cleanEntries.length; i += BATCH_SIZE) {
          const chunk = cleanEntries.slice(i, i + BATCH_SIZE);
          await tx.brandaccess.createMany({
            data: chunk.map((entry) => ({
              id: crypto.randomUUID(),
              brand,
              externalUserId: entry.externalUserId,
              email: entry.email,
              contact: entry.contact,
              updatedAt: now,
            })),
          });
        }

        return {
          addedCount: cleanEntries.length,
          skippedDuplicates: 0,
        };
      },
      { timeout: 60000 }
    );

    return NextResponse.json({
      success: true,
      message:
        mode === "replace"
          ? `Replaced ${brand} access list with ${result.addedCount} user(s).`
          : `Added ${result.addedCount} user(s)${
              result.skippedDuplicates > 0
                ? ` (${result.skippedDuplicates} duplicate(s) already on list skipped)`
                : ""
            }.`,
      data: result,
    });
  } catch (error) {
    console.error("POST /api/admin/user-access error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to save access list" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authResult = await requireAdmin();
    if (!authResult.ok) {
      return authResult.response;
    }

    const body = await request.json();

    if (body?.removeAll === true) {
      const brand = parseRestrictedBrand(body?.brand);
      if (!brand) {
        return NextResponse.json(
          { success: false, message: "Valid brand is required (MEESHO or VALMO)." },
          { status: 400 }
        );
      }

      const deleted = await prisma.brandaccess.deleteMany({
        where: { brand },
      });

      return NextResponse.json({
        success: true,
        message: `Removed all ${deleted.count} user(s) from ${brand} access list.`,
      });
    }

    if (Array.isArray(body?.ids)) {
      const ids = body.ids
        .filter((item: unknown): item is string => typeof item === "string")
        .map((item: string) => item.trim())
        .filter(Boolean);

      if (ids.length === 0) {
        return NextResponse.json(
          { success: false, message: "At least one entry id is required." },
          { status: 400 }
        );
      }

      let deletedCount = 0;
      const BATCH_SIZE = 1000;
      for (let i = 0; i < ids.length; i += BATCH_SIZE) {
        const chunk = ids.slice(i, i + BATCH_SIZE);
        const res = await prisma.brandaccess.deleteMany({
          where: { id: { in: chunk } },
        });
        deletedCount += res.count;
      }

      return NextResponse.json({
        success: true,
        message: `Removed ${deletedCount} selected user(s) from brand access list.`,
      });
    }

    const id = typeof body?.id === "string" ? body.id.trim() : "";

    if (!id) {
      return NextResponse.json(
        { success: false, message: "Entry id is required" },
        { status: 400 }
      );
    }

    const existing = await prisma.brandaccess.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, message: "Access entry not found" },
        { status: 404 }
      );
    }

    await prisma.brandaccess.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: "User removed from brand access list.",
    });
  } catch (error) {
    console.error("DELETE /api/admin/user-access error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to remove user" },
      { status: 500 }
    );
  }
}
