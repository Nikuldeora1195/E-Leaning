import axiosInstance from "./axiosInstance";

export const generateCertificate = (enrollmentId) => {
  return axiosInstance.post(`/certificates/${enrollmentId}`);
};

export const verifyCertificate = (enrollmentId) => {
  return axiosInstance.get(`/certificates/${enrollmentId}`);
};
