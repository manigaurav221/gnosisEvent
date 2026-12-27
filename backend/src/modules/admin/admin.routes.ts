import crypto from 'node:crypto';
import path from 'node:path';
import { Router } from 'express';
import { desc, eq, gte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.js';
import {
  adminAuditLogs,
  announcements,
  eventSettings,
  hints,
  puzzleAssets,
  puzzles,
  puzzleSecrets,
  submissions,
  teamMembers,
  teams,
  users,
} from '../../db/schema.js';
import { requireAdmin } from '../../middleware/auth.js';
import { eventBus } from '../../services/eventBus.js';
import { saveAssetFile } from '../../services/storage.js';

export const adminRouter = Router();
adminRouter.use(requireAdmin);

async function logAdminAction(
  adminUserId: string,
  action: string,
  targetType: string,
  targetId: string,
  metadataJson: Record<string, unknown> = {}
) {
  await db.insert(adminAuditLogs).values({
    adminUserId,
    action,
    targetType,
    targetId,
    metadataJson,
  });
}

const createPuzzleSchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(2).max(120),
  caseCode: z.string().trim().min(2).max(60).default('CASE-001'),
  descriptionMd: z.string().trim().min(1),
  instructionsMd: z.string().trim().optional(),
  points: z.coerce.number().int().min(0).default(100),
  status: z.enum(['draft', 'scheduled', 'published', 'archived']).default('draft'),
  releaseAt: z.string().datetime().nullable().optional(),
  maxAttempts: z.coerce.number().int().positive().nullable().optional(),
  cooldownSeconds: z.coerce.number().int().min(0).default(10),
  acceptedAnswers: z.array(z.string().trim().min(1)).min(1),
  caseSensitive: z.boolean().default(false),
  stripSpaces: z.boolean().default(true),
  validationMode: z.enum(['exact', 'normalized', 'regex']).default('normalized'),
});

adminRouter.get('/puzzles', async (_req, res, next) => {
  try {
    const [allPuzzles, allSecrets, allHints, allAssets] = await Promise.all([
      db.select().from(puzzles).orderBy(desc(puzzles.createdAt)),
      db.select().from(puzzleSecrets),
      db.select().from(hints),
      db.select().from(puzzleAssets),
    ]);

    const secretMap = new Map(allSecrets.map((s) => [s.puzzleId, s]));
    const hintMap = new Map<string, typeof allHints>();
    for (const h of allHints) {
      const list = hintMap.get(h.puzzleId) ?? [];
      list.push(h);
      hintMap.set(h.puzzleId, list);
    }
    const assetMap = new Map<string, typeof allAssets>();
    for (const a of allAssets) {
      const list = assetMap.get(a.puzzleId) ?? [];
      list.push(a);
      assetMap.set(a.puzzleId, list);
    }

    res.json({
      puzzles: allPuzzles.map((p) => ({
        ...p,
        secret: secretMap.get(p.id) ?? null,
        hints: hintMap.get(p.id) ?? [],
        assets: assetMap.get(p.id) ?? [],
      })),
    });
  } catch (err) {
    next(err);
  }
});

const uploadAssetSchema = z.object({
  filename: z.string().trim().min(1).max(160),
  mimeType: z.string().trim().min(3).max(100),
  dataBase64: z.string().min(1),
});

