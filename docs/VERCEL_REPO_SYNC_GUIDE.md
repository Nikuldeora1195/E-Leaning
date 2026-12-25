# Vercel Separate-Repository Sync Guide

Vercel currently deploys from the standalone private repository `Nikuldeora1195/learnmax-vercel`, while the full LearnMax monorepo lives in `Nikuldeora1195/E-Leaning` (which also powers Render).

The workflow [`.github/workflows/sync-frontend-vercel.yml`](../.github/workflows/sync-frontend-vercel.yml) keeps `learnmax-vercel` synchronized automatically whenever `frontend/**` changes on `main` — using a **normal fast-forward push (never `--force`)**.

## One-Time Setup (Deploy Key — Recommended)

Using a **Deploy Key** is safer than a Personal Access Token because write access is restricted strictly to `Nikuldeora1195/learnmax-vercel`.

### 1. Generate a dedicated SSH key pair locally (no passphrase)

```powershell
ssh-keygen -t ed25519 -C "github-actions-learnmax-vercel-sync" -f "$env:USERPROFILE\.ssh\learnmax_vercel_sync" -N '""'
```

### 2. Add the **public** key to `Nikuldeora1195/learnmax-vercel`

1. Open `https://github.com/Nikuldeora1195/learnmax-vercel/settings/keys`.
2. Click **Add deploy key**.
3. Title: `E-Leaning frontend sync`
4. Key: paste contents of `learnmax_vercel_sync.pub`.
5. Check **Allow write access**.
6. Save.

### 3. Add the **private** key as a secret in `Nikuldeora1195/E-Leaning`

1. Open `https://github.com/Nikuldeora1195/E-Leaning/settings/secrets/actions`.
2. Click **New repository secret**.
3. Name: **`VERCEL_REPO_DEPLOY_KEY`**
4. Value: paste full contents of `learnmax_vercel_sync` (including `BEGIN`/`END` lines).
5. Save.
6. Delete the local private key copy if you no longer need it locally.

### 4. Verify Vercel project settings on `learnmax-vercel`

Because `frontend/` contents are synced to the **root** of `learnmax-vercel`:

- **Root Directory:** *(empty / `./` — NOT `frontend`)*
- **Framework Preset:** `Vite`
- **Install Command:** `npm ci`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Node.js Version:** `22.x`
- **Environment Variable:** `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api`

### 5. Run the initial sync

After pushing `.github/workflows/sync-frontend-vercel.yml` to `E-Leaning`:

1. Open `https://github.com/Nikuldeora1195/E-Leaning/actions`.
2. Select **Sync Frontend to Vercel Repo** → **Run workflow** → **`main`**.
3. Confirm a commit `sync(frontend): update from E-Leaning@<sha>` appears on `learnmax-vercel` and Vercel automatically builds and deploys it.

## Security Guarantees

- **Included:** `package.json`, `package-lock.json`, `.nvmrc`, `vercel.json`, `vite.config.js`, `eslint.config.js`, `postcss.config.js`, `tailwind.config.js`, `index.html`, `.gitignore`, `.env.example`, `public/`, `src/`.
- **Excluded (never synced):** `.env`, `.env.*` (except `.env.example`), `backend/`, `node_modules/`, `dist/`, `coverage/`, `playwright-report/`, `test-results/`, `*.log`, `Dockerfile`, `.dockerignore`, `nginx.conf`.
- **No force-push:** Uses standard `git push origin main`.
- **Legacy cleanup & tree verification:** Safe deletions of obsolete `backend/`, `uploads/`, or `.env` files already present in the target mirror are allowed and logged, while any addition/modification of forbidden files or any forbidden file remaining in `git ls-files` aborts the push immediately.
- **Author preservation:** Commits inherit the source commit's author name and email (override optionally via `SYNC_COMMIT_NAME` / `SYNC_COMMIT_EMAIL` repo vars) so Vercel Hobby accepts the deployment author.
- **Least privilege:** Source repo job uses `permissions: contents: read`; temporary SSH key is deleted in `if: always()`.

## Alternative: Connecting `E-Leaning` Directly to Vercel

On the Vercel **Hobby** plan, personal GitHub repos under your own account (`Nikuldeora1195/E-Leaning`) can normally connect directly with **Root Directory** = `frontend`. A separate repo is only required if:
- The source repo belongs to a GitHub Organization (Vercel Hobby restricts org repos), OR
- You intentionally want a frontend-only repo decoupled from the backend monorepo, OR
- You hit Hobby commit-author restrictions on collaborative commits.
