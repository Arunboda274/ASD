import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { getMe, loginUser, updateProfile as apiUpdateProfile } from "../api/auth";
import { tokenStore } from "../api/axiosClient";

const AuthContext = createContext(null);

// Keys for localStorage — only used as cache; source of truth is MongoDB via /auth/me
const ACCESS_KEY = "neurovision_access_token";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const fetchedRef = useRef(false);

  /**
   * Fetch the full user profile from the backend (/auth/me).
   * Called on mount (if token exists) and after login.
   * This is the ONLY place we set user state from the backend.
   */
  const fetchProfile = useCallback(async () => {
    if (!tokenStore.getAccess()) {
      setProfileLoading(false);
      return null;
    }
    try {
      const profile = await getMe();
      setUser(profile);
      setIsAuthenticated(true);
      return profile;
    } catch (err) {
      // 401 means token expired/invalid
      if (err.response?.status === 401) {
        tokenStore.clear();
        setUser(null);
        setIsAuthenticated(false);
      }
      return null;
    } finally {
      setProfileLoading(false);
    }
  }, []);

  // On mount: restore session from token and fetch fresh profile
  useEffect(() => {
    if (!fetchedRef.current) {
      fetchedRef.current = true;
      if (tokenStore.getAccess()) {
        fetchProfile();
      } else {
        setProfileLoading(false);
      }
    }
  }, [fetchProfile]);

  const login = async ({ email, password }) => {
    setAuthError(null);
    setIsLoading(true);
    try {
      const data = await loginUser({ email, password });
      tokenStore.set(data.access_token, data.refresh_token);
      // Fetch fresh profile from backend — never rely on login payload
      const profile = await fetchProfile();
      return !!profile;
    } catch (err) {
      const detail = err.response?.data?.detail;
      setAuthError(
        typeof detail === "string"
          ? detail
          : "Unable to sign in. Please check your credentials."
      );
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    tokenStore.clear();
    setUser(null);
    setIsAuthenticated(false);
    fetchedRef.current = false;
  };

  /**
   * Update profile on the backend and refresh local state.
   * Always uses /auth/me/profile (PUT) and re-fetches /auth/me.
   */
  const updateProfile = async (payload) => {
    try {
      const updated = await apiUpdateProfile(payload);
      setUser(updated);
      return updated;
    } catch (err) {
      throw err;
    }
  };

  /**
   * Refresh user data from backend (call after any change that affects profile).
   */
  const refreshUser = async () => {
    return fetchProfile();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        authError,
        isLoading,
        profileLoading,
        login,
        logout,
        updateProfile,
        refreshUser,
        setAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
