const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const Notification = require("../models/Notification");
const { isValidObjectId } = require("../utils/validation");

// Create announcement (Teacher owner for course announcements, or Admin)
const createNotification = async (req, res) => {
  try {
    const { title, message, course } = req.body || {};

    const trimmedTitle = typeof title === "string" ? title.trim() : "";
    const trimmedMessage = typeof message === "string" ? message.trim() : "";

    if (!trimmedTitle || !trimmedMessage) {
      return res.status(400).json({
        message: "Title and message are required",
      });
    }

    if (trimmedTitle.length > 100 || trimmedMessage.length > 1000) {
      return res.status(400).json({
        message: "Title must be <= 100 chars and message <= 1000 chars",
      });
    }

    let courseRef = undefined;
    if (course !== undefined && course !== null && course !== "") {
      if (!isValidObjectId(course)) {
        return res.status(400).json({ message: "Invalid course ID" });
      }

      const targetCourse = await Course.findOne({
        _id: course,
        isDeleted: { $ne: true },
      }).select("createdBy");
      if (!targetCourse) {
        return res.status(404).json({ message: "Course not found" });
      }

      if (
        req.user.role === "teacher" &&
        targetCourse.createdBy.toString() !== req.user.id
      ) {
        return res.status(403).json({
          message: "Not allowed to post announcements for this course",
        });
      }

      courseRef = targetCourse._id;
    }

    const notification = await Notification.create({
      title: trimmedTitle,
      message: trimmedMessage,
      course: courseRef,
      createdBy: req.user.id,
    });

    res.status(201).json({
      message: "Announcement created",
      notification,
    });
  } catch {
    res.status(500).json({ message: "Failed to create announcement" });
  }
};

// Get notifications scoped to the caller's role and enrollments/ownership
const getNotifications = async (req, res) => {
  try {
    let filter = {};

    if (req.user.role === "student") {
      const enrollments = await Enrollment.find({
        student: req.user.id,
      }).select("course");
      const enrolledCourseIds = enrollments.map((item) => item.course);

      filter = {
        $or: [
          { course: { $exists: false } },
          { course: null },
          { course: { $in: enrolledCourseIds } },
        ],
      };
    } else if (req.user.role === "teacher") {
      const ownedCourses = await Course.find({
        createdBy: req.user.id,
      }).select("_id");
      const ownedCourseIds = ownedCourses.map((item) => item._id);

      filter = {
        $or: [
          { course: { $exists: false } },
          { course: null },
          { createdBy: req.user.id },
          { course: { $in: ownedCourseIds } },
        ],
      };
    } else if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const notifications = await Notification.find(filter)
      .populate("createdBy", "name role")
      .populate("course", "title isDeleted")
      .sort({ createdAt: -1 });

    res.json(notifications.filter((n) => !n.course || !n.course.isDeleted));
  } catch {
    res.status(500).json({ message: "Failed to load announcements" });
  }
};

module.exports = {
  createNotification,
  getNotifications,
};
