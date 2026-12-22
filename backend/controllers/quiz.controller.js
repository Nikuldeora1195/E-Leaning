const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const Quiz = require("../models/Quiz");
const QuizAttempt = require("../models/QuizAttempt");
const {
  stripAnswerKeys,
  validateAndNormalizeQuizPayload,
  scoreQuizSubmission,
} = require("../services/quiz.service");
const { isValidObjectId } = require("../utils/validation");

const createQuiz = async (req, res, next) => {
  try {
    const { courseId, title, questions, passingScore } = req.body || {};

    if (!isValidObjectId(courseId)) {
      return res.status(400).json({ message: "Valid courseId is required" });
    }

    const normalized = validateAndNormalizeQuizPayload({
      title,
      questions,
      passingScore,
    });

    const course = await Course.findOne({
      _id: courseId,
      isDeleted: { $ne: true },
    })
      .select("_id createdBy")
      .lean();
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (course.createdBy.toString() !== req.user.id) {
      return res.status(403).json({
        message: "Not allowed to manage quizzes for this course",
      });
    }

    const quiz = await Quiz.findOneAndUpdate(
      { course: courseId },
      {
        course: courseId,
        ...normalized,
      },
      {
        returnDocument: "after",
        upsert: true,
        setDefaultsOnInsert: true,
      }
    );

    res.status(201).json(quiz);
  } catch (error) {
    next(error);
  }
};

const deleteQuiz = async (req, res) => {
  try {
    const { courseId } = req.params;

    if (!isValidObjectId(courseId)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const course = await Course.findOne({
      _id: courseId,
      isDeleted: { $ne: true },
    })
      .select("_id createdBy")
      .lean();
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (course.createdBy.toString() !== req.user.id) {
      return res.status(403).json({
        message: "Not allowed to delete quizzes for this course",
      });
    }

    const quiz = await Quiz.findOneAndDelete({ course: courseId });
    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }

    await QuizAttempt.deleteMany({ quiz: quiz._id });

    res.json({ message: "Quiz deleted successfully" });
  } catch {
    res.status(500).json({ message: "Failed to delete quiz" });
  }
};

const getQuizByCourse = async (req, res) => {
  try {
    const { courseId } = req.params;

    if (!isValidObjectId(courseId)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const course = await Course.findOne({
      _id: courseId,
      isDeleted: { $ne: true },
    })
      .select("createdBy isPublished")
      .lean();
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (req.user.role === "teacher") {
      if (course.createdBy.toString() !== req.user.id) {
        return res.status(403).json({
          message: "Not allowed to view this course's quiz answer key",
        });
      }
    } else if (req.user.role === "student") {
      if (!course.isPublished) {
        return res.status(404).json({ message: "Course not found" });
      }

      const enrollment = await Enrollment.findOne({
        student: req.user.id,
        course: courseId,
      })
        .select("_id")
        .lean();

      if (!enrollment) {
        return res.status(403).json({
          message: "Enroll in this course to access the quiz",
        });
      }
    } else if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const quiz = await Quiz.findOne({ course: courseId }).lean();
    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }

    if (req.user.role === "student") {
      return res.json(stripAnswerKeys(quiz));
    }

    res.json(quiz);
  } catch {
    res.status(500).json({ message: "Failed to load quiz" });
  }
};

const submitQuiz = async (req, res, next) => {
  try {
    const { quizId, answers } = req.body || {};

    if (!isValidObjectId(quizId)) {
      return res.status(400).json({ message: "Valid quizId is required" });
    }

    const quiz = await Quiz.findById(quizId).lean();
    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }

    const course = await Course.findOne({
      _id: quiz.course,
      isDeleted: { $ne: true },
    })
      .select("isPublished")
      .lean();
    if (!course || !course.isPublished) {
      return res.status(404).json({ message: "Course is not available" });
    }

    const enrollment = await Enrollment.findOne({
      student: req.user.id,
      course: quiz.course,
    })
      .select("_id")
      .lean();

    if (!enrollment) {
      return res.status(403).json({
        message: "Enroll in this course before submitting the quiz",
      });
    }

    const { score, total, percentage, passed } = scoreQuizSubmission(
      quiz,
      answers
    );

    const attempt = await QuizAttempt.create({
      student: req.user.id,
      quiz: quizId,
      answers,
      score,
      total,
      percentage,
      passed,
    });

    res.json({
      message: "Quiz submitted",
      attempt,
      score,
      total,
      percentage,
      passed,
    });
  } catch (error) {
    next(error);
  }
};

const getMyQuizAttempts = async (req, res) => {
  try {
    const { courseId } = req.params;

    if (!isValidObjectId(courseId)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const enrollment = await Enrollment.findOne({
      student: req.user.id,
      course: courseId,
    })
      .select("_id")
      .lean();

    if (!enrollment) {
      return res.status(403).json({
        message: "Enroll in this course to view quiz attempts",
      });
    }

    const quiz = await Quiz.findOne({ course: courseId }).select("_id").lean();
    if (!quiz) {
      return res.json([]);
    }

    const attempts = await QuizAttempt.find({
      student: req.user.id,
      quiz: quiz._id,
    })
      .sort({ createdAt: -1 })
      .lean();

    res.json(attempts);
  } catch {
    res.status(500).json({ message: "Failed to load quiz attempts" });
  }
};

module.exports = {
  createQuiz,
  deleteQuiz,
  getQuizByCourse,
  submitQuiz,
  getMyQuizAttempts,
};
