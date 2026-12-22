# LearnMax LMS — Testing Guide

LearnMax uses zero-bloat native tooling for backend integration testing and Vitest + React Testing Library for frontend testing.

## Test Suites

### 1. Backend Integration Tests (`node:test` + `supertest`)

Runs against an **isolated local MongoDB test database** (`127.0.0.1` / `localhost` with `test` in the database name — tests refuse to run against non-isolated URIs).

```bash
cd backend
npm test
```

| Suite | Focus |
| --- | --- |
| `tests/p0.security.test.js` | Registration privilege escalation, disabled/deleted accounts, revoked roles, password hashes, admin self-lockout, quiz answer-key stripping, ownership checks, CORS/Helmet, upload magic-byte checks |
| `tests/p1.workflows.test.js` | Admin moderation & stats, soft-delete preserving certificates, publish toggle, progress recalculation, review eligibility, `/users/me` |
| `tests/p2.architecture.test.js` | Concurrent enrollment uniqueness, unique Quiz per course, read-only `GET /enroll/my-courses`, pagination/sort validation, non-destructive CLI scripts |
| `tests/p3_1.public_and_ordering.test.js` | Public catalog/stats data exposure guards, section/lesson reordering ownership & validation |
| `tests/p3_2.features.test.js` | Storage abstraction + Cloudinary mock + signed URLs, categories & thumbnails, full assignment lifecycle, password recovery & session invalidation, demo seed safety & idempotency |
| `tests/p4.hardening.test.js` | Cross-teacher media asset isolation, signed URL refresh, concurrent reset token consumption, graded submission lock, production env validation, `checkIndexReadiness` submission check |

### 2. Backend Syntax Check

```bash
# PowerShell
cd backend; Get-ChildItem -Recurse -Filter "*.js" | Where-Object { $_.FullName -notmatch "node_modules" } | ForEach-Object { node --check $_.FullName }

# Bash / Linux / CI
cd backend && find . -name '*.js' -not -path './node_modules/*' -print0 | xargs -0 -n1 node --check
```

### 3. Frontend Component & Workflow Tests (`vitest` + React Testing Library)

```bash
cd frontend
npm test
```

Covers:
- `src/test/ProtectedRoute.test.jsx` — unauthenticated & role-based redirects.
- `src/test/AuthProvider.test.jsx` — expired token cleanup & live `/users/me` hydration.
- `src/test/components.test.jsx` — `Pagination`, `CourseArtwork` fallback, `ConfirmModal`, `StateBlocks`.
- `src/test/workflows.test.jsx` — `CourseAssignments` validation/feedback and `QuizPage` option selection & submit payload.

### 4. Frontend Lint & Build

```bash
cd frontend
npm run lint
npm run build
```

### 5. Dependency Audits

```bash
cd backend && npm audit --audit-level=high
cd frontend && npm audit --audit-level=high
```

## CI Pipeline

See [`.github/workflows/ci.yml`](../.github/workflows/ci.yml). Both `backend` (with a `mongo:7` service container) and `frontend` jobs run automatically on pushes and pull requests to `main`, with caching, timeouts, and concurrency cancellation.
