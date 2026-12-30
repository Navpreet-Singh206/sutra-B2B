import { useEffect, useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { apiRequest } from "../../api/auth.js";
import { useAuth } from "../../context/AuthContext.jsx";
import LanguageToggle from "./LanguageToggle.jsx";

const businessLinks = [
  { to: "/app", label: "nav.today", end: true },
  { to: "/app/inventory", label: "nav.products" },
  { to: "/app/orders", label: "nav.orders" },
  { to: "/app/quotes", label: "nav.quotes" },
  { to: "/app/tracking", label: "nav.tracking" },
  { to: "/app/payments", label: "nav.payments" }
];

function AppLayout() {
  const { accessToken, logout, user } = useAuth();
  const { t, i18n } = useTranslation();
  const [logoutError, setLogoutError] = useState("");
  const [offline, setOffline] = useState(!navigator.onLine);
  const [showNotifications, setShowNotifications] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const links = user.role === "driver"
    ? [{ to: "/app/tracking", label: "nav.myDeliveries", end: true }]
    : businessLinks;
  const notificationsQuery = useQuery({
    queryKey: ["notifications", accessToken],
    queryFn: () => apiRequest("/notifications", { token: accessToken }),
    enabled: Boolean(user.business),
    refetchInterval: 60_000
  });
  const markReadMutation = useMutation({
    mutationFn: (notificationId) =>
      apiRequest(`/notifications/${notificationId}/read`, {
        method: "PATCH",
        token: accessToken,
        body: {}
      }),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ["notifications"] })
  });

  useEffect(() => {
    const updateOnlineState = () => setOffline(!navigator.onLine);
    window.addEventListener("online", updateOnlineState);
    window.addEventListener("offline", updateOnlineState);
    return () => {
      window.removeEventListener("online", updateOnlineState);
      window.removeEventListener("offline", updateOnlineState);
    };
  }, []);

  useEffect(() => {
    if (!user.business) {
      return undefined;
    }
    const socket = io({ path: "/socket.io", auth: { token: accessToken }, reconnection: true });
    socket.on("notification:new", (notification) => {
      queryClient.setQueryData(["notifications", accessToken], (current) => {
        if (!current || current.notifications.some((item) => item.id === notification.id)) {
          return current;
        }
        return {
          notifications: [notification, ...current.notifications].slice(0, 50),
          unreadCount: current.unreadCount + (notification.readAt ? 0 : 1)
        };
      });
    });
    return () => socket.disconnect();
  }, [accessToken, queryClient, user.business]);

  async function handleLogout() {
    setLogoutError("");
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      setLogoutError(error.message);
      navigate("/login", { replace: true });
    }
  }

  function openNotification(notification) {
    setShowNotifications(false);
    if (!notification.readAt) {
      markReadMutation.mutate(notification.id);
    }
    navigate(notification.link || "/app");
  }

  return (
    <div className="min-h-screen bg-sutra-paper pb-20 md:pb-0">
      <header className="border-b border-sutra-line bg-white">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link className="flex shrink-0 items-center gap-3 rounded-lg" to="/app">
            <span className="grid size-10 place-items-center rounded-xl bg-sutra-leaf text-lg font-bold text-white">S</span>
            <span className="text-lg font-semibold tracking-tight text-sutra-ink">Sutra</span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  `rounded-xl px-4 py-2 text-sm font-semibold transition ${
                    isActive ? "bg-sutra-paper text-sutra-leaf" : "text-sutra-muted hover:bg-sutra-paper"
                  }`
                }
              >
                {t(link.label)}
              </NavLink>
            ))}
          </nav>
          <div className="flex min-w-0 items-center gap-2 sm:gap-4">
            <LanguageToggle />
            {user.business ? (
              <div className="relative">
                <button
                  type="button"
                  className="relative min-h-11 min-w-11 rounded-xl border border-sutra-line px-3 text-sm font-semibold text-sutra-leaf hover:bg-sutra-paper"
                  aria-expanded={showNotifications}
                  aria-label={`${t("notifications.title")} ${notificationsQuery.data?.unreadCount || 0}`}
                  onClick={() => setShowNotifications((current) => !current)}
                >
                  {i18n.language === "hi" ? "सूचना" : "Alerts"}
                  {notificationsQuery.data?.unreadCount ? (
                    <span className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-sutra-leaf px-1 text-xs text-white">
                      {notificationsQuery.data.unreadCount}
                    </span>
                  ) : null}
                </button>
                {showNotifications ? (
                  <section className="absolute right-0 top-full z-30 mt-2 max-h-[70vh] w-[min(22rem,90vw)] overflow-y-auto rounded-2xl border border-sutra-line bg-white p-3 shadow-xl" aria-label={t("notifications.title")}>
                    <div className="flex items-center justify-between px-2 py-1">
                      <h2 className="font-semibold text-sutra-ink">{t("notifications.title")}</h2>
                      <button className="min-h-9 rounded-lg px-2 text-sm text-sutra-leaf" type="button" onClick={() => setShowNotifications(false)}>{t("common.close")}</button>
                    </div>
                    {notificationsQuery.data?.notifications.length ? (
                      <ul className="mt-2 space-y-1">
                        {notificationsQuery.data.notifications.map((notification) => (
                          <li key={notification.id}>
                            <button className={`w-full rounded-xl p-3 text-left hover:bg-sutra-paper ${notification.readAt ? "" : "bg-sutra-paper/70"}`} type="button" onClick={() => openNotification(notification)}>
                              <span className="block text-sm font-semibold text-sutra-ink">{notification.title}</span>
                              <span className="mt-1 block text-sm leading-5 text-sutra-muted">{notification.body}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="p-3 text-sm text-sutra-muted">{notificationsQuery.isError ? t("notifications.loadingError") : t("notifications.empty")}</p>
                    )}
                  </section>
                ) : null}
              </div>
            ) : null}
            <span className="hidden max-w-40 truncate text-sm font-medium text-sutra-muted sm:block">
              {user.business?.name || user.fullName}
            </span>
            <button
              type="button"
              className="min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-sutra-leaf hover:bg-sutra-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sutra-leaf"
              onClick={handleLogout}
            >
              {t("nav.signOut")}
            </button>
          </div>
        </div>
      </header>

      {offline ? (
        <p role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
          {t("common.offline")}
        </p>
      ) : null}
      {logoutError ? (
        <p role="status" className="mx-auto mt-3 max-w-6xl px-4 text-sm text-amber-800 sm:px-6">
          You’re signed out. The session could not be cleared on the server; sign in again when ready.
        </p>
      ) : null}
      <Outlet />

      <nav
        className="fixed inset-x-0 bottom-0 z-10 flex overflow-x-auto border-t border-sutra-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="Main navigation"
      >
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.end}
            className={({ isActive }) =>
              `flex min-h-16 min-w-[72px] flex-1 items-center justify-center px-2 text-sm font-semibold ${
                isActive ? "text-sutra-leaf" : "text-sutra-muted"
              }`
            }
          >
            {t(link.label)}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export default AppLayout;
