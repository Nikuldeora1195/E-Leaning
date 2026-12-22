const fs = require("fs");
const Course = require("../models/Course");
const Section = require("../models/Section");
const Lesson = require("../models/Lesson");
const Enrollment = require("../models/Enrollment");
const {
  recalculateCourseEnrollments,
} = require("../services/enrollment.service");
const { isValidObjectId } = require("../utils/validation");
const {
  ALLOWED_IMAGE_TYPES,
  verifyUploadedFileSignature,
} = require("../utils/fileValidation");

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;

const safeUnlink = (filePath) => {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Best-effort cleanup
  }
};

/**
 * @desc Create a new section inside a course
 * @route POST /api/content/sections
 * @access Teacher (owner)
 */
const createSection = async (req, res) => {
  try {
    const { title, courseId } = req.body || {};

    const trimmedTitle = typeof title === "string" ? title.trim() : "";
    if (!trimmedTitle || !isValidObjectId(courseId)) {
      return res.status(400).json({
        message: "Valid title and courseId are required",
      });
    }

    const course = await Course.findOne({ _id: courseId, isDeleted: { $ne: true } });
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (course.createdBy.toString() !== req.user.id) {
      return res.status(403).json({
        message: "Not allowed to modify this course",
      });
    }

    const lastSection = await Section.findOne({ course: courseId })
      .sort({ order: -1, createdAt: -1 })
      .select("order")
      .lean();
    const nextOrder = lastSection ? (lastSection.order ?? 0) + 1 : 0;

    const section = await Section.create({
      title: trimmedTitle,
      course: courseId,
      order: nextOrder,
    });

    res.status(201).json(section);
  } catch {
    res.status(500).json({ message: "Failed to create section" });
  }
};

/**
 * @desc Create lesson inside a section
 * @route POST /api/content/lessons
 * @access Teacher (owner)
 */
const createLesson = async (req, res) => {
  try {
    const { title, content, imageUrl, videoUrl, sectionId } = req.body || {};

    const trimmedTitle = typeof title === "string" ? title.trim() : "";
    const trimmedContent = typeof content === "string" ? content.trim() : "";

    if (!trimmedTitle || !trimmedContent || !isValidObjectId(sectionId)) {
      return res.status(400).json({
        message: "Valid title, content and sectionId are required",
      });
    }

    const section = await Section.findById(sectionId).populate("course");
    if (!section || !section.course || section.course.isDeleted) {
      return res.status(404).json({ message: "Section or parent course not found" });
    }

    if (section.course.createdBy.toString() !== req.user.id) {
      return res.status(403).json({
        message: "Not allowed to modify this course",
      });
    }

    const lastLesson = await Lesson.findOne({ section: sectionId })
      .sort({ order: -1, createdAt: -1 })
      .select("order")
      .lean();
    const nextOrder = lastLesson ? (lastLesson.order ?? 0) + 1 : 0;

    const lesson = await Lesson.create({
      title: trimmedTitle,
      content: trimmedContent,
      imageUrl: typeof imageUrl === "string" ? imageUrl.trim() : "",
      videoUrl: typeof videoUrl === "string" ? videoUrl.trim() : "",
      section: sectionId,
      order: nextOrder,
    });

    await recalculateCourseEnrollments(section.course._id);

    res.status(201).json(lesson);
  } catch {
    res.status(500).json({ message: "Failed to create lesson" });
  }
};

/**
 * @desc Get full course content (sections + lessons)
 * @route GET /api/content/course/:courseId
 * @access Enrolled Student, Owner Teacher, Admin (read-only)
 */
const getCourseContent = async (req, res) => {
  try {
    const { courseId } = req.params;

    if (!isValidObjectId(courseId)) {
      return res.status(400).json({
        message: "Invalid or missing courseId",
      });
    }

    const course = await Course.findOne({
      _id: courseId,
      isDeleted: { $ne: true },
    }).select("createdBy isPublished");
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (req.user.role === "teacher") {
      if (course.createdBy.toString() !== req.user.id) {
        return res.status(403).json({
          message: "Not allowed to view this course content",
        });
      }
    } else if (req.user.role === "student") {
      if (!course.isPublished) {
        return res.status(404).json({ message: "Course not found" });
      }

      const enrollment = await Enrollment.findOne({
        student: req.user.id,
        course: courseId,
      }).select("_id");

      if (!enrollment) {
        return res.status(403).json({
          message: "Enroll in this course to access lessons",
        });
      }
    } else if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const sections = await Section.find({ course: courseId })
      .sort({ order: 1, createdAt: 1 })
      .lean();

    const sectionIds = sections.map((s) => s._id);

    const lessons = await Lesson.find({
      section: { $in: sectionIds },
    })
      .sort({ order: 1, createdAt: 1 })
      .lean();

    const structured = sections.map((section) => ({
      ...section,
      lessons: lessons.filter(
        (lesson) => lesson.section.toString() === section._id.toString()
      ),
    }));

    res.json(structured);
  } catch {
    res.status(500).json({ message: "Failed to load course content" });
  }
};

