const express = require("express");
const router = express.Router();

const protect = require("../middleware/auth.middleware");
const authorizeRoles = require("../middleware/role.middleware");

const {
  createQuiz,
  deleteQuiz,
  getQuizByCourse,
  submitQuiz,
  getMyQuizAttempts,
} = require("../controllers/quiz.controller");

// Teacher creates or updates quiz for owned course
router.post("/", protect, authorizeRoles("teacher"), createQuiz);

// Teacher deletes quiz for owned course
router.delete(
  "/course/:courseId",
  protect,
  authorizeRoles("teacher"),
  deleteQuiz
);

// Role-aware quiz fetch (strips correctAnswer for students)
router.get(
  "/course/:courseId",
  protect,
  authorizeRoles("student", "teacher", "admin"),
  getQuizByCourse
);

router.get(
  "/course/:courseId/attempts/me",
  protect,
  authorizeRoles("student"),
  getMyQuizAttempts
);

// Enrolled student submits quiz
router.post("/submit", protect, authorizeRoles("student"), submitQuiz);

module.exports = router;
