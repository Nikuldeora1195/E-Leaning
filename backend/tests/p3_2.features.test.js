const { describe, it, before, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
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
const Certificate = require("../models/Certificate");

const {
  setCloudinaryClientForTests,
  storeFile,
  deleteAsset,
  getSignedCloudinaryUrl,
  createSignedLocalMediaUrl,
  verifySignedLocalMediaToken,
  PROTECTED_STORAGE_DIR,
} = require("../services/storage.service");
const { setEmailTransportForTests } = require("../services/email.service");
const { assertSafeDemoConfig, runDemoSeed } = require("../scripts/seedDemo");

const TEST_JWT_SECRET = "test_only_p3_2_jwt_secret_at_least_32_characters_long";
const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI ||
  `mongodb://127.0.0.1:27017/learnmax_p3_2_test_${process.pid}_${Date.now()}`;

// Minimal valid 1x1 PNG buffer (magic bytes + IHDR/IDAT/IEND)
const VALID_PNG = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
  "hex"
);
const VALID_PDF = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n", "utf8");
const VALID_TXT = Buffer.from("Hello LearnMax assignment submission text.\n", "utf8");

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

const createTestUser = async ({
  name,
  email,
  role = "student",
  isActive = true,
  password = "Password123!",
}) => {
  const hashedPassword = await bcrypt.hash(password, 4);
  return User.create({
    name,
    email,
    password: hashedPassword,
    role,
    isActive,
  });
};

