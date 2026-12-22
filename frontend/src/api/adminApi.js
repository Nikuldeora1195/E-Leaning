import axiosInstance from "./axiosInstance";

export const getAdminStats = () => {
  return axiosInstance.get("/admin/stats");
};

export const getAdminUsers = () => {
  return axiosInstance.get("/admin/users");
};

export const getAdminCourses = () => {
  return axiosInstance.get("/admin/courses");
};

export const toggleAdminCoursePublish = (courseId, isPublished) => {
  return axiosInstance.patch(`/admin/courses/${courseId}/publish`, {
    isPublished,
  });
};

export const deleteAdminCourse = (courseId) => {
  return axiosInstance.delete(`/admin/courses/${courseId}`);
};

export const updateAdminUserRole = (userId, role) => {
  return axiosInstance.put(`/admin/users/${userId}/role`, { role });
};

export const reviewTeacherRequest = (userId, action) => {
  return axiosInstance.put(`/admin/users/${userId}/teacher-request`, {
    action,
  });
};

export const toggleAdminUserStatus = (userId) => {
  return axiosInstance.put(`/admin/users/${userId}/status`);
};
