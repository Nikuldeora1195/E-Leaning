const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const { softDeleteCourse } = require("../services/courseDeletion.service");
const {
  getTeacherAnalyticsData,
  getTeacherStudentsData,
} = require("../services/analytics.service");
const { storeFile, deleteAsset } = require("../services/storage.service");
const {
  ALLOWED_IMAGE_TYPES,
  MAX_THUMBNAIL_SIZE_BYTES,
  verifyUploadedFileSignature,
} = require("../utils/fileValidation");
const { safeUnlink } = require("../middleware/upload.middleware");
const {
  COURSE_CATEGORIES,
  isValidCategory,
  getCategoryLabel,
} = require("../constants/categories");
const {
  escapeRegex,
  parsePagination,
  buildPaginationMeta,
  parseSort,
} = require("../utils/pagination");
const { isValidObjectId } = require("../utils/validation");

const formatCourseResponse = (course) => {
  const obj = typeof course.toObject === "function" ? course.toObject() : course;
  const category = obj.category || "other";
  const thumbnailUrl = obj.thumbnail?.url || "";
  const safeObj = { ...obj };
  delete safeObj.thumbnail;
  return {
    ...safeObj,
    category,
    categoryLabel: getCategoryLabel(category),
    thumbnailUrl,
  };
};

const getCategories = (_req, res) => {
  res.json(COURSE_CATEGORIES);
};

const createCourse = async (req, res) => {
  try {
    const { title, description, category } = req.body || {};

    const trimmedTitle = typeof title === "string" ? title.trim() : "";
    const trimmedDescription =
      typeof description === "string" ? description.trim() : "";

    if (!trimmedTitle || !trimmedDescription) {
      return res.status(400).json({
        message: "Title and description are required",
      });
    }

    let resolvedCategory = "other";
    if (category !== undefined && category !== "") {
      if (!isValidCategory(category)) {
        return res.status(400).json({
          message: "Invalid course category",
        });
      }
      resolvedCategory = category.trim().toLowerCase();
    }

    const course = await Course.create({
      title: trimmedTitle,
      description: trimmedDescription,
      category: resolvedCategory,
      createdBy: req.user.id,
    });

    res.status(201).json({
      message: "Course created successfully",
      course: formatCourseResponse(course),
    });
  } catch {
    res.status(500).json({ message: "Failed to create course" });
  }
};

const getCourses = async (req, res, next) => {
  try {
    const { search, category } = req.query;

    const filter = { isPublished: true, isDeleted: { $ne: true } };

    if (typeof category === "string" && category.trim() && category !== "all") {
      if (!isValidCategory(category)) {
        return res.status(400).json({ message: "Invalid category filter" });
      }
      filter.category = category.trim().toLowerCase();
    }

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
      return res.json(courses.map(formatCourseResponse));
    }

    const [courses, total] = await Promise.all([
      query,
      Course.countDocuments(filter),
    ]);

    res.json({
      data: courses.map(formatCourseResponse),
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

    res.json(courses.map(formatCourseResponse));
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

    const { title, description, category } = req.body || {};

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

    if (category !== undefined) {
      if (!isValidCategory(category)) {
        return res.status(400).json({ message: "Invalid course category" });
      }
      course.category = category.trim().toLowerCase();
    }

    await course.save();

    res.json({
      message: "Course updated successfully",
      course: formatCourseResponse(course),
    });
  } catch {
    res.status(500).json({ message: "Failed to update course" });
  }
};

const uploadCourseThumbnail = async (req, res) => {
  let uploadedAsset = null;

  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      if (req.file?.path) safeUnlink(req.file.path);
      return res.status(400).json({ message: "Invalid course ID" });
    }

    if (!req.file) {
      return res.status(400).json({ message: "Thumbnail image is required" });
    }

    if (
      !ALLOWED_IMAGE_TYPES.has(req.file.mimetype) ||
      req.file.size > MAX_THUMBNAIL_SIZE_BYTES
    ) {
      safeUnlink(req.file.path);
      return res.status(400).json({
        message: "Thumbnails must be JPG, PNG, GIF, or WebP images up to 5 MB",
      });
    }

    const { valid } = verifyUploadedFileSignature(
      req.file.path,
      req.file.mimetype
    );
    if (!valid) {
      safeUnlink(req.file.path);
      return res.status(400).json({
        message: "Uploaded file content does not match an allowed image format",
      });
    }

    const course = await Course.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!course) {
      safeUnlink(req.file.path);
      return res.status(404).json({ message: "Course not found" });
    }

    if (course.createdBy.toString() !== req.user.id) {
      safeUnlink(req.file.path);
      return res
        .status(403)
        .json({ message: "Not allowed to edit this course" });
    }

    const previousThumbnail = course.thumbnail
      ? { ...course.thumbnail.toObject() }
      : null;

    uploadedAsset = await storeFile({
      file: req.file,
      folder: "thumbnails",
      visibility: "public",
      req,
    });

    course.thumbnail = uploadedAsset;
    await course.save();

    // Delete old asset only AFTER successful DB save.
    if (previousThumbnail && previousThumbnail.assetId) {
      await deleteAsset(previousThumbnail);
    }

    res.status(200).json({
      message: "Thumbnail uploaded successfully",
      thumbnailUrl: uploadedAsset.url,
      course: formatCourseResponse(course),
    });
  } catch {
    if (req.file?.path) safeUnlink(req.file.path);
    if (uploadedAsset) {
      await deleteAsset(uploadedAsset);
    }
    res.status(500).json({ message: "Failed to upload course thumbnail" });
  }
};

const removeCourseThumbnail = async (req, res) => {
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
        .json({ message: "Not allowed to edit this course" });
    }

    const previousThumbnail = course.thumbnail
      ? { ...course.thumbnail.toObject() }
      : null;

    course.thumbnail = null;
    await course.save();

    if (previousThumbnail && previousThumbnail.assetId) {
      await deleteAsset(previousThumbnail);
    }

    res.json({
      message: "Thumbnail removed successfully",
      course: formatCourseResponse(course),
    });
  } catch {
    res.status(500).json({ message: "Failed to remove thumbnail" });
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
        "Course archived safely. Existing enrollments, submissions, and issued certificates are preserved.",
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

    res.json(formatCourseResponse(course));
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
  getCategories,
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
  uploadCourseThumbnail,
  removeCourseThumbnail,
};
