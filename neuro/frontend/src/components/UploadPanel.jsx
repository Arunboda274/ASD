import { useRef, useState } from "react";
import { uploadScan } from "../api/fmri";
import StageProgress from "./StageProgress";

const MAX_UPLOAD_MB = Number(import.meta.env.VITE_MAX_UPLOAD_MB) || 1024;
const PATIENT_ID_RE = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,63}$/;
const UPLOAD_STAGE = { key: "upload", label: "Uploading fMRI scan" };

function isValidNiftiFile(file) {
  if (!file) return false;
  const name = file.name.toLowerCase();
  return name.endsWith(".nii") || name.endsWith(".nii.gz");
}

const formatSize = (bytes) => (bytes > 1e9 ? `${(bytes / 1e9).toFixed(2)} GB` : `${(bytes / 1e6).toFixed(1)} MB`);

export default function UploadPanel({ onResult }) {
  const [patientId, setPatientId] = useState("");
  const [scanDate, setScanDate] = useState("");
  const [file, setFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [status, setStatus] = useState("idle"); // idle | uploading | processing | error
  const [uploadPct, setUploadPct] = useState(0);
  const [jobStages, setJobStages] = useState([]);
  const [errorMsg, setErrorMsg] = useState(null);
  const fileInputRef = useRef(null);

  const resetFile = () => {
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFileSelect = (selected) => {
    if (!selected) return;
    if (!isValidNiftiFile(selected)) {
      setErrorMsg("Only .nii or .nii.gz files are accepted.");
      resetFile();
      return;
    }
    if (selected.size > MAX_UPLOAD_MB * 1024 * 1024) {
      setErrorMsg(`This file is ${formatSize(selected.size)}; the limit is ${MAX_UPLOAD_MB} MB.`);
      resetFile();
      return;
    }
    if (selected.size === 0) {
      setErrorMsg("This file is empty.");
      resetFile();
      return;
    }
    setErrorMsg(null);
    setFile(selected);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!PATIENT_ID_RE.test(patientId.trim())) {
      setErrorMsg("Enter a patient ID (1–64 characters: letters, digits, space, . _ -).");
      return;
    }
    if (!file) {
      setErrorMsg("Choose a .nii or .nii.gz file to analyze.");
      return;
    }

    setErrorMsg(null);
    setJobStages([]);
    setStatus("uploading");
    setUploadPct(0);

    try {
      const result = await uploadScan({
        patientId: patientId.trim(),
        scanDate: scanDate || undefined,
        file,
        onUploadProgress: (evt) => {
          const total = Number(evt?.total) || 0;
          setUploadPct(total > 0 ? Math.round((evt.loaded * 100) / total) : 0);
        },
        onJobUpdate: (job) => {
          setStatus("processing");
          setJobStages(job.stages || []);
        },
      });
      setStatus("idle");
      onResult?.(result);
      setPatientId("");
      setScanDate("");
      resetFile();
    } catch (err) {
      setStatus("error");
      if (err.job?.stages) setJobStages(err.job.stages);
      const detail = err.response?.data?.detail;
      setErrorMsg(
        (typeof detail === "string" ? detail : null) ||
          err.message ||
          "The scan could not be processed. Please try again."
      );
    }
  };

  const isBusy = status === "uploading" || status === "processing";
  const uploadStage = {
    ...UPLOAD_STAGE,
    status: status === "uploading" ? "running" : "completed",
    detail: status === "uploading" ? `${uploadPct}%` : file ? `${formatSize(file.size)} uploaded` : "",
  };
  const showStages = status === "uploading" || status === "processing" || (status === "error" && jobStages.length > 0);

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-[30px] border border-sky-100 bg-white/70 p-6 shadow-[0_12px_32px_rgba(14,116,144,0.06)] backdrop-blur-xl">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">Analyze a scan</h2>
        <p className="mt-1 text-sm text-slate-500">
          Upload a 4D resting-state fMRI NIfTI file. The scan is quality-checked, preprocessed, classified by the
          Tri-Planar ResNet50 model and explained with plane-specific Grad-CAM.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.18em] text-slate-500" htmlFor="patient-id">
            Patient ID
          </label>
          <input
            id="patient-id"
            type="text"
            className="w-full rounded-full border border-sky-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-sky-400"
            placeholder="e.g. P-00231"
            value={patientId}
            onChange={(e) => setPatientId(e.target.value)}
            disabled={isBusy}
            maxLength={64}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.18em] text-slate-500" htmlFor="scan-date">
            Scan date <span className="font-normal normal-case tracking-normal">(optional)</span>
          </label>
          <input
            id="scan-date"
            type="date"
            className="w-full rounded-full border border-sky-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-sky-400"
            value={scanDate}
            onChange={(e) => setScanDate(e.target.value)}
            disabled={isBusy}
          />
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
          fMRI scan (.nii / .nii.gz)
        </label>
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (!isBusy) handleFileSelect(e.dataTransfer.files?.[0]);
          }}
          onClick={() => !isBusy && fileInputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-9 text-center transition ${
            isDragging ? "border-sky-500 bg-sky-50" : "border-sky-200 hover:bg-sky-50/60"
          } ${isBusy ? "pointer-events-none opacity-60" : ""}`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".nii,.nii.gz"
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
          />
          {file ? (
            <>
              <p className="font-mono text-sm text-slate-900">{file.name}</p>
              <p className="text-xs text-slate-500">{formatSize(file.size)} · click to choose a different file</p>
            </>
          ) : (
            <>
              <p className="text-sm text-slate-700">Drop a file here, or click to browse</p>
              <p className="text-xs text-slate-400">.nii or .nii.gz · 4D resting-state fMRI · up to {MAX_UPLOAD_MB} MB</p>
            </>
          )}
        </div>
      </div>

      {showStages && <StageProgress stages={[uploadStage, ...jobStages]} />}

      {errorMsg && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {errorMsg}
        </div>
      )}

      <button
        type="submit"
        disabled={isBusy}
        className="w-full rounded-full bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(15,23,42,0.18)] transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isBusy ? "Analyzing…" : "Analyze scan"}
      </button>
    </form>
  );
}
