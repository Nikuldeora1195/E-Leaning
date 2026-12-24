# LearnMax LMS — Docker Setup Guide

Run LearnMax in containers using Docker Compose without altering the existing Render and Vercel deployment setup.

## Architecture Overview

```mermaid
flowchart LR
    Browser["Browser (http://localhost:3000)"] --> Nginx["frontend (Nginx 1.27 Alpine)"]
    Nginx -- "/api/* & /uploads/*" --> Backend["backend (Node 22 Slim, non-root)"]
    Nginx -- "SPA fallback" --> Static["Built React Dist"]
    Backend -- "MONGO_URI (Atlas)" --> Atlas[("MongoDB Atlas")]
    Backend -- "docker-compose.local-db.yml" --> LocalMongo[("mongodb (mongo:7, internal net)")]
    Backend --> Volumes["Named Volumes: backend_uploads, backend_storage"]
    Backend --> Cloud["Cloudinary / Gmail SMTP"]
```

- **Frontend (`frontend/Dockerfile`)** — Multi-stage build (Node 22 → Nginx 1.27 Alpine) serving the SPA, caching hashed `/assets/`, and reverse-proxying `/api/` and `/uploads/` to `http://backend:5000` with `55m` upload limit and `180s` timeouts.
- **Backend (`backend/Dockerfile`)** — `node:22-bookworm-slim`, `npm ci --omit=dev`, non-root `node` user, built-in `/api/health` healthcheck, direct `node server.js` execution for graceful `SIGTERM`/`SIGINT` shutdown.
- **Database** — Supports either **MongoDB Atlas** (default `docker-compose.yml`) or an **isolated local `mongo:7` container** (`docker-compose.local-db.yml`, no host port published).

## Prerequisites

- Docker Desktop / Docker Engine with Docker Compose v2+ (`docker compose version`)
- Copy `.env.docker.example` to `.env.docker` (gitignored) and fill in your values.

```bash
cp .env.docker.example .env.docker
```

## 1. Production-Style Execution

### Option A: Using MongoDB Atlas + Cloudinary (Recommended)

Ensure `.env.docker` has your `MONGO_URI`, 32+ char `JWT_SECRET`, `STORAGE_PROVIDER=cloudinary`, Cloudinary keys, and optional Gmail SMTP keys.

```bash
docker compose --env-file .env.docker up --build -d
```

Open **http://localhost:3000**.

### Option B: Using Isolated Local MongoDB Container

No Atlas cluster required — MongoDB runs strictly on the internal Docker network with persistent volume `mongo_data`.

```bash
docker compose -f docker-compose.yml -f docker-compose.local-db.yml --env-file .env.docker up --build -d
```

*(If testing locally without Cloudinary, set `STORAGE_PROVIDER=local` and `ALLOW_LOCAL_STORAGE_IN_PROD=true` in `.env.docker` — files persist in the `backend_uploads` and `backend_storage` named volumes.)*

### Bootstrap Admin Account (One-Off)

```bash
docker compose -f docker-compose.yml -f docker-compose.local-db.yml --env-file .env.docker exec \
  -e ADMIN_NAME="Admin" \
  -e ADMIN_EMAIL="admin@example.com" \
  -e ADMIN_PASSWORD="<12-plus-char-password>" \
  backend npm run seed:admin
```

*(Never commit or hardcode real credentials; avoid running `seed:demo` against production MongoDB.)*

## 2. Development Mode (Hot Reload)

Uses `docker-compose.dev.yml` with bind mounts, Node 22 native `--watch`, Vite HMR on `5173`, and an isolated `mongo:7` database.

```bash
docker compose -f docker-compose.dev.yml up
```

- Frontend (Vite HMR): **http://localhost:5173**
- Backend (Node `--watch`): **http://localhost:5000**

Non-Docker local development (`cd backend && npm start` / `cd frontend && npm run dev`) continues to work identically.

## 3. Useful Operations & Logs

```bash
# Container status & health
docker compose ps

# Follow logs
docker compose logs -f
docker compose logs -f backend
docker compose logs -f frontend

# Verify health endpoint
curl http://localhost:3000/api/health

# Stop containers (preserves volumes)
docker compose -f docker-compose.yml -f docker-compose.local-db.yml down

# Stop and DELETE local Docker volumes (destructive — local dev only!)
docker compose -f docker-compose.yml -f docker-compose.local-db.yml down -v
```

## 4. Environment & Security Notes

- **Never commit `.env.docker` or `backend/.env`.** Only `.env.docker.example` is tracked.
- `.dockerignore` excludes `.env*`, `node_modules`, tests, logs, and local runtime storage from images.
- Backend container runs as non-root user `node` with `ENABLE_DEBUG_ROUTES="false"`.
- Same-origin `VITE_API_BASE_URL=/api` routes requests through Nginx (`Host`, `X-Forwarded-For`, `X-Forwarded-Proto`) with `TRUST_PROXY=1`, keeping rate limiting and CORS accurate.
- Database port `27017` is **not published** to the host.
- Gmail SMTP: set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, your Gmail address in `SMTP_USER`, and a Gmail **App Password** in `SMTP_PASS`.

## 5. VPS Deployment Overview

1. Install Docker Engine & Compose plugin on your Linux VPS (Ubuntu 22.04/24.04).
2. Clone the repository and create `.env.docker` with production `FRONTEND_URL`, `FRONTEND_APP_URL`, `PUBLIC_BASE_URL` (e.g., `https://learn.yourdomain.com`), `MONGO_URI` (Atlas), `JWT_SECRET`, `STORAGE_PROVIDER=cloudinary`, Cloudinary keys, and SMTP keys.
3. Run:
   ```bash
   docker compose --env-file .env.docker up --build -d
   ```
4. Place a TLS-terminating reverse proxy (Caddy or Nginx + Certbot) in front of `localhost:3000` for HTTPS.
5. Schedule MongoDB backups (or Atlas automated snapshots) and monitor `docker compose ps` and `/api/health`.
6. To deploy updates: `git pull && docker compose --env-file .env.docker up --build -d`.

## 6. Troubleshooting

- **Backend exits immediately on startup:** Check `docker compose logs backend`. Common causes: missing/short `JWT_SECRET`, unreachable `MONGO_URI`, or `NODE_ENV=production` with `STORAGE_PROVIDER=local` without `ALLOW_LOCAL_STORAGE_IN_PROD=true`.
- **Upload returns `413 Request Entity Too Large`:** Confirm file size stays within app limits (thumbnail 5 MB, image 10 MB, doc 15 MB, video 50 MB) and Nginx `client_max_body_size 55m;`.
- **CORS `403` errors:** Ensure `FRONTEND_URL` matches the exact browser origin (no trailing slash), e.g., `http://localhost:3000`.
- **Changes not reflected after edit in production Compose:** Rebuild with `docker compose --env-file .env.docker up --build -d`.
- **Database port conflict:** Local Docker MongoDB intentionally does not bind host port `27017`, so it will not conflict with a host MongoDB service.
