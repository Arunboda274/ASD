import { useState } from "react";
import PlaneViewer from "./PlaneViewer";
import { generateReport, downloadReport } from "../api/reports";

const card = "rounded-[30px] border border-sky-100 bg-white/70 p-6 shadow-[0_12px_32px_rgba(14,116,144,0.06)] backdrop-blur-xl";
const label = "text-xs font-semibold uppercase tracking-[0.18em] text-slate-500";

const pct = (v, d = 1) => (v == null ? "—" : `${(v * 100).toFixed(d)}%`);
const num = (v, d = 3) => (v == null ? "—" : Number(v).toFixed(d));
const fmtDate = (v) => (v ? new Date(v).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "—");

function Row({ k, children }) {
  return (
    <div className="flex justify-between gap-4 border-b border-sky-50 py-1.5 text-sm last:border-0">
      <dt className="text-slate-500">{k}</dt>
      <dd className="text-right font-medium text-slate-800">{children}</dd>
    </div>
  );
}

function ProbBar({ name, value, color, threshold }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="font-medium text-slate-700">{name}</span>
        <span className="font-mono font-semibold text-slate-900">{pct(value)}</span>
      </div>
      <div className="relative h-3 rounded-full bg-sky-100">
        <div className={`h-3 rounded-full ${color}`} style={{ width: `${Math.min(100, Math.max(0, (value ?? 0) * 100))}%` }} />
        {threshold != null && <div className="absolute -top-1 h-5 w-0.5 bg-slate-700" style={{ left: `${threshold * 100}%` }} title={`Threshold ${threshold}`} />}
      </div>
    </div>
  );
}

/** Strip plot of the sample-level sigmoid outputs vs. the subject-level mean. */
function SampleStrip({ probs, mean, threshold }) {
  if (!probs?.length) return null;
  return (
    <div>
      <p className={label}>Sample-level outputs ({probs.length})</p>
      <svg viewBox="0 0 400 46" className="mt-2 w-full" role="img" aria-label="Sample-level ASD probabilities">
        <rect x="0" y="18" width="400" height="10" rx="5" fill="#e0f2fe" />
        {probs.map((p, i) => (
          <circle key={i} cx={p * 400} cy={23} r="3" fill="#0284C7" fillOpacity="0.35" />
        ))}
        <line x1={threshold * 400} x2={threshold * 400} y1="8" y2="38" stroke="#475569" strokeDasharray="3 2" />
        <line x1={mean * 400} x2={mean * 400} y1="4" y2="42" stroke="#0F172A" strokeWidth="2.5" />
        <text x="0" y="46" fontSize="9" fill="#64748b">0</text>
        <text x="392" y="46" fontSize="9" fill="#64748b">1</text>
      </svg>
      <p className="text-xs text-slate-500">Dots: individual samples · solid line: subject-level mean · dashed: threshold</p>
    </div>
  );
}

