import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const navItems = [
  { to: "/dashboard", label: "Analyze" },
  { to: "/history", label: "History" },
];

export default function AppShell({ children }) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex bg-surface">
      <aside className="hidden md:flex md:w-72 md:flex-col md:gap-6 md:py-8 md:px-4 border-r border-surface-border bg-surface-raised">
        <div className="flex items-center gap-3 px-3">
          <div className="h-8 w-8 rounded-full bg-jet-gradient" aria-hidden="true" />
          <div>
            <div className="font-display text-lg font-semibold tracking-tight text-ink-900">NeuroVision AI</div>
            <div className="text-xs text-ink-500">Research tool</div>
          </div>
        </div>

        <nav className="mt-6 flex flex-col gap-1 px-2">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition hover:bg-surface-sunken ${
                  isActive ? "bg-accent text-white" : "text-ink-700"
                }`
              }
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 opacity-90" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a1 1 0 001 1h16a1 1 0 001-1V7" />
              </svg>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto px-3">
          <button onClick={handleLogout} className="btn-secondary w-full">Sign out</button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col">
        <header className="border-b border-surface-border bg-surface-raised">
          <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3 md:hidden">
              <div className="h-7 w-7 rounded-full bg-jet-gradient" />
              <span className="font-display text-base font-semibold text-ink-900">NeuroVision AI</span>
            </div>

            <div className="hidden md:flex items-center gap-4">
              <div className="relative">
                <input placeholder="Search scans or patients" className="field-input w-80 pl-10 pr-4" />
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-300">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z" />
                  </svg>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden md:flex flex-col text-right mr-2">
                <span className="text-xs text-ink-500">Signed in as</span>
                <span className="text-sm font-medium text-ink-700">User</span>
              </div>
              <div className="h-9 w-9 rounded-full bg-surface-sunken flex items-center justify-center text-ink-700 font-mono">JD</div>
            </div>
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-6xl px-6 py-8">{children}</main>

        <footer className="border-t border-surface-border py-4">
          <p className="mx-auto max-w-6xl px-6 text-xs text-ink-300 font-mono">
            NeuroVision AI — research decision-support tool, not a standalone clinical diagnosis.
          </p>
        </footer>
      </div>
    </div>
  );
}
