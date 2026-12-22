const Enrollment = require("../models/Enrollment");
const { recalculateEnrollmentProgress } = require("./enrollment.controller");
const { isValidObjectId } = require("../utils/validation");

const loadAndAuthorizeEnrollment = async (req, res) => {
  const { enrollmentId } = req.params;

  if (!isValidObjectId(enrollmentId)) {
    res.status(400).json({ message: "Invalid enrollment ID" });
    return null;
  }

  const enrollment = await Enrollment.findById(enrollmentId)
    .populate("student", "name email")
    .populate("course", "title isPublished");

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

    // Recompute eligibility from trusted backend lesson completion data.
    await recalculateEnrollmentProgress(enrollment, enrollment.course._id);

    if (!enrollment.isCompleted) {
      await enrollment.save();
      return res.status(400).json({
        message: "Course not completed yet",
      });
    }

    enrollment.certificateIssued = true;
    await enrollment.save();

    res.json({
      message: "Certificate eligibility verified",
      certificate: {
        enrollmentId: enrollment._id,
        student: enrollment.student.name,
        course: enrollment.course.title,
        completedAt: enrollment.completedAt,
        issuedAt: enrollment.completedAt || new Date(),
        verified: true,
        certificateUrl: null,
      },
    });
  } catch {
    res.status(500).json({ message: "Certificate generation failed" });
  }
};

exports.getCertificateByEnrollment = async (req, res) => {
  try {
    const enrollment = await loadAndAuthorizeEnrollment(req, res);
    if (!enrollment) return;

    await recalculateEnrollmentProgress(enrollment, enrollment.course._id);
    if (!enrollment.isCompleted) {
      await enrollment.save();
      return res.status(400).json({
        message: "Course not completed yet",
      });
    }

    res.json({
      certificate: {
        enrollmentId: enrollment._id,
        student: enrollment.student.name,
        course: enrollment.course.title,
        completedAt: enrollment.completedAt,
        issuedAt: enrollment.completedAt || enrollment.updatedAt,
        verified: true,
        certificateIssued: Boolean(enrollment.certificateIssued),
      },
    });
  } catch {
    res.status(500).json({ message: "Failed to verify certificate" });
  }
};
