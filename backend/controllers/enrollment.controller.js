const Enrollment = require("../models/Enrollment");
const Course = require("../models/Course");
const Lesson = require("../models/Lesson");
const Section = require("../models/Section");
const { isValidObjectId } = require("../utils/validation");

const recalculateEnrollmentProgress = async (enrollment, courseId) => {
  const sections = await Section.find({ course: courseId }).select("_id");
  const sectionIds = sections.map((section) => section._id);

  const lessons = await Lesson.find({
    section: { $in: sectionIds },
  }).select("_id");

  const validLessonIds = new Set(lessons.map((lesson) => lesson._id.toString()));

  enrollment.completedLessons = enrollment.completedLessons.filter((lessonId) =>
    validLessonIds.has(lessonId.toString())
  );

  const totalLessons = lessons.length;
  const completedCount = enrollment.completedLessons.length;
  const rawProgress =
    totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

  enrollment.progress = Math.min(100, Math.max(0, rawProgress));
  enrollment.isCompleted = totalLessons > 0 && enrollment.progress >= 100;
  enrollment.completedAt = enrollment.isCompleted
    ? enrollment.completedAt || new Date()
    : null;
};

// ---------------------- COMPLETE LESSON ----------------------
const completeLesson = async (req, res) => {
  try {
    const { lessonId } = req.params;
    const userId = req.user.id;

    if (!isValidObjectId(lessonId)) {
      return res.status(400).json({ message: "Invalid lesson ID" });
    }

    const lesson = await Lesson.findById(lessonId);
    if (!lesson) {
      return res.status(404).json({ message: "Lesson not found" });
    }

    const section = await Section.findById(lesson.section);
    if (!section) {
      return res.status(404).json({ message: "Section not found" });
    }

    const course = await Course.findOne({
      _id: section.course,
      isDeleted: { $ne: true },
    }).select("isPublished");
    if (!course || !course.isPublished) {
      return res.status(404).json({ message: "Course not available" });
    }

    const enrollment = await Enrollment.findOne({
      student: userId,
      course: section.course,
    });

    if (!enrollment) {
      return res.status(403).json({ message: "Not enrolled in course" });
    }

    const alreadyCompleted = enrollment.completedLessons.some(
      (id) => id.toString() === lessonId
    );
    if (!alreadyCompleted) {
      enrollment.completedLessons.push(lessonId);
    }

    await recalculateEnrollmentProgress(enrollment, section.course);
    await enrollment.save();

    res.json(enrollment);
  } catch {
    res.status(500).json({ message: "Lesson completion failed" });
  }
};

// ---------------------- ENROLL ----------------------
const enrollInCourse = async (req, res) => {
  try {
    const courseId = req.params.courseId;
    const studentId = req.user.id;

    if (!isValidObjectId(courseId)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const course = await Course.findOne({
      _id: courseId,
      isPublished: true,
      isDeleted: { $ne: true },
    });

    if (!course) {
      return res.status(404).json({ message: "Course not available" });
    }

    const already = await Enrollment.findOne({
      student: studentId,
      course: courseId,
    });

    if (already) {
      return res.status(400).json({ message: "Already enrolled" });
    }

    const enrollment = await Enrollment.create({
      student: studentId,
      course: courseId,
    });

    res.status(201).json(enrollment);
  } catch {
    res.status(500).json({ message: "Failed to enroll in course" });
  }
};

// ---------------------- MY COURSES ----------------------
const getMyCourses = async (req, res) => {
  try {
    const enrollments = await Enrollment.find({
      student: req.user.id,
    }).populate("course", "title description isPublished isDeleted");

    const validEnrollments = [];

    for (const enrollment of enrollments) {
      // Skip archived/deleted courses without destroying historical enrollments or certificates.
      if (!enrollment.course || enrollment.course.isDeleted) {
        continue;
      }

      await recalculateEnrollmentProgress(enrollment, enrollment.course._id);
      await enrollment.save();
      validEnrollments.push(enrollment);
    }

    res.json(validEnrollments);
  } catch {
    res.status(500).json({ message: "Failed to load enrollments" });
  }
};

// ---------------------- UPDATE PROGRESS (DISABLED) ----------------------
const updateProgress = async (_req, res) => {
  return res.status(403).json({
    message:
      "Manual progress updates are disabled. Progress is calculated automatically from completed lessons.",
  });
};

module.exports = {
  enrollInCourse,
  getMyCourses,
  updateProgress,
  completeLesson,
  recalculateEnrollmentProgress,
};
