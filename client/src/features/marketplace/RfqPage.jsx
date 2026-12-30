import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { apiRequest } from "../../api/auth.js";
import { useAuth } from "../../context/AuthContext.jsx";

const money = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(amount);

const requestFormSchema = z
  .object({
    title: z.string().trim().min(2, "Tell suppliers what you need.").max(160),
    description: z.string().max(1000).optional(),
    category: z.enum(["groceries", "household_supplies"]),
    unit: z.enum(["crate", "dozen", "litre"]),
    quantity: z.coerce.number().positive().max(100000),
    requiredBy: z.string().optional()
  })
  .superRefine((values, context) => {
    if (values.unit !== "litre" && !Number.isInteger(values.quantity)) {
      context.addIssue({
        code: "custom",
        path: ["quantity"],
        message: `${values.unit === "crate" ? "Crates" : "Dozens"} quantities must be whole numbers.`
      });
    }
  });

const supplierQuoteSchema = z.object({
  productId: z.string().regex(/^[a-f\d]{24}$/i, "Choose one of your products."),
  unitPriceInRupees: z.coerce.number().positive().max(1000000),
  deliveryDays: z.coerce.number().int().min(1).max(30),
  message: z.string().max(500).optional()
});

function RequestForm({ onCreated }) {
  const { accessToken } = useAuth();
  const { t } = useTranslation();
  const [errorMessage, setErrorMessage] = useState("");
  const form = useForm({
    resolver: zodResolver(requestFormSchema),
    defaultValues: { category: "groceries", unit: "crate", quantity: 1 }
  });
  const mutation = useMutation({
    mutationFn: (values) => {
      const { requiredBy, ...request } = values;
      return apiRequest("/quotes/requests", {
        method: "POST",
        token: accessToken,
        body: {
          ...request,
          requiredBy: requiredBy ? new Date(`${requiredBy}T23:59:59.000Z`).toISOString() : undefined
        }
      });
    },
    onSuccess: async ({ request }) => {
      form.reset({ category: "groceries", unit: "crate", quantity: 1 });
      setErrorMessage("");
      await onCreated(request);
    },
    onError: (error) =>
      setErrorMessage(
        error.details?.map((detail) => detail.message).join(" ") || error.message
      )
  });
  const errors = form.formState.errors;

  return (
    <form
      className="rounded-2xl border border-sutra-line bg-white p-5 shadow-sm sm:p-6"
      onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
    >
      <h2 className="text-lg font-semibold text-sutra-ink">{t("quotes.need")}</h2>
      <p className="mt-1 text-sm leading-6 text-sutra-muted">Suppliers can send you offers. Requests close automatically after 3 days.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{t("quotes.requirement")}</span>
          <input className="min-h-12 w-full rounded-xl border border-sutra-line px-3 text-base" placeholder="For example, Basmati rice" {...form.register("title")} />
          {errors.title ? <span className="mt-1 block text-sm text-red-700">{errors.title.message}</span> : null}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{t("quotes.category")}</span>
          <select className="min-h-12 w-full rounded-xl border border-sutra-line bg-white px-3 text-base" {...form.register("category")}>
            <option value="groceries">{t("quotes.groceries")}</option>
            <option value="household_supplies">{t("quotes.household")}</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{t("quotes.unit")}</span>
          <select className="min-h-12 w-full rounded-xl border border-sutra-line bg-white px-3 text-base" {...form.register("unit")}>
            <option value="crate">{t("quotes.crates")}</option>
            <option value="dozen">{t("quotes.dozen")}</option>
            <option value="litre">{t("quotes.litres")}</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{t("quotes.quantity")}</span>
          <input className="min-h-12 w-full rounded-xl border border-sutra-line px-3 text-base" type="number" min="0.001" step={form.watch("unit") === "litre" ? "0.001" : "1"} {...form.register("quantity")} />
          {errors.quantity ? <span className="mt-1 block text-sm text-red-700">{errors.quantity.message}</span> : null}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{t("quotes.needBy")}</span>
          <input className="min-h-12 w-full rounded-xl border border-sutra-line px-3 text-base" type="date" {...form.register("requiredBy")} />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{t("quotes.description")}</span>
          <textarea className="min-h-20 w-full rounded-xl border border-sutra-line p-3 text-base" maxLength={1000} placeholder={t("quotes.descriptionPlaceholder")} {...form.register("description")} />
        </label>
      </div>
      {errorMessage ? <p role="alert" className="mt-3 text-sm text-red-700">{errorMessage}</p> : null}
      <button className="mt-4 min-h-12 w-full rounded-xl bg-sutra-leaf px-5 font-semibold text-white hover:bg-sutra-leaf-dark disabled:opacity-60" type="submit" disabled={mutation.isPending}>
        {mutation.isPending ? t("quotes.submitting") : t("quotes.post")}
      </button>
    </form>
  );
}

