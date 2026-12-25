import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { apiRequest } from "../../api/auth.js";
import { useAuth } from "../../context/AuthContext.jsx";

const categoryOptions = [
  { value: "groceries", label: "Groceries" },
  { value: "household_supplies", label: "Household supplies" }
];
const unitOptions = [
  { value: "crate", label: "crate" },
  { value: "dozen", label: "dozen" },
  { value: "litre", label: "litre" }
];
const productFormSchema = z
  .object({
    name: z.string().trim().min(2, "Add a product name.").max(160),
    description: z.string().max(1000).optional(),
    category: z.enum(["groceries", "household_supplies"]),
    unit: z.enum(["crate", "dozen", "litre"]),
    priceInRupees: z.number().positive("Add a price above zero.").max(1000000),
    stockQuantity: z.number().min(0, "Stock cannot be below zero.").max(100000),
    reorderThreshold: z.number().min(0, "Threshold cannot be below zero.").max(100000)
  })
  .superRefine((product, context) => {
    if (product.unit !== "litre") {
      for (const field of ["stockQuantity", "reorderThreshold"]) {
        if (!Number.isInteger(product[field])) {
          context.addIssue({
            code: "custom",
            path: [field],
            message: `${product.unit} quantities should be whole numbers.`
          });
        }
      }
    }
    if (Math.abs(product.priceInRupees * 100 - Math.round(product.priceInRupees * 100)) > 0.000001) {
      context.addIssue({
        code: "custom",
        path: ["priceInRupees"],
        message: "Use no more than two decimal places."
      });
    }
  });

function formatPrice(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(value);
}

function FormField({ label, error, className = "", children, ...props }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{label}</span>
      {children || (
        <input
          className="min-h-12 w-full rounded-xl border border-sutra-line bg-white px-3 text-base text-sutra-ink outline-none focus:border-sutra-leaf focus:ring-4 focus:ring-sutra-leaf/10"
          {...props}
        />
      )}
      {error ? <span className="mt-1 block text-sm text-red-700">{error}</span> : null}
    </label>
  );
}

