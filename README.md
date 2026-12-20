# Project R.A.V.E.N

A team-based cryptic and research puzzle hunt platform built for college quiz club events. Styled as an investigative case-file dossier, it supports scheduled puzzle releases, protected multimedia exhibits, atomic team scoring, hint deductions, real-time leaderboards, and a full organiser admin dashboard.

---

## Key Features

- **College Email OTP Authentication**: Passwordless 6-digit OTP sign-in restricted to configured email domains, backed by server-managed `HttpOnly` session cookies and role-based access control (`participant` / `admin`).
- **Team Management**: Create or join teams via invite codes with transactional team-size enforcement (default max: 3 members).
- **Case-File Puzzle Engine**: Supports Markdown descriptions, zoomable images, PDFs, and audio exhibits, with scheduled release timestamps (`release_at`) and prerequisite puzzle gating.
- **Protected Media Delivery**: Serves puzzle attachments via short-lived Cloudflare R2 presigned URLs (with a local protected storage fallback in development).
- **Fair, Atomic Scoring**: Server-authoritative timestamps, shared answer normalization, per-team/puzzle cooldowns, max-attempt limits, and `UNIQUE(team_id, puzzle_id)` solve constraints to prevent duplicate credits under concurrent submissions.
- **Timed & Cost-Based Hints**: Hints unlock after configurable delays and deduct points transactionally.
- **Live Leaderboard**: Real-time updates pushed over Server-Sent Events (SSE) with automatic 30-second polling fallback.
- **Organiser Admin Dashboard**: Manage puzzles, secrets, hints, file uploads, announcements, team rosters, suspicious submission activity, and manual score adjustments with audit logging.

---

## Tech Stack

| Workspace | Technologies |
| :--- | :--- |
| **Frontend** (`frontend/`) | React 19, TypeScript, Vite, Tailwind CSS, React Router, Lucide React |
| **Backend** (`backend/`) | Node.js, Express, TypeScript, Drizzle ORM, PostgreSQL, Zod, Helmet, `express-rate-limit`, Nodemailer, `@aws-sdk/client-s3` |
| **Shared** (`shared/`) | TypeScript, Zod (shared schemas, types, and answer normalization helpers) |

---

## Repository Structure

```text
.
├── backend/              # Express API, Drizzle schema, migrations, seed, and tests
├── frontend/             # Vite + React + Tailwind CSS single-page application
├── shared/               # Shared Zod schemas, types, and answer normalization logic
├── docs/
│   └── md/
│       ├── architecture.md         # System architecture and design goals
│       ├── implementation-plan.md  # Phased implementation roadmap
│       └── launch-checklist.md     # Pre-launch verification checklist
├── docker-compose.yml    # Local PostgreSQL 16 container (port 5439)
├── run-local.ps1         # Windows PowerShell one-command local startup script
├── .env.example          # Environment variable template
└── package.json          # npm workspaces root scripts
```

---

## Getting Started

### Prerequisites

- **Node.js** (v20+ recommended) and **npm**
- **Docker Desktop** (for local PostgreSQL via `docker-compose.yml`), or an external PostgreSQL instance (e.g., Neon)

### Option 1: One-Command Local Setup (Windows PowerShell)

```powershell
.\run-local.ps1
```

This script automatically:
1. Copies `.env.example` to `.env` if missing.
2. Installs npm dependencies if `node_modules/` is missing.
3. Starts the PostgreSQL 16 Docker container (`raven_postgres` on port `5439`) and waits until it is ready.
4. Pushes the Drizzle schema (`npm run db:push`) and runs the idempotent seed script (`npm run db:seed`).
5. Starts both the backend (`http://localhost:4000`) and frontend (`http://localhost:5173`) dev servers.

Pass `-SkipSeed` if you do not want to re-run seeding:

```powershell
.\run-local.ps1 -SkipSeed
```

