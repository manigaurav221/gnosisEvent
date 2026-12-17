import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  HelpCircle,
  Lock,
  Send,
  Volume2,
  ZoomIn,
  X,
} from 'lucide-react';
import type { PuzzleAssetDTO, PuzzleDetailDTO } from '@raven/shared';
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

export function PuzzleDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [puzzle, setPuzzle] = useState<PuzzleDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState('');
  const [submitNote, setSubmitNote] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    api
      .getPuzzle(slug)
      .then((res) => setPuzzle(res.puzzle))
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load puzzle.'))
      .finally(() => setLoading(false));
  }, [slug]);

  const handleAnswerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!answer.trim()) return;
    // Phase 4 will wire POST /api/puzzles/:id/submit
    setSubmitNote(
      'Answer validation endpoint will be connected in Phase 4 (Answer Validation & Scoring).'
    );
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
          <div className="prose prose-invert max-w-none whitespace-pre-wrap text-zinc-200 leading-relaxed font-sans">
            {puzzle.descriptionMd}
          </div>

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
          <label className="block font-mono text-xs uppercase tracking-widest text-zinc-400">
            Enter Your Solution
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              disabled={puzzle.isSolved}
              placeholder={puzzle.isSolved ? 'Case file already solved' : 'Type your answer...'}
              className="flex-1 rounded border border-zinc-700 bg-obsidian px-4 py-2.5 font-mono text-sm text-white placeholder-zinc-600 focus:border-sky-500 focus:outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={puzzle.isSolved || !answer.trim()}
              className="inline-flex items-center justify-center gap-2 rounded bg-sky-500 px-6 py-2.5 font-mono text-sm font-semibold text-obsidian hover:bg-sky-400 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              Submit
            </button>
          </div>
          {submitNote && (
            <p className="font-mono text-xs text-amber-300">{submitNote}</p>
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
                className="rounded border border-zinc-800 bg-obsidian p-4 flex items-center justify-between gap-4"
              >
                {h.isUnlocked && h.content ? (
                  <p className="text-sm text-zinc-200">{h.content}</p>
                ) : (
                  <>
                    <div className="flex items-center gap-2 font-mono text-xs text-zinc-400">
                      <Lock className="h-3.5 w-3.5" />
                      Hint #{h.sortOrder} {h.costPoints > 0 ? `(-${h.costPoints} pts)` : '(Free)'}
                    </div>
                    <span className="font-mono text-[11px] text-zinc-500">
                      Unlocking available in Phase 4
                    </span>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
