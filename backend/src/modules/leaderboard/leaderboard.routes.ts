import { Router } from 'express';
import { eq, sql } from 'drizzle-orm';
import type { LeaderboardEntryDTO, TeamProgressDTO } from '@raven/shared';
import { db } from '../../db/index.js';
import { adminAuditLogs, hintUses, puzzles, solves, teams } from '../../db/schema.js';
import { requireAuth } from '../../middleware/auth.js';
import { eventBus, type LeaderboardEvent } from '../../services/eventBus.js';

export const leaderboardRouter = Router();

export async function computeLeaderboard(): Promise<LeaderboardEntryDTO[]> {
  const [activeTeams, solveRows, hintRows, adjRows] = await Promise.all([
    db
      .select({
        id: teams.id,
        name: teams.name,
        createdAt: teams.createdAt,
      })
      .from(teams)
      .where(eq(teams.status, 'active')),
    db
      .select({
        teamId: solves.teamId,
        points: sql<number>`COALESCE(SUM(${solves.pointsAwarded}), 0)::int`,
        solveCount: sql<number>`COUNT(*)::int`,
        lastSolveAt: sql<Date | null>`MAX(${solves.solvedAt})`,
      })
      .from(solves)
      .groupBy(solves.teamId),
    db
      .select({
        teamId: hintUses.teamId,
        penalty: sql<number>`COALESCE(SUM(${hintUses.pointsDeducted}), 0)::int`,
      })
      .from(hintUses)
      .groupBy(hintUses.teamId),
    db
      .select({
        targetId: adminAuditLogs.targetId,
        metadataJson: adminAuditLogs.metadataJson,
      })
      .from(adminAuditLogs)
      .where(eq(adminAuditLogs.action, 'score_adjust')),
  ]);

  const solveMap = new Map(solveRows.map((s) => [s.teamId, s]));
  const hintMap = new Map(hintRows.map((h) => [h.teamId, h.penalty]));
  const adjMap = new Map<string, number>();

  for (const adj of adjRows) {
    const delta = Number((adj.metadataJson as { delta?: number })?.delta ?? 0);
    if (Number.isFinite(delta)) {
      adjMap.set(adj.targetId, (adjMap.get(adj.targetId) ?? 0) + delta);
    }
  }

  const entries = activeTeams.map((t) => {
    const s = solveMap.get(t.id);
    const hintPenalty = hintMap.get(t.id) ?? 0;
    const adjustment = adjMap.get(t.id) ?? 0;
    const score = (s?.points ?? 0) - hintPenalty + adjustment;

    return {
      teamId: t.id,
      teamName: t.name,
      score,
      solveCount: s?.solveCount ?? 0,
      hintPenalty,
      lastSolveAt: s?.lastSolveAt ? new Date(s.lastSolveAt) : null,
      createdAt: t.createdAt,
    };
  });

  entries.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.lastSolveAt && b.lastSolveAt) {
      const diff = a.lastSolveAt.getTime() - b.lastSolveAt.getTime();
      if (diff !== 0) return diff;
    } else if (a.lastSolveAt && !b.lastSolveAt) {
      return -1;
    } else if (!a.lastSolveAt && b.lastSolveAt) {
      return 1;
    }
    return a.createdAt.getTime() - b.createdAt.getTime();
  });

  return entries.map((e, idx) => ({
    rank: idx + 1,
    teamId: e.teamId,
    teamName: e.teamName,
    score: e.score,
    solveCount: e.solveCount,
    hintPenalty: e.hintPenalty,
    lastSolveAt: e.lastSolveAt ? e.lastSolveAt.toISOString() : null,
  }));
}

leaderboardRouter.get('/', async (_req, res, next) => {
  try {
    const rankings = await computeLeaderboard();
    res.json({ rankings, updatedAt: new Date().toISOString() });
  } catch (err) {
    next(err);
  }
});

leaderboardRouter.get('/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  sendEvent('connected', { timestamp: new Date().toISOString() });

  const onUpdate = (payload: LeaderboardEvent) => {
    sendEvent('leaderboard_update', payload);
  };

  eventBus.on('update', onUpdate);

  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    eventBus.off('update', onUpdate);
    res.end();
  });
});

leaderboardRouter.get('/progress/me', requireAuth, async (req, res, next) => {
  try {
    if (!req.team) {
      res.status(404).json({ error: 'You are not in a team.' });
      return;
    }

    const [rankings, releasedPuzzles, usedHints] = await Promise.all([
      computeLeaderboard(),
      db
        .select({ id: puzzles.id, releaseAt: puzzles.releaseAt })
        .from(puzzles)
        .where(eq(puzzles.status, 'published')),
      db
        .select({ id: hintUses.id, pointsDeducted: hintUses.pointsDeducted })
        .from(hintUses)
        .where(eq(hintUses.teamId, req.team.id)),
    ]);

    const now = new Date();
    const totalReleasedPuzzles = releasedPuzzles.filter(
      (p) => !p.releaseAt || p.releaseAt <= now
    ).length;

    const myEntry = rankings.find((r) => r.teamId === req.team!.id);
    const totalHintPenalty = usedHints.reduce((acc, h) => acc + h.pointsDeducted, 0);

    const progress: TeamProgressDTO = {
      rank: myEntry?.rank ?? null,
      score: myEntry?.score ?? 0,
      solvedCount: myEntry?.solveCount ?? 0,
      totalReleasedPuzzles,
      usedHintsCount: usedHints.length,
      totalHintPenalty,
    };

    res.json({ progress });
  } catch (err) {
    next(err);
  }
});
