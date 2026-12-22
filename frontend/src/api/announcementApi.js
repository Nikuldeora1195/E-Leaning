import axiosInstance from "./axiosInstance";

export const createAnnouncement = (data) =>
  axiosInstance.post("/notifications", data);

export const getAnnouncements = (params = {}) =>
  axiosInstance.get("/notifications", { params });
