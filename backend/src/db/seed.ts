import { eq } from 'drizzle-orm';
import { db, pool } from './index.js';
import {
  announcements,
  eventSettings,
  hints,
  hintUses,
  puzzleSecrets,
  puzzles,
  solves,
  submissions,
  teamMembers,
  teams,
  users,
} from './schema.js';
import { env } from '../config/env.js';
import { hashPassword } from '../services/password.js';

async function upsertUser(email: string, name: string, password: string, role: 'admin' | 'participant') {
  const passwordHash = hashPassword(password);
  const [user] = await db
    .insert(users)
    .values({
      email: email.toLowerCase(),
      name,
      passwordHash,
      role,
      isVerified: true,
    })
    .onConflictDoUpdate({
      target: users.email,
      set: {
        name,
        passwordHash,
        role,
        isVerified: true,
      },
    })
    .returning();
  return user;
}

async function ensureTeamWithMember(teamName: string, inviteCode: string, userId: string) {
  let [team] = await db.select().from(teams).where(eq(teams.name, teamName)).limit(1);
  if (!team) {
    [team] = await db
      .insert(teams)
      .values({ name: teamName, inviteCode, status: 'active' })
      .returning();
  }

  await db
    .insert(teamMembers)
    .values({ teamId: team.id, userId, role: 'leader' })
    .onConflictDoNothing({ target: teamMembers.userId });

  return team;
}

