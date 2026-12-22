const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const Quiz = require("../models/Quiz");
const QuizAttempt = require("../models/QuizAttempt");
const { isValidObjectId } = require("../utils/validation");

const stripAnswerKeys = (quiz) => {
  const plain = typeof quiz.toObject === "function" ? quiz.toObject() : quiz;
  return {
    _id: plain._id,
    course: plain.course,
    title: plain.title,
    passingScore: plain.passingScore,
    questions: (plain.questions || []).map((q) => ({
      _id: q._id,
      question: q.question,
      options: q.options,
    })),
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

// ===============================
// CREATE / UPDATE QUIZ (Teacher Owner)
// ===============================
const createQuiz = async (req, res) => {
  try {
    const { courseId, title, questions, passingScore } = req.body || {};

    if (!isValidObjectId(courseId)) {
      return res.status(400).json({ message: "Valid courseId is required" });
    }

    const trimmedTitle = typeof title === "string" ? title.trim() : "";
    if (!trimmedTitle || !Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({
        message: "Course, title, and questions are required",
      });
    }

    const course = await Course.findOne({ _id: courseId, isDeleted: { $ne: true } });
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (course.createdBy.toString() !== req.user.id) {
      return res.status(403).json({
        message: "Not allowed to manage quizzes for this course",
      });
    }

    const parsedPassingScore =
      passingScore === undefined || passingScore === null || passingScore === ""
        ? 60
        : Number(passingScore);

    if (
      !Number.isFinite(parsedPassingScore) ||
      parsedPassingScore < 0 ||
      parsedPassingScore > 100
    ) {
      return res.status(400).json({
        message: "Passing score must be between 0 and 100",
      });
    }

    const normalizedQuestions = [];
    for (const q of questions) {
      const qText = typeof q?.question === "string" ? q.question.trim() : "";
      const options = Array.isArray(q?.options)
        ? q.options.map((opt) => (typeof opt === "string" ? opt.trim() : ""))
        : [];
      const correctAnswer = Number(q?.correctAnswer);

      if (
        !qText ||
        options.length < 2 ||
        options.some((opt) => !opt) ||
        !Number.isInteger(correctAnswer) ||
        correctAnswer < 0 ||
        correctAnswer >= options.length
      ) {
        return res.status(400).json({
          message: "Each question must be complete and valid",
        });
      }

      normalizedQuestions.push({
        question: qText,
        options,
        correctAnswer,
      });
    }

    const quiz = await Quiz.findOneAndUpdate(
      { course: courseId },
      {
        course: courseId,
        title: trimmedTitle,
        questions: normalizedQuestions,
        passingScore: Math.round(parsedPassingScore),
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    res.status(201).json(quiz);
  } catch {
    res.status(500).json({ message: "Failed to save quiz" });
  }
};

// ===============================
// DELETE QUIZ (Teacher Owner)
// ===============================
const deleteQuiz = async (req, res) => {
  try {
    const { courseId } = req.params;

    if (!isValidObjectId(courseId)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const course = await Course.findOne({ _id: courseId, isDeleted: { $ne: true } });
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

// ===============================
// GET QUIZ BY COURSE (Role-aware)
// ===============================
const getQuizByCourse = async (req, res) => {
  try {
    const { courseId } = req.params;

    if (!isValidObjectId(courseId)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const course = await Course.findOne({
      _id: courseId,
      isDeleted: { $ne: true },
    }).select("createdBy isPublished");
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
      }).select("_id");

      if (!enrollment) {
        return res.status(403).json({
          message: "Enroll in this course to access the quiz",
        });
      }
    } else if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const quiz = await Quiz.findOne({ course: courseId });
    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }

    // Never expose correctAnswer to students.
    if (req.user.role === "student") {
      return res.json(stripAnswerKeys(quiz));
    }

    res.json(quiz);
  } catch {
    res.status(500).json({ message: "Failed to load quiz" });
  }
};

// ===============================
// SUBMIT QUIZ (Enrolled Student)
// ===============================
const submitQuiz = async (req, res) => {
  try {
    const { quizId, answers } = req.body || {};

    if (!isValidObjectId(quizId)) {
      return res.status(400).json({ message: "Valid quizId is required" });
    }

    if (!Array.isArray(answers)) {
      return res.status(400).json({ message: "Answers must be an array" });
    }

    const quiz = await Quiz.findById(quizId);
    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }

    const course = await Course.findOne({
      _id: quiz.course,
      isDeleted: { $ne: true },
    }).select("isPublished");
    if (!course || !course.isPublished) {
      return res.status(404).json({ message: "Course is not available" });
    }

    const enrollment = await Enrollment.findOne({
      student: req.user.id,
      course: quiz.course,
    }).select("_id");

    if (!enrollment) {
      return res.status(403).json({
        message: "Enroll in this course before submitting the quiz",
      });
    }

    if (answers.length !== quiz.questions.length) {
      return res.status(400).json({
        message: "You must submit one answer for each question",
      });
    }

    let score = 0;

    for (let index = 0; index < quiz.questions.length; index++) {
      const q = quiz.questions[index];
      const submitted = answers[index];

      if (
        !Number.isInteger(submitted) ||
        submitted < 0 ||
        submitted >= q.options.length
      ) {
        return res.status(400).json({
          message: `Invalid answer option for question ${index + 1}`,
        });
      }

      if (q.correctAnswer === submitted) {
        score++;
      }
    }

    const total = quiz.questions.length;
    const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
    const passingScore = quiz.passingScore ?? 60;
    const passed = percentage >= passingScore;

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
  } catch {
    res.status(500).json({ message: "Failed to submit quiz" });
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
    }).select("_id");

    if (!enrollment) {
      return res.status(403).json({
        message: "Enroll in this course to view quiz attempts",
      });
    }

    const quiz = await Quiz.findOne({ course: courseId }).select("_id");
    if (!quiz) {
      return res.json([]);
    }

    const attempts = await QuizAttempt.find({
      student: req.user.id,
      quiz: quiz._id,
    }).sort({ createdAt: -1 });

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
