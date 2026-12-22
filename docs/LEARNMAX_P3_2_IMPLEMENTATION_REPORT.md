# LearnMax LMS — Phase P3.2 Implementation Report

**Phase:** P3.2 — Professional LMS Features and Persistent Storage  
**Branch:** `main`  
**Status:** Implemented and verified via automated integration tests, live local HTTP smoke checks, lint, build, and dependency audit (uncommitted; awaiting approval before P4).  
**Test Suite:** 31 / 31 passing (`node:test` + `supertest`, 5 suites, 6.86s)  
**Frontend Quality:** ESLint 0 errors / 0 warnings; Vite production build succeeded in 2.78s  
**Security Audit:** 0 vulnerabilities reported in both `backend` and `frontend`  

---

## 1. Executive Summary

Phase P3.2 completes the remaining professional LMS capabilities on top of the P0–P3.1 foundation without redesigning the interface, introducing unnecessary dependencies, or altering production data:

- **Persistent cloud-ready media storage abstraction** supporting Cloudinary (primary production provider with `authenticated` delivery and short-lived signed URLs) and local storage (development/test with protected storage outside public `/uploads`).
- **Course categories and cover thumbnails** across the `Course` model, teacher create/edit forms, public/authenticated catalogs, student/teacher/admin course views, with `CourseArtwork` geometric fallback when no thumbnail is set or loading fails.
- **Complete Assignments and Submissions module** with owner-teacher CRUD, publish/archive controls, reference documents, student text + file submissions before deadlines, resubmission controls, grading + feedback, protected attachment downloads, and read-only admin inspection.
- **Secure Password Recovery** with SHA-256 hashed 32-byte single-use tokens, 30-minute expiration, older-token invalidation, generic anti-enumeration responses, dedicated rate limiting, SMTP delivery via `nodemailer`, and full JWT session invalidation via `tokenVersion` and `passwordChangedAt`.
- **Certificate experience polish** including a dedicated My Certificates history page (`/certificates`), Copy Code and Share Link buttons, refined print-to-PDF layout, and enhanced public verification actions.
- **Safe, idempotent Demo Seed script** (`npm run seed:demo`) with strict environment guards and `[DEMO]`-tagged sample courses, lessons, quizzes, assignments, enrollments, announcements, and a sample issued certificate.

Only two lightweight runtime dependencies were added to the backend: `cloudinary` and `nodemailer` (3 packages total in `node_modules`, 0 audit vulnerabilities).

---

## 2. Storage Architecture and Provider Configuration

Implemented in `backend/services/storage.service.js`, `backend/middleware/upload.middleware.js`, `backend/utils/fileValidation.js`, and `backend/models/schemas/mediaAsset.schema.js`.

### Provider Abstraction
- Controlled by `STORAGE_PROVIDER=local | cloudinary` (defaults to `local` for development and automated testing).
- **Staging safety:** Multer now writes incoming uploads to `backend/storage/tmp/` outside public `/uploads` so unverified files are never publicly served. Temporary staging files are always unlinked in a `finally` block regardless of upload success or failure.
- **Validation preserved & extended:**
  - Images (`thumbnailUpload`): JPG, PNG, GIF, WebP up to 5 MB with magic-byte verification.
  - Lesson media (`mediaUpload`): Images up to 10 MB, Videos (MP4, WebM, MOV) up to 50 MB with magic-byte verification.
  - Assignment & submission documents (`documentUpload`): PDF (`%PDF-`), DOCX (`PK` OOXML header), TXT (printable UTF-8 check rejecting NUL/control/binary headers), and images up to 15 MB.
