const mongoose = require("mongoose");
const User = require("../models/User");
const Course = require("../models/Course");
const Section = require("../models/Section");
const Lesson = require("../models/Lesson");
const Enrollment = require("../models/Enrollment");
const Review = require("../models/Review");
const Certificate = require("../models/Certificate");
const Assignment = require("../models/Assignment");
const Submission = require("../models/Submission");
const {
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
const AppError = require("../utils/appError");

const getTeacherAnalyticsData = async (teacherId) => {
  const teacherObjectId = new mongoose.Types.ObjectId(teacherId);

  const courses = await Course.find({
    createdBy: teacherObjectId,
    isDeleted: { $ne: true },
  })
    .select("_id title isPublished")
    .lean();

  const courseIds = courses.map((c) => c._id);
  const totalCourses = courses.length;
  const publishedCourses = courses.filter((c) => c.isPublished).length;

  if (courseIds.length === 0) {
    return {
      totalCourses: 0,
      publishedCourses: 0,
      draftCourses: 0,
      totalStudents: 0,
      completedEnrollments: 0,
      averageProgress: 0,
      averageRating: 0,
      topCourses: [],
    };
  }

  const [enrollmentAgg, reviewAgg] = await Promise.all([
    Enrollment.aggregate([
      { $match: { course: { $in: courseIds } } },
      {
        $group: {
          _id: "$course",
          enrollments: { $sum: 1 },
          completedEnrollments: {
            $sum: { $cond: ["$isCompleted", 1, 0] },
          },
          totalProgress: { $sum: { $ifNull: ["$progress", 0] } },
        },
      },
    ]),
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
  ]);

  const enrollMap = new Map(enrollmentAgg.map((e) => [e._id.toString(), e]));
  const reviewMap = new Map(reviewAgg.map((r) => [r._id.toString(), r]));

  let totalStudents = 0;
  let completedEnrollments = 0;
  let progressSum = 0;
  let totalReviews = 0;
  let ratingSum = 0;

  for (const e of enrollmentAgg) {
    totalStudents += e.enrollments;
    completedEnrollments += e.completedEnrollments;
    progressSum += e.totalProgress;
  }
  for (const r of reviewAgg) {
    totalReviews += r.reviewCount;
    ratingSum += r.ratingSum;
  }

  const topCourses = courses
    .map((course) => {
      const key = course._id.toString();
      const e = enrollMap.get(key);
      const r = reviewMap.get(key);
      return {
        _id: course._id,
        title: course.title,
        isPublished: course.isPublished,
        enrollments: e ? e.enrollments : 0,
        averageProgress:
          e && e.enrollments > 0
            ? Math.round(e.totalProgress / e.enrollments)
            : 0,
        averageRating:
          r && r.reviewCount > 0
            ? Number((r.ratingSum / r.reviewCount).toFixed(1))
            : 0,
      };
    })
    .sort((a, b) => b.enrollments - a.enrollments)
    .slice(0, 5);

  return {
    totalCourses,
    publishedCourses,
    draftCourses: totalCourses - publishedCourses,
    totalStudents,
    completedEnrollments,
    averageProgress:
      totalStudents > 0 ? Math.round(progressSum / totalStudents) : 0,
    averageRating:
      totalReviews > 0 ? Number((ratingSum / totalReviews).toFixed(1)) : 0,
    topCourses,
  };
};

// Replaces N+1 sequential frontend fetching of GET /courses/:courseId/students.
const getTeacherStudentsData = async (teacherId, query = {}) => {
  const courseFilter = {
    createdBy: teacherId,
    isDeleted: { $ne: true },
  };

  if (query.courseId && query.courseId !== "all") {
    if (!isValidObjectId(query.courseId)) {
      throw new AppError(400, "Invalid courseId filter");
    }
    courseFilter._id = new mongoose.Types.ObjectId(query.courseId);
  }

  const ownedCourses = await Course.find(courseFilter)
    .select("_id title")
    .lean();
  const allOwnedCourseIds = (
    await Course.find({ createdBy: teacherId, isDeleted: { $ne: true } })
      .select("_id")
      .lean()
  ).map((c) => c._id);

  const courseIds = ownedCourses.map((c) => c._id);
  const courseTitleMap = new Map(
    ownedCourses.map((c) => [c._id.toString(), c.title])
  );

  // Summary across all owned courses (independent of current page)
  const summaryAgg = allOwnedCourseIds.length
    ? await Enrollment.aggregate([
        { $match: { course: { $in: allOwnedCourseIds } } },
        {
          $group: {
            _id: null,
            totalStudents: { $sum: 1 },
            completedStudents: {
              $sum: { $cond: ["$isCompleted", 1, 0] },
            },
            totalProgress: { $sum: { $ifNull: ["$progress", 0] } },
          },
        },
      ])
    : [];

  const s = summaryAgg[0] || {
    totalStudents: 0,
    completedStudents: 0,
    totalProgress: 0,
  };

  const summary = {
    totalStudents: s.totalStudents,
    completedStudents: s.completedStudents,
    activeStudents: s.totalStudents - s.completedStudents,
    averageProgress:
      s.totalStudents > 0 ? Math.round(s.totalProgress / s.totalStudents) : 0,
  };

  const pagination = parsePagination(query, { defaultLimit: 12, maxLimit: 100 });
  const sort = parseSort(
    query.sort,
    {
      newest: { createdAt: -1, _id: -1 },
      progress_desc: { progress: -1, _id: -1 },
      progress_asc: { progress: 1, _id: -1 },
    },
    { createdAt: -1, _id: -1 }
  );

  if (courseIds.length === 0) {
    return {
      data: [],
      summary,
      ...(pagination.enabled
        ? { pagination: buildPaginationMeta({ ...pagination, total: 0 }) }
        : {}),
    };
  }

  const enrollFilter = { course: { $in: courseIds } };
  if (query.status === "completed") {
    enrollFilter.isCompleted = true;
  } else if (query.status === "in-progress") {
    enrollFilter.isCompleted = false;
  }

  const search = typeof query.search === "string" ? query.search.trim() : "";
  if (search) {
    const escaped = escapeRegex(search);
    const matchedStudents = await User.find({
      $or: [
        { name: { $regex: escaped, $options: "i" } },
        { email: { $regex: escaped, $options: "i" } },
      ],
    })
      .select("_id")
      .lean();
    const matchedStudentIds = matchedStudents.map((u) => u._id);

    const matchedCourseIds = ownedCourses
      .filter((c) => new RegExp(escaped, "i").test(c.title))
      .map((c) => c._id);

    enrollFilter.$or = [
      { student: { $in: matchedStudentIds } },
      { course: { $in: matchedCourseIds } },
    ];
  }

  let findQuery = Enrollment.find(enrollFilter)
    .populate("student", "name email")
    .sort(sort)
    .lean();

  if (pagination.enabled) {
    findQuery = findQuery.skip(pagination.skip).limit(pagination.limit);
  }

  const [rows, total] = await Promise.all([
    findQuery,
    Enrollment.countDocuments(enrollFilter),
  ]);

  const data = rows.map((row) => ({
    _id: row._id,
    studentId: row.student?._id || null,
    name: row.student?.name || "Unknown",
    email: row.student?.email || "No email",
    courseId: row.course,
    courseName: courseTitleMap.get(row.course.toString()) || "Course",
    progress: row.progress || 0,
    isCompleted: Boolean(row.isCompleted),
    enrolledAt: row.createdAt,
  }));

  return {
    data,
    summary,
    pagination: buildPaginationMeta({
      page: pagination.page,
      limit: pagination.enabled ? pagination.limit : total || 1,
      total,
    }),
  };
};

const getAdminStatsData = async () => {
  const [
    courseStats,
    userStats,
    archivedCourses,
    issuedCertificates,
    totalAssignments,
    totalSubmissions,
    gradedSubmissions,
  ] = await Promise.all([
      Course.aggregate([
        { $match: { isDeleted: { $ne: true } } },
        {
          $group: {
            _id: null,
            courseIds: { $push: "$_id" },
            totalCourses: { $sum: 1 },
            publishedCourses: {
              $sum: { $cond: ["$isPublished", 1, 0] },
            },
          },
        },
      ]),
      User.aggregate([
        {
          $group: {
            _id: null,
            totalUsers: { $sum: 1 },
            totalStudents: {
              $sum: { $cond: [{ $eq: ["$role", "student"] }, 1, 0] },
            },
            totalTeachers: {
              $sum: { $cond: [{ $eq: ["$role", "teacher"] }, 1, 0] },
            },
            totalAdmins: {
              $sum: { $cond: [{ $eq: ["$role", "admin"] }, 1, 0] },
            },
            activeUsers: {
              $sum: { $cond: ["$isActive", 1, 0] },
            },
            pendingTeacherRequests: {
              $sum: {
                $cond: [
                  { $eq: ["$teacherRequestStatus", "requested"] },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
      Course.countDocuments({ isDeleted: true }),
      Certificate.countDocuments(),
      Assignment.countDocuments({ isDeleted: { $ne: true } }),
      Submission.countDocuments(),
      Submission.countDocuments({ status: "graded" }),
    ]);

  const c = courseStats[0] || {
    courseIds: [],
    totalCourses: 0,
    publishedCourses: 0,
  };
  const u = userStats[0] || {
    totalUsers: 0,
    totalStudents: 0,
    totalTeachers: 0,
    totalAdmins: 0,
    activeUsers: 0,
    pendingTeacherRequests: 0,
  };

  const enrollAgg = c.courseIds.length
    ? await Enrollment.aggregate([
        { $match: { course: { $in: c.courseIds } } },
        {
          $group: {
            _id: null,
            totalEnrollments: { $sum: 1 },
            completedEnrollments: {
              $sum: { $cond: ["$isCompleted", 1, 0] },
            },
          },
        },
      ])
    : [];

  const e = enrollAgg[0] || {
    totalEnrollments: 0,
    completedEnrollments: 0,
  };

  const completionRate =
    e.totalEnrollments > 0
      ? Math.round((e.completedEnrollments / e.totalEnrollments) * 100)
      : 0;

  return {
    totalUsers: u.totalUsers,
    totalStudents: u.totalStudents,
    totalTeachers: u.totalTeachers,
    totalAdmins: u.totalAdmins,
    activeUsers: u.activeUsers,
    pendingTeacherRequests: u.pendingTeacherRequests,
    totalCourses: c.totalCourses,
    publishedCourses: c.publishedCourses,
    draftCourses: c.totalCourses - c.publishedCourses,
    archivedCourses,
    totalEnrollments: e.totalEnrollments,
    completedEnrollments: e.completedEnrollments,
    completionRate,
    issuedCertificates,
    totalAssignments,
    totalSubmissions,
    gradedSubmissions,
  };
};

const getEnrichedAdminCourses = async (query = {}) => {
  const filter = { isDeleted: { $ne: true } };

  if (query.status === "published") {
    filter.isPublished = true;
  } else if (query.status === "draft") {
    filter.isPublished = false;
  }

  if (
    typeof query.category === "string" &&
    query.category.trim() &&
    query.category !== "all"
  ) {
    if (!isValidCategory(query.category)) {
      throw new AppError(400, "Invalid category filter");
    }
    filter.category = query.category.trim().toLowerCase();
  }

  const search = typeof query.search === "string" ? query.search.trim() : "";
  if (search) {
    const escaped = escapeRegex(search);
    const matchingTeachers = await User.find({
      $or: [
        { name: { $regex: escaped, $options: "i" } },
        { email: { $regex: escaped, $options: "i" } },
      ],
    })
      .select("_id")
      .lean();
    const teacherIds = matchingTeachers.map((t) => t._id);

    filter.$or = [
      { title: { $regex: escaped, $options: "i" } },
      { createdBy: { $in: teacherIds } },
    ];
  }

  const pagination = parsePagination(query, { defaultLimit: 9, maxLimit: 100 });
  const sort = parseSort(
    query.sort,
    {
      newest: { createdAt: -1, _id: -1 },
      oldest: { createdAt: 1, _id: 1 },
      title_asc: { title: 1, _id: 1 },
      title_desc: { title: -1, _id: -1 },
    },
    { createdAt: -1, _id: -1 }
  );

  let findQuery = Course.find(filter)
    .populate("createdBy", "name email")
    .sort(sort)
    .lean();

  if (pagination.enabled) {
    findQuery = findQuery.skip(pagination.skip).limit(pagination.limit);
  }

  const [courses, total, summaryAgg] = await Promise.all([
    findQuery,
    Course.countDocuments(filter),
    Course.aggregate([
      { $match: { isDeleted: { $ne: true } } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          published: { $sum: { $cond: ["$isPublished", 1, 0] } },
        },
      },
    ]),
  ]);

  const courseIds = courses.map((course) => course._id);

  const [sections, enrollmentAgg] = courseIds.length
    ? await Promise.all([
        Section.find({ course: { $in: courseIds } })
          .select("_id course")
          .lean(),
        Enrollment.aggregate([
          { $match: { course: { $in: courseIds } } },
          { $group: { _id: "$course", count: { $sum: 1 } } },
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
    const category = course.category || "other";
    const thumbnailUrl = course.thumbnail?.url || "";
    const safeCourse = { ...course };
    delete safeCourse.thumbnail;
    return {
      ...safeCourse,
      category,
      categoryLabel: getCategoryLabel(category),
      thumbnailUrl,
      sectionCount: sectionCountByCourse.get(key) || 0,
      lessonCount: lessonCountByCourse.get(key) || 0,
      enrollmentCount: enrollmentCountByCourse.get(key) || 0,
    };
  });

  if (!pagination.enabled) {
    return enriched;
  }

  const s = summaryAgg[0] || { total: 0, published: 0 };

  return {
    data: enriched,
    summary: {
      total: s.total,
      published: s.published,
      drafts: s.total - s.published,
    },
    pagination: buildPaginationMeta({ ...pagination, total }),
  };
};

module.exports = {
  getTeacherAnalyticsData,
  getTeacherStudentsData,
  getAdminStatsData,
  getEnrichedAdminCourses,
};
