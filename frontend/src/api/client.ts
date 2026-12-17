import type {
  EventStateDTO,
  LeaderboardEntryDTO,
  PuzzleDetailDTO,
  PuzzleHintDTO,
  PuzzleSummaryDTO,
  SubmissionDTO,
  TeamDTO,
  TeamProgressDTO,
  UserDTO,
} from '@raven/shared';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export const api = {
  getEventStatus: () => request<EventStateDTO>('/api/event/status'),
  getAnnouncements: () =>
    request<{
      announcements: Array<{
        id: string;
        title: string;
        bodyMd: string;
        category: string;
        isPinned: boolean;
        createdAt: string;
      }>;
    }>('/api/event/announcements'),

  requestOtp: (email: string) =>
    request<{ message: string; expiresInMinutes: number }>('/api/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  verifyOtp: (email: string, otp: string, name?: string) =>
    request<{ user: UserDTO }>('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp, name: name || undefined }),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  getMe: () =>
    request<{ user: UserDTO; team: { id: string; name: string; status: string } | null }>(
      '/api/auth/me'
    ),

  getMyTeam: () => request<{ team: TeamDTO | null }>('/api/teams/me'),
  createTeam: (name: string) =>
    request<{ team: TeamDTO }>('/api/teams', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  joinTeam: (inviteCode: string) =>
    request<{ team: TeamDTO }>('/api/teams/join', {
      method: 'POST',
      body: JSON.stringify({ inviteCode }),
    }),
  leaveTeam: () => request<{ ok: boolean }>('/api/teams/leave', { method: 'POST' }),

  getPuzzles: () => request<{ puzzles: PuzzleSummaryDTO[] }>('/api/puzzles'),
  getPuzzle: (slugOrId: string) =>
    request<{ puzzle: PuzzleDetailDTO }>(`/api/puzzles/${encodeURIComponent(slugOrId)}`),
  getAssetUrl: (assetId: string) =>
    request<{ url: string; expiresInSeconds: number }>(`/api/assets/${assetId}/url`),
  getPuzzleSubmissions: (puzzleId: string) =>
    request<{ submissions: SubmissionDTO[] }>(`/api/puzzles/${puzzleId}/submissions`),
  submitAnswer: (puzzleId: string, answer: string) =>
    request<{
      status: 'correct' | 'incorrect' | 'already_solved';
      pointsAwarded?: number;
      message: string;
      submission?: SubmissionDTO;
    }>(`/api/puzzles/${puzzleId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answer }),
    }),
  unlockHint: (hintId: string) =>
    request<{ hint: PuzzleHintDTO; newlyUnlocked: boolean }>(`/api/hints/${hintId}/unlock`, {
      method: 'POST',
    }),
  getLeaderboard: () =>
    request<{ rankings: LeaderboardEntryDTO[]; updatedAt: string }>('/api/leaderboard'),
  getMyProgress: () => request<{ progress: TeamProgressDTO }>('/api/leaderboard/progress/me'),
};
