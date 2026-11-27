import { Link } from "react-router-dom";

export default function HistoryTable({ predictions, onDelete }) {
  if (predictions.length === 0) {
    return (
      <div className="rounded-xl bg-slate-800/50 border border-slate-700 p-10 text-center">
        <p className="text-sm text-slate-400">No scans analyzed yet.</p>
        <p className="text-xs text-slate-500 mt-1">Results will appear here once you analyze a scan.</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl overflow-hidden border border-slate-700">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-slate-800/80 text-left text-xs uppercase tracking-wider text-slate-400 border-b border-slate-700">
            <th className="px-5 py-3 font-medium">Patient</th>
            <th className="px-5 py-3 font-medium">Timestamp</th>
            <th className="px-5 py-3 font-medium">Prediction</th>
            <th className="px-5 py-3 font-medium">ASD Prob.</th>
            <th className="px-5 py-3 font-medium text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-700/60">
          {predictions.map(p => (
            <tr key={p.id} className="bg-slate-900/40 hover:bg-slate-800/60 transition-colors">
              <td className="px-5 py-3.5 font-mono text-white">{p.patient_id}</td>
              <td className="px-5 py-3.5 text-slate-400 text-xs font-mono">
                {new Date(p.timestamp).toLocaleString()}
              </td>
              <td className="px-5 py-3.5">
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  p.prediction === "ASD"
                    ? "bg-red-500/15 text-red-400"
                    : "bg-emerald-500/15 text-emerald-400"
                }`}>
                  {p.prediction}
                </span>
              </td>
              <td className="px-5 py-3.5 font-mono text-slate-300">
                {Math.round((p.asd_probability ?? (p.prediction === "ASD" ? p.confidence : 1 - p.confidence)) * 100)}%
              </td>
              <td className="px-5 py-3.5">
                <div className="flex items-center justify-end gap-2">
                  <Link
                    to={`/history/${p.id}`}
                    className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-medium transition-colors"
                  >
                    View
                  </Link>
                  {onDelete && (
                    <button
                      onClick={() => onDelete(p.id, p.patient_id)}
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
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
