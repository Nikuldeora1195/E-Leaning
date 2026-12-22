import axiosInstance from "./axiosInstance";

export const generateCertificate = (enrollmentId) => {
  return axiosInstance.post(`/certificates/${enrollmentId}`);
};

export const getCertificateByEnrollment = (enrollmentId) => {
  return axiosInstance.get(`/certificates/${enrollmentId}`);
};

export const getMyCertificates = () => {
  return axiosInstance.get("/certificates/my");
};

export const verifyCertificateByCode = (code) => {
  return axiosInstance.get(
    `/certificates/verify/${encodeURIComponent(code.trim().toUpperCase())}`
  );
};
