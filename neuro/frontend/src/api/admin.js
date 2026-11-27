import axiosClient from "./axiosClient";

// Admin analytics
export const getAdminAnalytics = async () => {
  const { data } = await axiosClient.get("/admin/analytics");
  return data;
};

// Admin doctor listing
export const listDoctors = async ({ skip = 0, limit = 20, search = "", verification_status = "", is_active = "" } = {}) => {
  const { data } = await axiosClient.get("/admin/doctors", {
    params: { skip, limit, search, verification_status, is_active },
  });
  return data;
};

export const countDoctors = async ({ search = "", verification_status = "", is_active = "" } = {}) => {
  const { data } = await axiosClient.get("/admin/doctors/count", {
    params: { search, verification_status, is_active },
  });
  return data;
};

export const getDoctor = async (doctorId) => {
  const { data } = await axiosClient.get(`/admin/doctors/${doctorId}`);
  return data;
};

export const getDoctorStats = async (doctorId) => {
  const { data } = await axiosClient.get(`/admin/doctors/${doctorId}/stats`);
  return data;
};

// Doctor verification
export const verifyDoctor = async (doctorId, { action, rejection_reason }) => {
  const { data } = await axiosClient.post(`/admin/doctors/${doctorId}/verify`, {
    action,
    rejection_reason,
  });
  return data;
};

// Doctor status (activate/deactivate)
export const updateDoctorStatus = async (doctorId, is_active) => {
  const { data } = await axiosClient.post(`/admin/doctors/${doctorId}/status`, { is_active });
  return data;
};

// Delete doctor
export const deleteDoctor = async (doctorId) => {
  const { data } = await axiosClient.delete(`/admin/doctors/${doctorId}`);
  return data;
};

// Admin profile
export const getAdminProfile = async () => {
  const { data } = await axiosClient.get("/admin/me");
  return data;
};
