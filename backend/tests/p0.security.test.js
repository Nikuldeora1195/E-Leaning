const { describe, it, before, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const fs = require("fs");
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
const QuizAttempt = require("../models/QuizAttempt");
const Notification = require("../models/Notification");

const TEST_JWT_SECRET = "test_only_jwt_secret_at_least_32_characters_long_12345";
const DEFAULT_TEST_DB = `mongodb://127.0.0.1:27017/learnmax_p0_test_${process.pid}_${Date.now()}`;
const TEST_MONGO_URI = process.env.TEST_MONGO_URI || DEFAULT_TEST_DB;

const assertSafeTestMongoUri = (uri) => {
  const parsed = new URL(uri);
  const host = parsed.hostname;
  const dbName = parsed.pathname.replace(/^\//, "");
  const isLocal = host === "127.0.0.1" || host === "localhost";
  const isTestDb = /test/i.test(dbName);

  if (!isLocal || !isTestDb) {
    throw new Error(
      `Refusing to run tests against non-isolated database URI (host=${host}, db=${dbName})`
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

const hasPasswordField = (value) => {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(hasPasswordField);
  if (Object.prototype.hasOwnProperty.call(value, "password")) return true;
  return Object.values(value).some(hasPasswordField);
};

describe("LearnMax P0 Security & Authorization Regression Suite", () => {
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

  it("public registration ignores client role and cannot create admin/teacher", async () => {
    const adminAttempt = await request(app).post("/api/auth/register").send({
      name: "Attacker Admin",
      email: "ATTACKER@Example.com",
      password: "StrongPassword1!",
      role: "admin",
    });

    assert.equal(adminAttempt.status, 201);
    const created = await User.findById(adminAttempt.body.userId);
    assert.equal(created.role, "student");
    assert.equal(created.email, "attacker@example.com");
    assert.equal(created.teacherRequestStatus, "none");

    const teacherRequest = await request(app).post("/api/auth/register").send({
      name: "Teacher Applicant",
      email: "applicant@example.com",
      password: "StrongPassword1!",
      role: "teacher",
      teacherAccessRequested: true,
    });

    assert.equal(teacherRequest.status, 201);
    const applicant = await User.findById(teacherRequest.body.userId);
    assert.equal(applicant.role, "student");
    assert.equal(applicant.teacherRequestStatus, "requested");
  });

  it("disabled users cannot log in or use existing valid JWTs", async () => {
    const user = await createTestUser({
      name: "Disabled Student",
      email: "disabled@example.com",
      isActive: false,
    });
    const token = signToken(user);

    const loginRes = await request(app).post("/api/auth/login").send({
      email: "disabled@example.com",
      password: "Password123!",
    });
    assert.equal(loginRes.status, 403);
    assert.equal(loginRes.body.token, undefined);

    const apiRes = await request(app)
      .get("/api/users/me")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(apiRes.status, 403);
  });

  it("deleted users cannot continue accessing protected APIs", async () => {
    const user = await createTestUser({
      name: "Temp Student",
      email: "temp@example.com",
    });
    const token = signToken(user);

    await User.findByIdAndDelete(user._id);

    const res = await request(app)
      .get("/api/users/me")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(res.status, 401);
  });

  it("revoked role immediately blocks privileged APIs even with old JWT", async () => {
    const admin = await createTestUser({
      name: "Admin",
      email: "admin@example.com",
      role: "admin",
    });
    const teacher = await createTestUser({
      name: "Demoted Teacher",
      email: "teacher@example.com",
      role: "teacher",
    });

    const staleTeacherToken = signToken(teacher);
    const adminToken = signToken(admin);

    const demoteRes = await request(app)
      .put(`/api/admin/users/${teacher._id}/role`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "student" });
    assert.equal(demoteRes.status, 200);
    assert.equal(hasPasswordField(demoteRes.body), false);

    const createCourseRes = await request(app)
      .post("/api/courses")
      .set("Authorization", `Bearer ${staleTeacherToken}`)
      .send({ title: "Blocked Course", description: "Should fail" });
    assert.equal(createCourseRes.status, 403);
  });

  it("password change works with select:false and password hashes never appear in API responses", async () => {
    const admin = await createTestUser({
      name: "Admin One",
      email: "admin1@example.com",
      role: "admin",
    });
    const requester = await createTestUser({
      name: "Pending Teacher",
      email: "pending@example.com",
      role: "student",
      teacherRequestStatus: "requested",
    });

    const adminToken = signToken(admin);

    const loginRes = await request(app).post("/api/auth/login").send({
      email: "admin1@example.com",
      password: "Password123!",
    });
    assert.equal(loginRes.status, 200);
    assert.equal(hasPasswordField(loginRes.body), false);

    const profileRes = await request(app)
      .get("/api/users/me")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(profileRes.status, 200);
    assert.equal(hasPasswordField(profileRes.body), false);

    const updatePassRes = await request(app)
      .put("/api/users/me")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        currentPassword: "Password123!",
        newPassword: "NewStrongPassword1!",
      });
    assert.equal(updatePassRes.status, 200);
    assert.equal(hasPasswordField(updatePassRes.body), false);

    const newLoginRes = await request(app).post("/api/auth/login").send({
      email: "admin1@example.com",
      password: "NewStrongPassword1!",
    });
    assert.equal(newLoginRes.status, 200);

    const usersRes = await request(app)
      .get("/api/admin/users")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(usersRes.status, 200);
    assert.equal(hasPasswordField(usersRes.body), false);

    const reviewRes = await request(app)
      .put(`/api/admin/users/${requester._id}/teacher-request`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ action: "approve" });
    assert.equal(reviewRes.status, 200);
    assert.equal(hasPasswordField(reviewRes.body), false);

    const statusRes = await request(app)
      .put(`/api/admin/users/${requester._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(statusRes.status, 200);
    assert.equal(hasPasswordField(statusRes.body), false);

    const roleRes = await request(app)
      .put(`/api/admin/users/${requester._id}/role`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "student" });
    assert.equal(roleRes.status, 200);
    assert.equal(hasPasswordField(roleRes.body), false);
  });

  it("admin self-disable, self-demotion, last-admin removal, and invalid roles are prevented", async () => {
    const admin = await createTestUser({
      name: "Sole Admin",
      email: "sole@example.com",
      role: "admin",
    });
    const adminToken = signToken(admin);

    const selfDisable = await request(app)
      .put(`/api/admin/users/${admin._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(selfDisable.status, 400);

    const selfDemote = await request(app)
      .put(`/api/admin/users/${admin._id}/role`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "student" });
    assert.equal(selfDemote.status, 400);

    const invalidRole = await request(app)
      .put(`/api/admin/users/${admin._id}/role`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "superadmin" });
    assert.equal(invalidRole.status, 400);

    // Demoting another admin when two active admins exist succeeds
    const admin2 = await createTestUser({
      name: "Second Admin",
      email: "admin2@example.com",
      role: "admin",
    });
    const demoteOther = await request(app)
      .put(`/api/admin/users/${admin2._id}/role`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "student" });
    assert.equal(demoteOther.status, 200);
    assert.equal(demoteOther.body.user.role, "student");
  });

  it("student quiz responses never expose correctAnswer while teacher owner and admin can read it", async () => {
    const admin = await createTestUser({
      name: "Admin",
      email: "admin@example.com",
      role: "admin",
    });
    const teacher = await createTestUser({
      name: "Teacher A",
      email: "ta@example.com",
      role: "teacher",
    });
    const student = await createTestUser({
      name: "Student A",
      email: "sa@example.com",
      role: "student",
    });
    const unenrolled = await createTestUser({
      name: "Student B",
      email: "sb@example.com",
      role: "student",
    });

    const course = await Course.create({
      title: "JS Basics",
      description: "Core JS",
      createdBy: teacher._id,
      isPublished: true,
    });
    await Enrollment.create({ student: student._id, course: course._id });

    const quiz = await Quiz.create({
      course: course._id,
      title: "JS Quiz",
      passingScore: 50,
      questions: [
        { question: "2 + 2 = ?", options: ["3", "4", "5"], correctAnswer: 1 },
        {
          question: "typeof null?",
          options: ["object", "null", "undefined"],
          correctAnswer: 0,
        },
      ],
    });

    const studentRes = await request(app)
      .get(`/api/quizzes/course/${course._id}`)
      .set("Authorization", `Bearer ${signToken(student)}`);
    assert.equal(studentRes.status, 200);
    for (const q of studentRes.body.questions) {
      assert.equal(q.correctAnswer, undefined);
      assert.equal(Object.prototype.hasOwnProperty.call(q, "correctAnswer"), false);
    }

    const unenrolledView = await request(app)
      .get(`/api/quizzes/course/${course._id}`)
      .set("Authorization", `Bearer ${signToken(unenrolled)}`);
    assert.equal(unenrolledView.status, 403);

    const unenrolledSubmit = await request(app)
      .post("/api/quizzes/submit")
      .set("Authorization", `Bearer ${signToken(unenrolled)}`)
      .send({ quizId: quiz._id.toString(), answers: [1, 0] });
    assert.equal(unenrolledSubmit.status, 403);

    const teacherRes = await request(app)
      .get(`/api/quizzes/course/${course._id}`)
      .set("Authorization", `Bearer ${signToken(teacher)}`);
    assert.equal(teacherRes.status, 200);
    assert.equal(teacherRes.body.questions[0].correctAnswer, 1);

    const adminRes = await request(app)
      .get(`/api/quizzes/course/${course._id}`)
      .set("Authorization", `Bearer ${signToken(admin)}`);
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.body.questions[0].correctAnswer, 1);

    const badCount = await request(app)
      .post("/api/quizzes/submit")
      .set("Authorization", `Bearer ${signToken(student)}`)
      .send({ quizId: quiz._id.toString(), answers: [1] });
    assert.equal(badCount.status, 400);

    const badIndex = await request(app)
      .post("/api/quizzes/submit")
      .set("Authorization", `Bearer ${signToken(student)}`)
      .send({ quizId: quiz._id.toString(), answers: [1, 9] });
    assert.equal(badIndex.status, 400);

    const goodSubmit = await request(app)
      .post("/api/quizzes/submit")
      .set("Authorization", `Bearer ${signToken(student)}`)
      .send({ quizId: quiz._id.toString(), answers: [1, 2] });
    assert.equal(goodSubmit.status, 200);
    assert.equal(goodSubmit.body.score, 1);
    assert.equal(goodSubmit.body.total, 2);
    assert.equal(goodSubmit.body.percentage, 50);
    assert.equal(goodSubmit.body.passed, true);

    const attempts = await QuizAttempt.find({ student: student._id });
    assert.equal(attempts.length, 1);
  });

  it("teachers cannot modify another teacher's quiz or course", async () => {
    const teacherA = await createTestUser({
      name: "Teacher A",
      email: "a@example.com",
      role: "teacher",
    });
    const teacherB = await createTestUser({
      name: "Teacher B",
      email: "b@example.com",
      role: "teacher",
    });
    const courseA = await Course.create({
      title: "Course A",
      description: "Owned by A",
      createdBy: teacherA._id,
      isPublished: true,
    });
    await Quiz.create({
      course: courseA._id,
      title: "Quiz A",
      passingScore: 60,
      questions: [{ question: "Q1?", options: ["A", "B"], correctAnswer: 0 }],
    });

    const tokenB = signToken(teacherB);

    assert.equal(
      (
        await request(app)
          .put(`/api/courses/${courseA._id}`)
          .set("Authorization", `Bearer ${tokenB}`)
          .send({ title: "Hijacked" })
      ).status,
      403
    );

    assert.equal(
      (
        await request(app)
          .post("/api/quizzes")
          .set("Authorization", `Bearer ${tokenB}`)
          .send({
            courseId: courseA._id.toString(),
            title: "Hijacked Quiz",
            questions: [{ question: "Q?", options: ["X", "Y"], correctAnswer: 1 }],
          })
      ).status,
      403
    );

    assert.equal(
      (
        await request(app)
          .delete(`/api/quizzes/course/${courseA._id}`)
          .set("Authorization", `Bearer ${tokenB}`)
      ).status,
      403
    );

    assert.equal(
      (
        await request(app)
          .get(`/api/quizzes/course/${courseA._id}`)
          .set("Authorization", `Bearer ${tokenB}`)
      ).status,
      403
    );

    assert.equal(
      (
        await request(app)
          .post("/api/content/sections")
          .set("Authorization", `Bearer ${tokenB}`)
          .send({ title: "Injected", courseId: courseA._id.toString() })
      ).status,
      403
    );
  });

  it("unpublished courses and unenrolled lessons are protected; admin has read-only access", async () => {
    const admin = await createTestUser({
      name: "Admin",
      email: "admin@example.com",
      role: "admin",
    });
    const teacher = await createTestUser({
      name: "Teacher",
      email: "t@example.com",
      role: "teacher",
    });
    const student = await createTestUser({
      name: "Student",
      email: "s@example.com",
      role: "student",
    });

    const draftCourse = await Course.create({
      title: "Draft Course",
      description: "Hidden",
      createdBy: teacher._id,
      isPublished: false,
    });
    const publishedCourse = await Course.create({
      title: "Pub Course",
      description: "Public",
      createdBy: teacher._id,
      isPublished: true,
    });
    const section = await Section.create({
      title: "Intro",
      course: publishedCourse._id,
    });
    await Lesson.create({
      title: "Lesson 1",
      content: "Secret content",
      section: section._id,
    });

    const studentToken = signToken(student);
    const adminToken = signToken(admin);

    assert.equal(
      (
        await request(app)
          .get(`/api/courses/${draftCourse._id}`)
          .set("Authorization", `Bearer ${studentToken}`)
      ).status,
      404
    );

    assert.equal(
      (
        await request(app)
          .get(`/api/content/course/${publishedCourse._id}`)
          .set("Authorization", `Bearer ${studentToken}`)
      ).status,
      403
    );

    assert.equal(
      (
        await request(app)
          .get(`/api/courses/${draftCourse._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      200
    );

    assert.equal(
      (
        await request(app)
          .get(`/api/content/course/${publishedCourse._id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
      200
    );

    assert.equal(
      (
        await request(app)
          .post("/api/content/sections")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ title: "No Write", courseId: publishedCourse._id.toString() })
      ).status,
      403
    );
  });

  it("students cannot forge completion progress or generate another student's certificate", async () => {
    const teacher = await createTestUser({
      name: "Teacher",
      email: "t@example.com",
      role: "teacher",
    });
    const studentA = await createTestUser({
      name: "Student A",
      email: "sa@example.com",
      role: "student",
    });
    const studentB = await createTestUser({
      name: "Student B",
      email: "sb@example.com",
      role: "student",
    });

    const course = await Course.create({
      title: "Security 101",
      description: "Learn security",
      createdBy: teacher._id,
      isPublished: true,
    });
    const section = await Section.create({ title: "S1", course: course._id });
    const lesson1 = await Lesson.create({
      title: "L1",
      content: "C1",
      section: section._id,
    });
    const lesson2 = await Lesson.create({
      title: "L2",
      content: "C2",
      section: section._id,
    });

    const enrollmentA = await Enrollment.create({
      student: studentA._id,
      course: course._id,
    });

    const tokenA = signToken(studentA);
    const tokenB = signToken(studentB);

    const forgeProgress = await request(app)
      .put(`/api/enroll/progress/${enrollmentA._id}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ progress: 100 });
    assert.equal(forgeProgress.status, 403);

    const earlyCert = await request(app)
      .post(`/api/certificates/${enrollmentA._id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(earlyCert.status, 400);

    const l1Res = await request(app)
      .put(`/api/enroll/lesson/${lesson1._id}/complete`)
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(l1Res.status, 200);
    assert.equal(l1Res.body.progress, 50);

    const doneRes = await request(app)
      .put(`/api/enroll/lesson/${lesson2._id}/complete`)
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(doneRes.status, 200);
    assert.equal(doneRes.body.progress, 100);
    assert.equal(doneRes.body.isCompleted, true);

    const stolenCert = await request(app)
      .post(`/api/certificates/${enrollmentA._id}`)
      .set("Authorization", `Bearer ${tokenB}`);
    assert.equal(stolenCert.status, 403);

    const validCert = await request(app)
      .post(`/api/certificates/${enrollmentA._id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    assert.ok(validCert.status === 200 || validCert.status === 201);
    assert.equal(validCert.body.certificate.verified, true);
    assert.match(validCert.body.certificate.verificationCode, /^LMX-[A-F0-9]{8}-[A-F0-9]{8}$/);
    assert.equal(validCert.body.certificate.certificateUrl, undefined);
  });

  it("announcements enforce course ownership and enrollment scoping", async () => {
    const teacherA = await createTestUser({
      name: "Teacher A",
      email: "ta@example.com",
      role: "teacher",
    });
    const teacherB = await createTestUser({
      name: "Teacher B",
      email: "tb@example.com",
      role: "teacher",
    });
    const enrolled = await createTestUser({
      name: "Enrolled",
      email: "en@example.com",
      role: "student",
    });
    const outsider = await createTestUser({
      name: "Outsider",
      email: "out@example.com",
      role: "student",
    });

    const courseA = await Course.create({
      title: "Private Course A",
      description: "Desc",
      createdBy: teacherA._id,
      isPublished: true,
    });
    await Enrollment.create({ student: enrolled._id, course: courseA._id });

    const spoofPost = await request(app)
      .post("/api/notifications")
      .set("Authorization", `Bearer ${signToken(teacherB)}`)
      .send({
        title: "Spoof",
        message: "Should be blocked",
        course: courseA._id.toString(),
      });
    assert.equal(spoofPost.status, 403);

    await Notification.create({
      title: "Global News",
      message: "For everyone",
      createdBy: teacherA._id,
    });
    await request(app)
      .post("/api/notifications")
      .set("Authorization", `Bearer ${signToken(teacherA)}`)
      .send({
        title: "Course A Only",
        message: "Enrolled only",
        course: courseA._id.toString(),
      });

    const enrolledFeed = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${signToken(enrolled)}`);
    assert.equal(enrolledFeed.status, 200);
    const enrolledTitles = enrolledFeed.body.map((n) => n.title).sort();
    assert.deepEqual(enrolledTitles, ["Course A Only", "Global News"]);

    const outsiderFeed = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${signToken(outsider)}`);
    assert.equal(outsiderFeed.status, 200);
    assert.deepEqual(
      outsiderFeed.body.map((n) => n.title),
      ["Global News"]
    );
  });

  it("CORS rejects unknown vercel.app origin, Helmet headers set, debug routes disabled", async () => {
    const corsRes = await request(app)
      .get("/api/health")
      .set("Origin", "https://evil-attacker.vercel.app");
    assert.equal(corsRes.status, 403);

    const okRes = await request(app)
      .get("/api/health")
      .set("Origin", "https://learnmax.example.com");
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers["x-content-type-options"], "nosniff");
    assert.equal(okRes.headers["cross-origin-resource-policy"], "cross-origin");
    assert.equal(
      okRes.headers["access-control-allow-origin"],
      "https://learnmax.example.com"
    );

    assert.equal((await request(app).get("/api/protected")).status, 404);
    assert.equal((await request(app).get("/api/role-test/admin")).status, 404);
  });

  it("spoofed file upload with invalid magic bytes is rejected and removed", async () => {
    const teacher = await createTestUser({
      name: "Teacher",
      email: "uploader@example.com",
      role: "teacher",
    });
    const uploadsDir = path.join(__dirname, "..", "uploads");
    const beforeFiles = fs.existsSync(uploadsDir)
      ? fs.readdirSync(uploadsDir)
      : [];

    const res = await request(app)
      .post("/api/content/upload")
      .set("Authorization", `Bearer ${signToken(teacher)}`)
      .attach("file", Buffer.from("<script>alert(1)</script>"), {
        filename: "fake.png",
        contentType: "image/png",
      });

    assert.equal(res.status, 400);
    const afterFiles = fs.existsSync(uploadsDir)
      ? fs.readdirSync(uploadsDir)
      : [];
    assert.deepEqual(afterFiles, beforeFiles);
  });

  it("orphaned section/lesson after course deletion fails safely with 404", async () => {
    const teacher = await createTestUser({
      name: "Teacher",
      email: "orphan@example.com",
      role: "teacher",
    });
    const course = await Course.create({
      title: "Temp",
      description: "Deleted",
      createdBy: teacher._id,
    });
    const section = await Section.create({ title: "S1", course: course._id });
    const lesson = await Lesson.create({
      title: "L1",
      content: "C1",
      section: section._id,
    });

    await Course.findByIdAndDelete(course._id);

    const token = signToken(teacher);
    assert.equal(
      (
        await request(app)
          .put(`/api/content/sections/${section._id}`)
          .set("Authorization", `Bearer ${token}`)
          .send({ title: "Updated" })
      ).status,
      404
    );

    assert.equal(
      (
        await request(app)
          .delete(`/api/content/lessons/${lesson._id}`)
          .set("Authorization", `Bearer ${token}`)
      ).status,
      404
    );
  });
});
