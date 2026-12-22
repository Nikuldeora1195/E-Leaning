const { describe, it, before, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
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
const Certificate = require("../models/Certificate");

const TEST_JWT_SECRET = "test_only_p1_jwt_secret_at_least_32_characters_long";
const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI ||
  `mongodb://127.0.0.1:27017/learnmax_p1_test_${process.pid}_${Date.now()}`;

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

const createTestUser = async ({
  name,
  email,
  password = "Password123!",
  role = "student",
  isActive = true,
  teacherRequestStatus = "none",
}) => {
  const hashedPassword = await bcrypt.hash(password, 4);
  return User.create({
    name,
    email,
    password: hashedPassword,
    role,
    isActive,
    teacherRequestStatus,
  });
};

describe("LearnMax P1 Core Workflows Integration Suite", () => {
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
    });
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

  it("admin can moderate publish status, inspect enriched courses, and see real stats", async () => {
    const admin = await createTestUser({
      name: "Admin",
      email: "admin@example.com",
      role: "admin",
    });
    const teacher = await createTestUser({
      name: "Teacher",
      email: "teacher@example.com",
      role: "teacher",
    });
    const student = await createTestUser({
      name: "Student",
      email: "student@example.com",
      role: "student",
    });

    const course = await Course.create({
      title: "React Foundations",
      description: "Learn React",
      createdBy: teacher._id,
      isPublished: false,
    });
    const section = await Section.create({ title: "Setup", course: course._id });
    const lesson = await Lesson.create({
      title: "Intro",
      content: "Welcome",
      section: section._id,
    });
    await Enrollment.create({
      student: student._id,
      course: course._id,
      completedLessons: [lesson._id],
      progress: 100,
      isCompleted: true,
      completedAt: new Date(),
    });

    const adminToken = signToken(admin);

    // Non-admin blocked from admin moderation endpoint
    const studentMod = await request(app)
      .patch(`/api/admin/courses/${course._id}/publish`)
      .set("Authorization", `Bearer ${signToken(student)}`)
      .send({ isPublished: true });
    assert.equal(studentMod.status, 403);

    // Admin publishes course
    const publishRes = await request(app)
      .patch(`/api/admin/courses/${course._id}/publish`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isPublished: true });
    assert.equal(publishRes.status, 200);
    assert.equal(publishRes.body.course.isPublished, true);

    // Enriched admin course list includes counts
    const listRes = await request(app)
      .get("/api/admin/courses")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.length, 1);
    assert.equal(listRes.body[0].sectionCount, 1);
    assert.equal(listRes.body[0].lessonCount, 1);
    assert.equal(listRes.body[0].enrollmentCount, 1);

    // Real stats
    const statsRes = await request(app)
      .get("/api/admin/stats")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.body.totalCourses, 1);
    assert.equal(statsRes.body.publishedCourses, 1);
    assert.equal(statsRes.body.completionRate, 100);
    assert.equal(statsRes.body.archivedCourses, 0);

    // Admin unpublishes course
    const unpublishRes = await request(app)
      .patch(`/api/admin/courses/${course._id}/publish`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isPublished: false });
    assert.equal(unpublishRes.status, 200);
    assert.equal(unpublishRes.body.course.isPublished, false);
  });

  it("soft-deleting a course returns 404 when missing, hides course, and preserves issued certificates", async () => {
    const admin = await createTestUser({
      name: "Admin",
      email: "admin@example.com",
      role: "admin",
    });
    const teacher = await createTestUser({
      name: "Prof Ada",
      email: "ada@example.com",
      role: "teacher",
    });
    const otherTeacher = await createTestUser({
      name: "Other Teacher",
      email: "other@example.com",
      role: "teacher",
    });
    const student = await createTestUser({
      name: "Jane Learner",
      email: "jane@example.com",
      role: "student",
    });

    const missingId = new mongoose.Types.ObjectId().toString();
    assert.equal(
      (
        await request(app)
          .delete(`/api/admin/courses/${missingId}`)
          .set("Authorization", `Bearer ${signToken(admin)}`)
      ).status,
      404
    );

    const course = await Course.create({
      title: "Algorithms 101",
      description: "Core algorithms",
      createdBy: teacher._id,
      isPublished: true,
    });
    const section = await Section.create({ title: "Basics", course: course._id });
    const lesson = await Lesson.create({
      title: "Big O",
      content: "Complexity",
      section: section._id,
    });
    const enrollment = await Enrollment.create({
      student: student._id,
      course: course._id,
    });

    await request(app)
      .put(`/api/enroll/lesson/${lesson._id}/complete`)
      .set("Authorization", `Bearer ${signToken(student)}`);

    // Issue certificate twice -> idempotent, zero duplicates
    const issue1 = await request(app)
      .post(`/api/certificates/${enrollment._id}`)
      .set("Authorization", `Bearer ${signToken(student)}`);
    assert.equal(issue1.status, 201);
    const code = issue1.body.certificate.verificationCode;

    const issue2 = await request(app)
      .post(`/api/certificates/${enrollment._id}`)
      .set("Authorization", `Bearer ${signToken(student)}`);
    assert.equal(issue2.status, 200);
    assert.equal(issue2.body.certificate.verificationCode, code);
    assert.equal(await Certificate.countDocuments({ enrollment: enrollment._id }), 1);

    // Non-owner teacher cannot archive course
    assert.equal(
      (
        await request(app)
          .delete(`/api/courses/${course._id}`)
          .set("Authorization", `Bearer ${signToken(otherTeacher)}`)
      ).status,
      403
    );

    // Owner teacher soft-deletes course
    const archiveRes = await request(app)
      .delete(`/api/courses/${course._id}`)
      .set("Authorization", `Bearer ${signToken(teacher)}`);
    assert.equal(archiveRes.status, 200);

    // Second delete returns 404
    assert.equal(
      (
        await request(app)
          .delete(`/api/admin/courses/${course._id}`)
          .set("Authorization", `Bearer ${signToken(admin)}`)
      ).status,
      404
    );

    // Course hidden from catalog, detail, content, admin list
    assert.equal(
      (
        await request(app)
          .get("/api/courses")
          .set("Authorization", `Bearer ${signToken(student)}`)
      ).body.length,
      0
    );
    assert.equal(
      (
        await request(app)
          .get(`/api/courses/${course._id}`)
          .set("Authorization", `Bearer ${signToken(admin)}`)
      ).status,
      404
    );
    assert.equal(
      (
        await request(app)
          .get("/api/admin/courses")
          .set("Authorization", `Bearer ${signToken(admin)}`)
      ).body.length,
      0
    );

    // Public verification still succeeds with historical snapshots and NO private email/IDs!
    const verifyRes = await request(app).get(`/api/certificates/verify/${code}`);
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.valid, true);
    assert.equal(verifyRes.body.studentName, "Jane Learner");
    assert.equal(verifyRes.body.courseTitle, "Algorithms 101");
    assert.equal(verifyRes.body.instructorName, "Prof Ada");
    assert.equal(verifyRes.body.courseStatus, "archived");
    assert.equal(verifyRes.body.email, undefined);
    assert.equal(verifyRes.body.studentEmail, undefined);

    // Invalid verification code returns 404
    assert.equal(
      (await request(app).get("/api/certificates/verify/LMX-00000000-00000000")).status,
      404
    );

    // Student /my certificates list still includes the archived course certificate
    const myCerts = await request(app)
      .get("/api/certificates/my")
      .set("Authorization", `Bearer ${signToken(student)}`);
    assert.equal(myCerts.status, 200);
    assert.equal(myCerts.body.length, 1);
    assert.equal(myCerts.body[0].verificationCode, code);
  });

  it("teacher publish/unpublish toggle, media preservation, and progress recalculation work cleanly", async () => {
    const teacher = await createTestUser({
      name: "Teacher T",
      email: "tt@example.com",
      role: "teacher",
    });
    const student = await createTestUser({
      name: "Student S",
      email: "ss@example.com",
      role: "student",
    });

    const createRes = await request(app)
      .post("/api/courses")
      .set("Authorization", `Bearer ${signToken(teacher)}`)
      .send({ title: "Node Mastery", description: "Backend engineering" });
    assert.equal(createRes.status, 201);
    const courseId = createRes.body.course._id;

    // Toggle publish ON
    const pubOn = await request(app)
      .patch(`/api/courses/${courseId}/toggle`)
      .set("Authorization", `Bearer ${signToken(teacher)}`);
    assert.equal(pubOn.status, 200);
    assert.equal(pubOn.body.isPublished, true);

    // Create section + 2 lessons (first with media)
    const sectionRes = await request(app)
      .post("/api/content/sections")
      .set("Authorization", `Bearer ${signToken(teacher)}`)
      .send({ title: "Module 1", courseId });
    const sectionId = sectionRes.body._id;

    const l1Res = await request(app)
      .post("/api/content/lessons")
      .set("Authorization", `Bearer ${signToken(teacher)}`)
      .send({
        title: "Lesson 1",
        content: "Intro",
        imageUrl: "https://example.com/img.png",
        videoUrl: "https://example.com/vid.mp4",
        sectionId,
      });
    const l2Res = await request(app)
      .post("/api/content/lessons")
      .set("Authorization", `Bearer ${signToken(teacher)}`)
      .send({ title: "Lesson 2", content: "Deep dive", sectionId });

    // Partial update preserves imageUrl & videoUrl
    const editL1 = await request(app)
      .put(`/api/content/lessons/${l1Res.body._id}`)
      .set("Authorization", `Bearer ${signToken(teacher)}`)
      .send({ title: "Lesson 1 Updated" });
    assert.equal(editL1.status, 200);
    assert.equal(editL1.body.imageUrl, "https://example.com/img.png");
    assert.equal(editL1.body.videoUrl, "https://example.com/vid.mp4");

    // Student enrolls and completes Lesson 1 -> 50%
    await request(app)
      .post(`/api/enroll/${courseId}`)
      .set("Authorization", `Bearer ${signToken(student)}`);

    const completeL1 = await request(app)
      .put(`/api/enroll/lesson/${l1Res.body._id}/complete`)
      .set("Authorization", `Bearer ${signToken(student)}`);
    assert.equal(completeL1.body.progress, 50);
    assert.equal(completeL1.body.isCompleted, false);

    // Deleting Lesson 2 recalculates student progress automatically to 100%
    const deleteL2 = await request(app)
      .delete(`/api/content/lessons/${l2Res.body._id}`)
      .set("Authorization", `Bearer ${signToken(teacher)}`);
    assert.equal(deleteL2.status, 200);

    const updatedEnrollment = await Enrollment.findOne({
      student: student._id,
      course: courseId,
    });
    assert.equal(updatedEnrollment.progress, 100);
    assert.equal(updatedEnrollment.isCompleted, true);

    // Toggle publish OFF
    const pubOff = await request(app)
      .patch(`/api/courses/${courseId}/toggle`)
      .set("Authorization", `Bearer ${signToken(teacher)}`);
    assert.equal(pubOff.status, 200);
    assert.equal(pubOff.body.isPublished, false);
  });

  it("reviews enforce completion eligibility, integer ratings, and instructor metadata", async () => {
    const teacher = await createTestUser({
      name: "Dr. Lin",
      email: "lin@example.com",
      role: "teacher",
    });
    const student = await createTestUser({
      name: "Sam",
      email: "sam@example.com",
      role: "student",
    });

    const course = await Course.create({
      title: "Databases",
      description: "MongoDB & SQL",
      createdBy: teacher._id,
      isPublished: true,
    });
    const section = await Section.create({ title: "S1", course: course._id });
    const lesson = await Lesson.create({
      title: "L1",
      content: "C1",
      section: section._id,
    });
    await Enrollment.create({ student: student._id, course: course._id });

    // Course detail populates instructor name and email
    const detailRes = await request(app)
      .get(`/api/courses/${course._id}`)
      .set("Authorization", `Bearer ${signToken(student)}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.createdBy.name, "Dr. Lin");
    assert.equal(detailRes.body.createdBy.email, "lin@example.com");

    // Incomplete student cannot review
    assert.equal(
      (
        await request(app)
          .post(`/api/reviews/${course._id}`)
          .set("Authorization", `Bearer ${signToken(student)}`)
          .send({ rating: 5, comment: "Too early" })
      ).status,
      403
    );

    // Complete lesson
    await request(app)
      .put(`/api/enroll/lesson/${lesson._id}/complete`)
      .set("Authorization", `Bearer ${signToken(student)}`);

    // Reject float / NaN / out-of-range ratings
    for (const badRating of [3.5, "not-a-number", 0, 6]) {
      const badRes = await request(app)
        .post(`/api/reviews/${course._id}`)
        .set("Authorization", `Bearer ${signToken(student)}`)
        .send({ rating: badRating, comment: "Bad" });
      assert.equal(badRes.status, 400);
    }

    // Valid review saved and returned
    const goodRes = await request(app)
      .post(`/api/reviews/${course._id}`)
      .set("Authorization", `Bearer ${signToken(student)}`)
      .send({ rating: 5, comment: "Great course!" });
    assert.equal(goodRes.status, 200);
    assert.equal(goodRes.body.review.rating, 5);
  });

  it("current-user endpoint reflects live role, teacherRequestStatus, and quiz passingScore 0", async () => {
    const admin = await createTestUser({
      name: "Admin",
      email: "admin@example.com",
      role: "admin",
    });
    const student = await createTestUser({
      name: "Hopeful Teacher",
      email: "hopeful@example.com",
      role: "student",
      teacherRequestStatus: "requested",
    });

    const token = signToken(student);

    const beforeRes = await request(app)
      .get("/api/users/me")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(beforeRes.status, 200);
    assert.equal(beforeRes.body.role, "student");
    assert.equal(beforeRes.body.teacherRequestStatus, "requested");

    // Admin approves teacher request
    await request(app)
      .put(`/api/admin/users/${student._id}/teacher-request`)
      .set("Authorization", `Bearer ${signToken(admin)}`)
      .send({ action: "approve" });

    // /api/users/me immediately reflects new role & approved status using existing token
    const afterRes = await request(app)
      .get("/api/users/me")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(afterRes.status, 200);
    assert.equal(afterRes.body.role, "teacher");
    assert.equal(afterRes.body.teacherRequestStatus, "approved");

    // passingScore: 0 is preserved instead of resetting to 60
    const course = await Course.create({
      title: "Practice Course",
      description: "Zero threshold",
      createdBy: student._id,
      isPublished: true,
    });
    const quizRes = await request(app)
      .post("/api/quizzes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        courseId: course._id.toString(),
        title: "Self Check",
        passingScore: 0,
        questions: [{ question: "Q1?", options: ["A", "B"], correctAnswer: 0 }],
      });
    assert.equal(quizRes.status, 201);
    assert.equal(quizRes.body.passingScore, 0);
  });
});
