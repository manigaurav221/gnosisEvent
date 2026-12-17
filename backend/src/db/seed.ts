import { db, pool } from './index.js';
import { eventSettings, hints, puzzleSecrets, puzzles, users } from './schema.js';

async function seed() {
  console.log('Seeding Project R.A.V.E.N database...');

  // 1. Seed default event settings
  const now = new Date();
  const oneMonthLater = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const settings = [
    { key: 'event_status', valueJson: 'live' },
    { key: 'start_at', valueJson: now.toISOString() },
    { key: 'end_at', valueJson: oneMonthLater.toISOString() },
    { key: 'registration_open', valueJson: true },
    { key: 'max_team_size', valueJson: 3 },
  ];

  for (const s of settings) {
    await db
      .insert(eventSettings)
      .values(s)
      .onConflictDoNothing({ target: eventSettings.key });
  }

  // 2. Seed default admin user
  await db
    .insert(users)
    .values({
      email: 'admin@college.edu',
      name: 'Quiz Club Admin',
      role: 'admin',
      isVerified: true,
    })
    .onConflictDoNothing({ target: users.email });

  // 3. Seed sample puzzles for Phase 3 testing
  const [p1] = await db
    .insert(puzzles)
    .values({
      slug: 'black-widow-cypher',
      title: 'The Black Widow Cypher',
      caseCode: 'CASE FILE: 94-73219',
      descriptionMd:
        'Recovered encoded materials from the unsolved communications archive.\n\n' +
        'Intercepted transmission:\n\n' +
        '`GUR ENIRA SYVRF NG ZVQAVTUG`\n\n' +
        'Decode the cipher and identify the operative phrase.',
      instructionsMd: 'Enter the decoded phrase in plain English. Case-insensitive.',
      points: 100,
      status: 'published',
      releaseAt: new Date(now.getTime() - 60 * 60 * 1000),
      sortOrder: 1,
      cooldownSeconds: 10,
    })
    .onConflictDoNothing({ target: puzzles.slug })
    .returning();

  if (p1) {
    await db
      .insert(puzzleSecrets)
      .values({
        puzzleId: p1.id,
        acceptedAnswersJson: ['the raven flies at midnight'],
        caseSensitive: false,
        stripSpaces: true,
        validationMode: 'normalized',
      })
      .onConflictDoNothing();

    await db.insert(hints).values({
      puzzleId: p1.id,
      sortOrder: 1,
      content: 'Julius Caesar used a shift of 13 for this particular cipher.',
      costPoints: 20,
    });
  }

  const [p2] = await db
    .insert(puzzles)
    .values({
      slug: 'archive-frequency',
      title: 'Archive Frequency',
      caseCode: 'CASE FILE: 94-80412',
      descriptionMd:
        'An encrypted broadcast was logged at 03:14 IST. Cross-reference the station callsign with the city where the archive was recovered.',
      instructionsMd: 'Submit the single city name.',
      points: 150,
      status: 'scheduled',
      releaseAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      sortOrder: 2,
      cooldownSeconds: 15,
    })
    .onConflictDoNothing({ target: puzzles.slug })
    .returning();

  if (p2) {
    await db
      .insert(puzzleSecrets)
      .values({
        puzzleId: p2.id,
        acceptedAnswersJson: ['chicago'],
        caseSensitive: false,
        stripSpaces: true,
        validationMode: 'normalized',
      })
      .onConflictDoNothing();
  }

  console.log('Seed completed.');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
