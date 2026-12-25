import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { apiRequest } from "../../api/auth.js";
import { useAuth } from "../../context/AuthContext.jsx";

const roleNames = {
  supplier: "Supplier",
  dealer: "Dealer / distributor",
  retailer: "Retailer",
  driver: "Driver",
  admin: "Administrator"
};

function DashboardPage() {
  const { accessToken, requestOwnPhoneOtp, user, verifyOwnPhoneOtp } = useAuth();
  const { t } = useTranslation();
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [otp, setOtp] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const isSeller = ["supplier", "dealer"].includes(user.role);
  const ordersQuery = useQuery({
    queryKey: ["orders", accessToken],
    queryFn: () => apiRequest("/orders", { token: accessToken })
  });
  const inventoryQuery = useQuery({
    queryKey: ["inventory", accessToken, false],
    queryFn: () => apiRequest("/products/mine", { token: accessToken }),
    enabled: isSeller
  });
  const paymentsQuery = useQuery({
    queryKey: ["payments", accessToken],
    queryFn: () => apiRequest("/payments", { token: accessToken }),
    enabled: Boolean(user.business)
  });

  async function sendPhoneCode() {
    setMessage("");
    setErrorMessage("");
    try {
      const result = await requestOwnPhoneOtp();
      setMessage(result.message);
      setCodeSent(true);
    } catch (error) {
      setErrorMessage(error.message);
    }
  }

  async function verifyPhone(event) {
    event.preventDefault();
    setMessage("");
    setErrorMessage("");
    try {
      await verifyOwnPhoneOtp(otp);
      setCodeSent(false);
      setOtp("");
      setMessage("Your phone number is verified.");
    } catch (error) {
      setErrorMessage(error.message);
    }
  }

  const lowStockCount = inventoryQuery.data?.lowStockCount || 0;
  const waitingOrders = ordersQuery.data?.orders.filter(
    (order) => order.status === "placed" && order.sellerBusiness.id === user.business.id
  ).length || 0;
  const outstandingBalance = paymentsQuery.data?.entries.reduce(
    (total, entry) =>
      total + (entry.direction === "you_owe" ? entry.charge?.outstandingInRupees || 0 : 0),
    0
  ) || 0;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <p className="text-sm font-semibold text-sutra-leaf">{roleNames[user.role] || "Business account"}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-sutra-ink sm:text-4xl">
        {t("dashboard.welcome", { name: user.fullName })}
      </h1>
      <p className="mt-2 text-base text-sutra-muted">
        {t("dashboard.connected", { business: user.business?.name || "Your business" })}
      </p>

      <section className="mt-8">
        <h2 className="text-xl font-semibold text-sutra-ink">{t("dashboard.attention")}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {isSeller ? (
            <Link
              className="rounded-2xl border border-sutra-line bg-white p-5 shadow-sm transition hover:border-sutra-leaf/40"
              to="/app/inventory"
            >
              <p className="text-sm font-medium text-sutra-muted">{t("dashboard.stock")}</p>
              <p className="mt-2 text-3xl font-semibold text-sutra-ink">
                {inventoryQuery.isPending ? "…" : lowStockCount}
              </p>
              <p className="mt-1 text-sm text-sutra-muted">
                {lowStockCount === 1 ? t("dashboard.lowStockOne") : t("dashboard.lowStockMany")}
              </p>
            </Link>
          ) : null}
          <Link
            className="rounded-2xl border border-sutra-line bg-white p-5 shadow-sm transition hover:border-sutra-leaf/40"
            to="/app/orders"
          >
            <p className="text-sm font-medium text-sutra-muted">
              {isSeller ? t("dashboard.waiting") : t("dashboard.openOrders")}
            </p>
            <p className="mt-2 text-3xl font-semibold text-sutra-ink">
              {ordersQuery.isPending
                ? "…"
                : isSeller
                  ? waitingOrders
                  : ordersQuery.data?.orders.filter(
                      (order) => order.buyerBusiness.id === user.business.id &&
                        !["delivered", "cancelled"].includes(order.status)
                    ).length || 0}
            </p>
            <p className="mt-1 text-sm text-sutra-muted">{t("dashboard.seeOrders")}</p>
          </Link>
          {!isSeller ? (
            <Link
              className="rounded-2xl border border-sutra-line bg-white p-5 shadow-sm transition hover:border-sutra-leaf/40"
              to="/app/inventory"
            >
              <p className="text-sm font-medium text-sutra-muted">{t("dashboard.marketplace")}</p>
              <p className="mt-2 text-lg font-semibold text-sutra-ink">{t("dashboard.findProducts")}</p>
              <p className="mt-1 text-sm text-sutra-muted">{t("dashboard.browse")}</p>
            </Link>
          ) : null}
          <Link
            className="rounded-2xl border border-sutra-line bg-white p-5 shadow-sm transition hover:border-sutra-leaf/40"
            to="/app/payments"
          >
            <p className="text-sm font-medium text-sutra-muted">{t("payments.balance")}</p>
            <p className="mt-2 text-3xl font-semibold text-sutra-ink">
              {paymentsQuery.isPending ? "…" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(outstandingBalance)}
            </p>
            <p className="mt-1 text-sm text-sutra-muted">{t("payments.title")}</p>
          </Link>
        </div>
      </section>

      {(ordersQuery.isError || inventoryQuery.isError || paymentsQuery.isError) ? (
        <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {t("dashboard.updatesError")}
        </p>
      ) : null}

      {message ? (
        <p role="status" className="mt-7 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {message}
        </p>
      ) : null}
      {errorMessage ? (
        <p role="alert" className="mt-7 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMessage}
        </p>
      ) : null}

      <div className="mt-7 grid gap-5 md:grid-cols-2">
        <article className="rounded-2xl border border-sutra-line bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-semibold text-sutra-ink">{t("dashboard.profile")}</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-sutra-muted">{t("dashboard.business")}</dt>
              <dd className="text-right font-medium text-sutra-ink">{user.business?.name || "Not set"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sutra-muted">{t("dashboard.email")}</dt>
              <dd className="break-all text-right font-medium text-sutra-ink">{user.email}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sutra-muted">{t("dashboard.phone")}</dt>
              <dd className="text-right font-medium text-sutra-ink">{user.phone}</dd>
            </div>
          </dl>
        </article>

        <article className="rounded-2xl border border-sutra-line bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-semibold text-sutra-ink">{t("dashboard.phoneSignIn")}</h2>
          {user.isPhoneVerified ? (
            <p className="mt-3 text-sm leading-6 text-sutra-muted">
              {t("dashboard.verifiedPhone")}
            </p>
          ) : (
            <>
              <p className="mt-3 text-sm leading-6 text-sutra-muted">
                {t("dashboard.verifyPhone")}
              </p>
              {codeSent ? (
                <form className="mt-4 space-y-3" onSubmit={verifyPhone}>
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{t("dashboard.phoneCode")}</span>
                    <input
                      className="min-h-12 w-full rounded-xl border border-sutra-line bg-white px-3.5 text-base text-sutra-ink outline-none focus:border-sutra-leaf focus:ring-4 focus:ring-sutra-leaf/10"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={otp}
                      onChange={(event) => setOtp(event.target.value)}
                      pattern="[0-9]{4,8}"
                      required
                    />
                  </label>
                  <button className="min-h-12 w-full rounded-xl bg-sutra-leaf px-4 font-semibold text-white hover:bg-sutra-leaf-dark" type="submit">
                    {t("dashboard.verify")}
                  </button>
                </form>
              ) : (
                <button
                  className="mt-4 min-h-12 w-full rounded-xl border border-sutra-line px-4 font-semibold text-sutra-leaf hover:bg-sutra-paper"
                  type="button"
                  onClick={sendPhoneCode}
                >
                  {t("dashboard.sendCode")}
                </button>
              )}
            </>
          )}
        </article>
      </div>
    </main>
  );
}

export default DashboardPage;
