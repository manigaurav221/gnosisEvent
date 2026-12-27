import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  HelpCircle,
  History,
  Lock,
  Send,
  Volume2,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import type { PuzzleAssetDTO, PuzzleDetailDTO, SubmissionDTO } from '@raven/shared';
import { api, ApiError } from '../api/client';

function AssetViewer({ asset }: { asset: PuzzleAssetDTO }) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    api
      .getAssetUrl(asset.id)
      .then((res) => setUrl(res.url))
      .catch(() => setErr('Unable to load protected exhibit.'));
  }, [asset.id]);

  if (err) {
    return (
      <div className="rounded border border-red-500/30 bg-red-500/10 p-3 font-mono text-xs text-red-300">
        {err}
      </div>
    );
  }

  if (!url) {
    return (
      <div className="rounded border border-zinc-800 bg-obsidian p-4 font-mono text-xs text-zinc-500">
        Authorizing exhibit {asset.filename}...
      </div>
    );
  }

  if (asset.type === 'image') {
    return (
      <div className="space-y-2">
        <div className="relative group rounded border border-zinc-800 bg-obsidian overflow-hidden">
          <img src={url} alt={asset.filename} className="max-h-[480px] w-full object-contain" />
          <button
            type="button"
            onClick={() => setZoomed(true)}
            className="absolute right-3 top-3 rounded bg-obsidian/80 border border-zinc-700 p-2 text-zinc-200 hover:text-white"
            title="Inspect full size"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>
        <div className="font-mono text-[11px] text-zinc-500">EXHIBIT: {asset.filename}</div>

        {zoomed && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
            onClick={() => setZoomed(false)}
          >
            <button
              type="button"
              onClick={() => setZoomed(false)}
              className="absolute right-6 top-6 rounded bg-zinc-900 p-2 text-zinc-200"
            >
              <X className="h-5 w-5" />
            </button>
            <img src={url} alt={asset.filename} className="max-h-[90vh] max-w-[95vw] object-contain" />
          </div>
        )}
      </div>
    );
  }

  if (asset.type === 'audio') {
    return (
      <div className="rounded border border-zinc-800 bg-obsidian p-4 space-y-2">
        <div className="flex items-center gap-2 font-mono text-xs text-zinc-400">
          <Volume2 className="h-4 w-4 text-sky-400" />
          AUDIO TRANSMISSION: {asset.filename}
        </div>
        <audio controls src={url} className="w-full" />
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between rounded border border-zinc-800 bg-obsidian p-4">
      <div className="flex items-center gap-3">
        <FileText className="h-5 w-5 text-amber-400" />
        <div>
          <div className="font-mono text-sm text-zinc-100">{asset.filename}</div>
          <div className="font-mono text-[11px] text-zinc-500">
            {(asset.sizeBytes / 1024).toFixed(1)} KB
          </div>
        </div>
      </div>
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 rounded border border-zinc-700 bg-slatecard px-3 py-1.5 font-mono text-xs text-zinc-200 hover:border-zinc-500"
      >
        <Download className="h-3.5 w-3.5" />
        Open / Download
      </a>
    </div>
  );
}

function DescriptionWithImages({ text }: { text: string }) {
  const parts = text.split(/(!\[[^\]]*\]\([^)]+\))/g);
  return (
    <div className="prose prose-invert max-w-none whitespace-pre-wrap text-zinc-200 leading-relaxed font-sans space-y-3">
      {parts.map((part, idx) => {
        const match = part.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
        if (match) {
          return (
            <img
              key={idx}
              src={match[2]}
              alt={match[1] || 'Question exhibit'}
              className="max-h-[420px] rounded border border-zinc-800 bg-obsidian object-contain my-3"
            />
          );
        }
        return <span key={idx}>{part}</span>;
      })}
    </div>
  );
}

