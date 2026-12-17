import crypto from 'node:crypto';
import { Router } from 'express';
import { eq, sql } from 'drizzle-orm';
import { createTeamSchema, joinTeamSchema } from '@raven/shared';
import { db } from '../../db/index.js';
import { teamMembers, teams, users } from '../../db/schema.js';
import { requireAuth } from '../../middleware/auth.js';
import { getEventState } from '../event/event.routes.js';

export const teamsRouter = Router();

function generateInviteCode(): string {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

async function getTeamWithMembers(teamId: string) {
  const [team] = await db.select().from(teams).where(eq(teams.id, teamId)).limit(1);
  if (!team) return null;

  const members = await db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      role: teamMembers.role,
      joinedAt: teamMembers.joinedAt,
    })
    .from(teamMembers)
    .innerJoin(users, eq(teamMembers.userId, users.id))
    .where(eq(teamMembers.teamId, teamId));

  return {
    id: team.id,
    name: team.name,
    inviteCode: team.inviteCode,
    status: team.status,
    createdAt: team.createdAt.toISOString(),
    members: members.map((m) => ({
      ...m,
      joinedAt: m.joinedAt.toISOString(),
    })),
  };
}

teamsRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    if (!req.team) {
      res.json({ team: null });
      return;
    }
    const team = await getTeamWithMembers(req.team.id);
    res.json({ team });
  } catch (err) {
    next(err);
  }
});

teamsRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    if (req.team) {
      res.status(400).json({ error: 'You already belong to a team.' });
      return;
    }

    const eventState = await getEventState();
    if (!eventState.registrationOpen) {
      res.status(403).json({ error: 'Team registration is currently closed.' });
      return;
    }

    const parsed = createTeamSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid team name' });
      return;
    }

    const { name } = parsed.data;
    const inviteCode = generateInviteCode();

    const createdTeam = await db.transaction(async (tx) => {
      const [existingName] = await tx
        .select({ id: teams.id })
        .from(teams)
        .where(sql`LOWER(${teams.name}) = LOWER(${name})`)
        .limit(1);

      if (existingName) {
        throw Object.assign(new Error('A team with that name already exists.'), { status: 409 });
      }

      const [team] = await tx
        .insert(teams)
        .values({ name, inviteCode })
        .returning();

      await tx.insert(teamMembers).values({
        teamId: team.id,
        userId: req.user!.id,
        role: 'leader',
      });

      return team;
    });

    const fullTeam = await getTeamWithMembers(createdTeam.id);
    res.status(201).json({ team: fullTeam });
  } catch (err: unknown) {
    if (err instanceof Error && 'status' in err && (err as { status: number }).status === 409) {
      res.status(409).json({ error: err.message });
      return;
    }
    next(err);
  }
});

teamsRouter.post('/join', requireAuth, async (req, res, next) => {
  try {
    if (req.team) {
      res.status(400).json({ error: 'You already belong to a team.' });
      return;
    }

    const eventState = await getEventState();
    if (!eventState.registrationOpen) {
      res.status(403).json({ error: 'Team registration is currently closed.' });
      return;
    }

    const parsed = joinTeamSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid invite code' });
      return;
    }

    const { inviteCode } = parsed.data;

    const joinedTeamId = await db.transaction(async (tx) => {
      const [team] = await tx
        .select()
        .from(teams)
        .where(eq(teams.inviteCode, inviteCode))
        .limit(1);

      if (!team) {
        throw Object.assign(new Error('Invalid team invite code.'), { status: 404 });
      }

      if (team.status !== 'active') {
        throw Object.assign(new Error('This team is not active.'), { status: 403 });
      }

      const members = await tx
        .select({ id: teamMembers.id })
        .from(teamMembers)
        .where(eq(teamMembers.teamId, team.id));

      if (members.length >= eventState.maxTeamSize) {
        throw Object.assign(
          new Error(`Team is full (maximum ${eventState.maxTeamSize} members).`),
          { status: 400 }
        );
      }

      await tx.insert(teamMembers).values({
        teamId: team.id,
        userId: req.user!.id,
        role: 'member',
      });

      return team.id;
    });

    const fullTeam = await getTeamWithMembers(joinedTeamId);
    res.json({ team: fullTeam });
  } catch (err: unknown) {
    if (err instanceof Error && 'status' in err) {
      const status = (err as { status: number }).status;
      res.status(status).json({ error: err.message });
      return;
    }
    next(err);
  }
});

teamsRouter.post('/leave', requireAuth, async (req, res, next) => {
  try {
    if (!req.team) {
      res.status(400).json({ error: 'You are not in a team.' });
      return;
    }

    const eventState = await getEventState();
    if (eventState.status === 'live' && req.user!.role !== 'admin') {
      res.status(403).json({
        error: 'Team membership cannot be changed while the event is live. Contact an organiser.',
      });
      return;
    }

    await db.transaction(async (tx) => {
      await tx.delete(teamMembers).where(eq(teamMembers.userId, req.user!.id));

      const remaining = await tx
        .select()
        .from(teamMembers)
        .where(eq(teamMembers.teamId, req.team!.id));

      if (remaining.length === 0) {
        await tx.delete(teams).where(eq(teams.id, req.team!.id));
      } else if (req.team!.memberRole === 'leader') {
        await tx
          .update(teamMembers)
          .set({ role: 'leader' })
          .where(eq(teamMembers.id, remaining[0].id));
      }
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
