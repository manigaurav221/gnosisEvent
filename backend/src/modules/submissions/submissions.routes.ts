import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { and, desc, eq } from 'drizzle-orm';
import { isAnswerMatch, submitAnswerSchema } from '@raven/shared';
import { db } from '../../db/index.js';
import {
  hints,
  hintUses,
  puzzles,
  puzzleSecrets,
  solves,
  submissions,
  users,
} from '../../db/schema.js';
import { requireAuth } from '../../middleware/auth.js';
import { eventBus } from '../../services/eventBus.js';
import { getEventState } from '../event/event.routes.js';

export const submissionsRouter = Router();
export const hintsRouter = Router();

const submitBurstLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many submissions. Slow down and try again shortly.' },
});

submissionsRouter.get('/:id/submissions', requireAuth, async (req, res, next) => {
  try {
    if (!req.team && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Team membership required.' });
      return;
    }

    if (!req.team) {
      res.json({ submissions: [] });
      return;
    }

    const puzzleId = String(req.params.id);
    const rows = await db
      .select({
        id: submissions.id,
        submittedText: submissions.submittedText,
        isCorrect: submissions.isCorrect,
        submittedBy: users.name,
        createdAt: submissions.createdAt,
      })
      .from(submissions)
      .innerJoin(users, eq(submissions.userId, users.id))
      .where(and(eq(submissions.teamId, req.team.id), eq(submissions.puzzleId, puzzleId)))
      .orderBy(desc(submissions.createdAt))
      .limit(50);

    res.json({
      submissions: rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

submissionsRouter.post('/:id/submit', requireAuth, submitBurstLimiter, async (req, res, next) => {
  try {
    if (!req.team) {
      res.status(403).json({ error: 'You must belong to an active team to submit answers.' });
      return;
    }

    if (req.team.status !== 'active') {
      res.status(403).json({ error: 'Your team is currently disqualified or inactive.' });
      return;
    }

    const eventState = await getEventState();
    if (eventState.status !== 'live' && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Submissions are only accepted while the event is live.' });
      return;
    }

    const parsed = submitAnswerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid answer' });
      return;
    }

    const puzzleId = String(req.params.id);
    const now = new Date();

    const [puzzle] = await db.select().from(puzzles).where(eq(puzzles.id, puzzleId)).limit(1);
    if (!puzzle) {
      res.status(404).json({ error: 'Puzzle not found.' });
      return;
    }

    const isReleased = puzzle.status === 'published' && (!puzzle.releaseAt || puzzle.releaseAt <= now);
    if (!isReleased && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'This puzzle has not been released yet.' });
      return;
    }

    if (puzzle.prerequisitePuzzleId && req.user!.role !== 'admin') {
      const [prereqSolve] = await db
        .select({ id: solves.id })
        .from(solves)
        .where(
          and(eq(solves.teamId, req.team.id), eq(solves.puzzleId, puzzle.prerequisitePuzzleId))
        )
        .limit(1);

      if (!prereqSolve) {
        res.status(403).json({ error: 'Solve the prerequisite puzzle first.' });
        return;
      }
    }

    const [secret] = await db
      .select()
      .from(puzzleSecrets)
      .where(eq(puzzleSecrets.puzzleId, puzzle.id))
      .limit(1);

    if (!secret) {
      res.status(500).json({ error: 'Puzzle validation is not configured yet.' });
      return;
    }

    // Check existing solve, max attempts, and cooldown
    const [existingSolve] = await db
      .select({ id: solves.id })
      .from(solves)
      .where(and(eq(solves.teamId, req.team.id), eq(solves.puzzleId, puzzle.id)))
      .limit(1);

    if (existingSolve) {
      res.json({
        status: 'already_solved',
        message: 'Your team has already solved this puzzle.',
      });
      return;
    }

    const teamSubs = await db
      .select({
        id: submissions.id,
        createdAt: submissions.createdAt,
      })
      .from(submissions)
      .where(and(eq(submissions.teamId, req.team.id), eq(submissions.puzzleId, puzzle.id)))
      .orderBy(desc(submissions.createdAt));

    if (puzzle.maxAttempts !== null && teamSubs.length >= puzzle.maxAttempts) {
      res.status(429).json({
        error: `Attempt limit reached (${puzzle.maxAttempts} attempts maximum for this puzzle).`,
      });
      return;
    }

    if (teamSubs.length > 0 && puzzle.cooldownSeconds > 0) {
      const elapsedSeconds = (now.getTime() - teamSubs[0].createdAt.getTime()) / 1000;
      if (elapsedSeconds < puzzle.cooldownSeconds) {
        const retryAfter = Math.ceil(puzzle.cooldownSeconds - elapsedSeconds);
        res.status(429).json({
          error: `Please wait ${retryAfter}s before submitting another guess for this puzzle.`,
          retryAfterSeconds: retryAfter,
        });
        return;
      }
    }

    const isCorrect = isAnswerMatch(parsed.data.answer, secret);

    const txResult = await db.transaction(async (tx) => {
      const [sub] = await tx
        .insert(submissions)
        .values({
          teamId: req.team!.id,
          puzzleId: puzzle.id,
          userId: req.user!.id,
          submittedText: parsed.data.answer,
          isCorrect,
          ipAddress: req.ip ?? null,
        })
        .returning();

      if (!isCorrect) {
        return { outcome: 'incorrect' as const, sub, pointsAwarded: 0 };
      }

      const insertedSolves = await tx
        .insert(solves)
        .values({
          teamId: req.team!.id,
          puzzleId: puzzle.id,
          solvedByUserId: req.user!.id,
          pointsAwarded: puzzle.points,
        })
        .onConflictDoNothing({ target: [solves.teamId, solves.puzzleId] })
        .returning();

      if (insertedSolves.length === 0) {
        return { outcome: 'already_solved' as const, sub, pointsAwarded: 0 };
      }

      return { outcome: 'correct' as const, sub, pointsAwarded: puzzle.points };
    });

    if (txResult.outcome === 'correct') {
      eventBus.emitUpdate('solve');
    }

    res.json({
      status: txResult.outcome,
      pointsAwarded: txResult.pointsAwarded,
      message:
        txResult.outcome === 'correct'
          ? `Correct! +${txResult.pointsAwarded} points awarded to ${req.team.name}.`
          : txResult.outcome === 'already_solved'
            ? 'Your team already solved this puzzle.'
            : 'Incorrect answer. Check your reasoning and try again.',
      submission: {
        id: txResult.sub.id,
        submittedText: txResult.sub.submittedText,
        isCorrect: txResult.sub.isCorrect,
        submittedBy: req.user!.name,
        createdAt: txResult.sub.createdAt.toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

hintsRouter.post('/:hintId/unlock', requireAuth, async (req, res, next) => {
  try {
    if (!req.team) {
      res.status(403).json({ error: 'You must belong to an active team to unlock hints.' });
      return;
    }

    if (req.team.status !== 'active') {
      res.status(403).json({ error: 'Your team is currently inactive.' });
      return;
    }

    const hintId = String(req.params.hintId);
    const now = new Date();

    const [row] = await db
      .select({
        hint: hints,
        puzzleStatus: puzzles.status,
        puzzleReleaseAt: puzzles.releaseAt,
        puzzlePrereq: puzzles.prerequisitePuzzleId,
      })
      .from(hints)
      .innerJoin(puzzles, eq(hints.puzzleId, puzzles.id))
      .where(eq(hints.id, hintId))
      .limit(1);

    if (!row) {
      res.status(404).json({ error: 'Hint not found.' });
      return;
    }

    const isReleased =
      row.puzzleStatus === 'published' && (!row.puzzleReleaseAt || row.puzzleReleaseAt <= now);
    if (!isReleased && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Puzzle is not released yet.' });
      return;
    }

    if (row.hint.unlockAfterMinutes !== null && row.puzzleReleaseAt) {
      const unlockAt = new Date(
        row.puzzleReleaseAt.getTime() + row.hint.unlockAfterMinutes * 60 * 1000
      );
      if (now < unlockAt && req.user!.role !== 'admin') {
        res.status(403).json({
          error: `This hint unlocks at ${unlockAt.toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata',
          })} IST.`,
        });
        return;
      }
    }

    const inserted = await db.transaction(async (tx) => {
      const resRows = await tx
        .insert(hintUses)
        .values({
          teamId: req.team!.id,
          hintId: row.hint.id,
          unlockedByUserId: req.user!.id,
          pointsDeducted: row.hint.costPoints,
        })
        .onConflictDoNothing({ target: [hintUses.teamId, hintUses.hintId] })
        .returning();

      return resRows.length > 0;
    });

    if (inserted && row.hint.costPoints > 0) {
      eventBus.emitUpdate('hint');
    }

    res.json({
      hint: {
        id: row.hint.id,
        sortOrder: row.hint.sortOrder,
        costPoints: row.hint.costPoints,
        isUnlocked: true,
        unlockAt: null,
        content: row.hint.content,
      },
      newlyUnlocked: inserted,
    });
  } catch (err) {
    next(err);
  }
});
