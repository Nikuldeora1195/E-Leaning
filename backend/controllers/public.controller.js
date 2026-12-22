const mongoose = require("mongoose");
const Course = require("../models/Course");
const Section = require("../models/Section");
const Lesson = require("../models/Lesson");
const Quiz = require("../models/Quiz");
const Review = require("../models/Review");
const Certificate = require("../models/Certificate");
const {
  escapeRegex,
  parsePagination,
  buildPaginationMeta,
  parseSort,
} = require("../utils/pagination");
const { isValidObjectId } = require("../utils/validation");
const {
  isValidCategory,
  getCategoryLabel,
} = require("../constants/categories");

// Public platform stats: strictly aggregated real counts, zero PII.
const getPublicStats = async (_req, res) => {
  try {
    const [courseAgg, certificatesIssued] = await Promise.all([
      Course.aggregate([
        { $match: { isPublished: true, isDeleted: { $ne: true } } },
        {
          $group: {
            _id: null,
            publishedCourses: { $sum: 1 },
            instructors: { $addToSet: "$createdBy" },
          },
        },
      ]),
      Certificate.countDocuments(),
    ]);

    const c = courseAgg[0] || { publishedCourses: 0, instructors: [] };

    res.json({
      publishedCourses: c.publishedCourses,
      activeInstructors: c.instructors.length,
      certificatesIssued,
    });
  } catch {
    res.status(500).json({ message: "Failed to load platform stats" });
  }
};

