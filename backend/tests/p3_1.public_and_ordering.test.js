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
const Quiz = require("../models/Quiz");
const Review = require("../models/Review");
const Certificate = require("../models/Certificate");
const Enrollment = require("../models/Enrollment");

const TEST_JWT_SECRET = "test_only_p3_1_jwt_secret_at_least_32_characters_long";
const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI ||
  `mongodb://127.0.0.1:27017/learnmax_p3_1_test_${process.pid}_${Date.now()}`;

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

describe("LearnMax P3.1 Public Catalog & Content Ordering Suite", () => {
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

  it("public stats & catalog return only published metadata with zero sensitive fields", async () => {
    const teacher = await createTestUser({
      name: "Prof Maya",
      email: "private-instructor@example.com",
      role: "teacher",
    });
    const student = await createTestUser({
      name: "Alex",
      email: "private-student@example.com",
    });

    const pub = await Course.create({
      title: "Fullstack MERN",
      description: "Build real apps",
      createdBy: teacher._id,
      isPublished: true,
    });
    const draft = await Course.create({
      title: "Secret Draft",
      description: "Unpublished",
      createdBy: teacher._id,
      isPublished: false,
    });
    const archived = await Course.create({
      title: "Old Archived",
      description: "Archived",
      createdBy: teacher._id,
      isPublished: false,
      isDeleted: true,
    });

    const sec = await Section.create({ title: "Module 1", course: pub._id, order: 0 });
    await Lesson.create({
      title: "Welcome Lesson",
      content: "PRIVATE_LESSON_BODY",
      imageUrl: "https://private.example.com/img.png",
      videoUrl: "https://private.example.com/vid.mp4",
      section: sec._id,
      order: 0,
    });
    await Quiz.create({
      course: pub._id,
      title: "Private Quiz",
      questions: [{ question: "Secret Q?", options: ["A", "B"], correctAnswer: 1 }],
    });
    const enr = await Enrollment.create({
      student: student._id,
      course: pub._id,
      progress: 100,
      isCompleted: true,
      completedAt: new Date(),
    });
    await Review.create({
      student: student._id,
      course: pub._id,
      rating: 5,
      comment: "Clear structure",
    });
    await Certificate.create({
      verificationCode: "LMX-11111111-22222222",
      enrollment: enr._id,
      student: student._id,
      course: pub._id,
      studentNameSnapshot: "Alex",
      courseTitleSnapshot: "Fullstack MERN",
      instructorNameSnapshot: "Prof Maya",
      completedAt: new Date(),
    });

    // Public stats
    const statsRes = await request(app).get("/api/public/stats");
    assert.equal(statsRes.status, 200);
    assert.deepEqual(statsRes.body, {
      publishedCourses: 1,
      activeInstructors: 1,
      certificatesIssued: 1,
    });

    // Public catalog list
    const listRes = await request(app).get("/api/public/courses?page=1&limit=10");
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.length, 1);
    const item = listRes.body.data[0];
    assert.equal(item.title, "Fullstack MERN");
    assert.equal(item.instructorName, "Prof Maya");
    assert.equal(item.sectionCount, 1);
    assert.equal(item.lessonCount, 1);
    assert.equal(item.averageRating, 5);
    assert.equal(item.reviewCount, 1);
    assert.equal(JSON.stringify(listRes.body).includes("private-instructor@example.com"), false);
    assert.equal(JSON.stringify(listRes.body).includes("PRIVATE_LESSON_BODY"), false);

    // Public course detail exposes syllabus titles ONLY
    const detailRes = await request(app).get(`/api/public/courses/${pub._id}`);
    assert.equal(detailRes.status, 200);
    const rawDetail = JSON.stringify(detailRes.body);
    assert.equal(detailRes.body.hasQuiz, true);
    assert.equal(detailRes.body.curriculum[0].lessons[0].title, "Welcome Lesson");
    assert.equal(detailRes.body.curriculum[0].lessons[0].content, undefined);
    assert.equal(detailRes.body.curriculum[0].lessons[0].imageUrl, undefined);
    assert.equal(detailRes.body.curriculum[0].lessons[0].videoUrl, undefined);
    assert.equal(rawDetail.includes("PRIVATE_LESSON_BODY"), false);
    assert.equal(rawDetail.includes("private.example.com"), false);
    assert.equal(rawDetail.includes("private-instructor@example.com"), false);
    assert.equal(rawDetail.includes("private-student@example.com"), false);
    assert.equal(rawDetail.includes("correctAnswer"), false);

    // Draft & archived courses return 404 publicly
    assert.equal((await request(app).get(`/api/public/courses/${draft._id}`)).status, 404);
    assert.equal((await request(app).get(`/api/public/courses/${archived._id}`)).status, 404);
  });

  it("section and lesson reorder endpoints persist order and enforce ownership", async () => {
    const owner = await createTestUser({
      name: "Owner",
      email: "owner@example.com",
      role: "teacher",
    });
    const otherTeacher = await createTestUser({
      name: "Other",
      email: "other@example.com",
      role: "teacher",
    });
    const admin = await createTestUser({
      name: "Admin",
      email: "admin@example.com",
      role: "admin",
    });

    const course = await Course.create({
      title: "Ordered Course",
      description: "Desc",
      createdBy: owner._id,
      isPublished: true,
    });
    const s1 = await Section.create({ title: "First", course: course._id, order: 0 });
    const s2 = await Section.create({ title: "Second", course: course._id, order: 1 });
    const l1 = await Lesson.create({ title: "L1", content: "C1", section: s1._id, order: 0 });
    const l2 = await Lesson.create({ title: "L2", content: "C2", section: s1._id, order: 1 });

    // Non-owner teacher & admin blocked (403)
    assert.equal(
      (
        await request(app)
          .patch("/api/content/sections/reorder")
          .set("Authorization", `Bearer ${signToken(otherTeacher)}`)
          .send({ courseId: course._id.toString(), sectionIds: [s2._id, s1._id] })
      ).status,
      403
    );
    assert.equal(
      (
        await request(app)
          .patch("/api/content/lessons/reorder")
          .set("Authorization", `Bearer ${signToken(admin)}`)
          .send({ sectionId: s1._id.toString(), lessonIds: [l2._id, l1._id] })
      ).status,
      403
    );

    // Partial/mismatched ID list rejected (400)
    assert.equal(
      (
        await request(app)
          .patch("/api/content/sections/reorder")
          .set("Authorization", `Bearer ${signToken(owner)}`)
          .send({ courseId: course._id.toString(), sectionIds: [s1._id] })
      ).status,
      400
    );

    // Valid reorder persists
    assert.equal(
      (
        await request(app)
          .patch("/api/content/sections/reorder")
          .set("Authorization", `Bearer ${signToken(owner)}`)
          .send({ courseId: course._id.toString(), sectionIds: [s2._id, s1._id] })
      ).status,
      200
    );
    assert.equal(
      (
        await request(app)
          .patch("/api/content/lessons/reorder")
          .set("Authorization", `Bearer ${signToken(owner)}`)
          .send({ sectionId: s1._id.toString(), lessonIds: [l2._id, l1._id] })
      ).status,
      200
    );

    const contentRes = await request(app)
      .get(`/api/content/course/${course._id}`)
      .set("Authorization", `Bearer ${signToken(owner)}`);
    assert.equal(contentRes.status, 200);
    assert.equal(contentRes.body[0].title, "Second");
    assert.equal(contentRes.body[1].title, "First");
    assert.equal(contentRes.body[1].lessons[0].title, "L2");
    assert.equal(contentRes.body[1].lessons[1].title, "L1");
  });
});
