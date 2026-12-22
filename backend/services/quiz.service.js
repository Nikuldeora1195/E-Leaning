const AppError = require("../utils/appError");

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

const validateAndNormalizeQuizPayload = ({ title, questions, passingScore }) => {
  const trimmedTitle = typeof title === "string" ? title.trim() : "";
  if (!trimmedTitle || !Array.isArray(questions) || questions.length === 0) {
    throw new AppError(400, "Course, title, and questions are required");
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
    throw new AppError(400, "Passing score must be between 0 and 100");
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
      throw new AppError(400, "Each question must be complete and valid");
    }

    normalizedQuestions.push({
      question: qText,
      options,
      correctAnswer,
    });
  }

  return {
    title: trimmedTitle,
    questions: normalizedQuestions,
    passingScore: Math.round(parsedPassingScore),
  };
};

const scoreQuizSubmission = (quiz, answers) => {
  if (!Array.isArray(answers)) {
    throw new AppError(400, "Answers must be an array");
  }

  if (answers.length !== quiz.questions.length) {
    throw new AppError(400, "You must submit one answer for each question");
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
      throw new AppError(
        400,
        `Invalid answer option for question ${index + 1}`
      );
    }

    if (q.correctAnswer === submitted) {
      score++;
    }
  }

  const total = quiz.questions.length;
  const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
  const passingScore = quiz.passingScore ?? 60;
  const passed = percentage >= passingScore;

  return { score, total, percentage, passed };
};

module.exports = {
  stripAnswerKeys,
  validateAndNormalizeQuizPayload,
  scoreQuizSubmission,
};
