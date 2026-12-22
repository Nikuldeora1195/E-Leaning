# LearnMax Codebase Audit Report

**Date:** December 22, 2026  
**Auditor Role:** Senior MERN Stack Software Engineer & Technical Auditor  
**Repository:** `c:\Users\nikul\OneDrive\Desktop\E-Leaning` (Git branch: `main`, HEAD: `017f1a4`)  
**Scope:** Investigation-only audit. No application code, Git history, environment files, or production data were modified.

> **Working Tree Note:** Before this audit began, `frontend/src/App.jsx` already had an uncommitted modification removing 237 lines of commented-out legacy routing code. That file was left untouched.

---

## Executive Summary

LearnMax already has a working MERN skeleton covering authentication, course CRUD, section/lesson authoring, media uploads, enrollment, lesson-based progress calculation, quizzes with attempt history, reviews, teacher analytics, announcements, and basic admin management. The frontend builds cleanly with Vite (`BUILD_EXIT=0`) and passes ESLint with 0 errors and 1 warning; all backend JavaScript files pass `node --check`.

However, **the codebase is not yet secure or portfolio-ready**. Several **critical** security vulnerabilities (instant admin self-registration via `role` mass assignment, disabled users retaining full login/JWT access, leaked quiz answer keys, fake client-side certificates, and missing ownership checks on quizzes and certificates), **broken/disconnected workflows** (admin redirection loops to `/login`, unreachable course detail/review pages, missing unpublish UI, stale role/status state in AdminUsers, broken `togglePublishCourse` endpoint), **database/API flaws** (no unique enrollment index, write-on-GET in `getMyCourses`, non-cascading course deletion, missing validation, raw password hashes returned by admin endpoints), **deployment hazards** (wildcard `*.vercel.app` CORS with credentials, ephemeral Render disk storage for uploads, potential HTTP mixed-content upload URLs behind proxy, committed 436 KB video file), and **zero automated tests** need to be addressed in priority order.

**Recommended Fix Sequence:** `P0 Security & Critical Bugs` → `P1 Core & Admin Workflow Fixes` → `P2 Architecture, DB & Performance` → `P3 UI/UX & Portfolio Value` → `P4 Testing, Docs & Deployment Readiness`.

---

## 1. Current Project Architecture & Technology Stack

### 1.1 Technology Stack

| Layer | Technologies & Versions (Installed) | Notes |
| --- | --- | --- |
| **Frontend** | React `19.2.4`, Vite `7.3.1`, React Router `7.13.0`, Axios `1.13.3`, Tailwind CSS `4.1.18` (`@tailwindcss/postcss`), `jwt-decode` `4.0.0`, `react-hot-toast` `2.6.0` | `lucide-react` `0.562.0` is installed in `frontend/package.json` but never imported. |
| **Backend** | Node.js, Express `5.2.1`, Mongoose `9.2.1`, `bcryptjs` `3.0.3`, `jsonwebtoken` `9.0.3`, `cors` `2.8.6`, `dotenv` `17.2.4`, `multer` `2.1.1` | `mongodb` `7.0.0` is declared directly in `backend/package.json` but unused directly (Mongoose bundles it). |
| **Database** | MongoDB via Mongoose | Local URI in `backend/.env.example`; production URI via `MONGO_URI`. |
| **Media Storage** | Local disk (`backend/uploads/`) served via `express.static` | Ephemeral on Render free/standard dynos. |
| **Deployment** | Frontend: Vercel (`frontend/vercel.json` SPA rewrite); Backend: Render | No CI/CD pipeline (`.github/` contains only `.keep`). |
| **Root Package** | `package.json` (`name: "eduvillage"`) | Contains misplaced dependencies (`tailwindcss` `4.2.2`, `@tailwindcss/postcss`, `postcss`, `autoprefixer`, `react-hot-toast`). |

### 1.2 Folder Structure & Module Map

```text
E-Leaning/
├── backend/
│   ├── config/db.js                  # Mongoose connection helper
│   ├── controllers/                  # 11 files (assignment.controller.js is empty)
│   ├── middleware/                   # auth, role, upload, error
│   ├── models/                       # 11 Mongoose models (Assignment, Submission unused)
│   ├── routes/                       # 14 route files (assignment.routes.js empty; 2 test routes live)
│   ├── uploads/                      # Contains committed 436 KB MP4 video
│   ├── server.js                     # Express app setup, CORS, static uploads, routes
│   ├── .env.example / .gitignore     # .gitignore omits uploads/
│   └── package.json
├── frontend/
│   ├── public/                       # learnmax.png, vite.svg
│   ├── src/
│   │   ├── api/                      # 13 Axios wrapper files (significant duplication)
│   │   ├── components/
│   │   │   ├── admin/                # Unused legacy AdminSidebar & StatCard
│   │   │   ├── app/                  # StudentLayout, TeacherLayout, AdminLayout, unused DashboardLayout
│   │   │   ├── common/               # Navbar (actually a sidebar!), Footer
│   │   │   ├── protected/            # ProtectedRoute
│   │   │   └── ui/                   # Unused legacy Card & StatCard
│   │   ├── context/                  # AuthContext, AuthProvider
│   │   ├── pages/
│   │   │   ├── account/              # ProfileSettings
│   │   │   ├── admin/                # AdminDashboard, AdminUsers, AdminCourses
│   │   │   ├── auth/                 # Login, Register, unused AuthBase & AuthLayout
│   │   │   ├── course/               # CourseContent (785 lines), AddSection
│   │   │   ├── dashboard/            # StudentDashboard, TeacherDashboard
│   │   │   ├── student/              # CourseList, MyCourses, CourseDetail, CourseReviewsSection,
│   │   │   │                         # QuizPage, QuizSection, Certificate, Announcements
│   │   │   ├── teacher/              # MyCourses, CreateCourse, EditCourse, Students,
│   │   │   │                         # CreateQuiz, CreateAnnouncement
│   │   │   └── NotFound.jsx
│   │   ├── styles/theme.css          # Fully commented out
│   │   ├── utils/usePageTitle.js
│   │   ├── App.jsx / main.jsx        # Active entry point
│   │   └── index.js / App.css        # Unused CRA entry / empty CSS
│   ├── vercel.json / vite.config.js / tailwind.config.js / eslint.config.js
│   └── package.json
├── docs/                             # Existing docs + this audit report
└── resources/                        # Legacy CivoraX internship links/tutorials
```

### 1.3 Communication Flow

```mermaid
flowchart LR
    UI["React SPA (Vite / Vercel)"] -->|"Axios + Bearer JWT (localStorage)"| API["Express 5 API (Render)"]
    API -->|"CORS (*.vercel.app + FRONTEND_URL)"| MW["auth.middleware -> role.middleware"]
    MW --> CTRL["Controllers"]
    CTRL -->|"Mongoose 9"| DB[("MongoDB")]
    API -->|"Multer diskStorage"| DISK["backend/uploads (ephemeral)"]
    UI -->|"GET /uploads/<file>"| DISK
```

### 1.4 Architectural Weaknesses, Duplication & Dead Assets

1. **Duplicate API modules** across `frontend/src/api/`:
   - `enrollCourse` (`courseApi.js:7`) vs `enrollInCourse` (`enrollmentApi.js:4`)
   - `getMyEnrollments` (`courseApi.js:11`) vs `getMyEnrollments` (`enrollmentApi.js:9`)
   - `getTeacherCourses` (`courseApi.js:15`) vs `getMyCourses` (`teacherCourseApi.js:9`)
   - `getCourseById` (`courseDetailApi.js:3`) vs `getCourseById` (`teacherCourseApi.js:20`)
   - `getCourseStudents` (`courseStudentsApi.js:3`) vs `getCourseStudents` (`teacherCourseApi.js:29`)
