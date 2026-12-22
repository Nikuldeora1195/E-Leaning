import axiosInstance from "./axiosInstance";

export const getAdminStats = () => axiosInstance.get("/admin/stats");

export const getAdminUsers = (params = {}) =>
  axiosInstance.get("/admin/users", { params });

export const getAdminCourses = (params = {}) =>
  axiosInstance.get("/admin/courses", { params });

export const toggleAdminCoursePublish = (courseId, isPublished) =>
  axiosInstance.patch(`/admin/courses/${courseId}/publish`, { isPublished });

export const deleteAdminCourse = (courseId) =>
  axiosInstance.delete(`/admin/courses/${courseId}`);

export const updateAdminUserRole = (userId, role) =>
  axiosInstance.put(`/admin/users/${userId}/role`, { role });

export const reviewTeacherRequest = (userId, action) =>
  axiosInstance.put(`/admin/users/${userId}/teacher-request`, { action });

export const toggleAdminUserStatus = (userId) =>
  axiosInstance.put(`/admin/users/${userId}/status`);
