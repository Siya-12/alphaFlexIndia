import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { product_brand } from "@/generated/prisma/enums";
import { requireAdmin } from "@/lib/auth/admin";
import { getCurrentUserBrandAccess } from "@/lib/auth/brand-access";

type ProductImageInput = {
  url: string;
  altText?: string | null;
  sortOrder?: number;
};

type ProductVariantInput = {
  name: string;
  size?: string | null;
  sku: string;
  price: number;
  comparePrice?: number | null;
  unit?: string | null;

  // Inventory
  isActive?: boolean;
  quantity?: number;
  lowStockAt?: number;
};


export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    const categorySlug = searchParams.get("category");
    const slug = searchParams.get("slug");
    const search = searchParams.get("search");
    const brandParam = searchParams.get("brand");

    const validBrands = new Set<product_brand>([
      product_brand.MEESHO,
      product_brand.VALMO,
      product_brand.PLAIN_POLY,
    ]);
    const brandUpper = brandParam?.trim().toUpperCase() as
      | product_brand
      | undefined;
    const brand =
      brandUpper && validBrands.has(brandUpper) ? brandUpper : undefined;

    const { allowedBrands } = await getCurrentUserBrandAccess();

    if (brand && !allowedBrands.includes(brand)) {
      return NextResponse.json(
        {
          success: true,
          count: 0,
          data: [],
        },
        { status: 200 }
      );
    }

    let products = await prisma.product.findMany({
      where: {
        deletedAt: null,
        status: {
          in: ["ACTIVE", "OUT_OF_STOCK"],
        },
        ...(brand
          ? { brand }
          : {
              OR: [
                { brand: { in: allowedBrands } },
                { brand: null },
              ],
            }),
        ...(categorySlug
          ? {
              category: {
                slug: categorySlug,
                isActive: true,
              },
            }
          : {}),
        ...(slug ? { slug } : {}),
      },
      orderBy: {
        createdAt: "desc",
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
          },
        },
      },
    });

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      products = products.filter(
        (product) =>
          product.name?.toLowerCase().includes(q) ||
          product.description?.toLowerCase().includes(q)
      );
    }

    return NextResponse.json(
      {
        success: true,
        count: products.length,
        data: products,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /api/products error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch products",
        error: error instanceof Error ? error.message : String(error),
      },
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

    const {
      name,
      slug,
      description,
      categoryId,
      status,
      images,
      variants,
    } = body;

    // 1. Basic validation
    if (!name?.trim()) {
      return NextResponse.json(
        {
          success: false,
          message: "Product name is required",
        },
        { status: 400 }
      );
    }

    if (!slug?.trim()) {
      return NextResponse.json(
        {
          success: false,
          message: "Product slug is required",
        },
        { status: 400 }
      );
    }

    if (!categoryId) {
      return NextResponse.json(
        {
          success: false,
          message: "Category is required",
        },
        { status: 400 }
      );
    }

    if (!Array.isArray(variants) || variants.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "At least one product variant is required",
        },
        { status: 400 }
      );
    }

    // 2. Check category
    const category = await prisma.category.findUnique({
      where: {
        id: categoryId,
      },
    });

    if (!category) {
      return NextResponse.json(
        {
          success: false,
          message: "Category not found",
        },
        { status: 404 }
      );
    }

    if (!category.isActive) {
      return NextResponse.json(
        {
          success: false,
          message: "Category is inactive",
        },
        { status: 400 }
      );
    }

    // 3. Check duplicate slug
    const existingProduct = await prisma.product.findUnique({
      where: {
        slug: slug.trim(),
      },
    });

    if (existingProduct) {
      return NextResponse.json(
        {
          success: false,
          message: "A product with this slug already exists",
        },
        { status: 409 }
      );
    }

    // 4. Validate variants
    for (const variant of variants) {
      if (!variant.name?.trim()) {
        return NextResponse.json(
          {
            success: false,
            message: "Every variant must have a name",
          },
          { status: 400 }
        );
      }

      if (!variant.sku?.trim()) {
        return NextResponse.json(
          {
            success: false,
            message: "Every variant must have a SKU",
          },
          { status: 400 }
        );
      }

      if (
        typeof variant.price !== "number" ||
        variant.price < 0
      ) {
        return NextResponse.json(
          {
            success: false,
            message: `Invalid price for variant ${variant.name}`,
          },
          { status: 400 }
        );
      }
    }

    // 5. Check duplicate SKUs
   const skus = variants.map((variant) =>
      variant.sku.trim()
    );

    const uniqueSkus = new Set(skus);

    if (uniqueSkus.size !== skus.length) {
      return NextResponse.json(
        {
          success: false,
          message: "Duplicate SKU found in variants",
        },
        { status: 400 }
      );
    }

    // 6. Check existing SKUs
    const existingVariants =
      await prisma.productvariant.findMany({
        where: {
          sku: {
            in: skus,
          },
        },
        select: {
          sku: true,
        },
      });

    if (existingVariants.length > 0) {
      return NextResponse.json(
        {
          success: false,
          message: `SKU already exists: ${existingVariants
            .map((variant) => variant.sku)
            .join(", ")}`,
        },
        { status: 409 }
      );
    }

    // 7. Create product
    const product = await prisma.$transaction(async (tx) => {
      const createdProduct = await tx.product.create({
        data: {
          id: crypto.randomUUID(),

          name: name.trim(),

          slug: slug.trim(),

          description:
            description?.trim() || null,

          status: status ?? "DRAFT",

          categoryId,

          updatedAt: new Date(),

          productimage: {
            create: Array.isArray(images)
              ? images.map(
                  ( image: ProductImageInput,
                     index: number) => ({
                    id: crypto.randomUUID(),
                    url: image.url,
                    altText:
                      image.altText?.trim() || null,
                    sortOrder:
                      image.sortOrder ?? index,
                    createdAt: new Date(),
                  })
                )
              : [],
          },

          productvariant: {
            create: variants.map(
             (variant: ProductVariantInput) => ({
                id: crypto.randomUUID(),

                name: variant.name.trim(),

                size:
                  variant.size?.trim() || null,

                unit:
                  variant.unit?.trim() || null,

                sku:
                  variant.sku.trim(),

                price:
                  variant.price,

                comparePrice:
                  variant.comparePrice ?? null,

                isActive:
                  variant.isActive ?? true,

                updatedAt:
                  new Date(),

                inventory: {
                  create: {
                    id: crypto.randomUUID(),

                    quantity:
                      variant.quantity ?? 0,

                    reserved: 0,

                    lowStockAt:
                      variant.lowStockAt ?? 10,

                    updatedAt:
                      new Date(),
                  },
                },
              })
            ),
          },
        },

        include: {
          category: true,

          productimage: {
            orderBy: {
              sortOrder: "asc",
            },
          },

          productvariant: {
            include: {
              inventory: true,
            },

            orderBy: {
              price: "asc",
            },
          },
        },
      });

      return createdProduct;
    });

    return NextResponse.json(
      {
        success: true,
        message: "Product created successfully",
        data: product,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(
      "POST /api/products error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create product",
      },
      { status: 500 }
    );
  }
}
