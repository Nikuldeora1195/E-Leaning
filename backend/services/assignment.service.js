const Assignment = require("../models/Assignment");
const Submission = require("../models/Submission");
const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const { toPublicAssetSummary } = require("../models/schemas/mediaAsset.schema");
const AppError = require("../utils/appError");

const formatAssignment = (assignment, extras = {}) => {
  const obj =
    typeof assignment.toObject === "function"
      ? assignment.toObject()
      : assignment;
  const isPastDue = obj.dueDate
    ? new Date(obj.dueDate).getTime() < Date.now()
    : false;

  return {
    _id: obj._id,
    course: obj.course,
    createdBy: obj.createdBy,
    title: obj.title,
    instructions: obj.instructions,
    dueDate: obj.dueDate,
    maxMarks: obj.maxMarks,
    allowResubmission: obj.allowResubmission !== false,
    isPublished: Boolean(obj.isPublished),
    isDeleted: Boolean(obj.isDeleted),
    isPastDue,
    hasAttachment: Boolean(obj.attachment?.assetId),
    attachment: toPublicAssetSummary(obj.attachment),
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
    ...extras,
  };
};

const formatSubmission = (submission) => {
  if (!submission) return null;
  const obj =
    typeof submission.toObject === "function"
      ? submission.toObject()
      : submission;

  return {
    _id: obj._id,
    assignment: obj.assignment,
    course: obj.course,
    student: obj.student,
    textResponse: obj.textResponse || "",
    hasAttachment: Boolean(obj.attachment?.assetId),
    attachment: toPublicAssetSummary(obj.attachment),
    submittedAt: obj.submittedAt,
    status: obj.status,
    marksAwarded: obj.marksAwarded,
    feedback: obj.feedback || "",
    gradedBy: obj.gradedBy,
    gradedAt: obj.gradedAt,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
};

const ensureCourseAccess = async ({
  courseId,
  user,
  requireOwner = false,
  allowArchivedForAdmin = false,
}) => {
  const filter =
    allowArchivedForAdmin && user.role === "admin"
      ? { _id: courseId }
      : { _id: courseId, isDeleted: { $ne: true } };

  const course = await Course.findOne(filter)
    .select("_id title createdBy isPublished isDeleted")
    .lean();

  if (!course) {
    throw new AppError(404, "Course not found");
  }

  const isOwner = course.createdBy.toString() === user.id;

  if (requireOwner) {
    if (user.role !== "teacher" || !isOwner) {
      throw new AppError(403, "Not allowed to manage assignments for this course");
    }
    return { course, isOwner, enrollment: null };
  }

  if (user.role === "admin") {
    return { course, isOwner: false, enrollment: null };
  }

  if (user.role === "teacher") {
    if (!isOwner) {
      throw new AppError(403, "Not allowed to view assignments for this course");
    }
    return { course, isOwner: true, enrollment: null };
  }

  if (user.role === "student") {
    if (!course.isPublished || course.isDeleted) {
      throw new AppError(404, "Course not found");
    }
    const enrollment = await Enrollment.findOne({
      student: user.id,
      course: course._id,
    })
      .select("_id")
      .lean();
    if (!enrollment) {
      throw new AppError(403, "Enroll in this course to access assignments");
    }
    return { course, isOwner: false, enrollment };
  }

  throw new AppError(403, "Access denied");
};

const listCourseAssignments = async ({ courseId, user }) => {
  const { course } = await ensureCourseAccess({
    courseId,
    user,
    allowArchivedForAdmin: true,
  });

  const assignmentFilter = {
    course: course._id,
    isDeleted: { $ne: true },
  };
  if (user.role === "student") {
    assignmentFilter.isPublished = true;
  }

  const assignments = await Assignment.find(assignmentFilter)
    .sort({ dueDate: 1, createdAt: -1 })
    .lean();

  if (assignments.length === 0) {
    return {
      course: {
        _id: course._id,
        title: course.title,
        isPublished: course.isPublished,
        isDeleted: Boolean(course.isDeleted),
      },
      assignments: [],
    };
  }

  const assignmentIds = assignments.map((a) => a._id);

  if (user.role === "student") {
    const mySubmissions = await Submission.find({
      assignment: { $in: assignmentIds },
      student: user.id,
    }).lean();

    const subMap = new Map(
      mySubmissions.map((sub) => [sub.assignment.toString(), sub])
    );

    return {
      course: {
        _id: course._id,
        title: course.title,
        isPublished: course.isPublished,
        isDeleted: Boolean(course.isDeleted),
      },
      assignments: assignments.map((a) =>
        formatAssignment(a, {
          mySubmission: formatSubmission(subMap.get(a._id.toString()) || null),
        })
      ),
    };
  }

  // Teacher / Admin: include submission and grading counts
  const agg = await Submission.aggregate([
    { $match: { assignment: { $in: assignmentIds } } },
    {
      $group: {
        _id: "$assignment",
        totalSubmissions: { $sum: 1 },
        gradedSubmissions: {
          $sum: { $cond: [{ $eq: ["$status", "graded"] }, 1, 0] },
        },
      },
    },
  ]);

  const countMap = new Map(agg.map((row) => [row._id.toString(), row]));

  return {
    course: {
      _id: course._id,
      title: course.title,
      isPublished: course.isPublished,
      isDeleted: Boolean(course.isDeleted),
    },
    assignments: assignments.map((a) => {
      const counts = countMap.get(a._id.toString()) || {
        totalSubmissions: 0,
        gradedSubmissions: 0,
      };
      return formatAssignment(a, {
        stats: {
          totalSubmissions: counts.totalSubmissions,
          gradedSubmissions: counts.gradedSubmissions,
          pendingSubmissions: Math.max(
            0,
            counts.totalSubmissions - counts.gradedSubmissions
          ),
        },
      });
    }),
  };
};

const validateAssignmentPayload = (body = {}, { isUpdate = false } = {}) => {
  const result = {};

  if (!isUpdate || body.title !== undefined) {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title || title.length > 160) {
      throw new AppError(400, "Title is required and must be 160 characters or fewer");
    }
    result.title = title;
  }

  if (!isUpdate || body.instructions !== undefined) {
    const instructions =
      typeof body.instructions === "string" ? body.instructions.trim() : "";
    if (!instructions || instructions.length > 5000) {
      throw new AppError(
        400,
        "Instructions are required and must be 5000 characters or fewer"
      );
    }
    result.instructions = instructions;
  }

  if (!isUpdate || body.dueDate !== undefined) {
    const parsedDate = new Date(body.dueDate);
    if (!body.dueDate || Number.isNaN(parsedDate.getTime())) {
      throw new AppError(400, "A valid due date is required");
    }
    result.dueDate = parsedDate;
  }

  if (!isUpdate || body.maxMarks !== undefined) {
    const marks = Number(body.maxMarks);
    if (!Number.isFinite(marks) || marks < 1 || marks > 1000) {
      throw new AppError(400, "Maximum marks must be a number between 1 and 1000");
    }
    result.maxMarks = Math.round(marks * 100) / 100;
  }

  if (body.allowResubmission !== undefined) {
    result.allowResubmission =
      body.allowResubmission === true || body.allowResubmission === "true";
  }

  if (body.isPublished !== undefined) {
    result.isPublished =
      body.isPublished === true || body.isPublished === "true";
  }

  return result;
};

module.exports = {
  formatAssignment,
  formatSubmission,
  ensureCourseAccess,
  listCourseAssignments,
  validateAssignmentPayload,
};
