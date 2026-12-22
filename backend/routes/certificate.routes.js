const express = require("express");
const router = express.Router();
const protect = require("../middleware/auth.middleware");
const authorizeRoles = require("../middleware/role.middleware");
const {
  generateCertificate,
  getCertificateByEnrollment,
  getMyCertificates,
  verifyCertificateByCode,
} = require("../controllers/certificate.controller");

// Public verification route (no login required, exposes minimal snapshot fields only)
router.get("/verify/:code", verifyCertificateByCode);

// Authenticated student's issued certificates
router.get("/my", protect, authorizeRoles("student"), getMyCertificates);

// View existing certificate by enrollment (owner student or admin read-only)
router.get(
  "/:enrollmentId",
  protect,
  authorizeRoles("student", "admin"),
  getCertificateByEnrollment
);

// Issue or retrieve certificate for completed enrollment (owner student only)
router.post(
  "/:enrollmentId",
  protect,
  authorizeRoles("student"),
  generateCertificate
);

module.exports = router;