export default function PredictionResultCard({ prediction: p }) {
  const [reportState, setReportState] = useState("idle");
  const [reportError, setReportError] = useState(null);

  const isAsd = p.prediction === "ASD" || p.prediction === "ASD Detected";
  const asd = p.asd_probability ?? p.probabilities?.ASD ?? (isAsd ? p.confidence : 1 - p.confidence);
  const control = p.control_probability ?? (asd == null ? null : 1 - asd);
  const threshold = p.threshold ?? 0.5;
  const meta = p.scan_metadata || {};
  const qc = p.qc_metrics;
  const pre = p.preprocessing || {};
  const inf = p.inference || {};
  const rep = inf.representative_sample;
  const stats = inf.sample_stats;
  const isLegacy = p.asd_probability == null && !p.n_samples;

  const handleGenerateReport = async () => {
    setReportState("generating");
    setReportError(null);
    try {
      await generateReport(p.id);
      await downloadReport(p.id, p.patient_id);
      setReportState("ready");
    } catch (err) {
      setReportError(err.response?.data?.detail || "Could not generate the report. Try again.");
      setReportState("error");
    }
  };

  return (
    <div className="space-y-5">
      {/* A. Classification */}
      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className={label}>Patient</p>
            <p className="font-mono text-lg text-slate-900">{p.patient_id}</p>
            <p className="mt-1 text-xs text-slate-500">Subject-level result{p.n_samples ? ` aggregated from ${p.n_samples} samples` : ""}</p>
          </div>
          <div className={`rounded-2xl px-6 py-3 text-center ${isAsd ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] opacity-70">Predicted class</p>
            <p className="text-2xl font-bold">{isAsd ? "ASD" : "TD / Control"}</p>
          </div>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="space-y-4">
            <ProbBar name="ASD probability" value={asd} color="bg-red-500" threshold={threshold} />
            <ProbBar name="Control probability" value={control} color="bg-emerald-500" />
            <p className="text-xs text-slate-500">
              Mean of the model’s sigmoid outputs. This is a raw model score, not a clinically calibrated confidence.
            </p>
          </div>
          <dl className="rounded-2xl bg-sky-50/50 px-4 py-2">
            <Row k="Classification threshold">{num(threshold, 2)}</Row>
            <Row k="Samples evaluated">{p.n_samples ?? "—"}</Row>
            <Row k="Processing status">
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">Completed</span>
              {qc && (
                <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${qc.passed ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
                  QC {qc.passed ? "passed" : "failed"}
                </span>
              )}
            </Row>
            <Row k="Model">{p.model_version || "—"}</Row>
          </dl>
        </div>

        {stats && (
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <SampleStrip probs={inf.sample_probabilities} mean={asd} threshold={threshold} />
            <dl className="rounded-2xl bg-sky-50/50 px-4 py-2">
              <Row k="Samples ≥ threshold">{pct(stats.fraction_samples_asd, 0)}</Row>
              <Row k="Sample min / median / max">{num(stats.min)} / {num(stats.median)} / {num(stats.max)}</Row>
              <Row k="Sample std. deviation">{num(stats.std)}</Row>
            </dl>
          </div>
        )}
        {isLegacy && (
          <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
            This record was created by an earlier version of the application and has no tri-planar details.
          </p>
        )}
      </section>

      {/* B. Multi-planar visualisation */}
      <section className={card}>
        <h3 className="text-lg font-semibold text-slate-900">Multi-planar Grad-CAM</h3>
        <p className="mb-4 mt-1 text-sm text-slate-500">
          Original slice, Grad-CAM heatmap and overlay for each anatomical plane.
        </p>
        <PlaneViewer prediction={p} />
        {rep && (
          <div className="mt-5 rounded-2xl border border-sky-100 bg-sky-50/50 p-4 text-sm text-slate-600">
            <p>
              <span className="font-semibold text-slate-800">Explained sample:</span> timepoint {rep.timepoint}, axial slice {rep.z_index}
              {" "}(sample ASD output {num(rep.asd_probability)}). Chosen as the sample closest to the subject-level mean.
            </p>
            <p className="mt-2 text-xs text-slate-500">
              {p.gradcam?.note ||
                "Grad-CAM explains this single sample, not the aggregated subject-level prediction. It is explanatory evidence, not a validated biomarker."}
            </p>
          </div>
        )}
      </section>

      {/* C. Additional information */}
      <section className={card}>
        <h3 className="mb-3 text-lg font-semibold text-slate-900">Scan, quality control and model details</h3>
        <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
          <dl>
            <p className={`${label} mb-1`}>Scan</p>
            <Row k="Patient ID"><span className="font-mono">{p.patient_id}</span></Row>
            <Row k="Scan date">{p.scan_date || "Not provided"}</Row>
            <Row k="Processed">{fmtDate(p.processing_date || p.timestamp)}</Row>
            <Row k="Dimensions (x, y, z, t)">{meta.shape ? meta.shape.join(" × ") : "—"}</Row>
            <Row k="Voxel size (mm)">{meta.voxel_size ? meta.voxel_size.join(" × ") : "—"}</Row>
            <Row k="TR">{meta.tr ? `${meta.tr} s` : "—"}</Row>
            <Row k="Orientation">{meta.orientation || "—"}</Row>
          </dl>
          <dl>
            <p className={`${label} mb-1`}>Quality control</p>
            {qc ? (
              <>
                <Row k="Result">{qc.passed ? "Passed" : "Failed"}</Row>
                <Row k="Head motion assessed">{qc.motion_assessed ? "Yes" : "No"}</Row>
                <Row k="Mean / max FD">{qc.motion_assessed ? `${num(qc.frame_wise_displacement_mean)} / ${num(qc.frame_wise_displacement_max)} mm` : "—"}</Row>
                <Row k="Median temporal SNR">{num(qc.temporal_snr_median, 1)}</Row>
                <Row k="Non-finite voxels">{qc.nonfinite_fraction != null ? pct(qc.nonfinite_fraction, 2) : "—"}</Row>
              </>
            ) : (
              <p className="text-sm text-slate-500">Not available.</p>
            )}
            {qc?.warnings?.map((w) => (
              <p key={w} className="mt-1 text-xs text-amber-700">⚠ {w}</p>
            ))}
          </dl>
        </div>

        <details className="mt-5 rounded-2xl border border-sky-100 bg-white/70 px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-slate-800">Preprocessing summary</summary>
          {pre.mode ? (
            <div className="mt-3 space-y-2 text-sm text-slate-600">
              <p>
                Mode: <span className="font-mono">{pre.mode}</span> ·{" "}
                {pre.equivalent_to_training_data ? "same data path as model training" : "NOT verified to match the training data"}
              </p>
              {Object.entries(pre.stages || {}).map(([k, s]) => (
                <p key={k}><span className="font-semibold capitalize">{k}</span> — {s.status}: {s.detail}</p>
              ))}
              {(pre.notes || []).map((n) => <p key={n} className="text-xs text-slate-500">{n}</p>)}
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-500">Not recorded for this record.</p>
          )}
        </details>

        <details className="mt-3 rounded-2xl border border-sky-100 bg-white/70 px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-slate-800">Model information</summary>
          <dl className="mt-2">
            <Row k="Architecture">Tri-Planar shared ResNet50 (Keras)</Row>
            <Row k="Inputs">sagittal, coronal, axial · 128×128×3</Row>
            <Row k="Output">Sigmoid P(ASD) · 0 = TD/Control, 1 = ASD</Row>
            <Row k="Version">{p.model_version || "—"}</Row>
            <Row k="Sampling">{inf.sampling ? `${inf.sampling.samples_per_subject} samples, seed ${inf.sampling.seed}` : "—"}</Row>
            <Row k="Grad-CAM layer">{p.gradcam?.layer || "conv5_block3_out"}</Row>
          </dl>
        </details>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-sky-100 pt-5">
          <p className="max-w-xl text-xs text-slate-500">
            Research and decision-support prototype. Not an independently validated diagnostic device; do not use as the
            sole basis for a clinical decision.
          </p>
          <button
            onClick={handleGenerateReport}
            disabled={reportState === "generating"}
            className="rounded-full bg-[#0284C7] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {reportState === "generating" ? "Generating…" : "Download PDF report"}
          </button>
        </div>
        {reportError && <p className="mt-2 text-sm text-red-700">{reportError}</p>}
      </section>
    </div>
  );
}
