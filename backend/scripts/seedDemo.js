const dotenv = require("dotenv");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const mongoose = require("mongoose");

const User = require("../models/User");
const Course = require("../models/Course");
const Section = require("../models/Section");
const Lesson = require("../models/Lesson");
const Quiz = require("../models/Quiz");
const Assignment = require("../models/Assignment");
const Enrollment = require("../models/Enrollment");
const Notification = require("../models/Notification");
const Certificate = require("../models/Certificate");
const { normalizeEmail, isValidEmail } = require("../utils/validation");

dotenv.config({ quiet: true });

const assertSafeDemoConfig = (config) => {
  const nodeEnv = String(config.nodeEnv || "development").toLowerCase();
  if (nodeEnv === "production") {
    throw new Error("Demo seed is strictly blocked when NODE_ENV=production.");
  }

  if (String(config.allowDemoSeed) !== "true") {
    throw new Error(
      "Set ALLOW_DEMO_SEED=true to explicitly run the demo seed script."
    );
  }

  const uri = String(config.mongoUri || "").trim();
  if (!uri) {
    throw new Error("DEMO_MONGO_URI is required.");
  }

  const lowerUri = uri.toLowerCase();
  const isLoopback =
    lowerUri.includes("127.0.0.1") || lowerUri.includes("localhost");
  const dbNameMatch = uri.match(/\/([^/?]+)(\?|$)/);
  const dbName = dbNameMatch ? dbNameMatch[1].toLowerCase() : "";

  if (!isLoopback || (!dbName.includes("demo") && !dbName.includes("test"))) {
    throw new Error(
      "DEMO_MONGO_URI must target a local (localhost/127.0.0.1) database whose name contains 'demo' or 'test'."
    );
  }

  const studentEmail = normalizeEmail(
    config.studentEmail || "student.demo@learnmax.local"
  );
  const teacherEmail = normalizeEmail(
    config.teacherEmail || "teacher.demo@learnmax.local"
  );
  const studentPassword = String(config.studentPassword || "");
  const teacherPassword = String(config.teacherPassword || "");

  if (!isValidEmail(studentEmail) || !isValidEmail(teacherEmail)) {
    throw new Error("Demo user emails must be valid email addresses.");
  }

  if (studentPassword.length < 8 || teacherPassword.length < 8) {
    throw new Error(
      "DEMO_STUDENT_PASSWORD and DEMO_TEACHER_PASSWORD must be provided via env vars and be at least 8 characters long."
    );
  }

  return {
    uri,
    studentEmail,
    teacherEmail,
    studentPassword,
    teacherPassword,
  };
};

const upsertUser = async ({ name, email, password, role }) => {
  let user = await User.findOne({ email });
  if (user) return user;

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);
  user = await User.create({
    name,
    email,
    password: hashedPassword,
    role,
    isActive: true,
    teacherRequestStatus: role === "teacher" ? "approved" : "none",
  });
  return user;
};

const upsertCourse = async ({ title, description, category, createdBy, isPublished }) => {
  let course = await Course.findOne({ title, createdBy, isDeleted: { $ne: true } });
  if (course) return course;

  course = await Course.create({
    title,
    description,
    category,
    createdBy,
    isPublished,
  });
  return course;
};

const upsertSection = async ({ course, title, order }) => {
  let section = await Section.findOne({ course, title });
  if (section) return section;
  return Section.create({ course, title, order });
};

const upsertLesson = async ({ section, title, content, order }) => {
  let lesson = await Lesson.findOne({ section, title });
  if (lesson) return lesson;
  return Lesson.create({ section, title, content, order });
};

