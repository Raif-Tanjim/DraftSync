'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, ChevronDown, FileText, UserPlus } from 'lucide-react';
import { UserAvatar } from './UserAvatar';

export interface NavUser {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
}

interface TopNavbarProps {
  activeUser: NavUser;
  users: NavUser[];
}

export function TopNavbar({ activeUser, users }: TopNavbarProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function handleSwitchUser(userId: string) {
    if (userId === activeUser.id) {
      setOpen(false);
      return;
    }

    setSwitching(true);
    try {
      const res = await fetch('/api/auth/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) {
        setOpen(false);
        router.refresh();
      }
    } finally {
      setSwitching(false);
    }
  }

  async function handleCreateMember(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          switchTo: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error ?? 'Failed to create team member.');
        return;
      }
      setNewName('');
      setNewEmail('');
      setAddingMember(false);
      setOpen(false);
      router.refresh();
    } catch {
      setCreateError('Network error while creating user.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <header className="no-print sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-zinc-900 hover:text-zinc-700 transition-colors"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 text-white">
            <FileText className="h-4 w-4" />
          </span>
          <span>DraftSync</span>
        </Link>

        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            disabled={switching}
            className="flex items-center gap-2.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-left text-xs hover:bg-zinc-50 transition-colors disabled:opacity-60"
            aria-expanded={open}
            aria-haspopup="listbox"
          >
            <UserAvatar name={activeUser.name} color={activeUser.avatarColor} size="sm" />
            <div className="hidden sm:block leading-tight">
              <div className="font-medium text-zinc-900">{activeUser.name}</div>
              <div className="text-[11px] text-zinc-500">{activeUser.email}</div>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
          </button>

          {open && (
            <div
              className="absolute right-0 mt-1.5 w-72 rounded-lg border border-zinc-200 bg-white p-1.5 shadow-lg z-50"
              role="listbox"
              aria-label="Switch active user"
            >
              <div className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Switch Team Account ({users.length})
              </div>
              <div className="max-h-56 overflow-y-auto">
                {users.map((user) => {
                  const isActive = user.id === activeUser.id;
                  return (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() => handleSwitchUser(user.id)}
                      className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                        isActive ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-700 hover:bg-zinc-50'
                      }`}
                      role="option"
                      aria-selected={isActive}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar name={user.name} color={user.avatarColor} size="sm" />
                        <div className="truncate">
                          <div className="font-medium text-zinc-900 truncate">{user.name}</div>
                          <div className="text-[11px] text-zinc-500 truncate">{user.email}</div>
                        </div>
                      </div>
                      {isActive && <Check className="h-3.5 w-3.5 shrink-0 text-zinc-900" />}
                    </button>
                  );
                })}
              </div>

              <div className="mt-1.5 border-t border-zinc-100 pt-1.5">
                {!addingMember ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingMember(true);
                      setCreateError(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    <UserPlus className="h-3.5 w-3.5 text-zinc-500" />
                    + Add Team Member
                  </button>
                ) : (
                  <form onSubmit={handleCreateMember} className="space-y-2 p-2">
                    <div className="text-[11px] font-semibold text-zinc-700">
                      New Team Member
                    </div>
                    {createError && (
                      <div className="rounded bg-red-50 px-2 py-1 text-[11px] text-red-700">
                        {createError}
                      </div>
                    )}
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Full Name"
                      required
                      maxLength={60}
                      className="w-full rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
                    />
                    <input
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="Email (e.g. sam@ajaia.internal)"
                      required
                      className="w-full rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAddingMember(false);
                          setCreateError(null);
                        }}
                        className="rounded-md px-2 py-1 text-[11px] text-zinc-500 hover:bg-zinc-100"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={creating}
                        className="rounded-md bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                      >
                        {creating ? 'Creating...' : 'Create & Switch'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
