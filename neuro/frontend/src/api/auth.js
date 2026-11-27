import axiosClient from "./axiosClient";

// POST /auth/register — full doctor registration
export const registerUser = async (data) => {
  const { data: res } = await axiosClient.post("/auth/register", data, {
    params: data.otp ? { otp: data.otp } : {},
  });
  return res;
};

// POST /auth/login
export const loginUser = async ({ email, password }) => {
  const { data } = await axiosClient.post("/auth/login", { email, password });
  return data; // { access_token, refresh_token, token_type }
};

// POST /auth/refresh
export const refreshToken = async (refresh_token) => {
  const { data } = await axiosClient.post("/auth/refresh", null, {
    params: { refresh_token },
  });
  return data;
};

// GET /auth/me — full profile from backend
export const getMe = async () => {
  const { data } = await axiosClient.get("/auth/me");
  return data;
};

// PUT /auth/me/profile — update profile
export const updateProfile = async (payload) => {
  const { data } = await axiosClient.put("/auth/me/profile", payload);
  return data;
};

// POST /auth/me/change-password
export const changePassword = async ({ current_password, new_password }) => {
  const { data } = await axiosClient.post("/auth/me/change-password", {
    current_password,
    new_password,
  });
  return data;
};

// DELETE /auth/me/account
export const deleteAccount = async ({ password }) => {
  const { data } = await axiosClient.delete("/auth/me/account", {
    data: { password },
  });
  return data;
};

// POST /auth/otp/send-registration
export const sendRegistrationOtp = async (email) => {
  const { data } = await axiosClient.post("/auth/otp/send-registration", { email });
  return data;
};

// POST /auth/otp/send-password-reset
export const sendPasswordResetOtp = async (email) => {
  const { data } = await axiosClient.post("/auth/otp/send-password-reset", { email });
  return data;
};

// POST /auth/password-reset/verify-otp
export const verifyPasswordResetOtp = async ({ email, otp }) => {
  const { data } = await axiosClient.post("/auth/password-reset/verify-otp", { email, otp });
  return data;
};

// POST /auth/password-reset/reset
export const resetPassword = async ({ email, otp, new_password }) => {
  const { data } = await axiosClient.post("/auth/password-reset/reset", {
    email,
    otp,
    new_password,
  });
  return data;
};

// POST /auth/admin/bootstrap — create first admin
export const bootstrapAdmin = async () => {
  const { data } = await axiosClient.post("/auth/admin/bootstrap");
  return data;
};
