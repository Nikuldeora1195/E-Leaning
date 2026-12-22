// Consolidated facade re-exporting from courseApi.js to preserve existing imports.
export {
  createCourse,
  getMyCourses,
  publishCourse,
  togglePublishCourse,
  deleteCourse,
  getCourseById,
  updateCourse,
  getCourseStudents,
  getTeacherStudents,
  getTeacherAnalytics,
} from "./courseApi";
