// models/QuizAttempt.js

const mongoose = require("mongoose");

const quizAttemptSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    quiz: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Quiz",
    },
    answers: [Number],
    score: Number,
    total: Number,
    percentage: Number,
    passed: Boolean,
  },
  { timestamps: true }
);

quizAttemptSchema.index({ student: 1, quiz: 1, createdAt: -1 });
quizAttemptSchema.index({ quiz: 1 });

module.exports = mongoose.model("QuizAttempt", quizAttemptSchema);
