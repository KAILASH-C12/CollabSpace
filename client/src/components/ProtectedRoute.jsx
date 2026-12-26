import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

export function ProtectedRoute() {
  const status = useAuthStore((state) => state.status);
  const token = useAuthStore((state) => state.token);
  const location = useLocation();

  if (status === "loading") {
    return (
      <main className="app-loading" aria-live="polite">
        <span className="spinner" />
        <span>Restoring your workspace...</span>
      </main>
    );
  }

  return token ? (
    <Outlet />
  ) : (
    <Navigate to="/login" replace state={{ from: location }} />
  );
}
