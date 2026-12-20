# Project R.A.V.E.N — Detailed Step-by-Step Build Guide

This guide walks through how **Project R.A.V.E.N** is built from scratch based on the actual implemented codebase. For each step, it explains **what technology is used and why**, **which files are created**, and **what the code does**.

---

## Step 1: Monorepo Workspace & Infrastructure Setup

### Technology & Why
- **npm Workspaces** (`package.json`): Splits the project into three coordinated packages—`shared` (`@raven/shared`), `backend` (`@raven/backend`), and `frontend` (`@raven/frontend`)—so TypeScript types, Zod validation schemas, and answer-matching logic are shared without duplication.
- **concurrently**: Runs the backend (`tsx watch`) and frontend (`vite`) dev servers together via `npm run dev`.
- **Docker + PostgreSQL 16** (`docker-compose.yml`): Provides a reproducible local PostgreSQL database on port `5439` (`raven_db`) with persistent volume `raven_pgdata`.
- **Zod + dotenv** (`backend/src/config/env.ts`): Loads `.env` and validates all environment variables at startup, exiting immediately with field-level errors if configuration is invalid.

### What the Code Does
1. **Root `package.json`**: Defines workspaces (`shared`, `backend`, `frontend`) and unified scripts (`dev`, `build`, `typecheck`, `test`, `db:generate`, `db:migrate`, `db:push`, `db:seed`).
2. **`backend/src/config/env.ts`**:
   - Parses `PORT`, `NODE_ENV`, `FRONTEND_URL`, `DATABASE_URL`, `SESSION_SECRET`, `ALLOWED_EMAIL_DOMAINS`, `OTP_EXPIRY_MINUTES`, `SMTP_*`, and `R2_*` through `envSchema`.
   - Computes `allowedDomains` (lowercased array) and `hasR2Config` (boolean indicating whether Cloudflare R2 credentials are present).
3. **`backend/src/server.ts`**:
   - Configures Express with `helmet()` (security headers), `cors({ origin: env.FRONTEND_URL, credentials: true })` (allows cross-origin cookie auth), `express.json({ limit: '1mb' })`, and `cookieParser()`.
   - Exposes `GET /api/health`, which runs `SELECT 1` via Drizzle ORM to verify database connectivity (`200 OK` with `{ status: 'ok', db: 'connected' }` or `503`).
   - Attaches `attachAuth` middleware globally before mounting all `/api/*` routers, plus a final 500 error handler.

---

## Step 2: Shared Contracts & Answer Validation (`@raven/shared`)

### Technology & Why
- **TypeScript + Zod** (`shared/src/index.ts`): Guarantees that request payloads and API responses match between `frontend` and `backend`, and keeps answer normalization identical in tests and runtime.

### What the Code Does
1. **Zod Request Schemas**:
   - `requestOtpSchema`: Trims and lowercases `email`, enforcing valid email format.
   - `verifyOtpSchema`: Validates `email`, 6-digit `otp` (`/^\d{6}$/`), and optional `name` (2–80 chars).
   - `createTeamSchema`: Enforces team names between 3–40 characters matching `/^[a-zA-Z0-9 _-]+$/`.
   - `joinTeamSchema`: Uppercases and validates `inviteCode` (4–16 chars).
   - `submitAnswerSchema`: Trims `answer` (1–500 chars).
2. **DTO Interfaces**: Defines `EventStateDTO`, `UserDTO`, `TeamMemberDTO`, `TeamDTO`, `PuzzleSummaryDTO`, `PuzzleAssetDTO`, `PuzzleHintDTO`, `PuzzleDetailDTO`, `SubmissionDTO`, `LeaderboardEntryDTO`, and `TeamProgressDTO`.
3. **Answer Normalization & Matching**:
   - `normalizeAnswer(input, options)`: Trims leading/trailing whitespace, collapses internal whitespace runs into a single space (`stripSpaces` default `true`), and lowercases (`caseSensitive` default `false`).
   - `isAnswerMatch(submitted, secret)`: Evaluates `submitted` against `secret.acceptedAnswersJson` using one of three modes:
     - `'exact'`: Direct string equality (respecting `caseSensitive`).
     - `'regex'`: Tests each pattern in `acceptedAnswersJson` with `new RegExp(pattern, flags)`.
     - `'normalized'` (default): Compares `normalizeAnswer(submitted)` against `normalizeAnswer(ans)` for each accepted answer.