2. **No backend service/validation layer:** Controllers directly handle HTTP parsing, validation, authorization, business logic, and Mongoose queries.
3. **Near-identical layout shells:** `StudentLayout.jsx`, `TeacherLayout.jsx`, and `AdminLayout.jsx` are byte-for-byte identical except for component name.
4. **Unused/legacy files carrying old branding (`EduVillage` / `Civora Nexus`):**
   - `frontend/src/components/admin/adminSidebar.jsx` (references `EduVillage`)
   - `frontend/src/components/admin/StatCard.jsx`
   - `frontend/src/components/ui/StatCard.jsx`
   - `frontend/src/components/ui/Card.jsx`
   - `frontend/src/components/app/DashboardLayout.jsx`
   - `frontend/src/pages/auth/AuthBase.jsx` (references `EduVillage`)
   - `frontend/src/pages/auth/AuthLayout.jsx` (references `Civora Nexus`)
   - `frontend/src/index.js`, `frontend/src/App.css`, `frontend/src/styles/theme.css`
   - `backend/controllers/assignment.controller.js` (empty), `backend/routes/assignment.routes.js` (empty), `backend/models/Assignment.js`, `backend/models/Submission.js`
   - `backend/routes/protected.routes.js` and `backend/routes/role-test.routes.js` (debug routes mounted in production at `backend/server.js:68-69`).
5. **Unnecessary dependencies:**
   - Root `package.json`: `@tailwindcss/postcss`, `tailwindcss`, `autoprefixer`, `postcss`, `react-hot-toast`.
   - `backend/package.json`: `mongodb` (unused directly; Mongoose manages it).
   - `frontend/package.json`: `lucide-react` (unused; all UI icons are text/emojis or omitted).
   - `frontend/vite.config.js`: contains misplaced Tailwind keys (`content`, `theme`) inside `defineConfig()`.

---

## 2. Existing Feature Inventory

| Feature | Role(s) | Status | Notes / Key Gaps |
| --- | --- | --- | --- |
| Registration & Login | All | **Partially Implemented (Critical Security Flaw)** | Works functionally, but `role` mass assignment allows admin self-registration, disabled users can still log in, and no input validation/email normalization exists. |
| Logout & Session Expiry | All | **Partially Implemented** | Client clears `localStorage` and intercepts 401s, but no server-side revocation/refresh tokens; JWT claims become stale after profile/role edits. |
| Teacher Access Request | Student → Admin | **Partially Implemented** | Registration stores `teacherRequestStatus: "requested"`; admin approve/reject works on backend, but `AdminUsers` doesn't sync request status on manual role change, and `ProfileSettings` always shows `"none"` until saved. |
| Role-Based Dashboards | Student, Teacher, Admin | **Partially Implemented** | Student and Teacher dashboards work. Admin dashboard displays hardcoded `completionRate: 65` and outdated "Next Admin Steps" text. |
| Course Creation & Editing | Teacher | **Fully Implemented (Minor Issues)** | Works end-to-end; lacks validation, unpublish UI, draft preview link, and `setTimeout` cleanup. |
| Course Publishing / Unpublishing | Teacher | **Partially Implemented** | Publishing works via `PUT /api/courses/:id/publish`. Unpublishing has no UI button, and `courseApi.js:20` calls a non-existent `PATCH /courses/:id/publish`. |
| Sections & Lessons CRUD | Teacher | **Partially Implemented** | Works inside `CourseContent.jsx` (785-line monolith). Deleting section/lesson doesn't recalculate enrollment progress or clean up media; updating lesson without media URLs wipes them. |
| Media Uploads (Image & Video) | Teacher | **Partially Implemented (Risky)** | Multer disk upload works locally, but ephemeral on Render, trusts client MIME header only, weak filename sanitization, and `req.protocol` may emit `http://` behind proxy. |
| Course Browsing & Enrollment | Student | **Partially Implemented** | Browse & enroll work, but `CourseList` doesn't show already-enrolled status, doesn't link to `/courses/:id`, and backend has no unique `{ student, course }` index. |
| Learning Workspace & Progress Tracking | Student | **Partially Implemented (Security Flaw)** | Lesson completion calculates progress automatically, but `GET /enroll/my-courses` writes to DB on every GET, and `PUT /enroll/progress/:enrollmentId` lets students spoof 100% completion. |
| Quizzes, Scoring & Attempt History | Teacher, Student | **Partially Implemented (Critical Security Flaw)** | Quiz builder, submission, scoring, and history work. **However**, `GET /api/quizzes/course/:courseId` leaks `correctAnswer` to students, `createQuiz` has no ownership check, and `submitQuiz` has no enrollment/input validation. |
| Certificates | Student | **Broken / Simulated** | Backend `POST /api/certificates/:enrollmentId` returns a fake URL and lacks ownership check. Frontend `Certificate.jsx` never calls the backend and accepts any `:courseTitle` URL param directly. |
| Course Reviews & Ratings | Student, Teacher | **Partially Implemented (Unreachable UI)** | Backend works (except `NaN`/decimal ratings slip through). No link from `CourseList` or `MyCourses` leads to `/courses/:id`, so students cannot discover reviews! Also `user._id` vs `user.id` breaks prefilling a student's own review. |
| Announcements / Notifications | Teacher, Student, Admin | **Partially Implemented** | Global announcements work for teachers and students. Backend accepts unvalidated `course` IDs and broadcasts all announcements globally. Admins are blocked from viewing `/announcements` and `CreateAnnouncement` has no course selector. |
| User Profile Management | All | **Partially Implemented** | Name, email, and password update work, but JWT is not refreshed so reload reverts displayed name/email; weak password validation; `teacherRequestStatus` missing from login/JWT payload. |
| Admin User Management | Admin | **Partially Implemented (Security Flaws)** | Listing, role change, teacher request approve/reject, and enable/disable work on backend, but responses leak password hashes, no self-lockout/self-demotion guards, disabled users can still log in, UI doesn't sync `teacherRequestStatus` on role change. |
| Admin Course Management | Admin | **Partially Implemented** | Listing and deleting work, but no cascading delete, no publish/unpublish moderation toggle, no course preview/content access (backend blocks `admin`), uses `window.confirm`. |
| Assignments & Submissions | All | **Missing (Stub Only)** | Models exist; controller and route files are completely empty and unmounted. |
| Password Reset / Email Verification | All | **Missing** | No forgot-password, reset token, or email verification flows. |
| Automated Tests / CI/CD | All | **Missing** | Zero unit, integration, or E2E tests; no GitHub Actions workflows. |

---

## 3. Confirmed Bugs with Root Causes

