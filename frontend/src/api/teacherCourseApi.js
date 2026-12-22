import axiosInstance from "./axiosInstance";

export const createCourse = (data) => {
  return axiosInstance.post("/courses", data);
};

export const getMyCourses = () => {
  return axiosInstance.get("/courses/my");
};

export const publishCourse = (id) => {
  return axiosInstance.put(`/courses/${id}/publish`);
};

export const togglePublishCourse = (id) => {
  return axiosInstance.patch(`/courses/${id}/toggle`);
};

export const deleteCourse = (id) => {
  return axiosInstance.delete(`/courses/${id}`);
};

export const getCourseById = (id) => {
  return axiosInstance.get(`/courses/${id}`);
};

export const updateCourse = (id, data) => {
  return axiosInstance.put(`/courses/${id}`, data);
};

export const getCourseStudents = (courseId) => {
  return axiosInstance.get(`/courses/${courseId}/students`);
};

export const getTeacherAnalytics = () => {
  return axiosInstance.get("/courses/teacher/analytics");
};
