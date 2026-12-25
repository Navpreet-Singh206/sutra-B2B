import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { apiRequest, downloadApiFile } from "../../api/auth.js";
import { useAuth } from "../../context/AuthContext.jsx";
import OrderChat from "./OrderChat.jsx";

const statusDetails = {
  placed: { tone: "bg-sky-100 text-sky-900" },
  accepted: { tone: "bg-indigo-100 text-indigo-900" },
  packed: { tone: "bg-violet-100 text-violet-900" },
  dispatched: { tone: "bg-amber-100 text-amber-900" },
  delivered: { tone: "bg-emerald-100 text-emerald-900" },
  cancelled: { tone: "bg-slate-100 text-slate-700" }
};

const nextSellerStatus = {
  placed: { status: "accepted", label: "accept" },
  accepted: { status: "packed", label: "packed" },
  packed: { status: "dispatched", label: "onTheWay" },
  dispatched: { status: "delivered", label: "delivered" }
};

function formatPrice(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(value);
}

function OrderFeedback({ order, businessId, accessToken }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");
  const [reason, setReason] = useState("");
  const [resolution, setResolution] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const dispute = order.reputation?.dispute;
  const canResolve = dispute?.status === "open" &&
    dispute.reportedBusiness.id === businessId;

  const reviewMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/orders/${order.id}/reviews`, {
        method: "POST",
        token: accessToken,
        body: { rating: Number(rating), comment }
      }),
    onSuccess: async () => {
      setErrorMessage("");
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (error) => setErrorMessage(error.message)
  });
  const disputeMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/orders/${order.id}/disputes`, {
        method: "POST",
        token: accessToken,
        body: { reason }
      }),
    onSuccess: async () => {
      setReason("");
      setErrorMessage("");
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (error) => setErrorMessage(error.message)
  });
  const resolveMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/orders/${order.id}/disputes/resolve`, {
        method: "PATCH",
        token: accessToken,
        body: { resolution }
      }),
    onSuccess: async () => {
      setResolution("");
      setErrorMessage("");
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (error) => setErrorMessage(error.message)
  });

  return (
    <section className="mt-4 border-t border-sutra-line pt-4">
      {order.status === "delivered" ? (
        order.reputation?.myReview ? (
          <p className="text-sm text-sutra-muted">
            {t("orders.reviewSaved", { rating: order.reputation.myReview.rating })}
          </p>
        ) : (
          <form
            className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              reviewMutation.mutate();
            }}
          >
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-sutra-ink">{t("orders.rating")}</span>
              <select className="min-h-11 w-full rounded-xl border border-sutra-line bg-white px-3" value={rating} onChange={(event) => setRating(event.target.value)}>
                {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} / 5</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-sutra-ink">{t("orders.reviewComment")}</span>
              <input className="min-h-11 w-full rounded-xl border border-sutra-line px-3" maxLength={500} value={comment} onChange={(event) => setComment(event.target.value)} />
            </label>
            <button className="min-h-11 self-end rounded-xl border border-sutra-line px-4 font-semibold text-sutra-leaf hover:bg-sutra-paper disabled:opacity-50" type="submit" disabled={reviewMutation.isPending}>
              {reviewMutation.isPending ? t("orders.saving") : t("orders.leaveReview")}
            </button>
          </form>
        )
      ) : null}
      {dispute ? (
        <div className="mt-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">{t(`orders.disputeStatuses.${dispute.status}`)}</p>
          <p className="mt-1">{dispute.reason}</p>
          {dispute.resolution ? <p className="mt-2">{t("orders.resolution", { resolution: dispute.resolution })}</p> : null}
          {canResolve ? (
            <form
              className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]"
              onSubmit={(event) => {
                event.preventDefault();
                resolveMutation.mutate();
              }}
            >
              <input className="min-h-11 rounded-xl border border-amber-300 px-3" minLength={3} maxLength={1000} value={resolution} onChange={(event) => setResolution(event.target.value)} placeholder={t("orders.resolutionPlaceholder")} required />
              <button className="min-h-11 rounded-xl bg-sutra-leaf px-4 font-semibold text-white disabled:opacity-50" type="submit" disabled={resolveMutation.isPending}>
                {resolveMutation.isPending ? t("orders.saving") : t("orders.resolveDispute")}
              </button>
            </form>
          ) : null}
        </div>
      ) : order.status !== "cancelled" ? (
        <details className="mt-3">
          <summary className="min-h-10 cursor-pointer py-2 text-sm font-semibold text-sutra-leaf">{t("orders.reportIssue")}</summary>
          <form
            className="mt-2 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              disputeMutation.mutate();
            }}
          >
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-sutra-ink">{t("orders.issueReason")}</span>
              <textarea className="min-h-20 w-full rounded-xl border border-sutra-line p-3" minLength={10} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} required />
            </label>
            <button className="min-h-11 justify-self-start rounded-xl border border-sutra-line px-4 font-semibold text-sutra-leaf hover:bg-sutra-paper disabled:opacity-50" type="submit" disabled={disputeMutation.isPending}>
              {disputeMutation.isPending ? t("orders.saving") : t("orders.openDispute")}
            </button>
          </form>
        </details>
      ) : null}
      {errorMessage ? <p role="alert" className="mt-2 text-sm text-red-700">{errorMessage}</p> : null}
    </section>
  );
}

function OrderCard({ order, businessId, accessToken, onUpdate, updating }) {
  const { t, i18n } = useTranslation();
  const [chatOpen, setChatOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [invoiceError, setInvoiceError] = useState("");
  const isSeller = order.sellerBusiness.id === businessId;
  const isBuyer = order.buyerBusiness.id === businessId;
  const status = statusDetails[order.status] || statusDetails.placed;
  const next = isSeller ? nextSellerStatus[order.status] : null;

  async function downloadInvoice() {
    setDownloading(true);
    setInvoiceError("");
    try {
      const file = await downloadApiFile(`/invoices/${order.id}`, { token: accessToken });
      const url = URL.createObjectURL(file);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `sutra-invoice-${order.id.slice(-10)}.pdf`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setInvoiceError(error.message);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <article className="rounded-2xl border border-sutra-line bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-sutra-muted">
            {isSeller ? t("orders.orderFrom") : t("orders.boughtFrom")}{" "}
            <span className="font-semibold text-sutra-ink">
              {isSeller ? order.buyerBusiness.name : order.sellerBusiness.name}
            </span>
          </p>
          <p className="mt-1 text-xs text-sutra-muted">{t("orders.placed", { date: new Intl.DateTimeFormat(i18n.language === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(order.createdAt)) })}</p>
        </div>
        <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${status.tone}`}>
          {t(`orders.statuses.${order.status}`, { defaultValue: t("orders.statuses.placed") })}
        </span>
      </div>

      <ul className="mt-5 divide-y divide-sutra-line border-y border-sutra-line">
        {order.items.map((item) => (
          <li className="flex items-start justify-between gap-4 py-3 text-sm" key={item.productId}>
            <span className="text-sutra-ink">
              <span className="font-medium">{item.name}</span>
              <span className="mt-1 block text-sutra-muted">
                {item.quantity} {item.unit} × {formatPrice(item.unitPriceInRupees)}
              </span>
            </span>
            <span className="shrink-0 font-semibold text-sutra-ink">
              {formatPrice(item.lineTotalInRupees)}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-4 flex items-center justify-between gap-4">
        <span className="text-sm font-medium text-sutra-muted">{t("orders.total")}</span>
        <span className="text-lg font-semibold text-sutra-ink">{formatPrice(order.totalInRupees)}</span>
      </div>

      <p className="mt-4 text-sm leading-6 text-sutra-muted">
        {order.status === "placed"
          ? isSeller
            ? t("orders.sellerWaiting")
            : t("orders.buyerWaiting")
          : order.status === "dispatched"
            ? t("orders.onTheWay")
            : order.status === "delivered"
              ? t("orders.delivered")
              : order.status === "cancelled"
                ? t("orders.cancelled")
                : t("orders.updatedBy", { name: order.sellerBusiness.name })}
      </p>

      {next || (isBuyer && order.status === "placed") ? (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {next ? (
            <button
              className="min-h-12 flex-1 rounded-xl bg-sutra-leaf px-4 font-semibold text-white hover:bg-sutra-leaf-dark disabled:opacity-60"
              type="button"
              disabled={updating}
              onClick={() => onUpdate(order, next.status)}
            >
              {updating ? t("orders.saving") : t(`orders.actions.${next.label}`)}
            </button>
          ) : null}
          {["dispatched", "delivered"].includes(order.status) ? (
            <Link
              className="mt-4 inline-flex min-h-11 items-center rounded-xl border border-sutra-line px-4 text-sm font-semibold text-sutra-leaf hover:bg-sutra-paper"
              to="/app/tracking"
            >
              {t("orders.track")}
            </Link>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="min-h-11 rounded-xl border border-sutra-line px-4 text-sm font-semibold text-sutra-leaf hover:bg-sutra-paper" type="button" onClick={() => setChatOpen((open) => !open)}>
              {chatOpen ? t("common.close") : t("orders.message")}
            </button>
            <button className="min-h-11 rounded-xl border border-sutra-line px-4 text-sm font-semibold text-sutra-leaf hover:bg-sutra-paper disabled:opacity-60" type="button" disabled={downloading} onClick={downloadInvoice}>
              {downloading ? t("orders.loadingInvoice") : t("orders.invoice")}
            </button>
          </div>
          {invoiceError ? <p role="alert" className="mt-2 text-sm text-red-700">{invoiceError}</p> : null}
          {chatOpen ? <OrderChat orderId={order.id} /> : null}
          {isBuyer && order.status === "placed" ? (
            <button
              className="min-h-12 rounded-xl border border-sutra-line px-4 font-semibold text-sutra-muted hover:bg-sutra-paper disabled:opacity-60"
              type="button"
              disabled={updating}
              onClick={() => onUpdate(order, "cancelled")}
            >
              Cancel order
            </button>
          ) : null}
        </div>
      ) : null}

      {order.reputation ? (
        <OrderFeedback
          order={order}
          businessId={businessId}
          accessToken={accessToken}
        />
      ) : null}

      <details className="mt-4">
        <summary className="min-h-10 cursor-pointer py-2 text-sm font-semibold text-sutra-leaf">
          {t("orders.updates")}
        </summary>
        <ol className="mt-2 space-y-3 border-l border-sutra-line pl-4">
          {order.statusHistory.map((event, index) => (
            <li className="relative text-sm" key={`${event.status}-${event.changedAt}-${index}`}>
              <span className="absolute -left-[1.32rem] top-1.5 size-2 rounded-full bg-sutra-leaf" />
              <p className="font-medium text-sutra-ink">{statusDetails[event.status]?.label || event.status}</p>
              <p className="mt-0.5 text-sutra-muted">{event.changedBy} · {formatDate(event.changedAt)}</p>
            </li>
          ))}
        </ol>
      </details>
    </article>
  );
}

function OrdersPage() {
  const { accessToken, user } = useAuth();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const ordersQuery = useQuery({
    queryKey: ["orders", accessToken],
    queryFn: () => apiRequest("/orders", { token: accessToken })
  });
  const updateMutation = useMutation({
    mutationFn: ({ order, status }) =>
      apiRequest(`/orders/${order.id}/status`, {
        method: "PATCH",
        body: { status },
        token: accessToken
      }),
    onMutate: async ({ order, status }) => {
      const queryKey = ["orders", accessToken];
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData(queryKey);
      queryClient.setQueryData(queryKey, (current) =>
        current
          ? {
              ...current,
              orders: current.orders.map((currentOrder) =>
                currentOrder.id === order.id
                  ? {
                      ...currentOrder,
                      status,
                      statusHistory: [
                        ...currentOrder.statusHistory,
                        { status, changedBy: user.fullName, changedAt: new Date().toISOString() }
                      ]
                    }
                  : currentOrder
              )
            }
          : current
      );
      return { previous, queryKey };
    },
    onSuccess: async (_result, variables) => {
      const label = t(`orders.statuses.${variables.status}`);
      setFeedback(
        variables.status === "cancelled"
          ? t("orders.cancelConfirmed")
          : t("orders.updateConfirmed", { status: label.toLowerCase() })
      );
      setErrorMessage("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["orders"] }),
        queryClient.invalidateQueries({ queryKey: ["inventory"] }),
        queryClient.invalidateQueries({ queryKey: ["marketplace"] })
      ]);
    },
    onError: (error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.queryKey, context.previous);
      }
      setErrorMessage(error.message);
      setFeedback("");
    }
  });

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <p className="text-sm font-semibold text-sutra-leaf">{t("orders.eyebrow")}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-sutra-ink">{t("orders.title")}</h1>
      <p className="mt-2 text-base leading-6 text-sutra-muted">
        {t("orders.intro")}
      </p>

      {feedback ? (
        <p role="status" className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {feedback}
        </p>
      ) : null}
      {errorMessage ? (
        <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMessage}
        </p>
      ) : null}

      {ordersQuery.isPending ? (
        <div className="mt-7 space-y-4">
          {[1, 2].map((item) => <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" key={item} />)}
        </div>
      ) : ordersQuery.isError ? (
        <p role="alert" className="mt-7 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {t("orders.loadError")}{" "}
          <button className="font-semibold underline" type="button" onClick={() => ordersQuery.refetch()}>
            {t("common.tryAgain")}
          </button>
        </p>
      ) : ordersQuery.data.orders.length === 0 ? (
        <div className="mt-7 rounded-2xl border border-dashed border-sutra-line bg-white p-8 text-center">
          <h2 className="text-lg font-semibold text-sutra-ink">{t("orders.emptyTitle")}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-sutra-muted">
            {t("orders.emptyBody")}
          </p>
          <Link className="mt-5 inline-flex min-h-12 items-center rounded-xl bg-sutra-leaf px-5 font-semibold text-white hover:bg-sutra-leaf-dark" to="/app/inventory">
            {t("orders.browse")}
          </Link>
        </div>
      ) : (
        <div className="mt-7 space-y-4">
          {ordersQuery.data.orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              businessId={user.business.id}
              accessToken={accessToken}
              updating={updateMutation.isPending && updateMutation.variables?.order.id === order.id}
              onUpdate={(selectedOrder, status) => {
                setFeedback("");
                setErrorMessage("");
                updateMutation.mutate({ order: selectedOrder, status });
              }}
            />
          ))}
        </div>
      )}
    </main>
  );
}

export default OrdersPage;