---

## Step 3: Relational Database Schema & Seeding

### Technology & Why
- **PostgreSQL + Drizzle ORM** (`backend/src/db/schema.ts`, `backend/src/db/index.ts`): Provides ACID transactions for concurrent team actions (joining teams, awarding solves, unlocking hints) and `UNIQUE` indexes to prevent race conditions.

### What the Code Does
1. **Core Tables in `backend/src/db/schema.ts`**:
   - **Auth & Users**:
     - `users`: `id` (UUID), `email` (unique), `name`, `role` (`'participant' | 'admin'`), `isVerified`.
     - `sessions`: `id` (SHA-256 hash of raw session token), `userId`, `expiresAt`.
     - `emailOtps`: `id`, `email`, `otpHash`, `attempts`, `expiresAt`, `consumedAt`.
   - **Teams**:
     - `teams`: `id`, `name` (unique), `inviteCode` (unique), `status` (`'active' | 'disqualified'`).
     - `teamMembers`: `teamId`, `userId` (unique—enforces 1 team per user at the DB level), `role` (`'leader' | 'member'`).
   - **Puzzles, Secrets & Media**:
     - `puzzles`: `id`, `slug` (unique), `title`, `caseCode`, `descriptionMd`, `instructionsMd`, `points`, `status` (`'draft' | 'scheduled' | 'published' | 'archived'`), `releaseAt`, `prerequisitePuzzleId`, `maxAttempts`, `cooldownSeconds`, `sortOrder`.
     - `puzzleSecrets`: `puzzleId` (PK), `acceptedAnswersJson` (`jsonb`), `caseSensitive`, `stripSpaces`, `validationMode`. Kept in a separate table so public puzzle queries never accidentally leak answers.
     - `puzzleAssets`: `id`, `puzzleId`, `type` (`'image' | 'pdf' | 'audio' | 'other'`), `r2Key`, `filename`, `mimeType`, `sizeBytes`, `sortOrder`.
   - **Gameplay & Scoring**:
     - `submissions`: Logs every attempt (`teamId`, `puzzleId`, `userId`, `submittedText`, `isCorrect`, `ipAddress`, `createdAt`) with composite index `(teamId, puzzleId, createdAt)` for fast cooldown checks.
     - `solves`: Records first solve per `(teamId, puzzleId)` with `uniqueIndex('solves_team_puzzle_uniq')`, `solvedByUserId`, `pointsAwarded`, and `solvedAt`.
     - `hints`: `puzzleId`, `sortOrder`, `content`, `costPoints`, `unlockAfterMinutes`.
     - `hintUses`: Records unlocked hints with `uniqueIndex('hint_uses_team_hint_uniq')` on `(teamId, hintId)` and `pointsDeducted`.
   - **Operations & Config**:
     - `announcements`: `title`, `bodyMd`, `category`, `isPinned`, `createdBy`.
     - `adminAuditLogs`: `adminUserId`, `action`, `targetType`, `targetId`, `metadataJson`.
     - `eventSettings`: Key-value `jsonb` store for `event_status`, `start_at`, `end_at`, `registration_open`, and `max_team_size`.
2. **Idempotent Seeding (`backend/src/db/seed.ts`)**:
   - Inserts default `event_settings` (`event_status: 'live'`, `max_team_size: 3`, `registration_open: true`), an initial admin user (`admin@college.edu`), and sample puzzles with `onConflictDoNothing` so re-running `npm run db:seed` is safe.

---

## Step 4: College Email OTP Authentication & RBAC

### Technology & Why
- **Node.js `crypto` + `express-rate-limit` + Nodemailer** (`backend/src/services/email.ts`, `backend/src/modules/auth/auth.routes.ts`): Passwordless authentication restricted to college email domains, using `HttpOnly` cookies rather than `localStorage` JWTs so tokens cannot be stolen via XSS.

