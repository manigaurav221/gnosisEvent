import { Router } from 'express';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { PuzzleDetailDTO, PuzzleHintDTO, PuzzleSummaryDTO } from '@raven/shared';
import { db } from '../../db/index.js';
import { hints, hintUses, puzzleAssets, puzzles, solves } from '../../db/schema.js';
import { requireAuth } from '../../middleware/auth.js';

export const puzzlesRouter = Router();

function isPuzzleReleased(puzzle: { status: string; releaseAt: Date | null }, now: Date): boolean {
  if (puzzle.status !== 'published') return false;
  if (!puzzle.releaseAt) return true;
  return puzzle.releaseAt <= now;
}

export async function getCurrentActivePuzzleId(
  teamId: string | undefined,
  now = new Date()
): Promise<string | null> {
  const releasedRows = await db
    .select({
      id: puzzles.id,
      status: puzzles.status,
      releaseAt: puzzles.releaseAt,
      prerequisitePuzzleId: puzzles.prerequisitePuzzleId,
    })
    .from(puzzles)
    .where(eq(puzzles.status, 'published'))
    .orderBy(asc(puzzles.sortOrder), asc(puzzles.releaseAt));

  const teamSolves = teamId
    ? await db
        .select({ puzzleId: solves.puzzleId })
        .from(solves)
        .where(eq(solves.teamId, teamId))
    : [];
  const solveSet = new Set(teamSolves.map((s) => s.puzzleId));

  for (const p of releasedRows) {
    if (!isPuzzleReleased(p, now)) continue;
    if (solveSet.has(p.id)) continue;
    if (p.prerequisitePuzzleId && !solveSet.has(p.prerequisitePuzzleId)) continue;
    return p.id;
  }
  return null;
}

puzzlesRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const now = new Date();
    const isAdmin = req.user!.role === 'admin';
    const visibleRows = await db
      .select({
        id: puzzles.id,
        slug: puzzles.slug,
        title: puzzles.title,
        caseCode: puzzles.caseCode,
        points: puzzles.points,
        status: puzzles.status,
        releaseAt: puzzles.releaseAt,
        prerequisitePuzzleId: puzzles.prerequisitePuzzleId,
        sortOrder: puzzles.sortOrder,
      })
      .from(puzzles)
      .where(inArray(puzzles.status, ['published', 'scheduled']))
      .orderBy(asc(puzzles.sortOrder), asc(puzzles.releaseAt));

    const teamSolves = req.team
      ? await db
          .select({
            puzzleId: solves.puzzleId,
            solvedAt: solves.solvedAt,
          })
          .from(solves)
          .where(eq(solves.teamId, req.team.id))
      : [];

    const solveMap = new Map(teamSolves.map((s) => [s.puzzleId, s.solvedAt]));

    if (!isAdmin) {
      const currentPuzzleId = await getCurrentActivePuzzleId(req.team?.id, now);
      const activeRow = visibleRows.find((p) => p.id === currentPuzzleId);
      const result: PuzzleSummaryDTO[] = activeRow
        ? [
            {
              id: activeRow.id,
              slug: activeRow.slug,
              title: activeRow.title,
              caseCode: activeRow.caseCode,
              points: activeRow.points,
              status: 'published',
              releaseAt: activeRow.releaseAt ? activeRow.releaseAt.toISOString() : null,
              isReleased: true,
              isLocked: false,
              isSolved: false,
              solvedAt: null,
            },
          ]
        : [];
      res.json({ puzzles: result });
      return;
    }

    const result: PuzzleSummaryDTO[] = visibleRows.map((p) => {
      const released = isPuzzleReleased(p, now);
      const isSolved = solveMap.has(p.id);
      const prereqMet = !p.prerequisitePuzzleId || solveMap.has(p.prerequisitePuzzleId);
      const isLocked = !released || !prereqMet;

      return {
        id: p.id,
        slug: p.slug,
        title: released ? p.title : 'Classified Case File',
        caseCode: p.caseCode,
        points: p.points,
        status: p.status === 'published' ? 'published' : 'scheduled',
        releaseAt: p.releaseAt ? p.releaseAt.toISOString() : null,
        isReleased: released,
        isLocked,
        isSolved,
        solvedAt: solveMap.get(p.id)?.toISOString() ?? null,
      };
    });

    res.json({ puzzles: result });
  } catch (err) {
    next(err);
  }
});

