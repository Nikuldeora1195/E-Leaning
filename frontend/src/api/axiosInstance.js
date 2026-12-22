import axios from "axios";

const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api",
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
