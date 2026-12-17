# Project R.A.V.E.N — System Architecture

## 1. Overview & Design Goals

**Project R.A.V.E.N** is a ~1-month, team-based cryptic and research puzzle hunt organized by the college quiz club for roughly **200 participants** (teams of ~3 members).

### Core Goals
- **Smooth Participant Experience**: Responsive dark "case-file / dossier" UI (raven mascot, typewriter/case-file metadata, clear states) across desktop and mobile.
- **Security & Fair Competition**: Answers and unreleased puzzle content never leave the server; team permissions, rate limits, and anti-brute-force controls protect scoring integrity.
- **Accurate, Atomic Scoring**: Server-authoritative timestamps (`TIMESTAMPTZ`), transactional solve recording, and duplicate-solve prevention under concurrent team submissions.
- **Dynamic Operations**: Organisers can create, schedule, publish, and update puzzles, hints, and announcements without redeploying the site.

---

## 2. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["Client (Browser / Mobile)"]
        SPA["React + TypeScript + Vite + Tailwind CSS"]
    end

    subgraph Edge["Hosting & Storage"]
        FEHost["Vercel / Cloudflare Pages (Static SPA)"]
        R2["Cloudflare R2 (Private Bucket: Images, PDFs, Audio)"]
    end

    subgraph Backend["Backend API (Node.js + Express + TypeScript)"]
        API["REST API + Auth/RBAC + Rate Limiter"]
        SSE["SSE Broadcaster (Leaderboard & Announcements)"]
        EmailSvc["Email Service (College OTP Delivery)"]
    end

    subgraph Data["Database (PostgreSQL + Drizzle ORM)"]
        PG[("Neon / Managed PostgreSQL")]
    end

    SPA -->|HTTPS JSON + Cookies| API
    SPA -->|EventSource SSE| SSE
    SPA -->|Short-lived Presigned URL| R2
    FEHost -.->|Serves| SPA
    API -->|Drizzle Queries & Transactions| PG
    API -->|Generate Presigned URLs / Upload| R2
    API -->|Send OTP| EmailSvc
    API -->|Emit Solve/Announcement Event| SSE
```

---

## 3. Recommended Technology Stack

| Layer | Technology | Role & Justification |
| :--- | :--- | :--- |
| **Frontend** | React, TypeScript, Vite | Fast SPA build, strong typing, clean component model for puzzle formats. |
| **Styling** | Tailwind CSS | Rapid, consistent dark raven/dossier theme and mobile responsiveness. |
| **Backend** | Node.js, Express, TypeScript | Unified TypeScript codebase, straightforward middleware for auth, rate-limiting, and SSE. |
| **Database** | PostgreSQL + Drizzle ORM | ACID transactions for scoring, `UNIQUE` constraints against race conditions, type-safe schema & migrations. |
| **Authentication** | Server-managed sessions (HTTP-only cookies) + College Email OTP | Prevents unauthorized accounts; avoids client-side JWT tampering risks. |
| **Real-time Updates** | Server-Sent Events (SSE) + polling fallback | Lightweight, unidirectional push for leaderboard & announcement updates without WebSocket overhead. |
| **File Storage** | Cloudflare R2 (private bucket) | Zero egress fees, S3-compatible presigned URLs for protected puzzle media. |
| **Frontend Hosting** | Vercel or Cloudflare Pages | Global CDN, instant previews, free tier suitable for ~200 users. |
| **Backend Hosting** | Node.js host (Railway / Render / Fly.io) | Persistent process for SSE connections and predictable response times. |
| **Database Hosting** | Neon PostgreSQL (or Supabase) | Persistent beyond 30 days (avoids Render free Postgres 30-day expiry). |

---

## 4. Proposed Repository Structure

A clean workspace separating frontend, backend, and shared types/validation schemas:

```text
gnosisEvent/
├── docs/
│   ├── Project RAVEN dox.pdf
│   ├── architecture.md
│   └── implementation-plan.md
├── shared/                  # Shared TypeScript types, Zod schemas, answer normalization helpers
├── backend/
│   ├── src/
│   │   ├── config/          # Env validation, DB pool, R2 client, mailer
│   │   ├── db/              # Drizzle schema, migrations, seed scripts
│   │   ├── middleware/      # Auth session, admin RBAC, team guard, rate limiters, error handler
│   │   ├── modules/
│   │   │   ├── auth/        # OTP request/verify, login, logout, me
│   │   │   ├── teams/       # Create, join via invite code, leave/manage
│   │   │   ├── puzzles/     # List visible puzzles, puzzle detail, unlock rules
│   │   │   ├── submissions/ # Validate answer, record attempt, transactional solve
│   │   │   ├── hints/       # List hints, unlock hint, apply penalty
│   │   │   ├── leaderboard/ # Rankings query, SSE stream
│   │   │   ├── assets/      # Authorized presigned URL generation
│   │   │   └── admin/       # Puzzle/hint/team/score CRUD, audit logs, announcements
│   │   └── server.ts
│   └── package.json
└── frontend/
    ├── src/
    │   ├── api/             # Typed fetch wrapper & SSE client
    │   ├── components/      # UI primitives, Raven/Dossier layout, media viewers
    │   ├── pages/           # Landing, Auth, Team, Puzzles, PuzzleDetail, Leaderboard, Admin
    │   ├── hooks/           # useAuth, useLeaderboardStream, useCountdown
    │   └── main.tsx
    └── package.json
