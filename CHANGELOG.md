# Changelog

All notable changes to LearnMax LMS are documented in this file.

## [2.0.0-rc.1] — Release Candidate (Phases P0–P4)

### Security & Hardening (P0, P3.2, P4)
- Enforced student-only public registration with teacher access request workflow.
- Set `select: false` on `User.password` and password reset fields; live DB checks in `protect` middleware (`role`, `isActive`, `tokenVersion`, `passwordChangedAt`).
- Prevented admin self-disable, self-demotion, and removal of the last active administrator.
- Stripped quiz answer keys from student-facing endpoints and enforced course ownership and enrollment across courses, sections, lessons, quizzes, announcements, assignments, and certificates.
- Added Helmet, explicit CORS allowlist, trusted proxy support, rate limiting (with named `express-rate-limit` import), startup env validation, magic-byte file verification, and randomized filenames.
- Isolated lesson media uploads per teacher namespace (`lessons/<teacherId>/`) and added `GET /api/content/lessons/:lessonId/media-urls` for short-lived signed URL refresh.
- Made password reset token consumption and assignment resubmission-vs-grading guards atomic to prevent concurrent race conditions.
- Blocked silent fallback to ephemeral local storage in production without explicit opt-in.

### Core Workflows & Data Integrity (P1–P2)
- Completed admin moderation dashboard, user/teacher-request management, and read-only course/assignment inspection.
- Implemented safe soft-delete (`isDeleted`) for courses and assignments preserving enrollments, submissions, and issued certificates.
- Replaced unverified client-side certificates with persistent server-issued `Certificate` records, immutable snapshots, and public `/certificates/verify/:code` verification.
- Added unique database indexes (`Enrollment.{student, course}`, `Quiz.course`, `Review.{student, course}`, `Certificate`, `Submission.{assignment, student}`), read-only `GET /api/enroll/my-courses`, MongoDB aggregations, and server-side pagination/search/sorting.
- Extracted MVC + Service layer and consolidated frontend API modules and reusable role-aware layout.

### UI/UX & Professional Features (P3.1–P3.2)
- Added public landing page, public course catalog with category filtering/search/sort/pagination, and syllabus preview.
- Redesigned auth pages, student/teacher/admin dashboards, and modular two-column course learning workspace with section/lesson ordering.
- Added Cloudinary-ready storage abstraction with authenticated delivery and local protected fallback outside `/uploads`.
- Added course categories and cover thumbnails with deterministic `CourseArtwork` fallback.
- Built complete Assignments & Submissions module (teacher CRUD/grading, student submit/resubmit/feedback, admin read-only).
- Implemented secure Forgot Password / Reset Password flow with SMTP (`nodemailer`) and session invalidation.
- Added `/certificates` student history page, Copy Code / Share Link controls, and safe idempotent `npm run seed:demo` script.

### Testing, CI/CD & Documentation (P4)
- Expanded backend integration suite to 35 passing `node:test` + `supertest` tests.
- Added Vitest + React Testing Library frontend test suite (11 passing tests).
- Verified 27 interactive Playwright browser QA checks across desktop (`1440px`), tablet (`768px`), and mobile (`360px`) with screenshots in `docs/screenshots/`.
- Fixed 360px horizontal overflow on `StudentDashboard`/`StatCard`, `[DEMO]` initials in `CourseArtwork`, pluralization in `PublicCourseCatalog`, and route scroll reset in `CourseContent`.
- Added graceful server shutdown (`SIGTERM`/`SIGINT`), DB-aware `/api/health`, `migrateLegacyMedia.js` (dry-run default), upgraded `checkIndexReadiness.js`, hardened `.gitignore`, GitHub Actions CI (`.github/workflows/ci.yml`), rewritten `README.md`, and complete technical docs under `docs/`.
