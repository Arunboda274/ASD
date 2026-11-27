import { useState } from "react";
import UploadPanel from "../components/UploadPanel";
import PredictionResultCard from "../components/PredictionResultCard";

// Legacy standalone page: now backed by the real upload -> job -> prediction flow.
export default function UploadsPage() {
  const [result, setResult] = useState(null);
  return (
    <div className="mx-auto max-w-5xl space-y-6 py-8">
      <h1 className="text-2xl font-semibold">Uploads</h1>
      <UploadPanel onResult={setResult} />
      {result && <PredictionResultCard prediction={result} />}
    </div>
  );
}
