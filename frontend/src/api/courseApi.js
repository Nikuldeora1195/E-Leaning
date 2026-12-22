import axiosInstance from "./axiosInstance";

export const getPublishedCourses = (paramsOrSearch = "") => {
  if (typeof paramsOrSearch === "string") {
    return axiosInstance.get(
      `/courses?search=${encodeURIComponent(paramsOrSearch)}`
    );
  }
  return axiosInstance.get("/courses", { params: paramsOrSearch });
};

export const getCourseById = (id) => axiosInstance.get(`/courses/${id}`);

export const createCourse = (data) => axiosInstance.post("/courses", data);

export const updateCourse = (id, data) =>
  axiosInstance.put(`/courses/${id}`, data);

export const getMyCourses = () => axiosInstance.get("/courses/my");

export const getTeacherCourses = getMyCourses;

export const publishCourse = (id) =>
  axiosInstance.put(`/courses/${id}/publish`);

export const togglePublishCourse = (courseId) =>
  axiosInstance.patch(`/courses/${courseId}/toggle`);

export const deleteCourse = (courseId) =>
  axiosInstance.delete(`/courses/${courseId}`);

export const getCourseStudents = (courseId) =>
  axiosInstance.get(`/courses/${courseId}/students`);

export const getTeacherStudents = (params = {}) =>
  axiosInstance.get("/courses/teacher/students", { params });

export const getTeacherAnalytics = () =>
  axiosInstance.get("/courses/teacher/analytics");

// Re-export enrollment & quiz helpers for backwards compatibility with existing imports.
export { enrollInCourse as enrollCourse, getMyEnrollments, completeLesson } from "./enrollmentApi";
export {
  createQuiz,
  deleteQuiz,
  submitQuiz,
  getQuizByCourse,
  getMyQuizAttempts,
} from "./quizApi";
