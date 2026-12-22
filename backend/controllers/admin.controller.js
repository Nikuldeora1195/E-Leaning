const User = require("../models/User");
const Course = require("../models/Course");
const Section = require("../models/Section");
const Lesson = require("../models/Lesson");
const Enrollment = require("../models/Enrollment");
const Certificate = require("../models/Certificate");
const { softDeleteCourse } = require("../services/courseDeletion.service");
const { isValidObjectId, sanitizeUser } = require("../utils/validation");

const ALLOWED_ROLES = new Set(["student", "teacher", "admin"]);

const countActiveAdmins = async () =>
  User.countDocuments({ role: "admin", isActive: true });

const getAllUsers = async (_req, res) => {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    res.json(users.map(sanitizeUser));
  } catch {
    res.status(500).json({ message: "Failed to load users" });
  }
};

const updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body || {};

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    if (typeof role !== "string" || !ALLOWED_ROLES.has(role)) {
      return res.status(400).json({ message: "Invalid role value" });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (user._id.toString() === req.user.id && role !== "admin") {
      return res.status(400).json({
        message: "Administrators cannot demote their own account",
      });
    }

    if (user.role === "admin" && user.isActive && role !== "admin") {
      const activeAdmins = await countActiveAdmins();
      if (activeAdmins <= 1) {
        return res.status(400).json({
          message: "Cannot remove the last active administrator",
        });
      }
    }

    user.role = role;
    if (role === "teacher") {
      user.teacherRequestStatus = "approved";
    } else if (role !== "teacher" && user.teacherRequestStatus === "approved") {
      user.teacherRequestStatus = "none";
    }
    await user.save();

    res.json({ message: "User role updated", user: sanitizeUser(user) });
  } catch {
    res.status(500).json({ message: "Failed to update user role" });
  }
};

const reviewTeacherRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { action } = req.body || {};

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    if (action !== "approve" && action !== "reject") {
      return res.status(400).json({ message: "Invalid review action" });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (user.teacherRequestStatus !== "requested") {
      return res.status(400).json({ message: "No pending teacher request" });
    }

    if (user.role === "admin") {
      return res.status(400).json({
        message: "Cannot change an administrator's role via teacher review",
      });
    }

    if (action === "approve") {
      user.role = "teacher";
      user.teacherRequestStatus = "approved";
    } else {
      user.role = "student";
      user.teacherRequestStatus = "rejected";
    }

    await user.save();

    res.json({ message: "Teacher request updated", user: sanitizeUser(user) });
  } catch {
    res.status(500).json({ message: "Failed to review teacher request" });
  }
};

const toggleUserStatus = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (user._id.toString() === req.user.id && user.isActive) {
      return res.status(400).json({
        message: "Administrators cannot disable their own account",
      });
    }

    if (user.role === "admin" && user.isActive) {
      const activeAdmins = await countActiveAdmins();
      if (activeAdmins <= 1) {
        return res.status(400).json({
          message: "Cannot disable the last active administrator",
        });
      }
    }

    user.isActive = !user.isActive;
    await user.save();

    res.json({ message: "User status updated", user: sanitizeUser(user) });
  } catch {
    res.status(500).json({ message: "Failed to update user status" });
  }
};

