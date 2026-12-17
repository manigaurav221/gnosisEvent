import { useState } from 'react';
import { Radio, RefreshCw, Search, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLeaderboardStream } from '../hooks/useLeaderboardStream';

export function LeaderboardPage() {
  const { team } = useAuth();
  const { rankings, updatedAt, loading, liveMode, refresh } = useLeaderboardStream();
  const [query, setQuery] = useState('');

  const filtered = rankings.filter((r) =>
    r.teamName.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <div className="font-mono text-xs uppercase tracking-widest text-sky-400">
            Official Standings
          </div>
          <h1 className="flex items-center gap-2.5 font-mono text-2xl sm:text-3xl font-bold text-white">
            <Trophy className="h-6 w-6 text-amber-400" />
            Live Leaderboard
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[11px] uppercase ${
              liveMode === 'sse'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
            }`}
          >
            <Radio className="h-3 w-3" />
            {liveMode === 'sse' ? 'Live SSE' : 'Polling (30s)'}
          </span>
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1.5 rounded border border-zinc-700 bg-dossier px-3 py-1 font-mono text-xs text-zinc-300 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by team name..."
            className="w-full rounded border border-zinc-800 bg-dossier pl-9 pr-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-sky-500 focus:outline-none"
          />
        </div>
        {updatedAt && (
          <div className="font-mono text-xs text-zinc-500">
            Updated:{' '}
            {new Date(updatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
          </div>
        )}
      </div>

      {loading ? (
        <div className="rounded-lg border border-zinc-800 bg-dossier p-8 text-center font-mono text-sm text-zinc-400">
          Calculating standings...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-zinc-800 bg-dossier p-8 text-center font-mono text-sm text-zinc-400">
          No teams found on the leaderboard yet.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-zinc-800 bg-dossier">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-800 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3 text-right">Solves</th>
                <th className="px-4 py-3 text-right">Hint Penalty</th>
                <th className="px-4 py-3 text-right">Score</th>
                <th className="px-4 py-3 text-right hidden sm:table-cell">Last Solve (IST)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80 text-sm">
              {filtered.map((row) => {
                const isMyTeam = team?.id === row.teamId;
                return (
                  <tr
                    key={row.teamId}
                    className={
                      isMyTeam ? 'bg-sky-500/10 text-white' : 'hover:bg-slatecard/60 text-zinc-200'
                    }
                  >
                    <td className="px-4 py-3 font-mono font-bold">
                      <span
                        className={
                          row.rank === 1
                            ? 'text-amber-400'
                            : row.rank === 2
                              ? 'text-zinc-300'
                              : row.rank === 3
                                ? 'text-amber-600'
                                : 'text-zinc-400'
                        }
                      >
                        #{row.rank}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold">
                      {row.teamName}
                      {isMyTeam && (
                        <span className="ml-2 rounded border border-sky-500/40 bg-sky-500/15 px-1.5 py-0.5 text-[10px] uppercase text-sky-300">
                          You
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">{row.solveCount}</td>
                    <td className="px-4 py-3 text-right font-mono text-zinc-400">
                      {row.hintPenalty > 0 ? `-${row.hintPenalty}` : '0'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-sky-300">
                      {row.score}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-zinc-500 hidden sm:table-cell">
                      {row.lastSolveAt
                        ? new Date(row.lastSolveAt).toLocaleString('en-IN', {
                            timeZone: 'Asia/Kolkata',
                          })
                        : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
