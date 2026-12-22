import axiosInstance from "./axiosInstance";

export const getPublicStats = () => axiosInstance.get("/public/stats");

export const getPublicCourses = (params = {}) =>
  axiosInstance.get("/public/courses", { params });

export const getPublicCourseById = (id) =>
  axiosInstance.get(`/public/courses/${id}`);