### What the Code Does
1. **Email Service (`backend/src/services/email.ts`)**:
   - If `SMTP_HOST` is configured, sends a styled HTML + text email via Nodemailer.
   - If `SMTP_HOST` is empty (local development), logs the 6-digit OTP directly to the backend console.
2. **Auth Routes (`backend/src/modules/auth/auth.routes.ts`)**:
   - `POST /api/auth/request-otp`:
     - Protected by `otpRequestLimiter` (max 10 requests per 15 minutes).
     - Checks `isAllowedCollegeEmail(email)` against `env.allowedDomains`.
     - Generates a 6-digit code with `crypto.randomInt(100000, 1000000)`, computes an HMAC-SHA256 hash (`hashOtp(email, otp)` using `SESSION_SECRET`), stores it in `emailOtps` with `expiresAt`, and calls `sendOtpEmail`.
   - `POST /api/auth/verify-otp`:
     - Fetches the latest unconsumed, unexpired OTP for `email`.
     - Rejects if `attempts >= 5`; otherwise compares hashes with `crypto.timingSafeEqual` (increments `attempts` on mismatch).
     - Inside `db.transaction`: marks OTP `consumedAt`, upserts `users` (`isVerified: true`), generates a 32-byte random token, stores its SHA-256 hash (`hashSessionToken`) in `sessions` (14-day expiry), and sets the `raven_session` `HttpOnly`, `SameSite=Lax` cookie (`secure: true` in production).
   - `POST /api/auth/logout` & `GET /api/auth/me`: Clears session row and cookie on logout, or returns `{ user, team }`.
3. **Auth Middleware (`backend/src/middleware/auth.ts`)**:
   - `attachAuth`: Reads `req.cookies.raven_session`, hashes it, joins `sessions` + `users` (checking `expiresAt > now`), attaches `req.user`, and looks up `teamMembers` + `teams` to attach `req.team`.
   - `requireAuth`: Returns `401` if `req.user` is missing.
   - `requireAdmin`: Returns `401` if unauthenticated, `403` if `req.user.role !== 'admin'`.

---

## Step 5: Event Status & Team Management

### Technology & Why
- **Drizzle Transactions + `eventSettings`** (`backend/src/modules/event/event.routes.ts`, `backend/src/modules/teams/teams.routes.ts`): Ensures team creation, invite code joins, and max-team-size checks happen atomically.

### What the Code Does
1. **Event Routes (`/api/event`)**:
   - `getEventState()` reads `eventSettings` into `EventStateDTO` (`status`, `startAt`, `endAt`, `registrationOpen`, `maxTeamSize`).
   - `GET /api/event/status` returns the current event state; `GET /api/event/announcements` returns the latest 20 announcements ordered by `isPinned DESC, createdAt DESC`.
2. **Team Routes (`/api/teams`)**:
   - `GET /api/teams/me`: Returns the user's current team and member list (or `null`).
   - `POST /api/teams`: Verifies user has no team and `registrationOpen` is `true`, generates an 8-char uppercase hex `inviteCode`, and inside a transaction checks case-insensitive name uniqueness, inserts into `teams`, and adds the creator as `'leader'` in `teamMembers`.
   - `POST /api/teams/join`: Looks up team by `inviteCode`, verifies `team.status === 'active'`, checks `members.length < eventState.maxTeamSize`, and inserts the user as `'member'`.
   - `POST /api/teams/leave`: Allows leaving a team (handling leader/member departure cleanly).

---

## Step 6: Puzzle Engine & Protected Media Delivery

