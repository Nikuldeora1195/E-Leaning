const Enrollment = require("../models/Enrollment");
const Section = require("../models/Section");
const Lesson = require("../models/Lesson");

const getValidLessonIdSetForCourse = async (courseId) => {
  const sections = await Section.find({ course: courseId })
    .select("_id")
    .lean();
  const sectionIds = sections.map((section) => section._id);

  if (sectionIds.length === 0) {
    return new Set();
  }

  const lessons = await Lesson.find({
    section: { $in: sectionIds },
  })
    .select("_id")
    .lean();

  return new Set(lessons.map((lesson) => lesson._id.toString()));
};

const computeEnrollmentFields = (enrollment, validLessonIds) => {
  const cleanedCompleted = (enrollment.completedLessons || []).filter((id) =>
    validLessonIds.has(id.toString())
  );
  const totalLessons = validLessonIds.size;
  const rawProgress =
    totalLessons > 0
      ? Math.round((cleanedCompleted.length / totalLessons) * 100)
      : 0;
  const progress = Math.min(100, Math.max(0, rawProgress));
  const isCompleted = totalLessons > 0 && progress >= 100;
  const completedAt = isCompleted ? enrollment.completedAt || new Date() : null;

  return {
    completedLessons: cleanedCompleted,
    progress,
    isCompleted,
    completedAt,
  };
};

const recalculateEnrollmentProgress = async (enrollment, courseId) => {
  const validLessonIds = await getValidLessonIdSetForCourse(courseId);
  const next = computeEnrollmentFields(enrollment, validLessonIds);

  enrollment.completedLessons = next.completedLessons;
  enrollment.progress = next.progress;
  enrollment.isCompleted = next.isCompleted;
  enrollment.completedAt = next.completedAt;
};

// Single lesson-set lookup + bulkWrite for all enrollments of a course.
const recalculateCourseEnrollments = async (courseId) => {
  const validLessonIds = await getValidLessonIdSetForCourse(courseId);
  const enrollments = await Enrollment.find({ course: courseId })
    .select("_id completedLessons progress isCompleted completedAt")
    .lean();

  if (enrollments.length === 0) return;

  const bulkOps = [];
  for (const enrollment of enrollments) {
    const next = computeEnrollmentFields(enrollment, validLessonIds);
    const changed =
      next.completedLessons.length !== (enrollment.completedLessons || []).length ||
      next.progress !== (enrollment.progress || 0) ||
      next.isCompleted !== Boolean(enrollment.isCompleted);

    if (changed) {
      bulkOps.push({
        updateOne: {
          filter: { _id: enrollment._id },
          update: { $set: next },
        },
      });
    }
  }

  if (bulkOps.length > 0) {
    await Enrollment.bulkWrite(bulkOps);
  }
};

// Strictly read-only: zero database writes on GET.
const getStudentEnrollmentsReadOnly = async (studentId) => {
  const enrollments = await Enrollment.find({ student: studentId })
    .populate({
      path: "course",
      match: { isDeleted: { $ne: true } },
      select: "title description category thumbnail.url isPublished isDeleted createdBy",
      populate: { path: "createdBy", select: "name" },
    })
    .sort({ createdAt: -1 })
    .lean();

  return enrollments
    .filter((item) => Boolean(item.course))
    .map((item) => ({
      ...item,
      course: {
        ...item.course,
        category: item.course.category || "other",
        thumbnailUrl: item.course.thumbnail?.url || "",
      },
    }));
};

module.exports = {
  getValidLessonIdSetForCourse,
  recalculateEnrollmentProgress,
  recalculateCourseEnrollments,
  getStudentEnrollmentsReadOnly,
};
