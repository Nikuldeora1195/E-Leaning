const express = require("express");
const router = express.Router();

const protect = require("../middleware/auth.middleware");
const authorizeRoles = require("../middleware/role.middleware");
const { documentUpload } = require("../middleware/upload.middleware");
const {
  getCourseAssignments,
  createAssignment,
  getAssignmentById,
  updateAssignment,
  togglePublishAssignment,
  archiveAssignment,
  downloadAssignmentAttachment,
  submitAssignment,
  getAssignmentSubmissions,
  downloadSubmissionAttachment,
  gradeSubmission,
} = require("../controllers/assignment.controller");

// Course assignment listing & creation (static /course/:courseId before /:assignmentId)
router.get(
  "/course/:courseId",
  protect,
  authorizeRoles("student", "teacher", "admin"),
  getCourseAssignments
);

router.post(
  "/course/:courseId",
  protect,
  authorizeRoles("teacher"),
  documentUpload.single("attachment"),
  createAssignment
);

// Submission attachment download & grading (static /submissions/:submissionId before /:assignmentId)
router.get(
  "/submissions/:submissionId/attachment",
  protect,
  authorizeRoles("student", "teacher", "admin"),
  downloadSubmissionAttachment
);

router.patch(
  "/submissions/:submissionId/grade",
  protect,
  authorizeRoles("teacher"),
  gradeSubmission
);

// Single assignment operations
router.get(
  "/:assignmentId",
  protect,
  authorizeRoles("student", "teacher", "admin"),
  getAssignmentById
);

router.put(
  "/:assignmentId",
  protect,
  authorizeRoles("teacher"),
  documentUpload.single("attachment"),
  updateAssignment
);

router.patch(
  "/:assignmentId/publish",
  protect,
  authorizeRoles("teacher"),
  togglePublishAssignment
);

router.delete(
  "/:assignmentId",
  protect,
  authorizeRoles("teacher"),
  archiveAssignment
);

router.get(
  "/:assignmentId/attachment",
  protect,
  authorizeRoles("student", "teacher", "admin"),
  downloadAssignmentAttachment
);

// Submissions for an assignment
router.post(
  "/:assignmentId/submissions",
  protect,
  authorizeRoles("student"),
  documentUpload.single("attachment"),
  submitAssignment
);

router.get(
  "/:assignmentId/submissions",
  protect,
  authorizeRoles("teacher", "admin"),
  getAssignmentSubmissions
);

module.exports = router;
