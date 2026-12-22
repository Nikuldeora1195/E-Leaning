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
  MAX_IMAGE_SIZE_BYTES,
  verifyUploadedFileSignature,
} = require("../utils/fileValidation");
const {
  PROTECTED_STORAGE_DIR,
  storeFile,
  deleteAsset,
  getAuthorizedMediaUrl,
  verifySignedLocalMediaToken,
  resolveSafeLocalPath,
  safeUnlink,
} = require("../services/storage.service");

const sanitizeAssetPayload = (raw, ownerUserId, existingAsset = null) => {
  if (!raw || typeof raw !== "object" || !raw.assetId) return null;
  if (!["local", "cloudinary"].includes(raw.provider)) return null;
  const assetId = String(raw.assetId).trim();
  if (!assetId || assetId.includes("..") || assetId.includes("\\")) return null;

  // Allow keeping the lesson's own already-persisted asset during edits.
  const matchesExisting =
    existingAsset &&
    existingAsset.assetId === assetId &&
    existingAsset.provider === raw.provider;

  if (!matchesExisting) {
    // Enforce per-teacher namespace isolation so one teacher cannot attach another teacher's upload.
    const ownerSegment = String(ownerUserId || "");
    if (!ownerSegment) return null;
    if (raw.provider === "local" && !assetId.startsWith(`lessons/${ownerSegment}/`)) {
      return null;
    }
    if (
      raw.provider === "cloudinary" &&
      !new RegExp(`(^|/)lessons/${ownerSegment}/`).test(assetId)
    ) {
      return null;
    }
  }

  return {
    provider: raw.provider,
    assetId,
    resourceType: ["image", "video", "raw"].includes(raw.resourceType)
      ? raw.resourceType
      : "raw",
    deliveryType:
      raw.deliveryType === "upload" ? "upload" : "authenticated",
    format: typeof raw.format === "string" ? raw.format.trim() : "",
    url: typeof raw.url === "string" ? raw.url.trim() : "",
    mimeType: typeof raw.mimeType === "string" ? raw.mimeType.trim() : "",
    bytes: Number.isFinite(Number(raw.bytes)) ? Number(raw.bytes) : 0,
    originalName:
      typeof raw.originalName === "string" ? raw.originalName.trim() : "",
  };
};