function QuoteComparison({ request, onAccepted }) {
  const { accessToken } = useAuth();
  const { t } = useTranslation();
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const queryClient = useQueryClient();
  const quotesQuery = useQuery({
    queryKey: ["rfq-quotes", accessToken, request.id],
    queryFn: () => apiRequest(`/quotes/requests/${request.id}/quotes`, { token: accessToken })
  });
  const acceptMutation = useMutation({
    mutationFn: (quoteId) =>
      apiRequest(`/quotes/requests/${request.id}/quotes/${quoteId}/accept`, {
        method: "POST",
        token: accessToken,
        body: {}
      }),
    onSuccess: async (result) => {
      setMessage(t("quotes.accepted"));
      setErrorMessage("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["rfq-mine"] }),
        queryClient.invalidateQueries({ queryKey: ["orders"] }),
        queryClient.invalidateQueries({ queryKey: ["inventory"] })
      ]);
      onAccepted(result.order);
    },
    onError: (error) => setErrorMessage(error.message)
  });

  if (quotesQuery.isPending) {
    return <div className="mt-4 h-20 animate-pulse rounded-xl bg-slate-200/70" />;
  }
  if (quotesQuery.isError) {
    return <p role="alert" className="mt-3 text-sm text-red-700">{quotesQuery.error.message}</p>;
  }
  const quotes = quotesQuery.data.quotes;

  return (
    <div className="mt-4 space-y-3">
      {message ? <p role="status" className="text-sm text-emerald-800">{message}</p> : null}
      {errorMessage ? <p role="alert" className="text-sm text-red-700">{errorMessage}</p> : null}
      {quotes.length === 0 ? (
        <p className="rounded-xl bg-sutra-paper p-4 text-sm text-sutra-muted">{t("quotes.noOffers")}</p>
      ) : quotes.map((quote) => (
        <article className="rounded-xl border border-sutra-line p-4" key={quote.id}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h4 className="font-semibold text-sutra-ink">{quote.supplierBusiness.name}</h4>
              <p className="mt-1 text-sm text-sutra-muted">{quote.product.name} · {t("quotes.deliveryDays", { count: quote.deliveryDays })}</p>
              <BusinessTrustBadge businessId={quote.supplierBusiness.id} />
            </div>
            <p className="text-lg font-semibold text-sutra-ink">{money(quote.unitPriceInRupees * request.quantity)}</p>
          </div>
          {quote.message ? <p className="mt-3 text-sm leading-6 text-sutra-muted">{quote.message}</p> : null}
          {request.status === "open" && quote.status === "submitted" ? (
            <button className="mt-3 min-h-11 w-full rounded-xl bg-sutra-leaf px-4 font-semibold text-white hover:bg-sutra-leaf-dark disabled:opacity-60" type="button" disabled={acceptMutation.isPending} onClick={() => acceptMutation.mutate(quote.id)}>
              {acceptMutation.isPending ? t("quotes.accepting") : t("quotes.acceptOffer")}
            </button>
          ) : quote.status === "accepted" ? (
            <p className="mt-3 text-sm font-semibold text-emerald-800">{t("quotes.acceptedStatus")}</p>
          ) : null}
        </article>
      ))}
    </div>
  );
}

function BusinessTrustBadge({ businessId }) {
  const { accessToken } = useAuth();
  const { t } = useTranslation();
  const reputationQuery = useQuery({
    queryKey: ["business-reputation", accessToken, businessId],
    queryFn: () => apiRequest(`/business/${businessId}/reputation`, { token: accessToken })
  });
  if (reputationQuery.isError) {
    return <p className="mt-1 text-sm text-sutra-muted">{t("quotes.trustUnavailable")}</p>;
  }
  const reputation = reputationQuery.data?.reputation;
  if (!reputation) {
    return <p className="mt-1 text-sm text-sutra-muted">{t("quotes.trustNew")}</p>;
  }
  const score = reputation.trustScore.score;
  const trustLabel =
    score === null
      ? t("reputation.building")
      : score >= 90
        ? t("reputation.great")
        : score >= 75
          ? t("reputation.trusted")
          : t("reputation.growing");

  return (
    <p className="mt-1 text-sm text-sutra-muted">
      {score === null ? trustLabel : t("reputation.score", { score, label: trustLabel })}
      {reputation.reviews.count
        ? ` · ${t("reputation.rating", { rating: reputation.reviews.averageRating, count: reputation.reviews.count })}`
        : ""}
    </p>
  );
}

