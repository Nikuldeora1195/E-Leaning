const express = require("express");
const router = express.Router();

const protect = require("../middleware/auth.middleware");
const authorizeRoles = require("../middleware/role.middleware");
const { validateObjectIdParam } = require("../middleware/validate.middleware");
const { thumbnailUpload } = require("../middleware/upload.middleware");
const {
  getCategories,
  createCourse,
  getCourses,
  publishCourse,
  getCourseStudents,
  getTeacherStudents,
  getMyCourses,
  togglePublish,
  deleteCourse,
  getCourseById,
  getTeacherAnalytics,
  updateCourse,
  uploadCourseThumbnail,
  removeCourseThumbnail,
} = require("../controllers/course.controller");

// Course category allowlist (safe public reference data)
router.get("/categories", getCategories);

// Get all published courses (Student + Teacher + Admin)
router.get(
  "/",
  protect,
  authorizeRoles("student", "teacher", "admin"),
  getCourses
);

// Teacher creates course
router.post("/", protect, authorizeRoles("teacher"), createCourse);

// Static teacher routes MUST be registered before parameterized /:id and /:courseId routes.
router.get("/my", protect, authorizeRoles("teacher"), getMyCourses);

router.get(
  "/teacher/analytics",
  protect,
  authorizeRoles("teacher"),
  getTeacherAnalytics
);

// Teacher dashboard - unified paginated students endpoint (replaces N+1 loop)
router.get(
  "/teacher/students",
  protect,
  authorizeRoles("teacher"),
  getTeacherStudents
);

// Publish course (Teacher owner)
router.put(
  "/:id/publish",
  protect,
  authorizeRoles("teacher"),
  validateObjectIdParam("id", "course"),
  publishCourse
);

// Course thumbnail upload / remove (Teacher owner)
router.post(
  "/:id/thumbnail",
  protect,
  authorizeRoles("teacher"),
  validateObjectIdParam("id", "course"),
  thumbnailUpload.single("thumbnail"),
  uploadCourseThumbnail
);

router.delete(
  "/:id/thumbnail",
  protect,
  authorizeRoles("teacher"),
  validateObjectIdParam("id", "course"),
  removeCourseThumbnail
);

// Students in a course (Teacher owner + Admin read-only)
router.get(
  "/:courseId/students",
  protect,
  authorizeRoles("teacher", "admin"),
  validateObjectIdParam("courseId", "course"),
  getCourseStudents
);

// Course details (Student + Teacher + Admin read-only)
router.get(
  "/:id",
  protect,
  authorizeRoles("student", "teacher", "admin"),
  validateObjectIdParam("id", "course"),
  getCourseById
);

// Edit course (Teacher owner)
router.put(
  "/:id",
  protect,
  authorizeRoles("teacher"),
  validateObjectIdParam("id", "course"),
  updateCourse
);

// Toggle publish status (Teacher owner)
router.patch(
  "/:id/toggle",
  protect,
  authorizeRoles("teacher"),
  validateObjectIdParam("id", "course"),
  togglePublish
);

// Archive/soft-delete course (Teacher owner)
router.delete(
  "/:id",
  protect,
  authorizeRoles("teacher"),
  validateObjectIdParam("id", "course"),
  deleteCourse
);

module.exports = router;
