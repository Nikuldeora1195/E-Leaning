const fs = require("fs");
const Course = require("../models/Course");
const Section = require("../models/Section");
const Lesson = require("../models/Lesson");
const Enrollment = require("../models/Enrollment");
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

const recalculateCourseEnrollments = async (courseId) => {
  const sections = await Section.find({ course: courseId }).select("_id");
  const sectionIds = sections.map((s) => s._id);
  const lessons = await Lesson.find({ section: { $in: sectionIds } }).select(
    "_id"
  );
  const validLessonIds = new Set(lessons.map((l) => l._id.toString()));
  const totalLessons = lessons.length;

  const enrollments = await Enrollment.find({ course: courseId });
  for (const enrollment of enrollments) {
    enrollment.completedLessons = enrollment.completedLessons.filter((id) =>
      validLessonIds.has(id.toString())
    );
    const completedCount = enrollment.completedLessons.length;
    const rawProgress =
      totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;
    enrollment.progress = Math.min(100, Math.max(0, rawProgress));
    enrollment.isCompleted = totalLessons > 0 && enrollment.progress >= 100;
    enrollment.completedAt = enrollment.isCompleted
      ? enrollment.completedAt || new Date()
      : null;
    await enrollment.save();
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

    const section = await Section.create({
      title: trimmedTitle,
      course: courseId,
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

    const lesson = await Lesson.create({
      title: trimmedTitle,
      content: trimmedContent,
      imageUrl: typeof imageUrl === "string" ? imageUrl.trim() : "",
      videoUrl: typeof videoUrl === "string" ? videoUrl.trim() : "",
      section: sectionId,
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
      .sort({ order: 1 })
      .lean();

    const sectionIds = sections.map((s) => s._id);

    const lessons = await Lesson.find({
      section: { $in: sectionIds },
    }).sort({ order: 1 });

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

module.exports = {
  createSection,
  createLesson,
  getCourseContent,
  updateSection,
  deleteSection,
  updateLesson,
  deleteLesson,
  uploadMedia,
};