| # | Bug Description | File Path & Line(s) | Root Cause | Severity | Complexity | Status |
| --- | --- | --- | --- | --- | --- | --- |
| B1 | **Admin redirected to `/login` on non-admin routes** (e.g., `/announcements`, `/courses/:id`, `/courses/:courseId/content`, `/dashboard` from Footer/NotFound). | `frontend/src/components/protected/ProtectedRoute.jsx:17-29`, `frontend/src/App.jsx:111-119`, `frontend/src/components/common/Footer.jsx:33-42`, `frontend/src/pages/NotFound.jsx:25` | `ProtectedRoute` only checks `teacher` and `student` in its fallback redirect; `admin` falls through to `<Navigate to="/login" replace />`. Additionally, `/announcements`, `/courses/:id`, and `/courses/:courseId/content` exclude `"admin"`. | **High** | Low | Confirmed |
| B2 | **Broken `togglePublishCourse` API endpoint** (`PATCH /courses/:courseId/publish` returns 404). | `frontend/src/api/courseApi.js:19-21` vs `backend/routes/course.routes.js:35-40, 87-92` | Frontend calls `PATCH /courses/${courseId}/publish`, while backend exposes `PUT /:id/publish` and `PATCH /:id/toggle`. (Currently unused in UI, which also lacks an unpublish button.) | **Medium** | Low | Confirmed |
| B3 | **Student's existing review fails to prefill on `CourseDetail`.** | `frontend/src/pages/student/CourseDetail.jsx:54-56` vs `backend/controllers/auth.controller.js:63-68` | Compares `review.student?._id === user?._id`, but `login()` and decoded JWT expose `user.id` (not `user._id`). `user._id` only exists immediately after `updateProfile`. | **Medium** | Low | Confirmed |
| B4 | **`CourseDetail` always shows `"Instructor"` instead of instructor name/email.** | `backend/controllers/course.controller.js:185-197`, `frontend/src/pages/student/CourseDetail.jsx:163` | `getCourseById` does not `.populate("createdBy", "name email")`, so `course.createdBy` is a raw ObjectId string and `course.createdBy?.email` is `undefined`. | **Medium** | Low | Confirmed |
| B5 | **Certificate page ignores backend and allows forging any certificate via URL.** | `frontend/src/pages/student/Certificate.jsx:1-67`, `backend/controllers/certificate.controller.js:21-22` | Frontend never calls `POST /api/certificates/:enrollmentId`, renders `:courseTitle` straight from the URL, and always prints today's date. Backend returns a fake URL `https://certificate.learnmax.fake/${enrollment._id}`. | **High** | Medium | Confirmed |
| B6 | **Updating a lesson without passing `imageUrl`/`videoUrl` wipes existing media.** | `backend/controllers/content.controller.js:206-207` | Uses `lesson.imageUrl = imageUrl || ""` instead of checking `imageUrl !== undefined`. | **Medium** | Low | Confirmed |
| B7 | **Deleting a section or lesson leaves stale enrollment `progress` and `isCompleted`.** | `backend/controllers/content.controller.js:167-177, 232-238` | `$pull` removes deleted lesson IDs from `Enrollment.completedLessons`, but `recalculateEnrollmentProgress` is never called afterwards. | **Medium** | Low | Confirmed |
| B8 | **Review rating validation accepts `NaN` and decimal numbers (e.g., `3.5`).** | `backend/controllers/review.controller.js:55-58` | `if (parsedRating < 1 || parsedRating > 5)` evaluates to `false` for `NaN` and passes floats like `3.5`. Needs `!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5`. | **Medium** | Low | Confirmed |
| B9 | **`passingScore` of `0` silently resets to `60`.** | `backend/controllers/quiz.controller.js:41`, `frontend/src/pages/teacher/CreateQuiz.jsx:28` | Uses `|| 60` instead of nullish coalescing `?? 60` (and lacks integer range validation 0–100 on backend). | **Low** | Low | Confirmed |
| B10 | **Admin `handleRoleChange` leaves stale `teacherRequestStatus` badge & buttons.** | `frontend/src/pages/admin/AdminUsers.jsx:78-82` vs `backend/controllers/admin.controller.js:31-36` | Backend updates `teacherRequestStatus`, but frontend discards `res.data.user` and only updates `{ ...user, role }`. | **Medium** | Low | Confirmed |
| B11 | **Profile edits revert on browser refresh; `teacherRequestStatus` always shows `"none"`.** | `frontend/src/context/AuthProvider.jsx:6-38`, `frontend/src/pages/account/ProfileSettings.jsx:48, 178` | `updateUser()` updates React state only (no new JWT or `/api/users/me` re-fetch on startup), and login JWT omits `teacherRequestStatus`. | **Medium** | Low | Confirmed |
| B12 | **Admin dashboard displays simulated hardcoded `completionRate: 65`.** | `backend/controllers/admin.controller.js:144`, `frontend/src/pages/admin/AdminDashboard.jsx:47` | Value is literally hardcoded `completionRate: 65 // simulated`. | **Medium** | Low | Confirmed |
| B13 | **`CourseDetail` and `CourseList` have disconnected navigation (reviews unreachable).** | `frontend/src/pages/student/CourseList.jsx:130-175`, `frontend/src/pages/student/MyCourses.jsx:210-217` | Neither page links to `/courses/:id`, leaving students with no normal UI path to view course details or submit reviews. | **Medium** | Low | Confirmed |
| B14 | **`submitQuiz` crashes with 500 when `answers` is missing or non-array.** | `backend/controllers/quiz.controller.js:77, 85-88` | Accesses `answers[index]` without checking `Array.isArray(answers)` or validating length/types. | **Medium** | Low | Confirmed |
| B15 | **Regex crash / ReDoS risk on course search with special characters (e.g., `(`).** | `backend/controllers/course.controller.js:44-49`, `frontend/src/api/courseApi.js:4` | Raw `search` query is injected directly into MongoDB `$regex`, and frontend doesn't call `encodeURIComponent(search)`. | **Medium** | Low | Confirmed |
| B16 | **Unprotected null dereference when deleting/updating section or lesson whose parent course was deleted.** | `backend/controllers/content.controller.js:72, 144, 165, 200, 229` | Accesses `section.course.createdBy` / `lesson.section.course.createdBy` without verifying populated parent docs aren't `null` (happens after admin deletes a course!). | **High** | Low | Confirmed |
| B17 | **`Announcements` & `CreateAnnouncement` render wrong role layout.** | `frontend/src/pages/student/Announcements.jsx:4, 65`, `frontend/src/pages/teacher/CreateAnnouncement.jsx:4, 31` | Hardcodes `StudentLayout` in `Announcements` (even for teachers) and `TeacherLayout` in `CreateAnnouncement` (even for admins). | **Low** | Low | Confirmed |
| B18 | **`AdminCourses` delete returns 200 `"Course deleted"` for non-existent course IDs and orphans all related data.** | `backend/controllers/admin.controller.js:112-119` | Ignores return value of `Course.findByIdAndDelete()` and deletes nothing from `Section`, `Lesson`, `Enrollment`, `Quiz`, `QuizAttempt`, `Review`, `Notification`, or `uploads/`. | **High** | Medium | Confirmed |
| B19 | **Unused `setTimeout` navigation after course creation without cleanup.** | `frontend/src/pages/teacher/CreateCourse.jsx:26-30` | If teacher navigates away within 800ms, the timer still fires and redirects them unexpectedly. | **Low** | Low | Confirmed |
| B20 | **ESLint warning for missing `useEffect` dependency in `QuizPage.jsx`.** | `frontend/src/pages/student/QuizPage.jsx:45-47` | `loadQuizPage` is referenced inside `useEffect` without `useCallback` or dependency inclusion. | **Low** | Low | Confirmed |

---

## 4. Detailed Admin System Investigation

The user specifically reported that the **admin system is not working properly**. Below is the complete frontend-to-backend trace of every admin flow.

### 4.1 Complete Admin Architecture Trace

| Flow | Frontend Route & Component | API Wrapper | Backend Route & Middleware | Controller |
| --- | --- | --- | --- | --- |
| Dashboard stats | `/admin/dashboard` → `AdminDashboard.jsx` | `adminApi.getAdminStats()` | `GET /api/admin/stats` (`protect`, `authorizeRoles("admin")`) | `admin.controller.js:getAdminStats` |
| List users | `/admin/users` → `AdminUsers.jsx` | `adminApi.getAdminUsers()` | `GET /api/admin/users` (`protect`, `authorizeRoles("admin")`) | `admin.controller.js:getAllUsers` |
| Change role | `AdminUsers.jsx:73` | `adminApi.updateAdminUserRole()` | `PUT /api/admin/users/:id/role` (`protect`, `authorizeRoles("admin")`) | `admin.controller.js:updateUserRole` |
| Approve/Reject teacher | `AdminUsers.jsx:115` | `adminApi.reviewTeacherRequest()` | `PUT /api/admin/users/:id/teacher-request` (`protect`, `authorizeRoles("admin")`) | `admin.controller.js:reviewTeacherRequest` |
| Enable/Disable user | `AdminUsers.jsx:92` | `adminApi.toggleAdminUserStatus()` | `PUT /api/admin/users/:id/status` (`protect`, `authorizeRoles("admin")`) | `admin.controller.js:toggleUserStatus` |
| List courses | `/admin/courses` → `AdminCourses.jsx` | `adminApi.getAdminCourses()` | `GET /api/admin/courses` (`protect`, `authorizeRoles("admin")`) | `admin.controller.js:getAllCourses` |
| Delete course | `AdminCourses.jsx:58` | `adminApi.deleteAdminCourse()` | `DELETE /api/admin/courses/:id` (`protect`, `authorizeRoles("admin")`) | `admin.controller.js:deleteCourse` |
| Create announcement | `/teacher/announcements/create` → `CreateAnnouncement.jsx` | `announcementApi.createAnnouncement()` | `POST /api/notifications` (`protect`, `authorizeRoles("teacher", "admin")`) | `notification.controller.js:createNotification` |
| View announcements | `/announcements` (**blocked for admin!**) | `announcementApi.getAnnouncements()` | `GET /api/notifications` (`protect`, `authorizeRoles("student", "teacher", "admin")`) | `notification.controller.js:getNotifications` |
| View course detail/content/reviews | `/courses/:id`, `/courses/:courseId/content` (**blocked for admin!**) | `courseDetailApi`, `contentApi`, `reviewApi` | `GET /api/courses/:id`, `GET /api/content/course/:courseId`, `GET /api/reviews/:courseId` (**all block `"admin"`!**) | respective controllers |

