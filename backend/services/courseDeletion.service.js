const Course = require("../models/Course");

/**
 * Safely archive (soft-delete) a course without destroying historical
 * enrollments, quiz attempts, or issued certificates.
 *
 * Returns the updated course document, or null if not found / already deleted.
 */
const softDeleteCourse = async (courseId, actorUserId) => {
  const course = await Course.findOne({
    _id: courseId,
    isDeleted: { $ne: true },
  });

  if (!course) {
    return null;
  }

  course.isDeleted = true;
  course.isPublished = false;
  course.deletedAt = new Date();
  course.deletedBy = actorUserId;
  await course.save();

  return course;
};

module.exports = {
  softDeleteCourse,
};
