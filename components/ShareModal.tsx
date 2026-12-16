'use client';

import { useState } from 'react';
import { Trash2, UserPlus, X } from 'lucide-react';
import { UserAvatar } from './UserAvatar';

export interface ShareUser {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
}

export interface DocumentShareItem {
  id: string;
  userId: string;
  role: string;
  note: string | null;
  user: ShareUser;
}

interface ShareModalProps {
  documentId: string;
  ownerId: string;
  allUsers: ShareUser[];
  shares: DocumentShareItem[];
  onClose: () => void;
  onSharesChanged: (nextShares: DocumentShareItem[]) => void;
}

export function ShareModal({
  documentId,
  ownerId,
  allUsers,
  shares,
  onClose,
  onSharesChanged,
}: ShareModalProps) {
  const availableUsers = allUsers.filter((u) => u.id !== ownerId);
  const [inviteMode, setInviteMode] = useState<'existing' | 'email'>(
    availableUsers.length > 0 ? 'existing' : 'email'
  );
  const [selectedUserId, setSelectedUserId] = useState<string>(availableUsers[0]?.id ?? '');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [role, setRole] = useState<'EDITOR' | 'VIEWER'>('EDITOR');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleShareSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (inviteMode === 'existing' && !selectedUserId) return;
    if (inviteMode === 'email' && !inviteEmail.trim()) return;

    setSubmitting(true);
    setError(null);
    try {
      const payload =
        inviteMode === 'existing'
          ? {
              userId: selectedUserId,
              role,
              note: note.trim() || null,
            }
          : {
              email: inviteEmail.trim().toLowerCase(),
              ...(inviteName.trim() ? { name: inviteName.trim() } : {}),
              role,
              note: note.trim() || null,
            };

      const res = await fetch(`/api/documents/${documentId}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Failed to share document.');
        return;
      }

      const updatedShare: DocumentShareItem = data.share;
      const exists = shares.some((s) => s.userId === updatedShare.userId);
      const nextShares = exists
        ? shares.map((s) => (s.userId === updatedShare.userId ? updatedShare : s))
        : [...shares, updatedShare];

      onSharesChanged(nextShares);
      setNote('');
      setInviteEmail('');
      setInviteName('');
    } catch {
      setError('Network error while sharing document.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleToggle(share: DocumentShareItem, nextRole: 'EDITOR' | 'VIEWER') {
    setError(null);
    try {
      const res = await fetch(`/api/documents/${documentId}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: share.userId,
          role: nextRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Failed to update role.');
        return;
      }
      onSharesChanged(shares.map((s) => (s.userId === share.userId ? data.share : s)));
    } catch {
      setError('Network error while updating role.');
    }
  }

  async function handleRemove(userId: string) {
    setError(null);
    try {
      const res = await fetch(`/api/documents/${documentId}/share`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? 'Failed to remove collaborator.');
        return;
      }
      onSharesChanged(shares.filter((s) => s.userId !== userId));
    } catch {
      setError('Network error while removing collaborator.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 id="share-modal-title" className="text-sm font-semibold text-zinc-900">
              Share Document
            </h2>
            <p className="text-xs text-zinc-500">
              Invite existing teammates or add a new member by email.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Close share modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleShareSubmit} className="border-b border-zinc-200 p-5 space-y-3">
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Mode Toggle: Existing Member vs Invite by Email */}
          <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setInviteMode('existing')}
              className={`flex-1 rounded-md py-1.5 font-medium transition-colors ${
                inviteMode === 'existing'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-800'
              }`}
            >
              Existing Member
            </button>
            <button
              type="button"
              onClick={() => setInviteMode('email')}
              className={`flex-1 rounded-md py-1.5 font-medium transition-colors ${
                inviteMode === 'email'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-800'
              }`}
            >
              Invite New Email
            </button>
          </div>

          {inviteMode === 'existing' ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-zinc-400 focus:outline-none"
              >
                {availableUsers.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name} ({user.email})
                  </option>
                ))}
              </select>

              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'EDITOR' | 'VIEWER')}
                className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-zinc-400 focus:outline-none"
              >
                <option value="EDITOR">Editor</option>
                <option value="VIEWER">Viewer</option>
              </select>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@company.com"
                  required
                  className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
                />
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as 'EDITOR' | 'VIEWER')}
                  className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-zinc-400 focus:outline-none"
                >
                  <option value="EDITOR">Editor</option>
                  <option value="VIEWER">Viewer</option>
                </select>
              </div>
              <input
                type="text"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Full name (optional — auto-created if new)"
                maxLength={60}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
              />
            </div>
          )}

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note for collaborator (e.g. Please review Section 2)"
            maxLength={500}
            className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={
                submitting ||
                (inviteMode === 'existing' ? !selectedUserId : !inviteEmail.trim())
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {submitting ? 'Sharing...' : 'Share Access'}
            </button>
          </div>
        </form>

        <div className="p-5">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Current Collaborators ({shares.length})
          </h3>

          {shares.length === 0 ? (
            <p className="mt-3 text-xs text-zinc-500">
              No collaborators yet. This document is private to you.
            </p>
          ) : (
            <ul className="mt-3 max-h-56 divide-y divide-zinc-100 overflow-y-auto">
              {shares.map((share) => (
                <li key={share.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar
                      name={share.user.name}
                      color={share.user.avatarColor}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-zinc-900">
                        {share.user.name}
                      </div>
                      <div className="truncate text-[11px] text-zinc-500">{share.user.email}</div>
                      {share.note && (
                        <div className="mt-0.5 truncate text-[11px] italic text-zinc-400">
                          &ldquo;{share.note}&rdquo;
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={share.role}
                      onChange={(e) =>
                        handleRoleToggle(share, e.target.value as 'EDITOR' | 'VIEWER')
                      }
                      aria-label={`Role for ${share.user.name}`}
                      className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-700 focus:border-zinc-400 focus:outline-none"
                    >
                      <option value="EDITOR">Editor</option>
                      <option value="VIEWER">Viewer</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleRemove(share.userId)}
                      title="Remove collaborator"
                      className="rounded-md p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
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