### 4.2 Root Causes Why the Admin System Appears Broken / Unreliable

1. **Admin Gets Kicked to `/login` on Shared/Footer/404 Links (Confirmed — High):**
   - `frontend/src/components/protected/ProtectedRoute.jsx:17-29` redirects `student` → `/dashboard` and `teacher` → `/teacher/dashboard`, **but omits `admin`**, sending admins straight back to `/login`.
   - `frontend/src/App.jsx:111-119` omits `"admin"` from `/announcements`, `/courses/:id`, and `/courses/:courseId/content`.
   - `frontend/src/components/common/Footer.jsx:33-42` links to `/courses`, `/my-courses`, and `/announcements` — **every single Quick Link in the footer kicks a logged-in admin back to `/login`**.
   - `frontend/src/pages/NotFound.jsx:25` links "Go to Dashboard" to `/dashboard` — kicks an admin to `/login`.
2. **Backend Blocks `admin` from Course Inspection Endpoints (Confirmed — High):**
   - `backend/routes/course.routes.js:69`: `GET /api/courses/:id` only allows `("student", "teacher")`.
   - `backend/routes/content.routes.js:73`: `GET /api/content/course/:courseId` only allows `("student", "teacher")`.
   - `backend/routes/review.routes.js:11`: `GET /api/reviews/:courseId` only allows `("student", "teacher")`.
   - Consequently, `AdminCourses.jsx` cannot open a course preview or inspect lessons before moderating/deleting.
3. **Disabling a User Does Nothing at Runtime (Confirmed — Critical):**
   - `toggleUserStatus` flips `user.isActive` in MongoDB, and `AdminUsers.jsx` displays a green `"Active"` / red `"Disabled"` badge — **but neither `loginUser` (`auth.controller.js:34-72`) nor `protect` (`auth.middleware.js:3-30`) ever checks `user.isActive`!** Disabled users can log in and use the app normally.
4. **Role Changes Do Not Take Effect Until Token Expiry (Confirmed — High):**
   - When an admin approves a teacher request or changes a user's role, `protect` continues trusting the old `role` encoded inside the user's 2-day JWT (`auth.middleware.js:16-19`). The user appears to "still be a student" or retains revoked admin/teacher access until they manually log out and back in.
5. **Admin Cannot Moderate Course Publish Status or See Stats per Course (Confirmed — Medium):**
   - `AdminCourses.jsx` only has a single destructive `Delete Course` button (`window.confirm`). There is no publish/unpublish moderation toggle, no enrollment count, and no inspection modal/page.
6. **Deleting a Course Silently Breaks Downstream Data (Confirmed — High):**
   - `admin.controller.js:112-119` deletes only the `Course` document, leaving orphaned `Section`, `Lesson`, `Enrollment`, `Quiz`, `QuizAttempt`, `Review`, and `Notification` documents, which in turn cause null dereference errors (`content.controller.js:72, 144, 165, 200, 229`) and orphan cleanup writes on student `GET /enroll/my-courses`.
7. **Admin Responses Expose Hashed Passwords & Lack Validation/Self-Protection (Confirmed — Critical):**
   - `updateUserRole` (`admin.controller.js:39`), `reviewTeacherRequest` (`:68`), and `toggleUserStatus` (`:87`) return the raw Mongoose `user` document **including the bcrypt `password` hash** (`.select("-password")` was only applied in `getAllUsers`).
   - `updateUserRole` doesn't validate `role` against `["student", "teacher", "admin"]` (though Mongoose schema enum rejects invalid strings on `.save()` with 500 instead of 400).
   - No guard prevents an admin from **disabling or demoting their own account** (locking out the sole admin).
8. **Admin UI State Sync & Misleading Content (Confirmed — Medium):**
   - `AdminUsers.jsx:78-82` doesn't merge `res.data.user` after role change, so pending `"Teacher Request"` badges and Approve/Reject buttons stay visible erroneously.
   - `AdminDashboard.jsx:47` shows hardcoded `completionRate: 65` and lines `169-175` still display outdated `"Next Admin Steps"` placeholder text.
   - All three admin pages replace the entire page (hiding `AdminLayout`/sidebar) with a full-screen spinner during loading.
   - `AdminUsers.jsx:163` uses `md:grid-cols-6` for KPI cards, crushing cards into narrow columns on tablet widths (~768px).
   - `CreateAnnouncement` route (`/teacher/announcements/create`) allows admins, yet isn't linked from the admin sidebar (`Navbar.jsx:12-19`) and forces `TeacherLayout`.
9. **Potential Production Seeding / Admin Bootstrap Issue (Requires Further Verification):**
   - There is no seed script or CLI command to create an initial admin user. Note: currently someone could accidentally rely on the `role` mass-assignment bug to create an admin! Once P0 fixes `registerUser`, a safe seed script (`backend/scripts/seedAdmin.js` reading from env vars) should be created.
   - Also verify in live MongoDB/Render whether the deployed admin account has `role: "admin"` and `isActive: true`, and whether `FRONTEND_URL` matches the exact Vercel URL.

---

## 5. Security Vulnerabilities & Risks

