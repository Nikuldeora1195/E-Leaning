import axiosInstance from "./axiosInstance";

export const getCourseReviews = (courseId, params = {}) =>
  axiosInstance.get(`/reviews/${courseId}`, { params });

export const saveCourseReview = (courseId, data) =>
  axiosInstance.post(`/reviews/${courseId}`, data);
