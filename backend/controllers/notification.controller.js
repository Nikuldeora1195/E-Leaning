const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const Notification = require("../models/Notification");
const {
  escapeRegex,
  parsePagination,
  buildPaginationMeta,
} = require("../utils/pagination");
const { isValidObjectId } = require("../utils/validation");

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
      })
        .select("createdBy")
        .lean();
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

const getNotifications = async (req, res, next) => {
  try {
    // Exclude announcements attached to archived/soft-deleted courses cleanly in MongoDB.
    const activeCourseIds = (
      await Course.find({ isDeleted: { $ne: true } }).select("_id").lean()
    ).map((c) => c._id);

    const conditions = [];

    if (req.user.role === "student") {
      const enrolledCourseIds = (
        await Enrollment.find({
          student: req.user.id,
          course: { $in: activeCourseIds },
        })
          .select("course")
          .lean()
      ).map((item) => item.course);

      conditions.push({
        $or: [
          { course: { $exists: false } },
          { course: null },
          { course: { $in: enrolledCourseIds } },
        ],
      });
    } else if (req.user.role === "teacher") {
      const ownedCourseIds = (
        await Course.find({
          createdBy: req.user.id,
          isDeleted: { $ne: true },
        })
          .select("_id")
          .lean()
      ).map((item) => item._id);

      conditions.push({
        $or: [
          { course: { $exists: false } },
          { course: null },
          { createdBy: req.user.id, course: { $in: activeCourseIds } },
          { createdBy: req.user.id, course: null },
          { course: { $in: ownedCourseIds } },
        ],
      });
    } else if (req.user.role === "admin") {
      conditions.push({
        $or: [
          { course: { $exists: false } },
          { course: null },
          { course: { $in: activeCourseIds } },
        ],
      });
    } else {
      return res.status(403).json({ message: "Access denied" });
    }

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const baseFilter = conditions.length > 0 ? { $and: conditions } : {};
    const filteredConditions = [...conditions];

    if (req.query.filter === "recent") {
      filteredConditions.push({ createdAt: { $gte: sevenDaysAgo } });
    } else if (req.query.filter === "older") {
      filteredConditions.push({ createdAt: { $lt: sevenDaysAgo } });
    }

    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";
    if (search) {
      const escaped = escapeRegex(search);
      filteredConditions.push({
        $or: [
          { title: { $regex: escaped, $options: "i" } },
          { message: { $regex: escaped, $options: "i" } },
        ],
      });
    }

    const finalFilter =
      filteredConditions.length > 0 ? { $and: filteredConditions } : {};

    const pagination = parsePagination(req.query, {
      defaultLimit: 10,
      maxLimit: 50,
    });

    let findQuery = Notification.find(finalFilter)
      .populate("createdBy", "name role")
      .populate("course", "title")
      .sort({ createdAt: -1, _id: -1 })
      .lean();

    if (pagination.enabled) {
      findQuery = findQuery.skip(pagination.skip).limit(pagination.limit);
    }

    if (!pagination.enabled) {
      const notifications = await findQuery;
      return res.json(notifications);
    }

    const [notifications, total, overallTotal, recentCount, latestDoc] =
      await Promise.all([
        findQuery,
        Notification.countDocuments(finalFilter),
        Notification.countDocuments(baseFilter),
        Notification.countDocuments({
          ...baseFilter,
          createdAt: { $gte: sevenDaysAgo },
        }),
        Notification.findOne(baseFilter)
          .sort({ createdAt: -1 })
          .select("createdAt")
          .lean(),
      ]);

    res.json({
      data: notifications,
      summary: {
        total: overallTotal,
        recentCount,
        latestAt: latestDoc?.createdAt || null,
      },
      pagination: buildPaginationMeta({ ...pagination, total }),
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createNotification,
  getNotifications,
};
