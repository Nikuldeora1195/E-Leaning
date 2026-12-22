import axiosInstance from "./axiosInstance";

export const enrollInCourse = (courseId) =>
  axiosInstance.post(`/enroll/${courseId}`);

export const getMyEnrollments = () => axiosInstance.get("/enroll/my-courses");

export const completeLesson = (lessonId) =>
  axiosInstance.put(`/enroll/lesson/${lessonId}/complete`);
