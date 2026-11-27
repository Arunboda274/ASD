import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { getHistory, deletePrediction } from "../api/fmri";
import axiosClient from "../api/axiosClient";

// ─── helpers ────────────────────────────────────────────────────────────────
function formatDate(ts) {
  if (!ts) return "—";
  return new Date(ts).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function PredBadge({ value }) {
  const isAsd = value === "ASD";
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
      isAsd ? "bg-red-500/15 text-red-400" : "bg-emerald-500/15 text-emerald-400"
    }`}>
      {value}
    </span>
  );
}

function ConfirmModal({ title, message, onConfirm, onCancel, loading }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative z-10 w-full max-w-md bg-slate-800 border border-slate-700 rounded-2xl p-6 shadow-2xl space-y-4">
        <h3 className="text-lg font-semibold text-white">{title}</h3>
        <p className="text-sm text-slate-300">{message}</p>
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

// ─── Main ReportsPage ────────────────────────────────────────────────────────
const PAGE_SIZE = 10;

export default function ReportsPage() {
  const navigate = useNavigate();
  const [records, setRecords] = useState([]);
  const [filtered, setFiltered] = useState([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("loading");
  const [errorMsg, setErrorMsg] = useState(null);
  const [skip, setSkip] = useState(0);
  const [hasMore, setHasMore] = useState(true);

  // delete state
  const [deleteTarget, setDeleteTarget] = useState(null); // { id, patientId }
  const [deleteLoading, setDeleteLoading] = useState(false);

  // report download state
  const [downloadingId, setDownloadingId] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);

  const showToast = (msg, type = "success") => {
    setToastMsg({ msg, type });
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadPage = useCallback(async (nextSkip, append = false) => {
    setStatus("loading");
    try {
      const data = await getHistory({ limit: PAGE_SIZE, skip: nextSkip });
      setRecords(prev => append ? [...prev, ...data] : data);
      setHasMore(data.length === PAGE_SIZE);
      setSkip(nextSkip);
      setStatus("ready");
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || "Could not load reports.");
      setStatus("error");
    }
  }, []);

  useEffect(() => { loadPage(0); }, [loadPage]);

  // filter by patient ID
  useEffect(() => {
    if (!search.trim()) {
      setFiltered(records);
    } else {
      const q = search.trim().toLowerCase();
      setFiltered(records.filter(r => r.patient_id?.toLowerCase().includes(q)));
    }
  }, [search, records]);

  // ── PDF download ──────────────────────────────────────────────────────────
  const handleDownload = async (prediction) => {
    setDownloadingId(prediction.id);
    try {
      // Step 1: generate (or re-use cached) report
      await axiosClient.post(`/reports/generate/${prediction.id}`);
      // Step 2: download the PDF blob
      const res = await axiosClient.get(`/reports/${prediction.id}/download`, { responseType: "blob" });
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `NeuroVision_Report_${prediction.patient_id || prediction.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("Report downloaded successfully.");
    } catch (err) {
      showToast(err.response?.data?.detail || "Could not generate report.", "error");
    } finally {
      setDownloadingId(null);
    }
  };

  // ── Delete ────────────────────────────────────────────────────────────────
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      await deletePrediction(deleteTarget.id);
      setRecords(prev => prev.filter(r => r.id !== deleteTarget.id));
      setDeleteTarget(null);
      showToast("Record deleted successfully.");
    } catch (err) {
      showToast(err.response?.data?.detail || "Could not delete record.", "error");
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Toast */}
      {toastMsg && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl shadow-xl text-sm font-medium flex items-center gap-2 ${
          toastMsg.type === "error" ? "bg-red-600 text-white" : "bg-teal-600 text-white"
        }`}>
          {toastMsg.type === "error" ? "⚠" : "✓"} {toastMsg.msg}
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <ConfirmModal
          title="Delete Prediction Record"
          message={`Are you sure you want to permanently delete the record for patient "${deleteTarget.patientId}"? This action cannot be undone.`}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTarget(null)}
          loading={deleteLoading}
        />
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Reports</h1>
          <p className="text-sm text-slate-400 mt-1">Download PDF reports for analyzed scans.</p>
        </div>
        {/* Search */}
        <div className="relative">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
            className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 pointer-events-none">
            <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
          </svg>
          <input
            type="text"
            placeholder="Search by patient ID…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9 pr-4 py-2 w-56 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-teal-500"
          />
        </div>
      </div>

      {/* Loading */}
      {status === "loading" && records.length === 0 && (
        <div className="rounded-xl bg-slate-800/50 border border-slate-700 p-12 text-center">
          <div className="inline-block w-8 h-8 border-2 border-teal-500/30 border-t-teal-500 rounded-full animate-spin mb-3" />
          <p className="text-sm text-slate-400">Loading reports…</p>
        </div>
      )}

      {/* Error */}
      {status === "error" && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-6 text-sm text-red-400">
          {errorMsg}
        </div>
      )}

      {/* Empty state */}
      {status === "ready" && filtered.length === 0 && (
        <div className="rounded-xl bg-slate-800/50 border border-slate-700 p-12 text-center space-y-3">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-slate-700/60">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-7 w-7 text-slate-500">
              <path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6M9 13h6M9 17h6" />
            </svg>
          </div>
          <p className="text-white font-medium">{search ? "No matching records" : "No reports yet"}</p>
          <p className="text-sm text-slate-400">
            {search ? "Try a different patient ID." : "Upload and analyze a scan to generate a report."}
          </p>
        </div>
      )}

      {/* Table */}
      {filtered.length > 0 && (
        <div className="rounded-xl overflow-hidden border border-slate-700">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-800/80 text-left text-xs uppercase tracking-wider text-slate-400 border-b border-slate-700">
                <th className="px-5 py-3 font-medium">Patient ID</th>
                <th className="px-5 py-3 font-medium">Date</th>
                <th className="px-5 py-3 font-medium">Result</th>
                <th className="px-5 py-3 font-medium">ASD Prob.</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/60">
              {filtered.map(p => (
                <tr key={p.id} className="bg-slate-900/40 hover:bg-slate-800/60 transition-colors">
                  <td className="px-5 py-3.5 font-mono text-white">{p.patient_id}</td>
                  <td className="px-5 py-3.5 text-slate-400">{formatDate(p.timestamp)}</td>
                  <td className="px-5 py-3.5"><PredBadge value={p.prediction} /></td>
                  <td className="px-5 py-3.5 font-mono text-slate-300">
                    {Math.round((p.asd_probability ?? (p.prediction === "ASD" ? p.confidence : 1 - p.confidence)) * 100)}%
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-end gap-2">
                      {/* View */}
                      <button
                        onClick={() => navigate(`/history/${p.id}`)}
                        className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-medium transition-colors"
                      >
                        View
                      </button>
                      {/* Download PDF */}
                      <button
                        onClick={() => handleDownload(p)}
                        disabled={downloadingId === p.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-medium transition-colors disabled:opacity-50"
                      >
                        {downloadingId === p.id ? (
                          <span className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5">
                            <path d="M12 16V4M7 11l5 5 5-5M4 19h16" />
                          </svg>
                        )}
                        PDF
                      </button>
                      {/* Delete */}
                      <button
                        onClick={() => setDeleteTarget({ id: p.id, patientId: p.patient_id })}
                        className="p-1.5 rounded-lg bg-red-900/40 hover:bg-red-700/60 text-red-400 hover:text-red-300 transition-colors"
                        title="Delete record"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5">
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6l-1 14H6L5 6" />
                          <path d="M10 11v6M14 11v6" />
                          <path d="M9 6V4h6v2" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Load more */}
          {hasMore && (
            <div className="bg-slate-800/50 border-t border-slate-700 px-5 py-3 text-center">
              <button
                onClick={() => loadPage(skip + PAGE_SIZE, true)}
                disabled={status === "loading"}
                className="text-sm text-teal-400 hover:text-teal-300 font-medium disabled:opacity-50 transition-colors"
              >
                {status === "loading" ? "Loading…" : "Load more"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
