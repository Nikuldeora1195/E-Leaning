import axios from "axios";

const resolveApiBaseUrl = () => {
  const raw = import.meta.env.VITE_API_BASE_URL;
  const cleaned =
    typeof raw === "string" ? raw.trim().replace(/\/+$/, "") : "";

  if (cleaned) {
    return cleaned;
  }

  if (import.meta.env.PROD) {
    console.error(
      "VITE_API_BASE_URL is not configured for production. Set it in Vercel (e.g., https://your-backend.onrender.com/api) or use /api behind Nginx."
    );
  }

  return "http://localhost:5000/api";
};

const axiosInstance = axios.create({
  baseURL: resolveApiBaseUrl(),
});

let hasHandledUnauthorized = false;

axiosInstance.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

axiosInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const hasToken = localStorage.getItem("token");

    if (status === 401 && hasToken && !hasHandledUnauthorized) {
      hasHandledUnauthorized = true;
      window.dispatchEvent(new Event("auth:unauthorized"));

      setTimeout(() => {
        hasHandledUnauthorized = false;
      }, 300);
    }

    return Promise.reject(error);
  }
);

export const getErrorMessage = (error, fallback = "Something went wrong") => {
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }
  if (!error?.response) {
    return "Unable to reach the server. Please try again in a moment.";
  }
  return fallback;
};

export default axiosInstance;
