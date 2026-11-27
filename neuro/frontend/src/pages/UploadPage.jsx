import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import UploadPanel from "../components/UploadPanel";
import PredictionResultCard from "../components/PredictionResultCard";

export default function UploadPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [result, setResult] = useState(null);

  const isVerified = user?.verification_status === "verified";
  const isPending = user?.verification_status === "pending";
  const isRejected = user?.verification_status === "rejected";

  const statusBadge = () => {
    if (isPending) return { text: "Pending Verification", cls: "bg-amber-500/15 text-amber-300 border border-amber-500/30" };
    if (isRejected) return { text: "Registration Rejected", cls: "bg-red-500/15 text-red-400 border border-red-500/30" };
    return null;
  };

  const badge = statusBadge();

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Page header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Upload fMRI Scan</h1>
        <p className="text-sm text-slate-400 mt-1">
          Upload a NIfTI (.nii / .nii.gz) brain scan for AI-powered ASD analysis.
        </p>
      </div>

      {/* Verification warning banners */}
      {!isVerified && badge && (
        <div className={`rounded-xl p-4 flex items-start gap-3 ${badge.cls}`}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 mt-0.5 flex-shrink-0">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <path d="M12 8v4M12 16h.01" />
          </svg>
          <div>
            <p className="text-sm font-semibold">{badge.text}</p>
            {isPending && (
              <p className="text-xs mt-1 opacity-80">
                Your account is awaiting administrator review. Upload functionality will be enabled once your registration is approved.
              </p>
            )}
            {isRejected && (
              <p className="text-xs mt-1 opacity-80">
                Your registration was rejected. Please contact the administrator for further information.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Upload panel — only shown when verified */}
      {isVerified ? (
        <>
          <UploadPanel onResult={setResult} />
          {result && (
            <div className="space-y-4">
              <PredictionResultCard prediction={result} />
              <div className="flex gap-3">
                <button
                  onClick={() => navigate("/history")}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-sm font-medium transition-colors"
                >
                  View History
                </button>
                <button
                  onClick={() => setResult(null)}
                  className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm font-medium transition-colors"
                >
                  Upload Another Scan
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        /* Locked state card */
        <div className="rounded-xl bg-slate-800/50 border border-slate-700 p-12 text-center space-y-4">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-slate-700/60">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-8 w-8 text-slate-400">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">Upload Restricted</h2>
            <p className="text-sm text-slate-400 mt-2 max-w-md mx-auto">
              {isPending
                ? "Your account must be verified by an administrator before you can upload and analyze fMRI scans."
                : "Your account does not have upload access. Please contact your administrator."}
            </p>
          </div>
          <button
            onClick={() => navigate("/settings")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm font-medium transition-colors"
          >
            View Profile Status
          </button>
        </div>
      )}
    </div>
  );
}
