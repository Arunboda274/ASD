import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

/**
 * Protects a route. If not authenticated, redirects to /login.
 * If `requiredRole` is provided, also checks the user's role.
 */
export default function ProtectedRoute({ children, requiredRole }) {
  const { isAuthenticated, user, profileLoading } = useAuth();

  // Wait for profile fetch to complete before deciding
  if (profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center"
        style={{ background: "linear-gradient(135deg, #0F172A 0%, #1E293B 60%, #0F2744 100%)" }}>
        <div className="text-center">
          <svg className="h-10 w-10 animate-spin text-teal-400 mx-auto mb-3" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <p className="text-slate-400 text-sm">Loading…</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (requiredRole && user?.role !== requiredRole) {
    // Admin trying to access doctor routes → go to admin dashboard
    // Doctor trying to access admin routes → go to doctor dashboard
    const redirectTo = user?.role === "admin" ? "/admin" : "/dashboard";
    return <Navigate to={redirectTo} replace />;
  }

  return children;
}