function BuyerRequestCard({ request, onAccepted }) {
  const { t, i18n } = useTranslation();
  const [showQuotes, setShowQuotes] = useState(false);

  return (
    <article className="rounded-2xl border border-sutra-line bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-sutra-ink">{request.title}</h3>
          <p className="mt-1 text-sm text-sutra-muted">{request.quantity} {t(`quotes.units.${request.unit}`)} · {t(`quotes.categories.${request.category}`)}</p>
        </div>
        <span className="rounded-full bg-sutra-paper px-3 py-1.5 text-xs font-semibold text-sutra-leaf">{t(`quotes.statuses.${request.status}`)}</span>
      </div>
      {request.description ? <p className="mt-3 text-sm leading-6 text-sutra-muted">{request.description}</p> : null}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-sutra-line pt-4">
        <p className="text-sm text-sutra-muted">
          {t("quotes.offerCount", { count: request.quoteCount })}
          {request.status === "open" ? ` · ${t("quotes.closes", { date: new Intl.DateTimeFormat(i18n.language === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium" }).format(new Date(request.expiresAt)) })}` : ""}
        </p>
        <div className="flex items-center gap-2">
          {request.orderId ? <Link className="min-h-10 rounded-lg px-3 py-2 text-sm font-semibold text-sutra-leaf hover:bg-sutra-paper" to="/app/orders">{t("quotes.seeOrder")}</Link> : null}
          <button className="min-h-10 rounded-lg px-3 py-2 text-sm font-semibold text-sutra-leaf hover:bg-sutra-paper" type="button" onClick={() => setShowQuotes((current) => !current)}>
            {showQuotes ? t("quotes.hideOffers") : t("quotes.compare")}
          </button>
        </div>
      </div>
      {showQuotes ? <QuoteComparison request={request} onAccepted={onAccepted} /> : null}
    </article>
  );
}

function SupplierRequestCard({ request, products, onQuoted }) {
  const { accessToken } = useAuth();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const form = useForm({
    resolver: zodResolver(supplierQuoteSchema),
    defaultValues: { deliveryDays: 2, unitPriceInRupees: 0 }
  });
  const quoteMutation = useMutation({
    mutationFn: (values) =>
      apiRequest(`/quotes/requests/${request.id}/quotes`, {
        method: "POST",
        token: accessToken,
        body: values
      }),
    onSuccess: async () => {
      setErrorMessage("");
      setOpen(false);
      await onQuoted();
    },
    onError: (error) => setErrorMessage(error.message)
  });
  const matchingProducts = products.filter(
    (product) => product.category === request.category && product.unit === request.unit && product.isActive
  );

  return (
    <article className="rounded-2xl border border-sutra-line bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-sutra-ink">{request.title}</h3>
          <p className="mt-1 text-sm text-sutra-muted">{request.quantity} {t(`quotes.units.${request.unit}`)} · {t(`quotes.categories.${request.category}`)}</p>
        </div>
        <p className="text-sm font-medium text-sutra-muted">{request.buyerBusiness.name}{request.buyerBusiness.city ? ` · ${request.buyerBusiness.city}` : ""}</p>
      </div>
      {request.description ? <p className="mt-3 text-sm leading-6 text-sutra-muted">{request.description}</p> : null}
      {request.requiredBy ? <p className="mt-2 text-sm text-sutra-muted">{t("quotes.needByDate", { date: new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(request.requiredBy)) })}</p> : null}
      {request.myQuote ? (
        <p className="mt-4 rounded-lg bg-sutra-paper px-3 py-2 text-sm text-sutra-muted">
          {t("quotes.myOffer", { status: t(`quotes.quoteStatuses.${request.myQuote.status}`) })}
        </p>
      ) : (
        <button className="mt-4 min-h-11 rounded-xl border border-sutra-line px-4 text-sm font-semibold text-sutra-leaf hover:bg-sutra-paper" type="button" onClick={() => setOpen((current) => !current)}>
          {open ? t("common.close") : t("quotes.sendOffer")}
        </button>
      )}
      {open ? (
        <form className="mt-4 grid gap-3 border-t border-sutra-line pt-4 sm:grid-cols-2" onSubmit={form.handleSubmit((values) => quoteMutation.mutate(values))}>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{t("quotes.matchingProduct")}</span>
            <select className="min-h-12 w-full rounded-xl border border-sutra-line bg-white px-3 text-base" {...form.register("productId")}>
              <option value="">{t("quotes.chooseProduct")}</option>
              {matchingProducts.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.stockQuantity} available</option>)}
            </select>
            {form.formState.errors.productId ? <span className="mt-1 block text-sm text-red-700">{form.formState.errors.productId.message}</span> : null}
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{t("quotes.pricePer", { unit: t(`quotes.units.${request.unit}`) })}</span>
            <input className="min-h-12 w-full rounded-xl border border-sutra-line px-3 text-base" type="number" min="0.01" step="0.01" {...form.register("unitPriceInRupees")} />
            {form.formState.errors.unitPriceInRupees ? <span className="mt-1 block text-sm text-red-700">{form.formState.errors.unitPriceInRupees.message}</span> : null}
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{t("quotes.deliveryInDays")}</span>
            <input className="min-h-12 w-full rounded-xl border border-sutra-line px-3 text-base" type="number" min="1" max="30" step="1" {...form.register("deliveryDays")} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{t("quotes.note")}</span>
            <input className="min-h-12 w-full rounded-xl border border-sutra-line px-3 text-base" maxLength={500} placeholder={t("quotes.notePlaceholder")} {...form.register("message")} />
          </label>
          {matchingProducts.length === 0 ? <p className="text-sm text-amber-800 sm:col-span-2">{t("quotes.noMatchingProducts")}</p> : null}
          {errorMessage ? <p role="alert" className="text-sm text-red-700 sm:col-span-2">{errorMessage}</p> : null}
          <button className="min-h-12 rounded-xl bg-sutra-leaf px-4 font-semibold text-white hover:bg-sutra-leaf-dark disabled:opacity-60 sm:col-span-2" type="submit" disabled={quoteMutation.isPending || matchingProducts.length === 0}>
            {quoteMutation.isPending ? t("quotes.sendingOffer") : t("quotes.sendOffer")}
          </button>
        </form>
      ) : null}
    </article>
  );
}