function ProductForm({ editingProduct, onCancelEdit, onSave, saving }) {
  const form = useForm({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      name: "",
      description: "",
      category: "groceries",
      unit: "crate",
      priceInRupees: undefined,
      stockQuantity: 0,
      reorderThreshold: 0
    }
  });
  const errors = form.formState.errors;

  useEffect(() => {
    if (editingProduct) {
      form.reset({
        name: editingProduct.name,
        description: editingProduct.description || "",
        category: editingProduct.category,
        unit: editingProduct.unit,
        priceInRupees: editingProduct.priceInRupees,
        stockQuantity: editingProduct.stockQuantity,
        reorderThreshold: editingProduct.reorderThreshold
      });
    } else {
      form.reset({
        name: "",
        description: "",
        category: "groceries",
        unit: "crate",
        priceInRupees: undefined,
        stockQuantity: 0,
        reorderThreshold: 0
      });
    }
  }, [editingProduct, form.reset]);

  async function submit(data) {
    await onSave(data);
  }

  return (
    <form className="space-y-4" onSubmit={form.handleSubmit(submit)}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Product name"
          placeholder="For example, apples"
          error={errors.name?.message}
          {...form.register("name")}
        />
        <FormField label="Category" error={errors.category?.message}>
          <select
            className="min-h-12 w-full rounded-xl border border-sutra-line bg-white px-3 text-base text-sutra-ink outline-none focus:border-sutra-leaf focus:ring-4 focus:ring-sutra-leaf/10"
            {...form.register("category")}
          >
            {categoryOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Sold by" error={errors.unit?.message}>
          <select
            className="min-h-12 w-full rounded-xl border border-sutra-line bg-white px-3 text-base text-sutra-ink outline-none focus:border-sutra-leaf focus:ring-4 focus:ring-sutra-leaf/10"
            {...form.register("unit")}
          >
            {unitOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField
          label="Price per unit (₹)"
          type="number"
          min="0.01"
          max="1000000"
          step="0.01"
          error={errors.priceInRupees?.message}
          {...form.register("priceInRupees", { valueAsNumber: true })}
        />
        <FormField
          label="Available stock"
          type="number"
          min="0"
          max="100000"
          step={form.watch("unit") === "litre" ? "0.01" : "1"}
          error={errors.stockQuantity?.message}
          {...form.register("stockQuantity", { valueAsNumber: true })}
        />
        <FormField
          label="Let me know when stock reaches"
          type="number"
          min="0"
          max="100000"
          step={form.watch("unit") === "litre" ? "0.01" : "1"}
          error={errors.reorderThreshold?.message}
          {...form.register("reorderThreshold", { valueAsNumber: true })}
        />
      </div>
      <FormField
        label="A few helpful details (optional)"
        placeholder="Add a short description"
        error={errors.description?.message}
        {...form.register("description")}
      />
      <p className="text-sm text-sutra-muted">
        Litres can use decimal quantities; crates and dozens use whole numbers.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          className="min-h-12 flex-1 rounded-xl bg-sutra-leaf px-5 font-semibold text-white hover:bg-sutra-leaf-dark disabled:opacity-60"
          type="submit"
          disabled={saving}
        >
          {saving ? "Saving…" : editingProduct ? "Save changes" : "Add product"}
        </button>
        {editingProduct ? (
          <button
            className="min-h-12 rounded-xl border border-sutra-line px-5 font-semibold text-sutra-leaf hover:bg-sutra-paper"
            type="button"
            onClick={() => {
              form.reset({
                name: "",
                description: "",
                category: "groceries",
                unit: "crate",
                priceInRupees: undefined,
                stockQuantity: 0,
                reorderThreshold: 0
              });
              onCancelEdit();
            }}
          >
            Stop editing
          </button>
        ) : null}
      </div>
    </form>
  );
}

function ProductCard({
  product,
  mode,
  canOrder,
  quantity,
  onQuantityChange,
  onOrder,
  onEdit,
  onArchive,
  onRestore,
  ordering,
  archiving
}) {
  const category = categoryOptions.find((option) => option.value === product.category)?.label || product.category;

  return (
    <article className="rounded-2xl border border-sutra-line bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-lg font-semibold text-sutra-ink">{product.name}</h3>
          <p className="mt-1 text-sm text-sutra-muted">
            {category} · sold by the {product.unit}
          </p>
        </div>
        {mode === "inventory" ? (
          <span
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
              !product.isActive
                ? "bg-slate-100 text-slate-600"
                : product.isLowStock
                  ? "bg-amber-100 text-amber-900"
                  : "bg-emerald-100 text-emerald-900"
            }`}
          >
            {!product.isActive ? "Archived" : product.isLowStock ? "Running low" : "In stock"}
          </span>
        ) : null}
      </div>
      {product.description ? <p className="mt-3 text-sm leading-6 text-sutra-muted">{product.description}</p> : null}
      <p className="mt-4 text-xl font-semibold text-sutra-ink">
        {formatPrice(product.priceInRupees)}
        <span className="text-sm font-normal text-sutra-muted"> / {product.unit}</span>
      </p>

      {mode === "inventory" ? (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-sutra-paper p-3 text-sm">
            <div>
              <dt className="text-sutra-muted">Available</dt>
              <dd className="mt-1 font-semibold text-sutra-ink">
                {product.stockQuantity} {product.unit}
              </dd>
            </div>
            <div>
              <dt className="text-sutra-muted">Alert at</dt>
              <dd className="mt-1 font-semibold text-sutra-ink">
                {product.reorderThreshold} {product.unit}
              </dd>
            </div>
          </dl>
          {product.isActive ? (
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                className="min-h-11 flex-1 rounded-xl border border-sutra-line px-3 text-sm font-semibold text-sutra-leaf hover:bg-sutra-paper"
                onClick={() => onEdit(product)}
              >
                Edit
              </button>
              <button
                type="button"
                disabled={archiving}
                className="min-h-11 flex-1 rounded-xl border border-sutra-line px-3 text-sm font-semibold text-sutra-muted hover:bg-sutra-paper"
                onClick={() => onArchive(product)}
              >
                Archive
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={archiving}
              className="mt-4 min-h-11 w-full rounded-xl border border-sutra-line px-3 text-sm font-semibold text-sutra-leaf hover:bg-sutra-paper"
              onClick={() => onRestore(product)}
            >
              Put back in marketplace
            </button>
          )}
        </>
      ) : (
        <div className="mt-3 flex items-center justify-between gap-3 text-sm text-sutra-muted">
          <span>From {product.sellerBusiness.name}</span>
          {canOrder && product.stockQuantity > 0 ? (
            <div className="flex items-center gap-2">
              <label className="sr-only" htmlFor={`quantity-${product.id}`}>
                Quantity of {product.name}
              </label>
              <input
                id={`quantity-${product.id}`}
                className="min-h-11 w-20 rounded-lg border border-sutra-line px-2 text-center text-base text-sutra-ink"
                type="number"
                min={product.unit === "litre" ? "0.01" : "1"}
                max={product.stockQuantity}
                step={product.unit === "litre" ? "0.01" : "1"}
                value={quantity}
                onChange={(event) => onQuantityChange(product.id, Number(event.target.value))}
              />
              <button
                className="min-h-11 rounded-xl bg-sutra-leaf px-3 text-sm font-semibold text-white hover:bg-sutra-leaf-dark disabled:opacity-60"
                type="button"
                disabled={ordering || quantity <= 0 || quantity > product.stockQuantity}
                onClick={() => onOrder(product)}
              >
                {ordering ? "Placing…" : "Order"}
              </button>
            </div>
          ) : (
            <span className="rounded-full bg-sutra-paper px-3 py-2 font-medium">
              {product.stockQuantity > 0 ? `${product.stockQuantity} ${product.unit} left` : "Out of stock"}
            </span>
          )}
        </div>
      )}
    </article>
  );
}

function InventoryPage() {
  const { accessToken, user } = useAuth();
  const queryClient = useQueryClient();
  const isSeller = ["supplier", "dealer"].includes(user.role);
  const canOrder = ["dealer", "retailer"].includes(user.role);
  const [view, setView] = useState(isSeller ? "inventory" : "marketplace");
  const [editingProduct, setEditingProduct] = useState(null);
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [quantities, setQuantities] = useState({});
  const [feedback, setFeedback] = useState("");
  const [actionError, setActionError] = useState("");

  const inventoryQuery = useQuery({
    queryKey: ["inventory", accessToken, showLowStockOnly],
    queryFn: () =>
      apiRequest(
        `/products/mine${showLowStockOnly ? "?lowStockOnly=true" : ""}`,
        { token: accessToken }
      ),
    enabled: isSeller && view === "inventory"
  });
  const marketplaceQuery = useQuery({
    queryKey: ["marketplace", accessToken, search, category],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (category) params.set("category", category);
      const queryString = params.toString();
      const suffix = queryString ? `?${queryString}` : "";
      return apiRequest(`/products${suffix}`, { token: accessToken });
    },
    enabled: view === "marketplace"
  });

  const saveMutation = useMutation({
    mutationFn: ({ productId, data }) =>
      apiRequest(productId ? `/products/${productId}` : "/products", {
        method: productId ? "PATCH" : "POST",
        body: data,
        token: accessToken
      }),
    onSuccess: async (_result, variables) => {
      setFeedback(variables.productId ? "Product details saved." : "Your product is now listed.");
      setActionError("");
      setEditingProduct(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["inventory"] }),
        queryClient.invalidateQueries({ queryKey: ["marketplace"] })
      ]);
    },
    onError: (error) => {
      setActionError(error.message);
      setFeedback("");
    }
  });
  const archiveMutation = useMutation({
    mutationFn: (productId) =>
      apiRequest(`/products/${productId}`, { method: "DELETE", token: accessToken }),
    onSuccess: async () => {
      setFeedback("Product archived. It will no longer appear in the marketplace.");
      setActionError("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["inventory"] }),
        queryClient.invalidateQueries({ queryKey: ["marketplace"] })
      ]);
    },
    onError: (error) => {
      setActionError(error.message);
      setFeedback("");
    }
  });
  const restoreMutation = useMutation({
    mutationFn: (productId) =>
      apiRequest(`/products/${productId}/restore`, { method: "POST", token: accessToken }),
    onSuccess: async () => {
      setFeedback("Product is back in your inventory and marketplace.");
      setActionError("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["inventory"] }),
        queryClient.invalidateQueries({ queryKey: ["marketplace"] })
      ]);
    },
    onError: (error) => {
      setActionError(error.message);
      setFeedback("");
    }
  });
  const orderMutation = useMutation({
    mutationFn: ({ product, quantity }) =>
      apiRequest("/orders", {
        method: "POST",
        body: { items: [{ productId: product.id, quantity }] },
        token: accessToken
      }),
    onSuccess: async (result) => {
      setFeedback(`Your order for ${result.order.items[0].name} is placed.`);
      setActionError("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["marketplace"] }),
        queryClient.invalidateQueries({ queryKey: ["orders"] })
      ]);
    },
    onError: (error) => {
      setActionError(error.message);
      setFeedback("");
    }
  });

  function placeSearch(event) {
    event.preventDefault();
    setSearch(searchText.trim());
  }

  async function handleSave(data) {
    setFeedback("");
    setActionError("");
    try {
      await saveMutation.mutateAsync({
        productId: editingProduct?.id,
        data: { ...data, description: data.description || "" }
      });
    } catch {
      // The mutation handler displays the server error above the form.
    }
  }

  function startEditing(product) {
    setEditingProduct(product);
    setFeedback("");
    setActionError("");
    document.getElementById("product-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const products = view === "inventory"
    ? inventoryQuery.data?.products || []
    : marketplaceQuery.data?.products || [];
  const activeQuery = view === "inventory" ? inventoryQuery : marketplaceQuery;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-sutra-leaf">{view === "inventory" ? "YOUR STOCK" : "MARKETPLACE"}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-sutra-ink">
            {view === "inventory" ? "Products and stock" : "Find products"}
          </h1>
          <p className="mt-2 max-w-xl text-base leading-6 text-sutra-muted">
            {view === "inventory"
              ? "Keep your available stock up to date. We’ll flag items that reach your alert level."
              : "See public prices from other businesses and place a simple order."}
          </p>
        </div>
        {isSeller && canOrder ? (
          <div className="flex rounded-xl bg-white p-1 shadow-sm" aria-label="Product view">
            <button
              className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${view === "inventory" ? "bg-sutra-leaf text-white" : "text-sutra-muted"}`}
              type="button"
              onClick={() => setView("inventory")}
            >
              My stock
            </button>
            <button
              className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${view === "marketplace" ? "bg-sutra-leaf text-white" : "text-sutra-muted"}`}
              type="button"
              onClick={() => setView("marketplace")}
            >
              Browse
            </button>
          </div>
        ) : null}
      </div>

      {feedback ? (
        <p role="status" className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {feedback}{" "}
          {feedback.startsWith("Your order") ? (
            <Link className="font-semibold underline" to="/app/orders">See your orders</Link>
          ) : null}
        </p>
      ) : null}
      {actionError ? (
        <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {actionError}
        </p>
      ) : null}

      {view === "inventory" && isSeller ? (
        <div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <section id="product-form" className="rounded-2xl border border-sutra-line bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-xl font-semibold text-sutra-ink">
              {editingProduct ? "Update product" : "Add a product"}
            </h2>
            <p className="mb-5 mt-2 text-sm leading-6 text-sutra-muted">
              Prices are public. Set the stock level that should remind you to reorder.
            </p>
            <ProductForm
              editingProduct={editingProduct}
              onCancelEdit={() => setEditingProduct(null)}
              onSave={handleSave}
              saving={saveMutation.isPending}
            />
          </section>

          <section>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-sutra-ink">Your stock</h2>
                <p className="mt-1 text-sm text-sutra-muted">
                  {inventoryQuery.data
                    ? `${inventoryQuery.data.lowStockCount} ${inventoryQuery.data.lowStockCount === 1 ? "product needs" : "products need"} a stock check`
                    : "Your active and archived products"}
                </p>
              </div>
              <button
                className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${
                  showLowStockOnly
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-sutra-line bg-white text-sutra-leaf"
                }`}
                type="button"
                onClick={() => setShowLowStockOnly((value) => !value)}
              >
                {showLowStockOnly ? "Show all products" : "Show low stock"}
              </button>
            </div>
            <ProductResults
              query={activeQuery}
              products={products}
              mode="inventory"
              onEdit={startEditing}
              onArchive={(product) => archiveMutation.mutate(product.id)}
              onRestore={(product) => restoreMutation.mutate(product.id)}
              archiving={archiveMutation.isPending || restoreMutation.isPending}
            />
          </section>
        </div>
      ) : (
        <section className="mt-7">
          <form className="grid gap-3 rounded-2xl border border-sutra-line bg-white p-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end" onSubmit={placeSearch}>
            <FormField
              label="Search products"
              placeholder="Try rice, soap, or tea"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
            />
            <FormField label="Category">
              <select
                className="min-h-12 w-full rounded-xl border border-sutra-line bg-white px-3 text-base text-sutra-ink outline-none focus:border-sutra-leaf focus:ring-4 focus:ring-sutra-leaf/10"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                <option value="">All categories</option>
                {categoryOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </FormField>
            <button className="min-h-12 rounded-xl bg-sutra-leaf px-5 font-semibold text-white hover:bg-sutra-leaf-dark" type="submit">
              Find products
            </button>
          </form>

          <ProductResults
            query={marketplaceQuery}
            products={products}
            mode="marketplace"
            canOrder={canOrder}
            quantities={quantities}
            onQuantityChange={(id, value) => setQuantities((current) => ({ ...current, [id]: value }))}
            onOrder={(product) =>
              orderMutation.mutate({
                product,
                quantity: quantities[product.id] ?? (product.unit === "litre" ? 1 : 1)
              })
            }
            ordering={orderMutation.isPending}
          />
        </section>
      )}
    </main>
  );
}