const getAllCourses = async (_req, res) => {
  try {
    const courses = await Course.find({ isDeleted: { $ne: true } })
      .populate("createdBy", "name email")
      .sort({ createdAt: -1 })
      .lean();

    const courseIds = courses.map((course) => course._id);

    const [sections, enrollmentAgg] = await Promise.all([
      Section.find({ course: { $in: courseIds } })
        .select("_id course")
        .lean(),
      Enrollment.aggregate([
        { $match: { course: { $in: courseIds } } },
        { $group: { _id: "$course", count: { $sum: 1 } } },
      ]),
    ]);

    const sectionIds = sections.map((s) => s._id);
    const lessonAgg = sectionIds.length
      ? await Lesson.aggregate([
          { $match: { section: { $in: sectionIds } } },
          { $group: { _id: "$section", count: { $sum: 1 } } },
        ])
      : [];

    const sectionCountByCourse = new Map();
    const sectionToCourse = new Map();
    for (const section of sections) {
      const key = section.course.toString();
      sectionCountByCourse.set(key, (sectionCountByCourse.get(key) || 0) + 1);
      sectionToCourse.set(section._id.toString(), key);
    }

    const lessonCountByCourse = new Map();
    for (const item of lessonAgg) {
      const courseKey = sectionToCourse.get(item._id.toString());
      if (courseKey) {
        lessonCountByCourse.set(
          courseKey,
          (lessonCountByCourse.get(courseKey) || 0) + item.count
        );
      }
    }

    const enrollmentCountByCourse = new Map(
      enrollmentAgg.map((item) => [item._id.toString(), item.count])
    );

    const enriched = courses.map((course) => {
      const key = course._id.toString();
      return {
        ...course,
        sectionCount: sectionCountByCourse.get(key) || 0,
        lessonCount: lessonCountByCourse.get(key) || 0,
        enrollmentCount: enrollmentCountByCourse.get(key) || 0,
      };
    });

    res.json(enriched);
  } catch {
    res.status(500).json({ message: "Failed to load courses" });
  }
};

const toggleCoursePublishModeration = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const course = await Course.findOne({
      _id: id,
      isDeleted: { $ne: true },
    }).populate("createdBy", "name email");

    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (typeof req.body?.isPublished === "boolean") {
      course.isPublished = req.body.isPublished;
    } else {
      course.isPublished = !course.isPublished;
    }

    await course.save();

    res.json({
      message: course.isPublished
        ? "Course published by admin"
        : "Course unpublished by admin",
      course,
    });
  } catch {
    res.status(500).json({ message: "Failed to update course publish status" });
  }
};

const deleteCourse = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const archived = await softDeleteCourse(id, req.user.id);
    if (!archived) {
      return res.status(404).json({ message: "Course not found" });
    }

    res.json({
      message: "Course archived safely. Historical records and certificates are preserved.",
    });
  } catch {
    res.status(500).json({ message: "Failed to delete course" });
  }
};

const getAdminStats = async (_req, res) => {
  try {
    const activeCourses = await Course.find({ isDeleted: { $ne: true } })
      .select("_id isPublished")
      .lean();
    const activeCourseIds = activeCourses.map((c) => c._id);

    const [
      totalUsers,
      totalStudents,
      totalTeachers,
      pendingTeacherRequests,
      archivedCourses,
      totalEnrollments,
      completedEnrollments,
      issuedCertificates,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: "student" }),
      User.countDocuments({ role: "teacher" }),
      User.countDocuments({ teacherRequestStatus: "requested" }),
      Course.countDocuments({ isDeleted: true }),
      Enrollment.countDocuments({ course: { $in: activeCourseIds } }),
      Enrollment.countDocuments({
        course: { $in: activeCourseIds },
        isCompleted: true,
      }),
      Certificate.countDocuments(),
    ]);

    const publishedCourses = activeCourses.filter((c) => c.isPublished).length;
    const draftCourses = activeCourses.length - publishedCourses;
    const completionRate =
      totalEnrollments > 0
        ? Math.round((completedEnrollments / totalEnrollments) * 100)
        : 0;

    res.json({
      totalUsers,
      totalStudents,
      totalTeachers,
      pendingTeacherRequests,
      totalCourses: activeCourses.length,
      publishedCourses,
      draftCourses,
      archivedCourses,
      totalEnrollments,
      completedEnrollments,
      completionRate,
      issuedCertificates,
    });
  } catch {
    res.status(500).json({ message: "Failed to load admin stats" });
  }
};

module.exports = {
  getAllUsers,
  updateUserRole,
  reviewTeacherRequest,
  toggleUserStatus,
  getAllCourses,
  toggleCoursePublishModeration,
  deleteCourse,
  getAdminStats,
};
