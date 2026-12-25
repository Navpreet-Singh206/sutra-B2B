import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { apiRequest } from "../../api/auth.js";
import { useAuth } from "../../context/AuthContext.jsx";

const formatMoney = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(value);

function LedgerCard({ entry, accessToken, onChange, t }) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("upi");
  const [note, setNote] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const outstanding = entry.charge?.outstandingInRupees || 0;
  const canRecord = entry.direction === "you_owe" &&
    outstanding > 0 &&
    !["placed", "cancelled"].includes(entry.orderStatus);
  const pendingPayments = entry.payments.filter((payment) => payment.status === "submitted");

  const recordMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/payments/orders/${entry.orderId}`, {
        method: "POST",
        token: accessToken,
        body: { amountInRupees: Number(amount), method, note }
      }),
    onSuccess: async () => {
      setAmount("");
      setNote("");
      setErrorMessage("");
      await onChange();
    },
    onError: (error) => setErrorMessage(error.message)
  });
  const receiveMutation = useMutation({
    mutationFn: (paymentId) =>
      apiRequest(`/payments/${paymentId}/receive`, { method: "PATCH", token: accessToken, body: {} }),
    onSuccess: async () => {
      setErrorMessage("");
      await onChange();
    },
    onError: (error) => setErrorMessage(error.message)
  });

  return (
    <article className="rounded-2xl border border-sutra-line bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-sutra-muted">
            {entry.direction === "you_owe" ? t("payments.youOwe") : t("payments.owedToYou")}{" "}
            <span className="font-semibold text-sutra-ink">
              {entry.direction === "you_owe" ? entry.sellerBusiness.name : entry.buyerBusiness.name}
            </span>
          </p>
          <p className="mt-1 text-xs text-sutra-muted">Order {entry.orderId.slice(-8).toUpperCase()}</p>
        </div>
        <Link className="min-h-10 rounded-lg px-3 py-2 text-sm font-semibold text-sutra-leaf hover:bg-sutra-paper" to="/app/orders">{t("payments.viewOrder")}</Link>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 border-y border-sutra-line py-4">
        <div>
          <p className="text-xs text-sutra-muted">{t("payments.orderAmount")}</p>
          <p className="mt-1 font-semibold text-sutra-ink">{formatMoney(entry.charge?.amountInRupees || 0)}</p>
        </div>
        <div>
          <p className="text-xs text-sutra-muted">{t("payments.due")}</p>
          <p className="mt-1 font-semibold text-sutra-ink">{formatMoney(outstanding)}</p>
        </div>
      </div>
      {entry.payments.length ? (
        <ul className="mt-3 space-y-2">
          {entry.payments.map((payment) => (
            <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-sutra-paper px-3 py-2 text-sm" key={payment.id}>
              <span className="text-sutra-ink">
                {formatMoney(payment.amountInRupees)} · {payment.method?.replace("_", " ")} · {payment.status}
              </span>
              {entry.direction === "you_are_owed" && payment.status === "submitted" ? (
                <button className="min-h-10 rounded-lg px-3 font-semibold text-sutra-leaf hover:bg-white disabled:opacity-50" type="button" disabled={receiveMutation.isPending} onClick={() => receiveMutation.mutate(payment.id)}>
                  {t("payments.confirm")}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {canRecord ? (
        <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); recordMutation.mutate(); }}>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{t("payments.amountPaid")}</span>
            <input className="min-h-12 w-full rounded-xl border border-sutra-line px-3 text-base" type="number" min="0.01" max={outstanding} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{t("payments.paymentMethod")}</span>
            <select className="min-h-12 w-full rounded-xl border border-sutra-line bg-white px-3 text-base" value={method} onChange={(event) => setMethod(event.target.value)}>
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
              <option value="bank_transfer">Bank transfer</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{t("payments.note")}</span>
            <input className="min-h-12 w-full rounded-xl border border-sutra-line px-3 text-base" value={note} maxLength={200} onChange={(event) => setNote(event.target.value)} placeholder={t("payments.notePlaceholder")} />
          </label>
          <button className="min-h-12 rounded-xl bg-sutra-leaf px-4 font-semibold text-white hover:bg-sutra-leaf-dark disabled:opacity-50 sm:col-span-2" type="submit" disabled={recordMutation.isPending || !amount}>
            {recordMutation.isPending ? t("payments.saving") : t("payments.record")}
          </button>
        </form>
      ) : null}
      {entry.direction === "you_are_owed" && pendingPayments.length === 0 && outstanding > 0 ? (
        <p className="mt-4 text-sm text-sutra-muted">{t("payments.noPaymentWaiting")}</p>
      ) : null}
      {errorMessage ? <p role="alert" className="mt-3 text-sm text-red-700">{errorMessage}</p> : null}
    </article>
  );
}

function PaymentsPage() {
  const { accessToken } = useAuth();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const ledgerQuery = useQuery({
    queryKey: ["payments", accessToken],
    queryFn: () => apiRequest("/payments", { token: accessToken })
  });

  async function refreshLedger() {
    await queryClient.invalidateQueries({ queryKey: ["payments"] });
  }

  const entries = ledgerQuery.data?.entries || [];
  const outstanding = entries.reduce(
    (total, entry) => total + (entry.direction === "you_owe" ? entry.charge?.outstandingInRupees || 0 : 0),
    0
  );

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <p className="text-sm font-semibold text-sutra-leaf">{t("payments.eyebrow")}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-sutra-ink">{t("payments.title")}</h1>
      <p className="mt-2 text-base leading-6 text-sutra-muted">{t("payments.intro")}</p>
      <div className="mt-5 rounded-2xl border border-sutra-line bg-white p-5">
        <p className="text-sm text-sutra-muted">{t("payments.balance")}</p>
        <p className="mt-1 text-3xl font-semibold text-sutra-ink">{formatMoney(outstanding)}</p>
      </div>

      {ledgerQuery.isPending ? (
        <div className="mt-5 space-y-4">{[1, 2].map((item) => <div className="h-52 animate-pulse rounded-2xl bg-slate-200/70" key={item} />)}</div>
      ) : ledgerQuery.isError ? (
        <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{t("payments.updateError")}</p>
      ) : entries.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-sutra-line bg-white p-8 text-center">
          <h2 className="font-semibold text-sutra-ink">{t("payments.empty")}</h2>
          <p className="mt-2 text-sm text-sutra-muted">{t("payments.emptyBody")}</p>
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {entries.map((entry) => <LedgerCard key={entry.orderId} entry={entry} accessToken={accessToken} onChange={refreshLedger} t={t} />)}
        </div>
      )}
      <p className="mt-5 text-xs leading-5 text-sutra-muted">
        {t("payments.disclaimer")}
      </p>
    </main>
  );
}

export default PaymentsPage;