function ProductResults({
  query,
  products,
  mode,
  canOrder,
  onEdit,
  onArchive,
  onRestore,
  onQuantityChange,
  onOrder,
  quantities = {},
  ordering = false,
  archiving = false
}) {
  if (query.isPending) {
    return (
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {[1, 2, 3, 4].map((item) => (
          <div className="h-52 animate-pulse rounded-2xl bg-slate-200/70" key={item} />
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        {query.error.message}{" "}
        <button className="font-semibold underline" type="button" onClick={() => query.refetch()}>
          Try again
        </button>
      </p>
    );
  }
  if (products.length === 0) {
    return (
      <div className="mt-5 rounded-2xl border border-dashed border-sutra-line bg-white p-8 text-center">
        <h3 className="font-semibold text-sutra-ink">
          {mode === "inventory" ? "No products here yet" : "No products found"}
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-sutra-muted">
          {mode === "inventory"
            ? "Add your first product and keep its stock close at hand."
            : "Try another search or category. New listings will show up here."}
        </p>
      </div>
    );
  }

  return (
    <div className="mt-5 grid gap-4 sm:grid-cols-2">
      {products.map((product) => (
        <ProductCard
          key={product.id}
          product={product}
          mode={mode}
          canOrder={canOrder}
          quantity={quantities[product.id] ?? 1}
          onQuantityChange={onQuantityChange}
          onOrder={onOrder}
          onEdit={onEdit}
          onArchive={onArchive}
          onRestore={onRestore}
          ordering={ordering}
          archiving={archiving}
        />
      ))}
    </div>
  );
}

export default InventoryPage;
