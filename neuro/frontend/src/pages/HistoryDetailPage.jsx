import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import PredictionResultCard from "../components/PredictionResultCard";
import { getPrediction, deletePrediction } from "../api/fmri";

function ConfirmModal({ patientId, onConfirm, onCancel, loading }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative z-10 w-full max-w-md bg-slate-800 border border-slate-700 rounded-2xl p-6 shadow-2xl space-y-4">
        <h3 className="text-lg font-semibold text-white">Delete Prediction Record</h3>
        <p className="text-sm text-slate-300">
          Permanently delete the record for patient{" "}
          <span className="font-mono font-semibold text-white">"{patientId}"</span>?
          This action cannot be undone.
        </p>
        <div className="flex gap-3 justify-end">
          <button
            onClick={onCancel}
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm font-medium transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-medium transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            {loading && <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

export default function HistoryDetailPage() {
  const { predictionId } = useParams();
  const navigate = useNavigate();
  const [prediction, setPrediction] = useState(null);
  const [status, setStatus] = useState("loading");
  const [errorMsg, setErrorMsg] = useState(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    getPrediction(predictionId)
      .then(data => { setPrediction(data); setStatus("ready"); })
      .catch(err => {
        setErrorMsg(err.response?.data?.detail || "Could not load this prediction.");
        setStatus("error");
      });
  }, [predictionId]);

  const handleDelete = async () => {
    setDeleteLoading(true);
    try {
      await deletePrediction(predictionId);
      setShowConfirm(false);
      showToast("Record deleted.");
      setTimeout(() => navigate("/history"), 1200);
    } catch (err) {
      showToast(err.response?.data?.detail || "Could not delete record.", "error");
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl shadow-xl text-sm font-medium ${
          toast.type === "error" ? "bg-red-600 text-white" : "bg-teal-600 text-white"
        }`}>
          {toast.type === "error" ? "⚠ " : "✓ "}{toast.msg}
        </div>
      )}

      {/* Confirm dialog */}
      {showConfirm && prediction && (
        <ConfirmModal
          patientId={prediction.patient_id}
          onConfirm={handleDelete}
          onCancel={() => setShowConfirm(false)}
          loading={deleteLoading}
        />
      )}

      {/* Nav row */}
      <div className="flex items-center justify-between">
        <Link to="/history" className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-400 hover:text-teal-300 transition-colors">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
            <path d="M19 12H5M12 5l-7 7 7 7" />
          </svg>
          Back to History
        </Link>

        {status === "ready" && prediction && (
          <button
            onClick={() => setShowConfirm(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-900/40 hover:bg-red-700/60 text-red-400 hover:text-red-300 text-sm font-medium transition-colors border border-red-800/40"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-1 14H6L5 6" />
              <path d="M10 11v6M14 11v6" />
              <path d="M9 6V4h6v2" />
            </svg>
            Delete Record
          </button>
        )}
      </div>

      {/* Content */}
      {status === "loading" && (
        <div className="rounded-xl bg-slate-800/50 border border-slate-700 p-12 text-center">
          <div className="inline-block w-8 h-8 border-2 border-teal-500/30 border-t-teal-500 rounded-full animate-spin mb-3" />
          <p className="text-sm text-slate-400">Loading prediction…</p>
        </div>
      )}
      {status === "error" && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-6 text-sm text-red-400">
          {errorMsg}
        </div>
      )}
      {status === "ready" && prediction && (
        <PredictionResultCard prediction={prediction} />
      )}
    </div>
  );
}
