import { Router } from 'express';
import { and, eq } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { puzzleAssets, puzzles, solves } from '../../db/schema.js';
import { getCurrentActivePuzzleId } from '../puzzles/puzzles.routes.js';
import { requireAuth } from '../../middleware/auth.js';
import {
  getProtectedAssetUrl,
  readLocalAssetFile,
  verifyLocalAssetToken,
} from '../../services/storage.js';

export const assetsRouter = Router();

assetsRouter.get('/:assetId/url', requireAuth, async (req, res, next) => {
  try {
    if (!req.team && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Team membership required to access puzzle assets.' });
      return;
    }

    const [row] = await db
      .select({
        assetId: puzzleAssets.id,
        r2Key: puzzleAssets.r2Key,
        puzzleId: puzzles.id,
        status: puzzles.status,
        releaseAt: puzzles.releaseAt,
        prerequisitePuzzleId: puzzles.prerequisitePuzzleId,
      })
      .from(puzzleAssets)
      .innerJoin(puzzles, eq(puzzleAssets.puzzleId, puzzles.id))
      .where(eq(puzzleAssets.id, String(req.params.assetId)))
      .limit(1);

    if (!row) {
      res.status(404).json({ error: 'Asset not found.' });
      return;
    }

    const isAdmin = req.user!.role === 'admin';
    const now = new Date();
    const isReleased = row.status === 'published' && (!row.releaseAt || row.releaseAt <= now);

    if (!isAdmin && !isReleased) {
      res.status(403).json({ error: 'Asset belongs to an unreleased puzzle.' });
      return;
    }

    if (!isAdmin && row.prerequisitePuzzleId && req.team) {
      const [prereqSolve] = await db
        .select({ id: solves.id })
        .from(solves)
        .where(and(eq(solves.teamId, req.team.id), eq(solves.puzzleId, row.prerequisitePuzzleId)))
        .limit(1);

      if (!prereqSolve) {
        res.status(403).json({ error: 'Prerequisite puzzle must be solved first.' });
        return;
      }
    }

    if (!isAdmin && req.team) {
      const currentPuzzleId = await getCurrentActivePuzzleId(req.team.id, now);
      if (row.puzzleId !== currentPuzzleId) {
        res.status(403).json({ error: 'Asset belongs to an inactive puzzle.' });
        return;
      }
    }

    const url = await getProtectedAssetUrl(row.assetId, row.r2Key, 300);
    res.json({ url, expiresInSeconds: 300 });
  } catch (err) {
    next(err);
  }
});

assetsRouter.get('/:assetId/file', async (req, res, next) => {
  try {
    const assetId = String(req.params.assetId);
    const exp = Number(req.query.exp);
    const sig = String(req.query.sig ?? '');

    if (!verifyLocalAssetToken(assetId, exp, sig)) {
      res.status(403).json({ error: 'Invalid or expired asset link.' });
      return;
    }

    const [asset] = await db
      .select()
      .from(puzzleAssets)
      .where(eq(puzzleAssets.id, assetId))
      .limit(1);

    if (!asset) {
      res.status(404).json({ error: 'Asset not found.' });
      return;
    }

    const buffer = await readLocalAssetFile(asset.r2Key);
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${asset.filename}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});
