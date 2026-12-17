# Project R.A.V.E.N — Step-by-Step Implementation Plan

This plan breaks down the implementation of **Project R.A.V.E.N** into 9 sequential phases, prioritizing core security, fair scoring, and reliability before visual polish and secondary features.

---

## Phase 0: Project Setup & Infrastructure
**Goal**: Establish the repository, tooling, database connection, object storage, and email delivery.

1. **Initialize Workspace**:
   - Set up `frontend/` (Vite + React + TypeScript + Tailwind CSS), `backend/` (Node.js + Express + TypeScript), and `shared/` (shared Zod schemas, types, answer normalization helpers).
   - Configure ESLint, Prettier, `tsconfig.json`, and `dotenv` / environment variable validation (`zod` env schema).
2. **Provision Core Services**:
   - **Database**: Create a persistent PostgreSQL instance (e.g., Neon PostgreSQL — avoid 30-day expiring free tiers).
   - **Object Storage**: Create a private Cloudflare R2 bucket and generate S3-compatible API credentials.
   - **Email (OTP)**: Set up transactional email provider (e.g., Resend or college SMTP) for college email OTP delivery.
3. **Health Check**:
   - Implement `GET /api/health` verifying Express + PostgreSQL connectivity.

**Exit Criteria**: Local dev servers start cleanly; `/api/health` returns `200 OK` with DB connected.

---

## Phase 1: Database Schema & Authentication (College Email OTP)
**Goal**: Define the full relational schema and implement secure, server-managed authentication.

1. **Drizzle Schema & Migrations**:
   - Implement tables in `backend/src/db/schema.ts`: `users`, `sessions`, `email_otps`, `teams`, `team_members`, `puzzles`, `puzzle_secrets`, `puzzle_assets`, `submissions`, `solves`, `hints`, `hint_uses`, `announcements`, `admin_audit_logs`, `event_settings`.
   - Add indexes (`submissions(team_id, puzzle_id, created_at)`, `solves(team_id, solved_at)`, `puzzles(status, release_at)`) and unique constraints (`solves(team_id, puzzle_id)`, `hint_uses(team_id, hint_id)`, `team_members(user_id)`).
   - Run initial Drizzle migration and create a seed script for an initial admin user and `event_settings`.
2. **College Email OTP Flow**:
   - `POST /api/auth/request-otp`: Validate allowed college email domain, rate-limit requests, generate 6-digit OTP, store `bcrypt`/SHA-256 hash in `email_otps` with 10-minute expiry, send email.
   - `POST /api/auth/verify-otp`: Verify OTP hash & attempt limit, upsert `users` (`is_verified = true`), create row in `sessions`, set `HttpOnly`, `Secure`, `SameSite=Lax` cookie.
   - `POST /api/auth/logout` & `GET /api/auth/me`.
3. **Auth & RBAC Middleware**:
   - `requireAuth`: Attaches `req.user` and `req.team` (if in a team) from session cookie.
   - `requireAdmin`: Checks `req.user.role === 'admin'`.

**Exit Criteria**: Users can sign in with college email OTP; invalid domains or expired/reused OTPs are rejected; sessions persist across refreshes.

---

## Phase 2: Team Management & Event State
**Goal**: Allow verified participants to form ~3-person teams and enforce event status rules.

1. **Event Settings**:
   - `GET /api/event/status`: Returns `upcoming` | `live` | `concluded`, start/end timestamps, and registration status.
2. **Team Endpoints**:
   - `POST /api/teams`: Create team with unique name, generate short invite code, add creator as `leader` in `team_members` inside a DB transaction.
   - `POST /api/teams/join`: Join team by `invite_code`; enforce `max_team_size` (default 3) using row-level locking or transactional count check.
   - `GET /api/teams/me`: Return team details, member list, and team's solve/hint summary.
   - `POST /api/teams/leave`: Allow leaving before event start (or per configurable rule).
3. **Frontend Pages**:
   - Landing page (Raven branding, rules, FAQs, schedule, live countdown, event status badge).
   - Login / OTP verification page and Team Create / Join page.

**Exit Criteria**: Users can create/join teams up to the size limit; 4th member join is rejected; a user cannot belong to two teams.

---

## Phase 3: Puzzle Engine & Protected Media
**Goal**: Serve dynamic puzzles (text, images, PDFs, audio) while keeping unreleased puzzles and assets strictly private.

1. **Puzzle Visibility & Progression Logic**:
   - `GET /api/puzzles`: Return published puzzles where `release_at <= NOW()` (and mark `upcoming` puzzles as locked/teaser without revealing content if configured). Include `is_solved`, `is_locked` (unmet `prerequisite_puzzle_id`), and `points`.
   - `GET /api/puzzles/:id`: Enforce `status = 'published'`, `release_at <= NOW()`, and prerequisite check. Never join `puzzle_secrets`.
2. **Protected Asset Delivery**:
   - `GET /api/assets/:assetId/url`: Verify user is authenticated, belongs to an active team, and is authorized to view the parent puzzle; generate a short-lived (5-minute) Cloudflare R2 presigned URL.
3. **Frontend Puzzle View**:
   - Dedicated puzzle page (`/puzzles/:slug`) styled as an investigative case file (`CASE FILE`, `STATUS: UNSOLVED/SOLVED`, `EXHIBIT` media).
   - Renderers for Markdown text, zoomable images, embedded/downloadable PDFs, and audio players.
   - Single unique answer input textbox + submission feedback banner + attempt history drawer.

