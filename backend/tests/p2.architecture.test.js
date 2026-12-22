const { describe, it, before, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const request = require("supertest");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const createApp = require("../app");
const User = require("../models/User");
const Course = require("../models/Course");
const Section = require("../models/Section");
const Lesson = require("../models/Lesson");
const Enrollment = require("../models/Enrollment");
const Quiz = require("../models/Quiz");
const Review = require("../models/Review");
const Notification = require("../models/Notification");
const Certificate = require("../models/Certificate");

const TEST_JWT_SECRET = "test_only_p2_jwt_secret_at_least_32_characters_long";
const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI ||
  `mongodb://127.0.0.1:27017/learnmax_p2_test_${process.pid}_${Date.now()}`;

const assertSafeTestMongoUri = (uri) => {
  const parsed = new URL(uri);
  const host = parsed.hostname;
  const dbName = parsed.pathname.replace(/^\//, "");
  if (
    (host !== "127.0.0.1" && host !== "localhost") ||
    !/test/i.test(dbName)
  ) {
    throw new Error(
      `Refusing to run tests against non-isolated database (host=${host}, db=${dbName})`
    );
  }
};

const signToken = (user) =>
  jwt.sign(
    {
      id: user._id.toString(),
      role: user.role,
      name: user.name,
      email: user.email,
    },
    TEST_JWT_SECRET,
    { expiresIn: "1h" }
  );

const createTestUser = async ({ name, email, role = "student" }) => {
  const hashedPassword = await bcrypt.hash("Password123!", 4);
  return User.create({
    name,
    email,
    password: hashedPassword,
    role,
    isActive: true,
  });
};

describe("LearnMax P2 Architecture, Indexing & Pagination Suite", () => {
  let app;

  before(async () => {
    assertSafeTestMongoUri(TEST_MONGO_URI);
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.FRONTEND_URL = "https://learnmax.example.com";
    process.env.ENABLE_DEBUG_ROUTES = "false";

    await mongoose.connect(TEST_MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
      family: 4,
      autoIndex: true,
    });

    // Ensure unique indexes are built before concurrency tests.
    await Promise.all([
      User.syncIndexes(),
      Enrollment.syncIndexes(),
      Quiz.syncIndexes(),
      Review.syncIndexes(),
      Certificate.syncIndexes(),
    ]);

    app = createApp();
  });

  beforeEach(async () => {
    const collections = await mongoose.connection.db.collections();
    for (const collection of collections) {
      await collection.deleteMany({});
    }
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  it("prevents duplicate enrollments even under concurrent requests", async () => {
    const teacher = await createTestUser({
      name: "Teacher",
      email: "t@example.com",
      role: "teacher",
    });
    const student = await createTestUser({
      name: "Student",
      email: "s@example.com",
    });
    const course = await Course.create({
      title: "Concurrency 101",
      description: "Race test",
      createdBy: teacher._id,
      isPublished: true,
    });
    const token = signToken(student);

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app)
          .post(`/api/enroll/${course._id}`)
          .set("Authorization", `Bearer ${token}`)
      )
    );

    const created = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);

    assert.equal(created.length, 1);
    assert.equal(conflicts.length, 4);
    assert.equal(
      await Enrollment.countDocuments({ student: student._id, course: course._id }),
      1
    );
  });

  it("enforces unique Quiz per course at database level", async () => {
    const teacher = await createTestUser({
      name: "Teacher",
      email: "tq@example.com",
      role: "teacher",
    });
    const course = await Course.create({
      title: "Quiz Unique",
      description: "One quiz per course",
      createdBy: teacher._id,
      isPublished: true,
    });

    await Quiz.create({
      course: course._id,
      title: "First Quiz",
      questions: [{ question: "Q1?", options: ["A", "B"], correctAnswer: 0 }],
    });

    await assert.rejects(
      () =>
        Quiz.create({
          course: course._id,
          title: "Duplicate Quiz",
          questions: [{ question: "Q2?", options: ["A", "B"], correctAnswer: 1 }],
        }),
      (err) => err && err.code === 11000
    );
  });

  it("GET /api/enroll/my-courses is strictly read-only (zero writes on GET)", async () => {
    const teacher = await createTestUser({
      name: "Teacher",
      email: "tr@example.com",
      role: "teacher",
    });
    const student = await createTestUser({
      name: "Student",
      email: "sr@example.com",
    });
    const course = await Course.create({
      title: "Read Only Test",
      description: "No writes on GET",
      createdBy: teacher._id,
      isPublished: true,
    });
    const section = await Section.create({ title: "S1", course: course._id });
    const lesson = await Lesson.create({
      title: "L1",
      content: "C1",
      section: section._id,
    });

    // Intentionally insert stale progress=42 to prove GET does not mutate it.
    const enrollment = await Enrollment.create({
      student: student._id,
      course: course._id,
      completedLessons: [lesson._id],
      progress: 42,
      isCompleted: false,
    });
    const beforeUpdatedAt = enrollment.updatedAt.getTime();

    const res = await request(app)
      .get("/api/enroll/my-courses")
      .set("Authorization", `Bearer ${signToken(student)}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 1);

    const afterEnrollment = await Enrollment.findById(enrollment._id).lean();
    assert.equal(afterEnrollment.progress, 42);
    assert.equal(afterEnrollment.updatedAt.getTime(), beforeUpdatedAt);
  });

  it("validates pagination & sort params and paginates all 6 endpoints cleanly", async () => {
    const admin = await createTestUser({
      name: "Admin",
      email: "adm@example.com",
      role: "admin",
    });
    const teacher = await createTestUser({
      name: "Teacher Alpha",
      email: "alpha@example.com",
      role: "teacher",
    });
    const student1 = await createTestUser({
      name: "Alice",
      email: "alice@example.com",
    });
    const student2 = await createTestUser({
      name: "Bob",
      email: "bob@example.com",
    });
    const student3 = await createTestUser({
      name: "Charlie",
      email: "charlie@example.com",
    });

    const c1 = await Course.create({
      title: "Alpha (JS)",
      description: "Regex safe course",
      createdBy: teacher._id,
      isPublished: true,
    });
    const c2 = await Course.create({
      title: "Beta Node",
      description: "Backend course",
      createdBy: teacher._id,
      isPublished: true,
    });
    await Course.create({
      title: "Gamma Draft",
      description: "Hidden draft",
      createdBy: teacher._id,
      isPublished: false,
    });

    await Enrollment.insertMany([
      { student: student1._id, course: c1._id, progress: 100, isCompleted: true },
      { student: student2._id, course: c1._id, progress: 100, isCompleted: true },
      { student: student3._id, course: c2._id, progress: 50, isCompleted: false },
    ]);

    await Review.insertMany([
      { student: student1._id, course: c1._id, rating: 5, comment: "Amazing" },
      { student: student2._id, course: c1._id, rating: 3, comment: "Solid" },
    ]);

    await Notification.insertMany([
      { title: "Notice 1", message: "Global A", createdBy: admin._id },
      { title: "Notice 2", message: "Global B", createdBy: admin._id },
      {
        title: "Course Notice",
        message: "Enrolled only",
        course: c1._id,
        createdBy: teacher._id,
      },
    ]);

    const adminToken = signToken(admin);
    const teacherToken = signToken(teacher);
    const studentToken = signToken(student1);

    // Invalid pagination & sort rejected with 400 (never 500)
    assert.equal(
      (
        await request(app)
          .get("/api/admin/users?page=0&limit=5")
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      400
    );
    assert.equal(
      (
        await request(app)
          .get("/api/courses?limit=500")
          .set("Authorization", `Bearer ${studentToken}`)
      ).status,
      400
    );
    assert.equal(
      (
        await request(app)
          .get("/api/admin/courses?sort=drop_table")
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      400
    );

    // Admin users pagination + summary
    const usersPage = await request(app)
      .get("/api/admin/users?page=1&limit=2&sort=name_asc")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(usersPage.status, 200);
    assert.equal(usersPage.body.data.length, 2);
    assert.equal(usersPage.body.pagination.total, 5);
    assert.equal(usersPage.body.pagination.totalPages, 3);
    assert.equal(usersPage.body.summary.total, 5);

    // Admin courses pagination + filter + special-char search
    const coursesPage = await request(app)
      .get("/api/admin/courses?page=1&limit=2&status=published")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(coursesPage.status, 200);
    assert.equal(coursesPage.body.data.length, 2);
    assert.equal(coursesPage.body.summary.drafts, 1);

    const safeRegexSearch = await request(app)
      .get(`/api/courses?page=1&limit=5&search=${encodeURIComponent("(JS)")}`)
      .set("Authorization", `Bearer ${studentToken}`);
    assert.equal(safeRegexSearch.status, 200);
    assert.equal(safeRegexSearch.body.data.length, 1);
    assert.equal(safeRegexSearch.body.data[0].title, "Alpha (JS)");

    // Unified teacher students endpoint + authorization
    assert.equal(
      (
        await request(app)
          .get("/api/courses/teacher/students")
          .set("Authorization", `Bearer ${studentToken}`)
      ).status,
      403
    );

    const tsRes = await request(app)
      .get("/api/courses/teacher/students?page=1&limit=2&sort=progress_asc")
      .set("Authorization", `Bearer ${teacherToken}`);
    assert.equal(tsRes.status, 200);
    assert.equal(tsRes.body.data.length, 2);
    assert.equal(tsRes.body.data[0].progress, 50);
    assert.equal(tsRes.body.summary.totalStudents, 3);
    assert.equal(tsRes.body.summary.completedStudents, 2);
    assert.equal(tsRes.body.pagination.total, 3);

    // Announcements pagination
    const annRes = await request(app)
      .get("/api/notifications?page=1&limit=2")
      .set("Authorization", `Bearer ${studentToken}`);
    assert.equal(annRes.status, 200);
    assert.equal(annRes.body.data.length, 2);
    assert.equal(annRes.body.pagination.total, 3);
    assert.equal(annRes.body.summary.total, 3);

    // Reviews pagination preserves overall averageRating & totalReviews
    const revRes = await request(app)
      .get(`/api/reviews/${c1._id}?page=1&limit=1&sort=lowest`)
      .set("Authorization", `Bearer ${studentToken}`);
    assert.equal(revRes.status, 200);
    assert.equal(revRes.body.reviews.length, 1);
    assert.equal(revRes.body.reviews[0].rating, 3);
    assert.equal(revRes.body.totalReviews, 2);
    assert.equal(revRes.body.averageRating, 4);
    assert.equal(revRes.body.pagination.totalPages, 2);

    // Aggregated teacher analytics & admin stats accuracy
    const teacherAnalytics = await request(app)
      .get("/api/courses/teacher/analytics")
      .set("Authorization", `Bearer ${teacherToken}`);
    assert.equal(teacherAnalytics.status, 200);
    assert.equal(teacherAnalytics.body.totalCourses, 3);
    assert.equal(teacherAnalytics.body.publishedCourses, 2);
    assert.equal(teacherAnalytics.body.totalStudents, 3);
    assert.equal(teacherAnalytics.body.completedEnrollments, 2);
    assert.equal(teacherAnalytics.body.averageRating, 4);

    const adminStats = await request(app)
      .get("/api/admin/stats")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(adminStats.status, 200);
    assert.equal(adminStats.body.totalUsers, 5);
    assert.equal(adminStats.body.completionRate, 67);
  });

  it("checkIndexReadiness and reconcileProgress scripts run non-destructively", async () => {
    const teacher = await createTestUser({
      name: "Teacher",
      email: "scr@example.com",
      role: "teacher",
    });
    const student = await createTestUser({
      name: "Student",
      email: "scrs@example.com",
    });
    const course = await Course.create({
      title: "Reconcile Course",
      description: "Desc",
      createdBy: teacher._id,
      isPublished: true,
    });
    const section = await Section.create({ title: "S", course: course._id });
    const lesson = await Lesson.create({
      title: "L",
      content: "C",
      section: section._id,
    });
    await Enrollment.create({
      student: student._id,
      course: course._id,
      completedLessons: [lesson._id],
      progress: 10,
      isCompleted: false,
    });

    const readinessOutput = execFileSync(
      process.execPath,
      [path.join(__dirname, "..", "scripts", "checkIndexReadiness.js")],
      { env: { ...process.env, MONGO_URI: TEST_MONGO_URI }, encoding: "utf8" }
    );
    const readiness = JSON.parse(readinessOutput);
    assert.equal(readiness.readyForUniqueIndexes, true);

    // Dry-run reports stale enrollment WITHOUT mutating DB
    const dryRunOut = execFileSync(
      process.execPath,
      [path.join(__dirname, "..", "scripts", "reconcileProgress.js")],
      { env: { ...process.env, MONGO_URI: TEST_MONGO_URI }, encoding: "utf8" }
    );
    const dryRun = JSON.parse(dryRunOut);
    assert.equal(dryRun.mode, "dry-run");
    assert.equal(dryRun.staleEnrollments, 1);

    const stillStale = await Enrollment.findOne({ student: student._id }).lean();
    assert.equal(stillStale.progress, 10);

    // Explicit --apply updates progress cleanly
    const applyOut = execFileSync(
      process.execPath,
      [path.join(__dirname, "..", "scripts", "reconcileProgress.js"), "--apply"],
      { env: { ...process.env, MONGO_URI: TEST_MONGO_URI }, encoding: "utf8" }
    );
    const applied = JSON.parse(applyOut);
    assert.equal(applied.mode, "applied");
    assert.equal(applied.staleEnrollments, 1);

    const fixed = await Enrollment.findOne({ student: student._id }).lean();
    assert.equal(fixed.progress, 100);
    assert.equal(fixed.isCompleted, true);
  });
});
