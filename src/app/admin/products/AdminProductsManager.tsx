"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  Package,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type BrandKey = "MEESHO" | "VALMO" | "PLAIN_POLY";

type CategoryOption = {
  id: string;
  name: string;
  slug: string;
};

type AdminVariant = {
  id: string;
  name: string;
  size: string | null;
  unit: string | null;
  sku: string;
  price: number | string;
  isActive: boolean;
  isOutOfStock: boolean;
  inventory: {
    quantity: number;
    reserved: number;
  } | null;
};

type AdminProduct = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  brand: BrandKey | null;
  status: "DRAFT" | "ACTIVE" | "INACTIVE" | "OUT_OF_STOCK";
  categoryId: string;
  category: {
    id: string;
    name: string;
    slug: string;
  };
  productimage: {
    id: string;
    url: string;
    altText: string | null;
  }[];
  productvariant: AdminVariant[];
};

type NewVariantRow = {
  name: string;
  size: string;
  sku: string;
  price: string;
  unit: string;
  quantity: string;
};

const BRAND_OPTIONS: { value: BrandKey; label: string }[] = [
  { value: "MEESHO", label: "Meesho" },
  { value: "VALMO", label: "Valmo" },
  { value: "PLAIN_POLY", label: "Plain Poly" },
];

const inputClass =
  "w-full rounded-xl border border-[#0E1B4D]/15 bg-white px-4 py-2.5 text-sm text-[#0E1B4D] placeholder:text-[#97A0AC] outline-none transition focus:border-[#3D3FA1] focus:ring-2 focus:ring-[#3D3FA1]/15";

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function AdminProductsManager({
  categories,
}: {
  categories: CategoryOption[];
}) {
  const [selectedBrand, setSelectedBrand] = useState<BrandKey>("MEESHO");
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  // Expanded products to show size/pack variants
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Multi-select checkboxes
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [selectedVariantIds, setSelectedVariantIds] = useState<string[]>([]);

  // Action busy states
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  // Edit description & rate states
  const [editingDescProductId, setEditingDescProductId] = useState<
    string | null
  >(null);
  const [draftDescription, setDraftDescription] = useState("");
  const [editingPriceVariantId, setEditingPriceVariantId] = useState<
    string | null
  >(null);
  const [draftPrice, setDraftPrice] = useState("");
  const [savingEditKey, setSavingEditKey] = useState<string | null>(null);

  // Add Product modal state
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [addError, setAddError] = useState("");
  const [newName, setNewName] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [newBrand, setNewBrand] = useState<BrandKey>("MEESHO");
  const [newCategoryId, setNewCategoryId] = useState(categories[0]?.id ?? "");
  const [newDescription, setNewDescription] = useState("");
  const [newImageUrl, setNewImageUrl] = useState("");
  const [newStatus, setNewStatus] = useState<"ACTIVE" | "OUT_OF_STOCK">("ACTIVE");
  const [newVariants, setNewVariants] = useState<NewVariantRow[]>([
    { name: "", size: "", sku: "", price: "", unit: "pcs", quantity: "1000" },
  ]);

  const loadProducts = useCallback(async (brand: BrandKey) => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(`/api/admin/products?brand=${brand}`, {
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to load products");
      }

      const list: AdminProduct[] = result.products || [];
      setProducts(list);

      // Expand all loaded products by default so sizes/packs are immediately visible
      const expanded: Record<string, boolean> = {};
      for (const item of list) {
        expanded[item.id] = true;
      }
      setExpandedIds(expanded);
      setSelectedProductIds([]);
      setSelectedVariantIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load products");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetch(`/api/admin/products?brand=${selectedBrand}`, {
      cache: "no-store",
    })
      .then((res) =>
        res.json().then((result) => ({ ok: res.ok, result }))
      )
      .then(({ ok, result }) => {
        if (cancelled) return;

        if (!ok || !result?.success) {
          throw new Error(result?.message || "Failed to load products");
        }

        const list: AdminProduct[] = result.products || [];
        setProducts(list);

        const expanded: Record<string, boolean> = {};
        for (const item of list) {
          expanded[item.id] = true;
        }
        setExpandedIds(expanded);
        setSelectedProductIds([]);
        setSelectedVariantIds([]);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load products"
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedBrand]);

  const totalSelectedCount =
    selectedProductIds.length + selectedVariantIds.length;

  const selectedSummaryNames = useMemo(() => {
    const names: string[] = [];

    for (const product of products) {
      if (selectedProductIds.includes(product.id)) {
        names.push(`${product.name} (entire product)`);
      } else {
        for (const variant of product.productvariant) {
          if (selectedVariantIds.includes(variant.id)) {
            names.push(`${product.name} — ${variant.name}`);
          }
        }
      }
    }

    return names;
  }, [products, selectedProductIds, selectedVariantIds]);

  function toggleExpand(productId: string) {
    setExpandedIds((prev) => ({
      ...prev,
      [productId]: !prev[productId],
    }));
  }

  function toggleProductSelection(productId: string) {
    setSelectedProductIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  }

  function toggleVariantSelection(variantId: string) {
    setSelectedVariantIds((prev) =>
      prev.includes(variantId)
        ? prev.filter((id) => id !== variantId)
        : [...prev, variantId]
    );
  }

  async function handleToggleProductStock(product: AdminProduct) {
    const nextOutOfStock = product.status !== "OUT_OF_STOCK";

    try {
      setTogglingKey(`product:${product.id}`);
      setError("");
      setFeedback("");

      const response = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          outOfStock: nextOutOfStock,
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to update stock status");
      }

      setFeedback(result.message || "Stock status updated");
      await loadProducts(selectedBrand);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update stock status"
      );
    } finally {
      setTogglingKey(null);
    }
  }

  async function handleToggleVariantStock(variant: AdminVariant) {
    const nextOutOfStock = !variant.isOutOfStock;

    try {
      setTogglingKey(`variant:${variant.id}`);
      setError("");
      setFeedback("");

      const response = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          variantId: variant.id,
          outOfStock: nextOutOfStock,
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to update size stock status");
      }

      setFeedback(result.message || "Size stock status updated");
      await loadProducts(selectedBrand);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update size stock status"
      );
    } finally {
      setTogglingKey(null);
    }
  }

  async function handleSaveDescription(productId: string) {
    try {
      setSavingEditKey(`desc:${productId}`);
      setError("");
      setFeedback("");

      const response = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          description: draftDescription,
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to update description");
      }

      setEditingDescProductId(null);
      setFeedback("Product description updated.");
      await loadProducts(selectedBrand);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update description"
      );
    } finally {
      setSavingEditKey(null);
    }
  }

  async function handleSaveRate(variantId: string) {
    const parsedPrice = Number(draftPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError("Please enter a valid non-negative rate.");
      return;
    }

    try {
      setSavingEditKey(`rate:${variantId}`);
      setError("");
      setFeedback("");

      const response = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          variantId,
          price: parsedPrice,
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to update rate");
      }

      setEditingPriceVariantId(null);
      setFeedback("Rate updated successfully.");
      await loadProducts(selectedBrand);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update rate");
    } finally {
      setSavingEditKey(null);
    }
  }

  async function handleConfirmDelete() {
    if (totalSelectedCount === 0) {
      return;
    }

    try {
      setDeleting(true);
      setError("");
      setFeedback("");

      // Avoid double-sending variants that belong to an already-selected product
      const productIdSet = new Set(selectedProductIds);
      const standaloneVariantIds = selectedVariantIds.filter((variantId) => {
        const owner = products.find((p) =>
          p.productvariant.some((v) => v.id === variantId)
        );
        return owner ? !productIdSet.has(owner.id) : true;
      });

      const response = await fetch("/api/admin/products", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productIds: selectedProductIds,
          variantIds: standaloneVariantIds,
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to delete selected items");
      }

      setDeleteDialogOpen(false);
      setFeedback(
        result.message || "Selected items deleted. Old orders remain intact."
      );
      await loadProducts(selectedBrand);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete selected items"
      );
      setDeleteDialogOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  function openAddModal() {
    setNewName("");
    setNewSlug("");
    setSlugEdited(false);
    setNewBrand(selectedBrand);
    setNewCategoryId(categories[0]?.id ?? "");
    setNewDescription("");
    setNewImageUrl("");
    setNewStatus("ACTIVE");
    setNewVariants([
      { name: "", size: "", sku: "", price: "", unit: "pcs", quantity: "1000" },
    ]);
    setAddError("");
    setAddOpen(true);
  }

  function updateVariantRow(
    index: number,
    field: keyof NewVariantRow,
    value: string
  ) {
    setNewVariants((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  }

  function addVariantRow() {
    setNewVariants((prev) => [
      ...prev,
      { name: "", size: "", sku: "", price: "", unit: "pcs", quantity: "1000" },
    ]);
  }

  function removeVariantRow(index: number) {
    setNewVariants((prev) =>
      prev.length <= 1 ? prev : prev.filter((_, idx) => idx !== index)
    );
  }

  async function handleCreateProduct(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAddError("");

    if (!newName.trim() || !newSlug.trim() || !newCategoryId) {
      setAddError("Name, slug, and category are required.");
      return;
    }

    const parsedVariants = newVariants.map((v) => ({
      name: v.name.trim(),
      size: v.size.trim() || null,
      sku: v.sku.trim(),
      price: Number(v.price),
      unit: v.unit.trim() || null,
      quantity: Math.max(0, Math.floor(Number(v.quantity) || 0)),
      isActive: true,
      isOutOfStock: newStatus === "OUT_OF_STOCK",
    }));

    for (const variant of parsedVariants) {
      if (!variant.name || !variant.sku) {
        setAddError("Every variant requires a name and SKU.");
        return;
      }

      if (Number.isNaN(variant.price) || variant.price < 0) {
        setAddError(`Invalid price for variant "${variant.name}".`);
        return;
      }
    }

    try {
      setSaving(true);

      const response = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          slug: newSlug.trim(),
          description: newDescription.trim() || null,
          brand: newBrand,
          categoryId: newCategoryId,
          status: newStatus,
          images: newImageUrl.trim()
            ? [{ url: newImageUrl.trim(), altText: newName.trim(), sortOrder: 0 }]
            : [],
          variants: parsedVariants,
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to create product");
      }

      setAddOpen(false);
      setFeedback("Product added successfully.");

      if (newBrand !== selectedBrand) {
        setSelectedBrand(newBrand);
      } else {
        await loadProducts(selectedBrand);
      }
    } catch (err) {
      setAddError(
        err instanceof Error ? err.message : "Failed to create product"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-[calc(100vh-88px)] bg-[#F7F8FA] px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-6xl">
        {/* HEADER */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#3D3FA1]">
              Admin Portal
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#0E1B4D]">
              Product Management
            </h1>
            <p className="mt-1 text-sm text-[#6B7280]">
              Select a brand to view its website products, add new products,
              mark items In Stock or Out of Stock, or delete selected items.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {totalSelectedCount > 0 && (
              <button
                type="button"
                onClick={() => setDeleteDialogOpen(true)}
                className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-5 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-100"
              >
                <Trash2 className="h-4 w-4" />
                Delete Selected ({totalSelectedCount})
              </button>
            )}

            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 rounded-full bg-[#0E1B4D] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#3D3FA1]"
            >
              <Plus className="h-4 w-4" />
              Add Product
            </button>
          </div>
        </div>

        {/* BRAND FILTER BAR */}
        <div className="mt-8 rounded-2xl border border-[#0E1B4D]/10 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
              <label
                htmlFor="brand-select"
                className="text-sm font-semibold text-[#0E1B4D]"
              >
                Brand
              </label>

              <select
                id="brand-select"
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value as BrandKey)}
                className="h-11 min-w-[220px] rounded-xl border border-[#0E1B4D]/15 bg-white px-4 text-sm font-medium text-[#0E1B4D] outline-none transition focus:border-[#3D3FA1] focus:ring-2 focus:ring-[#3D3FA1]/15"
              >
                {BRAND_OPTIONS.map((brand) => (
                  <option key={brand.value} value={brand.value}>
                    {brand.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-sm text-[#6B7280]">
              {loading
                ? "Loading..."
                : `${products.length} product${products.length === 1 ? "" : "s"}`}
            </div>
          </div>

          {feedback && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {feedback}
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
        </div>

        {/* PRODUCTS LIST */}
        <div className="mt-6 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center rounded-2xl border border-[#0E1B4D]/10 bg-white py-16 text-sm text-[#6B7280]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading products...
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-2xl border border-[#0E1B4D]/10 bg-white px-6 py-16 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F7F8FA] text-[#3D3FA1]">
                <Package className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-[#0E1B4D]">
                No products found for{" "}
                {BRAND_OPTIONS.find((b) => b.value === selectedBrand)?.label}
              </h2>
              <p className="mt-1 text-sm text-[#6B7280]">
                Click &ldquo;Add Product&rdquo; to create one for this brand.
              </p>
            </div>
          ) : (
            products.map((product) => {
              const isExpanded = Boolean(expandedIds[product.id]);
              const isProductSelected = selectedProductIds.includes(product.id);
              const isProductOutOfStock = product.status === "OUT_OF_STOCK";

              return (
                <div
                  key={product.id}
                  className="overflow-hidden rounded-2xl border border-[#0E1B4D]/10 bg-white shadow-sm"
                >
                  {/* PRODUCT ROW */}
                  <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isProductSelected}
                        onChange={() => toggleProductSelection(product.id)}
                        aria-label={`Select ${product.name}`}
                        className="mt-1 h-4 w-4 rounded border-gray-300 accent-[#0E1B4D]"
                      />

                      <button
                        type="button"
                        onClick={() => toggleExpand(product.id)}
                        aria-label={
                          isExpanded
                            ? `Collapse ${product.name}`
                            : `Expand ${product.name}`
                        }
                        className="mt-0.5 rounded-lg p-1 text-[#6B7280] hover:bg-[#F7F8FA] hover:text-[#0E1B4D]"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </button>

                      {product.productimage[0]?.url && (
                        <img
                          src={product.productimage[0].url}
                          alt={product.name}
                          className="h-14 w-14 shrink-0 rounded-xl border border-[#0E1B4D]/10 bg-[#F7F8FA] object-contain p-1"
                        />
                      )}

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-bold text-[#0E1B4D]">
                            {product.name}
                          </h2>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              isProductOutOfStock
                                ? "bg-red-50 text-red-700 border border-red-200"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            }`}
                          >
                            {isProductOutOfStock ? "Out of Stock" : "In Stock"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#6B7280]">
                          Slug: {product.slug} · Category:{" "}
                          {product.category.name} ·{" "}
                          {product.productvariant.length} size/pack option(s)
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDescProductId(product.id);
                          setDraftDescription(product.description ?? "");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#0E1B4D]/15 bg-white px-4 py-2 text-xs font-semibold text-[#0E1B4D] transition hover:bg-[#F7F8FA]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit Description
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleProductStock(product)}
                        disabled={togglingKey === `product:${product.id}`}
                        className={`rounded-full px-4 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                          isProductOutOfStock
                            ? "bg-emerald-600 text-white hover:bg-emerald-700"
                            : "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                        }`}
                      >
                        {togglingKey === `product:${product.id}`
                          ? "Updating..."
                          : isProductOutOfStock
                            ? "Mark In Stock"
                            : "Mark Out of Stock"}
                      </button>
                    </div>
                  </div>

                  {/* PRODUCT DESCRIPTION (VIEW / INLINE EDIT) */}
                  {editingDescProductId === product.id ? (
                    <div className="border-t border-[#0E1B4D]/10 bg-[#F7F8FA]/40 px-5 py-4">
                      <label className="mb-1.5 block text-xs font-semibold text-[#0E1B4D]">
                        Product Description
                      </label>
                      <textarea
                        rows={3}
                        value={draftDescription}
                        onChange={(e) => setDraftDescription(e.target.value)}
                        placeholder="Enter product description..."
                        className={inputClass}
                      />
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveDescription(product.id)}
                          disabled={savingEditKey === `desc:${product.id}`}
                          className="rounded-full bg-[#0E1B4D] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#3D3FA1] disabled:opacity-50"
                        >
                          {savingEditKey === `desc:${product.id}`
                            ? "Saving..."
                            : "Save Description"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingDescProductId(null)}
                          className="rounded-full border border-[#0E1B4D]/15 px-4 py-1.5 text-xs font-semibold text-[#0E1B4D] hover:bg-white"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : product.description ? (
                    <div className="border-t border-[#0E1B4D]/5 px-5 py-2.5 text-xs text-[#6B7280]">
                      <span className="font-semibold text-[#0E1B4D]">
                        Description:
                      </span>{" "}
                      {product.description}
                    </div>
                  ) : null}

                  {/* EXPANDED VARIANTS / SIZES TABLE */}
                  {isExpanded && product.productvariant.length > 0 && (
                    <div className="border-t border-[#0E1B4D]/10 bg-[#F7F8FA]/60 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-[#0E1B4D]/10 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                            <th className="py-3 pl-5 pr-2 w-10">Select</th>
                            <th className="py-3 px-4">Size / Variant</th>
                            <th className="py-3 px-4">SKU</th>
                            <th className="py-3 px-4">Price</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#0E1B4D]/5 bg-white">
                          {product.productvariant.map((variant) => {
                            const variantOut =
                              isProductOutOfStock || variant.isOutOfStock;
                            const isVariantSelected =
                              selectedVariantIds.includes(variant.id);

                            return (
                              <tr
                                key={variant.id}
                                className="hover:bg-[#F7F8FA]/80"
                              >
                                <td className="py-3 pl-5 pr-2">
                                  <input
                                    type="checkbox"
                                    checked={
                                      isProductSelected || isVariantSelected
                                    }
                                    disabled={isProductSelected}
                                    onChange={() =>
                                      toggleVariantSelection(variant.id)
                                    }
                                    aria-label={`Select ${variant.name}`}
                                    className="h-4 w-4 rounded border-gray-300 accent-[#0E1B4D] disabled:opacity-50"
                                  />
                                </td>
                                <td className="py-3 px-4 font-medium text-[#0E1B4D]">
                                  {variant.name}
                                  {variant.size &&
                                    variant.size !== variant.name && (
                                      <span className="ml-2 text-xs text-[#6B7280]">
                                        ({variant.size})
                                      </span>
                                    )}
                                </td>
                                <td className="py-3 px-4 text-xs text-[#6B7280]">
                                  {variant.sku}
                                </td>
                                <td className="py-3 px-4 font-medium text-[#0E1B4D]">
                                  {editingPriceVariantId === variant.id ? (
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={draftPrice}
                                        onChange={(e) =>
                                          setDraftPrice(e.target.value)
                                        }
                                        aria-label={`Rate for ${variant.name}`}
                                        className="w-24 rounded-lg border border-[#3D3FA1] px-2 py-1 text-xs text-[#0E1B4D] outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleSaveRate(variant.id)
                                        }
                                        disabled={
                                          savingEditKey ===
                                          `rate:${variant.id}`
                                        }
                                        className="rounded-full bg-[#0E1B4D] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#3D3FA1] disabled:opacity-50"
                                      >
                                        {savingEditKey ===
                                        `rate:${variant.id}`
                                          ? "..."
                                          : "Save"}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingPriceVariantId(null)
                                        }
                                        className="rounded-full border border-[#0E1B4D]/15 px-2.5 py-1 text-[11px] font-semibold text-[#6B7280] hover:bg-[#F7F8FA]"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="inline-flex items-center gap-2">
                                      <span>
                                        ₹{Number(variant.price).toFixed(2)}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingPriceVariantId(variant.id);
                                          setDraftPrice(
                                            String(Number(variant.price))
                                          );
                                        }}
                                        aria-label={`Edit rate for ${variant.name}`}
                                        className="rounded-md p-1 text-[#6B7280] hover:bg-[#F7F8FA] hover:text-[#3D3FA1]"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4">
                                  <span
                                    className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                      variantOut
                                        ? "bg-red-50 text-red-700"
                                        : "bg-emerald-50 text-emerald-700"
                                    }`}
                                  >
                                    {isProductOutOfStock
                                      ? "Out of Stock (Product)"
                                      : variant.isOutOfStock
                                        ? "Out of Stock"
                                        : "In Stock"}
                                  </span>
                                </td>
                                <td className="py-3 px-5 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleVariantStock(variant)
                                    }
                                    disabled={
                                      togglingKey === `variant:${variant.id}`
                                    }
                                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                                      variant.isOutOfStock
                                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                                        : "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                                    }`}
                                  >
                                    {togglingKey === `variant:${variant.id}`
                                      ? "Updating..."
                                      : variant.isOutOfStock
                                        ? "Mark In Stock"
                                        : "Mark Out of Stock"}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* DELETE CONFIRMATION DIALOG */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl bg-white p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#0E1B4D]">
              Confirm Delete
            </DialogTitle>
            <DialogDescription className="text-sm text-[#6B7280]">
              Are you sure you want to delete {totalSelectedCount} selected
              item{totalSelectedCount === 1 ? "" : "s"}? They will be removed
              from the storefront, while old customer orders will continue to
              display correctly.
            </DialogDescription>
          </DialogHeader>

          <ul className="max-h-40 overflow-y-auto rounded-xl border border-[#0E1B4D]/10 bg-[#F7F8FA] p-3 text-xs text-[#0E1B4D] space-y-1">
            {selectedSummaryNames.map((label, idx) => (
              <li key={idx}>• {label}</li>
            ))}
          </ul>

          <DialogFooter className="bg-transparent border-t-0 p-0 m-0 mt-2">
            <button
              type="button"
              onClick={() => setDeleteDialogOpen(false)}
              disabled={deleting}
              className="rounded-full border border-[#0E1B4D]/20 px-5 py-2 text-sm font-semibold text-[#0E1B4D] hover:bg-[#F7F8FA]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="rounded-full bg-red-600 px-5 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {deleting ? "Deleting..." : "Yes, Delete"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ADD PRODUCT DIALOG */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-[#0E1B4D]">
              Add New Product
            </DialogTitle>
            <DialogDescription className="text-sm text-[#6B7280]">
              Add a new product under Meesho, Valmo, or Plain Poly with at least
              one size or pack variant.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateProduct} className="mt-2 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0E1B4D]">
                  Brand
                </label>
                <select
                  value={newBrand}
                  onChange={(e) => setNewBrand(e.target.value as BrandKey)}
                  className={inputClass}
                >
                  {BRAND_OPTIONS.map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0E1B4D]">
                  Category
                </label>
                <select
                  value={newCategoryId}
                  onChange={(e) => setNewCategoryId(e.target.value)}
                  className={inputClass}
                  required
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0E1B4D]">
                  Product Name
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (!slugEdited) {
                      setNewSlug(slugify(e.target.value));
                    }
                  }}
                  placeholder="e.g. Plain Poly Courier Bags"
                  className={inputClass}
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0E1B4D]">
                  Slug
                </label>
                <input
                  type="text"
                  value={newSlug}
                  onChange={(e) => {
                    setSlugEdited(true);
                    setNewSlug(slugify(e.target.value));
                  }}
                  placeholder="e.g. plain-poly-courier-bags"
                  className={inputClass}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0E1B4D]">
                  Image URL or Path (optional)
                </label>
                <input
                  type="text"
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  placeholder="/images/poly-courier-bag.png"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0E1B4D]">
                  Initial Stock Status
                </label>
                <select
                  value={newStatus}
                  onChange={(e) =>
                    setNewStatus(e.target.value as "ACTIVE" | "OUT_OF_STOCK")
                  }
                  className={inputClass}
                >
                  <option value="ACTIVE">In Stock</option>
                  <option value="OUT_OF_STOCK">Out of Stock</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0E1B4D]">
                Description (optional)
              </label>
              <textarea
                rows={2}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Product description..."
                className={inputClass}
              />
            </div>

            {/* VARIANTS */}
            <div className="rounded-xl border border-[#0E1B4D]/10 bg-[#F7F8FA] p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#0E1B4D]">
                  Sizes / Variants
                </span>
                <button
                  type="button"
                  onClick={addVariantRow}
                  className="text-xs font-semibold text-[#3D3FA1] hover:underline"
                >
                  + Add Variant
                </button>
              </div>

              <div className="space-y-3">
                {newVariants.map((variant, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-2 gap-2 rounded-xl border border-[#0E1B4D]/10 bg-white p-3 sm:grid-cols-6"
                  >
                    <input
                      type="text"
                      placeholder="Name (e.g. 10x14)"
                      value={variant.name}
                      onChange={(e) =>
                        updateVariantRow(idx, "name", e.target.value)
                      }
                      className="rounded-lg border border-[#0E1B4D]/15 px-2.5 py-2 text-xs text-[#0E1B4D] sm:col-span-2"
                      required
                    />
                    <input
                      type="text"
                      placeholder="Size"
                      value={variant.size}
                      onChange={(e) =>
                        updateVariantRow(idx, "size", e.target.value)
                      }
                      className="rounded-lg border border-[#0E1B4D]/15 px-2.5 py-2 text-xs text-[#0E1B4D]"
                    />
                    <input
                      type="text"
                      placeholder="SKU"
                      value={variant.sku}
                      onChange={(e) =>
                        updateVariantRow(idx, "sku", e.target.value)
                      }
                      className="rounded-lg border border-[#0E1B4D]/15 px-2.5 py-2 text-xs text-[#0E1B4D]"
                      required
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Price (₹)"
                      value={variant.price}
                      onChange={(e) =>
                        updateVariantRow(idx, "price", e.target.value)
                      }
                      className="rounded-lg border border-[#0E1B4D]/15 px-2.5 py-2 text-xs text-[#0E1B4D]"
                      required
                    />
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        placeholder="Qty"
                        value={variant.quantity}
                        onChange={(e) =>
                          updateVariantRow(idx, "quantity", e.target.value)
                        }
                        className="w-full rounded-lg border border-[#0E1B4D]/15 px-2.5 py-2 text-xs text-[#0E1B4D]"
                      />
                      {newVariants.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeVariantRow(idx)}
                          aria-label="Remove variant"
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {addError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {addError}
              </div>
            )}

            <DialogFooter className="bg-transparent border-t-0 p-0 m-0 pt-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                disabled={saving}
                className="rounded-full border border-[#0E1B4D]/20 px-5 py-2 text-sm font-semibold text-[#0E1B4D] hover:bg-[#F7F8FA]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-[#0E1B4D] px-6 py-2 text-sm font-semibold text-white hover:bg-[#3D3FA1] disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Product"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
}
