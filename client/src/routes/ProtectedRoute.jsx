import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

function ProtectedRoute({ children }) {
  const { isLoading, user } = useAuth();

  if (isLoading) {
    return (
      <main className="grid min-h-screen place-items-center bg-sutra-paper p-6">
        <div className="w-full max-w-sm animate-pulse space-y-4" aria-label="Loading your workspace">
          <div className="h-12 w-12 rounded-2xl bg-sutra-leaf/15" />
          <div className="h-8 w-3/4 rounded-lg bg-sutra-leaf/15" />
          <div className="h-4 w-full rounded bg-sutra-leaf/10" />
        </div>
      </main>
    );
  }

  return user ? children : <Navigate to="/login" replace />;
}

export default ProtectedRoute;
