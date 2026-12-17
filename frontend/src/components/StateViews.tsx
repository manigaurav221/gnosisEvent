import { AlertCircle, FolderOpen } from 'lucide-react';

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-20 rounded-lg border border-zinc-800/80 bg-dossier/70" />
      ))}
    </div>
  );
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-dossier p-10 text-center space-y-2">
      <FolderOpen className="mx-auto h-8 w-8 text-zinc-600" />
      <div className="font-mono text-sm font-bold text-zinc-200">{title}</div>
      <p className="text-xs text-zinc-400 max-w-md mx-auto">{description}</p>
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2.5 rounded border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
      <AlertCircle className="h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
