import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Check, LogOut, PlusCircle, UserPlus, Users } from 'lucide-react';
import type { TeamProgressDTO } from '@raven/shared';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function TeamPage() {
  const { user, team, eventState, loading, refreshAuth } = useAuth();
  const [teamName, setTeamName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [progress, setProgress] = useState<TeamProgressDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!team) {
      setProgress(null);
      return;
    }
    api
      .getMyProgress()
      .then((res) => setProgress(res.progress))
      .catch(() => {});
  }, [team]);

  if (loading) {
    return <div className="mx-auto max-w-3xl px-4 py-12 font-mono text-sm text-zinc-400">Loading...</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
        <h1 className="font-mono text-xl font-bold text-white">Authentication Required</h1>
        <p className="text-sm text-zinc-400">Sign in with your college email to create or join a team.</p>
        <Link
          to="/login"
          className="inline-block rounded bg-sky-500 px-5 py-2 font-mono text-sm font-semibold text-obsidian"
        >
          Sign In
        </Link>
      </div>
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.createTeam(teamName);
      await refreshAuth();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create team.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.joinTeam(inviteCode);
      await refreshAuth();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not join team.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    setError(null);
    setBusy(true);
    try {
      await api.leaveTeam();
      await refreshAuth();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not leave team.');
    } finally {
      setBusy(false);
    }
  };

  const copyCode = () => {
    if (!team) return;
    navigator.clipboard.writeText(team.inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 space-y-6">
      <div className="space-y-1">
        <div className="font-mono text-xs uppercase tracking-widest text-sky-400">Squad Roster</div>
        <h1 className="font-mono text-2xl font-bold text-white">Team Management</h1>
      </div>

      {error && (
        <div className="rounded border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
          {error}
        </div>
      )}

      {team ? (
        <div className="rounded-lg border border-zinc-800 bg-dossier p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-sky-400" />
                <h2 className="font-mono text-xl font-bold text-white">{team.name}</h2>
              </div>
              <p className="mt-1 font-mono text-xs text-zinc-400">
                Members: {team.members.length} / {eventState?.maxTeamSize ?? 3}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="rounded border border-zinc-700 bg-obsidian px-3 py-1.5 font-mono text-xs text-zinc-300">
                INVITE CODE: <span className="font-bold text-sky-300">{team.inviteCode}</span>
              </div>
              <button
                onClick={copyCode}
                className="rounded border border-zinc-700 bg-slatecard p-2 text-zinc-300 hover:text-white"
                title="Copy invite code"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {progress && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded border border-zinc-800 bg-obsidian p-3">
                <div className="font-mono text-[10px] uppercase text-zinc-500">Rank</div>
                <div className="font-mono text-xl font-bold text-amber-400">
                  {progress.rank ? `#${progress.rank}` : '—'}
                </div>
              </div>
              <div className="rounded border border-zinc-800 bg-obsidian p-3">
                <div className="font-mono text-[10px] uppercase text-zinc-500">Score</div>
                <div className="font-mono text-xl font-bold text-sky-400">{progress.score}</div>
              </div>
              <div className="rounded border border-zinc-800 bg-obsidian p-3">
                <div className="font-mono text-[10px] uppercase text-zinc-500">Solved</div>
                <div className="font-mono text-xl font-bold text-emerald-400">
                  {progress.solvedCount} / {progress.totalReleasedPuzzles}
                </div>
              </div>
              <div className="rounded border border-zinc-800 bg-obsidian p-3">
                <div className="font-mono text-[10px] uppercase text-zinc-500">Hints Used</div>
                <div className="font-mono text-xl font-bold text-zinc-200">
                  {progress.usedHintsCount}{' '}
                  {progress.totalHintPenalty > 0 && (
                    <span className="text-xs text-red-400">(-{progress.totalHintPenalty})</span>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="font-mono text-xs uppercase text-zinc-400">Assigned Operatives</div>
            <div className="divide-y divide-zinc-800 rounded border border-zinc-800 bg-obsidian">
              {team.members.map((m) => (
                <div key={m.userId} className="flex items-center justify-between px-4 py-3 text-sm">
                  <div>
                    <div className="font-medium text-zinc-100">{m.name}</div>
                    <div className="font-mono text-xs text-zinc-500">{m.email}</div>
                  </div>
                  <span className="rounded border border-zinc-700 px-2 py-0.5 font-mono text-[11px] uppercase text-zinc-300">
                    {m.role}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <Link
              to="/puzzles"
              className="rounded bg-sky-500 px-5 py-2 font-mono text-sm font-semibold text-obsidian hover:bg-sky-400"
            >
              Proceed to Case Files
            </Link>
            <button
              onClick={handleLeave}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded border border-red-500/40 bg-red-500/10 px-4 py-2 font-mono text-xs text-red-300 hover:bg-red-500/20 disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Leave Team
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <form
            onSubmit={handleCreate}
            className="rounded-lg border border-zinc-800 bg-dossier p-6 space-y-4"
          >
            <div className="flex items-center gap-2 font-mono text-base font-bold text-white">
              <PlusCircle className="h-5 w-5 text-sky-400" />
              Create a New Team
            </div>
            <p className="text-sm text-zinc-400">
              Register a unique squad name and invite up to {(eventState?.maxTeamSize ?? 3) - 1}{' '}
              teammates.
            </p>
            <input
              type="text"
              required
              minLength={3}
              maxLength={40}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="e.g., Nightwatch"
              className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded bg-sky-500 py-2 font-mono text-sm font-semibold text-obsidian hover:bg-sky-400 disabled:opacity-50"
            >
              Create Team
            </button>
          </form>

          <form
            onSubmit={handleJoin}
            className="rounded-lg border border-zinc-800 bg-dossier p-6 space-y-4"
          >
            <div className="flex items-center gap-2 font-mono text-base font-bold text-white">
              <UserPlus className="h-5 w-5 text-emerald-400" />
              Join Existing Team
            </div>
            <p className="text-sm text-zinc-400">
              Enter the 8-character invite code shared by your team leader.
            </p>
            <input
              type="text"
              required
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="e.g., A1B2C3D4"
              className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 font-mono text-sm uppercase tracking-widest text-white placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded border border-emerald-500/50 bg-emerald-500/15 py-2 font-mono text-sm font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
            >
              Join Team
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
