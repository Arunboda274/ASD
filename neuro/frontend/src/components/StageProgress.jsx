const ICON = {
  pending: <span className="h-4 w-4 rounded-full border-2 border-slate-300" />,
  running: <span className="h-4 w-4 animate-spin rounded-full border-2 border-sky-200 border-t-sky-600" />,
  completed: (
    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-white">✓</span>
  ),
  skipped: (
    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-slate-300 text-[10px] font-bold text-white">–</span>
  ),
  failed: <span className="flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">!</span>,
};

const STATUS_TEXT = { skipped: "Not applied", failed: "Failed", running: "In progress" };

/**
 * Renders the stages exactly as reported by the backend job (nothing here is simulated).
 * `stages` = [{ key, label, status: pending|running|completed|skipped|failed, detail }]
 */
export default function StageProgress({ stages }) {
  const done = stages.filter((s) => ["completed", "skipped"].includes(s.status)).length;
  const pct = Math.round((done / stages.length) * 100);
  return (
    <div className="rounded-2xl border border-sky-100 bg-white/80 p-4">
      <div className="mb-3 flex items-center justify-between text-xs text-slate-500">
        <span className="font-semibold uppercase tracking-[0.18em]">Processing</span>
        <span className="font-mono">{pct}%</span>
      </div>
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-sky-100">
        <div className="h-full rounded-full bg-[#0284C7] transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
      <ol className="space-y-2">
        {stages.map((s) => (
          <li key={s.key} className="flex items-start gap-3">
            <span className="mt-0.5 shrink-0">{ICON[s.status] || ICON.pending}</span>
            <div className="min-w-0">
              <p className={`text-sm ${s.status === "pending" ? "text-slate-400" : "font-medium text-slate-800"} ${s.status === "failed" ? "text-red-700" : ""}`}>
                {s.label}
                {STATUS_TEXT[s.status] && s.status !== "running" && (
                  <span className="ml-2 text-xs font-normal text-slate-500">· {STATUS_TEXT[s.status]}</span>
                )}
              </p>
              {s.detail && s.status !== "pending" && (
                <p className={`text-xs ${s.status === "failed" ? "text-red-600" : "text-slate-500"}`}>{s.detail}</p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
