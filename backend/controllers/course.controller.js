const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const { softDeleteCourse } = require("../services/courseDeletion.service");
const {
  getTeacherAnalyticsData,
  getTeacherStudentsData,
} = require("../services/analytics.service");
const {
  escapeRegex,
  parsePagination,
  buildPaginationMeta,
  parseSort,
} = require("../utils/pagination");
const { isValidObjectId } = require("../utils/validation");

const createCourse = async (req, res) => {
  try {
    const { title, description } = req.body || {};

    const trimmedTitle = typeof title === "string" ? title.trim() : "";
    const trimmedDescription =
      typeof description === "string" ? description.trim() : "";

    if (!trimmedTitle || !trimmedDescription) {
      return res.status(400).json({
        message: "Title and description are required",
      });
    }

    const course = await Course.create({
      title: trimmedTitle,
      description: trimmedDescription,
      createdBy: req.user.id,
    });

    res.status(201).json({
      message: "Course created successfully",
      course,
    });
  } catch {
    res.status(500).json({ message: "Failed to create course" });
  }
};

const getCourses = async (req, res, next) => {
  try {
    const { search } = req.query;

    const filter = { isPublished: true, isDeleted: { $ne: true } };

    if (typeof search === "string" && search.trim()) {
      const escaped = escapeRegex(search);
      filter.$or = [
        { title: { $regex: escaped, $options: "i" } },
        { description: { $regex: escaped, $options: "i" } },
      ];
    }

    const pagination = parsePagination(req.query, {
      defaultLimit: 9,
      maxLimit: 100,
    });
    const sort = parseSort(
      req.query.sort,
      {
        newest: { createdAt: -1, _id: -1 },
        oldest: { createdAt: 1, _id: 1 },
        title_asc: { title: 1, _id: 1 },
        title_desc: { title: -1, _id: -1 },
      },
      { createdAt: -1, _id: -1 }
    );

    let query = Course.find(filter)
      .populate("createdBy", "name email")
      .sort(sort)
      .lean();

    if (pagination.enabled) {
      query = query.skip(pagination.skip).limit(pagination.limit);
    }

    if (!pagination.enabled) {
      const courses = await query;
      return res.json(courses);
    }

    const [courses, total] = await Promise.all([
      query,
      Course.countDocuments(filter),
    ]);

    res.json({
      data: courses,
      pagination: buildPaginationMeta({ ...pagination, total }),
    });
  } catch (error) {
    next(error);
  }
};

const publishCourse = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const course = await Course.findOne({ _id: id, isDeleted: { $ne: true } });

    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (course.createdBy.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ message: "Not allowed to publish this course" });
    }

    course.isPublished = true;
    await course.save();

    res.json({ message: "Course published successfully", isPublished: true });
  } catch {
    res.status(500).json({ message: "Failed to publish course" });
  }
};

const getCourseStudents = async (req, res) => {
  try {
    const { courseId } = req.params;
    if (!isValidObjectId(courseId)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const course = await Course.findOne({
      _id: courseId,
      isDeleted: { $ne: true },
    })
      .select("_id createdBy")
      .lean();

    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (
      req.user.role !== "admin" &&
      course.createdBy.toString() !== req.user.id
    ) {
      return res
        .status(403)
        .json({ message: "Not allowed to view enrollments" });
    }

    const enrollments = await Enrollment.find({
      course: course._id,
    })
      .populate("student", "name email")
      .sort({ createdAt: -1 })
      .lean();

    res.json(enrollments);
  } catch {
    res.status(500).json({ message: "Failed to load course students" });
  }
};

const getTeacherStudents = async (req, res, next) => {
  try {
    const result = await getTeacherStudentsData(req.user.id, req.query);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const getMyCourses = async (req, res) => {
  try {
    const courses = await Course.find({
      createdBy: req.user.id,
      isDeleted: { $ne: true },
    })
      .sort({ createdAt: -1 })
      .lean();

    res.json(courses);
  } catch {
    res.status(500).json({
      message: "Failed to load courses",
    });
  }
};

const updateCourse = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const { title, description } = req.body || {};

    const course = await Course.findOne({ _id: id, isDeleted: { $ne: true } });

    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (course.createdBy.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ message: "Not allowed to edit this course" });
    }

    if (title !== undefined) {
      const trimmedTitle = typeof title === "string" ? title.trim() : "";
      if (!trimmedTitle) {
        return res.status(400).json({ message: "Title cannot be empty" });
      }
      course.title = trimmedTitle;
    }

    if (description !== undefined) {
      const trimmedDescription =
        typeof description === "string" ? description.trim() : "";
      if (!trimmedDescription) {
        return res.status(400).json({ message: "Description cannot be empty" });
      }
      course.description = trimmedDescription;
    }

    await course.save();

    res.json({
      message: "Course updated successfully",
      course,
    });
  } catch {
    res.status(500).json({ message: "Failed to update course" });
  }
};

const togglePublish = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const course = await Course.findOne({ _id: id, isDeleted: { $ne: true } });

    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (course.createdBy.toString() !== req.user.id) {
      return res.status(403).json({ message: "Not allowed" });
    }

    course.isPublished = !course.isPublished;
    await course.save();

    res.json({
      message: course.isPublished ? "Course published" : "Course unpublished",
      isPublished: course.isPublished,
    });
  } catch {
    res.status(500).json({ message: "Failed to update publish status" });
  }
};

const deleteCourse = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const course = await Course.findOne({ _id: id, isDeleted: { $ne: true } })
      .select("_id createdBy")
      .lean();
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (course.createdBy.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ message: "Not allowed to delete this course" });
    }

    await softDeleteCourse(id, req.user.id);

    res.json({
      message:
        "Course archived safely. Existing enrollments and issued certificates are preserved.",
    });
  } catch {
    res.status(500).json({ message: "Failed to delete course" });
  }
};

const getCourseById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const course = await Course.findOne({
      _id: id,
      isDeleted: { $ne: true },
    })
      .populate("createdBy", "name email")
      .lean();

    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    const isOwner =
      course.createdBy && course.createdBy._id.toString() === req.user.id;

    if (!course.isPublished && req.user.role !== "admin" && !isOwner) {
      return res.status(404).json({ message: "Course not found" });
    }

    res.json(course);
  } catch {
    res.status(500).json({ message: "Failed to load course" });
  }
};

const getTeacherAnalytics = async (req, res) => {
  try {
    const analytics = await getTeacherAnalyticsData(req.user.id);
    res.json(analytics);
  } catch {
    res.status(500).json({ message: "Failed to load analytics" });
  }
};

module.exports = {
  createCourse,
  getCourses,
  publishCourse,
  getCourseStudents,
  getTeacherStudents,
  getMyCourses,
  togglePublish,
  deleteCourse,
  getCourseById,
  getTeacherAnalytics,
  updateCourse,
};