const updateSection = async (req, res) => {
  try {
    const { sectionId } = req.params;
    if (!isValidObjectId(sectionId)) {
      return res.status(400).json({ message: "Invalid section ID" });
    }

    const { title } = req.body || {};
    const section = await Section.findById(sectionId).populate("course");

    if (!section || !section.course) {
      return res.status(404).json({ message: "Section or parent course not found" });
    }

    if (section.course.createdBy.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ message: "Not allowed to modify this course" });
    }

    if (title !== undefined) {
      const trimmedTitle = typeof title === "string" ? title.trim() : "";
      if (!trimmedTitle) {
        return res.status(400).json({ message: "Section title cannot be empty" });
      }
      section.title = trimmedTitle;
    }

    await section.save();

    res.json(section);
  } catch {
    res.status(500).json({ message: "Failed to update section" });
  }
};

const deleteSection = async (req, res) => {
  try {
    const { sectionId } = req.params;
    if (!isValidObjectId(sectionId)) {
      return res.status(400).json({ message: "Invalid section ID" });
    }

    const section = await Section.findById(sectionId).populate("course");

    if (!section || !section.course) {
      return res.status(404).json({ message: "Section or parent course not found" });
    }

    if (section.course.createdBy.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ message: "Not allowed to modify this course" });
    }

    const courseId = section.course._id;
    const lessons = await Lesson.find({ section: section._id }).select("_id");
    const lessonIds = lessons.map((lesson) => lesson._id);

    await Enrollment.updateMany(
      { course: courseId },
      { $pull: { completedLessons: { $in: lessonIds } } }
    );

    await Lesson.deleteMany({ section: section._id });
    await section.deleteOne();
    await recalculateCourseEnrollments(courseId);

    res.json({ message: "Section deleted successfully" });
  } catch {
    res.status(500).json({ message: "Failed to delete section" });
  }
};

const updateLesson = async (req, res) => {
  try {
    const { lessonId } = req.params;
    if (!isValidObjectId(lessonId)) {
      return res.status(400).json({ message: "Invalid lesson ID" });
    }

    const { title, content, imageUrl, videoUrl } = req.body || {};
    const lesson = await Lesson.findById(lessonId).populate({
      path: "section",
      populate: { path: "course" },
    });

    if (!lesson || !lesson.section || !lesson.section.course || lesson.section.course.isDeleted) {
      return res.status(404).json({ message: "Lesson or parent course not found" });
    }

    if (lesson.section.course.createdBy.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ message: "Not allowed to modify this course" });
    }

    if (title !== undefined) {
      const trimmedTitle = typeof title === "string" ? title.trim() : "";
      if (!trimmedTitle) {
        return res.status(400).json({ message: "Lesson title cannot be empty" });
      }
      lesson.title = trimmedTitle;
    }

    if (content !== undefined) {
      const trimmedContent = typeof content === "string" ? content.trim() : "";
      if (!trimmedContent) {
        return res.status(400).json({ message: "Lesson content cannot be empty" });
      }
      lesson.content = trimmedContent;
    }

    if (imageUrl !== undefined) {
      lesson.imageUrl = typeof imageUrl === "string" ? imageUrl.trim() : "";
    }

    if (videoUrl !== undefined) {
      lesson.videoUrl = typeof videoUrl === "string" ? videoUrl.trim() : "";
    }

    await lesson.save();

    res.json(lesson);
  } catch {
    res.status(500).json({ message: "Failed to update lesson" });
  }
};

const deleteLesson = async (req, res) => {
  try {
    const { lessonId } = req.params;
    if (!isValidObjectId(lessonId)) {
      return res.status(400).json({ message: "Invalid lesson ID" });
    }

    const lesson = await Lesson.findById(lessonId).populate({
      path: "section",
      populate: { path: "course" },
    });

    if (!lesson || !lesson.section || !lesson.section.course || lesson.section.course.isDeleted) {
      return res.status(404).json({ message: "Lesson or parent course not found" });
    }

    if (lesson.section.course.createdBy.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ message: "Not allowed to modify this course" });
    }

    const courseId = lesson.section.course._id;

    await Enrollment.updateMany(
      { course: courseId },
      { $pull: { completedLessons: lesson._id } }
    );

    await lesson.deleteOne();
    await recalculateCourseEnrollments(courseId);

    res.json({ message: "Lesson deleted successfully" });
  } catch {
    res.status(500).json({ message: "Failed to delete lesson" });
  }
};

