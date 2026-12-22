const express = require("express");
const router = express.Router();

const {
  getPublicStats,
  getPublicCourses,
  getPublicCourseById,
} = require("../controllers/public.controller");

// Read-only unauthenticated public endpoints exposing strictly non-sensitive metadata.
router.get("/stats", getPublicStats);
router.get("/courses", getPublicCourses);
router.get("/courses/:id", getPublicCourseById);

module.exports = router;
