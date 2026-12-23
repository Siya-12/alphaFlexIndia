import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  NOT_ELIGIBLE_MESSAGE,
  isCurrentUserEligibleForBrand,
} from "@/lib/auth/brand-access";

type RouteContext = {
  params: Promise<{
    slug: string;
  }>;
};

export async function GET(
  _request: Request,
  context: RouteContext
) {
  try {
    const { slug } = await context.params;

    if (!slug) {
      return NextResponse.json(
        {
          success: false,
          message: "Product slug is required",
        },
        { status: 400 }
      );
    }

    const product = await prisma.product.findFirst({
      where: {
        slug,
        deletedAt: null,
        status: {
          in: ["ACTIVE", "OUT_OF_STOCK"],
        },
      },

      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        brand: true,
        status: true,

        category: {
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
          },
        },

        productimage: {
          orderBy: {
            sortOrder: "asc",
          },
          select: {
            id: true,
            url: true,
            altText: true,
            sortOrder: true,
          },
        },

       productvariant: {
  where: {
    isActive: true,
    deletedAt: null,
  },

  orderBy: {
    price: "asc",
  },

  select: {
    id: true,
    name: true,
    size: true,
    unit: true,
    sku: true,
    price: true,
    comparePrice: true,
    isOutOfStock: true,

    inventory: {
      select: {
        quantity: true,
        reserved: true,
        lowStockAt: true,
      },
    },
  },
},
},
    });

    if (!product) {
      return NextResponse.json(
        {
          success: false,
          message: "Product not found",
        },
        { status: 404 }
      );
    }

    const eligible = await isCurrentUserEligibleForBrand(product.brand);
    if (!eligible) {
      return NextResponse.json(
        {
          success: false,
          message: NOT_ELIGIBLE_MESSAGE,
        },
        { status: 403 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: product,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /api/products/[slug] error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch product",
      },
      { status: 500 }
    );
  }
}