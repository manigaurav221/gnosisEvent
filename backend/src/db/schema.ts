import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash'),
  googleId: text('google_id').unique(),
  role: text('role', { enum: ['participant', 'admin'] })
    .notNull()
    .default('participant'),
  isVerified: boolean('is_verified').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(), // SHA-256 hash of raw session token
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('sessions_user_id_idx').on(table.userId)]
);

export const emailOtps = pgTable(
  'email_otps',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: text('email').notNull(),
    otpHash: text('otp_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('email_otps_email_created_idx').on(table.email, table.createdAt)]
);

export const teams = pgTable('teams', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(),
  inviteCode: text('invite_code').notNull().unique(),
  status: text('status', { enum: ['active', 'disqualified'] })
    .notNull()
    .default('active'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const teamMembers = pgTable(
  'team_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    teamId: uuid('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['leader', 'member'] })
      .notNull()
      .default('member'),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('team_members_team_id_idx').on(table.teamId)]
);

export const puzzles = pgTable(
  'puzzles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    caseCode: text('case_code').notNull().default('CASE-001'),
    descriptionMd: text('description_md').notNull(),
    instructionsMd: text('instructions_md'),
    points: integer('points').notNull().default(100),
    status: text('status', { enum: ['draft', 'scheduled', 'published', 'archived'] })
      .notNull()
      .default('draft'),
    releaseAt: timestamp('release_at', { withTimezone: true }),
    prerequisitePuzzleId: uuid('prerequisite_puzzle_id'),
    maxAttempts: integer('max_attempts'),
    cooldownSeconds: integer('cooldown_seconds').notNull().default(10),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('puzzles_status_release_idx').on(table.status, table.releaseAt)]
);

export const puzzleSecrets = pgTable('puzzle_secrets', {
  puzzleId: uuid('puzzle_id')
    .primaryKey()
    .references(() => puzzles.id, { onDelete: 'cascade' }),
  acceptedAnswersJson: jsonb('accepted_answers_json').$type<string[]>().notNull(),
  caseSensitive: boolean('case_sensitive').notNull().default(false),
  stripSpaces: boolean('strip_spaces').notNull().default(true),
  validationMode: text('validation_mode', { enum: ['exact', 'normalized', 'regex'] })
    .notNull()
    .default('normalized'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const puzzleAssets = pgTable(
  'puzzle_assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    puzzleId: uuid('puzzle_id')
      .notNull()
      .references(() => puzzles.id, { onDelete: 'cascade' }),
    type: text('type', { enum: ['image', 'pdf', 'audio', 'other'] }).notNull(),
    r2Key: text('r2_key').notNull(),
    filename: text('filename').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('puzzle_assets_puzzle_id_idx').on(table.puzzleId)]
);

export const submissions = pgTable(
  'submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    teamId: uuid('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    puzzleId: uuid('puzzle_id')
      .notNull()
      .references(() => puzzles.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    submittedText: text('submitted_text').notNull(),
    isCorrect: boolean('is_correct').notNull().default(false),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('submissions_team_puzzle_created_idx').on(
      table.teamId,
      table.puzzleId,
      table.createdAt
    ),
  ]
);

export const solves = pgTable(
  'solves',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    teamId: uuid('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    puzzleId: uuid('puzzle_id')
      .notNull()
      .references(() => puzzles.id, { onDelete: 'cascade' }),
    solvedByUserId: uuid('solved_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    pointsAwarded: integer('points_awarded').notNull(),
    solvedAt: timestamp('solved_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('solves_team_puzzle_uniq').on(table.teamId, table.puzzleId),
    index('solves_team_solved_at_idx').on(table.teamId, table.solvedAt),
    index('solves_puzzle_solved_at_idx').on(table.puzzleId, table.solvedAt),
  ]
);

export const hints = pgTable(
  'hints',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    puzzleId: uuid('puzzle_id')
      .notNull()
      .references(() => puzzles.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(1),
    content: text('content').notNull(),
    costPoints: integer('cost_points').notNull().default(0),
    unlockAfterMinutes: integer('unlock_after_minutes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('hints_puzzle_id_idx').on(table.puzzleId)]
);

export const hintUses = pgTable(
  'hint_uses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    teamId: uuid('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    hintId: uuid('hint_id')
      .notNull()
      .references(() => hints.id, { onDelete: 'cascade' }),
    unlockedByUserId: uuid('unlocked_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    pointsDeducted: integer('points_deducted').notNull().default(0),
    unlockedAt: timestamp('unlocked_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('hint_uses_team_hint_uniq').on(table.teamId, table.hintId)]
);

export const announcements = pgTable('announcements', {
  id: uuid('id').defaultRandom().primaryKey(),
  title: text('title').notNull(),
  bodyMd: text('body_md').notNull(),
  category: text('category', { enum: ['info', 'release', 'maintenance', 'rule_change'] })
    .notNull()
    .default('info'),
  isPinned: boolean('is_pinned').notNull().default(false),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const adminAuditLogs = pgTable(
  'admin_audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    adminUserId: uuid('admin_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('admin_audit_logs_created_idx').on(table.createdAt)]
);

export const eventSettings = pgTable('event_settings', {
  key: text('key').primaryKey(),
  valueJson: jsonb('value_json').$type<unknown>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
