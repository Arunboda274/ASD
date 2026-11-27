import axiosClient from "./axiosClient";

const POLL_INTERVAL_MS = 1500;
const POLL_TIMEOUT_MS = 45 * 60 * 1000; // generous: CPU-only preprocessing can take minutes

// POST /fmri/upload?patient_id=... — multipart upload. The backend validates the file and starts the
// analysis as a background job (202). Use getJob()/uploadScan() to follow its real progress.
export const startUpload = async ({ patientId, scanDate, file, onUploadProgress, signal }) => {
  const formData = new FormData();
  formData.append("file", file);
  const params = { patient_id: patientId };
  if (scanDate) params.scan_date = scanDate;
  const { data } = await axiosClient.post("/fmri/upload", formData, {
    params,
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress,
    signal,
  });
  return data; // { job_id, status, stages[], ... }
};

// GET /fmri/jobs/{job_id} — real per-stage status reported by the backend pipeline
export const getJob = async (jobId, signal) => {
  const { data } = await axiosClient.get(`/fmri/jobs/${jobId}`, { signal });
  return data;
};

// Uploads a scan, follows the backend job until it finishes, then returns the stored PredictionOut.
// onJobUpdate(job) receives every polled job snapshot (stage statuses are never simulated).
export const uploadScan = async ({ patientId, scanDate, file, onUploadProgress, onJobUpdate, signal }) => {
  const started = await startUpload({ patientId, scanDate, file, onUploadProgress, signal });
  onJobUpdate?.(started);
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  let job = started;
  while (job.status !== "completed" && job.status !== "failed") {
    if (Date.now() > deadline) throw new Error("Timed out while waiting for the analysis to finish.");
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
    job = await getJob(started.job_id, signal);
    onJobUpdate?.(job);
  }
  if (job.status === "failed") {
    const err = new Error(job.error?.message || "The analysis failed.");
    err.job = job;
    throw err;
  }
  return getPrediction(job.prediction_id);
};

// GET /fmri/history?limit=&skip=
export const getHistory = async ({ limit = 20, skip = 0 } = {}) => {
  const { data } = await axiosClient.get("/fmri/history", { params: { limit, skip } });
  return data; // PredictionOut[]
};

// GET /fmri/{prediction_id}
export const getPrediction = async (predictionId) => {
  const { data } = await axiosClient.get(`/fmri/${predictionId}`);
  return data; // PredictionOut
};

// GET /fmri/model-info
export const getModelInfo = async () => {
  const { data } = await axiosClient.get("/fmri/model-info");
  return data;
};

// Generated images are only served to their owner, so they are fetched with the auth header and
// turned into object URLs (a plain <img src> cannot send the bearer token).
const imageCache = new Map();
export const getPredictionImageUrl = async (predictionId, kind, plane) => {
  const key = `${predictionId}/${kind}/${plane}`;
  if (imageCache.has(key)) return imageCache.get(key);
  const { data } = await axiosClient.get(`/fmri/${predictionId}/images/${kind}/${plane}`, { responseType: "blob" });
  const url = URL.createObjectURL(data);
  imageCache.set(key, url);
  return url;
};

// DELETE /fmri/{prediction_id}
export const deletePrediction = async (predictionId) => {
  const { data } = await axiosClient.delete(`/fmri/${predictionId}`);
  // Revoke cached image URLs for this prediction
  for (const key of imageCache.keys()) {
    if (key.startsWith(predictionId + "/")) {
      URL.revokeObjectURL(imageCache.get(key));
      imageCache.delete(key);
    }
  }
  return data;
};
