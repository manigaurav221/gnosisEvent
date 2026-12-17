import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../db/index.js';
import { sessions, teamMembers, teams, users } from '../db/schema.js';

export const SESSION_COOKIE_NAME = 'raven_session';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'participant' | 'admin';
  isVerified: boolean;
}

export interface AuthTeam {
  id: string;
  name: string;
  status: 'active' | 'disqualified';
  memberRole: 'leader' | 'member';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      team?: AuthTeam;
      sessionId?: string;
    }
  }
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function attachAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (!rawToken || typeof rawToken !== 'string') {
      return next();
    }

    const tokenHash = hashSessionToken(rawToken);
    const now = new Date();

    const [row] = await db
      .select({
        sessionId: sessions.id,
        userId: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        isVerified: users.isVerified,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.id, tokenHash), gt(sessions.expiresAt, now)))
      .limit(1);

    if (!row) {
      return next();
    }

    req.sessionId = row.sessionId;
    req.user = {
      id: row.userId,
      email: row.email,
      name: row.name,
      role: row.role,
      isVerified: row.isVerified,
    };

    const [membership] = await db
      .select({
        teamId: teams.id,
        teamName: teams.name,
        teamStatus: teams.status,
        memberRole: teamMembers.role,
      })
      .from(teamMembers)
      .innerJoin(teams, eq(teamMembers.teamId, teams.id))
      .where(eq(teamMembers.userId, row.userId))
      .limit(1);

    if (membership) {
      req.team = {
        id: membership.teamId,
        name: membership.teamName,
        status: membership.teamStatus,
        memberRole: membership.memberRole,
      };
    }

    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required' });
    return;
  }
  next();
}