const DEMO_COURSES = [
  {
    title: "[DEMO] Modern JavaScript Foundations",
    description:
      "Demo curriculum covering ES2023 syntax, async patterns, closures, modules, and clean problem-solving techniques for building reliable web applications.",
    category: "development",
    completeForDemoStudent: true,
    sections: [
      {
        title: "Language Core",
        lessons: [
          {
            title: "Variables, Scope & Closures",
            content:
              "Understand lexical scoping, block-scoped declarations with const/let, and how closures preserve state cleanly across function invocations.",
          },
          {
            title: "Functions, Destructuring & Modules",
            content:
              "Structure reusable code with arrow functions, parameter destructuring, default values, and ES module imports and exports.",
          },
        ],
      },
      {
        title: "Asynchronous JavaScript",
        lessons: [
          {
            title: "Promises & Async/Await",
            content:
              "Replace deeply nested callbacks with composable Promises, async/await control flow, and structured try/catch error handling.",
          },
        ],
      },
    ],
    quiz: {
      title: "[DEMO] JavaScript Core Check",
      questions: [
        {
          question: "Which declaration creates a block-scoped binding that cannot be reassigned?",
          options: ["var", "const", "function", "global"],
          correctAnswer: 1,
        },
        {
          question: "What does an async function always return?",
          options: ["A string", "An array", "A Promise", "undefined"],
          correctAnswer: 2,
        },
      ],
    },
    assignment: {
      title: "[DEMO] Build an Async Retry Utility",
      instructions:
        "Write a concise summary or attach a small script demonstrating a retry helper using async/await with bounded attempts and error propagation.",
      daysFromNow: 14,
      maxMarks: 100,
    },
  },
  {
    title: "[DEMO] Practical Data Analysis with Python",
    description:
      "Demo course introducing exploratory data analysis, data cleaning workflows, summary statistics, and clear visual storytelling using Python notebooks.",
    category: "data-science",
    completeForDemoStudent: false,
    sections: [
      {
        title: "Preparing Clean Datasets",
        lessons: [
          {
            title: "Inspecting Missing Values & Outliers",
            content:
              "Audit raw CSV datasets systematically to detect null patterns, duplicate rows, inconsistent formats, and extreme values before modeling.",
          },
          {
            title: "Grouping, Aggregating & Feature Summaries",
            content:
              "Use groupby pipelines to compute defensible KPIs, medians, quantiles, and cohort comparisons without introducing leakage.",
          },
        ],
      },
    ],
    assignment: {
      title: "[DEMO] Exploratory Analysis Brief",
      instructions:
        "Submit a short written brief outlining three data-quality checks you would run on a public housing dataset before plotting trends.",
      daysFromNow: 21,
      maxMarks: 50,
    },
  },
  {
    title: "[DEMO] Interface Design Systems Essentials",
    description:
      "Demo course focused on color tokens, typography scale, spacing rhythm, accessible contrast, and reusable component specs for product teams.",
    category: "design",
    completeForDemoStudent: false,
    sections: [
      {
        title: "Foundations & Tokens",
        lessons: [
          {
            title: "Semantic Color & Contrast Ratios",
            content:
              "Define semantic surface, border, and action tokens and verify WCAG AA contrast ratios for both text and interactive controls.",
          },
        ],
      },
    ],
  },
  {
    title: "[DEMO] Docker & Cloud Deployment Basics",
    description:
      "Demo guide covering multi-stage Dockerfiles, environment configuration, health checks, and safe zero-downtime deployment workflows.",
    category: "cloud-devops",
    completeForDemoStudent: false,
    sections: [
      {
        title: "Container Workflows",
        lessons: [
          {
            title: "Writing Lean Production Dockerfiles",
            content:
              "Leverage multi-stage builds, non-root users, and .dockerignore files to keep container images small, reproducible, and secure.",
          },
        ],
      },
    ],
  },
];

