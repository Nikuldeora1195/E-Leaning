import axiosInstance from "./axiosInstance";

export const createQuiz = (data) => axiosInstance.post("/quizzes", data);

export const deleteQuiz = (courseId) =>
  axiosInstance.delete(`/quizzes/course/${courseId}`);

export const getQuizByCourse = (courseId) =>
  axiosInstance.get(`/quizzes/course/${courseId}`);

export const submitQuiz = (data) => axiosInstance.post("/quizzes/submit", data);

export const getMyQuizAttempts = (courseId) =>
  axiosInstance.get(`/quizzes/course/${courseId}/attempts/me`);
