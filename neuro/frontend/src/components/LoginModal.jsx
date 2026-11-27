import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";

export default function LoginModal({ onClose }) {
  const { login, authError, isLoading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const navigate = useNavigate();

  const submit = async (e) => {
    if (e) e.preventDefault();
    const ok = await login({ email, password });
    if (ok) {
      onClose?.();
      navigate('/dashboard');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white dark:bg-slate-800 rounded-lg w-full max-w-md p-6 shadow-lg">
        <h3 className="text-lg font-semibold mb-2">Sign in</h3>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="block text-sm">Email</label>
            <input className="mt-1 w-full p-2 border rounded" value={email} onChange={(e)=>setEmail(e.target.value)} required />
          </div>
          <div>
            <label className="block text-sm">Password</label>
            <input type="password" className="mt-1 w-full p-2 border rounded" value={password} onChange={(e)=>setPassword(e.target.value)} required />
          </div>
          {authError && <div className="text-sm text-rose-500">{authError}</div>}
          <div className="flex items-center justify-end gap-2 mt-2">
            <button type="button" onClick={onClose} className="px-3 py-2 rounded">Cancel</button>
            <button type="submit" disabled={isLoading} className="px-4 py-2 bg-indigo-600 text-white rounded">{isLoading? 'Signing in...':'Sign in'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
