import crypto from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import { loginSchema, registerSchema, requestOtpSchema, verifyOtpSchema } from '@raven/shared';
import { env } from '../../config/env.js';
import { db } from '../../db/index.js';
import { emailOtps, sessions, users } from '../../db/schema.js';
import { hashSessionToken, requireAuth, SESSION_COOKIE_NAME } from '../../middleware/auth.js';
import { sendOtpEmail } from '../../services/email.js';
import { hashPassword, verifyPassword } from '../../services/password.js';

export const authRouter = Router();

const otpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many OTP requests. Please wait a few minutes.' },
});

function hashOtp(email: string, otp: string): string {
  return crypto
    .createHmac('sha256', env.SESSION_SECRET)
    .update(`${email}:${otp}`)
    .digest('hex');
}

function isAllowedCollegeEmail(email: string): boolean {
  if (env.allowedDomains.length === 0) return true;
  const domain = email.split('@')[1]?.toLowerCase() ?? '';
  return env.allowedDomains.includes(domain);
}

authRouter.post('/request-otp', otpRequestLimiter, async (req, res, next) => {
  try {
    const parsed = requestOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid email' });
      return;
    }

    const { email } = parsed.data;
    if (!isAllowedCollegeEmail(email)) {
      res.status(400).json({
        error: `Please use an authorised college email (${env.allowedDomains.join(', ')})`,
      });
      return;
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = hashOtp(email, otp);
    const expiresAt = new Date(Date.now() + env.OTP_EXPIRY_MINUTES * 60 * 1000);

    await db.insert(emailOtps).values({
      email,
      otpHash,
      expiresAt,
    });

    await sendOtpEmail(email, otp);

    res.json({
      message: 'Verification code sent to your college email.',
      expiresInMinutes: env.OTP_EXPIRY_MINUTES,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/verify-otp', async (req, res, next) => {
  try {
    const parsed = verifyOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid verification data' });
      return;
    }

    const { email, otp, name } = parsed.data;
    const now = new Date();

    const [latestOtp] = await db
      .select()
      .from(emailOtps)
      .where(
        and(
          eq(emailOtps.email, email),
          isNull(emailOtps.consumedAt),
          gt(emailOtps.expiresAt, now)
        )
      )
      .orderBy(desc(emailOtps.createdAt))
      .limit(1);

    if (!latestOtp) {
      res.status(400).json({ error: 'Verification code expired or not found. Request a new code.' });
      return;
    }

    if (latestOtp.attempts >= 5) {
      res.status(429).json({ error: 'Too many invalid attempts. Please request a new code.' });
      return;
    }

    const expectedHash = hashOtp(email, otp);
    const valid = crypto.timingSafeEqual(
      Buffer.from(latestOtp.otpHash),
      Buffer.from(expectedHash)
    );

    if (!valid) {
      await db
        .update(emailOtps)
        .set({ attempts: latestOtp.attempts + 1 })
        .where(eq(emailOtps.id, latestOtp.id));
      res.status(400).json({ error: 'Incorrect verification code.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      await tx
        .update(emailOtps)
        .set({ consumedAt: now })
        .where(eq(emailOtps.id, latestOtp.id));

      let [user] = await tx.select().from(users).where(eq(users.email, email)).limit(1);

      if (!user) {
        const displayName = name?.trim() || email.split('@')[0];
        [user] = await tx
          .insert(users)
          .values({
            email,
            name: displayName,
            role: 'participant',
            isVerified: true,
          })
          .returning();
      } else if (!user.isVerified || (name && name.trim() !== user.name)) {
        [user] = await tx
          .update(users)
          .set({
            isVerified: true,
            name: name?.trim() || user.name,
          })
          .where(eq(users.id, user.id))
          .returning();
      }

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashSessionToken(rawToken);
      const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000); // 14 days

      await tx.insert(sessions).values({
        id: tokenHash,
        userId: user.id,
        expiresAt,
      });

      return { user, rawToken, expiresAt };
    });

    res.cookie(SESSION_COOKIE_NAME, result.rawToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      expires: result.expiresAt,
      path: '/',
    });

    res.json({
      user: {
        id: result.user.id,
        email: result.user.email,
        name: result.user.name,
        role: result.user.role,
        isVerified: result.user.isVerified,
      },
    });
  } catch (err) {
    next(err);
  }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait a few minutes.' },
});

async function issueSession(
  res: import('express').Response,
  user: typeof users.$inferSelect
) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

  await db.insert(sessions).values({
    id: tokenHash,
    userId: user.id,
    expiresAt,
  });

  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    expires: expiresAt,
    path: '/',
  });

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    isVerified: user.isVerified,
  };
}

authRouter.post('/register', authLimiter, async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration data' });
      return;
    }

    const { name, email, password } = parsed.data;
    if (!isAllowedCollegeEmail(email)) {
      res.status(400).json({
        error: `Please use an authorised college email (${env.allowedDomains.join(', ')})`,
      });
      return;
    }

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const passwordHash = hashPassword(password);
    const [user] = await db
      .insert(users)
      .values({
        email,
        name,
        passwordHash,
        role: 'participant',
        isVerified: true,
      })
      .returning();

    const userDto = await issueSession(res, user);
    res.status(201).json({ user: userDto });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', authLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid credentials' });
      return;
    }

    const { email, password } = parsed.data;
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const userDto = await issueSession(res, user);
    res.json({ user: userDto });
  } catch (err) {
    next(err);
  }
});

authRouter.all('/google', (_req, res) => {
  res.status(501).json({
    error: 'Continue with Google is integrated and will be enabled once OAuth credentials are configured.',
    code: 'GOOGLE_AUTH_NOT_CONFIGURED',
  });
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    if (req.sessionId) {
      await db.delete(sessions).where(eq(sessions.id, req.sessionId));
    }
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({
    user: req.user,
    team: req.team ?? null,
  });
});
