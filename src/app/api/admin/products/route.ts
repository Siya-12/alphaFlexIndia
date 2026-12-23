import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { product_brand, product_status } from "@/generated/prisma/enums";
import { requireAdmin } from "@/lib/auth/admin";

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
  isOutOfStock?: boolean;
  quantity?: number;
  lowStockAt?: number;
};

const VALID_BRANDS = new Set<product_brand>([
  product_brand.MEESHO,
  product_brand.VALMO,
  product_brand.PLAIN_POLY,
]);

function parseBrand(value: string | null | undefined): product_brand | null {
  if (!value) return null;
  const upper = value.trim().toUpperCase() as product_brand;
  return VALID_BRANDS.has(upper) ? upper : null;
}

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAdmin();
    if (!authResult.ok) {
      return authResult.response;
    }

    const { searchParams } = new URL(request.url);
    const brandParam = searchParams.get("brand");
    const brand = parseBrand(brandParam);

    if (brandParam && !brand) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid brand. Expected MEESHO, VALMO, or PLAIN_POLY.",
        },
        { status: 400 }
      );
    }

    const products = await prisma.product.findMany({
      where: {
        deletedAt: null,
        ...(brand ? { brand } : {}),
      },
      orderBy: {
        createdAt: "desc",
      },
      include: {
        category: true,
        productimage: {
          orderBy: {
            sortOrder: "asc",
          },
        },
        productvariant: {
          where: {
            deletedAt: null,
          },
          orderBy: {
            createdAt: "asc",
          },
          include: {
            inventory: true,
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      products,
    });
  } catch (error) {
    console.error("GET /api/admin/products error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch products",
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
      brand: rawBrand,
      categoryId,
      status,
      images,
      variants,
    }: {
      name?: string;
      slug?: string;
      description?: string | null;
      brand?: string | null;
      categoryId?: string;
      status?: product_status;
      images?: ProductImageInput[];
      variants?: ProductVariantInput[];
    } = body;

    // --------------------------------------------------
    // 1. Validate required fields
    // --------------------------------------------------

    if (!name?.trim()) {
      return NextResponse.json(
        { success: false, message: "Product name is required" },
        { status: 400 }
      );
    }

    if (!slug?.trim()) {
      return NextResponse.json(
        { success: false, message: "Product slug is required" },
        { status: 400 }
      );
    }

    const brand = parseBrand(rawBrand);
    if (!brand) {
      return NextResponse.json(
        {
          success: false,
          message: "Valid brand is required (MEESHO, VALMO, or PLAIN_POLY)",
        },
        { status: 400 }
      );
    }

    if (!categoryId) {
      return NextResponse.json(
        { success: false, message: "Category is required" },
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

    // --------------------------------------------------
    // 2. Validate category
    // --------------------------------------------------

    const category = await prisma.category.findUnique({
      where: { id: categoryId },
    });

    if (!category) {
      return NextResponse.json(
        { success: false, message: "Category not found" },
        { status: 404 }
      );
    }

    if (!category.isActive) {
      return NextResponse.json(
        { success: false, message: "Category is inactive" },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 3. Check duplicate product slug
    // --------------------------------------------------

    const existingProduct = await prisma.product.findUnique({
      where: { slug: slug.trim() },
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

    // --------------------------------------------------
    // 4. Validate variants
    // --------------------------------------------------

    for (const variant of variants) {
      if (!variant.name?.trim()) {
        return NextResponse.json(
          { success: false, message: "Every variant must have a name" },
          { status: 400 }
        );
      }

      if (!variant.sku?.trim()) {
        return NextResponse.json(
          { success: false, message: "Every variant must have a SKU" },
          { status: 400 }
        );
      }

      if (typeof variant.price !== "number" || variant.price < 0) {
        return NextResponse.json(
          {
            success: false,
            message: `Invalid price for variant ${variant.name}`,
          },
          { status: 400 }
        );
      }

      if (
        variant.quantity !== undefined &&
        (!Number.isInteger(variant.quantity) || variant.quantity < 0)
      ) {
        return NextResponse.json(
          {
            success: false,
            message: `Invalid inventory quantity for variant ${variant.name}`,
          },
          { status: 400 }
        );
      }
    }

    // --------------------------------------------------
    // 5. Check duplicate SKUs inside request
    // --------------------------------------------------

    const skus = variants.map((variant) => variant.sku.trim());
    const uniqueSkus = new Set(skus);

    if (uniqueSkus.size !== skus.length) {
      return NextResponse.json(
        { success: false, message: "Duplicate SKU found in variants" },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 6. Check SKUs already present in database
    // --------------------------------------------------

    const existingVariants = await prisma.productvariant.findMany({
      where: { sku: { in: skus } },
      select: { sku: true },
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

    // --------------------------------------------------
    // 7. Create everything inside one transaction
    // --------------------------------------------------

    const now = new Date();
    const productStatus =
      status === product_status.OUT_OF_STOCK
        ? product_status.OUT_OF_STOCK
        : status === product_status.INACTIVE
          ? product_status.INACTIVE
          : status === product_status.DRAFT
            ? product_status.DRAFT
            : product_status.ACTIVE;

    const product = await prisma.$transaction(async (tx) => {
      return tx.product.create({
        data: {
          id: crypto.randomUUID(),
          name: name.trim(),
          slug: slug.trim(),
          description: description?.trim() || null,
          brand,
          status: productStatus,
          categoryId,
          updatedAt: now,
          productimage: {
            create: Array.isArray(images)
              ? images
                  .filter((image) => image?.url?.trim())
                  .map((image: ProductImageInput, index: number) => ({
                    id: crypto.randomUUID(),
                    url: image.url.trim(),
                    altText: image.altText?.trim() || null,
                    sortOrder: image.sortOrder ?? index,
                    createdAt: now,
                  }))
              : [],
          },
          productvariant: {
            create: variants.map((variant: ProductVariantInput) => ({
              id: crypto.randomUUID(),
              name: variant.name.trim(),
              size: variant.size?.trim() || null,
              unit: variant.unit?.trim() || null,
              sku: variant.sku.trim(),
              price: variant.price,
              comparePrice: variant.comparePrice ?? null,
              isActive: variant.isActive ?? true,
              isOutOfStock: variant.isOutOfStock ?? false,
              updatedAt: now,
              inventory: {
                create: {
                  id: crypto.randomUUID(),
                  quantity: variant.quantity ?? 1000000,
                  reserved: 0,
                  lowStockAt: variant.lowStockAt ?? 10,
                  updatedAt: now,
                },
              },
            })),
          },
        },
        include: {
          category: true,
          productimage: { orderBy: { sortOrder: "asc" } },
          productvariant: {
            include: { inventory: true },
            orderBy: { price: "asc" },
          },
        },
      });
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
    console.error("POST /api/admin/products error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to create product" },
      { status: 500 }
    );
  }
}

/**
 * Update a product (stock status / description) or variant (stock status / rate).
 */
export async function PATCH(request: NextRequest) {
  try {
    const authResult = await requireAdmin();
    if (!authResult.ok) {
      return authResult.response;
    }

    const body = await request.json();
    const productId =
      typeof body?.productId === "string" ? body.productId.trim() : "";
    const variantId =
      typeof body?.variantId === "string" ? body.variantId.trim() : "";
    const outOfStock = body?.outOfStock;
    const hasOutOfStock = typeof outOfStock === "boolean";
    const hasDescription =
      body && Object.prototype.hasOwnProperty.call(body, "description");
    const hasPrice =
      body && Object.prototype.hasOwnProperty.call(body, "price");

    if (!hasOutOfStock && !hasDescription && !hasPrice) {
      return NextResponse.json(
        {
          success: false,
          message: "Provide outOfStock, description, or price to update",
        },
        { status: 400 }
      );
    }

    const now = new Date();

    if (variantId) {
      const existingVariant = await prisma.productvariant.findFirst({
        where: { id: variantId, deletedAt: null },
        select: { id: true },
      });

      if (!existingVariant) {
        return NextResponse.json(
          { success: false, message: "Product variant not found" },
          { status: 404 }
        );
      }

      const data: {
        isOutOfStock?: boolean;
        price?: number;
        updatedAt: Date;
      } = { updatedAt: now };

      if (hasOutOfStock) {
        data.isOutOfStock = outOfStock;
      }

      if (hasPrice) {
        const numericPrice = Number(body.price);
        if (!Number.isFinite(numericPrice) || numericPrice < 0) {
          return NextResponse.json(
            { success: false, message: "Rate must be a valid non-negative number" },
            { status: 400 }
          );
        }
        data.price = Math.round(numericPrice * 100) / 100;
      }

      const updatedVariant = await prisma.productvariant.update({
        where: { id: variantId },
        data,
      });

      return NextResponse.json({
        success: true,
        message: hasPrice
          ? "Rate updated successfully"
          : outOfStock
            ? "Size/variant marked Out of Stock"
            : "Size/variant marked In Stock",
        data: updatedVariant,
      });
    }

    if (!productId) {
      return NextResponse.json(
        { success: false, message: "productId or variantId is required" },
        { status: 400 }
      );
    }

    const existingProduct = await prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: { id: true },
    });

    if (!existingProduct) {
      return NextResponse.json(
        { success: false, message: "Product not found" },
        { status: 404 }
      );
    }

    const productData: {
      status?: product_status;
      description?: string | null;
      updatedAt: Date;
    } = { updatedAt: now };

    if (hasOutOfStock) {
      productData.status = outOfStock
        ? product_status.OUT_OF_STOCK
        : product_status.ACTIVE;
    }

    if (hasDescription) {
      if (body.description !== null && typeof body.description !== "string") {
        return NextResponse.json(
          { success: false, message: "Description must be text" },
          { status: 400 }
        );
      }
      productData.description = body.description
        ? body.description.trim() || null
        : null;
    }

    const updatedProduct = await prisma.product.update({
      where: { id: productId },
      data: productData,
    });

    return NextResponse.json({
      success: true,
      message: hasDescription
        ? "Product description updated"
        : outOfStock
          ? "Product marked Out of Stock"
          : "Product marked In Stock",
      data: updatedProduct,
    });
  } catch (error) {
    console.error("PATCH /api/admin/products error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to update product" },
      { status: 500 }
    );
  }
}

/**
 * Soft-delete selected products and/or variants.
 * Preserves product & variant rows so historical orderitem records stay intact.
 */
export async function DELETE(request: NextRequest) {
  try {
    const authResult = await requireAdmin();
    if (!authResult.ok) {
      return authResult.response;
    }

    const body = await request.json();
    const productIds: string[] = Array.isArray(body?.productIds)
      ? body.productIds.filter(
          (id: unknown): id is string => typeof id === "string" && id.trim().length > 0
        )
      : [];
    const variantIds: string[] = Array.isArray(body?.variantIds)
      ? body.variantIds.filter(
          (id: unknown): id is string => typeof id === "string" && id.trim().length > 0
        )
      : [];

    if (productIds.length === 0 && variantIds.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Select at least one product or size/variant to delete",
        },
        { status: 400 }
      );
    }

    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      let deletedProducts = 0;
      let deletedVariants = 0;

      if (productIds.length > 0) {
        const prodUpdate = await tx.product.updateMany({
          where: {
            id: { in: productIds },
            deletedAt: null,
          },
          data: {
            deletedAt: now,
            status: product_status.INACTIVE,
            updatedAt: now,
          },
        });
        deletedProducts = prodUpdate.count;

        const varUpdate = await tx.productvariant.updateMany({
          where: {
            productId: { in: productIds },
            deletedAt: null,
          },
          data: {
            deletedAt: now,
            isActive: false,
            updatedAt: now,
          },
        });
        deletedVariants += varUpdate.count;

        await tx.cartitem.deleteMany({
          where: {
            productvariant: {
              productId: { in: productIds },
            },
          },
        });
      }

      if (variantIds.length > 0) {
        const varUpdate = await tx.productvariant.updateMany({
          where: {
            id: { in: variantIds },
            deletedAt: null,
          },
          data: {
            deletedAt: now,
            isActive: false,
            updatedAt: now,
          },
        });
        deletedVariants += varUpdate.count;

        await tx.cartitem.deleteMany({
          where: {
            variantId: { in: variantIds },
          },
        });
      }

      return { deletedProducts, deletedVariants };
    });

    return NextResponse.json({
      success: true,
      message: "Selected items deleted. Historical orders remain intact.",
      data: result,
    });
  } catch (error) {
    console.error("DELETE /api/admin/products error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to delete selected items" },
      { status: 500 }
    );
  }
}
