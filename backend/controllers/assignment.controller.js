const Assignment = require("../models/Assignment");
const Submission = require("../models/Submission");
const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const {
  formatAssignment,
  formatSubmission,
  ensureCourseAccess,
  listCourseAssignments,
  validateAssignmentPayload,
} = require("../services/assignment.service");
const {
  storeFile,
  deleteAsset,
  sendProtectedAsset,
} = require("../services/storage.service");
const { safeUnlink } = require("../middleware/upload.middleware");
const {
  ALLOWED_ASSIGNMENT_DOC_TYPES,
  MAX_DOCUMENT_SIZE_BYTES,
  verifyUploadedFileSignature,
} = require("../utils/fileValidation");
const { isValidObjectId } = require("../utils/validation");

const validateAndStoreAttachment = async (file, folder, req) => {
  if (!file) return null;

  if (
    !ALLOWED_ASSIGNMENT_DOC_TYPES.has(file.mimetype) ||
    file.size > MAX_DOCUMENT_SIZE_BYTES
  ) {
    safeUnlink(file.path);
    const err = new Error(
      "Attachments must be PDF, DOCX, TXT, or image files up to 15 MB"
    );
    err.statusCode = 400;
    throw err;
  }

  const { valid } = verifyUploadedFileSignature(file.path, file.mimetype);
  if (!valid) {
    safeUnlink(file.path);
    const err = new Error(
      "Uploaded file content does not match an allowed document or image format"
    );
    err.statusCode = 400;
    throw err;
  }

  return storeFile({
    file,
    folder,
    visibility: "protected",
    req,
  });
};