```

---

## 5. Database Design (PostgreSQL)

All timestamps use `TIMESTAMPTZ` generated by the server. Public puzzle data is strictly separated from `puzzle_secrets`.

### Core Tables

| Table | Purpose | Key Columns & Constraints |
| :--- | :--- | :--- |
| `users` | Participant & admin accounts | `id` (UUID PK), `email` (UNIQUE, college domain), `name`, `role` (`participant` \| `admin`), `is_verified`, `created_at` |
| `sessions` | Server-managed login sessions | `id` (token hash PK), `user_id` (FK -> `users`), `expires_at`, `created_at` |
| `email_otps` | College email OTP verification | `id` (PK), `email`, `otp_hash`, `expires_at`, `attempts`, `consumed_at` |
| `teams` | Competing teams | `id` (UUID PK), `name` (UNIQUE), `invite_code` (UNIQUE), `status` (`active` \| `disqualified`), `created_at` |
| `team_members` | User-to-team mapping | `id` (PK), `team_id` (FK -> `teams`), `user_id` (UNIQUE FK -> `users`, enforces 1 team per user), `role` (`leader` \| `member`), `joined_at` |
| `puzzles` | Public puzzle metadata & content | `id` (UUID PK), `slug` (UNIQUE), `title`, `case_code`, `description_md`, `instructions_md`, `points`, `status` (`draft` \| `scheduled` \| `published` \| `archived`), `release_at`, `prerequisite_puzzle_id` (nullable FK), `max_attempts` (nullable), `cooldown_seconds` |
| `puzzle_secrets` | **Server-only** answer validation data | `puzzle_id` (PK/FK -> `puzzles`), `accepted_answers_json` (hashed or normalized variants), `case_sensitive`, `strip_spaces`, `validation_mode` (`exact` \| `normalized` \| `regex`) |
| `puzzle_assets` | Media attachment references | `id` (PK), `puzzle_id` (FK -> `puzzles`), `type` (`image` \| `pdf` \| `audio` \| `other`), `r2_key`, `filename`, `mime_type`, `size_bytes`, `sort_order` |
| `submissions` | Full audit log of every attempt | `id` (PK), `team_id` (FK), `puzzle_id` (FK), `user_id` (FK), `submitted_text`, `is_correct`, `ip_address`, `created_at` |
| `solves` | Official successful solves | `id` (PK), `team_id` (FK), `puzzle_id` (FK), `solved_by_user_id` (FK), `points_awarded`, `solved_at` (`TIMESTAMPTZ`), **`UNIQUE(team_id, puzzle_id)`** |
| `hints` | Configurable puzzle hints | `id` (PK), `puzzle_id` (FK), `sort_order`, `content`, `cost_points`, `unlock_after_minutes` (nullable) |
| `hint_uses` | Hints unlocked by each team | `id` (PK), `team_id` (FK), `hint_id` (FK), `unlocked_by_user_id` (FK), `points_deducted`, `unlocked_at`, **`UNIQUE(team_id, hint_id)`** |
| `announcements` | Event notices & updates | `id` (PK), `title`, `body_md`, `category` (`info` \| `release` \| `maintenance` \| `rule_change`), `is_pinned`, `created_by`, `created_at` |
| `admin_audit_logs` | Immutable log of admin actions | `id` (PK), `admin_user_id` (FK), `action`, `target_type`, `target_id`, `metadata_json`, `created_at` |
| `event_settings` | Dynamic event configuration | `key` (PK), `value_json` (e.g., `event_status`, `start_at`, `end_at`, `max_team_size`, `registration_open`) |

### Key Indexes
- `submissions (team_id, puzzle_id, created_at DESC)` — fast attempt counting, cooldown checks, and team history.
- `solves (team_id, solved_at)` and `solves (puzzle_id, solved_at)` — leaderboard aggregation and first-blood queries.
- `puzzles (status, release_at)` — filtering currently visible puzzles.

---

## 6. API Surface

### Public & Participant Endpoints
- **Auth**: `POST /api/auth/request-otp`, `POST /api/auth/verify-otp`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Event**: `GET /api/event/status`, `GET /api/announcements`
- **Teams**: `POST /api/teams`, `POST /api/teams/join`, `GET /api/teams/me`, `POST /api/teams/leave`
- **Puzzles**: `GET /api/puzzles` (returns published/released puzzles + team solve status + locked/upcoming indicators), `GET /api/puzzles/:id` (enforces release & prerequisite rules)
- **Assets**: `GET /api/assets/:assetId/url` (verifies user & puzzle visibility, returns short-lived R2 presigned URL)
- **Submissions**: `POST /api/puzzles/:id/submit`, `GET /api/puzzles/:id/submissions` (team's own attempts)
- **Hints**: `POST /api/hints/:hintId/unlock`
- **Leaderboard**: `GET /api/leaderboard`, `GET /api/leaderboard/stream` (SSE)

### Admin Endpoints (Protected by `requireAdmin` RBAC)
- `GET/POST/PATCH/DELETE /api/admin/puzzles`
- `PUT /api/admin/puzzles/:id/secret`
- `POST/DELETE /api/admin/puzzles/:id/assets`
- `POST/PATCH/DELETE /api/admin/hints`
- `GET /api/admin/teams`, `PATCH /api/admin/teams/:id/status`
- `GET /api/admin/submissions` (includes suspicious activity filter)
- `POST /api/admin/scores/adjust` (logged to `admin_audit_logs`)
- `POST/PATCH/DELETE /api/admin/announcements`
- `GET /api/admin/audit-logs`

---

## 7. Core Request Flows

### A. Answer Submission & Atomic Scoring
1. Participant submits answer via the single textbox (`POST /api/puzzles/:id/submit`).
2. Middleware verifies authenticated session, active team membership, and puzzle visibility/unlocked status.
3. Rate-limiter & cooldown check:
   - Per-user/IP burst rate limit.
   - Per-`(team_id, puzzle_id)` cooldown and `max_attempts` check against `submissions`.
4. Backend fetches `puzzle_secrets` for `puzzle_id`, normalizes the submitted string (trim, optional lowercase/whitespace collapse), and compares against accepted answers.
5. **Inside a PostgreSQL Transaction**:
   - Insert row into `submissions` (`is_correct`, server `TIMESTAMPTZ`).
   - If correct: attempt `INSERT INTO solves ... ON CONFLICT (team_id, puzzle_id) DO NOTHING`.
   - Only if the insert succeeds (first solve for that team) does it award points and emit an SSE `leaderboard_update` event.
6. Return clear feedback (`correct`, `already_solved`, `incorrect`, or `rate_limited` with retry-after) without ever exposing the answer.

### B. Protected Puzzle Media
1. Organiser uploads image/PDF/audio through the Admin Dashboard -> Backend uploads to private Cloudflare R2 bucket and stores metadata in `puzzle_assets`.
2. When an authorized participant opens a puzzle, the frontend requests `/api/assets/:assetId/url`.
3. Backend confirms the puzzle is `published`, `release_at <= NOW()`, and any prerequisite is solved by the user's team, then issues a short-lived (e.g., 5-minute) presigned R2 URL. Unreleased puzzle assets remain unreachable.

### C. Leaderboard Calculation & Tie-Breaking
Score for each active team is derived authoritatively on the backend:
$$\text{Total Score} = \sum \text{solves.points\_awarded} - \sum \text{hint\_uses.points\_deducted} + \sum \text{admin\_adjustments}$$
- **Tie-breaker**: Ordered by `Total Score DESC`, then `MAX(solves.solved_at) ASC` (earliest timestamp of reaching that score), then `teams.created_at ASC`.

---

## 8. Security & Reliability Controls

- **Zero Client-Side Secrets**: `puzzle_secrets` is never selected in public/participant queries.
- **No Trust in Client IDs**: `team_id` is always resolved server-side from `req.user.id` via `team_members`.
- **XSS / SQLi / CSRF Protection**: Parameterized queries via Drizzle ORM, strict input validation with Zod, sanitized Markdown rendering on frontend, `HttpOnly` + `SameSite=Lax` + `Secure` cookies.
- **Auditability**: Every admin score adjustment, puzzle secret edit, and status change writes to `admin_audit_logs`.
- **Timezones**: All DB timestamps stored in UTC `TIMESTAMPTZ`; formatted to **IST (`Asia/Kolkata`)** in the UI.
- **Database Persistence & Backups**: Avoid 30-day expiring free tiers for PostgreSQL; schedule automated daily logical backups (`pg_dump`) before and during the 1-month event.
