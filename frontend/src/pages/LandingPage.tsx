import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bell, Calendar, Clock, Feather, HelpCircle, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

function formatCountdown(targetIso: string | null): string | null {
  if (!targetIso) return null;
  const diff = new Date(targetIso).getTime() - Date.now();
  if (diff <= 0) return null;
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);
  const secs = Math.floor((diff / 1000) % 60);
  return `${days}d ${hours}h ${mins}m ${secs}s`;
}

export function LandingPage() {
  const { user, team, eventState } = useAuth();
  const [countdown, setCountdown] = useState<string | null>(null);
  const [announcements, setAnnouncements] = useState<
    Array<{
      id: string;
      title: string;
      bodyMd: string;
      category: string;
      isPinned: boolean;
      createdAt: string;
    }>
  >([]);

  useEffect(() => {
    api
      .getAnnouncements()
      .then((res) => setAnnouncements(res.announcements))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!eventState) return;
    const target = eventState.status === 'upcoming' ? eventState.startAt : eventState.endAt;
    setCountdown(formatCountdown(target));
    const timer = setInterval(() => {
      setCountdown(formatCountdown(target));
    }, 1000);
    return () => clearInterval(timer);
  }, [eventState]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 space-y-12">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-lg border border-zinc-800 bg-dossier p-8 sm:p-12">
        <div className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 rounded border border-sky-500/30 bg-sky-500/10 px-3 py-1 font-mono text-xs uppercase tracking-widest text-sky-300">
            <Feather className="h-3.5 w-3.5" />
            Recovered Communications &amp; Cryptic Archive
          </div>

          <h1 className="font-mono text-3xl sm:text-5xl font-bold tracking-tight text-white">
            PROJECT R.A.V.E.N
          </h1>

          <p className="text-base sm:text-lg text-zinc-300 leading-relaxed">
            A month-long cryptic and research puzzle hunt hosted by the College Quiz Club. Form a
            squad of up to {eventState?.maxTeamSize ?? 3} operatives, decode intercepted files, and
            climb the live archive leaderboard.
          </p>

          {countdown && eventState && (
            <div className="inline-flex items-center gap-3 rounded border border-zinc-700 bg-obsidian/80 px-4 py-2.5 font-mono text-sm">
              <Clock className="h-4 w-4 text-amber-400" />
              <span className="text-zinc-400">
                {eventState.status === 'upcoming' ? 'ARCHIVE OPENS IN:' : 'EVENT CLOSES IN:'}
              </span>
              <span className="font-bold text-amber-300">{countdown}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            {!user ? (
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded bg-sky-500 px-5 py-2.5 font-mono text-sm font-semibold text-obsidian hover:bg-sky-400"
              >
                Verify College Email <ArrowRight className="h-4 w-4" />
              </Link>
            ) : !team ? (
              <Link
                to="/team"
                className="inline-flex items-center gap-2 rounded bg-sky-500 px-5 py-2.5 font-mono text-sm font-semibold text-obsidian hover:bg-sky-400"
              >
                Create or Join Team <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <Link
                to="/puzzles"
                className="inline-flex items-center gap-2 rounded bg-sky-500 px-5 py-2.5 font-mono text-sm font-semibold text-obsidian hover:bg-sky-400"
              >
                Open Case Files <ArrowRight className="h-4 w-4" />
              </Link>
            )}
            <a
              href="#rules"
              className="inline-flex items-center gap-2 rounded border border-zinc-700 bg-slatecard px-5 py-2.5 font-mono text-sm text-zinc-200 hover:border-zinc-500"
            >
              Read Briefing &amp; Rules
            </a>
          </div>
        </div>
      </section>

      {/* Announcements */}
      {announcements.length > 0 && (
        <section className="space-y-4">
          <h2 className="flex items-center gap-2 font-mono text-lg font-bold uppercase tracking-wider text-zinc-100">
            <Bell className="h-5 w-5 text-sky-400" />
            Dispatches &amp; Announcements
          </h2>
          <div className="grid gap-3">
            {announcements.map((a) => (
              <div
                key={a.id}
                className="rounded border border-zinc-800 bg-dossier p-4 flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-white">{a.title}</span>
                  <span className="font-mono text-[11px] uppercase text-zinc-500">
                    {new Date(a.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
                  </span>
                </div>
                <p className="text-sm text-zinc-300 whitespace-pre-line">{a.bodyMd}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Rules, Schedule, FAQs */}
      <section id="rules" className="grid gap-6 md:grid-cols-3">
        <div className="rounded-lg border border-zinc-800 bg-dossier p-6 space-y-3">
          <div className="flex items-center gap-2 font-mono text-sm font-bold uppercase tracking-wider text-sky-400">
            <ShieldCheck className="h-4 w-4" />
            Competition Rules
          </div>
          <ul className="space-y-2 text-sm text-zinc-300 list-disc pl-4">
            <li>Teams may have up to {eventState?.maxTeamSize ?? 3} verified college members.</li>
            <li>Each puzzle has a single answer field; answers are validated server-side.</li>
            <li>Do not share answers between teams or attempt brute-force automation.</li>
            <li>Ties on the leaderboard are broken by earliest solve timestamp.</li>
          </ul>
        </div>

        <div className="rounded-lg border border-zinc-800 bg-dossier p-6 space-y-3">
          <div className="flex items-center gap-2 font-mono text-sm font-bold uppercase tracking-wider text-amber-400">
            <Calendar className="h-4 w-4" />
            Event Schedule
          </div>
          <ul className="space-y-2 text-sm text-zinc-300">
            <li>
              <span className="font-mono text-xs text-zinc-500 block">STATUS</span>
              <span className="uppercase font-mono text-zinc-100">
                {eventState?.status ?? 'upcoming'}
              </span>
            </li>
            {eventState?.startAt && (
              <li>
                <span className="font-mono text-xs text-zinc-500 block">LAUNCH (IST)</span>
                <span>
                  {new Date(eventState.startAt).toLocaleString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                  })}
                </span>
              </li>
            )}
            {eventState?.endAt && (
              <li>
                <span className="font-mono text-xs text-zinc-500 block">CONCLUDES (IST)</span>
                <span>
                  {new Date(eventState.endAt).toLocaleString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                  })}
                </span>
              </li>
            )}
          </ul>
        </div>

        <div className="rounded-lg border border-zinc-800 bg-dossier p-6 space-y-3">
          <div className="flex items-center gap-2 font-mono text-sm font-bold uppercase tracking-wider text-emerald-400">
            <HelpCircle className="h-4 w-4" />
            Quick FAQ
          </div>
          <div className="space-y-3 text-sm text-zinc-300">
            <div>
              <p className="font-semibold text-zinc-100">What formats are puzzles in?</p>
              <p className="text-zinc-400">
                Text riddles, encoded images, PDFs, and audio transmissions.
              </p>
            </div>
            <div>
              <p className="font-semibold text-zinc-100">How do hints work?</p>
              <p className="text-zinc-400">
                Selected puzzles offer optional hints. Unlocking a hint may deduct points as
                specified on the case file.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
