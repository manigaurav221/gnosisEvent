# Project R.A.V.E.N — Launch & Reliability Checklist (Phase 8)

## 1. Automated Verification
Run all unit, validation, and security leak checks:
```bash
npm run build
npm run typecheck
npm test
```

## 2. Database Backup & Restore Drill
Before event launch and daily during the ~1-month event:
```bash
# Logical backup
pg_dump "$DATABASE_URL" --format=custom --file=backup_$(date +%Y%m%d).dump

# Verify restore against a staging database
pg_restore --clean --if-exists --dbname="$STAGING_DATABASE_URL" backup_$(date +%Y%m%d).dump
```

## 3. Pre-Launch Security & Concurrency Checks
- [ ] Confirm `SESSION_SECRET` is a strong 32+ byte random secret in production.
- [ ] Confirm `ALLOWED_EMAIL_DOMAINS` matches official college domains.
- [ ] Confirm Cloudflare R2 bucket is **private** (public access disabled; presigned URLs only).
- [ ] Confirm `puzzle_secrets` is never returned in any participant API response.
- [ ] Test simultaneous submissions: send 10 concurrent `POST /api/puzzles/:id/submit` requests with the correct answer from the same team and verify `solves` contains exactly 1 row.
- [ ] Test mobile responsiveness (360px–430px) across Landing, Login, Team, Case Files, Puzzle Detail, and Leaderboard.
- [ ] Run a closed pilot with quiz club members, then freeze major code changes before launch.
