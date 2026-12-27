import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { sql } from 'drizzle-orm';
import { env } from './config/env.js';
import { db } from './db/index.js';
import { attachAuth } from './middleware/auth.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { eventRouter } from './modules/event/event.routes.js';
import { teamsRouter } from './modules/teams/teams.routes.js';
import { puzzlesRouter } from './modules/puzzles/puzzles.routes.js';
import { assetsRouter } from './modules/assets/assets.routes.js';
import { hintsRouter, submissionsRouter } from './modules/submissions/submissions.routes.js';
import { leaderboardRouter } from './modules/leaderboard/leaderboard.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
app.use(attachAuth);

app.get('/api/health', async (_req, res) => {
  try {
    await db.execute(sql`SELECT 1`);
    res.json({ status: 'ok', db: 'connected', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ status: 'degraded', db: 'disconnected' });
  }
});

app.use('/api/auth', authRouter);
app.use('/api/event', eventRouter);
app.use('/api/teams', teamsRouter);
app.use('/api/puzzles', puzzlesRouter);
app.use('/api/puzzles', submissionsRouter);
app.use('/api/hints', hintsRouter);
app.use('/api/assets', assetsRouter);
app.use('/api/leaderboard', leaderboardRouter);
app.use('/api/admin', adminRouter);

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[API Error]', err);
  res.status(500).json({ error: 'An unexpected internal error occurred.' });
});

app.listen(env.PORT, () => {
  console.log(`Project R.A.V.E.N backend listening on http://localhost:${env.PORT}`);
});