const getCourseAssignments = async (req, res, next) => {
  try {
    const { courseId } = req.params;
    if (!isValidObjectId(courseId)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const result = await listCourseAssignments({ courseId, user: req.user });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const createAssignment = async (req, res, next) => {
  let uploadedAsset = null;

  try {
    const { courseId } = req.params;
    if (!isValidObjectId(courseId)) {
      if (req.file?.path) safeUnlink(req.file.path);
      return res.status(400).json({ message: "Invalid course ID" });
    }

    await ensureCourseAccess({
      courseId,
      user: req.user,
      requireOwner: true,
    });

    const data = validateAssignmentPayload(req.body || {}, { isUpdate: false });

    if (req.file) {
      uploadedAsset = await validateAndStoreAttachment(
        req.file,
        "assignments",
        req
      );
    }

    const assignment = await Assignment.create({
      course: courseId,
      createdBy: req.user.id,
      title: data.title,
      instructions: data.instructions,
      dueDate: data.dueDate,
      maxMarks: data.maxMarks,
      allowResubmission:
        data.allowResubmission !== undefined ? data.allowResubmission : true,
      isPublished: Boolean(data.isPublished),
      attachment: uploadedAsset,
    });

    res.status(201).json({
      message: "Assignment created successfully",
      assignment: formatAssignment(assignment),
    });
  } catch (error) {
    if (req.file?.path) safeUnlink(req.file.path);
    if (uploadedAsset) {
      await deleteAsset(uploadedAsset);
    }
    next(error);
  }
};

const getAssignmentById = async (req, res, next) => {
  try {
    const { assignmentId } = req.params;
    if (!isValidObjectId(assignmentId)) {
      return res.status(400).json({ message: "Invalid assignment ID" });
    }

    const assignment = await Assignment.findOne({
      _id: assignmentId,
      isDeleted: { $ne: true },
    }).lean();

    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    await ensureCourseAccess({
      courseId: assignment.course,
      user: req.user,
      allowArchivedForAdmin: true,
    });

    if (req.user.role === "student" && !assignment.isPublished) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    let mySubmission = null;
    if (req.user.role === "student") {
      const sub = await Submission.findOne({
        assignment: assignment._id,
        student: req.user.id,
      }).lean();
      mySubmission = formatSubmission(sub);
    }

    res.json(formatAssignment(assignment, mySubmission !== null ? { mySubmission } : {}));
  } catch (error) {
    next(error);
  }
};

const updateAssignment = async (req, res, next) => {
  let uploadedAsset = null;

  try {
    const { assignmentId } = req.params;
    if (!isValidObjectId(assignmentId)) {
      if (req.file?.path) safeUnlink(req.file.path);
      return res.status(400).json({ message: "Invalid assignment ID" });
    }

    const assignment = await Assignment.findOne({
      _id: assignmentId,
      isDeleted: { $ne: true },
    });

    if (!assignment) {
      if (req.file?.path) safeUnlink(req.file.path);
      return res.status(404).json({ message: "Assignment not found" });
    }

    await ensureCourseAccess({
      courseId: assignment.course,
      user: req.user,
      requireOwner: true,
    });

    const updates = validateAssignmentPayload(req.body || {}, {
      isUpdate: true,
    });

    if (updates.maxMarks !== undefined) {
      const highestAwarded = await Submission.findOne({
        assignment: assignment._id,
        marksAwarded: { $ne: null },
      })
        .sort({ marksAwarded: -1 })
        .select("marksAwarded")
        .lean();

      if (highestAwarded && highestAwarded.marksAwarded > updates.maxMarks) {
        if (req.file?.path) safeUnlink(req.file.path);
        return res.status(400).json({
          message: `Maximum marks cannot be lower than an already awarded mark (${highestAwarded.marksAwarded})`,
        });
      }
    }

    const previousAttachment = assignment.attachment
      ? { ...assignment.attachment.toObject() }
      : null;

    if (req.file) {
      uploadedAsset = await validateAndStoreAttachment(
        req.file,
        "assignments",
        req
      );
      assignment.attachment = uploadedAsset;
    } else if (
      req.body?.removeAttachment === "true" ||
      req.body?.removeAttachment === true
    ) {
      assignment.attachment = null;
    }

    Object.assign(assignment, updates);
    await assignment.save();

    if (
      previousAttachment &&
      previousAttachment.assetId &&
      previousAttachment.assetId !== assignment.attachment?.assetId
    ) {
      await deleteAsset(previousAttachment);
    }

    res.json({
      message: "Assignment updated successfully",
      assignment: formatAssignment(assignment),
    });
  } catch (error) {
    if (req.file?.path) safeUnlink(req.file.path);
    if (uploadedAsset) {
      await deleteAsset(uploadedAsset);
    }
    next(error);
  }
};

const togglePublishAssignment = async (req, res, next) => {
  try {
    const { assignmentId } = req.params;
    if (!isValidObjectId(assignmentId)) {
      return res.status(400).json({ message: "Invalid assignment ID" });
    }

    const assignment = await Assignment.findOne({
      _id: assignmentId,
      isDeleted: { $ne: true },
    });
    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    await ensureCourseAccess({
      courseId: assignment.course,
      user: req.user,
      requireOwner: true,
    });

    if (typeof req.body?.isPublished === "boolean") {
      assignment.isPublished = req.body.isPublished;
    } else {
      assignment.isPublished = !assignment.isPublished;
    }

    await assignment.save();

    res.json({
      message: assignment.isPublished
        ? "Assignment published"
        : "Assignment unpublished",
      isPublished: assignment.isPublished,
      assignment: formatAssignment(assignment),
    });
  } catch (error) {
    next(error);
  }
};

const archiveAssignment = async (req, res, next) => {
  try {
    const { assignmentId } = req.params;
    if (!isValidObjectId(assignmentId)) {
      return res.status(400).json({ message: "Invalid assignment ID" });
    }

    const assignment = await Assignment.findOne({
      _id: assignmentId,
      isDeleted: { $ne: true },
    });
    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    await ensureCourseAccess({
      courseId: assignment.course,
      user: req.user,
      requireOwner: true,
    });

    // Safe soft-delete: preserve all historical submissions and attachment files.
    assignment.isDeleted = true;
    assignment.isPublished = false;
    assignment.deletedAt = new Date();
    assignment.deletedBy = req.user.id;
    await assignment.save();

    res.json({
      message:
        "Assignment archived safely. Historical submissions and feedback are preserved.",
    });
  } catch (error) {
    next(error);
  }
};

const downloadAssignmentAttachment = async (req, res, next) => {
  try {
    const { assignmentId } = req.params;
    if (!isValidObjectId(assignmentId)) {
      return res.status(400).json({ message: "Invalid assignment ID" });
    }

    const assignment = await Assignment.findById(assignmentId)
      .select("course isPublished isDeleted attachment")
      .lean();

    if (!assignment || !assignment.attachment?.assetId) {
      return res.status(404).json({ message: "Attachment not found" });
    }

    if (req.user.role !== "admin" && assignment.isDeleted) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    await ensureCourseAccess({
      courseId: assignment.course,
      user: req.user,
      allowArchivedForAdmin: true,
    });

    if (req.user.role === "student" && !assignment.isPublished) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    return sendProtectedAsset(res, assignment.attachment, { inline: false });
  } catch (error) {
    next(error);
  }
};

const submitAssignment = async (req, res, next) => {
  let uploadedAsset = null;

  try {
    const { assignmentId } = req.params;
    if (!isValidObjectId(assignmentId)) {
      if (req.file?.path) safeUnlink(req.file.path);
      return res.status(400).json({ message: "Invalid assignment ID" });
    }

    const assignment = await Assignment.findOne({
      _id: assignmentId,
      isDeleted: { $ne: true },
      isPublished: true,
    }).lean();

    if (!assignment) {
      if (req.file?.path) safeUnlink(req.file.path);
      return res.status(404).json({ message: "Published assignment not found" });
    }

    const course = await Course.findOne({
      _id: assignment.course,
      isPublished: true,
      isDeleted: { $ne: true },
    })
      .select("_id")
      .lean();

    if (!course) {
      if (req.file?.path) safeUnlink(req.file.path);
      return res.status(404).json({ message: "Course not available" });
    }

    const enrollment = await Enrollment.findOne({
      student: req.user.id,
      course: course._id,
    })
      .select("_id")
      .lean();

    if (!enrollment) {
      if (req.file?.path) safeUnlink(req.file.path);
      return res.status(403).json({
        message: "Enroll in this course to submit this assignment",
      });
    }

    if (new Date(assignment.dueDate).getTime() < Date.now()) {
      if (req.file?.path) safeUnlink(req.file.path);
      return res.status(400).json({
        message: "The deadline for this assignment has passed",
      });
    }

    const textResponse =
      typeof req.body?.textResponse === "string"
        ? req.body.textResponse.trim()
        : "";

    if (textResponse.length > 10000) {
      if (req.file?.path) safeUnlink(req.file.path);
      return res.status(400).json({
        message: "Text response must be 10,000 characters or fewer",
      });
    }

    const existing = await Submission.findOne({
      assignment: assignment._id,
      student: req.user.id,
    });

    if (existing) {
      if (existing.status === "graded") {
        if (req.file?.path) safeUnlink(req.file.path);
        return res.status(400).json({
          message: "Graded submissions cannot be modified",
        });
      }

      if (assignment.allowResubmission === false) {
        if (req.file?.path) safeUnlink(req.file.path);
        return res.status(400).json({
          message: "Resubmissions are not allowed for this assignment",
        });
      }
    }

    if (!textResponse && !req.file && !existing?.attachment?.assetId) {
      return res.status(400).json({
        message: "Please provide a text response or attach a supported file",
      });
    }

    if (req.file) {
      uploadedAsset = await validateAndStoreAttachment(
        req.file,
        "submissions",
        req
      );
    }

    if (existing) {
      const previousAttachment = existing.attachment
        ? { ...existing.attachment.toObject() }
        : null;

      const updateFields = {
        textResponse,
        submittedAt: new Date(),
        status: "resubmitted",
      };
      if (uploadedAsset) {
        updateFields.attachment = uploadedAsset;
      }

      // Atomic status guard prevents overwriting a concurrent teacher grading write.
      const updated = await Submission.findOneAndUpdate(
        { _id: existing._id, status: { $ne: "graded" } },
        { $set: updateFields },
        { returnDocument: "after" }
      );

      if (!updated) {
        if (uploadedAsset) {
          await deleteAsset(uploadedAsset);
          uploadedAsset = null;
        }
        return res.status(409).json({
          message: "Submission was graded and can no longer be modified",
        });
      }

      if (
        uploadedAsset &&
        previousAttachment &&
        previousAttachment.assetId &&
        previousAttachment.assetId !== uploadedAsset.assetId
      ) {
        await deleteAsset(previousAttachment);
      }

      return res.status(200).json({
        message: "Submission updated successfully",
        submission: formatSubmission(updated),
      });
    }

    const submission = await Submission.create({
      assignment: assignment._id,
      course: course._id,
      student: req.user.id,
      textResponse,
      attachment: uploadedAsset,
      submittedAt: new Date(),
      status: "submitted",
      marksAwarded: null,
      feedback: "",
      gradedBy: null,
      gradedAt: null,
    });

    res.status(201).json({
      message: "Assignment submitted successfully",
      submission: formatSubmission(submission),
    });
  } catch (error) {
    if (req.file?.path) safeUnlink(req.file.path);
    if (uploadedAsset) {
      await deleteAsset(uploadedAsset);
    }
    if (error && error.code === 11000) {
      return res.status(409).json({
        message: "A submission already exists for this assignment",
      });
    }
    next(error);
  }
};

const getAssignmentSubmissions = async (req, res, next) => {
  try {
    const { assignmentId } = req.params;
    if (!isValidObjectId(assignmentId)) {
      return res.status(400).json({ message: "Invalid assignment ID" });
    }

    const assignment = await Assignment.findById(assignmentId).lean();
    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    if (req.user.role !== "admin" && assignment.isDeleted) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    await ensureCourseAccess({
      courseId: assignment.course,
      user: req.user,
      allowArchivedForAdmin: true,
    });

    if (req.user.role === "student") {
      return res.status(403).json({ message: "Not allowed to view all submissions" });
    }

    const submissions = await Submission.find({ assignment: assignment._id })
      .populate("student", "name email")
      .populate("gradedBy", "name")
      .sort({ submittedAt: -1 })
      .lean();

    const totalSubmissions = submissions.length;
    const gradedSubmissions = submissions.filter(
      (s) => s.status === "graded"
    ).length;

    res.json({
      assignment: formatAssignment(assignment),
      summary: {
        totalSubmissions,
        gradedSubmissions,
        pendingSubmissions: totalSubmissions - gradedSubmissions,
      },
      submissions: submissions.map(formatSubmission),
    });
  } catch (error) {
    next(error);
  }
};

const downloadSubmissionAttachment = async (req, res, next) => {
  try {
    const { submissionId } = req.params;
    if (!isValidObjectId(submissionId)) {
      return res.status(400).json({ message: "Invalid submission ID" });
    }

    const submission = await Submission.findById(submissionId)
      .select("course student attachment")
      .lean();

    if (!submission || !submission.attachment?.assetId) {
      return res.status(404).json({ message: "Attachment not found" });
    }

    if (req.user.role === "student") {
      if (submission.student.toString() !== req.user.id) {
        return res
          .status(403)
          .json({ message: "Not allowed to download another student's file" });
      }
    } else if (req.user.role === "teacher") {
      await ensureCourseAccess({
        courseId: submission.course,
        user: req.user,
        requireOwner: true,
      });
    } else if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    return sendProtectedAsset(res, submission.attachment, { inline: false });
  } catch (error) {
    next(error);
  }
};

const gradeSubmission = async (req, res, next) => {
  try {
    const { submissionId } = req.params;
    if (!isValidObjectId(submissionId)) {
      return res.status(400).json({ message: "Invalid submission ID" });
    }

    const submission = await Submission.findById(submissionId);
    if (!submission) {
      return res.status(404).json({ message: "Submission not found" });
    }

    await ensureCourseAccess({
      courseId: submission.course,
      user: req.user,
      requireOwner: true,
    });

    const assignment = await Assignment.findById(submission.assignment)
      .select("maxMarks")
      .lean();

    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    const marks = Number(req.body?.marksAwarded);
    if (!Number.isFinite(marks) || marks < 0 || marks > assignment.maxMarks) {
      return res.status(400).json({
        message: `Marks must be between 0 and ${assignment.maxMarks}`,
      });
    }

    const feedback =
      typeof req.body?.feedback === "string" ? req.body.feedback.trim() : "";
    if (feedback.length > 3000) {
      return res
        .status(400)
        .json({ message: "Feedback must be 3000 characters or fewer" });
    }

    submission.marksAwarded = Math.round(marks * 100) / 100;
    submission.feedback = feedback;
    submission.status = "graded";
    submission.gradedBy = req.user.id;
    submission.gradedAt = new Date();
    await submission.save();

    res.json({
      message: "Submission graded successfully",
      submission: formatSubmission(submission),
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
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
};