**Exit Criteria**: Published puzzles render all media types; unreleased puzzle IDs and asset URLs return `403/404`.

---

## Phase 4: Answer Validation, Scoring, Hints & Rate Limiting
**Goal**: Guarantee accurate, cheat-resistant answer checking and atomic point awards.

1. **Answer Normalization & Validation (`shared/`)**:
   - Trim leading/trailing whitespace; collapse internal spaces; apply case-insensitivity unless `case_sensitive = true`.
   - Support multiple accepted answers in `puzzle_secrets.accepted_answers_json`.
2. **Submission Endpoint (`POST /api/puzzles/:id/submit`)**:
   - Apply express rate limiter + per-`(team_id, puzzle_id)` cooldown check + `max_attempts` check.
   - Inside a DB transaction:
     - Record every attempt in `submissions` with server `TIMESTAMPTZ` and IP.
     - If correct, `INSERT INTO solves ... ON CONFLICT (team_id, puzzle_id) DO NOTHING`.
     - If inserted, trigger leaderboard SSE broadcast.
3. **Hint System**:
   - `GET /api/puzzles/:id` returns hint metadata (locked/unlocked status, cost, unlock timer) without revealing locked hint text.
   - `POST /api/hints/:hintId/unlock`: Check unlock conditions (e.g., time elapsed since puzzle release), insert into `hint_uses` with `UNIQUE(team_id, hint_id)` inside a transaction, deduct points, and return hint text.

**Exit Criteria**: Simultaneous submissions from two team members credit the team exactly once; cooldowns block rapid brute-forcing; hint deductions reflect accurately.

---

## Phase 5: Live Leaderboard & Participant Progress
**Goal**: Provide near-real-time rankings and a clear team progress dashboard.

1. **Leaderboard Query**:
   - `GET /api/leaderboard`: Aggregate `solves.points_awarded - hint_uses.points_deducted + admin_adjustments` per active team, ordered by `score DESC`, `last_solve_at ASC`, `created_at ASC`.
2. **Real-Time SSE + Polling Fallback**:
   - `GET /api/leaderboard/stream`: Maintain lightweight SSE connections; broadcast updated top rankings / event trigger whenever a solve, hint penalty, or admin score adjustment occurs.
   - Frontend `useLeaderboardStream` hook with automatic fallback to 30-second polling if SSE disconnects.
3. **Participant Progress & Announcements**:
   - Team dashboard showing solved vs pending puzzles, earned points, used hints, and submission history.
   - Announcements banner/feed (`GET /api/announcements`) with pinned notices.

**Exit Criteria**: Solving a puzzle updates the live leaderboard within seconds without full page reload; tie-breakers rank earlier solves higher.

---

## Phase 6: Organiser / Admin Dashboard & Audit Logs
**Goal**: Give organisers full operational control without code deployments.

1. **Puzzle & Secret Management**:
   - Create, edit, schedule (`release_at`), publish, unpublish, and archive puzzles.
   - Set/update `puzzle_secrets` (accepted answers, normalization flags, cooldown, max attempts).
   - Upload/remove attachments directly to Cloudflare R2 via backend multipart upload.
   - Configure hints (text, point cost, unlock delay).
2. **Monitoring & Moderation**:
   - View teams, members, solve times, and full submission logs.
   - "Suspicious Activity" view flagging teams/users with high failed submission velocity.
   - Manual score adjustment form requiring a reason string, persisted to `admin_audit_logs`.
   - Announcements CRUD (pin/unpin, categories).

**Exit Criteria**: Organisers can publish a new puzzle with media and hints live, adjust a team's score, and verify the action appears in `admin_audit_logs`.

---

## Phase 7: UI Polish, Raven Theme & Responsiveness
**Goal**: Deliver a cohesive, atmospheric, and accessible experience across devices.

1. **Raven & Case-File Visual System**:
   - Dark atmospheric palette, subtle raven/dossier accents, monospace case metadata (`CASE FILE`, `EXHIBIT`, `STATUS`), crisp typography for long-form riddles.
2. **UX States & Time Formatting**:
   - Consistent loading skeletons, empty states, clear error messages, and success animations on solve.
   - Format all displayed timestamps in **IST (`Asia/Kolkata`)**.
   - Test mobile layouts (360px–430px) for puzzle reading, image zooming, and answer submission.

**Exit Criteria**: All core flows are usable on both mobile phones and laptops with zero horizontal overflow or unreadable media.

---

## Phase 8: Testing, Load Testing & Launch Readiness
**Goal**: Verify correctness, concurrency safety, security, and hosting stability before launch.

1. **Automated & Integration Tests**:
   - Test OTP auth, team size limits, puzzle visibility gating, answer normalization, hint deductions, and admin RBAC.
   - **Concurrency Test**: Fire 10 simultaneous `POST /submit` requests with the correct answer from members of the same team and assert `solves` has exactly 1 row.
   - **Leak Check**: Verify `puzzle_secrets` and unreleased `puzzle_assets` cannot be accessed by normal participants.
2. **Load & Hosting Verification**:
   - Simulate ~200 concurrent users viewing puzzles, submitting answers, and listening to SSE.
   - Verify DB connection pool limits, R2 quotas, and backend cold-start behavior.
3. **Backup & Pilot**:
   - Configure automated daily PostgreSQL backups and test a full restore.
   - Run a small closed pilot with quiz club members, then freeze major changes before event launch.

**Exit Criteria**: All security, concurrency, and backup restore checks pass; pilot participants complete a mock hunt end-to-end.