export function PuzzleDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [puzzle, setPuzzle] = useState<PuzzleDetailDTO | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [answer, setAnswer] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [breatherSeconds, setBreatherSeconds] = useState<number | null>(null);
  const [unlockingHintId, setUnlockingHintId] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    setFeedback(null);
    setBreatherSeconds(null);
    setAnswer('');
    api
      .getPuzzle(slug)
      .then(async (res) => {
        setPuzzle(res.puzzle);
        const subRes = await api.getPuzzleSubmissions(res.puzzle.id).catch(() => ({
          submissions: [],
        }));
        setSubmissions(subRes.submissions);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load puzzle.'))
      .finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    if (breatherSeconds === null) return;
    if (breatherSeconds <= 0) {
      api
        .getPuzzles()
        .then((res) => {
          if (res.puzzles.length > 0) {
            navigate(`/puzzles/${res.puzzles[0].slug}`, { replace: true });
          } else {
            navigate('/puzzles', { replace: true });
          }
        })
        .catch(() => navigate('/puzzles', { replace: true }));
      return;
    }

    const timer = setTimeout(() => {
      setBreatherSeconds((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [breatherSeconds, navigate]);

  const handleAnswerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!puzzle || !answer.trim() || submitting) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.submitAnswer(puzzle.id, answer);
      if (res.submission) {
        setSubmissions((prev) => [res.submission!, ...prev]);
      }
      if (res.status === 'correct') {
        setFeedback({ type: 'success', message: res.message });
        setPuzzle({ ...puzzle, isSolved: true, solvedAt: new Date().toISOString() });
        setAnswer('');
        setBreatherSeconds(10);
      } else if (res.status === 'already_solved') {
        setFeedback({ type: 'info', message: res.message });
        setPuzzle({ ...puzzle, isSolved: true });
      } else {
        setFeedback({ type: 'error', message: res.message });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof ApiError ? err.message : 'Submission failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlockHint = async (hintId: string, costPoints: number) => {
    if (!puzzle || unlockingHintId) return;
    if (
      costPoints > 0 &&
      !window.confirm(`Unlocking this hint will deduct ${costPoints} points from your team. Continue?`)
    ) {
      return;
    }

    setUnlockingHintId(hintId);
    setFeedback(null);
    try {
      const res = await api.unlockHint(hintId);
      setPuzzle({
        ...puzzle,
        hints: puzzle.hints.map((h) => (h.id === hintId ? res.hint : h)),
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof ApiError ? err.message : 'Failed to unlock hint.',
      });
    } finally {
      setUnlockingHintId(null);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 font-mono text-sm text-zinc-400">
        Loading case file...
      </div>
    );
  }

  if (error || !puzzle) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 space-y-4">
        <Link
          to="/puzzles"
          className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Case Files
        </Link>
        <div className="rounded border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          {error ?? 'Case file not found.'}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-8">
      <Link
        to="/puzzles"
        className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-zinc-400 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Case Files
      </Link>

      {/* Dossier Header */}
      <div className="rounded-lg border border-zinc-800 bg-dossier p-6 sm:p-8 space-y-6">
        <div className="border-b border-dashed border-zinc-700 pb-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-zinc-400">
              {puzzle.caseCode}
            </span>
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-sky-300">
                {puzzle.points} PTS
              </span>
              {puzzle.isSolved ? (
                <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" /> SOLVED
                </span>
              ) : (
                <span className="rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-amber-300">
                  STATUS: UNSOLVED
                </span>
              )}
            </div>
          </div>

          <h1 className="font-mono text-2xl sm:text-3xl font-bold uppercase tracking-wide text-white">
            {puzzle.title}
          </h1>
        </div>

        {/* Description & Instructions */}
        <div className="space-y-4">
          <DescriptionWithImages text={puzzle.descriptionMd} />

          {puzzle.instructionsMd && (
            <div className="rounded border border-zinc-800 bg-obsidian/70 px-4 py-3 font-mono text-xs text-zinc-400">
              <span className="text-zinc-200 font-semibold">INSTRUCTIONS: </span>
              {puzzle.instructionsMd}
            </div>
          )}
        </div>

        {/* Protected Media Exhibits */}
        {puzzle.assets.length > 0 && (
          <div className="space-y-4 pt-2">
            <div className="font-mono text-xs uppercase tracking-widest text-zinc-400">
              Recovered Exhibits
            </div>
            <div className="space-y-4">
              {puzzle.assets.map((asset) => (
                <AssetViewer key={asset.id} asset={asset} />
              ))}
            </div>
          </div>
        )}

        {/* Single Unique Answer Textbox */}
        <form onSubmit={handleAnswerSubmit} className="border-t border-zinc-800 pt-6 space-y-3">
          <div className="flex items-center justify-between">
            <label className="block font-mono text-xs uppercase tracking-widest text-zinc-400">
              Enter Your Solution
            </label>
            {puzzle.maxAttempts !== null && (
              <span className="font-mono text-[11px] text-zinc-500">
                Attempts: {submissions.length} / {puzzle.maxAttempts}
              </span>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              disabled={puzzle.isSolved || submitting}
              placeholder={puzzle.isSolved ? 'Case file already solved' : 'Type your answer...'}
              className="flex-1 rounded border border-zinc-700 bg-obsidian px-4 py-2.5 font-mono text-sm text-white placeholder-zinc-600 focus:border-sky-500 focus:outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={puzzle.isSolved || submitting || !answer.trim()}
              className="inline-flex items-center justify-center gap-2 rounded bg-sky-500 px-6 py-2.5 font-mono text-sm font-semibold text-obsidian hover:bg-sky-400 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {submitting ? 'Checking...' : 'Submit'}
            </button>
          </div>
          {breatherSeconds !== null && (
            <div className="rounded-lg border border-emerald-500/50 bg-emerald-500/15 p-4 text-center space-y-1">
              <div className="font-mono text-sm font-bold text-emerald-300">
                ANSWER CORRECT!
              </div>
              <div className="font-mono text-xs text-emerald-200">
                Advancing to the next case file in{' '}
                <span className="font-bold text-white">{breatherSeconds}s</span>...
              </div>
            </div>
          )}

          {feedback && breatherSeconds === null && (
            <div
              className={`rounded border px-3.5 py-2.5 font-mono text-xs ${
                feedback.type === 'success'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : feedback.type === 'info'
                    ? 'border-sky-500/40 bg-sky-500/10 text-sky-300'
                    : 'border-red-500/40 bg-red-500/10 text-red-300'
              }`}
            >
              {feedback.message}
            </div>
          )}
        </form>
      </div>

      {/* Hints Section */}
      {puzzle.hints.length > 0 && (
        <div className="rounded-lg border border-zinc-800 bg-dossier p-6 space-y-4">
          <div className="flex items-center gap-2 font-mono text-sm font-bold uppercase tracking-wider text-amber-400">
            <HelpCircle className="h-4 w-4" />
            Available Hints
          </div>
          <div className="space-y-3">
            {puzzle.hints.map((h) => (
              <div
                key={h.id}
                className="rounded border border-zinc-800 bg-obsidian p-4 flex flex-wrap items-center justify-between gap-4"
              >
                {h.isUnlocked && h.content ? (
                  <p className="text-sm text-zinc-200">{h.content}</p>
                ) : (
                  <>
                    <div className="flex items-center gap-2 font-mono text-xs text-zinc-400">
                      <Lock className="h-3.5 w-3.5" />
                      Hint #{h.sortOrder}{' '}
                      {h.costPoints > 0 ? `(-${h.costPoints} pts)` : '(Free)'}
                    </div>
                    <button
                      type="button"
                      disabled={unlockingHintId === h.id}
                      onClick={() => handleUnlockHint(h.id, h.costPoints)}
                      className="rounded border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 font-mono text-xs text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
                    >
                      {unlockingHintId === h.id ? 'Unlocking...' : 'Unlock Hint'}
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Team Submission History */}
      {submissions.length > 0 && (
        <div className="rounded-lg border border-zinc-800 bg-dossier p-6 space-y-4">
          <div className="flex items-center gap-2 font-mono text-sm font-bold uppercase tracking-wider text-zinc-200">
            <History className="h-4 w-4 text-sky-400" />
            Team Submission History
          </div>
          <div className="divide-y divide-zinc-800 rounded border border-zinc-800 bg-obsidian">
            {submissions.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  {s.isCorrect ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-red-400" />
                  )}
                  <span className="font-mono text-zinc-200 truncate">{s.submittedText}</span>
                </div>
                <div className="shrink-0 font-mono text-zinc-500">
                  {s.submittedBy} ·{' '}
                  {new Date(s.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