const runDemoSeed = async (rawConfig = {}) => {
  const cfg = assertSafeDemoConfig({
    nodeEnv: rawConfig.nodeEnv ?? process.env.NODE_ENV,
    allowDemoSeed: rawConfig.allowDemoSeed ?? process.env.ALLOW_DEMO_SEED,
    mongoUri: rawConfig.mongoUri ?? process.env.DEMO_MONGO_URI,
    studentEmail: rawConfig.studentEmail ?? process.env.DEMO_STUDENT_EMAIL,
    teacherEmail: rawConfig.teacherEmail ?? process.env.DEMO_TEACHER_EMAIL,
    studentPassword:
      rawConfig.studentPassword ?? process.env.DEMO_STUDENT_PASSWORD,
    teacherPassword:
      rawConfig.teacherPassword ?? process.env.DEMO_TEACHER_PASSWORD,
  });

  const ownConnection = mongoose.connection.readyState === 0;
  if (ownConnection) {
    await mongoose.connect(cfg.uri, { family: 4 });
  }

  try {
    const teacher = await upsertUser({
      name: "Demo Instructor",
      email: cfg.teacherEmail,
      password: cfg.teacherPassword,
      role: "teacher",
    });

    const student = await upsertUser({
      name: "Demo Student",
      email: cfg.studentEmail,
      password: cfg.studentPassword,
      role: "student",
    });

    const seededCourses = [];

    for (const def of DEMO_COURSES) {
      const course = await upsertCourse({
        title: def.title,
        description: def.description,
        category: def.category,
        createdBy: teacher._id,
        isPublished: true,
      });

      const lessonIds = [];
      for (let sIdx = 0; sIdx < def.sections.length; sIdx += 1) {
        const sDef = def.sections[sIdx];
        const section = await upsertSection({
          course: course._id,
          title: sDef.title,
          order: sIdx,
        });

        for (let lIdx = 0; lIdx < sDef.lessons.length; lIdx += 1) {
          const lDef = sDef.lessons[lIdx];
          const lesson = await upsertLesson({
            section: section._id,
            title: lDef.title,
            content: lDef.content,
            order: lIdx,
          });
          lessonIds.push(lesson._id);
        }
      }

      if (def.quiz) {
        const existingQuiz = await Quiz.findOne({ course: course._id });
        if (!existingQuiz) {
          await Quiz.create({
            course: course._id,
            title: def.quiz.title,
            questions: def.quiz.questions,
          });
        }
      }

      if (def.assignment) {
        const existingAssignment = await Assignment.findOne({
          course: course._id,
          title: def.assignment.title,
          isDeleted: { $ne: true },
        });
        if (!existingAssignment) {
          await Assignment.create({
            course: course._id,
            createdBy: teacher._id,
            title: def.assignment.title,
            instructions: def.assignment.instructions,
            dueDate: new Date(
              Date.now() + def.assignment.daysFromNow * 24 * 60 * 60 * 1000
            ),
            maxMarks: def.assignment.maxMarks,
            allowResubmission: true,
            isPublished: true,
          });
        }
      }

      // Enroll the demo student in the first two courses (one completed with certificate, one in progress)
      if (def.completeForDemoStudent || def.category === "data-science") {
        let enrollment = await Enrollment.findOne({
          student: student._id,
          course: course._id,
        });

        if (!enrollment) {
          const completedLessons = def.completeForDemoStudent
            ? lessonIds
            : lessonIds.slice(0, 1);
          const progress = lessonIds.length
            ? Math.round((completedLessons.length / lessonIds.length) * 100)
            : 0;
          const isCompleted = def.completeForDemoStudent && progress === 100;

          enrollment = await Enrollment.create({
            student: student._id,
            course: course._id,
            completedLessons,
            progress,
            isCompleted,
            completedAt: isCompleted ? new Date() : null,
          });
        }

        if (def.completeForDemoStudent && enrollment.isCompleted) {
          const existingCert = await Certificate.findOne({
            enrollment: enrollment._id,
          });
          if (!existingCert) {
            const verificationCode = `LMX-${crypto
              .randomBytes(4)
              .toString("hex")
              .toUpperCase()}-${crypto
              .randomBytes(4)
              .toString("hex")
              .toUpperCase()}`;

            const cert = await Certificate.create({
              verificationCode,
              enrollment: enrollment._id,
              student: student._id,
              course: course._id,
              studentNameSnapshot: student.name,
              courseTitleSnapshot: course.title,
              instructorNameSnapshot: teacher.name,
              completedAt: enrollment.completedAt || new Date(),
              issuedAt: new Date(),
            });

            enrollment.certificateIssued = true;
            enrollment.certificateUrl = `/certificates/verify/${cert.verificationCode}`;
            await enrollment.save();
          }
        }
      }

      seededCourses.push(course);
    }

    const demoAnnouncementTitle = "[DEMO] Welcome to LearnMax Sample Workspace";
    const existingNotice = await Notification.findOne({
      title: demoAnnouncementTitle,
      createdBy: teacher._id,
    });
    if (!existingNotice && seededCourses[0]) {
      await Notification.create({
        title: demoAnnouncementTitle,
        message:
          "This workspace contains clearly marked demo courses, quizzes, assignments, and a sample certificate for evaluation purposes.",
        course: seededCourses[0]._id,
        createdBy: teacher._id,
      });
    }

    return {
      coursesCount: seededCourses.length,
      teacherEmail: teacher.email,
      studentEmail: student.email,
    };
  } finally {
    if (ownConnection && mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
};

if (require.main === module) {
  runDemoSeed()
    .then((summary) => {
      console.log(
        `Demo seed completed safely: ${summary.coursesCount} demo courses ready.`
      );
    })
    .catch((err) => {
      console.error("Demo seed aborted:", err.message);
      process.exitCode = 1;
    });
}

module.exports = {
  assertSafeDemoConfig,
  runDemoSeed,
};