### Option 2: Manual Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   Update `.env` as needed (see [Environment Variables](#environment-variables)).

3. **Start PostgreSQL** (if using Docker):
   ```bash
   docker compose up -d
   ```

4. **Push schema & seed database**:
   ```bash
   npm run db:push
   npm run db:seed
   ```

5. **Run development servers**:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:4000`
   - Health Check: `http://localhost:4000/api/health`

> **Note (Development Auth)**: When `SMTP_HOST` is left empty in `.env`, OTP codes are printed directly to the backend terminal console. The seed script creates an admin account for `admin@college.edu`.

---

## Environment Variables

Defined in [`.env.example`](.env.example):

| Variable | Description | Default / Example |
| :--- | :--- | :--- |
| `PORT` | Backend HTTP server port | `4000` |
| `NODE_ENV` | Runtime environment (`development` / `production`) | `development` |
| `FRONTEND_URL` | Allowed CORS origin for the frontend SPA | `http://localhost:5173` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://raven:raven_dev_password@localhost:5439/raven_db` |
| `SESSION_SECRET` | Secret for signing/securing sessions | `replace-with-long-random-secret-in-production` |
| `ALLOWED_EMAIL_DOMAINS` | Comma-separated allowed college email domains | `college.edu,student.college.edu` |
| `OTP_EXPIRY_MINUTES` | Validity duration for email OTPs in minutes | `10` |
| `SMTP_HOST` | SMTP server host (leave empty in dev to log OTPs to console) | *(empty)* |
| `SMTP_PORT` | SMTP server port | `587` |
| `SMTP_USER` | SMTP username | *(empty)* |
| `SMTP_PASS` | SMTP password | *(empty)* |
| `SMTP_FROM` | Sender address for OTP emails | `"Project R.A.V.E.N <noreply@college.edu>"` |
| `R2_ACCOUNT_ID` | Cloudflare R2 account ID (leave empty for local dev storage) | *(empty)* |
| `R2_ACCESS_KEY_ID` | Cloudflare R2 access key ID | *(empty)* |
| `R2_SECRET_ACCESS_KEY` | Cloudflare R2 secret access key | *(empty)* |
| `R2_BUCKET_NAME` | Cloudflare R2 private bucket name | `raven-assets` |

---

## Available Scripts

Run these from the repository root:

| Command | Description |
| :--- | :--- |
| `npm run dev` | Run backend and frontend dev servers concurrently |
| `npm run build` | Build `shared`, `backend`, and `frontend` workspaces |
| `npm run typecheck` | Run TypeScript type-checking across all workspaces |
| `npm run test` | Run unit and security tests in `shared` and `backend` |
| `npm run db:generate` | Generate Drizzle migration files |
| `npm run db:migrate` | Apply Drizzle migrations |
| `npm run db:push` | Push Drizzle schema directly to PostgreSQL |
| `npm run db:seed` | Seed default event settings, admin user, and sample puzzles |

---

## API Overview

The backend mounts the following route groups under `/api`:

- `GET /api/health` — Server and PostgreSQL connectivity check
- `/api/auth` — OTP request/verification, logout, and current session (`/me`)
- `/api/event` — Event status (`upcoming` / `live` / `concluded`), timestamps, and registration state
- `/api/teams` — Team creation, invite-code joining, roster, and leaving
- `/api/puzzles` — Published puzzle listing, puzzle details, and answer submissions
- `/api/hints` — Hint unlocking and point deductions
- `/api/assets` — Authorized presigned URL / protected media retrieval
- `/api/leaderboard` — Rankings and live SSE stream (`/stream`)
- `/api/admin` — Puzzle/secret/hint CRUD, asset uploads, announcements, audit logs, and score adjustments

---

## Documentation

- [System Architecture](docs/md/architecture.md)
- [Implementation Plan](docs/md/implementation-plan.md)
- [Launch Checklist](docs/md/launch-checklist.md)
