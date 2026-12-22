const express = require("express");
const router = express.Router();
const protect = require("../middleware/auth.middleware");
const authorizeRoles = require("../middleware/role.middleware");
const {
  generateCertificate,
  getCertificateByEnrollment,
} = require("../controllers/certificate.controller");

router.get(
  "/:enrollmentId",
  protect,
  authorizeRoles("student", "admin"),
  getCertificateByEnrollment
);

router.post(
  "/:enrollmentId",
  protect,
  authorizeRoles("student"),
  generateCertificate
);

module.exports = router;
