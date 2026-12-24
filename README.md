# LearnMax LMS

**LearnMax** is a full-stack, role-based Learning Management System built with the **MERN stack** (`MongoDB`, `Express 5`, `React 19`, `Node.js 22`, `Tailwind CSS v4`). It supports public course discovery, structured curriculum authoring, protected media delivery, server-scored quizzes, assignments with grading and feedback, password recovery, and publicly verifiable completion certificates.

> **Release Candidate:** `v2.0.0-rc.1` — Stabilized through Phases P0–P4 with 35 backend integration tests, 11 frontend component/workflow tests, 0 ESLint warnings, 0 npm audit vulnerabilities, and GitHub Actions CI.

---

## Screenshots

| Public Landing Page | Public Course Catalog |
| --- | --- |
| ![LearnMax Landing Page](docs/screenshots/landing-desktop.png) | ![LearnMax Course Catalog](docs/screenshots/catalog-desktop.png) |

| Student Dashboard | Course Learning Workspace |
| --- | --- |
| ![Student Dashboard](docs/screenshots/student-dashboard-desktop.png) | ![Course Learning Workspace](docs/screenshots/course-learning-desktop.png) |

| Assignments & Submissions | Verified Certificate |
| --- | --- |
| ![Assignments Workspace](docs/screenshots/assignments-desktop.png) | ![Course Certificate](docs/screenshots/certificate-desktop.png) |

| Instructor Workspace | Admin Moderation Dashboard |
| --- | --- |
| ![Teacher Dashboard](docs/screenshots/teacher-dashboard-desktop.png) | ![Admin Dashboard](docs/screenshots/admin-dashboard-desktop.png) |

---

## Key Features by Role

### Public Visitors
- Responsive landing page with live aggregate database stats (`publishedCourses`, `activeInstructors`, `certificatesIssued`)
- Public course catalog with search, category filter, sorting, and pagination
- Course overview with protected curriculum outline (lesson titles only — content, media, and quiz keys never exposed)
- Public certificate verification lookup (`/certificates/verify/:code`)

### Students
- Dashboard with active progress, earned certificates, and recent announcements
- Course enrollment (concurrency-safe unique index), structured lesson viewer, and automatic backend-calculated progress
- Server-scored quizzes with attempt history and answer-key protection
- Assignment viewing, text + file submissions before deadlines, resubmissions, and teacher grades/feedback
- Certificate generation, printable PDF view, `/certificates` history, copy code / share link, and post-completion course reviews

### Teachers (Instructors)
- Course creation, editing, categories, cover thumbnail uploads (with geometric fallback), publish/unpublish, and safe archiving
- Modular section & lesson builder with drag-free ordering controls and protected image/video uploads
- Quiz builder with passing score configuration and answer-key management
- Assignment creation, optional reference documents, submission review, authorized file downloads, and grading/feedback
- Course analytics, paginated student list across owned courses, and course-scoped announcements

### Administrators
- Real database KPI dashboard (`users`, `courses`, `enrollments`, `completionRate`, `certificates`, `assignments`/`submissions`)
- User management with role updates, account enable/disable, and teacher access request approvals (with self-lockout and last-admin protection)
- Course publish moderation and safe archiving (preserving historical enrollments, submissions, and certificates)
- Strictly read-only inspection of course content, quizzes, and assignments/submissions

---

## Architecture & Tech Stack

- **Frontend:** React 19, Vite 7, React Router 7, Axios, Tailwind CSS v4, Vitest, React Testing Library
- **Backend:** Node.js 22 LTS, Express 5, Mongoose 9, JWT, `bcryptjs`, `helmet`, `cors`, `express-rate-limit`, `multer`, `cloudinary`, `nodemailer`
- **Database:** MongoDB with compound/unique indexes and aggregation pipelines
- **CI:** GitHub Actions (`.github/workflows/ci.yml`) with `mongo:7` service container

```mermaid
flowchart LR
    SPA["React 19 + Vite SPA"] --> API["Express 5 REST API (MVC + Services)"]
    API --> DB[("MongoDB / Mongoose")]
    API --> Storage["Storage Service (Cloudinary / Local Protected)"]
    API --> SMTP["Nodemailer SMTP"]
```

Detailed diagrams live in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md), and [docs/API_REFERENCE.md](docs/API_REFERENCE.md).

---

## Folder Structure

```text
E-Leaning/
├── .github/workflows/ci.yml       # Backend + Frontend CI checks
├── backend/
│   ├── config/                    # MongoDB connection
│   ├── constants/                 # Course categories allowlist
│   ├── controllers/               # HTTP request/response handlers
│   ├── middleware/                # Auth (live DB + tokenVersion), roles, uploads, errors
│   ├── models/                    # Mongoose schemas + shared mediaAssetSchema
│   ├── routes/                    # Express route modules
│   ├── scripts/                   # seedAdmin, seedDemo, checkIndexReadiness, reconcileProgress, migrateLegacyMedia
│   ├── services/                  # Domain logic (storage, email, analytics, assignments, enrollment, quiz, deletion)
│   ├── tests/                     # Native node:test + Supertest integration suites (35 tests)
│   └── utils/                     # Env validation, file magic-byte validation, pagination, validation helpers
├── docs/                          # Technical docs, screenshots, and audit/phase reports
└── frontend/
    ├── src/
    │   ├── api/                   # Centralized Axios instance + domain API clients
    │   ├── components/            # Layouts, ProtectedRoute, course builder, UI primitives
    │   ├── config/                # brand.js, categories.js
    │   ├── context/               # AuthProvider with live /users/me hydration
    │   ├── pages/                 # Lazy-loaded public, auth, student, teacher, admin, course pages
    │   └── test/                  # Vitest + React Testing Library tests (11 tests)
    └── vercel.json                # SPA rewrite config
```

