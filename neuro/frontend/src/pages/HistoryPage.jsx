import { useEffect, useState, useCallback } from "react";
import HistoryTable from "../components/HistoryTable";
import HistoryChart from "../components/HistoryChart";
import { getHistory, deletePrediction } from "../api/fmri";

const PAGE_SIZE = 10;

function ConfirmModal({ patientId, onConfirm, onCancel, loading }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative z-10 w-full max-w-md bg-slate-800 border border-slate-700 rounded-2xl p-6 shadow-2xl space-y-4">
        <h3 className="text-lg font-semibold text-white">Delete Prediction Record</h3>
        <p className="text-sm text-slate-300">
          Are you sure you want to permanently delete the record for patient{" "}
          <span className="font-mono font-semibold text-white">"{patientId}"</span>? This cannot be undone.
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

export default function HistoryPage() {
  const [predictions, setPredictions] = useState([]);
  const [skip, setSkip] = useState(0);
  const [status, setStatus] = useState("loading");
  const [errorMsg, setErrorMsg] = useState(null);
  const [hasMore, setHasMore] = useState(true);

  // delete state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const loadPage = useCallback(async (nextSkip, append = false) => {
    setStatus("loading");
    try {
      const data = await getHistory({ limit: PAGE_SIZE, skip: nextSkip });
      setPredictions(prev => append ? [...prev, ...data] : data);
      setHasMore(data.length === PAGE_SIZE);
      setSkip(nextSkip);
      setStatus("ready");
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || "Could not load prediction history.");
      setStatus("error");
    }
  }, []);

  useEffect(() => { loadPage(0); }, [loadPage]);

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      await deletePrediction(deleteTarget.id);
      setPredictions(prev => prev.filter(p => p.id !== deleteTarget.id));
      setDeleteTarget(null);
      showToast("Record deleted successfully.");
    } catch (err) {
      showToast(err.response?.data?.detail || "Could not delete record.", "error");
    } finally {
      setDeleteLoading(false);
    }
  }, [deleteTarget]);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl shadow-xl text-sm font-medium flex items-center gap-2 ${
          toast.type === "error" ? "bg-red-600 text-white" : "bg-teal-600 text-white"
        }`}>
          {toast.type === "error" ? "⚠" : "✓"} {toast.msg}
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <ConfirmModal
          patientId={deleteTarget.patientId}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
          loading={deleteLoading}
        />
      )}

      {/* Page header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Prediction History</h1>
        <p className="text-sm text-slate-400 mt-1">All past fMRI scans analyzed for this account.</p>
      </div>

      {/* Loading skeleton */}
      {status === "loading" && predictions.length === 0 && (
        <div className="rounded-xl bg-slate-800/50 border border-slate-700 p-12 text-center">
          <div className="inline-block w-8 h-8 border-2 border-teal-500/30 border-t-teal-500 rounded-full animate-spin mb-3" />
          <p className="text-sm text-slate-400">Loading history…</p>
        </div>
      )}

      {/* Error */}
      {status === "error" && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-6 text-sm text-red-400">
          {errorMsg}
        </div>
      )}

      {/* Chart + Table */}
      {predictions.length > 0 && (
        <div className="space-y-6">
          <HistoryChart predictions={predictions} />
          <HistoryTable
            predictions={predictions}
            onDelete={(id, patientId) => setDeleteTarget({ id, patientId })}
          />

          {hasMore && (
            <div className="text-center">
              <button
                onClick={() => loadPage(skip + PAGE_SIZE, true)}
                disabled={status === "loading"}
                className="px-5 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm font-medium transition-colors disabled:opacity-50"
              >
                {status === "loading" ? "Loading…" : "Load more"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Empty state */}
      {status === "ready" && predictions.length === 0 && (
        <div className="rounded-xl bg-slate-800/50 border border-slate-700 p-12 text-center space-y-3">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-slate-700/60">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-7 w-7 text-slate-500">
              <path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /><path d="M12 7v5l3 2" />
            </svg>
          </div>
          <p className="text-white font-medium">No scans yet</p>
          <p className="text-sm text-slate-400">Upload an fMRI scan to see analysis history here.</p>
        </div>
      )}
    </div>
  );
}
