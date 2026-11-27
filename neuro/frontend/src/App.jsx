import { BrowserRouter, Routes, Route, Navigate, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { useAuth } from "./context/AuthContext";

// Pages
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ProtectedRoute from "./components/ProtectedRoute";
import HistoryDetailPage from "./pages/HistoryDetailPage";
import HistoryPage from "./pages/HistoryPage";
import SettingsPage from "./pages/SettingsPage";
import AdminDashboardPage from "./pages/AdminDashboardPage";

// Doctor-specific pages
import DoctorDashboardPage from "./pages/DoctorDashboardPage";
import UploadPage from "./pages/UploadPage";
import ReportsPage from "./pages/ReportsPage";

// ─── SVG Icon Helpers ──────────────────────────────────────────────────────────
function Ico({ children, className = "h-5 w-5" }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>{children}</svg>;
}
function BrainIcon(p) { return <Ico {...p}><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96-.46 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 1.98-3A2.5 2.5 0 0 1 9.5 2Z" /><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96-.46 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-1.98-3A2.5 2.5 0 0 0 14.5 2Z" /></Ico>; }
function DashIcon(p) { return <Ico {...p}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="4" rx="1.5" /><rect x="14" y="11" width="7" height="10" rx="1.5" /><rect x="3" y="12" width="7" height="9" rx="1.5" /></Ico>; }
function UploadIco(p) { return <Ico {...p}><path d="M12 16V4" /><path d="m7 9 5-5 5 5" /><path d="M4 19h16" /></Ico>; }
function HistoryIco(p) { return <Ico {...p}><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /><path d="M12 7v5l3 2" /></Ico>; }
function FileIco(p) { return <Ico {...p}><path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /><path d="M9 13h6M9 17h6" /></Ico>; }
function SettingsIco(p) { return <Ico {...p}><circle cx="12" cy="12" r="3.2" /><path d="M19.4 15a1.8 1.8 0 0 0 .35 1.9l.1.1a2 2 0 0 1-2.8 2.8l-.1-.1a1.8 1.8 0 0 0-1.9-.35 1.8 1.8 0 0 0-1.1 1.6V20a2 2 0 0 1-4 0v-.15a1.8 1.8 0 0 0-1.1-1.6 1.8 1.8 0 0 0-1.9.35l-.1.1a2 2 0 0 1-2.8-2.8l.1-.1a1.8 1.8 0 0 0 .35-1.9 1.8 1.8 0 0 0-1.6-1.1H4a2 2 0 0 1 0-4h.15a1.8 1.8 0 0 0 1.6-1.1 1.8 1.8 0 0 0-.35-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.8 1.8 0 0 0 1.9.35H11a1.8 1.8 0 0 0 1.1-1.6V4a2 2 0 0 1 4 0v.15a1.8 1.8 0 0 0 1.1 1.6 1.8 1.8 0 0 0 1.9-.35l.1-.1a2 2 0 0 1 2.8 2.8l-.1.1a1.8 1.8 0 0 0-.35 1.9V11a1.8 1.8 0 0 0 1.6 1.1H20a2 2 0 0 1 0 4h-.15a1.8 1.8 0 0 0-1.6 1.1Z" /></Ico>; }
function LogOutIco(p) { return <Ico {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></Ico>; }
function MenuIco(p) { return <Ico {...p}><path d="M3 6h18M3 12h18M3 18h18" /></Ico>; }
function ShieldIco(p) { return <Ico {...p}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></Ico>; }
function UsersIco(p) { return <Ico {...p}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></Ico>; }
function InfoIco(p) { return <Ico {...p}><circle cx="12" cy="12" r="9" /><path d="M12 16v-4" /><path d="M12 8h.01" /></Ico>; }

// ─── Doctor nav items ──────────────────────────────────────────────────────────
const doctorNavItems = [
  { to: "/dashboard", label: "Dashboard", Icon: DashIcon },
  { to: "/upload", label: "Upload Scan", Icon: UploadIco },
  { to: "/history", label: "History", Icon: HistoryIco },
  { to: "/reports", label: "Reports", Icon: FileIco },
  { to: "/settings", label: "Settings", Icon: SettingsIco },
];

// Admin nav items
const adminNavItems = [
  { to: "/admin", label: "Dashboard", Icon: DashIcon },
  { to: "/admin/doctors", label: "Doctors", Icon: UsersIco },
  { to: "/settings", label: "Settings", Icon: SettingsIco },
];

// ─── Shared Layout Shell ───────────────────────────────────────────────────────
function PageShell({ children }) {
  const { logout, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const overlayRef = useRef(null);

  const isAdmin = user?.role === "admin";
  const navItems = isAdmin ? adminNavItems : doctorNavItems;

  const profileName = user?.name || (isAdmin ? "Admin" : "Doctor");
  const profileInitials = profileName
    .split(" ").filter(Boolean).slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "").join("") || (isAdmin ? "AD" : "DR");

  // Close mobile sidebar when route changes
  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const SidebarContent = ({ mobile = false }) => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="flex items-center justify-between border-b border-slate-700/80 px-4 py-4">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-teal-500/20 border border-teal-400/30">
            <BrainIcon className="h-5 w-5 text-teal-300" />
          </div>
          {(sidebarOpen || mobile) && (
            <div className="min-w-0">
              <div className="text-[1rem] font-bold tracking-tight text-white truncate">NeuroVision AI</div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-teal-300/70">
                {isAdmin ? "Admin Console" : "Medical Suite"}
              </div>
            </div>
          )}
        </div>
        {!mobile && (
          <button
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-slate-700 bg-slate-800/70 text-slate-300 hover:text-white transition"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Toggle sidebar"
          >
            <MenuIco className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Role badge */}
      {(sidebarOpen || mobile) && (
        <div className="px-4 py-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest ${
            isAdmin ? "bg-amber-500/20 text-amber-300 border border-amber-500/30" : "bg-teal-500/20 text-teal-300 border border-teal-500/30"
          }`}>
            {isAdmin ? <ShieldIco className="h-3 w-3" /> : <BrainIcon className="h-3 w-3" />}
            {isAdmin ? "Administrator" : "Doctor"}
          </span>
        </div>
      )}

      {/* Nav links */}
      <nav className="flex flex-col gap-1 px-3 py-4 flex-1">
        {navItems.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/admin" || to === "/dashboard"}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? "bg-teal-600/80 text-white shadow-lg shadow-teal-500/20"
                  : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
              } ${sidebarOpen || mobile ? "justify-start" : "justify-center"}`
            }
            title={label}
          >
            <Icon className="h-4 w-4 flex-shrink-0" />
            {(sidebarOpen || mobile) && <span>{label}</span>}
          </NavLink>
        ))}
      </nav>

      {/* User profile + logout */}
      <div className="border-t border-slate-700/80 p-4">
        {(sidebarOpen || mobile) && (
          <div className="flex items-center gap-3 mb-3 px-1">
            <div className="h-8 w-8 flex-shrink-0 rounded-full bg-gradient-to-br from-teal-600 to-teal-800 flex items-center justify-center text-xs font-bold text-white border border-teal-500/40">
              {profileInitials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-white truncate">{profileName}</div>
              <div className="text-xs text-slate-500 truncate">{user?.email || ""}</div>
            </div>
          </div>
        )}
        <button
          onClick={handleLogout}
          className={`flex w-full items-center gap-3 rounded-xl border border-slate-700 bg-slate-800/60 px-3 py-2.5 text-sm text-slate-300 hover:border-slate-600 hover:text-white transition ${sidebarOpen || mobile ? "justify-start" : "justify-center"}`}
        >
          <LogOutIco className="h-4 w-4 flex-shrink-0" />
          {(sidebarOpen || mobile) && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen" style={{ background: "linear-gradient(160deg, #0F172A 0%, #1a2744 50%, #0F172A 100%)" }}>
      {/* Desktop Sidebar */}
      <aside className={`hidden md:flex flex-col ${sidebarOpen ? "w-64" : "w-20"} flex-shrink-0 border-r border-slate-700/60 bg-slate-900/90 backdrop-blur-sm transition-all duration-300`}>
        <SidebarContent />
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileSidebarOpen && (
        <div
          ref={overlayRef}
          className="fixed inset-0 z-40 bg-black/60 md:hidden backdrop-blur-sm"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Mobile Sidebar Drawer */}
      <aside className={`fixed inset-y-0 left-0 z-50 w-72 flex flex-col border-r border-slate-700/60 bg-slate-900 transition-transform duration-300 md:hidden ${mobileSidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <SidebarContent mobile />
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 border-b border-slate-700/60 bg-slate-900/80 px-4 py-3 backdrop-blur-sm">
          <div className="flex items-center justify-between gap-4">
            {/* Mobile hamburger */}
            <button
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-300 hover:text-white transition md:hidden"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              aria-label="Open menu"
            >
              <MenuIco className="h-4 w-4" />
            </button>

            {/* Page title area – mobile */}
            <div className="md:hidden flex items-center gap-2">
              <BrainIcon className="h-5 w-5 text-teal-400" />
              <span className="text-sm font-bold text-white">NeuroVision AI</span>
            </div>

            {/* Right side */}
            <div className="flex items-center gap-3 ml-auto">
              {/* Verification warning badge */}
              {!isAdmin && user?.verification_status === "pending" && (
                <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-400">
                  <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0Z" />
                  </svg>
                  Pending Verification
                </div>
              )}

              {/* User avatar */}
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-full bg-gradient-to-br from-teal-600 to-teal-800 flex items-center justify-center text-xs font-bold text-white border border-teal-500/40">
                  {profileInitials}
                </div>
                <span className="hidden sm:block text-sm text-slate-300">{profileName}</span>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 md:p-6 lg:p-8 overflow-auto">
          <div className="mx-auto max-w-7xl">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

// ─── App Routes ────────────────────────────────────────────────────────────────
function AppRoutes() {
  const { isAuthenticated, user, profileLoading } = useAuth();

  if (profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "#0F172A" }}>
        <div className="text-center">
          <svg className="h-10 w-10 animate-spin text-teal-400 mx-auto mb-3" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <p className="text-slate-400 text-sm">Loading NeuroVision AI…</p>
        </div>
      </div>
    );
  }

  return (
    <Routes>
      {/* Public routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />

      {/* Root redirect */}
      <Route path="/" element={
        !isAuthenticated ? <Navigate to="/login" replace /> :
        user?.role === "admin" ? <Navigate to="/admin" replace /> :
        <Navigate to="/dashboard" replace />
      } />

      {/* Doctor routes */}
      <Route path="/dashboard" element={
        <ProtectedRoute requiredRole="doctor">
          <PageShell><DoctorDashboardPage /></PageShell>
        </ProtectedRoute>
      } />
      <Route path="/upload" element={
        <ProtectedRoute requiredRole="doctor">
          <PageShell><UploadPage /></PageShell>
        </ProtectedRoute>
      } />
      <Route path="/history" element={
        <ProtectedRoute requiredRole="doctor">
          <PageShell><HistoryPage /></PageShell>
        </ProtectedRoute>
      } />
      <Route path="/history/:predictionId" element={
        <ProtectedRoute requiredRole="doctor">
          <PageShell><HistoryDetailPage /></PageShell>
        </ProtectedRoute>
      } />
      <Route path="/reports" element={
        <ProtectedRoute requiredRole="doctor">
          <PageShell><ReportsPage /></PageShell>
        </ProtectedRoute>
      } />
      <Route path="/settings" element={
        <ProtectedRoute>
          <PageShell><SettingsPage /></PageShell>
        </ProtectedRoute>
      } />

      {/* Admin routes */}
      <Route path="/admin" element={
        <ProtectedRoute requiredRole="admin">
          <PageShell><AdminDashboardPage /></PageShell>
        </ProtectedRoute>
      } />
      <Route path="/admin/doctors" element={
        <ProtectedRoute requiredRole="admin">
          <PageShell><AdminDashboardPage initialTab="doctors" /></PageShell>
        </ProtectedRoute>
      } />

      {/* Catch-all */}
      <Route path="*" element={
        !isAuthenticated ? <Navigate to="/login" replace /> :
        user?.role === "admin" ? <Navigate to="/admin" replace /> :
        <Navigate to="/dashboard" replace />
      } />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
