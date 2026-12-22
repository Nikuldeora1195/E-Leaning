# LearnMax LMS — Architecture

LearnMax follows a modular **MERN stack with MVC + Service layering** designed for clarity, security, and future reuse.

## High-Level System Architecture

```mermaid
flowchart LR
    Client["React 19 + Vite SPA (Vercel)"]
    API["Express 5 REST API (Render)"]
    DB[("MongoDB / Mongoose")]
    Storage["Storage Service (Cloudinary / Local Protected)"]
    SMTP["Email Service (Nodemailer SMTP)"]

    Client -- "HTTPS JSON / Multipart + Bearer JWT" --> API
    API -- "Mongoose Queries & Aggregations" --> DB
    API -- "Upload / Signed URL / Stream" --> Storage
    API -- "Password Reset Emails" --> SMTP
```

## Backend Layering (`backend/`)

- **`routes/`** — Endpoint definitions, auth/role middleware, Multer upload middleware, ObjectId validation.
- **`controllers/`** — HTTP request/response handling, input validation, error forwarding.
- **`services/`** — Reusable domain logic:
  - `analytics.service.js` — Admin & teacher MongoDB aggregations and paginated student/course lists.
  - `assignment.service.js` — Assignment access guards, listing, and payload validation.
  - `courseDeletion.service.js` — Safe soft-delete (`isDeleted`) preserving enrollments, submissions, and certificates.
  - `enrollment.service.js` — Server-side progress computation, `bulkWrite` recalculation, read-only enrollment queries.
  - `quiz.service.js` — Answer-key stripping and server-side scoring.
  - `storage.service.js` — Provider-agnostic public/protected storage (Cloudinary `authenticated` or local `storage/protected/`).
  - `email.service.js` — Configurable SMTP dispatch with injectable test transport.
- **`models/`** — Mongoose schemas, indexes, and shared `mediaAssetSchema`.
- **`middleware/`** — `protect` (live DB role/status/`tokenVersion` checks), `authorizeRoles`, uploaders, centralized `error.middleware.js`.
- **`utils/` & `constants/`** — Env validation, pagination/sorting helpers, magic-byte file checks, category allowlist.

## Authentication & Session Invalidation Flow

```mermaid
sequenceDiagram
    participant U as User Browser
    participant API as Express API
    participant DB as MongoDB

    U->>API: POST /api/auth/login
    API->>DB: Load user (+password)
    API-->>U: JWT { id, role, name, email, tv: tokenVersion }
    U->>API: Protected Request (Bearer JWT)
    API->>DB: Fetch live user (role, isActive, tokenVersion, passwordChangedAt)
    alt Inactive / Deleted / tv mismatch / iat < passwordChangedAt
        API-->>U: 401 / 403 Rejected
    else Active & Valid
        API-->>U: 200 Authorized Response
    end
```

## Media Upload & Protected Delivery Flow

```mermaid
flowchart TD
    Upload["POST upload (Multer -> storage/tmp)"] --> Validate["Size + Extension + MIME + Magic-Byte Check"]
    Validate -- "Invalid" --> Unlink["Delete tmp file & return 400"]
    Validate -- "Valid" --> Store{"Visibility"}
    Store -- "Public (Thumbnails)" --> PubStore["Cloudinary upload / local uploads/thumbnails"]
    Store -- "Protected (Lessons & Assignments)" --> PrivStore["Cloudinary authenticated / local storage/protected"]
    PrivStore --> Access{"Client Access"}
    Access -- "Lesson Media" --> Signed["Short-lived signed URL (refreshable via /media-urls)"]
    Access -- "Assignment / Submission File" --> Stream["Auth check + nosniff + Content-Disposition: attachment"]
```

## Frontend Layering (`frontend/src/`)

- **`api/`** — Single configured `axiosInstance.js` with Bearer injection and 401 event broadcast, plus domain API modules (`authApi`, `courseApi`, `contentApi`, `assignmentApi`, `certificateApi`, `adminApi`, `publicApi`, etc.).
- **`context/`** — `AuthProvider` hydrates live user profile from `GET /api/users/me` on boot and handles unauthorized sign-outs.
- **`config/`** — Centralized `brand.js` (`APP_CONFIG`) and `categories.js` allowlist.
- **`components/app/`** — Shared role-aware `AppLayout` (+ compatibility wrappers `StudentLayout`, `TeacherLayout`, `AdminLayout`).
- **`components/ui/`** — Reusable design-system primitives (`Badge`, `CourseArtwork`, `ConfirmModal`, `Icons`, `PageHeader`, `Pagination`, `StatCard`, `StateBlocks`).
- **`components/course/`** — Modular curriculum builder and viewer (`CurriculumSidebar`, `SectionAccordion`, `LessonCard`, `LessonEditorForm`, `MediaPreview`).
- **`pages/`** — Route-level lazy-loaded views across `public/`, `auth/`, `dashboard/`, `student/`, `teacher/`, `admin/`, `course/`, and `account/`.

## Future Extension Notes

Hardcoded branding and pagination defaults are already centralized in `frontend/src/config/brand.js` and `backend/constants/categories.js`, and business rules live in `backend/services/` independent of Express controllers — keeping the foundation clean for future reuse.
