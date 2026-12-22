const crypto = require("crypto");
const Certificate = require("../models/Certificate");
const Enrollment = require("../models/Enrollment");
const { recalculateEnrollmentProgress } = require("./enrollment.controller");
const { isValidObjectId } = require("../utils/validation");

const generateVerificationCode = () =>
  `LMX-${crypto.randomBytes(4).toString("hex").toUpperCase()}-${crypto
    .randomBytes(4)
    .toString("hex")
    .toUpperCase()}`;

const formatCertificatePrivate = (cert) => ({
  _id: cert._id,
  verificationCode: cert.verificationCode,
  enrollmentId: cert.enrollment,
  student: cert.studentNameSnapshot,
  course: cert.courseTitleSnapshot,
  instructor: cert.instructorNameSnapshot,
  completedAt: cert.completedAt,
  issuedAt: cert.issuedAt,
  verified: true,
  verifyPath: `/certificates/verify/${cert.verificationCode}`,
});

const loadAndAuthorizeEnrollment = async (req, res) => {
  const { enrollmentId } = req.params;

  if (!isValidObjectId(enrollmentId)) {
    res.status(400).json({ message: "Invalid enrollment ID" });
    return null;
  }

  const enrollment = await Enrollment.findById(enrollmentId)
    .populate("student", "name email")
    .populate({
      path: "course",
      select: "title isPublished isDeleted createdBy",
      populate: { path: "createdBy", select: "name" },
    });

  if (!enrollment || !enrollment.student || !enrollment.course) {
    res.status(404).json({ message: "Enrollment not found" });
    return null;
  }

  const isOwner = enrollment.student._id.toString() === req.user.id;
  if (!isOwner && req.user.role !== "admin") {
    res
      .status(403)
      .json({ message: "Not authorized to access this certificate" });
    return null;
  }

  return enrollment;
};

exports.generateCertificate = async (req, res) => {
  try {
    const enrollment = await loadAndAuthorizeEnrollment(req, res);
    if (!enrollment) return;

    if (enrollment.student._id.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ message: "Not authorized to generate this certificate" });
    }

    // Idempotent: if already issued, return the existing immutable certificate even if course was later edited/archived.
    const existing = await Certificate.findOne({ enrollment: enrollment._id });
    if (existing) {
      return res.json({
        message: "Certificate retrieved successfully",
        certificate: formatCertificatePrivate(existing),
      });
    }

    // Cannot issue a brand-new certificate for an archived course unless already earned & completed.
    await recalculateEnrollmentProgress(enrollment, enrollment.course._id);

    if (!enrollment.isCompleted) {
      await enrollment.save();
      return res.status(400).json({
        message: "Complete all course lessons before generating a certificate",
      });
    }

    const verificationCode = generateVerificationCode();
    const completedAt = enrollment.completedAt || new Date();

    const certificate = await Certificate.create({
      verificationCode,
      enrollment: enrollment._id,
      student: enrollment.student._id,
      course: enrollment.course._id,
      studentNameSnapshot: enrollment.student.name,
      courseTitleSnapshot: enrollment.course.title,
      instructorNameSnapshot: enrollment.course.createdBy?.name || "Instructor",
      completedAt,
      issuedAt: new Date(),
    });

    enrollment.certificateIssued = true;
    enrollment.certificateUrl = `/certificates/verify/${certificate.verificationCode}`;
    await enrollment.save();

    res.status(201).json({
      message: "Certificate issued successfully",
      certificate: formatCertificatePrivate(certificate),
    });
  } catch (error) {
    if (error?.code === 11000) {
      const existing = await Certificate.findOne({
        enrollment: req.params.enrollmentId,
      });
      if (existing) {
        return res.json({
          message: "Certificate retrieved successfully",
          certificate: formatCertificatePrivate(existing),
        });
      }
    }
    res.status(500).json({ message: "Certificate generation failed" });
  }
};

exports.getCertificateByEnrollment = async (req, res) => {
  try {
    const enrollment = await loadAndAuthorizeEnrollment(req, res);
    if (!enrollment) return;

    const existing = await Certificate.findOne({ enrollment: enrollment._id });
    if (existing) {
      return res.json({
        certificate: formatCertificatePrivate(existing),
      });
    }

    await recalculateEnrollmentProgress(enrollment, enrollment.course._id);
    if (!enrollment.isCompleted) {
      await enrollment.save();
      return res.status(400).json({
        message: "Course not completed yet",
      });
    }

    return res.status(404).json({
      message: "Certificate has not been issued yet",
    });
  } catch {
    res.status(500).json({ message: "Failed to load certificate" });
  }
};

exports.getMyCertificates = async (req, res) => {
  try {
    const certificates = await Certificate.find({ student: req.user.id }).sort({
      issuedAt: -1,
    });
    res.json(certificates.map(formatCertificatePrivate));
  } catch {
    res.status(500).json({ message: "Failed to load certificates" });
  }
};

// Public endpoint: exposes only non-sensitive verification details.
exports.verifyCertificateByCode = async (req, res) => {
  try {
    const code =
      typeof req.params.code === "string"
        ? req.params.code.trim().toUpperCase()
        : "";

    if (!code || code.length < 6 || code.length > 64) {
      return res.status(400).json({
        valid: false,
        message: "Invalid verification code format",
      });
    }

    const certificate = await Certificate.findOne({
      verificationCode: code,
    }).populate("course", "isPublished isDeleted");

    if (!certificate) {
      return res.status(404).json({
        valid: false,
        message: "Certificate not found",
      });
    }

    let courseStatus = "active";
    if (!certificate.course || certificate.course.isDeleted) {
      courseStatus = "archived";
    } else if (!certificate.course.isPublished) {
      courseStatus = "unpublished";
    }

    res.json({
      valid: true,
      verificationCode: certificate.verificationCode,
      studentName: certificate.studentNameSnapshot,
      courseTitle: certificate.courseTitleSnapshot,
      instructorName: certificate.instructorNameSnapshot,
      completedAt: certificate.completedAt,
      issuedAt: certificate.issuedAt,
      courseStatus,
    });
  } catch {
    res.status(500).json({
      valid: false,
      message: "Failed to verify certificate",
    });
  }
};