### Technology & Why
- **Cloudflare R2 (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`) with Local HMAC Fallback** (`backend/src/services/storage.ts`): Keeps puzzle images, PDFs, and audio files private. Clients never receive permanent public URLs—only short-lived (5-minute) signed URLs after authorization checks pass.

### What the Code Does
1. **Puzzle Listing & Detail (`backend/src/modules/puzzles/puzzles.routes.ts`)**:
   - `GET /api/puzzles`: Returns `published` and `scheduled` puzzles. For unreleased puzzles (`status !== 'published'` or `releaseAt > now`), masks the title as `'Classified Case File'` and marks `isLocked: true`. Also checks `prerequisitePuzzleId` against `solves` for the user's team.
   - `GET /api/puzzles/:slugOrId`:
     - Requires team membership (unless admin).
     - Enforces `isPuzzleReleased` and `prerequisitePuzzleId` solve check (`403` if unmet).
     - Fetches `puzzleAssets`, `hints`, and `hintUses` in parallel—never querying `puzzleSecrets`.
     - Masks `content` as `null` for locked hints while still returning `costPoints` and computed `unlockAt`.
2. **Protected Asset Delivery (`backend/src/modules/assets/assets.routes.ts` & `storage.ts`)**:
   - `GET /api/assets/:assetId/url`: Verifies team membership, parent puzzle release status, and prerequisite completion, then calls `getProtectedAssetUrl(assetId, r2Key, 300)`.
   - In production (when `hasR2Config` is true), generates a 300-second S3/R2 presigned `GetObjectCommand` URL.
   - In local dev (no R2 config), returns `/api/assets/:assetId/file?exp=...&sig=...` signed with HMAC-SHA256.
   - `GET /api/assets/:assetId/file`: Validates signature and expiry with `crypto.timingSafeEqual`, reads the file safely from `uploads/` (preventing path traversal), and streams it with `Content-Type` and `Content-Disposition: inline`.

---

## Step 7: Answer Submission, Cooldowns, Hints & Live Leaderboard

### Technology & Why
- **PostgreSQL Transactions + `ON CONFLICT DO NOTHING` + `express-rate-limit`** (`backend/src/modules/submissions/submissions.routes.ts`): Prevents brute-force guessing and guarantees that simultaneous correct submissions from two teammates only award points once.
- **Server-Sent Events (SSE) + `EventEmitter`** (`backend/src/services/eventBus.ts`, `backend/src/modules/leaderboard/leaderboard.routes.ts`): Pushes real-time leaderboard updates without WebSocket complexity.

### What the Code Does
1. **Submissions (`POST /api/puzzles/:id/submit`)**:
   - Applies `submitBurstLimiter` (20 requests/min).
   - Verifies active team, `eventState.status === 'live'` (unless admin), puzzle release, and prerequisite solve.
   - Checks `solves` for an existing solve, `maxAttempts`, and `cooldownSeconds` against the most recent submission timestamp.
   - Evaluates `isAnswerMatch(parsed.data.answer, secret)`.
   - Inside `db.transaction`:
     - Inserts the attempt into `submissions` (with `ipAddress`).
     - If correct, inserts into `solves` with `.onConflictDoNothing({ target: [solves.teamId, solves.puzzleId] })`.
     - If a solve row was inserted, calls `eventBus.emitUpdate('solve')`.
2. **Hints (`POST /api/hints/:hintId/unlock`)**:
   - Checks unlock timer (`unlockAfterMinutes` since `puzzle.releaseAt`), inserts into `hintUses` (unique per `(teamId, hintId)`), deducts `costPoints`, emits `eventBus.emitUpdate('hint')`, and returns the hint `content`.
3. **Leaderboard & Progress (`backend/src/modules/leaderboard/leaderboard.routes.ts`)**:
   - `computeLeaderboard()` aggregates per active team: `SUM(solves.pointsAwarded) - SUM(hintUses.pointsDeducted) + SUM(adminAuditLogs score_adjust deltas)`.
   - Sorts by `score DESC`, then `lastSolveAt ASC` (earlier solve wins ties), then `createdAt ASC`.
   - `GET /api/leaderboard/stream` keeps an SSE stream open with a 25-second heartbeat and forwards `eventBus` `'update'` events as `leaderboard_update` SSE events.
   - `GET /api/leaderboard/progress/me` returns the authenticated team's `TeamProgressDTO` (rank, score, solved count, total released puzzles, hint count, and penalty).

---

## Step 8: Organiser Admin Dashboard & Audit Logs

### Technology & Why
- **RBAC (`requireAdmin`) + `adminAuditLogs` table** (`backend/src/modules/admin/admin.routes.ts`): Gives organisers live operational control while recording an immutable audit trail for score adjustments and moderation.

### What the Code Does
All routes under `/api/admin` are protected by `requireAdmin`:
- **Puzzles, Secrets & Hints**:
  - `GET /api/admin/puzzles`, `POST /api/admin/puzzles`, `PATCH /api/admin/puzzles/:id` (create, edit, schedule `releaseAt`, publish/archive).
  - `PUT /api/admin/puzzles/:id/secret` (configure `acceptedAnswersJson`, `caseSensitive`, `stripSpaces`, `validationMode`).
  - `POST /api/admin/puzzles/:id/hints` & `DELETE /api/admin/hints/:hintId`.
- **Teams & Moderation**:
  - `GET /api/admin/teams`, `PATCH /api/admin/teams/:id/status` (activate/disqualify).
  - `GET /api/admin/submissions` (inspect submission history across teams).
  - `POST /api/admin/scores/adjust` (adjust team score with a required reason, logged to `adminAuditLogs` and broadcast via `eventBus.emitUpdate('score_adjust')`).
- **Event & Announcements**:
  - `POST /api/admin/announcements`, `DELETE /api/admin/announcements/:id`, `PATCH /api/admin/event`, `GET /api/admin/audit-logs`.

---

## Step 9: Frontend SPA (React, Vite & Tailwind CSS)

### Technology & Why
- **React 19 + React Router 7 + Vite + Tailwind CSS + Lucide Icons** (`frontend/src/`): Fast SPA with a dark "obsidian dossier" theme (`#0a0b0e` background + `.dossier-grid` subtle grid in `frontend/src/index.css`) and all timestamps formatted in IST (`Asia/Kolkata`) via `frontend/src/utils/formatters.ts`.

### What the Code Does
1. **API Client & Auth State**:
   - `frontend/src/api/client.ts`: Typed fetch wrapper sending `credentials: 'include'` for session cookies.
   - `frontend/src/context/AuthContext.tsx`: Loads `/api/auth/me` and `/api/event/status` on mount and exposes `user`, `team`, `eventState`, `refresh()`, and `logout()`.
2. **Real-Time Hook (`frontend/src/hooks/useLeaderboardStream.ts`)**:
   - Connects to `/api/leaderboard/stream` via `EventSource`.
   - Re-fetches `/api/leaderboard` whenever `leaderboard_update` arrives; automatically falls back to 30-second polling if `EventSource` is unavailable or errors out.
3. **Pages & Routing (`frontend/src/App.tsx`)**:
   - `/`: `LandingPage` — Raven branding, event status, schedule/countdown, rules, and announcements.
   - `/login`: `LoginPage` — Two-step college email + 6-digit OTP sign-in.
   - `/team`: `TeamPage` — Create a team, join via invite code, view roster, or leave.
   - `/puzzles`: `PuzzlesPage` — Grid of case files showing solved, available, and classified/locked states.
   - `/puzzles/:slug`: `PuzzleDetailPage` — Case file dossier view with Markdown description, protected exhibit media (images/PDF/audio), answer submission form, attempt history, and hint unlocking.
   - `/leaderboard`: `LeaderboardPage` — Live rankings table with SSE/polling status indicator and team progress summary.
   - `/admin`: `AdminPage` — Organiser console for puzzles, secrets, hints, teams, score adjustments, announcements, event settings, and audit logs.
4. **Shared UI States (`frontend/src/components/Navbar.tsx`, `StateViews.tsx`)**: Navigation bar with role-aware links and consistent loading/error/empty state views.

---

## Step 10: Automated Testing

### Technology & Why
- **Node.js Built-in Test Runner (`node --test`)** (`shared/src/__tests__/answer.test.ts`, `backend/src/__tests__/security.test.ts`): Zero-dependency unit and security tests run via `npm test`.

### What the Tests Verify
- **`shared/src/__tests__/answer.test.ts`**:
  - `normalizeAnswer` trimming, whitespace collapsing, and case-folding.
  - `isAnswerMatch` across `normalized`, `exact`, and `regex` modes.
  - Zod schema validation for auth, team creation/joining, and answer submissions.
- **`backend/src/__tests__/security.test.ts`**:
  - `hashSessionToken` produces deterministic SHA-256 hex without leaking the raw token.
  - Local asset HMAC tokens validate unexpired links and reject tampered or expired links.
  - Static check confirming `puzzles.routes.ts` never references `puzzleSecrets`.
