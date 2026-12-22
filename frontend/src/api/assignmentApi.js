import axiosInstance from "./axiosInstance";

export const getCourseAssignments = (courseId) =>
  axiosInstance.get(`/assignments/course/${courseId}`);

export const getAssignmentById = (assignmentId) =>
  axiosInstance.get(`/assignments/${assignmentId}`);

export const createAssignment = (courseId, formData, onUploadProgress) =>
  axiosInstance.post(`/assignments/course/${courseId}`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress,
  });

export const updateAssignment = (assignmentId, formData, onUploadProgress) =>
  axiosInstance.put(`/assignments/${assignmentId}`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress,
  });

export const togglePublishAssignment = (assignmentId, isPublished) =>
  axiosInstance.patch(
    `/assignments/${assignmentId}/publish`,
    typeof isPublished === "boolean" ? { isPublished } : {}
  );

export const archiveAssignment = (assignmentId) =>
  axiosInstance.delete(`/assignments/${assignmentId}`);

export const submitAssignment = (assignmentId, formData, onUploadProgress) =>
  axiosInstance.post(`/assignments/${assignmentId}/submissions`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress,
  });

export const getAssignmentSubmissions = (assignmentId) =>
  axiosInstance.get(`/assignments/${assignmentId}/submissions`);

export const gradeSubmission = (submissionId, payload) =>
  axiosInstance.patch(`/assignments/submissions/${submissionId}/grade`, payload);

const triggerBlobDownload = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename || "attachment";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const downloadAssignmentAttachment = async (assignmentId, filename) => {
  const res = await axiosInstance.get(`/assignments/${assignmentId}/attachment`, {
    responseType: "blob",
  });
  triggerBlobDownload(res.data, filename);
};

export const downloadSubmissionAttachment = async (submissionId, filename) => {
  const res = await axiosInstance.get(
    `/assignments/submissions/${submissionId}/attachment`,
    { responseType: "blob" }
  );
  triggerBlobDownload(res.data, filename);
};
