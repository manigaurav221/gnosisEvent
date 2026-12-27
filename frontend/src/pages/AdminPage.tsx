import { useEffect, useState } from 'react';
import { AlertTriangle, Bell, FilePlus, Shield, Users, ClipboardList } from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';

type Tab = 'puzzles' | 'teams' | 'submissions' | 'announcements' | 'audit';

export function AdminPage() {
  const { user, eventState, refreshAuth } = useAuth();
  const [tab, setTab] = useState<Tab>('puzzles');
  const [puzzles, setPuzzles] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [suspiciousTeams, setSuspiciousTeams] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // New puzzle form
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [caseCode, setCaseCode] = useState('CASE-003');
  const [points, setPoints] = useState(100);
  const [descriptionMd, setDescriptionMd] = useState('');
  const [answer, setAnswer] = useState('');
  const [status, setStatus] = useState<'draft' | 'published' | 'scheduled'>('published');
  const [imageFile, setImageFile] = useState<File | null>(null);

  // Score adjust form
  const [adjTeamId, setAdjTeamId] = useState('');
  const [adjDelta, setAdjDelta] = useState(0);
  const [adjReason, setAdjReason] = useState('');

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');

  const loadData = async () => {
    try {
      const [pRes, tRes, sRes, aRes] = await Promise.all([
        api.adminGetPuzzles(),
        api.adminGetTeams(),
        api.adminGetSubmissions(),
        api.adminGetAuditLogs(),
      ]);
      setPuzzles(pRes.puzzles);
      setTeams(tRes.teams);
      setSubmissions(sRes.submissions);
      setSuspiciousTeams(sRes.suspiciousTeams);
      setAuditLogs(aRes.logs);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Failed to load admin data.');
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      loadData();
    }
  }, [user]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-2">
        <h1 className="font-mono text-xl font-bold text-red-400">Access Denied</h1>
        <p className="text-sm text-zinc-400">Organiser privileges are required to view this page.</p>
      </div>
    );
  }

  const readFileAsBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });

  const handleCreatePuzzle = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      const created = await api.adminCreatePuzzle({
        slug,
        title,
        caseCode,
        points,
        descriptionMd,
        status,
        acceptedAnswers: answer.split(',').map((a) => a.trim()).filter(Boolean),
      });
      if (imageFile && created.puzzle?.id) {
        const dataBase64 = await readFileAsBase64(imageFile);
        await api.adminUploadAsset(created.puzzle.id, {
          filename: imageFile.name,
          mimeType: imageFile.type || 'application/octet-stream',
          dataBase64,
        });
      }
      setMsg(`Puzzle "${title}" created.`);
      setSlug('');
      setTitle('');
      setDescriptionMd('');
      setAnswer('');
      setImageFile(null);
      loadData();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Failed to create puzzle.');
    }
  };

  const handleUploadAssetToPuzzle = async (puzzleId: string, file: File | null) => {
    if (!file) return;
    setErr(null);
    setMsg(null);
    try {
      const dataBase64 = await readFileAsBase64(file);
      await api.adminUploadAsset(puzzleId, {
        filename: file.name,
        mimeType: file.type || 'application/octet-stream',
        dataBase64,
      });
      setMsg(`Uploaded "${file.name}" to puzzle.`);
      loadData();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Failed to upload asset.');
    }
  };

  const handleStatusChange = async (puzzleId: string, newStatus: string) => {
    try {
      await api.adminUpdatePuzzle(puzzleId, { status: newStatus });
      setMsg('Puzzle status updated.');
      loadData();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Failed to update puzzle.');
    }
  };

  const handleAdjustScore = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      await api.adminAdjustScore(adjTeamId, adjDelta, adjReason);
      setMsg('Score adjustment logged.');
      setAdjDelta(0);
      setAdjReason('');
      loadData();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Failed to adjust score.');
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      await api.adminCreateAnnouncement({
        title: annTitle,
        bodyMd: annBody,
        category: 'info',
        isPinned: false,
      });
      setMsg('Announcement published.');
      setAnnTitle('');
      setAnnBody('');
      loadData();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Failed to publish announcement.');
    }
  };

  const handleEventStatus = async (newStatus: 'upcoming' | 'live' | 'concluded') => {
    try {
      await api.adminUpdateEvent({ event_status: newStatus });
      await refreshAuth();
      setMsg(`Event status set to ${newStatus}.`);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Failed to update event status.');
    }
  };

  const tabBtn = (id: Tab, label: string, Icon: any) => (
    <button
      onClick={() => setTab(id)}
      className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-mono text-xs uppercase ${
        tab === id
          ? 'bg-sky-500 text-obsidian font-bold'
          : 'border border-zinc-800 bg-dossier text-zinc-400 hover:text-white'
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </button>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <div className="font-mono text-xs uppercase tracking-widest text-amber-400">
            Organiser Console
          </div>
          <h1 className="flex items-center gap-2 font-mono text-2xl font-bold text-white">
            <Shield className="h-6 w-6 text-amber-400" />
            Admin Dashboard
          </h1>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs">
          <span className="text-zinc-400">EVENT:</span>
          {(['upcoming', 'live', 'concluded'] as const).map((s) => (
            <button
              key={s}
              onClick={() => handleEventStatus(s)}
              className={`rounded px-2.5 py-1 uppercase ${
                eventState?.status === s
                  ? 'bg-emerald-500 text-obsidian font-bold'
                  : 'border border-zinc-700 bg-dossier text-zinc-400 hover:text-white'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div className="rounded border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm text-red-300">
          {err}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {tabBtn('puzzles', 'Puzzles', FilePlus)}
        {tabBtn('teams', 'Teams & Scores', Users)}
        {tabBtn('submissions', 'Submissions', AlertTriangle)}
        {tabBtn('announcements', 'Announcements', Bell)}
        {tabBtn('audit', 'Audit Logs', ClipboardList)}
      </div>

      {tab === 'puzzles' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleCreatePuzzle}
            className="rounded-lg border border-zinc-800 bg-dossier p-5 space-y-4"
          >
            <div>
              <h2 className="font-mono text-sm font-bold uppercase text-white">Create Puzzle</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Add a new question to the quiz. Answer keys are stored privately and never sent to participants.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[11px] uppercase text-zinc-300 mb-1">
                  URL Slug
                </label>
                <input
                  required
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="e.g. demo-q6-ocean"
                  className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 text-xs text-white"
                />
                <p className="text-[11px] text-zinc-500 mt-1">
                  Unique URL identifier (/puzzles/slug). Lowercase letters, numbers, hyphens.
                </p>
              </div>
              <div>
                <label className="block font-mono text-[11px] uppercase text-zinc-300 mb-1">
                  Case Code
                </label>
                <input
                  required
                  value={caseCode}
                  onChange={(e) => setCaseCode(e.target.value)}
                  placeholder="e.g. CASE-06"
                  className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 text-xs text-white"
                />
                <p className="text-[11px] text-zinc-500 mt-1">
                  Short dossier label shown on the puzzle card and header.
                </p>
              </div>
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-zinc-300 mb-1">
                Puzzle Title
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Question 6: Deepest Ocean"
                className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 text-xs text-white"
              />
              <p className="text-[11px] text-zinc-500 mt-1">
                Display name shown to teams once the puzzle is published.
              </p>
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-zinc-300 mb-1">
                Question Prompt (Markdown)
              </label>
              <textarea
                required
                rows={4}
                value={descriptionMd}
                onChange={(e) => setDescriptionMd(e.target.value)}
                placeholder="Write the quiz question, clues, or cipher text here..."
                className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 text-xs text-white"
              />
              <p className="text-[11px] text-zinc-500 mt-1">
                Main puzzle body shown on the case file page. Supports basic Markdown.
              </p>
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-zinc-300 mb-1">
                Accepted Answers
              </label>
              <input
                required
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="e.g. pacific, pacific ocean"
                className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 text-xs text-white"
              />
              <p className="text-[11px] text-zinc-500 mt-1">
                Comma-separated valid answers. Matching is case-insensitive and ignores extra spaces.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[11px] uppercase text-zinc-300 mb-1">
                  Points
                </label>
                <input
                  type="number"
                  value={points}
                  onChange={(e) => setPoints(Number(e.target.value))}
                  className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 text-xs text-white"
                />
                <p className="text-[11px] text-zinc-500 mt-1">
                  Score awarded to a team on its first correct solve.
                </p>
              </div>
              <div>
                <label className="block font-mono text-[11px] uppercase text-zinc-300 mb-1">
                  Visibility Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 text-xs text-white"
                >
                  <option value="draft">Draft (hidden from players)</option>
                  <option value="published">Published (live immediately)</option>
                  <option value="scheduled">Scheduled (locked teaser)</option>
                </select>
                <p className="text-[11px] text-zinc-500 mt-1">
                  Set to Published so participants can open and solve it right away.
                </p>
              </div>
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-zinc-300 mb-1">
                Question Image / Exhibit (Optional)
              </label>
              <input
                type="file"
                accept="image/*,application/pdf,audio/*"
                onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 text-xs text-zinc-300 file:mr-3 file:rounded file:border-0 file:bg-zinc-800 file:px-2.5 file:py-1 file:font-mono file:text-xs file:text-sky-300"
              />
              <p className="text-[11px] text-zinc-500 mt-1">
                Attach an image (PNG, JPG, WebP), PDF, or audio file to display inside the question.
              </p>
            </div>

            <button
              type="submit"
              className="w-full rounded bg-sky-500 py-2 font-mono text-xs font-bold text-obsidian hover:bg-sky-400"
            >
              Create Puzzle
            </button>
          </form>

          <div className="space-y-3">
            <h2 className="font-mono text-sm font-bold uppercase text-white">
              Existing Puzzles ({puzzles.length})
            </h2>
            <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
              {puzzles.map((p) => (
                <div
                  key={p.id}
                  className="rounded border border-zinc-800 bg-dossier p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="font-mono text-sm font-bold text-white">{p.title}</div>
                      <div className="font-mono text-xs text-zinc-500">
                        {p.caseCode} · {p.points} pts · {p.slug}
                      </div>
                    </div>
                    <select
                      value={p.status}
                      onChange={(e) => handleStatusChange(p.id, e.target.value)}
                      className="rounded border border-zinc-700 bg-obsidian px-2 py-1 font-mono text-xs text-zinc-200"
                    >
                      <option value="draft">draft</option>
                      <option value="scheduled">scheduled</option>
                      <option value="published">published</option>
                      <option value="archived">archived</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-2">
                    <div className="flex flex-wrap gap-1.5">
                      {(p.assets ?? []).map((a: any) => (
                        <span
                          key={a.id}
                          className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-obsidian px-2 py-0.5 font-mono text-[10px] text-zinc-300"
                        >
                          {a.filename}
                          <button
                            type="button"
                            onClick={() => api.adminDeleteAsset(a.id).then(loadData)}
                            className="text-red-400 hover:text-red-300 ml-1"
                            title="Remove exhibit"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                    <label className="cursor-pointer rounded border border-zinc-700 bg-obsidian px-2.5 py-1 font-mono text-[10px] text-sky-300 hover:border-sky-500/50">
                      + Attach Image/File
                      <input
                        type="file"
                        accept="image/*,application/pdf,audio/*"
                        className="hidden"
                        onChange={(e) =>
                          handleUploadAssetToPuzzle(p.id, e.target.files?.[0] ?? null)
                        }
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'teams' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleAdjustScore}
            className="rounded-lg border border-zinc-800 bg-dossier p-5 space-y-4 h-fit"
          >
            <div>
              <h2 className="font-mono text-sm font-bold uppercase text-white">Adjust Team Score</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Award bonus points or apply penalties. Every change is recorded in the Audit Logs.
              </p>
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase text-zinc-300 mb-1">
                Target Team
              </label>
              <select
                required
                value={adjTeamId}
                onChange={(e) => setAdjTeamId(e.target.value)}
                className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 text-xs text-white"
              >
                <option value="">Select team...</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase text-zinc-300 mb-1">
                Points Delta
              </label>
              <input
                type="number"
                required
                value={adjDelta}
                onChange={(e) => setAdjDelta(Number(e.target.value))}
                placeholder="e.g. 50 or -20"
                className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 text-xs text-white"
              />
              <p className="text-[11px] text-zinc-500 mt-1">
                Positive adds points; negative deducts points.
              </p>
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase text-zinc-300 mb-1">
                Reason
              </label>
              <input
                required
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="e.g. Bonus for fastest solve / Rule penalty"
                className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase text-zinc-300 mb-1">
                Question Image / Exhibit (Optional)
              </label>
              <input
                type="file"
                accept="image/*,application/pdf,audio/*"
                onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 text-xs text-zinc-300 file:mr-3 file:rounded file:border-0 file:bg-zinc-800 file:px-2.5 file:py-1 file:font-mono file:text-xs file:text-sky-300"
              />
              <p className="text-[11px] text-zinc-500 mt-1">
                Attach an image (PNG, JPG, WebP), PDF, or audio file to display inside the question.
              </p>
            </div>

            <button
              type="submit"
              className="w-full rounded bg-amber-500 py-2 font-mono text-xs font-bold text-obsidian hover:bg-amber-400"
            >
              Apply Score Adjustment
            </button>
          </form>

          <div className="lg:col-span-2 space-y-2">
            {teams.map((t) => (
              <div
                key={t.id}
                className="rounded border border-zinc-800 bg-dossier p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="font-mono text-sm font-bold text-white">{t.name}</div>
                  <div className="font-mono text-xs text-zinc-400">
                    Members: {t.members.map((m: any) => m.name).join(', ')}
                  </div>
                </div>
                <button
                  onClick={() =>
                    api
                      .adminSetTeamStatus(t.id, t.status === 'active' ? 'disqualified' : 'active')
                      .then(loadData)
                  }
                  className={`rounded border px-3 py-1 font-mono text-xs uppercase ${
                    t.status === 'active'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-red-500/40 bg-red-500/10 text-red-300'
                  }`}
                >
                  {t.status}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'submissions' && (
        <div className="space-y-4">
          {suspiciousTeams.length > 0 && (
            <div className="rounded border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200 font-mono">
              Suspicious Burst Activity (10+ guesses in 10m):{' '}
              {suspiciousTeams.map((s) => `${s.teamName} (${s.failedCount})`).join(', ')}
            </div>
          )}
          <div className="overflow-x-auto rounded border border-zinc-800 bg-dossier">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 font-mono text-zinc-400 uppercase">
                  <th className="px-3 py-2">Team</th>
                  <th className="px-3 py-2">Puzzle</th>
                  <th className="px-3 py-2">Answer</th>
                  <th className="px-3 py-2">Result</th>
                  <th className="px-3 py-2">Time (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {submissions.map((s) => (
                  <tr key={s.id}>
                    <td className="px-3 py-2 font-mono text-zinc-200">{s.teamName}</td>
                    <td className="px-3 py-2 text-zinc-300">{s.puzzleTitle}</td>
                    <td className="px-3 py-2 font-mono text-zinc-300">{s.submittedText}</td>
                    <td className="px-3 py-2 font-mono">
                      {s.isCorrect ? (
                        <span className="text-emerald-400">CORRECT</span>
                      ) : (
                        <span className="text-red-400">INCORRECT</span>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono text-zinc-500">
                      {new Date(s.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'announcements' && (
        <form
          onSubmit={handleCreateAnnouncement}
          className="max-w-xl rounded-lg border border-zinc-800 bg-dossier p-6 space-y-4"
        >
          <div>
            <h2 className="font-mono text-sm font-bold uppercase text-white">
              Publish Announcement
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Broadcast updates, new quiz releases, or rule clarifications to the Dashboard.
            </p>
          </div>
          <div>
            <label className="block font-mono text-[11px] uppercase text-zinc-300 mb-1">
              Announcement Title
            </label>
            <input
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="e.g. Round 2 Case Files Released"
              className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] uppercase text-zinc-300 mb-1">
              Message Body
            </label>
            <textarea
              required
              rows={4}
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              placeholder="Write the full announcement message for participants..."
              className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            className="rounded bg-sky-500 px-5 py-2 font-mono text-xs font-bold text-obsidian hover:bg-sky-400"
          >
            Publish Dispatch
          </button>
        </form>
      )}

      {tab === 'audit' && (
        <div className="divide-y divide-zinc-800 rounded border border-zinc-800 bg-dossier">
          {auditLogs.map((l) => (
            <div key={l.id} className="px-4 py-3 text-xs flex flex-wrap justify-between gap-2">
              <div>
                <span className="font-mono font-bold text-amber-300">{l.action}</span>{' '}
                <span className="text-zinc-400">
                  by {l.adminEmail} on {l.targetType}:{l.targetId}
                </span>
                <div className="font-mono text-[11px] text-zinc-500 mt-0.5">
                  {JSON.stringify(l.metadataJson)}
                </div>
              </div>
              <div className="font-mono text-zinc-500">
                {new Date(l.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
