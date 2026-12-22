const mongoose = require("mongoose");
const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const Review = require("../models/Review");
const {
  parsePagination,
  buildPaginationMeta,
  parseSort,
} = require("../utils/pagination");
const { isValidObjectId } = require("../utils/validation");

const getCourseReviews = async (req, res, next) => {
  try {
    const { courseId } = req.params;

    if (!isValidObjectId(courseId)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const course = await Course.findOne({
      _id: courseId,
      isDeleted: { $ne: true },
    })
      .select("createdBy isPublished")
      .lean();
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    const isOwner = course.createdBy.toString() === req.user.id;
    if (!course.isPublished && req.user.role !== "admin" && !isOwner) {
      return res.status(404).json({ message: "Course not found" });
    }

    const filter = { course: new mongoose.Types.ObjectId(courseId) };
    if (req.query.rating !== undefined && req.query.rating !== "") {
      const r = Number(req.query.rating);
      if (!Number.isInteger(r) || r < 1 || r > 5) {
        return res
          .status(400)
          .json({ message: "Rating filter must be an integer between 1 and 5" });
      }
      filter.rating = r;
    }

    const pagination = parsePagination(req.query, {
      defaultLimit: 10,
      maxLimit: 50,
    });
    const sort = parseSort(
      req.query.sort,
      {
        newest: { createdAt: -1, _id: -1 },
        oldest: { createdAt: 1, _id: 1 },
        highest: { rating: -1, createdAt: -1 },
        lowest: { rating: 1, createdAt: -1 },
      },
      { createdAt: -1, _id: -1 }
    );

    let findQuery = Review.find(filter)
      .populate("student", "name")
      .sort(sort)
      .lean();
    if (pagination.enabled) {
      findQuery = findQuery.skip(pagination.skip).limit(pagination.limit);
    }

    const [reviews, filteredTotal, statsAgg] = await Promise.all([
      findQuery,
      Review.countDocuments(filter),
      Review.aggregate([
        { $match: { course: new mongoose.Types.ObjectId(courseId) } },
        {
          $group: {
            _id: null,
            totalReviews: { $sum: 1 },
            ratingSum: { $sum: "$rating" },
          },
        },
      ]),
    ]);

    const s = statsAgg[0] || { totalReviews: 0, ratingSum: 0 };
    const averageRating =
      s.totalReviews > 0
        ? Number((s.ratingSum / s.totalReviews).toFixed(1))
        : 0;

    res.json({
      reviews,
      totalReviews: s.totalReviews,
      averageRating,
      ...(pagination.enabled
        ? {
            pagination: buildPaginationMeta({
              ...pagination,
              total: filteredTotal,
            }),
          }
        : {}),
    });
  } catch (error) {
    next(error);
  }
};

const upsertCourseReview = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { rating, comment } = req.body || {};

    if (!isValidObjectId(courseId)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const course = await Course.findOne({
      _id: courseId,
      isDeleted: { $ne: true },
    })
      .select("isPublished")
      .lean();
    if (!course || !course.isPublished) {
      return res.status(404).json({ message: "Course not found" });
    }

    const enrollment = await Enrollment.findOne({
      course: courseId,
      student: req.user.id,
      isCompleted: true,
    })
      .select("_id")
      .lean();

    if (!enrollment) {
      return res.status(403).json({
        message: "Complete the course before leaving a review",
      });
    }

    const parsedRating = Number(rating);
    if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      return res
        .status(400)
        .json({ message: "Rating must be an integer between 1 and 5" });
    }

    const review = await Review.findOneAndUpdate(
      { course: courseId, student: req.user.id },
      {
        course: courseId,
        student: req.user.id,
        rating: parsedRating,
        comment: typeof comment === "string" ? comment.trim().slice(0, 500) : "",
      },
      {
        returnDocument: "after",
        upsert: true,
        setDefaultsOnInsert: true,
      }
    ).populate("student", "name");

    res.json({
      message: "Review saved successfully",
      review,
    });
  } catch {
    res.status(500).json({ message: "Failed to save review" });
  }
};

module.exports = {
  getCourseReviews,
  upsertCourseReview,
};