- **Public vs. protected delivery:**
  - **Public assets** (course thumbnails):
    - `cloudinary`: `type: "upload"`, public `secure_url`.
    - `local`: `backend/uploads/thumbnails/<uuid>.<ext>`, served via `/uploads`.
  - **Protected assets** (lesson images/videos uploaded via `/api/content/upload`, assignment reference docs, student submission files):
    - `cloudinary`: `type: "authenticated"`, `url` stored empty, accessed via short-lived `private_download_url` (`SIGNED_URL_TTL_SECONDS`, default `300s`).
    - `local`: `backend/storage/protected/<folder>/<uuid>.<ext>` (never under `/uploads`).
      - Lesson media receives short-lived HMAC-SHA256 signed URLs (`GET /api/content/media?asset=...&exp=...&sig=...`) validated with `crypto.timingSafeEqual` so `<img>`/`<video>` tags work without exposing protected paths or public URLs.
      - Assignment and submission files download exclusively via authenticated endpoints (`GET /api/assignments/:assignmentId/attachment`, `GET /api/assignments/submissions/:submissionId/attachment`) with `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store, max-age=0`, and `Content-Disposition: attachment`.
- **Lifecycle safety:**
  - DB persistence failures trigger `deleteAsset(uploadedAsset)` rollback cleanup.
  - Replacement deletions (course thumbnails, lesson media, assignment attachments, resubmitted files) execute strictly **after** `save()` succeeds.
  - Archiving a course or assignment never deletes stored media or historical submission attachments.
  - Lesson `imageAsset` / `videoAsset` inputs are restricted to the `lessons/` namespace to prevent cross-module asset referencing.
  - Path traversal is blocked by `resolveSafeLocalPath()`.

### Verification Note for Live Cloudinary
Live Cloudinary credentials were not present in this environment. The Cloudinary provider code path (upload with `authenticated` delivery, `private_download_url` signing, and `destroy` cleanup) was verified with a mock Cloudinary client in `backend/tests/p3_2.features.test.js`. Real credential upload/signed-download testing remains for staging/P4.

---

## 3. Legacy Media Migration Strategy

Existing legacy local URLs under `/uploads/...` remain 100% compatible without destructive changes:

1. Keep `/uploads` static serving enabled for backward compatibility with pre-P3.2 lesson media URLs (including the existing committed file in `backend/uploads/`).
2. Configure `STORAGE_PROVIDER=cloudinary` and Cloudinary credentials on production hosting before uploading new media.
3. For any historical local assets worth migrating later, run a non-destructive copy script (recommended in P4):
   - Read each file from `backend/uploads/` -> upload to Cloudinary with unique `public_id` and appropriate `type` (`upload` for thumbnails, `authenticated` for lesson media).
   - Store the new asset metadata on the matching MongoDB document (`thumbnail`, `imageAsset`, `videoAsset`) while keeping the old local file untouched during verification.
   - Only remove legacy local files after verifying playback in production and confirming backups exist.

---

## 4. Assignment and Submission Architecture

Implemented across:
- `backend/models/Assignment.js`
- `backend/models/Submission.js`
- `backend/services/assignment.service.js`
- `backend/controllers/assignment.controller.js`
- `backend/routes/assignment.routes.js` (mounted at `/api/assignments`)

