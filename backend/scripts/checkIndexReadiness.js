const dotenv = require("dotenv");
const mongoose = require("mongoose");
const User = require("../models/User");
const Course = require("../models/Course");
const Section = require("../models/Section");
const Lesson = require("../models/Lesson");
const Enrollment = require("../models/Enrollment");
const Quiz = require("../models/Quiz");
const QuizAttempt = require("../models/QuizAttempt");
const Review = require("../models/Review");
const Notification = require("../models/Notification");
const Certificate = require("../models/Certificate");
const Assignment = require("../models/Assignment");
const Submission = require("../models/Submission");

dotenv.config({ quiet: true });

const findDuplicates = async (Model, groupId, label) => {
  const duplicates = await Model.aggregate([
    { $group: { _id: groupId, count: { $sum: 1 }, ids: { $push: "$_id" } } },
    { $match: { count: { $gt: 1 } } },
    { $sort: { count: -1 } },
  ]);

  return {
    constraint: label,
    duplicateGroups: duplicates.length,
    sample: duplicates.slice(0, 10),
  };
};

const run = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is required");
  }

  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false });

  const checks = await Promise.all([
    findDuplicates(
      User,
      { $toLower: { $trim: { input: "$email" } } },
      "User.email (unique, case-insensitive)"
    ),
    findDuplicates(
      Enrollment,
      { student: "$student", course: "$course" },
      "Enrollment.{student, course} (unique compound)"
    ),
    findDuplicates(Quiz, "$course", "Quiz.course (unique)"),
    findDuplicates(
      Review,
      { student: "$student", course: "$course" },
      "Review.{student, course} (unique compound)"
    ),
    findDuplicates(Certificate, "$enrollment", "Certificate.enrollment (unique)"),
    findDuplicates(
      Certificate,
      "$verificationCode",
      "Certificate.verificationCode (unique)"
    ),
    findDuplicates(
      Submission,
      { assignment: "$assignment", student: "$student" },
      "Submission.{assignment, student} (unique compound)"
    ),
  ]);

  const models = [
    ["User", User],
    ["Course", Course],
    ["Section", Section],
    ["Lesson", Lesson],
    ["Enrollment", Enrollment],
    ["Quiz", Quiz],
    ["QuizAttempt", QuizAttempt],
    ["Review", Review],
    ["Notification", Notification],
    ["Certificate", Certificate],
    ["Assignment", Assignment],
    ["Submission", Submission],
  ];

  const existingIndexes = {};
  for (const [name, Model] of models) {
    try {
      existingIndexes[name] = await Model.collection.indexes();
    } catch {
      existingIndexes[name] = [];
    }
  }

  const hasDuplicates = checks.some((item) => item.duplicateGroups > 0);

  console.log(
    JSON.stringify(
      {
        readyForUniqueIndexes: !hasDuplicates,
        duplicateChecks: checks,
        existingIndexes,
      },
      null,
      2
    )
  );

  if (hasDuplicates) {
    console.error(
      "Duplicate records detected. Resolve duplicates manually before creating unique indexes."
    );
    process.exitCode = 1;
  }
};

run()
  .catch((error) => {
    console.error("Index readiness check failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
