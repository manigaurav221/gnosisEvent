import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock, FileText, Lock } from 'lucide-react';
import type { PuzzleSummaryDTO } from '@raven/shared';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../components/StateViews';
import { formatISTDate } from '../utils/formatters';

export function PuzzlesPage() {
  const { user, team, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [puzzles, setPuzzles] = useState<PuzzleSummaryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }

    api
      .getPuzzles()
      .then((res) => {
        if (user.role !== 'admin' && res.puzzles.length === 1) {
          navigate(`/puzzles/${res.puzzles[0].slug}`, { replace: true });
          return;
        }
        setPuzzles(res.puzzles);
      })
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : 'Failed to load case files.')
      )
      .finally(() => setLoading(false));
  }, [user, authLoading, navigate]);

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 space-y-6">
        <div className="font-mono text-xs uppercase tracking-widest text-zinc-500">
          Decrypting archive index...
        </div>
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
        <h1 className="font-mono text-xl font-bold text-white">Clearance Required</h1>
        <p className="text-sm text-zinc-400">Sign in with your college email to view case files.</p>
        <Link
          to="/login"
          className="inline-block rounded bg-sky-500 px-5 py-2 font-mono text-sm font-semibold text-obsidian"
        >
          Sign In
        </Link>
      </div>
    );
  }

  if (!team && user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
        <h1 className="font-mono text-xl font-bold text-white">No Squad Assigned</h1>
        <p className="text-sm text-zinc-400">
          Create or join a team before opening active puzzle case files.
        </p>
        <Link
          to="/team"
          className="inline-block rounded bg-sky-500 px-5 py-2 font-mono text-sm font-semibold text-obsidian"
        >
          Go to Team Management
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <div className="font-mono text-xs uppercase tracking-widest text-sky-400">
            Recovered Communications Archive
          </div>
          <h1 className="font-mono text-2xl sm:text-3xl font-bold text-white">Case Files</h1>
        </div>
        {team && (
          <div className="font-mono text-xs text-zinc-400">
            SQUAD: <span className="text-zinc-100 font-semibold">{team.name}</span>
          </div>
        )}
      </div>

      {error && <ErrorBanner message={error} />}

      {puzzles.length === 0 ? (
        <div className="space-y-4">
          <EmptyState
            title={user.role === 'admin' ? 'No Case Files Released' : 'All Active Case Files Solved'}
            description={
              user.role === 'admin'
                ? 'No puzzles are available yet. Create or publish puzzles in the Admin Console.'
                : 'Your squad has solved every currently released question. Check the live leaderboard for your ranking.'
            }
          />
          {user.role !== 'admin' && (
            <div className="text-center">
              <Link
                to="/leaderboard"
                className="inline-block rounded bg-sky-500 px-5 py-2 font-mono text-sm font-semibold text-obsidian hover:bg-sky-400"
              >
                View Live Leaderboard
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {puzzles.map((p) => {
            const cardContent = (
              <div
                className={`h-full rounded-lg border p-5 flex flex-col justify-between gap-4 transition-colors ${
                  p.isSolved
                    ? 'border-emerald-500/40 bg-dossier hover:border-emerald-400/60'
                    : p.isLocked
                      ? 'border-zinc-800/80 bg-obsidian/60 opacity-75'
                      : 'border-zinc-800 bg-dossier hover:border-sky-500/50'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] uppercase tracking-wider">
                    <span className="text-zinc-500">{p.caseCode}</span>
                    <span className="rounded bg-slatecard px-2 py-0.5 text-sky-300">
                      {p.points} PTS
                    </span>
                  </div>
                  <h2 className="font-mono text-lg font-bold text-white">{p.title}</h2>
                </div>

                <div className="flex items-center justify-between border-t border-zinc-800/80 pt-3 font-mono text-xs">
                  {p.isSolved ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" />
                      SOLVED
                    </span>
                  ) : !p.isReleased ? (
                    <span className="inline-flex items-center gap-1.5 text-amber-400">
                      <Clock className="h-4 w-4" />
                      UPCOMING
                    </span>
                  ) : p.isLocked ? (
                    <span className="inline-flex items-center gap-1.5 text-zinc-500">
                      <Lock className="h-4 w-4" />
                      LOCKED
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-sky-400">
                      <FileText className="h-4 w-4" />
                      UNSOLVED
                    </span>
                  )}

                  {!p.isReleased && p.releaseAt && (
                    <span className="text-[11px] text-zinc-500">
                      {formatISTDate(p.releaseAt)} IST
                    </span>
                  )}
                </div>
              </div>
            );

            return p.isLocked ? (
              <div key={p.id} className="cursor-not-allowed">
                {cardContent}
              </div>
            ) : (
              <Link key={p.id} to={`/puzzles/${p.slug}`} className="block">
                {cardContent}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