### Roles & Permissions
- **Teacher (course owner only):** create, edit, publish/unpublish, safely archive (`isDeleted: true`), inspect all submissions & stats, download authorized student attachments, and grade (`0 <= marksAwarded <= maxMarks`) with feedback.
- **Student (enrolled only):** list published assignments, download reference attachments, submit text response and/or supported file before deadline, update/resubmit before deadline when `allowResubmission` is true and submission is not yet graded, view own marks and feedback. Cannot modify `marksAwarded`, `feedback`, or `status`.
- **Admin (read-only):** inspect assignments (including archived courses' historical assignments/submissions), view summary stats, and download attachments. Strictly blocked (403) from creating, editing, archiving, or grading.

### Submission Lifecycle & Integrity
- Status enum: `"submitted" | "resubmitted" | "graded"`.
- Unique compound index `{ assignment: 1, student: 1 }` prevents duplicate or concurrent duplicate submissions (duplicate-key `11000` returns HTTP 409).
- Past-due submissions return HTTP 400.
- Lowering `maxMarks` below an already awarded mark is rejected (HTTP 400).
- Archiving an assignment or course uses soft-delete (`isDeleted: true`, `isPublished: false`) and preserves all submissions, grades, feedback, and attachment files.
- Assignment grading remains independent of lesson completion and certificate eligibility in this phase.

---

## 5. Database Schema and Index Changes

| Model | Added / Updated Fields | Indexes Added / Updated |
| --- | --- | --- |
| `Course` | `category` (enum from `CATEGORY_SLUGS`, default `"other"`), `thumbnail` (`mediaAssetSchema`, default `null`), `trim: true` on `title`/`description` | `{ isPublished: 1, isDeleted: 1, category: 1, createdAt: -1 }` |
| `Lesson` | `imageAsset`, `videoAsset` (`mediaAssetSchema`, default `null`), default `""` on `videoUrl` | Existing `{ section: 1, order: 1 }` preserved |
| `User` | `tokenVersion` (default `0`), `passwordChangedAt`, `resetPasswordTokenHash` (`select: false`), `resetPasswordExpiresAt` (`select: false`) | `{ resetPasswordTokenHash: 1 }` (`sparse: true`) |
| `Assignment` | `course`, `createdBy`, `title`, `instructions`, `dueDate`, `maxMarks`, `allowResubmission`, `attachment`, `isPublished`, `isDeleted`, `deletedAt`, `deletedBy` | `{ course: 1, isDeleted: 1, isPublished: 1, dueDate: 1 }`, `{ createdBy: 1, isDeleted: 1, createdAt: -1 }` |
| `Submission` | `assignment`, `course`, `student`, `textResponse`, `attachment`, `submittedAt`, `status`, `marksAwarded`, `feedback`, `gradedBy`, `gradedAt` | `{ assignment: 1, student: 1 }` (`unique: true`), `{ course: 1, student: 1 }`, `{ assignment: 1, status: 1, submittedAt: -1 }` |

No destructive migrations were executed against production data.

---

## 6. New and Modified API Endpoints

### Auth & Password Recovery
- `POST /api/auth/login` — JWT now includes `tv: user.tokenVersion` (backward-compatible with legacy tokens missing `tv`, treated as `0`).
- `POST /api/auth/forgot-password` — Dedicated rate limit (`PASSWORD_RESET_RATE_LIMIT_MAX`, default 10 / 15 min). Generates 32-byte random token, stores SHA-256 hash + 30-min expiry, invalidates previous tokens, sends email via `email.service.js`, always returns generic 200 message.
- `POST /api/auth/reset-password` — Dedicated rate limit. Validates token hash + expiry + active account + min password length (8), updates password, clears token fields, increments `tokenVersion`, sets `passwordChangedAt`.

### Course Categories & Thumbnails
- `GET /api/courses/categories` — Safe allowlisted category list (`slug`, `label`).
- `POST /api/courses` / `PUT /api/courses/:id` — Validates optional `category`.
- `GET /api/courses` / `GET /api/public/courses` / `GET /api/admin/courses` — Supports `category` filtering alongside search, sort, and pagination. Public responses return only `category`, `categoryLabel`, `thumbnailUrl` (never `assetId` or provider internals).
- `POST /api/courses/:id/thumbnail` — Teacher owner thumbnail upload (5 MB max image, magic-byte checked, replaces old asset after save).
- `DELETE /api/courses/:id/thumbnail` — Teacher owner thumbnail removal with asset cleanup.

### Protected Lesson Media
- `POST /api/content/upload` — Stores lesson media as protected and returns `{ url, asset, fileType }`.
- `GET /api/content/media` — Streams local protected lesson media only with valid unexpired HMAC signature (`asset`, `exp`, `sig`).
- `POST /api/content/lessons` / `PUT /api/content/lessons/:lessonId` / `GET /api/content/course/:courseId` — Persists `imageAsset`/`videoAsset` and generates fresh short-lived signed URLs for authorized viewers.

### Assignments & Submissions
- `GET /api/assignments/course/:courseId`
- `POST /api/assignments/course/:courseId`
- `GET /api/assignments/:assignmentId`
- `PUT /api/assignments/:assignmentId`
- `PATCH /api/assignments/:assignmentId/publish`
- `DELETE /api/assignments/:assignmentId`
- `GET /api/assignments/:assignmentId/attachment`
- `POST /api/assignments/:assignmentId/submissions`
- `GET /api/assignments/:assignmentId/submissions`
- `GET /api/assignments/submissions/:submissionId/attachment`
- `PATCH /api/assignments/submissions/:submissionId/grade`

### Admin Analytics
- `GET /api/admin/stats` — Now also includes real counts for `totalAssignments`, `totalSubmissions`, and `gradedSubmissions`.

---

## 7. Password Recovery Architecture and Security

- **Token generation:** `crypto.randomBytes(32).toString("hex")` (256 bits entropy).
- **Storage:** Only SHA-256 hash stored in `resetPasswordTokenHash` with `select: false`.
- **Expiration:** 30 minutes (`RESET_TOKEN_TTL_MINUTES = 30`).
- **Single-use & replacement:** Issuing a new request overwrites the hash/expiry (invalidating prior links). Successful reset clears both fields.
- **Anti-enumeration:** Unknown, disabled, and active accounts all receive the exact same HTTP 200 generic message.
- **Session invalidation:** `protect` middleware (`backend/middleware/auth.middleware.js`) checks `decoded.tv === user.tokenVersion` and `decoded.iat >= passwordChangedAt`. Resetting the password increments `tokenVersion` and sets `passwordChangedAt`, immediately invalidating prior JWTs.
- **Email delivery:** `backend/services/email.service.js` uses `nodemailer` when `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS` are configured; never logs raw reset tokens in production or tests; supports `setEmailTransportForTests()` for automated testing.
- **Rate limiting:** Dedicated `passwordResetLimiter` in `backend/app.js` (skipped when `NODE_ENV=test`).

---

## 8. Course Category and Thumbnail Improvements

- Shared category allowlist defined in `backend/constants/categories.js` and mirrored in `frontend/src/config/categories.js` (`development`, `data-science`, `design`, `business`, `cloud-devops`, `cybersecurity`, `other`).
- `CourseArtwork.jsx` upgraded to accept `thumbnailUrl` and `category`, rendering lazy-loaded cover images with category pill and automatically falling back to deterministic geometric artwork if omitted or if image loading fails.
- Category filtering added to `PublicCourseCatalog.jsx` and student `CourseList.jsx`.
- Thumbnails and category badges displayed consistently across `LandingPage`, `PublicCourseCatalog`, `PublicCourseDetail`, `CourseList`, `MyCourses` (student & teacher), `AdminCourses`, and `CourseDetail`.
- Teacher `CreateCourse.jsx` and `EditCourse.jsx` support category selection and thumbnail upload with preview, upload progress bar, replace, and remove controls.

---

## 9. Certificate Improvements

- Added dedicated student certificate history page (`frontend/src/pages/student/MyCertificates.jsx`) at `/certificates` with sidebar navigation in `Navbar.jsx` and "View all" link from `StudentDashboard.jsx`.
- Upgraded `Certificate.jsx` with **Copy Code**, **Share Link**, **All Certificates**, **Verify Page**, and refined print-to-PDF layout padding and mobile button wrapping.
- Upgraded `VerifyCertificate.jsx` with a **Copy Link** button alongside existing authentic/archived/unpublished notices.
- Preserved immutable historical snapshots and kept the zero-dependency print-to-PDF approach.

---

## 10. Demo Data Setup

Created `backend/scripts/seedDemo.js` (`npm run seed:demo` in `backend/package.json`):
- **Safety guards:** refuses to run when `NODE_ENV=production`, requires `ALLOW_DEMO_SEED=true`, requires `DEMO_MONGO_URI` pointing to a loopback host (`127.0.0.1` / `localhost`) whose database name contains `demo` or `test`, and requires `DEMO_STUDENT_PASSWORD` and `DEMO_TEACHER_PASSWORD` (>= 8 chars) from environment variables.
- **Idempotent sample content:** seeds 4 `[DEMO]` published courses across `development`, `data-science`, `design`, and `cloud-devops`, sections, lessons, 1 quiz, 2 assignments, 2 student enrollments (1 completed with a real verifiable certificate, 1 in progress), and 1 demo announcement. Zero fake reviews, testimonials, or production achievements.
- **Local demo DB created for verification:** `mongodb://127.0.0.1:27017/learnmax_p3_2_demo` (4 demo courses, 1 issued sample certificate, demo student/teacher/admin accounts seeded strictly locally). No production database was touched.
- **Usage example (PowerShell):**
  ```powershell
  cd backend
  $env:ALLOW_DEMO_SEED="true"
  $env:DEMO_MONGO_URI="mongodb://127.0.0.1:27017/learnmax_demo"
  $env:DEMO_STUDENT_EMAIL="student.demo@learnmax.local"
  $env:DEMO_STUDENT_PASSWORD="<your-demo-password>"
  $env:DEMO_TEACHER_EMAIL="teacher.demo@learnmax.local"
  $env:DEMO_TEACHER_PASSWORD="<your-demo-password>"
  npm run seed:demo
  ```

---

## 11. Frontend Integration Changes

### New Files
- `frontend/src/config/categories.js`
- `frontend/src/api/assignmentApi.js`
- `frontend/src/pages/auth/ForgotPassword.jsx`
- `frontend/src/pages/auth/ResetPassword.jsx`
- `frontend/src/pages/course/CourseAssignments.jsx`
- `frontend/src/pages/student/MyCertificates.jsx`

### Updated Files
- `frontend/src/App.jsx` — lazy routes for `/forgot-password`, `/reset-password/:token`, `/certificates`, `/courses/:courseId/assignments`, `/teacher/course/:courseId/assignments`, `/admin/course/:courseId/assignments`.
- `frontend/src/api/authApi.js`, `courseApi.js`, `contentApi.js`
- `frontend/src/components/common/Navbar.jsx` — student Certificates link.
- `frontend/src/components/ui/CourseArtwork.jsx` — thumbnail + category support with fallback.
- `frontend/src/pages/auth/Login.jsx` — Forgot password link.
- `frontend/src/pages/public/LandingPage.jsx`, `PublicCourseCatalog.jsx`, `PublicCourseDetail.jsx`, `VerifyCertificate.jsx`
- `frontend/src/pages/student/CourseList.jsx`, `CourseDetail.jsx`, `MyCourses.jsx`, `Certificate.jsx`
- `frontend/src/pages/dashboard/StudentDashboard.jsx`
- `frontend/src/pages/teacher/CreateCourse.jsx`, `EditCourse.jsx`, `MyCourses.jsx`
- `frontend/src/pages/admin/AdminCourses.jsx`
- `frontend/src/pages/course/CourseContent.jsx` — stores `imageAsset`/`videoAsset` and adds Assignments links.

All new and updated UI components reuse the P3.1 CSS tokens (`--lmx-*`, `.lmx-card`, `.lmx-input`, `.lmx-btn-*`) and shared components (`PageHeader`, `Badge`, `ConfirmModal`, `StateBlocks`).

---

## 12. Automated Test Results

Command: `cd backend; npm test`

- **Result:** **31 / 31 passed** (`0` failed, `0` cancelled, `0` skipped; duration `6.86s`)
- `p0.security.test.js`: 14 / 14 passed
- `p1.workflows.test.js`: 5 / 5 passed
- `p2.architecture.test.js`: 5 / 5 passed
- `p3_1.public_and_ordering.test.js`: 2 / 2 passed
- `p3_2.features.test.js`: **5 / 5 passed**, covering:
  1. Storage abstraction temp cleanup, mocked Cloudinary upload/signed URL/destroy, and local HMAC signed URL verification (including tampered/expired rejections).
  2. Course category validation, spoofed image magic-byte rejection, PNG thumbnail upload/removal, public catalog category filtering without leaking `assetId`, and invalid filter rejection.
  3. Full assignment lifecycle: ownership, admin read-only enforcement, draft hiding, enrollment checks, past-due rejection, PDF/TXT protected downloads with `nosniff` + `attachment`, student mark-forgery stripping, unique submission constraint, grading validation, graded submission lock, and archive preservation of historical submissions & files.
  4. Password recovery: generic anti-enumeration responses, hashed token storage, invalidation of older tokens, single-use enforcement, session invalidation via `tokenVersion`, login with new vs old password, and expired token rejection.
  5. Demo seed safety guards (`production`, missing opt-in, remote URI) and strict two-run idempotency.

Backend syntax check across all JS files (`node --check` excluding `node_modules`): **passed**.

---

## 13. Browser Verification and Live HTTP Smoke Checks

### Live Browser Verification (Blocked by Local Chrome Debugging Setup)
Attempted live browser verification via the `browser` subagent against `http://localhost:5173`. The subagent could not connect because Chrome remote debugging was not active on this machine:
- Error: `Could not find DevToolsActivePort for chrome at C:\Users\nikul\AppData\Local\Google\Chrome\User Data\DevToolsActivePort` (`ENOENT`).
- **Status:** **Not browser-verified in this session.** No browser screenshots or responsive overflow measurements (`360px`/`768px`/`1440px`) are claimed.
- **How to run once enabled:** Open Chrome, enable remote debugging at `chrome://inspect/#remote-debugging`, and re-run the browser QA flow against `learnmax_p3_2_demo`. (Note: start Vite via `npm run dev` with `VITE_API_BASE_URL=http://localhost:5001/api` — avoid passing a bare `5173` positional argument after PowerShell consumes `--`.)

### Live HTTP Smoke Checks (Passed against running `server.js` + `learnmax_p3_2_demo`)
- `GET http://localhost:5001/api/public/stats` → `{"publishedCourses":4,"activeInstructors":1,"certificatesIssued":1}`
- `GET http://localhost:5001/api/public/courses?category=development` → 1 course (`[DEMO] Modern JavaScript Foundations`)
- `POST http://localhost:5001/api/auth/login` (demo student) → token issued
- `GET http://localhost:5001/api/certificates/my` → returned `LMX-CEADD649-D821A0D4`
- `GET http://localhost:5001/api/certificates/verify/LMX-CEADD649-D821A0D4` → `valid: true`
- `POST http://localhost:5001/api/auth/forgot-password` → generic anti-enumeration message returned

Both temporary background daemon processes were cleanly stopped after checks completed.

---

## 14. Build, Lint and Dependency Audit Results

- **Frontend ESLint (`cd frontend; npm run lint`):** 0 errors, 0 warnings.
- **Frontend Production Build (`cd frontend; npm run build`):** ✓ built in `2.78s` (178 modules).
  - Entry JS: `index-DFdPD5_y.js` `323.00 kB` (`107.07 kB` gzip)
  - Entry CSS: `index-CXpj9ifY.css` `39.55 kB` (`7.77 kB` gzip)
  - New lazy chunks: `CourseAssignments` `18.79 kB` (`5.66 kB` gzip), `MyCertificates` `3.37 kB` (`1.43 kB` gzip), `ForgotPassword` `2.58 kB` (`1.21 kB` gzip), `ResetPassword` `3.55 kB` (`1.43 kB` gzip), `categories` `0.42 kB` (`0.25 kB` gzip).
- **Dependency Audits (`npm audit --audit-level=low`):**
  - `backend`: **0 vulnerabilities**
  - `frontend`: **0 vulnerabilities**

---

## 15. Required Environment Variables

Updated in `backend/.env.example`:

- **Storage:** `STORAGE_PROVIDER` (`local` or `cloudinary`), `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER`, `SIGNED_URL_TTL_SECONDS`.
- **Password Recovery & Email:** `FRONTEND_APP_URL`, `PASSWORD_RESET_RATE_LIMIT_MAX`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`.
- **Demo Seed (local/isolated only):** `ALLOW_DEMO_SEED`, `DEMO_MONGO_URI`, `DEMO_STUDENT_EMAIL`, `DEMO_STUDENT_PASSWORD`, `DEMO_TEACHER_EMAIL`, `DEMO_TEACHER_PASSWORD`.

No secrets were printed, modified in `.env`, or committed to Git.

---

## 16. Remaining Blockers and Deployment Precautions

1. **Live browser QA pending** — Chrome DevTools remote debugging was unavailable; run full interactive checks across 360px, 768px, and 1440px before production release.
2. **Live Cloudinary & SMTP verification pending** — Configure real credentials in staging/production and verify thumbnail upload, authenticated lesson media/assignment downloads, and password reset email delivery.
3. **Minor deprecation warning observed on server startup** — `express-rate-limit` logs `WRN_ERL_DEPRECATED_DEFAULT_EXPORT` (default export deprecated in next major version; switch to `const { rateLimit } = require("express-rate-limit")` during P4).
4. **Legacy `backend/uploads/` file** — Pre-existing committed media remains untouched; untrack future uploads via `.gitignore` in P4 after migrating/verifying cloud storage.
5. **Production index rollout** — Keep `MONGOOSE_AUTO_INDEX=false` in production until `npm run db:check-indexes` confirms zero duplicates on existing data before applying unique indexes (including new `{ assignment, student }`).
6. **Git state** — All P3.2 changes remain uncommitted on `main` as requested.

---

## 17. P3.2 Completion Checklist

- [x] Storage abstraction supporting Cloudinary + local dev/test with temp cleanup & rollback deletion
- [x] Protected media delivery (signed Cloudinary URLs + HMAC signed local URLs + authorized attachment streams)
- [x] Legacy `/uploads` compatibility preserved & non-destructive migration strategy documented
- [x] Course categories, thumbnail upload/replace/remove, validation, indexes, and `CourseArtwork` fallback
- [x] Category filtering on public and authenticated course catalogs
- [x] Full Assignments & Submissions backend + frontend module (teacher, student, admin read-only)
- [x] Secure password recovery (hashed single-use tokens, expiry, anti-enumeration, rate limit, session invalidation, SMTP)
- [x] Certificate history page, copy code, share link, and print-to-PDF polish
- [x] Safe, idempotent demo seed script with environment guards
- [x] All 31 backend integration tests passing (26 prior + 5 new P3.2)
- [x] Frontend ESLint clean, production build passing, 0 npm vulnerabilities
- [~] Live browser verification & 360/768/1440px screenshots (blocked by Chrome remote debugging setup; documented honestly)
- [~] Live Cloudinary & SMTP credential verification (mocked/local verified; requires staging credentials in P4)

---

## 18. Recommended Next Steps for P4

1. Enable Chrome remote debugging (or Playwright CI smoke tests) to execute full browser QA & responsive screenshot verification across all three roles.
2. Provision staging Cloudinary and SMTP credentials and verify end-to-end cloud upload, signed downloads, and password reset emails.
3. Fix the `express-rate-limit` named import deprecation warning, add `backend/uploads/` & `backend/storage/` rules to `backend/.gitignore` (after backup), and complete `README.md` + architecture documentation.
4. Set up GitHub Actions CI (backend syntax + `node:test`, frontend lint + build, `npm audit`) and run production pre-flight checklist (`db:check-indexes`, env validation, Render/Vercel CORS & `trust proxy` smoke tests).

---

*Stopping here as requested. Awaiting your approval before starting Phase P4 — Final Testing, CI/CD and Production Release.*
