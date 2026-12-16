'use client';

import { useEffect, useState } from 'react';
import { Clock, RotateCcw, X } from 'lucide-react';
import { UserAvatar } from './UserAvatar';

export interface DocumentVersionItem {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  savedBy: {
    id: string;
    name: string;
    email: string;
    avatarColor: string;
  };
}

interface HistoryDrawerProps {
  documentId: string;
  canRestore: boolean;
  onClose: () => void;
  onRestored: (doc: { title: string; content: string; updatedAt: string }) => void;
}

export function HistoryDrawer({
  documentId,
  canRestore,
  onClose,
  onRestored,
}: HistoryDrawerProps) {
  const [versions, setVersions] = useState<DocumentVersionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadVersions() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/documents/${documentId}/versions`);
        const data = await res.json();
        if (!res.ok) {
          if (!cancelled) setError(data.error ?? 'Failed to load version history.');
          return;
        }
        if (!cancelled) setVersions(data.versions ?? []);
      } catch {
        if (!cancelled) setError('Network error while loading history.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadVersions();
    return () => {
      cancelled = true;
    };
  }, [documentId]);

  async function handleRestore(versionId: string) {
    setRestoringId(versionId);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${documentId}/versions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ versionId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Failed to restore version.');
        return;
      }
      onRestored({
        title: data.document.title,
        content: data.document.content,
        updatedAt: data.document.updatedAt,
      });
      onClose();
    } catch {
      setError('Network error while restoring version.');
    } finally {
      setRestoringId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-zinc-900/30 backdrop-blur-[1px]">
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-zinc-200 bg-white shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-label="Version History"
      >
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-zinc-500" />
            <h2 className="text-sm font-semibold text-zinc-900">Version History</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Close history drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {error && (
            <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-xs text-zinc-400">Loading snapshots...</div>
          ) : versions.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-500">
              No saved snapshots yet. Click &ldquo;Save Snapshot&rdquo; to record a version.
            </div>
          ) : (
            <ul className="space-y-3">
              {versions.map((ver, idx) => (
                <li
                  key={ver.id}
                  className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <UserAvatar
                        name={ver.savedBy.name}
                        color={ver.savedBy.avatarColor}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-zinc-900">
                          {ver.savedBy.name}
                          {idx === 0 && (
                            <span className="ml-1.5 rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700">
                              Latest
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {new Date(ver.createdAt).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    {canRestore && (
                      <button
                        type="button"
                        onClick={() => handleRestore(ver.id)}
                        disabled={restoringId === ver.id}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        {restoringId === ver.id ? 'Restoring...' : 'Restore'}
                      </button>
                    )}
                  </div>
                  <div className="mt-2 truncate text-xs font-medium text-zinc-700">
                    {ver.title}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