puzzlesRouter.get('/:slugOrId', requireAuth, async (req, res, next) => {
  try {
    if (!req.team && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'You must create or join a team before viewing puzzles.' });
      return;
    }

    const slugOrId = String(req.params.slugOrId);
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      slugOrId
    );

    const [puzzle] = await db
      .select()
      .from(puzzles)
      .where(isUuid ? eq(puzzles.id, slugOrId) : eq(puzzles.slug, slugOrId))
      .limit(1);

    if (!puzzle) {
      res.status(404).json({ error: 'Puzzle not found.' });
      return;
    }

    const now = new Date();
    const isAdmin = req.user!.role === 'admin';
    if (!isAdmin && !isPuzzleReleased(puzzle, now)) {
      res.status(403).json({ error: 'This case file has not been released yet.' });
      return;
    }

    if (!isAdmin && puzzle.prerequisitePuzzleId && req.team) {
      const [prereqSolve] = await db
        .select({ id: solves.id })
        .from(solves)
        .where(
          and(eq(solves.teamId, req.team.id), eq(solves.puzzleId, puzzle.prerequisitePuzzleId))
        )
        .limit(1);

      if (!prereqSolve) {
        res.status(403).json({ error: 'Solve the prerequisite puzzle to unlock this case file.' });
        return;
      }
    }

    if (!isAdmin && req.team) {
      const currentPuzzleId = await getCurrentActivePuzzleId(req.team.id, now);
      if (puzzle.id !== currentPuzzleId) {
        res.status(403).json({
          error: 'Only your current active question is accessible.',
        });
        return;
      }
    }

    const [solveRow, assets, hintRows, unlockedHints] = await Promise.all([
      req.team
        ? db
            .select({ solvedAt: solves.solvedAt })
            .from(solves)
            .where(and(eq(solves.teamId, req.team.id), eq(solves.puzzleId, puzzle.id)))
            .limit(1)
        : Promise.resolve([]),
      db
        .select({
          id: puzzleAssets.id,
          type: puzzleAssets.type,
          filename: puzzleAssets.filename,
          mimeType: puzzleAssets.mimeType,
          sizeBytes: puzzleAssets.sizeBytes,
          sortOrder: puzzleAssets.sortOrder,
        })
        .from(puzzleAssets)
        .where(eq(puzzleAssets.puzzleId, puzzle.id))
        .orderBy(asc(puzzleAssets.sortOrder)),
      db
        .select()
        .from(hints)
        .where(eq(hints.puzzleId, puzzle.id))
        .orderBy(asc(hints.sortOrder)),
      req.team
        ? db
            .select({ hintId: hintUses.hintId })
            .from(hintUses)
            .where(eq(hintUses.teamId, req.team.id))
        : Promise.resolve([]),
    ]);

    const unlockedSet = new Set(unlockedHints.map((h) => h.hintId));

    const hintDTOs: PuzzleHintDTO[] = hintRows.map((h) => {
      const isUnlocked = isAdmin || unlockedSet.has(h.id);
      const unlockAt =
        h.unlockAfterMinutes != null && puzzle.releaseAt
          ? new Date(puzzle.releaseAt.getTime() + h.unlockAfterMinutes * 60 * 1000).toISOString()
          : null;

      return {
        id: h.id,
        sortOrder: h.sortOrder,
        costPoints: h.costPoints,
        isUnlocked,
        unlockAt,
        content: isUnlocked ? h.content : null,
      };
    });

    const dto: PuzzleDetailDTO = {
      id: puzzle.id,
      slug: puzzle.slug,
      title: puzzle.title,
      caseCode: puzzle.caseCode,
      descriptionMd: puzzle.descriptionMd,
      instructionsMd: puzzle.instructionsMd,
      points: puzzle.points,
      releaseAt: puzzle.releaseAt ? puzzle.releaseAt.toISOString() : null,
      maxAttempts: puzzle.maxAttempts,
      cooldownSeconds: puzzle.cooldownSeconds,
      isSolved: solveRow.length > 0,
      solvedAt: solveRow[0]?.solvedAt.toISOString() ?? null,
      assets,
      hints: hintDTOs,
    };

    res.json({ puzzle: dto });
  } catch (err) {
    next(err);
  }
});