const presentLesson = (lesson, req) => {
  const obj = typeof lesson.toObject === "function" ? lesson.toObject() : lesson;
  const imageUrl = obj.imageAsset?.assetId
    ? getAuthorizedMediaUrl(obj.imageAsset, req)
    : obj.imageUrl || "";
  const videoUrl = obj.videoAsset?.assetId
    ? getAuthorizedMediaUrl(obj.videoAsset, req)
    : obj.videoUrl || "";
  return {
    ...obj,
    imageUrl,
    videoUrl,
    hasProtectedImage: Boolean(obj.imageAsset?.assetId),
    hasProtectedVideo: Boolean(obj.videoAsset?.assetId),
  };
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
    const {
      title,
      content,
      imageUrl,
      videoUrl,
      imageAsset,
      videoAsset,
      sectionId,
    } = req.body || {};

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

    const parsedImageAsset = sanitizeAssetPayload(imageAsset, req.user.id);
    const parsedVideoAsset = sanitizeAssetPayload(videoAsset, req.user.id);

    if (imageAsset && !parsedImageAsset) {
      return res.status(403).json({
        message: "Invalid or unauthorized image asset reference",
      });
    }
    if (videoAsset && !parsedVideoAsset) {
      return res.status(403).json({
        message: "Invalid or unauthorized video asset reference",
      });
    }

    const lesson = await Lesson.create({
      title: trimmedTitle,
      content: trimmedContent,
      imageUrl: parsedImageAsset
        ? ""
        : typeof imageUrl === "string"
        ? imageUrl.trim()
        : "",
      videoUrl: parsedVideoAsset
        ? ""
        : typeof videoUrl === "string"
        ? videoUrl.trim()
        : "",
      imageAsset: parsedImageAsset,
      videoAsset: parsedVideoAsset,
      section: sectionId,
      order: nextOrder,
    });

    await recalculateCourseEnrollments(section.course._id);

    res.status(201).json(presentLesson(lesson, req));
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
      lessons: lessons
        .filter(
          (lesson) => lesson.section.toString() === section._id.toString()
        )
        .map((lesson) => presentLesson(lesson, req)),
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

    const { title, content, imageUrl, videoUrl, imageAsset, videoAsset } =
      req.body || {};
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

    let previousImageAsset = null;
    let previousVideoAsset = null;

    if (imageAsset !== undefined) {
      previousImageAsset = lesson.imageAsset ? { ...lesson.imageAsset.toObject() } : null;
      const parsed = imageAsset
        ? sanitizeAssetPayload(imageAsset, req.user.id, previousImageAsset)
        : null;
      if (imageAsset && !parsed) {
        return res.status(403).json({
          message: "Invalid or unauthorized image asset reference",
        });
      }
      lesson.imageAsset = parsed;
      lesson.imageUrl = parsed ? "" : (typeof imageUrl === "string" ? imageUrl.trim() : "");
    } else if (imageUrl !== undefined) {
      lesson.imageUrl = typeof imageUrl === "string" ? imageUrl.trim() : "";
    }

    if (videoAsset !== undefined) {
      previousVideoAsset = lesson.videoAsset ? { ...lesson.videoAsset.toObject() } : null;
      const parsed = videoAsset
        ? sanitizeAssetPayload(videoAsset, req.user.id, previousVideoAsset)
        : null;
      if (videoAsset && !parsed) {
        return res.status(403).json({
          message: "Invalid or unauthorized video asset reference",
        });
      }
      lesson.videoAsset = parsed;
      lesson.videoUrl = parsed ? "" : (typeof videoUrl === "string" ? videoUrl.trim() : "");
    } else if (videoUrl !== undefined) {
      lesson.videoUrl = typeof videoUrl === "string" ? videoUrl.trim() : "";
    }

    await lesson.save();

    // Only delete replaced assets after the DB update succeeds.
    if (
      previousImageAsset &&
      previousImageAsset.assetId &&
      previousImageAsset.assetId !== lesson.imageAsset?.assetId
    ) {
      await deleteAsset(previousImageAsset);
    }
    if (
      previousVideoAsset &&
      previousVideoAsset.assetId &&
      previousVideoAsset.assetId !== lesson.videoAsset?.assetId
    ) {
      await deleteAsset(previousVideoAsset);
    }

    res.json(presentLesson(lesson, req));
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

    // Store lesson media scoped per teacher ID so cross-teacher asset reuse is impossible.
    const asset = await storeFile({
      file: req.file,
      folder: `lessons/${req.user.id}`,
      visibility: "protected",
      req,
    });

    const previewUrl = getAuthorizedMediaUrl(asset, req);

    res.status(201).json({
      message: "File uploaded successfully",
      url: previewUrl,
      asset,
      fileType: detected || req.file.mimetype,
    });
  } catch {
    if (req.file?.path) {
      safeUnlink(req.file.path);
    }
    res.status(500).json({ message: "Failed to upload file" });
  }
};

const streamSignedMedia = (req, res) => {
  const assetId = typeof req.query.asset === "string" ? req.query.asset : "";
  const exp = req.query.exp;
  const sig = typeof req.query.sig === "string" ? req.query.sig : "";

  if (!verifySignedLocalMediaToken({ assetId, exp, sig })) {
    return res.status(403).json({ message: "Media link is invalid or expired" });
  }

  const filePath = resolveSafeLocalPath(PROTECTED_STORAGE_DIR, assetId);
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ message: "Media file not found" });
  }

  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, max-age=60");
  return res.sendFile(filePath);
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

const refreshLessonMediaUrls = async (req, res) => {
  try {
    const { lessonId } = req.params;
    if (!isValidObjectId(lessonId)) {
      return res.status(400).json({ message: "Invalid lesson ID" });
    }

    const lesson = await Lesson.findById(lessonId).populate({
      path: "section",
      populate: { path: "course", select: "createdBy isPublished isDeleted" },
    });

    if (
      !lesson ||
      !lesson.section ||
      !lesson.section.course ||
      lesson.section.course.isDeleted
    ) {
      return res.status(404).json({ message: "Lesson not found" });
    }

    const course = lesson.section.course;
    if (req.user.role === "teacher") {
      if (course.createdBy.toString() !== req.user.id) {
        return res.status(403).json({ message: "Not allowed to access this lesson media" });
      }
    } else if (req.user.role === "student") {
      if (!course.isPublished) {
        return res.status(404).json({ message: "Lesson not found" });
      }
      const enrollment = await Enrollment.findOne({
        student: req.user.id,
        course: course._id,
      })
        .select("_id")
        .lean();
      if (!enrollment) {
        return res.status(403).json({ message: "Enroll in this course to access media" });
      }
    } else if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const presented = presentLesson(lesson, req);
    res.json({
      lessonId: lesson._id,
      imageUrl: presented.imageUrl,
      videoUrl: presented.videoUrl,
    });
  } catch {
    res.status(500).json({ message: "Failed to refresh media URLs" });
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
  streamSignedMedia,
  refreshLessonMediaUrls,
};
