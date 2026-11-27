import { useEffect, useState } from "react";
import { getPredictionImageUrl } from "../api/fmri";

/** Loads a generated brain image through the authenticated API. */
export default function AuthImage({ predictionId, kind, plane, alt, className = "" }) {
  const [state, setState] = useState({ url: null, status: "loading" });

  useEffect(() => {
    let active = true;
    setState({ url: null, status: "loading" });
    getPredictionImageUrl(predictionId, kind, plane)
      .then((url) => active && setState({ url, status: "ready" }))
      .catch(() => active && setState({ url: null, status: "missing" }));
    return () => {
      active = false;
    };
  }, [predictionId, kind, plane]);

  if (state.status === "ready") {
    return <img src={state.url} alt={alt} className={`bg-slate-900 object-contain ${className}`} />;
  }
  return (
    <div className={`flex aspect-square items-center justify-center rounded-2xl border border-dashed border-sky-200 bg-sky-50/50 text-xs text-slate-500 ${className}`}>
      {state.status === "loading" ? "Loading image…" : "Image not available for this record"}
    </div>
  );
}
