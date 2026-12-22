const Enrollment = require("../models/Enrollment");
const Course = require("../models/Course");
const Lesson = require("../models/Lesson");
const Section = require("../models/Section");
const {
  recalculateEnrollmentProgress,
  getStudentEnrollmentsReadOnly,
} = require("../services/enrollment.service");
const { isValidObjectId } = require("../utils/validation");

const completeLesson = async (req, res) => {
  try {
    const { lessonId } = req.params;
    const userId = req.user.id;

    if (!isValidObjectId(lessonId)) {
      return res.status(400).json({ message: "Invalid lesson ID" });
    }

    const lesson = await Lesson.findById(lessonId).lean();
    if (!lesson) {
      return res.status(404).json({ message: "Lesson not found" });
    }

    const section = await Section.findById(lesson.section).lean();
    if (!section) {
      return res.status(404).json({ message: "Section not found" });
    }

    const course = await Course.findOne({
      _id: section.course,
      isDeleted: { $ne: true },
    })
      .select("isPublished")
      .lean();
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
    })
      .select("_id")
      .lean();

    if (!course) {
      return res.status(404).json({ message: "Course not available" });
    }

    const enrollment = await Enrollment.create({
      student: studentId,
      course: courseId,
    });

    res.status(201).json(enrollment);
  } catch (error) {
    // Handle both sequential and concurrent duplicate enrollments cleanly via unique compound index.
    if (error && error.code === 11000) {
      return res.status(409).json({ message: "Already enrolled" });
    }
    res.status(500).json({ message: "Failed to enroll in course" });
  }
};

// Strictly read-only: zero database writes on GET.
const getMyCourses = async (req, res) => {
  try {
    const enrollments = await getStudentEnrollmentsReadOnly(req.user.id);
    res.json(enrollments);
  } catch {
    res.status(500).json({ message: "Failed to load enrollments" });
  }
};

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