const uploadMedia = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    if (
      ALLOWED_IMAGE_TYPES.has(req.file.mimetype) &&
      req.file.size > MAX_IMAGE_SIZE_BYTES
    ) {
      safeUnlink(req.file.path);
      return res
        .status(400)
        .json({ message: "Image files must be 10 MB or smaller" });
    }

    const { valid, detected } = verifyUploadedFileSignature(
      req.file.path,
      req.file.mimetype
    );

    if (!valid) {
      safeUnlink(req.file.path);
      return res.status(400).json({
        message: "Uploaded file content does not match an allowed media format",
      });
    }

    const publicBaseUrl = (process.env.PUBLIC_BASE_URL || "").replace(
      /\/+$/,
      ""
    );
    const origin =
      publicBaseUrl || `${req.protocol}://${req.get("host")}`;
    const fileUrl = `${origin}/uploads/${req.file.filename}`;

    res.status(201).json({
      message: "File uploaded successfully",
      url: fileUrl,
      fileType: detected || req.file.mimetype,
    });
  } catch {
    if (req.file?.path) {
      safeUnlink(req.file.path);
    }
    res.status(500).json({ message: "Failed to upload file" });
  }
};

const reorderSections = async (req, res) => {
  try {
    const { courseId, sectionIds } = req.body || {};

    if (!isValidObjectId(courseId) || !Array.isArray(sectionIds) || sectionIds.length === 0) {
      return res.status(400).json({ message: "Valid courseId and sectionIds array are required" });
    }

    if (sectionIds.some((id) => !isValidObjectId(id))) {
      return res.status(400).json({ message: "Invalid section ID in order list" });
    }

    const course = await Course.findOne({ _id: courseId, isDeleted: { $ne: true } })
      .select("createdBy")
      .lean();
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (course.createdBy.toString() !== req.user.id) {
      return res.status(403).json({ message: "Not allowed to modify this course" });
    }

    const existing = await Section.find({ course: courseId }).select("_id").lean();
    const existingSet = new Set(existing.map((s) => s._id.toString()));
    const uniqueIds = new Set(sectionIds.map(String));

    if (uniqueIds.size !== existingSet.size || [...uniqueIds].some((id) => !existingSet.has(id))) {
      return res.status(400).json({ message: "Order list must match all sections in this course" });
    }

    await Section.bulkWrite(
      sectionIds.map((id, index) => ({
        updateOne: {
          filter: { _id: id, course: courseId },
          update: { $set: { order: index } },
        },
      }))
    );

    res.json({ message: "Sections reordered successfully" });
  } catch {
    res.status(500).json({ message: "Failed to reorder sections" });
  }
};

const reorderLessons = async (req, res) => {
  try {
    const { sectionId, lessonIds } = req.body || {};

    if (!isValidObjectId(sectionId) || !Array.isArray(lessonIds) || lessonIds.length === 0) {
      return res.status(400).json({ message: "Valid sectionId and lessonIds array are required" });
    }

    if (lessonIds.some((id) => !isValidObjectId(id))) {
      return res.status(400).json({ message: "Invalid lesson ID in order list" });
    }

    const section = await Section.findById(sectionId).populate("course", "createdBy isDeleted");
    if (!section || !section.course || section.course.isDeleted) {
      return res.status(404).json({ message: "Section or parent course not found" });
    }

    if (section.course.createdBy.toString() !== req.user.id) {
      return res.status(403).json({ message: "Not allowed to modify this course" });
    }

    const existing = await Lesson.find({ section: sectionId }).select("_id").lean();
    const existingSet = new Set(existing.map((l) => l._id.toString()));
    const uniqueIds = new Set(lessonIds.map(String));

    if (uniqueIds.size !== existingSet.size || [...uniqueIds].some((id) => !existingSet.has(id))) {
      return res.status(400).json({ message: "Order list must match all lessons in this section" });
    }

    await Lesson.bulkWrite(
      lessonIds.map((id, index) => ({
        updateOne: {
          filter: { _id: id, section: sectionId },
          update: { $set: { order: index } },
        },
      }))
    );

    res.json({ message: "Lessons reordered successfully" });
  } catch {
    res.status(500).json({ message: "Failed to reorder lessons" });
  }
};

module.exports = {
  createSection,
  createLesson,
  getCourseContent,
  updateSection,
  deleteSection,
  updateLesson,
  deleteLesson,
  reorderSections,
  reorderLessons,
  uploadMedia,
};
