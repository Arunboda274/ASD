import React, { useState, useRef, useEffect } from "react";
import { NavLink, useNavigate } from "react-router-dom";
// lightweight inline icons to avoid extra deps
const Menu = (props) => (
  <svg {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12h18M3 6h18M3 18h18" /></svg>
);
const X = (props) => (
  <svg {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
);
const User = (props) => (
  <svg {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
);
const LogIn = (props) => (
  <svg {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /><path d="M10 17L15 12 10 7" /><path d="M15 12H3" /></svg>
);
const LogOut = (props) => (
  <svg {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></svg>
);
const Settings = (props) => (
  <svg {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06A2 2 0 0 1 2.27 18.8l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06A2 2 0 0 1 5.2 2.27l.06.06a1.65 1.65 0 0 0 1.82.33H7a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09c0 .58.38 1.1 1 1.51h.92a1.65 1.65 0 0 0 1.82-.33l.06-.06A2 2 0 0 1 19.73 5.2l-.06.06a1.65 1.65 0 0 0-.33 1.82V8c.47.2.86.5 1.16.85z"/></svg>
);
import { useAuth } from "../context/AuthContext";
import LoginModal from "./LoginModal";

export default function Navbar() {
  const { isAuthenticated, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const navigate = useNavigate();
  const profileRef = useRef();

  useEffect(() => {
    function onDoc(e) {
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    }
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-40">
      <div className="backdrop-blur-md bg-white/40 dark:bg-slate-900/40 border-b border-slate-200/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <button
                className="md:hidden p-2 rounded-md hover:bg-slate-200/30 dark:hover:bg-slate-700/40"
                onClick={() => setOpen(!open)}
                aria-label="Menu"
              >
                {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>

              <NavLink to="/" className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-lg bg-gradient-to-r from-indigo-500 to-pink-500 flex items-center justify-center text-white font-bold">N</div>
                <span className="hidden sm:inline font-semibold text-slate-900 dark:text-slate-100">NeuroApp</span>
              </NavLink>
            </div>

            <nav className="hidden md:flex items-center gap-2">
              <NavLink to="/" className={({ isActive }) =>
                `px-3 py-2 rounded-md text-sm font-medium transition ${isActive ? 'text-indigo-400' : 'text-slate-700 dark:text-slate-200'}`
              }>
                Home
              </NavLink>
              <NavLink to="/uploads" className={({ isActive }) =>
                `px-3 py-2 rounded-md text-sm font-medium transition ${isActive ? 'text-indigo-400' : 'text-slate-700 dark:text-slate-200'}`
              }>
                Uploads
              </NavLink>
              <NavLink to="/pdf" className={({ isActive }) =>
                `px-3 py-2 rounded-md text-sm font-medium transition ${isActive ? 'text-indigo-400' : 'text-slate-700 dark:text-slate-200'}`
              }>
                PDF Manager
              </NavLink>
              <NavLink to="/about" className={({ isActive }) =>
                `px-3 py-2 rounded-md text-sm font-medium transition ${isActive ? 'text-indigo-400' : 'text-slate-700 dark:text-slate-200'}`
              }>
                About
              </NavLink>
            </nav>

            <div className="flex items-center gap-3">
              {isAuthenticated ? (
                <div className="relative" ref={profileRef}>
                  <button
                    onClick={() => setProfileOpen(!profileOpen)}
                    className="flex items-center gap-2 rounded-full p-1 hover:bg-slate-200/30 dark:hover:bg-slate-700/40"
                  >
                    <div className="w-8 h-8 rounded-full bg-slate-800 text-white flex items-center justify-center">U</div>
                  </button>

                  {profileOpen && (
                    <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-slate-800 rounded-lg shadow-lg ring-1 ring-black/5">
                      <button
                        className="w-full text-left px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2"
                        onClick={() => { navigate('/settings'); setProfileOpen(false); }}
                      >
                        <Settings className="w-4 h-4" /> Settings
                      </button>
                      <button className="w-full text-left px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2"> 
                        <User className="w-4 h-4" /> Account Details
                      </button>
                      <hr className="my-1 border-slate-200/20" />
                      <button
                        className="w-full text-left px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2 text-rose-500"
                        onClick={() => { logout(); navigate('/'); }}
                      >
                        <LogOut className="w-4 h-4" /> Logout
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button onClick={() => setShowLogin(true)} className="px-3 py-2 rounded-md text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-500">
                    <LogIn className="inline w-4 h-4 mr-2" /> Login / Sign Up
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile drawer */}
        {open && (
          <div className="md:hidden">
            <div className="px-2 pt-2 pb-3 space-y-1 bg-white/40 dark:bg-slate-900/40 border-t border-slate-200/10">
              <NavLink to="/" onClick={() => setOpen(false)} className={({ isActive }) =>
                `block px-3 py-2 rounded-md text-base font-medium ${isActive ? 'text-indigo-400' : 'text-slate-700 dark:text-slate-200'}`
              }>
                Home
              </NavLink>
              <NavLink to="/uploads" onClick={() => setOpen(false)} className={({ isActive }) =>
                `block px-3 py-2 rounded-md text-base font-medium ${isActive ? 'text-indigo-400' : 'text-slate-700 dark:text-slate-200'}`
              }>
                Uploads
              </NavLink>
              <NavLink to="/pdf" onClick={() => setOpen(false)} className={({ isActive }) =>
                `block px-3 py-2 rounded-md text-base font-medium ${isActive ? 'text-indigo-400' : 'text-slate-700 dark:text-slate-200'}`
              }>
                PDF Manager
              </NavLink>
              <NavLink to="/about" onClick={() => setOpen(false)} className={({ isActive }) =>
                `block px-3 py-2 rounded-md text-base font-medium ${isActive ? 'text-indigo-400' : 'text-slate-700 dark:text-slate-200'}`
              }>
                About
              </NavLink>

              <div className="px-3 py-2">
                {isAuthenticated ? (
                  <button onClick={() => { logout(); setOpen(false); navigate('/'); }} className="w-full text-left px-3 py-2 rounded-md text-sm font-medium text-rose-500 flex items-center gap-2"><LogOut className="w-4 h-4"/> Logout</button>
                ) : (
                  <button onClick={() => { setShowLogin(true); setOpen(false); }} className="w-full block px-3 py-2 rounded-md text-sm font-medium bg-indigo-600 text-white">Login / Sign Up</button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      {showLogin && <LoginModal onClose={() => setShowLogin(false)} />}
    </header>
  );
}