function RfqPage() {
  const { accessToken, user } = useAuth();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const isBuyer = ["dealer", "retailer"].includes(user.role);
  const isSupplier = ["supplier", "dealer"].includes(user.role);
  const mineQuery = useQuery({
    queryKey: ["rfq-mine", accessToken],
    queryFn: () => apiRequest("/quotes/requests/mine", { token: accessToken }),
    enabled: isBuyer
  });
  const marketplaceQuery = useQuery({
    queryKey: ["rfq-marketplace", accessToken],
    queryFn: () => apiRequest("/quotes/requests/marketplace", { token: accessToken }),
    enabled: isSupplier
  });
  const inventoryQuery = useQuery({
    queryKey: ["inventory", accessToken, false],
    queryFn: () => apiRequest("/products/mine", { token: accessToken }),
    enabled: isSupplier
  });

  async function refreshRequests() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["rfq-mine"] }),
      queryClient.invalidateQueries({ queryKey: ["rfq-marketplace"] })
    ]);
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <p className="text-sm font-semibold text-sutra-leaf">{t("quotes.eyebrow")}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-sutra-ink">{t("quotes.title")}</h1>
      <p className="mt-2 text-base leading-6 text-sutra-muted">{t("quotes.intro")}</p>

      {isBuyer ? (
        <section className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.2fr)]">
          <RequestForm onCreated={refreshRequests} />
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-sutra-ink">{t("quotes.requests")}</h2>
            {mineQuery.isPending ? <div className="h-48 animate-pulse rounded-2xl bg-slate-200/70" /> : null}
            {mineQuery.isError ? <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{mineQuery.error.message}</p> : null}
            {mineQuery.data?.requests.length === 0 ? <p className="rounded-2xl border border-dashed border-sutra-line bg-white p-6 text-sm text-sutra-muted">{t("quotes.emptyBuyer")}</p> : null}
            {mineQuery.data?.requests.map((request) => <BuyerRequestCard key={request.id} request={request} onAccepted={refreshRequests} />)}
          </div>
        </section>
      ) : null}

      {isSupplier ? (
        <section className="mt-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-sutra-ink">{t("quotes.marketplace")}</h2>
              <p className="mt-1 text-sm text-sutra-muted">{t("quotes.private")}</p>
            </div>
          </div>
          {marketplaceQuery.isPending || inventoryQuery.isPending ? (
            <div className="mt-4 grid gap-4 md:grid-cols-2">{[1, 2].map((item) => <div className="h-48 animate-pulse rounded-2xl bg-slate-200/70" key={item} />)}</div>
          ) : null}
          {marketplaceQuery.isError || inventoryQuery.isError ? (
            <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{marketplaceQuery.error?.message || inventoryQuery.error?.message}</p>
          ) : null}
          {marketplaceQuery.data?.requests.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-sutra-line bg-white p-6 text-sm text-sutra-muted">{t("quotes.emptySupplier")}</p>
          ) : null}
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {marketplaceQuery.data?.requests.map((request) => (
              <SupplierRequestCard
                key={request.id}
                request={request}
                products={inventoryQuery.data?.products || []}
                onQuoted={refreshRequests}
              />
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}

export default RfqPage;
