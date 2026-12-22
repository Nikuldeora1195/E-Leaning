# LearnMax LMS — API Reference

Base URL: `/api`  
Authentication: `Authorization: Bearer <jwt>` (for protected endpoints)

## Health & Public (No Auth)

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Service and MongoDB connectivity check (`200` / `503`) |
| `GET` | `/public/stats` | Aggregate real counts (`publishedCourses`, `activeInstructors`, `certificatesIssued`) |
| `GET` | `/public/courses` | Paginated published course catalog (`search`, `category`, `sort`, `page`, `limit`) |
| `GET` | `/public/courses/:id` | Public course overview & syllabus titles only (no lesson content/media/quiz keys) |
| `GET` | `/courses/categories` | Allowlisted course category `{ slug, label }` list |
| `GET` | `/certificates/verify/:code` | Public certificate verification returning immutable snapshot metadata |

## Auth (`/api/auth`)

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/auth/register` | Public student registration (supports optional `teacherAccessRequested: true`; ignores client `role`) |
| `POST` | `/auth/login` | Authenticates active user and returns JWT with `tv` (`tokenVersion`) |
| `POST` | `/auth/forgot-password` | Rate-limited; stores hashed 32-byte single-use token (30 min), returns generic 200 |
| `POST` | `/auth/reset-password` | Atomically consumes token, updates password, invalidates existing sessions |

## Users (`/api/users`)

| Method | Endpoint | Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/users/me` | Any auth | Current live user profile |
| `PUT` | `/users/me` | Any auth | Update name, email, or password (verifies `currentPassword`) |

## Courses (`/api/courses`)

| Method | Endpoint | Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/courses` | S, T, A | Published courses (`search`, `category`, `sort`, `page`, `limit`) |
| `GET` | `/courses/:id` | S, T, A | Course details (drafts restricted to owner/admin) |
| `POST` | `/courses` | Teacher | Create draft course (`title`, `description`, `category`) |
| `PUT` | `/courses/:id` | Owner T | Update course details & category |
| `POST` | `/courses/:id/thumbnail` | Owner T | Upload cover thumbnail image (multipart `thumbnail`, max 5 MB) |
| `DELETE` | `/courses/:id/thumbnail` | Owner T | Remove cover thumbnail |
| `PUT` | `/courses/:id/publish` | Owner T | Publish course |
| `PATCH` | `/courses/:id/toggle` | Owner T | Toggle publish status |
| `DELETE` | `/courses/:id` | Owner T | Safe soft-delete/archive course |
| `GET` | `/courses/my` | Teacher | Teacher's active courses |
| `GET` | `/courses/teacher/analytics` | Teacher | Aggregated teacher analytics |
| `GET` | `/courses/teacher/students` | Teacher | Paginated student list across owned courses |
| `GET` | `/courses/:courseId/students` | Owner T, A | Enrolled students in a course |

## Content & Protected Media (`/api/content`)

| Method | Endpoint | Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/content/course/:courseId` | Enrolled S, Owner T, A | Full sections & lessons with signed media URLs |
| `GET` | `/content/lessons/:lessonId/media-urls` | Enrolled S, Owner T, A | Refresh short-lived signed URLs for a lesson |
| `GET` | `/content/media` | Signed URL | Streams local protected lesson media with HMAC + expiry check |
| `POST` | `/content/upload` | Teacher | Upload protected lesson image/video scoped to `lessons/<teacherId>/` |
| `POST` | `/content/sections` | Owner T | Create section |
| `PUT` / `DELETE` | `/content/sections/:sectionId` | Owner T | Update or delete section (recalculates progress) |
| `PATCH` | `/content/sections/reorder` | Owner T | Persist ordered `sectionIds` |
| `POST` | `/content/lessons` | Owner T | Create lesson (validates owner-scoped asset metadata) |
| `PUT` / `DELETE` | `/content/lessons/:lessonId` | Owner T | Update or delete lesson (recalculates progress) |
| `PATCH` | `/content/lessons/reorder` | Owner T | Persist ordered `lessonIds` |

## Enrollments, Quizzes, Certificates, Reviews & Announcements

- **Enrollments (`/api/enroll`):** `POST /:courseId`, `GET /my-courses` (strictly read-only), `PATCH /lessons/:lessonId/complete`, `PUT /:courseId/progress` (disabled `403`).
- **Quizzes (`/api/quizzes`):** `POST /` (Owner T), `DELETE /:quizId` (Owner T), `GET /course/:courseId` (strips `correctAnswer` for students), `POST /submit` (Enrolled S, server-scored), `GET /my-attempts` (S).
- **Assignments (`/api/assignments`):**
  - `GET /course/:courseId` (Enrolled S published only, Owner T, A read-only)
  - `POST /course/:courseId` (Owner T, multipart `attachment`)
  - `GET /:assignmentId`, `PUT /:assignmentId`, `PATCH /:assignmentId/publish`, `DELETE /:assignmentId` (archive)
  - `GET /:assignmentId/attachment` (authorized download with `nosniff`)
  - `POST /:assignmentId/submissions` (Enrolled S, atomic deadline/graded lock)
  - `GET /:assignmentId/submissions` (Owner T, A read-only)
  - `GET /submissions/:submissionId/attachment` (Submitting S, Owner T, A read-only)
  - `PATCH /submissions/:submissionId/grade` (Owner T only)
- **Certificates (`/api/certificates`):** `GET /my`, `GET /enrollment/:enrollmentId`, `POST /generate/:enrollmentId`, `GET /verify/:code` (public).
- **Reviews (`/api/reviews`):** `GET /course/:courseId` (paginated), `POST /course/:courseId` (completed enrolled S only).
- **Announcements (`/api/notifications`):** `GET /` (paginated, role-scoped), `POST /` (T owned course or A global/course).

## Admin (`/api/admin`, Admin Role Only)

- `GET /admin/stats` — Live user, course, enrollment, completion, certificate, and assignment/submission counts.
- `GET /admin/users`, `PUT /admin/users/:id/role`, `PUT /admin/users/:id/teacher-request`, `PUT /admin/users/:id/status` (self-lockout & last-admin protected).
- `GET /admin/courses` (`status`, `category`, `search`, `sort`, `page`, `limit`), `PATCH /admin/courses/:id/publish`, `DELETE /admin/courses/:id` (safe archive).
