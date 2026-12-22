const dotenv = require("dotenv");
const mongoose = require("mongoose");
const Course = require("../models/Course");
const Section = require("../models/Section");
const Lesson = require("../models/Lesson");
const Enrollment = require("../models/Enrollment");

dotenv.config({ quiet: true });

const shouldApply = process.argv.includes("--apply");

const run = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is required");
  }

  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false });

  const courses = await Course.find({ isDeleted: { $ne: true } })
    .select("_id title")
    .lean();

  const report = [];
  const bulkOps = [];

  for (const course of courses) {
    const sections = await Section.find({ course: course._id })
      .select("_id")
      .lean();
    const sectionIds = sections.map((s) => s._id);
    const lessons = sectionIds.length
      ? await Lesson.find({ section: { $in: sectionIds } })
          .select("_id")
          .lean()
      : [];
    const validLessonIds = new Set(lessons.map((l) => l._id.toString()));
    const totalLessons = lessons.length;

    const enrollments = await Enrollment.find({ course: course._id }).lean();

    for (const enrollment of enrollments) {
      const cleanedCompleted = (enrollment.completedLessons || []).filter((id) =>
        validLessonIds.has(id.toString())
      );
      const rawProgress =
        totalLessons > 0
          ? Math.round((cleanedCompleted.length / totalLessons) * 100)
          : 0;
      const computedProgress = Math.min(100, Math.max(0, rawProgress));
      const computedCompleted = totalLessons > 0 && computedProgress >= 100;

      const isStale =
        cleanedCompleted.length !== (enrollment.completedLessons || []).length ||
        computedProgress !== (enrollment.progress || 0) ||
        computedCompleted !== Boolean(enrollment.isCompleted);

      if (isStale) {
        report.push({
          enrollmentId: enrollment._id,
          courseTitle: course.title,
          previousProgress: enrollment.progress || 0,
          computedProgress,
          previousCompleted: Boolean(enrollment.isCompleted),
          computedCompleted,
        });

        bulkOps.push({
          updateOne: {
            filter: { _id: enrollment._id },
            update: {
              $set: {
                completedLessons: cleanedCompleted,
                progress: computedProgress,
                isCompleted: computedCompleted,
                completedAt: computedCompleted
                  ? enrollment.completedAt || new Date()
                  : null,
              },
            },
          },
        });
      }
    }
  }

  if (shouldApply && bulkOps.length > 0) {
    await Enrollment.bulkWrite(bulkOps);
  }

  console.log(
    JSON.stringify(
      {
        mode: shouldApply ? "applied" : "dry-run",
        staleEnrollments: report.length,
        changes: report,
      },
      null,
      2
    )
  );
};

run()
  .catch((error) => {
    console.error("Progress reconciliation failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
