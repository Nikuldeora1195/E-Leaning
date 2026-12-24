# LearnMax LMS — Deployment Guide

Recommended topology: **Backend on Render** (native Node.js 22 LTS via [`render.yaml`](../render.yaml)) + **Frontend on Vercel** (Vite static SPA via [`frontend/vercel.json`](../frontend/vercel.json)) + **MongoDB Atlas** + **Cloudinary** + **SMTP** (e.g., Gmail App Password / Brevo / Resend).

Docker Compose (`docker-compose.yml`) remains fully supported for containerized or VPS deployments — see [DOCKER_SETUP_GUIDE.md](DOCKER_SETUP_GUIDE.md).

## Exact Render Dashboard Settings (Backend)

| Setting | Value |
| --- | --- |
| Service Type | Web Service |
| Runtime | **Node** (native, NOT Docker) |
| Branch | `main` |
| Root Directory | `backend` |
| Node Version | `22` (pinned via `.nvmrc`, `engines`, and `NODE_VERSION=22.14.0`) |
| Build Command | `npm ci --omit=dev` |
| Start Command | `npm start` *(binds to `0.0.0.0:$PORT`)* |
| Health Check Path | `/api/health` *(returns `200 OK` when MongoDB connected, `503` otherwise)* |

> Note: Production startup requires zero `devDependencies`.

### Backend Environment Variables (Render)

| Variable | Required | Value / Notes |
| --- | --- | --- |
| `NODE_ENV` | Yes | `production` |
| `NODE_VERSION` | Yes | `22.14.0` |
| `HOST` | Recommended | `0.0.0.0` (default) |
| `TRUST_PROXY` | Yes | `1` (required for rate limiting & HTTPS behind Render proxy) |
| `MONGO_URI` | Yes | MongoDB Atlas connection string |
| `MONGOOSE_AUTO_INDEX` | Recommended | Start as `false` until `npm run db:check-indexes` passes |
| `JWT_SECRET` | Yes | Random string, minimum 32 characters |
| `FRONTEND_URL` | Yes | Exact Vercel origin (e.g. `https://your-app.vercel.app`, no trailing slash) |
| `FRONTEND_APP_URL` | Yes | Same primary Vercel origin (used in password reset links) |
| `CORS_ALLOWED_ORIGINS` | Optional | Comma-separated extra explicit origins (no wildcards) |
| `STORAGE_PROVIDER` | Yes | `cloudinary` *(startup intentionally fails in prod without it unless `ALLOW_LOCAL_STORAGE_IN_PROD=true`)* |
| `CLOUDINARY_URL` | Alt | Either `CLOUDINARY_URL` **OR** the 3 separate keys below |
| `CLOUDINARY_CLOUD_NAME` | Yes* | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Yes* | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Yes* | Cloudinary API secret |
| `CLOUDINARY_FOLDER` | Optional | `learnmax` |
| `SIGNED_URL_TTL_SECONDS` | Optional | `300` |
| `SMTP_HOST` | Recommended | e.g. `smtp.gmail.com` |
| `SMTP_PORT` | Recommended | `465` (with `SMTP_SECURE=true`) or `587` (`false`) |
| `SMTP_SECURE` | Recommended | `true` for port 465 |
| `SMTP_USER` | Recommended | SMTP username / Gmail address |
| `SMTP_PASS` | Recommended | SMTP password / Gmail App Password |
| `EMAIL_FROM` | Recommended | Sender address (e.g. `no-reply@yourdomain.com`) |
| `API_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX`, `PASSWORD_RESET_RATE_LIMIT_MAX` | Optional | Overrides per 15-minute window |
| `ENABLE_DEBUG_ROUTES` | Keep `false` | Always disabled when `NODE_ENV=production` |

## Exact Vercel Dashboard Settings (Frontend)

| Setting | Value |
| --- | --- |
| Framework Preset | `Vite` |
| Root Directory | `frontend` |
| Node.js Version | `22.x` (pinned via `frontend/.nvmrc` and `engines`) |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | `dist` |

### Frontend Environment Variables (Vercel)

| Variable | Required | Value |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Yes | `https://<your-render-service>.onrender.com/api` *(must include `/api`; trailing slashes are trimmed automatically; never put Docker's `/api` here on Vercel unless using Vercel rewrites)* |

> Never put `MONGO_URI`, `JWT_SECRET`, Cloudinary secrets, or SMTP credentials in Vercel.

## Common Deployment Failure Modes & Fixes

1. **Render exits immediately with `STORAGE_PROVIDER=cloudinary requires...` or `Production requires STORAGE_PROVIDER=cloudinary`**
   - Set `STORAGE_PROVIDER=cloudinary` and provide either `CLOUDINARY_URL` or all three `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
2. **Render fails with `Missing required environment variable(s): MONGO_URI, JWT_SECRET`**
   - Add `MONGO_URI` and a 32+ character `JWT_SECRET` in Render Environment.
3. **Render fails with `querySrv ENOTFOUND` / MongoDB connection timeout**
   - Verify the Atlas cluster is active (not paused), hostname matches exactly, and Render outbound IPs (or `0.0.0.0/0`) are allowed in Atlas Network Access.
4. **Vercel loads the UI but API calls fail with CORS `403`**
   - Add the exact Vercel domain (e.g., `https://your-app.vercel.app`) to `FRONTEND_URL` (and preview URLs if desired to `CORS_ALLOWED_ORIGINS`) on Render — no trailing slashes, no wildcards.
5. **Vercel API calls hit `http://localhost:5000/api`**
   - `VITE_API_BASE_URL` was missing during the Vercel build. Set it in Vercel Project Settings → Environment Variables and **redeploy** (Vite bakes `VITE_*` variables at build time).
6. **404 on page refresh (e.g., `/catalog`, `/dashboard`)**
   - Confirm Root Directory is `frontend` so `frontend/vercel.json` SPA rewrites are applied.

## Database Rollout Checklist (Before Enabling Traffic)

1. Take a full MongoDB backup / snapshot.
2. With `MONGOOSE_AUTO_INDEX=false`, run:
   ```bash
   cd backend
   npm run db:check-indexes
   ```
3. Resolve any reported duplicate groups manually (do not blindly delete records).
4. Verify unique indexes exist (or temporarily allow index creation).
5. Run progress reconciliation dry-run: `npm run db:reconcile-progress`.
6. Optional legacy local media migration:
   ```bash
   npm run media:migrate-legacy              # dry-run
   STORAGE_PROVIDER=cloudinary npm run media:migrate-legacy -- --apply
   ```

## Deployment Order (Backend First)

1. Deploy **Render (`backend`)** → confirm `GET /api/health` returns `200 OK` with `"database": "connected"`.
2. Bootstrap initial admin once via Render Shell (`ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `npm run seed:admin`).
3. Deploy **Vercel (`frontend`)** with `VITE_API_BASE_URL` set to the Render `/api` URL.
4. Run smoke checks: `/`, `/catalog`, login, role dashboard redirect, thumbnail upload (Cloudinary), protected attachment download, forgot-password email, `/certificates/verify`.