async function seed() {
  console.log('Seeding Project R.A.V.E.N database...');

  const now = new Date();
  const oneMonthLater = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  // 1. Event settings
  const settings = [
    { key: 'event_status', valueJson: 'live' },
    { key: 'start_at', valueJson: now.toISOString() },
    { key: 'end_at', valueJson: oneMonthLater.toISOString() },
    { key: 'registration_open', valueJson: true },
    { key: 'max_team_size', valueJson: 3 },
  ];

  for (const s of settings) {
    await db.insert(eventSettings).values(s).onConflictDoNothing({ target: eventSettings.key });
  }

  // 2. Admin & Demo Participant Users
  const adminUser = await upsertUser(env.ADMIN_EMAIL, 'Quiz Club Admin', env.ADMIN_PASSWORD, 'admin');
  const demoPlayer = await upsertUser('player@mnnit.ac.in', 'Demo Operative', 'Player@1234', 'participant');
  const p2User = await upsertUser('aarav@mnnit.ac.in', 'Aarav Sharma', 'Demo@1234', 'participant');
  const p3User = await upsertUser('diya@mnnit.ac.in', 'Diya Verma', 'Demo@1234', 'participant');
  const p4User = await upsertUser('rohan@mnnit.ac.in', 'Rohan Gupta', 'Demo@1234', 'participant');
  const p5User = await upsertUser('meera@mnnit.ac.in', 'Meera Nair', 'Demo@1234', 'participant');

  // 3. Dummy Teams for Leaderboard
  const teamPhantoms = await ensureTeamWithMember('Cipher Phantoms', 'PHANTOM1', p2User.id);
  const teamOwls = await ensureTeamWithMember('Midnight Owls', 'OWLS0002', p3User.id);
  const teamSleuths = await ensureTeamWithMember('Byte Sleuths', 'SLEUTH03', p4User.id);
  const teamDemo = await ensureTeamWithMember('Raven Demo Squad', 'RAVEN004', demoPlayer.id);
  const teamSignals = await ensureTeamWithMember('Silent Signals', 'SIGNAL05', p5User.id);

  // 4. Demo 5-Question Quiz (extremely simple for demonstration)
  const quizQuestions = [
    {
      slug: 'demo-q1-capital',
      title: 'Question 1: European Capital',
      caseCode: 'CASE-01',
      descriptionMd: 'What is the capital city of **France**?',
      instructionsMd: 'Enter the single city name (case-insensitive).',
      points: 100,
      sortOrder: 1,
      answers: ['paris'],
      hint: { content: 'It is famously known as the City of Light.', costPoints: 10 },
    },
    {
      slug: 'demo-q2-planet',
      title: 'Question 2: The Red Planet',
      caseCode: 'CASE-02',
      descriptionMd: 'Which planet in our solar system is known as the **Red Planet**?',
      instructionsMd: 'Enter the planet name.',
      points: 100,
      sortOrder: 2,
      answers: ['mars'],
      hint: { content: 'Named after the Roman god of war.', costPoints: 15 },
    },
    {
      slug: 'demo-q3-binary',
      title: 'Question 3: Binary Signal',
      caseCode: 'CASE-03',
      descriptionMd: 'Convert the binary number **`1010`** into decimal.',
      instructionsMd: 'Enter the number in digits or words.',
      points: 100,
      sortOrder: 3,
      answers: ['10', 'ten'],
      hint: null,
    },
    {
      slug: 'demo-q4-water',
      title: 'Question 4: Chemical Code',
      caseCode: 'CASE-04',
      descriptionMd: 'What is the standard chemical formula for **water**?',
      instructionsMd: 'Enter the formula without spaces (e.g. CO2).',
      points: 150,
      sortOrder: 4,
      answers: ['h2o'],
      hint: { content: 'Two hydrogen atoms bonded with one oxygen atom.', costPoints: 20 },
    },
    {
      slug: 'demo-q5-continents',
      title: 'Question 5: World Archive',
      caseCode: 'CASE-05',
      descriptionMd: 'How many **continents** are there on Earth?',
      instructionsMd: 'Enter the number.',
      points: 150,
      sortOrder: 5,
      answers: ['7', 'seven'],
      hint: null,
    },
  ];

  const seededPuzzles: Array<{ id: string; points: number; hintId?: string }> = [];

  for (const q of quizQuestions) {
    let [existing] = await db.select().from(puzzles).where(eq(puzzles.slug, q.slug)).limit(1);
    if (!existing) {
      [existing] = await db
        .insert(puzzles)
        .values({
          slug: q.slug,
          title: q.title,
          caseCode: q.caseCode,
          descriptionMd: q.descriptionMd,
          instructionsMd: q.instructionsMd,
          points: q.points,
          status: 'published',
          releaseAt: new Date(now.getTime() - 60 * 60 * 1000),
          sortOrder: q.sortOrder,
          cooldownSeconds: 5,
        })
        .returning();

      await db.insert(puzzleSecrets).values({
        puzzleId: existing.id,
        acceptedAnswersJson: q.answers,
        caseSensitive: false,
        stripSpaces: true,
        validationMode: 'normalized',
      });

      let hintId: string | undefined;
      if (q.hint) {
        const [h] = await db
          .insert(hints)
          .values({
            puzzleId: existing.id,
            sortOrder: 1,
            content: q.hint.content,
            costPoints: q.hint.costPoints,
          })
          .returning();
        hintId = h.id;
      }
      seededPuzzles.push({ id: existing.id, points: existing.points, hintId });
    } else {
      const [h] = await db.select().from(hints).where(eq(hints.puzzleId, existing.id)).limit(1);
      seededPuzzles.push({ id: existing.id, points: existing.points, hintId: h?.id });
    }
  }

  // 5. Seed Solves, Submissions & Hint Uses for Leaderboard Positions (only if solves table is empty)
  const existingSolves = await db.select({ id: solves.id }).from(solves).limit(1);
  if (existingSolves.length === 0 && seededPuzzles.length >= 5) {
    const [q1, q2, q3, q4] = seededPuzzles;

    const recordSolve = async (
      teamId: string,
      userId: string,
      puzzle: { id: string; points: number },
      answerText: string,
      minutesAgo: number
    ) => {
      const at = new Date(now.getTime() - minutesAgo * 60 * 1000);
      await db.insert(submissions).values({
        teamId,
        puzzleId: puzzle.id,
        userId,
        submittedText: answerText,
        isCorrect: true,
        createdAt: at,
      });
      await db.insert(solves).values({
        teamId,
        puzzleId: puzzle.id,
        solvedByUserId: userId,
        pointsAwarded: puzzle.points,
        solvedAt: at,
      });
    };

    // Rank 1: Cipher Phantoms (450 pts: Q1+Q2+Q3+Q4)
    await recordSolve(teamPhantoms.id, p2User.id, q1, 'paris', 50);
    await recordSolve(teamPhantoms.id, p2User.id, q2, 'mars', 40);
    await recordSolve(teamPhantoms.id, p2User.id, q3, '10', 30);
    await recordSolve(teamPhantoms.id, p2User.id, q4, 'h2o', 20);

    // Rank 2: Midnight Owls (285 pts: Q1+Q2+Q3 = 300 - 15 hint penalty on Q2)
    await recordSolve(teamOwls.id, p3User.id, q1, 'paris', 45);
    await recordSolve(teamOwls.id, p3User.id, q2, 'mars', 35);
    await recordSolve(teamOwls.id, p3User.id, q3, 'ten', 25);
    if (q2.hintId) {
      await db.insert(hintUses).values({
        teamId: teamOwls.id,
        hintId: q2.hintId,
        unlockedByUserId: p3User.id,
        pointsDeducted: 15,
      });
    }

    // Rank 3: Byte Sleuths (200 pts: Q1+Q2)
    await recordSolve(teamSleuths.id, p4User.id, q1, 'paris', 42);
    await recordSolve(teamSleuths.id, p4User.id, q2, 'mars', 28);

    // Rank 4: Raven Demo Squad (Demo user's team: 100 pts on Q1, 4 questions left to solve!)
    await recordSolve(teamDemo.id, demoPlayer.id, q1, 'paris', 15);

    // Rank 5: Silent Signals (0 pts, 1 wrong guess for submission logs)
    await db.insert(submissions).values({
      teamId: teamSignals.id,
      puzzleId: q1.id,
      userId: p5User.id,
      submittedText: 'london',
      isCorrect: false,
      createdAt: new Date(now.getTime() - 10 * 60 * 1000),
    });
  }

  // 6. Seed Announcements if none exist
  const existingAnnouncements = await db.select({ id: announcements.id }).from(announcements).limit(1);
  if (existingAnnouncements.length === 0) {
    await db.insert(announcements).values([
      {
        title: 'Welcome to Project R.A.V.E.N — Demo Quiz Live',
        bodyMd:
          '5 demonstration case files (CASE-01 to CASE-05) are now open. Unlock hints only if needed—hint costs are deducted from your team score.',
        category: 'release',
        isPinned: true,
        createdBy: adminUser.id,
      },
      {
        title: 'Scoring & Tie-Breaker Rules',
        bodyMd:
          'Teams are ranked by total score (points earned minus hint penalties). Ties are broken by the earliest final solve timestamp.',
        category: 'info',
        isPinned: false,
        createdBy: adminUser.id,
      },
    ]);
  }

  console.log('Seed completed.');
  await pool.end();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
