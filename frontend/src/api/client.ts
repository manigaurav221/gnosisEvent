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

  register: (name: string, email: string, password: string) =>
    request<{ user: UserDTO }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    }),
  login: (email: string, password: string) =>
    request<{ user: UserDTO }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  continueWithGoogle: () =>
    request<{ url?: string; error?: string }>('/api/auth/google', {
      method: 'POST',
    }),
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

  // Admin
  adminGetPuzzles: () => request<{ puzzles: any[] }>('/api/admin/puzzles'),
  adminCreatePuzzle: (payload: Record<string, unknown>) =>
    request<{ puzzle: any }>('/api/admin/puzzles', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdatePuzzle: (id: string, payload: Record<string, unknown>) =>
    request<{ puzzle: any }>(`/api/admin/puzzles/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  adminUploadAsset: (
    puzzleId: string,
    payload: { filename: string; mimeType: string; dataBase64: string }
  ) =>
    request<{ asset: any }>(`/api/admin/puzzles/${puzzleId}/assets`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminDeleteAsset: (assetId: string) =>
    request<{ ok: boolean }>(`/api/admin/assets/${assetId}`, { method: 'DELETE' }),
  adminGetTeams: () => request<{ teams: any[] }>('/api/admin/teams'),
  adminSetTeamStatus: (id: string, status: 'active' | 'disqualified') =>
    request<{ team: any }>(`/api/admin/teams/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  adminAdjustScore: (teamId: string, delta: number, reason: string) =>
    request<{ ok: boolean }>('/api/admin/scores/adjust', {
      method: 'POST',
      body: JSON.stringify({ teamId, delta, reason }),
    }),
  adminGetSubmissions: () =>
    request<{ submissions: any[]; suspiciousTeams: any[] }>('/api/admin/submissions'),
  adminCreateAnnouncement: (payload: {
    title: string;
    bodyMd: string;
    category: string;
    isPinned: boolean;
  }) =>
    request<{ announcement: any }>('/api/admin/announcements', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateEvent: (payload: Record<string, unknown>) =>
    request<{ ok: boolean }>('/api/admin/event', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  adminGetAuditLogs: () => request<{ logs: any[] }>('/api/admin/audit-logs'),
};
