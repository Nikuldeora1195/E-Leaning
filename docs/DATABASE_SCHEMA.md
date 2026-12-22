# LearnMax LMS — Database Schema

LearnMax uses MongoDB with Mongoose (`mongoose@9.2.1`). All timestamps use Mongoose `{ timestamps: true }`.

## Entity Relationship Overview

```mermaid
erDiagram
    USER ||--o{ COURSE : creates
    USER ||--o{ ENROLLMENT : enrolls
    USER ||--o{ QUIZ_ATTEMPT : attempts
    USER ||--o{ SUBMISSION : submits
    USER ||--o{ REVIEW : writes
    USER ||--o{ CERTIFICATE : earns
    USER ||--o{ NOTIFICATION : sends
    COURSE ||--o{ SECTION : contains
    SECTION ||--o{ LESSON : contains
    COURSE ||--o| QUIZ : has
    QUIZ ||--o{ QUIZ_ATTEMPT : records
    COURSE ||--o{ ASSIGNMENT : has
    ASSIGNMENT ||--o{ SUBMISSION : receives
    COURSE ||--o{ ENROLLMENT : tracks
    ENROLLMENT ||--o| CERTIFICATE : issues
    COURSE ||--o{ REVIEW : receives
    COURSE ||--o{ NOTIFICATION : scopes
```

## Collections & Constraints

### `users`
- `name` (String, required, trimmed)
- `email` (String, required, unique, lowercase, trimmed)
- `password` (String, required, **`select: false`**)
- `role` (`"student" | "teacher" | "admin"`, default `"student"`)
- `teacherRequestStatus` (`"none" | "requested" | "approved" | "rejected"`)
- `isActive` (Boolean, default `true`)
- `tokenVersion` (Number, default `0`) — incremented on password reset to invalidate existing JWTs
- `passwordChangedAt` (Date, nullable)
- `resetPasswordTokenHash` (String, **`select: false`**) — SHA-256 hash only
- `resetPasswordExpiresAt` (Date, **`select: false`**)
- **Indexes:** unique `email`; `{ role: 1, isActive: 1 }`; `{ teacherRequestStatus: 1 }`; sparse `{ resetPasswordTokenHash: 1 }`.

### `courses`
- `title` (String, required, trimmed)
- `description` (String, required, trimmed)
- `category` (String enum: `development`, `data-science`, `design`, `business`, `cloud-devops`, `cybersecurity`, `other`; default `"other"`)
- `thumbnail` (`mediaAssetSchema`, nullable — `{ provider, assetId, resourceType, deliveryType, format, url, mimeType, bytes, originalName }`)
- `createdBy` (`ObjectId -> User`, required)
- `isPublished` (Boolean, default `false`)
- `isDeleted` (Boolean, default `false`) — soft-delete flag preserving enrollments, submissions, and certificates
- `deletedAt` (Date, nullable), `deletedBy` (`ObjectId -> User`, nullable)
- **Indexes:** `{ createdBy: 1, isDeleted: 1, createdAt: -1 }`; `{ isPublished: 1, isDeleted: 1, createdAt: -1 }`; `{ isPublished: 1, isDeleted: 1, category: 1, createdAt: -1 }`.

### `sections` & `lessons`
- `Section`: `title`, `course` (`ObjectId -> Course`), `order` (Number). Index: `{ course: 1, order: 1 }`.
- `Lesson`: `title`, `content`, `imageUrl`, `videoUrl` (legacy URLs), `imageAsset`, `videoAsset` (`mediaAssetSchema`), `section` (`ObjectId -> Section`), `order` (Number). Index: `{ section: 1, order: 1 }`.

### `enrollments`
- `student` (`ObjectId -> User`), `course` (`ObjectId -> Course`)
- `completedLessons` (`[ObjectId -> Lesson]`)
- `progress` (Number, `0–100`, calculated strictly server-side)
- `isCompleted` (Boolean), `completedAt` (Date, nullable)
- `certificateIssued` (Boolean), `certificateUrl` (String)
- **Indexes:** **unique** `{ student: 1, course: 1 }`.

### `quizzes` & `quizattempts`
- `Quiz`: `course` (`ObjectId -> Course`, **unique** — one quiz per course), `title`, `passingScore`, `questions[]` (`question`, `options[]`, `correctAnswer`).
- `QuizAttempt`: `student`, `quiz`, `course`, `answers[]`, `score`, `total`, `percentage`, `passed`. Index: `{ student: 1, quiz: 1, createdAt: -1 }`.

### `assignments` & `submissions`
- `Assignment`: `course`, `createdBy`, `title`, `instructions`, `dueDate`, `maxMarks` (`1–1000`), `allowResubmission` (Boolean), `attachment` (`mediaAssetSchema`), `isPublished`, `isDeleted`, `deletedAt`, `deletedBy`.
  - Indexes: `{ course: 1, isDeleted: 1, isPublished: 1, dueDate: 1 }`; `{ createdBy: 1, isDeleted: 1, createdAt: -1 }`.
- `Submission`: `assignment`, `course`, `student`, `textResponse`, `attachment` (`mediaAssetSchema`), `submittedAt`, `status` (`"submitted" | "resubmitted" | "graded"`), `marksAwarded`, `feedback`, `gradedBy`, `gradedAt`.
  - Indexes: **unique** `{ assignment: 1, student: 1 }`; `{ course: 1, student: 1 }`; `{ assignment: 1, status: 1, submittedAt: -1 }`.

### `certificates`
- `verificationCode` (String, **unique**, e.g. `LMX-XXXXXXXX-XXXXXXXX`)
- `enrollment` (`ObjectId -> Enrollment`, **unique**)
- `student`, `course`
- Immutable snapshots: `studentNameSnapshot`, `courseTitleSnapshot`, `instructorNameSnapshot`
- `completedAt`, `issuedAt`

### `reviews` & `notifications`
- `Review`: `student`, `course`, `rating` (`1–5`), `comment`. **Unique** `{ student: 1, course: 1 }`.
- `Notification`: `title`, `message`, `course` (nullable for global announcements), `createdBy`. Index: `{ course: 1, createdAt: -1 }`.

## Safe Production Index Rollout

Run with `MONGOOSE_AUTO_INDEX=false` until verified:

```bash
cd backend
npm run db:check-indexes
```

If `readyForUniqueIndexes` is `true` across all 7 unique constraints (`User.email`, `Enrollment.{student, course}`, `Quiz.course`, `Review.{student, course}`, `Certificate.enrollment`, `Certificate.verificationCode`, `Submission.{assignment, student}`), create indexes in MongoDB or re-enable `MONGOOSE_AUTO_INDEX=true`.
