import { Router } from 'express';
import { desc } from 'drizzle-orm';
import type { EventStateDTO, EventStatus } from '@raven/shared';
import { db } from '../../db/index.js';
import { announcements, eventSettings } from '../../db/schema.js';

export const eventRouter = Router();

export async function getEventState(): Promise<EventStateDTO> {
  const rows = await db.select().from(eventSettings);
  const map = new Map(rows.map((r) => [r.key, r.valueJson]));

  const status = (map.get('event_status') as EventStatus) ?? 'upcoming';
  const startAt = (map.get('start_at') as string | null) ?? null;
  const endAt = (map.get('end_at') as string | null) ?? null;
  const registrationOpen = (map.get('registration_open') as boolean) ?? true;
  const maxTeamSize = Number(map.get('max_team_size') ?? 3);

  return {
    status,
    startAt,
    endAt,
    registrationOpen,
    maxTeamSize,
  };
}

eventRouter.get('/status', async (_req, res, next) => {
  try {
    const state = await getEventState();
    res.json(state);
  } catch (err) {
    next(err);
  }
});

eventRouter.get('/announcements', async (_req, res, next) => {
  try {
    const items = await db
      .select({
        id: announcements.id,
        title: announcements.title,
        bodyMd: announcements.bodyMd,
        category: announcements.category,
        isPinned: announcements.isPinned,
        createdAt: announcements.createdAt,
      })
      .from(announcements)
      .orderBy(desc(announcements.isPinned), desc(announcements.createdAt))
      .limit(20);

    res.json({ announcements: items });
  } catch (err) {
    next(err);
  }
});