adminRouter.post('/puzzles/:id/assets', async (req, res, next) => {
  try {
    const puzzleId = String(req.params.id);
    const [puzzle] = await db.select({ id: puzzles.id }).from(puzzles).where(eq(puzzles.id, puzzleId)).limit(1);
    if (!puzzle) {
      res.status(404).json({ error: 'Puzzle not found.' });
      return;
    }

    const parsed = uploadAssetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid asset payload' });
      return;
    }

    const { filename, mimeType, dataBase64 } = parsed.data;
    const cleanBase64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length === 0 || buffer.length > 7 * 1024 * 1024) {
      res.status(400).json({ error: 'File must be between 1 byte and 7 MB.' });
      return;
    }

    const assetType: 'image' | 'pdf' | 'audio' | 'other' = mimeType.startsWith('image/')
      ? 'image'
      : mimeType === 'application/pdf'
        ? 'pdf'
        : mimeType.startsWith('audio/')
          ? 'audio'
          : 'other';

    const safeName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
    const r2Key = `puzzles/${puzzleId}/${crypto.randomUUID()}-${safeName}`;

    await saveAssetFile(r2Key, buffer, mimeType);

    const [created] = await db
      .insert(puzzleAssets)
      .values({
        puzzleId,
        type: assetType,
        r2Key,
        filename: safeName,
        mimeType,
        sizeBytes: buffer.length,
      })
      .returning();

    await logAdminAction(req.user!.id, 'asset_upload', 'puzzle', puzzleId, {
      assetId: created.id,
      filename: safeName,
      type: assetType,
    });

    res.status(201).json({ asset: created });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/assets/:assetId', async (req, res, next) => {
  try {
    const assetId = String(req.params.assetId);
    await db.delete(puzzleAssets).where(eq(puzzleAssets.id, assetId));
    await logAdminAction(req.user!.id, 'asset_delete', 'puzzle_asset', assetId);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/puzzles', async (req, res, next) => {
  try {
    const parsed = createPuzzleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid puzzle payload' });
      return;
    }

    const d = parsed.data;
    const created = await db.transaction(async (tx) => {
      const [p] = await tx
        .insert(puzzles)
        .values({
          slug: d.slug,
          title: d.title,
          caseCode: d.caseCode,
          descriptionMd: d.descriptionMd,
          instructionsMd: d.instructionsMd ?? null,
          points: d.points,
          status: d.status,
          releaseAt: d.releaseAt ? new Date(d.releaseAt) : null,
          maxAttempts: d.maxAttempts ?? null,
          cooldownSeconds: d.cooldownSeconds,
        })
        .returning();

      await tx.insert(puzzleSecrets).values({
        puzzleId: p.id,
        acceptedAnswersJson: d.acceptedAnswers,
        caseSensitive: d.caseSensitive,
        stripSpaces: d.stripSpaces,
        validationMode: d.validationMode,
      });

      return p;
    });

    await logAdminAction(req.user!.id, 'puzzle_create', 'puzzle', created.id, {
      slug: created.slug,
      title: created.title,
    });

    res.status(201).json({ puzzle: created });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/puzzles/:id', async (req, res, next) => {
  try {
    const puzzleId = String(req.params.id);
    const patchSchema = z.object({
      title: z.string().trim().min(2).max(120).optional(),
      caseCode: z.string().trim().min(2).max(60).optional(),
      descriptionMd: z.string().trim().min(1).optional(),
      instructionsMd: z.string().trim().nullable().optional(),
      points: z.coerce.number().int().min(0).optional(),
      status: z.enum(['draft', 'scheduled', 'published', 'archived']).optional(),
      releaseAt: z.string().datetime().nullable().optional(),
      cooldownSeconds: z.coerce.number().int().min(0).optional(),
      maxAttempts: z.coerce.number().int().positive().nullable().optional(),
    });

    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update payload' });
      return;
    }

    const d = parsed.data;
    const [updated] = await db
      .update(puzzles)
      .set({
        ...(d.title !== undefined ? { title: d.title } : {}),
        ...(d.caseCode !== undefined ? { caseCode: d.caseCode } : {}),
        ...(d.descriptionMd !== undefined ? { descriptionMd: d.descriptionMd } : {}),
        ...(d.instructionsMd !== undefined ? { instructionsMd: d.instructionsMd } : {}),
        ...(d.points !== undefined ? { points: d.points } : {}),
        ...(d.status !== undefined ? { status: d.status } : {}),
        ...(d.releaseAt !== undefined
          ? { releaseAt: d.releaseAt ? new Date(d.releaseAt) : null }
          : {}),
        ...(d.cooldownSeconds !== undefined ? { cooldownSeconds: d.cooldownSeconds } : {}),
        ...(d.maxAttempts !== undefined ? { maxAttempts: d.maxAttempts } : {}),
        updatedAt: new Date(),
      })
      .where(eq(puzzles.id, puzzleId))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Puzzle not found.' });
      return;
    }

    await logAdminAction(req.user!.id, 'puzzle_update', 'puzzle', puzzleId, d);
    res.json({ puzzle: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/puzzles/:id/secret', async (req, res, next) => {
  try {
    const puzzleId = String(req.params.id);
    const schema = z.object({
      acceptedAnswers: z.array(z.string().trim().min(1)).min(1),
      caseSensitive: z.boolean().default(false),
      stripSpaces: z.boolean().default(true),
      validationMode: z.enum(['exact', 'normalized', 'regex']).default('normalized'),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid secret payload' });
      return;
    }

    const d = parsed.data;
    await db
      .insert(puzzleSecrets)
      .values({
        puzzleId,
        acceptedAnswersJson: d.acceptedAnswers,
        caseSensitive: d.caseSensitive,
        stripSpaces: d.stripSpaces,
        validationMode: d.validationMode,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: puzzleSecrets.puzzleId,
        set: {
          acceptedAnswersJson: d.acceptedAnswers,
          caseSensitive: d.caseSensitive,
          stripSpaces: d.stripSpaces,
          validationMode: d.validationMode,
          updatedAt: new Date(),
        },
      });

    await logAdminAction(req.user!.id, 'puzzle_secret_update', 'puzzle', puzzleId, {
      answerCount: d.acceptedAnswers.length,
      validationMode: d.validationMode,
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/puzzles/:id/hints', async (req, res, next) => {
  try {
    const puzzleId = String(req.params.id);
    const schema = z.object({
      content: z.string().trim().min(1),
      costPoints: z.coerce.number().int().min(0).default(0),
      sortOrder: z.coerce.number().int().min(1).default(1),
      unlockAfterMinutes: z.coerce.number().int().min(0).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid hint payload' });
      return;
    }

    const [created] = await db
      .insert(hints)
      .values({
        puzzleId,
        content: parsed.data.content,
        costPoints: parsed.data.costPoints,
        sortOrder: parsed.data.sortOrder,
        unlockAfterMinutes: parsed.data.unlockAfterMinutes ?? null,
      })
      .returning();

    await logAdminAction(req.user!.id, 'hint_create', 'hint', created.id, { puzzleId });
    res.status(201).json({ hint: created });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/hints/:hintId', async (req, res, next) => {
  try {
    const hintId = String(req.params.hintId);
    await db.delete(hints).where(eq(hints.id, hintId));
    await logAdminAction(req.user!.id, 'hint_delete', 'hint', hintId);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/teams', async (_req, res, next) => {
  try {
    const [allTeams, allMembers] = await Promise.all([
      db.select().from(teams).orderBy(desc(teams.createdAt)),
      db
        .select({
          teamId: teamMembers.teamId,
          userId: users.id,
          name: users.name,
          email: users.email,
          role: teamMembers.role,
        })
        .from(teamMembers)
        .innerJoin(users, eq(teamMembers.userId, users.id)),
    ]);

    const memberMap = new Map<string, typeof allMembers>();
    for (const m of allMembers) {
      const list = memberMap.get(m.teamId) ?? [];
      list.push(m);
      memberMap.set(m.teamId, list);
    }

    res.json({
      teams: allTeams.map((t) => ({
        ...t,
        members: memberMap.get(t.id) ?? [],
      })),
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/teams/:id/status', async (req, res, next) => {
  try {
    const teamId = String(req.params.id);
    const schema = z.object({ status: z.enum(['active', 'disqualified']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status' });
      return;
    }

    const [updated] = await db
      .update(teams)
      .set({ status: parsed.data.status })
      .where(eq(teams.id, teamId))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }

    await logAdminAction(req.user!.id, 'team_status_change', 'team', teamId, {
      status: parsed.data.status,
    });
    eventBus.emitUpdate('score_adjust');

    res.json({ team: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/scores/adjust', async (req, res, next) => {
  try {
    const schema = z.object({
      teamId: z.string().uuid(),
      delta: z.coerce.number().int().refine((n) => n !== 0, 'Delta cannot be 0'),
      reason: z.string().trim().min(3).max(300),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid adjustment' });
      return;
    }

    await logAdminAction(req.user!.id, 'score_adjust', 'team', parsed.data.teamId, {
      delta: parsed.data.delta,
      reason: parsed.data.reason,
    });

    eventBus.emitUpdate('score_adjust');
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/submissions', async (req, res, next) => {
  try {
    const recent = await db
      .select({
        id: submissions.id,
        teamId: teams.id,
        teamName: teams.name,
        puzzleTitle: puzzles.title,
        userName: users.name,
        submittedText: submissions.submittedText,
        isCorrect: submissions.isCorrect,
        ipAddress: submissions.ipAddress,
        createdAt: submissions.createdAt,
      })
      .from(submissions)
      .innerJoin(teams, eq(submissions.teamId, teams.id))
      .innerJoin(puzzles, eq(submissions.puzzleId, puzzles.id))
      .innerJoin(users, eq(submissions.userId, users.id))
      .orderBy(desc(submissions.createdAt))
      .limit(100);

    const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000);
    const suspiciousRows = await db
      .select({
        teamId: submissions.teamId,
        teamName: teams.name,
        failedCount: sql<number>`COUNT(*)::int`,
      })
      .from(submissions)
      .innerJoin(teams, eq(submissions.teamId, teams.id))
      .where(gte(submissions.createdAt, tenMinsAgo))
      .groupBy(submissions.teamId, teams.name);

    const suspiciousTeams = suspiciousRows.filter((r) => r.failedCount >= 10);

    res.json({
      submissions: recent.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
      suspiciousTeams,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/announcements', async (req, res, next) => {
  try {
    const schema = z.object({
      title: z.string().trim().min(2).max(140),
      bodyMd: z.string().trim().min(1),
      category: z.enum(['info', 'release', 'maintenance', 'rule_change']).default('info'),
      isPinned: z.boolean().default(false),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid announcement' });
      return;
    }

    const [created] = await db
      .insert(announcements)
      .values({
        ...parsed.data,
        createdBy: req.user!.id,
      })
      .returning();

    await logAdminAction(req.user!.id, 'announcement_create', 'announcement', created.id, {
      title: created.title,
    });
    eventBus.emitUpdate('announcement');

    res.status(201).json({ announcement: created });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/announcements/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    await db.delete(announcements).where(eq(announcements.id, id));
    await logAdminAction(req.user!.id, 'announcement_delete', 'announcement', id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/event', async (req, res, next) => {
  try {
    const schema = z.object({
      event_status: z.enum(['upcoming', 'live', 'concluded']).optional(),
      registration_open: z.boolean().optional(),
      max_team_size: z.coerce.number().int().min(1).max(10).optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid event settings' });
      return;
    }

    for (const [key, value] of Object.entries(parsed.data)) {
      if (value === undefined) continue;
      await db
        .insert(eventSettings)
        .values({ key, valueJson: value, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: eventSettings.key,
          set: { valueJson: value, updatedAt: new Date() },
        });
    }

    await logAdminAction(req.user!.id, 'event_settings_update', 'event', 'global', parsed.data);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/audit-logs', async (_req, res, next) => {
  try {
    const logs = await db
      .select({
        id: adminAuditLogs.id,
        adminEmail: users.email,
        action: adminAuditLogs.action,
        targetType: adminAuditLogs.targetType,
        targetId: adminAuditLogs.targetId,
        metadataJson: adminAuditLogs.metadataJson,
        createdAt: adminAuditLogs.createdAt,
      })
      .from(adminAuditLogs)
      .innerJoin(users, eq(adminAuditLogs.adminUserId, users.id))
      .orderBy(desc(adminAuditLogs.createdAt))
      .limit(100);

    res.json({
      logs: logs.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});