| # | Vulnerability / Risk | File Path & Line(s) | Root Cause | Severity | Recommended Solution | Complexity | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| S1 | **Privilege escalation to `admin` on public signup** | `backend/controllers/auth.controller.js:7, 21` | `role` is accepted directly from `req.body` whenever `teacherAccessRequested` is falsy. Anyone can POST `role: "admin"`. | **Critical** | Always hardcode `role: "student"` on public registration. Ignore `req.body.role`. Add a CLI admin seed script for initial admin creation. | Low | Confirmed |
| S2 | **Disabled users retain full login & API access** | `backend/controllers/auth.controller.js:34-72`, `backend/middleware/auth.middleware.js:3-30` | Neither login nor JWT verification checks `user.isActive`. | **Critical** | Reject `!user.isActive` with `403` on login. In `protect`, query `User.findById(decoded.id).select("role isActive name email teacherRequestStatus")` (or check cache/tokenVersion) and attach fresh user state; reject missing/disabled users with `401`/`403`. | Low | Confirmed |
| S3 | **Quiz answer key (`correctAnswer`) leaked to students** | `backend/controllers/quiz.controller.js:55-69`, `backend/routes/quiz.routes.js:25` | `GET /api/quizzes/course/:courseId` has no role check and returns full `Quiz` documents including `correctAnswer`. | **Critical** | Strip `correctAnswer` (`-questions.correctAnswer`) for students; only include `correctAnswer` for the owning teacher (or admin) via role check or a dedicated `/teacher` endpoint. Update `CourseContent`/`CreateQuiz` accordingly. | Low | Confirmed |
| S4 | **Missing course ownership check in `createQuiz`** | `backend/controllers/quiz.controller.js:7-49` | Any authenticated teacher can create or overwrite another teacher's quiz by supplying any `courseId`. | **Critical** | Fetch `Course.findById(courseId)`, return `404` if missing, and verify `course.createdBy.toString() === req.user.id` before upserting. | Low | Confirmed |
| S5 | **Missing ownership check in `generateCertificate`** | `backend/controllers/certificate.controller.js:3-39` | Any student can issue a certificate for another student's `enrollmentId` (IDOR). | **High** | Check `enrollment.student._id.toString() === req.user.id` (return `403` otherwise). Also guard against null `student`/`course`. | Low | Confirmed |
| S6 | **Students can forge 100% course completion** | `backend/controllers/enrollment.controller.js:138-161`, `backend/routes/enrollment.routes.js:32-37` | `PUT /api/enroll/progress/:enrollmentId` lets a student send `{ progress: 100 }`, marking `isCompleted: true` and unlocking certificates & reviews without completing lessons. | **Critical** | Remove or restrict `PUT /progress/:enrollmentId` to server-side calculation only (from `completeLesson`). | Low | Confirmed |
| S7 | **Admin endpoints return bcrypt password hashes** | `backend/controllers/admin.controller.js:39, 68, 87` | `updateUserRole`, `reviewTeacherRequest`, and `toggleUserStatus` serialize full Mongoose `User` docs without excluding `password`. | **High** | Add `select: false` to `User.password` in `models/User.js` AND sanitize response objects (never return `password`). | Low | Confirmed |
| S8 | **Unpublished courses & paid/private content accessible to any student** | `backend/controllers/content.controller.js:100-131`, `backend/controllers/course.controller.js:185-197` | `getCourseContent` does not verify enrollment, `isPublished`, or ownership. `getCourseById` returns unpublished draft courses to any student. | **High** | In `getCourseById`, allow drafts only for owning teacher/admin. In `getCourseContent`, require owning teacher, admin, or enrolled student of a published course. | Low | Confirmed |
| S9 | **Permissive CORS regex allows any `*.vercel.app` site with credentials** | `backend/server.js:28, 37` | `/\.vercel\.app$/.test(origin)` accepts requests from any attacker-owned Vercel subdomain with `credentials: true`. | **High** | Allow only explicit `process.env.FRONTEND_URL` (comma-separated list if preview URLs needed) and localhost in non-production. Mount `app.use(cors(corsOptions))` before routes/body parsers. | Low | Confirmed |
| S10 | **Missing course ownership check on announcements & global broadcast leakage** | `backend/controllers/notification.controller.js:4-42` | Teachers can post announcements tied to another teacher's course; students see announcements from courses they aren't enrolled in. | **Medium** | Verify `course` exists and teacher owns it (unless admin). Filter student `GET /notifications` to global (`course: null`) + enrolled courses only. | Low | Confirmed |
| S11 | **Missing enrollment check & missing validation in `submitQuiz`** | `backend/controllers/quiz.controller.js:75-116` | Un-enrolled students can submit attempts for any quiz; `answers` array length/type not validated. | **Medium** | Verify student is enrolled in `quiz.course`; validate `Array.isArray(answers) && answers.length === quiz.questions.length` with valid integer option indices. | Low | Confirmed |
| S12 | **Weak file upload validation & filename sanitization** | `backend/middleware/upload.middleware.js:15-30` | Only checks client-supplied `file.mimetype`; filename sanitization only replaces spaces (doesn't strip path/special chars); serves user uploads directly from the API origin. | **High** | Restrict allowed MIME + extension allowlist (e.g., `.jpg/.jpeg/.png/.webp/.mp4/.webm`), generate random UUID filenames (discarding `originalname`), and move storage to Cloudinary/S3. | Medium | Confirmed |
| S13 | **JWT stored in `localStorage` without refresh/revocation or startup secret guard** | `frontend/src/context/AuthProvider.jsx:7, 30`, `backend/server.js:7` | XSS exposes the 2-day bearer token; missing `JWT_SECRET` crashes only on first sign/verify instead of at boot. | **Medium** | Validate required env vars (`MONGO_URI`, `JWT_SECRET`) at startup. Longer term, consider `httpOnly; Secure; SameSite` cookies or shorter access tokens + refresh flow. | Medium | Confirmed |
| S14 | **No security headers, no rate limiting, no request validation** | `backend/server.js` (entire file), `backend/controllers/*.js` | No `helmet`, no `express-rate-limit` on `/api/auth` (brute-force risk), no centralized schema validator (`zod`/`joi`/`express-validator`). | **High** | Add `helmet` and `express-rate-limit` (strict on `/api/auth/login` & `/register`), and validate request bodies consistently. | Medium | Confirmed |
| S15 | **Test/debug routes mounted in production** | `backend/server.js:68-69`, `backend/routes/protected.routes.js`, `backend/routes/role-test.routes.js` | `/api/protected` (echoes full decoded JWT payload) and `/api/role-test/*` are publicly mounted. | **Low** | Remove or gate behind `NODE_ENV !== "production"`. | Low | Confirmed |
| S16 | **Self-lockout / self-demotion in Admin user controls** | `backend/controllers/admin.controller.js:24-43, 79-91` | Admin can disable or demote themselves, potentially leaving zero active admins. | **Medium** | Reject self-status-toggle and self-demotion with `400`. | Low | Confirmed |
| S17 | **Known vulnerable npm dependencies (`npm audit`)** | `backend/package-lock.json`, `frontend/package-lock.json` | Backend: **8 vulns** (3 critical: `mongodb`, `mongoose`, `proxy-addr`; 3 high: `body-parser`, `multer`, `path-to-regexp`). Frontend: **23 vulns** (2 critical: `vite`, `cross-spawn`; 15 high including `axios`, `react-router-dom`, `postcss`). | **High** | Review and upgrade vulnerable direct dependencies in a dedicated branch/pass (`npm audit fix` carefully without blind `--force`), then re-run lint/build/tests. | Medium | Confirmed (per `npm audit` output) |
| S18 | **Raw `err.message` exposed by error handler** | `backend/middleware/error.middleware.js:1-9`, controllers | Sends internal Mongoose/MongoDB error strings directly to clients; lacks `MulterError`/`CastError`/`11000` mapping. | **Medium** | Normalize errors into clean HTTP status codes and generic messages in production; log stack traces server-side only. | Low | Confirmed |

---

## 6. Database & API Issues

### 6.1 Schema & Indexing Audit

| Model | Issue | File Path | Recommendation | Severity | Complexity |
| --- | --- | --- | --- | --- | --- |
| `Enrollment` | **Missing unique compound index `{ student: 1, course: 1 }`** — race condition allows duplicate enrollments on concurrent requests. | `backend/models/Enrollment.js` | Add `enrollmentSchema.index({ student: 1, course: 1 }, { unique: true })`. | **High** | Low |
| `User` | Missing `lowercase: true`, `trim: true` on `email` (allows `User@example.com` duplicate accounts); missing `select: false` on `password`; no `trim`/`maxlength` on `name`. | `backend/models/User.js:5-17` | Normalize `email`, set `select: false` on `password`, add bounds/trim. | **High** | Low |
| `Quiz` | Missing unique index on `course` (controller uses 1-quiz-per-course `findOneAndUpdate`); `questionSchema` has no `required` constraints. | `backend/models/Quiz.js:5-29` | Add `quizSchema.index({ course: 1 }, { unique: true })` and required field rules. | **Medium** | Low |
| `Course` | Missing indexes on `createdBy` and `isPublished` (queried on every catalog & teacher page); no `trim`/`maxlength`. | `backend/models/Course.js` | Add indexes `{ createdBy: 1 }` and `{ isPublished: 1, createdAt: -1 }`. | **Medium** | Low |
| `Section` & `Lesson` | Missing indexes on `Section.course` and `Lesson.section`. `Lesson.videoUrl` has no default `""` (unlike `imageUrl`). | `backend/models/Section.js`, `backend/models/Lesson.js` | Add `{ course: 1, order: 1 }` and `{ section: 1, order: 1 }`. | **Medium** | Low |
| `QuizAttempt` | Missing `required: true` on all fields; missing compound index `{ student: 1, quiz: 1, createdAt: -1 }`. | `backend/models/QuizAttempt.js` | Add `required: true` and compound index. | **Medium** | Low |
| `Notification` | Missing index on `{ course: 1, createdAt: -1 }`. | `backend/models/Notification.js` | Add index for filtered feeds. | **Low** | Low |
| `Assignment` & `Submission` | Unused orphan schemas (empty controller/route). | `backend/models/Assignment.js`, `backend/models/Submission.js` | Either implement in a future milestone or remove/document as planned. | **Low** | Low |

### 6.2 Inefficient Queries & N+1 Patterns

1. **Write-on-GET + N+1 loop in `getMyCourses`** (`backend/controllers/enrollment.controller.js:110-131`):
   - Every `GET /api/enroll/my-courses` runs `recalculateEnrollmentProgress()` (2 DB queries: `Section.find` + `Lesson.find`) **plus** `await enrollment.save()` **per enrolled course**.
   - **Fix:** Recalculate progress only when lessons are completed/added/deleted (write path), or batch counts with a single MongoDB aggregation. Keep `GET` read-only.
2. **Sequential N+1 frontend waterfall in `teacher/Students.jsx`** (`frontend/src/pages/teacher/Students.jsx:20-37`):
   - Loops through every teacher course with `await getCourseStudents(course._id)` sequentially.
   - **Fix:** Add a single `GET /api/courses/teacher/students` backend endpoint (or at minimum parallelize with `Promise.all`).
3. **In-memory aggregation in `getTeacherAnalytics`** (`backend/controllers/course.controller.js:199-282`):
   - Fetches all courses, enrollments, and reviews into Node.js memory and runs nested `.filter()` loops (`O(C * E)` / `O(C * R)`).
   - **Fix:** Use MongoDB aggregation pipelines (`$match`, `$group`, `$lookup`).
4. **No pagination anywhere:**
   - `GET /api/admin/users`, `GET /api/admin/courses`, `GET /api/courses`, `GET /api/notifications`, `GET /api/reviews/:courseId` all return unbounded arrays.
   - **Fix:** Add `?page=1&limit=20` with `{ data, pagination }` envelope (start with admin tables and course catalog).
5. **Sequential `countDocuments` calls in `getAdminStats`** (`backend/controllers/admin.controller.js:126-149`):
   - 6 sequential round-trips; parallelize with `Promise.all` and compute real `completionRate` from `Enrollment.countDocuments({ isCompleted: true }) / totalEnrollments`.

### 6.3 API Consistency & Validation Issues

- **Missing `ObjectId.isValid()` checks** across almost every route parameter (`course.controller.js`, `enrollment.controller.js`, `quiz.controller.js`, `review.controller.js`, `admin.controller.js`, `certificate.controller.js`, `content.controller.js` except `getCourseContent`). Invalid IDs return `500` instead of `400`.
- **Inconsistent `try/catch`:** `togglePublish` (`course.controller.js:166`) omits `try/catch` (unlike sibling handlers).
- **Redundant endpoints:** `PUT /api/courses/:id/publish` vs `PATCH /api/courses/:id/toggle` (and broken frontend `PATCH /courses/:id/publish`).
- **Inconsistent response envelopes:** Some endpoints return raw arrays (`GET /api/courses`, `GET /api/admin/users`), others return `{ message, course }` or `{ message, user }`.
- **Inconsistent user ID shape:** `auth.controller.js:64` returns `user.id`; `user.controller.js:58` returns `user._id`.
- **Express error middleware doesn't handle Multer/Mongoose errors** (`backend/middleware/error.middleware.js:1-9`).
- **Dead commented frontend import in backend file:** `backend/controllers/course.controller.js:1` (`// const { completeLesson } = require("../../frontend/src/api/courseApi");`).
- **Missing `encodeURIComponent` on query string** in `frontend/src/api/courseApi.js:4`.
- **Outdated `backend/API_DOCUMENTATION.md`:** Still titled `EduVillage`, documents `GET /content/:courseId` instead of `GET /content/course/:courseId`, omits `/admin`, `/reviews`, `/certificates`, `/users`, `/notifications`, `/health`.

---

## 7. Frontend & UI/UX Issues

| # | Issue | File Path & Line(s) | Severity | Recommended Improvement | Complexity | Status |
| --- | --- | --- | --- | --- | --- | --- |
| U1 | **Monolithic `CourseContent.jsx` (785 lines)** mixing teacher builder, student reader, upload logic, and quiz preview — and missing the app sidebar layout. | `frontend/src/pages/course/CourseContent.jsx` | **Medium** | Split into smaller components (`CourseContentHeader`, `SectionAccordion`, `LessonViewer`, `LessonEditorForm`) and wrap with role-appropriate layout or clean breadcrumb bar. | Medium | Confirmed |
| U2 | **Unreachable `CourseDetail` & Reviews flow** from `CourseList` and `MyCourses`. | `frontend/src/pages/student/CourseList.jsx`, `frontend/src/pages/student/MyCourses.jsx` | **High** | Add "View Details & Reviews" link to `/courses/:id` on course cards and show `"Enrolled"` / `"Go to Course"` state on `CourseList`. | Low | Confirmed |
| U3 | **Full-page spinners hide navigation sidebar** on `AdminDashboard`, `AdminUsers`, `AdminCourses`, `TeacherDashboard`, `TeacherCourses`, `EditCourse`, `Students`. | Multiple pages | **Low** | Render the spinner inside the role `*Layout` component so navigation stays anchored (like `StudentDashboard` already does). | Low | Confirmed |
| U4 | **Native `window.confirm()` dialogs** used for destructive actions in `AdminCourses.jsx:59` and `CourseContent.jsx:234, 305`, and **no confirmation at all** before disabling/demoting users in `AdminUsers.jsx`. | `AdminCourses.jsx`, `CourseContent.jsx`, `AdminUsers.jsx` | **Medium** | Add a lightweight reusable confirmation modal component and require confirmation for deletions, role changes, and account disabling. | Low | Confirmed |
| U5 | **Missing error UI / retry buttons** on `CourseDetail.jsx`, `TeacherDashboard.jsx`, `Announcements.jsx`, `AdminDashboard.jsx`, `AdminUsers.jsx`, `AdminCourses.jsx`. | Multiple pages | **Medium** | Show inline error banners with a `Retry` button instead of silently swallowing errors to console or showing empty states. | Low | Confirmed |
| U6 | **Tablet KPI grid crowding** (`md:grid-cols-6` in `AdminUsers.jsx:163`). | `frontend/src/pages/admin/AdminUsers.jsx:163` | **Low** | Change to `grid-cols-2 sm:grid-cols-3 xl:grid-cols-6`. | Low | Confirmed |
| U7 | **Footer shows student-only links regardless of role** (causes admin redirect to `/login`). | `frontend/src/components/common/Footer.jsx:33-57` | **Medium** | Make footer links role-aware (or show public landing/role-safe links). | Low | Confirmed |
| U8 | **Logged-in users visiting `/` or `/login` see the login form instead of redirecting to their dashboard.** | `frontend/src/App.jsx:51-53`, `frontend/src/pages/auth/Login.jsx` | **Low** | Redirect authenticated users to their home dashboard (or build a real portfolio-worthy landing page at `/`!). | Medium | Confirmed |
| U9 | **Missing unpublish button for teachers.** | `frontend/src/pages/teacher/MyCourses.jsx:197-204` | **Medium** | Add an "Unpublish" button wired to the fixed `PATCH /api/courses/:id/toggle` endpoint. | Low | Confirmed |
| U10 | **Missing `usePageTitle` on ~10 pages** (`Login`, `Admin*`, `CourseDetail`, `CourseContent`, `QuizPage`, `CreateCourse`, `EditCourse`, `TeacherMyCourses`, `Students`, `CreateQuiz`, `CreateAnnouncement`, `AddSection`, `NotFound`). | Multiple pages | **Low** | Add `usePageTitle(...)` consistently. | Low | Confirmed |
| U11 | **Misleading `"Next Admin Steps"` placeholder copy** on `AdminDashboard.jsx:169-175`. | `frontend/src/pages/admin/AdminDashboard.jsx:169-175` | **Low** | Replace with real recent pending teacher requests or recent enrollments summary. | Low | Confirmed |
| U12 | **Inconsistent naming & stale branding:** `Navbar.jsx` is actually a sidebar; unused files reference `EduVillage` and `Civora Nexus`; `CourseContent.jsx` shows literal `.` instead of `•` on line 497; `toast` errors swallow actual server messages in several handlers (`CourseList.jsx`, `CourseDetail.jsx`, `EditCourse.jsx`, `Teacher/MyCourses.jsx`, `CreateAnnouncement.jsx`). | Multiple files | **Low** | Rename/remove unused files, standardize `error.response?.data?.message` in toasts, and update secondary markdown docs. | Low | Confirmed |
| U13 | **Accessibility gaps:** Icon/emoji-less labels exist, but form inputs lack `htmlFor`/`id` bindings, password toggles lack `aria-label`, modals/confirmations missing, and `QuizPage` option buttons lack `aria-pressed`/radio semantics. | Auth, Quiz, Profile, Teacher forms | **Low** | Add proper `<label htmlFor>`, `aria-pressed`, and focus rings. | Low | Confirmed |

---

## 8. Testing & Deployment Issues

### 8.1 Non-Destructive Checks Executed During This Audit

| Check | Command | Result |
| --- | --- | --- |
| Frontend ESLint | `cd frontend; npm run lint` | **Pass (exit 0)** — 0 errors, 1 warning (`QuizPage.jsx:47` missing `loadQuizPage` dependency). |
| Frontend Production Build | `cd frontend; npm run build` | **Pass (exit 0)** — built in `2.92s` (`dist/assets/index-BGWCb7OR.js` 428.64 kB / 117.02 kB gzip; CSS 39.76 kB). Warning: `browserslist` (`caniuse-lite`) is 11 months old. |
| Backend Syntax Check | `node --check` on every `backend/**/*.js` | **Pass** — zero syntax errors. |
| Backend Tests | `backend/package.json` `"test"` script | **None** — default placeholder `echo "Error: no test specified" && exit 1`. |
| Frontend Tests | `frontend/package.json` | **None** — no test runner installed or configured. |
| Dependency Security Audit | `npm audit --json` | **Backend:** 8 vulns (3 critical, 3 high, 2 moderate). **Frontend:** 23 vulns (2 critical, 15 high, 5 moderate, 1 low). |
| Backend Env Keys Check | Key names only from `backend/.env` | Present: `MONGO_URI`, `PORT`, `JWT_SECRET`, `FRONTEND_URL`. (Values intentionally not read or logged.) |

### 8.2 Deployment & Production Compatibility Issues

| # | Issue | File Path & Line(s) | Severity | Recommended Solution | Complexity | Status |
| --- | --- | --- | --- | --- | --- | --- |
| D1 | **Ephemeral local media storage on Render.** Uploaded images/videos saved to `backend/uploads/` disappear on every redeploy or server restart/spin-down. | `backend/middleware/upload.middleware.js:5-19`, `backend/controllers/content.controller.js:252`, `backend/README.md:62-64` | **Critical** (for deployed reliability) | Integrate Cloudinary (or S3-compatible object storage) for persistent media hosting, and store `public_id` to clean up replaced/deleted files. | Medium | Confirmed |
| D2 | **Possible HTTP mixed-content upload URLs behind Render proxy.** `uploadMedia` builds `${req.protocol}://${req.get("host")}/uploads/...`, and `server.js` does not set `app.set("trust proxy", 1)`. Behind Render's TLS terminator, `req.protocol` can resolve to `http://`, which Vercel HTTPS blocks. | `backend/controllers/content.controller.js:252`, `backend/server.js` | **High** | Add `app.set("trust proxy", 1)` and/or use an explicit `PUBLIC_BASE_URL` env var (superseded once moved to Cloudinary). | Low | Requires further verification on live Render |
| D3 | **Uploaded video file committed to Git** (`backend/uploads/1774807541056-TEchgenz-clip-vid.mp4`, 436 KB) and `backend/.gitignore` omits `uploads/`. | `backend/.gitignore`, `backend/uploads/` | **Low** | Add `uploads/` (except `.gitkeep`) to `backend/.gitignore` and remove committed upload artifact from tracking (without rewriting history). | Low | Confirmed |
| D4 | **Wildcard `*.vercel.app` CORS with `credentials: true`.** | `backend/server.js:28, 37` | **High** | Restrict to explicit `FRONTEND_URL` (supporting comma-separated origins). | Low | Confirmed |
| D5 | **CORS middleware mounted after `express.json` and `GET /`.** | `backend/server.js:40-47` | **Low** | Move `app.use(cors(corsOptions))` above body parsers and routes so preflight/error responses include proper CORS headers. | Low | Confirmed |
| D6 | **`connectDB()` not awaited before `app.listen()`.** Server accepts requests before MongoDB finishes connecting. | `backend/server.js:8, 80-82` | **Medium** | `await connectDB()` inside an async `startServer()` function before calling `app.listen(PORT)`. | Low | Confirmed |
| D7 | **Missing `render.yaml` / `engines` / graceful shutdown / health DB check.** `/api/health` always returns `OK` even if MongoDB is disconnected. | `backend/routes/health.routes.js:4-9`, `backend/server.js` | **Low** | Report `mongoose.connection.readyState` in `/api/health`, specify Node `engines` in `package.json`, handle `SIGTERM`/`SIGINT`. | Low | Confirmed |
| D8 | **No CI/CD workflow.** `.github/` only contains `.keep`. | `.github/.keep` | **Medium** | Add a lightweight GitHub Actions workflow running backend tests/syntax check, frontend lint, and `vite build` on PRs/pushes. | Low | Confirmed |
| D9 | **Render cold start UX.** No user-facing message distinguishing cold-start wake-up timeouts from unreachable local server; error messages hardcoded `"Make sure the local server is running."` | `StudentDashboard.jsx:28`, `CourseList.jsx:29`, `MyCourses.jsx:28`, `CourseContent.jsx:134`, `Register.jsx:31` | **Low** | Replace `"local server"` text with environment-neutral messaging (e.g., `"Unable to reach the server. Please try again in a moment."`). | Low | Confirmed |
| D10 | **Missing `uploads/` git/seed data note & stale secondary docs.** `FEATURES.md`, `PROJECT_STRUCTURE.md`, `backend/API_DOCUMENTATION.md`, `frontend/PROJECT_STRUCTURE.md`, `package.json` still reference `EduVillage`. | Multiple docs | **Low** | Update or consolidate docs to match the real LearnMax API and architecture. | Low | Confirmed |

---

## 9. Missing Professional LMS Features & Portfolio Evaluation

### 9.1 Recruiter / Portfolio Readiness Assessment

**Current Verdict: Not yet ready for senior-level scrutiny, promising as a junior/internship base.**

- **Strengths:** Clean modern purple/white visual theme, clear role separation across Student/Teacher/Admin flows, realistic end-to-end features (progress from completed lessons, quiz attempt history, reviews, teacher analytics, teacher access request workflow), clean Git commit history, deployed frontend/backend setup.
- **Red Flags a Reviewer Would Immediately Spot:**
  1. `role` mass assignment in `registerUser` (instant admin account).
  2. `correctAnswer` sent in quiz GET response + fake `certificate.learnmax.fake` URL.
  3. Hardcoded `completionRate: 65 // simulated` in admin stats.
  4. `Admin` redirected to `/login` when clicking Footer links or `/courses/:id`.
  5. Zero automated tests, zero CI pipeline, zero validation middleware, leftover `EduVillage` / `Civora Nexus` dead files and empty `assignment.*` stubs.
  6. `PUT /progress/:enrollmentId` allowing students to set their own 100% progress.

Fixing P0–P2 and adding focused tests + a clean README + real Cloudinary uploads will transform this into a **genuinely strong full-stack portfolio project**.

### 9.2 High-Value Missing Features (Practical, No Overengineering)

- **Public landing page & public course catalog** at `/` and `/courses` (currently login-walled, so recruiters cannot preview the product without registering).
- **Demo account credentials / read-only demo banner** (or seeded sample courses) so recruiters can evaluate Student, Teacher, and Admin panels in 10 seconds.
- **Real downloadable PDF certificate with unique verification ID** (e.g., `GET /api/certificates/verify/:code` + server-generated record in DB).
- **Course thumbnails, categories, and difficulty level** (makes catalog look real and supports server-side filtering + pagination).
- **Persistent cloud media uploads** (Cloudinary) with progress indicator and cleanup on delete/replace.
- **Server-side search, filtering, and pagination** across courses, admin users, and teacher students.
- **Password reset / Forgot password flow** (standard auth expectation).
- **Basic lesson ordering (move up/down)** — `Section.order` and `Lesson.order` already exist in schemas but are never set or editable!

*(Note: Full assignment submission/grading and live video classes are intentionally optional — remove empty stubs unless you plan to build them.)*

### 9.3 Future White-Label Reusability Notes (Architectural Prep Only)

Without designing multi-tenancy or organization features now, these small, clean choices will make reusing LearnMax's foundation later dramatically easier:

1. **Centralize branding & theme config** (`frontend/src/config/brand.js` or CSS custom properties in `index.css`) instead of scattering `"LearnMax"`, `"/learnmax.png"`, and hardcoded hex values (`#6d28d9`, `#1f1637`) across 30+ JSX files.
2. **Introduce a thin backend service layer** (`services/`) separating business rules (enrollment, progress, quizzes, certificates, cascading deletes) from Express `req`/`res` controllers.
3. **Abstract media storage behind a storage helper** (`services/storage.service.js`) so swapping local disk → Cloudinary → S3 touches one file.
4. **Normalize auth & authorization helpers** (single `protect` with fresh DB user state, centralized ownership policy checks) so future scoping rules can be layered in cleanly.
5. **Consolidate API client** into one clean module per domain with consistent response envelopes and error normalization.

---

## 10. Prioritized Implementation Roadmap

### P0 — Critical Bugs & Security Fixes (Do First)
- [ ] **P0.1:** Remove `role` mass assignment in `backend/controllers/auth.controller.js:7, 21` (always create `"student"`); add `backend/scripts/seedAdmin.js` to bootstrap admin safely. *(Low)*
- [ ] **P0.2:** Enforce `user.isActive` on login (`auth.controller.js`) AND check live DB user (`isActive`, `role`, `teacherRequestStatus`) inside `protect` (`auth.middleware.js`). *(Low)*
- [ ] **P0.3:** Strip `correctAnswer` from student quiz responses (`quiz.controller.js:55-69`, `quiz.routes.js`); add role-aware projection for owning teacher/admin. *(Low)*
- [ ] **P0.4:** Add course ownership checks to `createQuiz` (`quiz.controller.js:7-49`), student ownership check to `generateCertificate` (`certificate.controller.js`), and course ownership/enrollment checks to `getCourseContent` (`content.controller.js`), `getCourseById` (`course.controller.js`), and `createNotification` (`notification.controller.js`). *(Low–Medium)*
- [ ] **P0.5:** Remove or block student-controlled `PUT /api/enroll/progress/:enrollmentId` (`enrollment.controller.js:138-161`) so progress is strictly computed from completed lessons. *(Low)*
- [ ] **P0.6:** Exclude `password` hash in `models/User.js` (`select: false`) and strip it from all `admin.controller.js` responses; add self-disable/self-demotion guards for admins. *(Low)*
- [ ] **P0.7:** Tighten CORS in `backend/server.js:28` (remove open `/\.vercel\.app$/` regex, move `cors()` before parsers/routes, add `app.set("trust proxy", 1)`). *(Low)*
- [ ] **P0.8:** Add `helmet` and `express-rate-limit` (especially on `/api/auth`), validate `JWT_SECRET`/`MONGO_URI` on boot, remove/gate `/api/protected` and `/api/role-test`. *(Low)*

### P1 — Broken & Incomplete Core Workflows
- [ ] **P1.1:** Fix `ProtectedRoute.jsx:17-29` admin redirect → `/admin/dashboard`; allow `"admin"` on `/announcements`, `/courses/:id`, `/courses/:courseId/content` (both frontend `App.jsx` and backend routes); fix `Footer.jsx` and `NotFound.jsx` role-aware links. *(Low)*
- [ ] **P1.2:** Implement real cascading delete in `admin.controller.js:deleteCourse` (returning `404` when missing; deleting sections, lessons, enrollments, quizzes, attempts, reviews, notifications, media) + add null guards in `content.controller.js`. *(Medium)*
- [ ] **P1.3:** Fix `AdminUsers.jsx:78-82` (`teacherRequestStatus` sync), replace hardcoded `completionRate: 65` in `getAdminStats` with real calculation, add admin course publish/unpublish moderation + course preview link, and link Admin Announcements in `Navbar.jsx`. *(Medium)*
- [ ] **P1.4:** Fix `Certificate.jsx` to call `POST /api/certificates/:enrollmentId` (with real server-stored certificate record/code & issued date) instead of trusting `:courseTitle` URL param. *(Medium)*
- [ ] **P1.5:** Fix `CourseDetail.jsx` (`user.id` vs `user._id` review lookup, populate `createdBy` in `getCourseById`, add "Continue Learning" button & error state) and link `/courses/:id` from `CourseList.jsx` and `MyCourses.jsx`; show enrolled badge on `CourseList.jsx`. *(Low)*
- [ ] **P1.6:** Fix `updateLesson` partial-update wipe bug, recalculate enrollment progress after `deleteSection`/`deleteLesson`, fix `submitQuiz` enrollment/array validation, fix `review` integer rating validation, fix `passingScore ?? 60`, fix `AuthProvider` startup `/api/users/me` refresh so profile/role edits persist across reloads. *(Low–Medium)*
- [ ] **P1.7:** Fix `courseApi.js:20` broken `PATCH /courses/:id/publish` → `PATCH /courses/:id/toggle` and add an Unpublish button in `teacher/MyCourses.jsx`. *(Low)*
- [ ] **P1.8:** Add `ObjectId.isValid()` middleware/validation, escape `$regex` search input + `encodeURIComponent`, add role-aware layouts in `Announcements.jsx` and `CreateAnnouncement.jsx`, add course selector in `CreateAnnouncement.jsx`. *(Low–Medium)*

### P2 — Architecture, Performance & Code Quality
- [ ] **P2.1:** Add missing MongoDB indexes (`Enrollment` unique `{ student, course }`, `Quiz` unique `{ course }`, `User` lowercase/trim `email`, `Course`, `Section`, `Lesson`, `QuizAttempt`, `Notification`). *(Low)*
- [ ] **P2.2:** Remove write-on-GET in `enrollment.controller.js:getMyCourses` (recalculate on write paths only); add single `GET /api/courses/teacher/students` endpoint to remove N+1 loop in `teacher/Students.jsx`; refactor `getTeacherAnalytics` to MongoDB aggregation; parallelize `getAdminStats`. *(Medium)*
- [ ] **P2.3:** Add centralized request validation (`zod` or `express-validator`) and improve `error.middleware.js` (`CastError`, `ValidationError`, `11000`, `MulterError`, hide internals in production). *(Medium)*
- [ ] **P2.4:** Add pagination to `admin/users`, `admin/courses`, `courses`, `notifications`, and `reviews`. *(Medium)*
- [ ] **P2.5:** Consolidate duplicate `frontend/src/api/*.js` files, merge identical layout wrappers, split `CourseContent.jsx` (785 lines) into focused components, and replace `window.confirm` with a reusable modal. *(Medium)*
- [ ] **P2.6:** Clean up unused files (`AuthBase`, `AuthLayout`, `adminSidebar`, legacy `StatCard`s, `Card`, `DashboardLayout`, `index.js`, `App.css`, `theme.css`), remove empty `assignment.*` stubs, remove unused deps (`lucide-react`, `mongodb`, misplaced root deps), clean `vite.config.js`, extract CSS/brand tokens for future reusability, and fix `QuizPage.jsx` ESLint warning. *(Low)*

### P3 — UI/UX & Portfolio Feature Improvements
- [ ] **P3.1:** Move media uploads to persistent storage (Cloudinary/S3) with strict MIME/extension allowlist, UUID filenames, and cleanup on delete/replace. *(Medium)*
- [ ] **P3.2:** Build a clean public landing page (`/`) and public course catalog preview with course thumbnails, categories, and seeded demo data/accounts for recruiters. *(Medium–High)*
- [ ] **P3.3:** Add certificate verification page (`/certificates/verify/:code`) and downloadable PDF/print view. *(Medium)*
- [ ] **P3.4:** Polish loading states (keep sidebar visible), inline error/retry states, tablet `AdminUsers` KPI grid, `usePageTitle` coverage, environment-neutral offline messages, replace stale `"Next Admin Steps"` widget, and improve form accessibility (`htmlFor`, `aria-pressed`). *(Low–Medium)*
- [ ] **P3.5:** Wire `Section.order`/`Lesson.order` controls (Move Up/Down) and add password reset flow if time permits. *(Medium)*

### P4 — Testing, Documentation & Deployment Readiness
- [ ] **P4.1:** Set up backend API tests (Node test runner or Jest + Supertest) covering auth security (mass assignment, disabled login, JWT checks), RBAC/admin routes, ownership checks, quiz leak prevention, enrollment uniqueness, progress calculation, and cascading course delete. *(Medium)*
- [ ] **P4.2:** Set up basic frontend tests (Vitest + React Testing Library) for `ProtectedRoute`, `AuthProvider`, `AdminUsers`, and `CourseContent`/quiz submission flows. *(Medium)*
- [ ] **P4.3:** Add GitHub Actions CI workflow running lint, build, and automated tests on every push/PR. *(Low)*
- [ ] **P4.4:** Upgrade vulnerable dependencies flagged by `npm audit` carefully and re-verify builds/tests. *(Medium)*
- [ ] **P4.5:** Ignore `backend/uploads/` in `.gitignore` and untrack committed MP4; await `connectDB()` before `app.listen()`; enhance `/api/health` with DB status; update root `package.json`, `README.md`, and `backend/API_DOCUMENTATION.md` (removing stale `EduVillage`/`CivoraX` docs). *(Low)*
