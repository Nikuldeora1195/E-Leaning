const express = require("express");
const router = express.Router();

const protect = require("../middleware/auth.middleware");
const authorizeRoles = require("../middleware/role.middleware");
const {
  createCourse,
  getCourses,
  publishCourse,
  getCourseStudents,
  getMyCourses,
  togglePublish,
  deleteCourse,
  getCourseById,
  getTeacherAnalytics,
  updateCourse,
} = require("../controllers/course.controller");

// Get all published courses (Student + Teacher + Admin)
router.get(
  "/",
  protect,
  authorizeRoles("student", "teacher", "admin"),
  getCourses
);

// Teacher creates course
router.post("/", protect, authorizeRoles("teacher"), createCourse);

// Publish course (Teacher owner)
router.put("/:id/publish", protect, authorizeRoles("teacher"), publishCourse);

// Students in a course (Teacher owner + Admin read-only)
router.get(
  "/:courseId/students",
  protect,
  authorizeRoles("teacher", "admin"),
  getCourseStudents
);

// Teacher dashboard - my courses
router.get("/my", protect, authorizeRoles("teacher"), getMyCourses);

router.get(
  "/teacher/analytics",
  protect,
  authorizeRoles("teacher"),
  getTeacherAnalytics
);

// Course details (Student + Teacher + Admin read-only)
router.get(
  "/:id",
  protect,
  authorizeRoles("student", "teacher", "admin"),
  getCourseById
);

// Edit course (Teacher owner)
router.put("/:id", protect, authorizeRoles("teacher"), updateCourse);

// Toggle publish status (Teacher owner)
router.patch("/:id/toggle", protect, authorizeRoles("teacher"), togglePublish);

// Archive/soft-delete course (Teacher owner)
router.delete("/:id", protect, authorizeRoles("teacher"), deleteCourse);

module.exports = router;
