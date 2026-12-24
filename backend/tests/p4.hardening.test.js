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
const Assignment = require("../models/Assignment");
const Submission = require("../models/Submission");
const { validateEnv } = require("../utils/env");
const { setEmailTransportForTests } = require("../services/email.service");
const { deleteAsset } = require("../services/storage.service");

const TEST_JWT_SECRET = "test_only_p4_jwt_secret_at_least_32_characters_long_01";
const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI ||
  `mongodb://127.0.0.1:27017/learnmax_p4_test_${process.pid}_${Date.now()}`;

const VALID_PNG = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
  "hex"
);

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
      tv: user.tokenVersion || 0,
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

describe("LearnMax P4 Final Hardening & Concurrency Regression Suite", () => {
  let app;
  let capturedEmails = [];
  const createdAssets = [];

  before(async () => {
    assertSafeTestMongoUri(TEST_MONGO_URI);
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.STORAGE_PROVIDER = "local";
    process.env.FRONTEND_URL = "http://localhost:5173";
    process.env.FRONTEND_APP_URL = "http://localhost:5173";

    await mongoose.connect(TEST_MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
      family: 4,
    });
    app = createApp();
  });

  beforeEach(async () => {
    capturedEmails = [];
    setEmailTransportForTests(async (mail) => {
      capturedEmails.push(mail);
      return { delivered: true };
    });

    const collections = await mongoose.connection.db.collections();
    for (const collection of collections) {
      await collection.deleteMany({});
    }
  });

  after(async () => {
    setEmailTransportForTests(null);
    for (const asset of createdAssets) {
      await deleteAsset(asset);
    }
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  it("blocks cross-teacher lesson asset reuse and refreshes signed media URLs for authorized viewers", async () => {
    const teacherA = await createTestUser({
      name: "Teacher A",
      email: "ta-p4@example.com",
      role: "teacher",
    });
    const teacherB = await createTestUser({
      name: "Teacher B",
      email: "tb-p4@example.com",
      role: "teacher",
    });
    const enrolled = await createTestUser({
      name: "Enrolled",
      email: "enr-p4@example.com",
    });
    const outsider = await createTestUser({
      name: "Outsider",
      email: "out-p4@example.com",
    });

    const courseA = await Course.create({
      title: "Course A",
      description: "Desc A",
      createdBy: teacherA._id,
      isPublished: true,
    });
    const secA = await Section.create({ title: "Sec A", course: courseA._id });
    const courseB = await Course.create({
      title: "Course B",
      description: "Desc B",
      createdBy: teacherB._id,
      isPublished: true,
    });
    const secB = await Section.create({ title: "Sec B", course: courseB._id });
    await Enrollment.create({ student: enrolled._id, course: courseA._id });

    // Teacher A uploads protected PNG scoped to lessons/<teacherA._id>/
    const uploadRes = await request(app)
      .post("/api/content/upload")
      .set("Authorization", `Bearer ${signToken(teacherA)}`)
      .attach("file", VALID_PNG, {
        filename: "diagram.png",
        contentType: "image/png",
      });
    assert.equal(uploadRes.status, 201);
    const assetA = uploadRes.body.asset;
    createdAssets.push(assetA);
    assert.ok(assetA.assetId.startsWith(`lessons/${teacherA._id}/`));

    // Teacher B CANNOT attach Teacher A's asset metadata to Course B
    const stealRes = await request(app)
      .post("/api/content/lessons")
      .set("Authorization", `Bearer ${signToken(teacherB)}`)
      .send({
        title: "Stolen Media Lesson",
        content: "Attempted reuse",
        sectionId: secB._id.toString(),
        imageAsset: assetA,
      });
    assert.equal(stealRes.status, 403);

    // Teacher A can legitimately attach their own asset
    const ownLessonRes = await request(app)
      .post("/api/content/lessons")
      .set("Authorization", `Bearer ${signToken(teacherA)}`)
      .send({
        title: "Own Media Lesson",
        content: "Valid protected image",
        sectionId: secA._id.toString(),
        imageAsset: assetA,
      });
    assert.equal(ownLessonRes.status, 201);
    const lessonId = ownLessonRes.body._id;

    // Enrolled student can refresh signed media URL; outsider gets 403
    const refreshOk = await request(app)
      .get(`/api/content/lessons/${lessonId}/media-urls`)
      .set("Authorization", `Bearer ${signToken(enrolled)}`);
    assert.equal(refreshOk.status, 200);
    assert.ok(refreshOk.body.imageUrl.includes("/api/content/media?asset="));

    const refreshDenied = await request(app)
      .get(`/api/content/lessons/${lessonId}/media-urls`)
      .set("Authorization", `Bearer ${signToken(outsider)}`);
    assert.equal(refreshDenied.status, 403);

    // Confirm signed URL actually serves the file with nosniff
    const parsedUrl = new URL(refreshOk.body.imageUrl);
    const streamRes = await request(app).get(
      `${parsedUrl.pathname}${parsedUrl.search}`
    );
    assert.equal(streamRes.status, 200);
    assert.equal(streamRes.headers["x-content-type-options"], "nosniff");
  });

  it("prevents concurrent double consumption of a single-use password reset token", async () => {
    const user = await createTestUser({
      name: "Race User",
      email: "race-reset@example.com",
    });

    await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: user.email });
    assert.equal(capturedEmails.length, 1);
    const rawToken = capturedEmails[0].text.match(/reset-password\/([a-f0-9]+)/)[1];

    const [r1, r2] = await Promise.all([
      request(app)
        .post("/api/auth/reset-password")
        .send({ token: rawToken, password: "FirstNewPassword123!" }),
      request(app)
        .post("/api/auth/reset-password")
        .send({ token: rawToken, password: "SecondNewPassword123!" }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 400]);
  });

  it("protects graded submissions from modification and validates production storage env", async () => {
    const teacher = await createTestUser({
      name: "T",
      email: "t-grade-p4@example.com",
      role: "teacher",
    });
    const student = await createTestUser({
      name: "S",
      email: "s-grade-p4@example.com",
    });
    const course = await Course.create({
      title: "Concurrency Course",
      description: "Desc",
      createdBy: teacher._id,
      isPublished: true,
    });
    await Enrollment.create({ student: student._id, course: course._id });
    const assignment = await Assignment.create({
      course: course._id,
      createdBy: teacher._id,
      title: "Task",
      instructions: "Complete task",
      dueDate: new Date(Date.now() + 86400000),
      maxMarks: 100,
      isPublished: true,
    });
    const sub = await Submission.create({
      assignment: assignment._id,
      course: course._id,
      student: student._id,
      textResponse: "Initial draft",
      status: "submitted",
    });

    await request(app)
      .patch(`/api/assignments/submissions/${sub._id}/grade`)
      .set("Authorization", `Bearer ${signToken(teacher)}`)
      .send({ marksAwarded: 92, feedback: "Great work" });

    // Resubmission cannot overwrite graded state
    const retryRes = await request(app)
      .post(`/api/assignments/${assignment._id}/submissions`)
      .set("Authorization", `Bearer ${signToken(student)}`)
      .send({ textResponse: "Attempt overwrite" });
    assert.ok(retryRes.status === 400 || retryRes.status === 409);

    const freshSub = await Submission.findById(sub._id).lean();
    assert.equal(freshSub.status, "graded");
    assert.equal(freshSub.marksAwarded, 92);

    // Health endpoint reports connected DB
    const healthRes = await request(app).get("/api/health");
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.body.database, "connected");

    // Production env validation blocks silent local storage fallback & missing Cloudinary creds
    const savedEnv = { ...process.env };
    try {
      process.env.MONGO_URI = TEST_MONGO_URI;
      process.env.JWT_SECRET = TEST_JWT_SECRET;
      process.env.NODE_ENV = "production";
      process.env.STORAGE_PROVIDER = "local";
      delete process.env.ALLOW_LOCAL_STORAGE_IN_PROD;
      assert.throws(() => validateEnv(), /cloudinary/i);

      process.env.STORAGE_PROVIDER = "cloudinary";
      delete process.env.CLOUDINARY_CLOUD_NAME;
      delete process.env.CLOUDINARY_API_KEY;
      delete process.env.CLOUDINARY_API_SECRET;
      delete process.env.CLOUDINARY_URL;
      assert.throws(() => validateEnv(), /CLOUDINARY_CLOUD_NAME/i);

      // Accepts valid CLOUDINARY_URL when separate keys are omitted
      process.env.CLOUDINARY_URL = "cloudinary://test_key:test_secret@test_cloud";
      assert.doesNotThrow(() => validateEnv());
      delete process.env.CLOUDINARY_URL;

      process.env.STORAGE_PROVIDER = "s3-invalid";
      assert.throws(() => validateEnv(), /Invalid STORAGE_PROVIDER/i);
    } finally {
      process.env = savedEnv;
    }
  });

  it("checkIndexReadiness includes Submission.{assignment, student} unique check", () => {
    const out = execFileSync(
      process.execPath,
      [path.join(__dirname, "..", "scripts", "checkIndexReadiness.js")],
      {
        env: { ...process.env, MONGO_URI: TEST_MONGO_URI },
        encoding: "utf8",
      }
    );
    const parsed = JSON.parse(out);
    assert.equal(parsed.readyForUniqueIndexes, true);
    assert.ok(
      parsed.duplicateChecks.some((c) =>
        c.constraint.includes("Submission.{assignment, student}")
      )
    );
    assert.ok(Array.isArray(parsed.existingIndexes.Submission));
  });
});
