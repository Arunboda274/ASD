import { useState } from "react";
import AuthImage from "./AuthImage";

const PLANES = ["sagittal", "coronal", "axial"];
const VIEWS = [
  { key: "compare", label: "All three" },
  { key: "original", label: "Original" },
  { key: "heatmap", label: "Grad-CAM" },
  { key: "overlay", label: "Overlay" },
];
const KIND_LABEL = { original: "Original", heatmap: "Grad-CAM", overlay: "Overlay" };

function Toggle({ options, value, onChange }) {
  return (
    <div className="flex gap-1 rounded-full bg-sky-50 p-1">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => onChange(o.key)}
          className={`rounded-full px-3.5 py-1.5 text-sm font-medium capitalize transition ${
            value === o.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Sagittal / Coronal / Axial viewer showing the real images returned by the backend. */
export default function PlaneViewer({ prediction }) {
  const [plane, setPlane] = useState("axial");
  const [view, setView] = useState("compare");
  const available = prediction.overlay_refs && Object.keys(prediction.overlay_refs).length > 0;

  if (!available) {
    return <p className="rounded-2xl border border-dashed border-sky-200 bg-sky-50/40 p-4 text-sm text-slate-500">No Grad-CAM images were stored for this record.</p>;
  }

  const kinds = view === "compare" ? ["original", "heatmap", "overlay"] : [view];
  const info = prediction.gradcam?.planes?.[plane];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Toggle options={PLANES.map((p) => ({ key: p, label: p }))} value={plane} onChange={setPlane} />
        <Toggle options={VIEWS} value={view} onChange={setView} />
      </div>
      <div className={`grid gap-4 ${kinds.length === 3 ? "md:grid-cols-3" : "mx-auto max-w-md"}`}>
        {kinds.map((kind) => (
          <figure key={kind}>
            <AuthImage
              predictionId={prediction.id}
              kind={kind}
              plane={plane}
              alt={`${plane} ${KIND_LABEL[kind]}`}
              className="aspect-square w-full rounded-2xl border border-sky-100"
            />
            <figcaption className="mt-1.5 text-center text-xs font-medium text-slate-500 capitalize">
              {plane} · {KIND_LABEL[kind]}
            </figcaption>
          </figure>
        ))}
      </div>
      {info && info.heatmap_nonzero === false && (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Grad-CAM is all zero for this plane: no region increased the ASD output for this sample, so the heatmap is blank.
        </p>
      )}
      {view !== "original" && (
        <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-500">
          <span>Lower influence</span>
          <div className="h-2 w-40 rounded-full bg-jet-gradient" />
          <span>Higher influence on ASD output</span>
        </div>
      )}
    </div>
  );
}
