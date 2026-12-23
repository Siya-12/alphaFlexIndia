import { NextResponse } from "next/server";
import { getCurrentUserBrandAccess } from "@/lib/auth/brand-access";

export async function GET() {
  try {
    const access = await getCurrentUserBrandAccess();

    return NextResponse.json(
      {
        success: true,
        data: {
          isAuthenticated: access.isAuthenticated,
          allowedBrands: access.allowedBrands,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /api/auth/brand-access error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to check brand access",
      },
      { status: 500 }
    );
  }
}