---

## Local Setup

### Prerequisites
- Node.js 22 LTS (or >= 20)
- MongoDB running locally on `127.0.0.1:27017` (or a MongoDB Atlas URI for staging/production)

### 1. Backend
```bash
cd backend
npm ci
cp .env.example .env
# Edit .env with MONGO_URI, a 32+ char JWT_SECRET, and FRONTEND_URL=http://localhost:5173
npm start
```

### 2. Frontend
```bash
cd frontend
npm ci
# Create .env with VITE_API_BASE_URL=http://localhost:5000/api
npm run dev
```

### 3. Safe Demo Data & Admin Bootstrap (Local Only)
```bash
# Seed 4 clearly marked [DEMO] courses, quiz, assignments, enrollments & 1 verifiable certificate
cd backend
ALLOW_DEMO_SEED=true \
DEMO_MONGO_URI=mongodb://127.0.0.1:27017/learnmax_demo \
DEMO_STUDENT_PASSWORD=<choose-a-local-password> \
DEMO_TEACHER_PASSWORD=<choose-a-local-password> \
npm run seed:demo

# Bootstrap an admin account (no hardcoded default passwords exist)
ADMIN_NAME="Admin" \
ADMIN_EMAIL=admin@example.com \
ADMIN_PASSWORD=<12-plus-char-password> \
npm run seed:admin
```
*(In Windows PowerShell, set env vars via `$env:KEY="value"` before running `npm run ...`.)*

---

## Docker Quick Start

Run the full stack in containers (frontend exposed on `http://localhost:3000` via Nginx reverse proxy):

```bash
cp .env.docker.example .env.docker
# Edit .env.docker with your MongoDB Atlas URI, JWT_SECRET, Cloudinary, and SMTP values

# Production-style (MongoDB Atlas)
docker compose --env-file .env.docker up --build -d

# Production-style (isolated local MongoDB container)
docker compose -f docker-compose.yml -f docker-compose.local-db.yml --env-file .env.docker up --build -d

# Development (hot reload on localhost:5173 & localhost:5000)
docker compose -f docker-compose.dev.yml up
```

See [docs/DOCKER_SETUP_GUIDE.md](docs/DOCKER_SETUP_GUIDE.md) for full details, logs, volumes, and VPS deployment.

---

## Testing & Verification Commands

```bash
# Backend integration tests (isolated local test DB)
cd backend && npm test

# Frontend component & workflow tests
cd frontend && npm test

# Frontend lint & production build
cd frontend && npm run lint && npm run build

# Dependency security audits
cd backend && npm audit --audit-level=high
cd frontend && npm audit --audit-level=high
```

See [docs/TESTING_GUIDE.md](docs/TESTING_GUIDE.md) and [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) for full details.

---

## Security Highlights

- Live MongoDB verification of user role, `isActive`, `tokenVersion`, and `passwordChangedAt` on every authenticated request.
- Cryptographically random, SHA-256 hashed, single-use, atomically consumed password reset tokens with generic anti-enumeration responses.
- Strict magic-byte + MIME + extension validation and staging directory outside public `/uploads`.
- Per-teacher asset namespace isolation (`lessons/<teacherId>/`), Cloudinary `authenticated` delivery, and short-lived refreshable signed URLs.
- Atomic status guards preventing concurrent overwrite of graded submissions.
- Production startup refuses silent fallback to ephemeral local storage unless explicitly opted in.

---

## Known Limitations

- Live Cloudinary and SMTP integrations are verified via mocks/local storage in CI and require real staging credentials for final live cloud verification prior to production launch.
- One legacy pre-existing MP4 file remains tracked under `backend/uploads/` pending verified migration/backup via `npm run media:migrate-legacy`.
- Automated Playwright smoke tests are not yet bundled inside the GitHub Actions workflow (CI currently runs backend integration tests, Vitest component/workflow tests, ESLint, production build, and `npm audit`).

---

## Documentation Index

- [Architecture](docs/ARCHITECTURE.md)
- [API Reference](docs/API_REFERENCE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Testing Guide](docs/TESTING_GUIDE.md)
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Docker Setup Guide](docs/DOCKER_SETUP_GUIDE.md)
- [Changelog](CHANGELOG.md)
- [P4 Implementation Report](docs/LEARNMAX_P4_IMPLEMENTATION_REPORT.md)

## License

MIT — Copyright (c) 2025-2026 Nikul Kumar. See [LICENSE](LICENSE).
