import axiosClient from "./axiosClient";

// POST /reports/generate/{prediction_id}
export const generateReport = async (predictionId) => {
  const { data } = await axiosClient.post(`/reports/generate/${predictionId}`);
  return data; // { id, prediction_id, generated_at, download_url }
};

// GET /reports/{prediction_id}/download — streams a PDF file, trigger browser download
export const downloadReport = async (predictionId, patientId) => {
  const response = await axiosClient.get(`/reports/${predictionId}/download`, {
    responseType: "blob",
  });

  const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = `neurovision_report_${patientId || predictionId}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(blobUrl);
};
