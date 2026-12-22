import React, { useCallback, useEffect, useState } from "react";
import { AuthContext } from "./AuthContext";
import { jwtDecode } from "jwt-decode";
import { getMyProfile } from "../api/userApi";

const normalizeUser = (rawUser) => {
  if (!rawUser) return null;
  const resolvedId = rawUser.id || rawUser._id || null;
  return {
    ...rawUser,
    id: resolvedId,
    _id: resolvedId,
    teacherRequestStatus: rawUser.teacherRequestStatus || "none",
  };
};

const getValidUserFromToken = () => {
  const token = localStorage.getItem("token");
  if (!token) return null;

  try {
    const decoded = jwtDecode(token);
    const isExpired = decoded.exp && decoded.exp * 1000 < Date.now();

    if (isExpired) {
      localStorage.removeItem("token");
      return null;
    }

    return normalizeUser(decoded);
  } catch {
    localStorage.removeItem("token");
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => getValidUserFromToken());
  const [loading, setLoading] = useState(() =>
    Boolean(localStorage.getItem("token"))
  );

  const logout = useCallback((reason) => {
    localStorage.removeItem("token");
    setUser(null);

    if (reason) {
      sessionStorage.setItem("authMessage", reason);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }

    try {
      const res = await getMyProfile();
      const freshUser = normalizeUser(res.data);
      setUser(freshUser);
      return freshUser;
    } catch (error) {
      const status = error.response?.status;
      if (status === 401 || status === 403) {
        const message =
          error.response?.data?.message ||
          "Your session expired. Please sign in again.";
        logout(message);
        if (window.location.pathname !== "/login") {
          window.location.href = "/login";
        }
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    if (localStorage.getItem("token")) {
      refreshUser();
    } else {
      setLoading(false);
    }
  }, [refreshUser]);

  const login = useCallback((userData, token) => {
    localStorage.setItem("token", token);
    setUser(normalizeUser(userData));
    setLoading(false);
  }, []);

  const updateUser = useCallback((userData) => {
    setUser((prev) => normalizeUser({ ...prev, ...userData }));
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      const hasToken = localStorage.getItem("token");
      if (!hasToken) return;

      logout("Your session expired. Please sign in again.");

      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    };

    const handleStorageChange = () => {
      const nextUser = getValidUserFromToken();
      setUser(nextUser);
      if (nextUser) {
        refreshUser();
      }
    };

    window.addEventListener("auth:unauthorized", handleUnauthorized);
    window.addEventListener("storage", handleStorageChange);

    return () => {
      window.removeEventListener("auth:unauthorized", handleUnauthorized);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [logout, refreshUser]);

  return (
    <AuthContext.Provider
      value={{ user, login, logout, updateUser, refreshUser, loading }}
    >
      {children}
    </AuthContext.Provider>
  );
};
