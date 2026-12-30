import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "./context/AuthContext.jsx";
import AppLayout from "./components/layout/AppLayout.jsx";
import ProtectedRoute from "./routes/ProtectedRoute.jsx";

const AuthPage = lazy(() => import("./features/auth/AuthPage.jsx"));
const EmailConfirmationPage = lazy(() =>
  import("./features/auth/AuthPage.jsx").then((module) => ({ default: module.EmailConfirmationPage }))
);
const ForgotPasswordPage = lazy(() =>
  import("./features/auth/AuthPage.jsx").then((module) => ({ default: module.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import("./features/auth/AuthPage.jsx").then((module) => ({ default: module.ResetPasswordPage }))
);
const DashboardPage = lazy(() => import("./features/dashboard/DashboardPage.jsx"));
const InventoryPage = lazy(() => import("./features/inventory/InventoryPage.jsx"));
const RfqPage = lazy(() => import("./features/marketplace/RfqPage.jsx"));
const PaymentsPage = lazy(() => import("./features/payments/PaymentsPage.jsx"));
const OrdersPage = lazy(() => import("./features/orders/OrdersPage.jsx"));
const TrackingPage = lazy(() => import("./features/tracking/TrackingPage.jsx"));

function loadPage(page) {
  return <Suspense fallback={<LoadingPage />}>{page}</Suspense>;
}

function HomeRedirect() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingPage />;
  }
  return <Navigate to={user ? "/app" : "/login"} replace />;
}

function LoadingPage() {
  const { t } = useTranslation();
  return (
    <main className="grid min-h-screen place-items-center bg-sutra-paper p-6">
      <div className="w-full max-w-sm animate-pulse space-y-4" aria-label={t("common.loading")}>
        <div className="h-12 w-12 rounded-2xl bg-sutra-leaf/15" />
        <div className="h-8 w-3/4 rounded-lg bg-sutra-leaf/15" />
        <div className="h-4 w-full rounded bg-sutra-leaf/10" />
      </div>
    </main>
  );
}

function App() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route
        path="/login"
        element={user ? <Navigate to="/app" replace /> : loadPage(<AuthPage mode="login" />)}
      />
      <Route
        path="/register"
        element={user ? <Navigate to="/app" replace /> : loadPage(<AuthPage mode="register" />)}
      />
      <Route path="/confirm-email" element={loadPage(<EmailConfirmationPage />)} />
      <Route path="/forgot-password" element={loadPage(<ForgotPasswordPage />)} />
      <Route path="/reset-password" element={loadPage(<ResetPasswordPage />)} />
      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={user?.role === "driver" ? <Navigate to="/app/tracking" replace /> : loadPage(<DashboardPage />)} />
        <Route path="inventory" element={user?.role === "driver" ? <Navigate to="/app/tracking" replace /> : loadPage(<InventoryPage />)} />
        <Route path="orders" element={user?.role === "driver" ? <Navigate to="/app/tracking" replace /> : loadPage(<OrdersPage />)} />
        <Route path="quotes" element={user?.role === "driver" ? <Navigate to="/app/tracking" replace /> : loadPage(<RfqPage />)} />
        <Route path="payments" element={user?.role === "driver" ? <Navigate to="/app/tracking" replace /> : loadPage(<PaymentsPage />)} />
        <Route
          path="tracking"
          element={
            <Suspense fallback={<LoadingPage />}>
              <TrackingPage />
            </Suspense>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