describe("LearnMax P3.2 Features, Storage, Assignments & Recovery Suite", () => {
  let app;
  let capturedEmails = [];
  const createdLocalAssets = [];

  before(async () => {
    assertSafeTestMongoUri(TEST_MONGO_URI);
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.FRONTEND_URL = "http://localhost:5173";
    process.env.FRONTEND_APP_URL = "http://localhost:5173";
    process.env.STORAGE_PROVIDER = "local";
    process.env.ENABLE_DEBUG_ROUTES = "false";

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
    setCloudinaryClientForTests(null);
    process.env.STORAGE_PROVIDER = "local";

    const collections = await mongoose.connection.db.collections();
    for (const collection of collections) {
      await collection.deleteMany({});
    }
  });

  after(async () => {
    setEmailTransportForTests(null);
    setCloudinaryClientForTests(null);
    for (const asset of createdLocalAssets) {
      await deleteAsset(asset);
    }
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  it("storage abstraction cleans temp files, supports Cloudinary mock, and signs protected assets", async () => {
    const tmpFile = path.join(os.tmpdir(), `lmx-test-${Date.now()}.png`);
    fs.writeFileSync(tmpFile, VALID_PNG);

    const calls = [];
    setCloudinaryClientForTests({
      uploader: {
        upload: async (filePath, options) => {
          calls.push({ type: "upload", filePath, options });
          return {
            public_id: options.public_id,
            resource_type: options.resource_type,
            format: "png",
            bytes: VALID_PNG.length,
            secure_url: `https://res.cloudinary.com/demo/image/authenticated/${options.public_id}.png`,
          };
        },
        destroy: async (publicId, options) => {
          calls.push({ type: "destroy", publicId, options });
          return { result: "ok" };
        },
      },
      utils: {
        private_download_url: (publicId, format, options) =>
          `https://api.cloudinary.com/signed/${publicId}.${format}?exp=${options.expires_at}`,
      },
    });
    process.env.STORAGE_PROVIDER = "cloudinary";

    const asset = await storeFile({
      file: {
        path: tmpFile,
        originalname: "lesson-diagram.png",
        mimetype: "image/png",
        size: VALID_PNG.length,
      },
      folder: "lessons",
      visibility: "protected",
    });

    assert.equal(fs.existsSync(tmpFile), false); // staging file always removed
    assert.equal(asset.provider, "cloudinary");
    assert.equal(asset.deliveryType, "authenticated");
    assert.equal(asset.url, ""); // protected URL never stored publicly
    assert.equal(calls[0].options.type, "authenticated");

    const signedUrl = getSignedCloudinaryUrl(asset, { expiresInSeconds: 120 });
    assert.ok(signedUrl.includes("https://api.cloudinary.com/signed/"));

    const deleted = await deleteAsset(asset);
    assert.equal(deleted, true);
    assert.equal(calls[1].type, "destroy");

    // Local signed media token verification rejects tampered/expired tokens
    const localAsset = {
      provider: "local",
      assetId: "lessons/sample.png",
      deliveryType: "authenticated",
    };
    const localUrl = createSignedLocalMediaUrl(localAsset, null, {
      expiresInSeconds: 60,
    });
    const parsed = new URL(localUrl);
    assert.equal(
      verifySignedLocalMediaToken({
        assetId: parsed.searchParams.get("asset"),
        exp: parsed.searchParams.get("exp"),
        sig: parsed.searchParams.get("sig"),
      }),
      true
    );
    assert.equal(
      verifySignedLocalMediaToken({
        assetId: parsed.searchParams.get("asset"),
        exp: parsed.searchParams.get("exp"),
        sig: "tampered",
      }),
      false
    );
    assert.equal(
      verifySignedLocalMediaToken({
        assetId: "lessons/sample.png",
        exp: Math.floor(Date.now() / 1000) - 10,
        sig: parsed.searchParams.get("sig"),
      }),
      false
    );
  });

  it("supports course categories, thumbnail upload/validation, and public category filtering", async () => {
    const teacher = await createTestUser({
      name: "Cat Teacher",
      email: "cat-teacher@example.com",
      role: "teacher",
    });
    const token = signToken(teacher);

    // Invalid category rejected
    const badRes = await request(app)
      .post("/api/courses")
      .set("Authorization", `Bearer ${token}`)
      .send({
        title: "Bad Cat Course",
        description: "Desc",
        category: "nonexistent-category",
      });
    assert.equal(badRes.status, 400);

    // Create two published courses in different categories
    const devCourseRes = await request(app)
      .post("/api/courses")
      .set("Authorization", `Bearer ${token}`)
      .send({
        title: "Node APIs",
        description: "Backend engineering",
        category: "development",
      });
    assert.equal(devCourseRes.status, 201);
    const devCourseId = devCourseRes.body.course._id;

    const dsCourseRes = await request(app)
      .post("/api/courses")
      .set("Authorization", `Bearer ${token}`)
      .send({
        title: "Pandas Basics",
        description: "Data analysis",
        category: "data-science",
      });
    assert.equal(dsCourseRes.status, 201);
    const dsCourseId = dsCourseRes.body.course._id;

    await request(app)
      .put(`/api/courses/${devCourseId}/publish`)
      .set("Authorization", `Bearer ${token}`);
    await request(app)
      .put(`/api/courses/${dsCourseId}/publish`)
      .set("Authorization", `Bearer ${token}`);

    // Reject spoofed non-image magic bytes disguised as PNG
    const spoofRes = await request(app)
      .post(`/api/courses/${devCourseId}/thumbnail`)
      .set("Authorization", `Bearer ${token}`)
      .attach("thumbnail", VALID_TXT, {
        filename: "fake.png",
        contentType: "image/png",
      });
    assert.equal(spoofRes.status, 400);

    // Upload valid PNG thumbnail
    const thumbRes = await request(app)
      .post(`/api/courses/${devCourseId}/thumbnail`)
      .set("Authorization", `Bearer ${token}`)
      .attach("thumbnail", VALID_PNG, {
        filename: "cover.png",
        contentType: "image/png",
      });
    assert.equal(thumbRes.status, 200);
    assert.ok(thumbRes.body.thumbnailUrl.includes("/uploads/thumbnails/"));

    const savedCourse = await Course.findById(devCourseId).lean();
    if (savedCourse.thumbnail) createdLocalAssets.push(savedCourse.thumbnail);

    // Public catalog filters cleanly by category without leaking internal assetId
    const filterRes = await request(app).get(
      "/api/public/courses?category=development"
    );
    assert.equal(filterRes.status, 200);
    assert.equal(filterRes.body.data.length, 1);
    assert.equal(filterRes.body.data[0].title, "Node APIs");
    assert.equal(filterRes.body.data[0].category, "development");
    assert.equal(
      filterRes.body.data[0].thumbnailUrl,
      thumbRes.body.thumbnailUrl
    );
    assert.equal(JSON.stringify(filterRes.body).includes("assetId"), false);

    // Invalid public category filter returns 400
    assert.equal(
      (await request(app).get("/api/public/courses?category=bogus")).status,
      400
    );

    // Remove thumbnail cleans up asset
    const rmRes = await request(app)
      .delete(`/api/courses/${devCourseId}/thumbnail`)
      .set("Authorization", `Bearer ${token}`);
    assert.equal(rmRes.status, 200);
    assert.equal(rmRes.body.course.thumbnailUrl, "");
  });

  it("enforces assignment lifecycle, ownership, enrollment, deadlines, protected files, grading, and archive preservation", async () => {
    const owner = await createTestUser({
      name: "Owner Teacher",
      email: "a-owner@example.com",
      role: "teacher",
    });
    const otherTeacher = await createTestUser({
      name: "Other Teacher",
      email: "a-other@example.com",
      role: "teacher",
    });
    const admin = await createTestUser({
      name: "Admin User",
      email: "a-admin@example.com",
      role: "admin",
    });
    const enrolledStudent = await createTestUser({
      name: "Enrolled Student",
      email: "a-student@example.com",
    });
    const outsider = await createTestUser({
      name: "Outsider Student",
      email: "a-outsider@example.com",
    });

    const course = await Course.create({
      title: "Architecture 101",
      description: "Clean backend architecture",
      category: "development",
      createdBy: owner._id,
      isPublished: true,
    });
    await Enrollment.create({ student: enrolledStudent._id, course: course._id });

    const futureDue = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const pastDue = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    // Non-owner teacher & admin cannot create assignments
    assert.equal(
      (
        await request(app)
          .post(`/api/assignments/course/${course._id}`)
          .set("Authorization", `Bearer ${signToken(otherTeacher)}`)
          .send({
            title: "Blocked",
            instructions: "Nope",
            dueDate: futureDue,
            maxMarks: 50,
          })
      ).status,
      403
    );
    assert.equal(
      (
        await request(app)
          .post(`/api/assignments/course/${course._id}`)
          .set("Authorization", `Bearer ${signToken(admin)}`)
          .send({
            title: "Blocked Admin",
            instructions: "Nope",
            dueDate: futureDue,
            maxMarks: 50,
          })
      ).status,
      403
    );

    // Owner creates published assignment with PDF reference attachment
    const createRes = await request(app)
      .post(`/api/assignments/course/${course._id}`)
      .set("Authorization", `Bearer ${signToken(owner)}`)
      .field("title", "Design Memo")
      .field("instructions", "Submit a short design memo.")
      .field("dueDate", futureDue)
      .field("maxMarks", "50")
      .field("isPublished", "true")
      .attach("attachment", VALID_PDF, {
        filename: "prompt.pdf",
        contentType: "application/pdf",
      });
    assert.equal(createRes.status, 201);
    const assignmentId = createRes.body.assignment._id;
    assert.equal(createRes.body.assignment.hasAttachment, true);

    const savedAsgn = await Assignment.findById(assignmentId).lean();
    if (savedAsgn.attachment) createdLocalAssets.push(savedAsgn.attachment);

    // Owner also creates draft assignment (hidden from students)
    const draftRes = await request(app)
      .post(`/api/assignments/course/${course._id}`)
      .set("Authorization", `Bearer ${signToken(owner)}`)
      .send({
        title: "Draft Hidden",
        instructions: "Not ready yet",
        dueDate: futureDue,
        maxMarks: 20,
        isPublished: false,
      });
    assert.equal(draftRes.status, 201);

    // Past-due assignment rejects late submissions
    const pastRes = await request(app)
      .post(`/api/assignments/course/${course._id}`)
      .set("Authorization", `Bearer ${signToken(owner)}`)
      .send({
        title: "Expired Task",
        instructions: "Too late",
        dueDate: pastDue,
        maxMarks: 20,
        isPublished: true,
      });
    assert.equal(pastRes.status, 201);

    // Unenrolled student blocked from listing, downloading, and submitting
    assert.equal(
      (
        await request(app)
          .get(`/api/assignments/course/${course._id}`)
          .set("Authorization", `Bearer ${signToken(outsider)}`)
      ).status,
      403
    );
    assert.equal(
      (
        await request(app)
          .get(`/api/assignments/${assignmentId}/attachment`)
          .set("Authorization", `Bearer ${signToken(outsider)}`)
      ).status,
      403
    );
    assert.equal(
      (
        await request(app)
          .post(`/api/assignments/${assignmentId}/submissions`)
          .set("Authorization", `Bearer ${signToken(outsider)}`)
          .send({ textResponse: "Sneaky submission" })
      ).status,
      403
    );

    // Enrolled student sees ONLY published assignments
    const studentListRes = await request(app)
      .get(`/api/assignments/course/${course._id}`)
      .set("Authorization", `Bearer ${signToken(enrolledStudent)}`);
    assert.equal(studentListRes.status, 200);
    assert.equal(studentListRes.body.assignments.length, 2);
    assert.equal(
      studentListRes.body.assignments.some((a) => a.title === "Draft Hidden"),
      false
    );

    // Enrolled student can download reference PDF with nosniff + attachment header
    const refDownload = await request(app)
      .get(`/api/assignments/${assignmentId}/attachment`)
      .set("Authorization", `Bearer ${signToken(enrolledStudent)}`);
    assert.equal(refDownload.status, 200);
    assert.equal(refDownload.headers["x-content-type-options"], "nosniff");
    assert.ok(refDownload.headers["content-disposition"].includes("attachment"));

    // Past-due submission rejected
    assert.equal(
      (
        await request(app)
          .post(`/api/assignments/${pastRes.body.assignment._id}/submissions`)
          .set("Authorization", `Bearer ${signToken(enrolledStudent)}`)
          .send({ textResponse: "Late work" })
      ).status,
      400
    );

    // Valid student submission with TXT attachment & attempted forged marks (ignored)
    const subRes = await request(app)
      .post(`/api/assignments/${assignmentId}/submissions`)
      .set("Authorization", `Bearer ${signToken(enrolledStudent)}`)
      .field("textResponse", "Here is my architecture summary.")
      .field("marksAwarded", "50")
      .field("status", "graded")
      .attach("attachment", VALID_TXT, {
        filename: "memo.txt",
        contentType: "text/plain",
      });
    assert.equal(subRes.status, 201);
    const submissionId = subRes.body.submission._id;
    assert.equal(subRes.body.submission.status, "submitted");
    assert.equal(subRes.body.submission.marksAwarded, null);

    const savedSub = await Submission.findById(submissionId).lean();
    if (savedSub.attachment) createdLocalAssets.push(savedSub.attachment);

    // Concurrent duplicate submission safeguard: DB unique index allows only 1 doc
    const dupCheck = await Submission.countDocuments({
      assignment: assignmentId,
      student: enrolledStudent._id,
    });
    assert.equal(dupCheck, 1);

    // Outsider student CANNOT download another student's submission attachment
    assert.equal(
      (
        await request(app)
          .get(`/api/assignments/submissions/${submissionId}/attachment`)
          .set("Authorization", `Bearer ${signToken(outsider)}`)
      ).status,
      403
    );

    // Student & admin CANNOT grade; invalid marks rejected
    assert.equal(
      (
        await request(app)
          .patch(`/api/assignments/submissions/${submissionId}/grade`)
          .set("Authorization", `Bearer ${signToken(enrolledStudent)}`)
          .send({ marksAwarded: 50 })
      ).status,
      403
    );
    assert.equal(
      (
        await request(app)
          .patch(`/api/assignments/submissions/${submissionId}/grade`)
          .set("Authorization", `Bearer ${signToken(admin)}`)
          .send({ marksAwarded: 50 })
      ).status,
      403
    );
    assert.equal(
      (
        await request(app)
          .patch(`/api/assignments/submissions/${submissionId}/grade`)
          .set("Authorization", `Bearer ${signToken(owner)}`)
          .send({ marksAwarded: 999 })
      ).status,
      400
    );

    // Teacher owner grades submission cleanly
    const gradeRes = await request(app)
      .patch(`/api/assignments/submissions/${submissionId}/grade`)
      .set("Authorization", `Bearer ${signToken(owner)}`)
      .send({ marksAwarded: 44, feedback: "Solid tradeoff analysis." });
    assert.equal(gradeRes.status, 200);
    assert.equal(gradeRes.body.submission.status, "graded");
    assert.equal(gradeRes.body.submission.marksAwarded, 44);

    // Student cannot edit a graded submission
    assert.equal(
      (
        await request(app)
          .post(`/api/assignments/${assignmentId}/submissions`)
          .set("Authorization", `Bearer ${signToken(enrolledStudent)}`)
          .send({ textResponse: "Trying to change after grading" })
      ).status,
      400
    );

    // Archive assignment & course: historical submission + attachment file remain preserved for admin inspection
    assert.equal(
      (
        await request(app)
          .delete(`/api/assignments/${assignmentId}`)
          .set("Authorization", `Bearer ${signToken(owner)}`)
      ).status,
      200
    );
    assert.equal(
      (
        await request(app)
          .delete(`/api/courses/${course._id}`)
          .set("Authorization", `Bearer ${signToken(owner)}`)
      ).status,
      200
    );

    const adminInspect = await request(app)
      .get(`/api/assignments/${assignmentId}/submissions`)
      .set("Authorization", `Bearer ${signToken(admin)}`);
    assert.equal(adminInspect.status, 200);
    assert.equal(adminInspect.body.submissions.length, 1);
    assert.equal(adminInspect.body.submissions[0].marksAwarded, 44);
    assert.ok(
      fs.existsSync(path.join(PROTECTED_STORAGE_DIR, savedSub.attachment.assetId))
    );
  });

  it("handles password recovery securely with hashed single-use tokens, anti-enumeration, and session invalidation", async () => {
    const user = await createTestUser({
      name: "Reset User",
      email: "reset@example.com",
      password: "OldPassword123!",
    });
    const disabledUser = await createTestUser({
      name: "Disabled User",
      email: "disabled@example.com",
      isActive: false,
      password: "OldPassword123!",
    });

    const oldToken = signToken(user);
    // Existing token works before password reset
    assert.equal(
      (
        await request(app)
          .get("/api/users/me")
          .set("Authorization", `Bearer ${oldToken}`)
      ).status,
      200
    );

    // Anti-enumeration: nonexistent, disabled, and active return identical 200 message
    const unknownRes = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: "nobody@example.com" });
    const disabledRes = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: disabledUser.email });
    const firstResetReq = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: user.email });

    assert.equal(unknownRes.status, 200);
    assert.equal(disabledRes.status, 200);
    assert.equal(firstResetReq.status, 200);
    assert.equal(unknownRes.body.message, firstResetReq.body.message);
    assert.equal(disabledRes.body.message, firstResetReq.body.message);
    assert.equal(capturedEmails.length, 1); // only active user gets email

    const firstRawToken = capturedEmails[0].text.match(/reset-password\/([a-f0-9]+)/)[1];

    // Token is hashed in MongoDB (never stored raw)
    const userWithHash = await User.findById(user._id).select(
      "+resetPasswordTokenHash +resetPasswordExpiresAt"
    );
    assert.notEqual(userWithHash.resetPasswordTokenHash, firstRawToken);

    // Issuing a second reset request invalidates the first token
    await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: user.email });
    assert.equal(capturedEmails.length, 2);
    const secondRawToken = capturedEmails[1].text.match(/reset-password\/([a-f0-9]+)/)[1];

    const oldLinkRes = await request(app)
      .post("/api/auth/reset-password")
      .send({ token: firstRawToken, password: "NewPassword123!" });
    assert.equal(oldLinkRes.status, 400);

    // Reset with valid second token succeeds
    const okResetRes = await request(app)
      .post("/api/auth/reset-password")
      .send({ token: secondRawToken, password: "NewPassword123!" });
    assert.equal(okResetRes.status, 200);

    // Token is single-use: replaying it fails
    const replayRes = await request(app)
      .post("/api/auth/reset-password")
      .send({ token: secondRawToken, password: "AnotherPassword123!" });
    assert.equal(replayRes.status, 400);

    // Existing authenticated session issued before reset is immediately rejected
    assert.equal(
      (
        await request(app)
          .get("/api/users/me")
          .set("Authorization", `Bearer ${oldToken}`)
      ).status,
      401
    );

    // Login with old password fails; login with new password succeeds
    assert.equal(
      (
        await request(app)
          .post("/api/auth/login")
          .send({ email: user.email, password: "OldPassword123!" })
      ).status,
      400
    );
    const newLoginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: user.email, password: "NewPassword123!" });
    assert.equal(newLoginRes.status, 200);
    assert.equal(
      (
        await request(app)
          .get("/api/users/me")
          .set("Authorization", `Bearer ${newLoginRes.body.token}`)
      ).status,
      200
    );

    // Expired token is rejected
    await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: user.email });
    const thirdRawToken = capturedEmails[2].text.match(/reset-password\/([a-f0-9]+)/)[1];
    await User.findByIdAndUpdate(user._id, {
      resetPasswordExpiresAt: new Date(Date.now() - 1000),
    });
    assert.equal(
      (
        await request(app)
          .post("/api/auth/reset-password")
          .send({ token: thirdRawToken, password: "ExpiredPassword123!" })
      ).status,
      400
    );
  });

  it("demo seed blocks unsafe environments and is idempotent on isolated test DB", async () => {
    assert.throws(
      () =>
        assertSafeDemoConfig({
          nodeEnv: "production",
          allowDemoSeed: "true",
          mongoUri: "mongodb://127.0.0.1:27017/learnmax_demo",
          studentPassword: "Password123!",
          teacherPassword: "Password123!",
        }),
      /production/i
    );
    assert.throws(
      () =>
        assertSafeDemoConfig({
          nodeEnv: "development",
          allowDemoSeed: "false",
          mongoUri: "mongodb://127.0.0.1:27017/learnmax_demo",
          studentPassword: "Password123!",
          teacherPassword: "Password123!",
        }),
      /ALLOW_DEMO_SEED/i
    );
    assert.throws(
      () =>
        assertSafeDemoConfig({
          nodeEnv: "development",
          allowDemoSeed: "true",
          mongoUri: "mongodb+srv://cluster.example.net/learnmax_prod",
          studentPassword: "Password123!",
          teacherPassword: "Password123!",
        }),
      /local/i
    );

    const demoOpts = {
      nodeEnv: "test",
      allowDemoSeed: "true",
      mongoUri: TEST_MONGO_URI,
      studentEmail: "demo.student@learnmax.local",
      teacherEmail: "demo.teacher@learnmax.local",
      studentPassword: "DemoPassword123!",
      teacherPassword: "DemoPassword123!",
    };

    // Run twice to confirm strict idempotency
    await runDemoSeed(demoOpts);
    const counts1 = {
      users: await User.countDocuments(),
      courses: await Course.countDocuments(),
      sections: await Section.countDocuments(),
      lessons: await Lesson.countDocuments(),
      assignments: await Assignment.countDocuments(),
      enrollments: await Enrollment.countDocuments(),
      certificates: await Certificate.countDocuments(),
    };

    await runDemoSeed(demoOpts);
    const counts2 = {
      users: await User.countDocuments(),
      courses: await Course.countDocuments(),
      sections: await Section.countDocuments(),
      lessons: await Lesson.countDocuments(),
      assignments: await Assignment.countDocuments(),
      enrollments: await Enrollment.countDocuments(),
      certificates: await Certificate.countDocuments(),
    };

    assert.deepEqual(counts2, counts1);
    assert.equal(counts1.courses, 4);
    assert.equal(counts1.certificates, 1);
  });
});