// Public course catalog: exposes ONLY explicit non-sensitive metadata.
const getPublicCourses = async (req, res, next) => {
  try {
    const filter = { isPublished: true, isDeleted: { $ne: true } };

    const category =
      typeof req.query.category === "string"
        ? req.query.category.trim().toLowerCase()
        : "";
    if (category && category !== "all") {
      if (!isValidCategory(category)) {
        return res.status(400).json({ message: "Invalid category filter" });
      }
      filter.category = category;
    }

    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";
    if (search) {
      const escaped = escapeRegex(search);
      filter.$or = [
        { title: { $regex: escaped, $options: "i" } },
        { description: { $regex: escaped, $options: "i" } },
      ];
    }

    const pagination = parsePagination(req.query, {
      defaultLimit: 9,
      maxLimit: 50,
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

    const limit = pagination.enabled ? pagination.limit : 9;
    const skip = pagination.enabled ? pagination.skip : 0;
    const page = pagination.enabled ? pagination.page : 1;

    const [courses, total] = await Promise.all([
      Course.find(filter)
        .select("title description category thumbnail.url createdBy createdAt")
        .populate("createdBy", "name")
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      Course.countDocuments(filter),
    ]);

    const courseIds = courses.map((c) => c._id);

    const [sections, reviewAgg] = courseIds.length
      ? await Promise.all([
          Section.find({ course: { $in: courseIds } })
            .select("_id course")
            .lean(),
          Review.aggregate([
            { $match: { course: { $in: courseIds } } },
            {
              $group: {
                _id: "$course",
                reviewCount: { $sum: 1 },
                ratingSum: { $sum: "$rating" },
              },
            },
          ]),
        ])
      : [[], []];

    const sectionIds = sections.map((s) => s._id);
    const lessonAgg = sectionIds.length
      ? await Lesson.aggregate([
          { $match: { section: { $in: sectionIds } } },
          { $group: { _id: "$section", count: { $sum: 1 } } },
        ])
      : [];

    const sectionCountMap = new Map();
    const sectionToCourse = new Map();
    for (const s of sections) {
      const key = s.course.toString();
      sectionCountMap.set(key, (sectionCountMap.get(key) || 0) + 1);
      sectionToCourse.set(s._id.toString(), key);
    }

    const lessonCountMap = new Map();
    for (const item of lessonAgg) {
      const key = sectionToCourse.get(item._id.toString());
      if (key) {
        lessonCountMap.set(key, (lessonCountMap.get(key) || 0) + item.count);
      }
    }

    const reviewMap = new Map(
      reviewAgg.map((r) => [
        r._id.toString(),
        {
          reviewCount: r.reviewCount,
          averageRating: Number((r.ratingSum / r.reviewCount).toFixed(1)),
        },
      ])
    );

    const data = courses.map((course) => {
      const key = course._id.toString();
      const reviewInfo = reviewMap.get(key) || {
        reviewCount: 0,
        averageRating: 0,
      };
      return {
        _id: course._id,
        title: course.title,
        description: course.description,
        category: course.category || "other",
        categoryLabel: getCategoryLabel(course.category || "other"),
        thumbnailUrl: course.thumbnail?.url || "",
        instructorName: course.createdBy?.name || "Instructor",
        sectionCount: sectionCountMap.get(key) || 0,
        lessonCount: lessonCountMap.get(key) || 0,
        reviewCount: reviewInfo.reviewCount,
        averageRating: reviewInfo.averageRating,
        createdAt: course.createdAt,
      };
    });

    res.json({
      data,
      pagination: buildPaginationMeta({ page, limit, total }),
    });
  } catch (error) {
    next(error);
  }
};

// Public course overview & syllabus titles ONLY (NO lesson content, NO media URLs, NO quiz data, NO emails/students).
const getPublicCourseById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const course = await Course.findOne({
      _id: id,
      isPublished: true,
      isDeleted: { $ne: true },
    })
      .select("title description category thumbnail.url createdBy createdAt updatedAt")
      .populate("createdBy", "name")
      .lean();

    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    const [sections, quizExists, reviews, reviewStatsAgg] = await Promise.all([
      Section.find({ course: course._id })
        .select("title order createdAt")
        .sort({ order: 1, createdAt: 1 })
        .lean(),
      Quiz.exists({ course: course._id }),
      Review.find({ course: course._id })
        .select("rating comment student createdAt")
        .populate("student", "name")
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      Review.aggregate([
        { $match: { course: new mongoose.Types.ObjectId(id) } },
        {
          $group: {
            _id: null,
            totalReviews: { $sum: 1 },
            ratingSum: { $sum: "$rating" },
          },
        },
      ]),
    ]);

    const sectionIds = sections.map((s) => s._id);
    const lessons = sectionIds.length
      ? await Lesson.find({ section: { $in: sectionIds } })
          .select("title section order createdAt")
          .sort({ order: 1, createdAt: 1 })
          .lean()
      : [];

    const curriculum = sections.map((section) => ({
      _id: section._id,
      title: section.title,
      order: section.order || 0,
      lessons: lessons
        .filter((lesson) => lesson.section.toString() === section._id.toString())
        .map((lesson) => ({
          _id: lesson._id,
          title: lesson.title,
          order: lesson.order || 0,
        })),
    }));

    const rStats = reviewStatsAgg[0] || { totalReviews: 0, ratingSum: 0 };

    res.json({
      _id: course._id,
      title: course.title,
      description: course.description,
      category: course.category || "other",
      categoryLabel: getCategoryLabel(course.category || "other"),
      thumbnailUrl: course.thumbnail?.url || "",
      instructorName: course.createdBy?.name || "Instructor",
      createdAt: course.createdAt,
      updatedAt: course.updatedAt,
      sectionCount: curriculum.length,
      lessonCount: lessons.length,
      hasQuiz: Boolean(quizExists),
      curriculum,
      totalReviews: rStats.totalReviews,
      averageRating:
        rStats.totalReviews > 0
          ? Number((rStats.ratingSum / rStats.totalReviews).toFixed(1))
          : 0,
      recentReviews: reviews.map((review) => ({
        _id: review._id,
        rating: review.rating,
        comment: review.comment,
        studentName: review.student?.name || "Student",
        createdAt: review.createdAt,
      })),
    });
  } catch {
    res.status(500).json({ message: "Failed to load course overview" });
  }
};

module.exports = {
  getPublicStats,
  getPublicCourses,
  getPublicCourseById,
};
