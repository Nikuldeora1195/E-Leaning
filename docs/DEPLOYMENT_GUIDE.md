# LearnMax LMS — Deployment Guide

Recommended topology: **Backend on Render** (Node.js 22 LTS) + **Frontend on Vercel** (Vite static SPA) + **MongoDB Atlas** + **Cloudinary** + **SMTP** (e.g., Brevo / Resend / Mailgun SMTP).

## Required Environment Variables

### Backend (`backend/.env` / Render Environment)

| Variable | Required in Prod | Description |
| --- | --- | --- |
| `NODE_ENV` | Yes | Set to `production` |
| `PORT` | Yes | Provided automatically by Render |
| `MONGO_URI` | Yes | MongoDB Atlas connection string |
| `MONGOOSE_AUTO_INDEX` | Recommended | Start as `false` until `npm run db:check-indexes` passes |
| `JWT_SECRET` | Yes | Random secret, minimum 32 characters |
| `FRONTEND_URL` | Yes | Exact deployed frontend origin (no trailing slash, no wildcards) |
| `FRONTEND_APP_URL` | Yes | Primary frontend URL used in password reset links |
| `CORS_ALLOWED_ORIGINS` | Optional | Comma-separated extra explicit origins |
| `TRUST_PROXY` | Optional | Defaults to `1` in production (for Render reverse proxy) |
| `STORAGE_PROVIDER` | Yes | Set to `cloudinary` (startup fails in prod without it unless `ALLOW_LOCAL_STORAGE_IN_PROD=true`) |
| `CLOUDINARY_CLOUD_NAME` | Yes (when cloudinary) | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Yes (when cloudinary) | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Yes (when cloudinary) | Cloudinary API secret |
| `CLOUDINARY_FOLDER` | Optional | Root asset folder (default: `learnmax`) |
| `SIGNED_URL_TTL_SECONDS` | Optional | Short-lived signed URL lifetime (default: `300`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Recommended | Required to deliver password reset emails |
| `API_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX`, `PASSWORD_RESET_RATE_LIMIT_MAX` | Optional | Rate limit overrides per 15-minute window |
| `ENABLE_DEBUG_ROUTES` | Keep `false` | Always disabled when `NODE_ENV=production` |

### Frontend (`frontend/.env` / Vercel Environment)

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Yes | Public backend API base URL including `/api` (e.g., `https://api.example.com/api`) |

> Never put Cloudinary secrets, `JWT_SECRET`, `MONGO_URI`, or SMTP credentials in `frontend/` variables.

## Database Rollout Checklist (Before Enabling Traffic)

1. Take a full MongoDB backup / snapshot.
2. Run duplicate check with `MONGOOSE_AUTO_INDEX=false`:
   ```bash
   cd backend
   npm run db:check-indexes
   ```
3. Resolve any reported duplicate groups manually (do not blindly delete records).
4. Verify unique indexes exist (or temporarily allow index creation).
5. Run progress reconciliation dry-run:
   ```bash
   npm run db:reconcile-progress
   ```
6. Optional: dry-run legacy local media migration:
   ```bash
   npm run media:migrate-legacy
   ```
   To migrate verified local files to Cloudinary (without deleting originals):
   ```bash
   STORAGE_PROVIDER=cloudinary npm run media:migrate-legacy -- --apply
   ```

## Deployment Order (Backend First)

1. **Backend (Render):**
   - Root directory: `backend`
   - Build command: `npm ci`
   - Start command: `npm start`
   - Health check path: `/api/health` (returns `200` with `database: "connected"` or `503` if disconnected)
   - Graceful shutdown handles `SIGTERM` and `SIGINT` cleanly.
   - Bootstrap initial admin account via one-off shell with `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (`npm run seed:admin`).
2. **Frontend (Vercel):**
   - Root directory: `frontend`
   - Build command: `npm run build`
   - Output directory: `dist`
   - SPA rewrites are configured in `frontend/vercel.json`.

## Post-Deployment Smoke Checks

1. `GET /api/health` → `200 OK`, `database: "connected"`.
2. Open `/` and `/catalog` → featured courses & category filtering work, zero console/CORS errors.
3. Verify login, role dashboard redirect, course content access, and `/certificates/verify`.
4. Upload a test course thumbnail (confirm Cloudinary URL) and a protected lesson image/assignment PDF (confirm authorized download works and unauthenticated access returns `401`/`403`).
5. Trigger forgot-password email and confirm reset link works and invalidates old session.

## Rollback Procedure

1. Roll back Render / Vercel to the previous deployment revision.
2. If any migration applied new media assets, original local files remain untouched during migration.
3. Restore the MongoDB snapshot only if schema/data corruption occurred (no P4 scripts perform destructive deletes).
