import { z } from 'zod';

export const requestOtpSchema = z.object({
  email: z.string().trim().email('Please enter a valid college email address').toLowerCase(),
});

export const verifyOtpSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80).optional(),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z
    .string()
    .trim()
    .email('Please enter a valid college email address')
    .toLowerCase()
    .refine((val) => val.endsWith('@mnnit.ac.in'), {
      message: 'College email must be of the form xyz@mnnit.ac.in',
    }),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .max(128, 'Password must be at most 128 characters'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required').max(128),
});

export const createTeamSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Team name must be at least 3 characters')
    .max(40, 'Team name must be at most 40 characters')
    .regex(/^[a-zA-Z0-9 _-]+$/, 'Team name can only contain letters, numbers, spaces, - and _'),
});

export const joinTeamSchema = z.object({
  inviteCode: z.string().trim().min(4).max(16).toUpperCase(),
});

export const submitAnswerSchema = z.object({
  answer: z.string().trim().min(1, 'Please enter an answer').max(500),
});

export type EventStatus = 'upcoming' | 'live' | 'concluded';

export interface EventStateDTO {
  status: EventStatus;
  startAt: string | null;
  endAt: string | null;
  registrationOpen: boolean;
  maxTeamSize: number;
}

export interface UserDTO {
  id: string;
  email: string;
  name: string;
  role: 'participant' | 'admin';
  isVerified: boolean;
}

export interface TeamMemberDTO {
  userId: string;
  name: string;
  email: string;
  role: 'leader' | 'member';
  joinedAt: string;
}

export interface TeamDTO {
  id: string;
  name: string;
  inviteCode: string;
  status: 'active' | 'disqualified';
  createdAt: string;
  members: TeamMemberDTO[];
}

export interface PuzzleSummaryDTO {
  id: string;
  slug: string;
  title: string;
  caseCode: string;
  points: number;
  status: 'published' | 'scheduled';
  releaseAt: string | null;
  isReleased: boolean;
  isLocked: boolean;
  isSolved: boolean;
  solvedAt: string | null;
}

export interface PuzzleAssetDTO {
  id: string;
  type: 'image' | 'pdf' | 'audio' | 'other';
  filename: string;
  mimeType: string;
  sizeBytes: number;
  sortOrder: number;
}

export interface PuzzleHintDTO {
  id: string;
  sortOrder: number;
  costPoints: number;
  isUnlocked: boolean;
  unlockAt: string | null;
  content: string | null;
}

export interface PuzzleDetailDTO {
  id: string;
  slug: string;
  title: string;
  caseCode: string;
  descriptionMd: string;
  instructionsMd: string | null;
  points: number;
  releaseAt: string | null;
  maxAttempts: number | null;
  cooldownSeconds: number;
  isSolved: boolean;
  solvedAt: string | null;
  assets: PuzzleAssetDTO[];
  hints: PuzzleHintDTO[];
}

/**
 * Normalizes a puzzle answer for comparison according to puzzle validation settings.
 */
export function normalizeAnswer(
  input: string,
  options: { caseSensitive?: boolean; stripSpaces?: boolean } = {}
): string {
  let out = input.trim();
  if (options.stripSpaces ?? true) {
    out = out.replace(/\s+/g, ' ');
  }
  if (!(options.caseSensitive ?? false)) {
    out = out.toLowerCase();
  }
  return out;
}

/**
 * Validates a submitted answer against accepted answers and validation mode.
 */
export function isAnswerMatch(
  submitted: string,
  secret: {
    acceptedAnswersJson: string[];
    caseSensitive: boolean;
    stripSpaces: boolean;
    validationMode: 'exact' | 'normalized' | 'regex';
  }
): boolean {
  if (secret.validationMode === 'exact') {
    const candidate = secret.caseSensitive ? submitted : submitted.toLowerCase();
    return secret.acceptedAnswersJson.some((ans) =>
      secret.caseSensitive ? ans === candidate : ans.toLowerCase() === candidate
    );
  }

  if (secret.validationMode === 'regex') {
    const flags = secret.caseSensitive ? '' : 'i';
    const candidate = secret.stripSpaces ? submitted.trim().replace(/\s+/g, ' ') : submitted;
    return secret.acceptedAnswersJson.some((pattern) => {
      try {
        return new RegExp(pattern, flags).test(candidate);
      } catch {
        return false;
      }
    });
  }

  const normalizedCandidate = normalizeAnswer(submitted, {
    caseSensitive: secret.caseSensitive,
    stripSpaces: secret.stripSpaces,
  });

  return secret.acceptedAnswersJson.some(
    (ans) =>
      normalizeAnswer(ans, {
        caseSensitive: secret.caseSensitive,
        stripSpaces: secret.stripSpaces,
      }) === normalizedCandidate
  );
}

export interface SubmissionDTO {
  id: string;
  submittedText: string;
  isCorrect: boolean;
  submittedBy: string;
  createdAt: string;
}

export interface LeaderboardEntryDTO {
  rank: number;
  teamId: string;
  teamName: string;
  score: number;
  solveCount: number;
  hintPenalty: number;
  lastSolveAt: string | null;
}

export interface TeamProgressDTO {
  rank: number | null;
  score: number;
  solvedCount: number;
  totalReleasedPuzzles: number;
  usedHintsCount: number;
  totalHintPenalty: number;
}
