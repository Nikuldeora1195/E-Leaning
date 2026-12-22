// models/Quiz.js

const mongoose = require("mongoose");

const questionSchema = new mongoose.Schema({
  question: String,
  options: [String],
  correctAnswer: Number, // index of correct option
});

const quizSchema = new mongoose.Schema(
  {
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    passingScore: {
      type: Number,
      default: 60,
    },
    questions: [questionSchema],
  },
  { timestamps: true }
);

quizSchema.index({ course: 1 }, { unique: true });

module.exports = mongoose.model("Quiz", quizSchema);
