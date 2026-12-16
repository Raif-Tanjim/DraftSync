'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ChevronDown,
  FilePlus2,
  FolderOpen,
  LayoutTemplate,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { DOCUMENT_TEMPLATES, type DocumentTemplateId } from '@/lib/templates';
import {
  deriveTitleFromFilename,
  getFileExtension,
  isImageExtension,
  validateImportFile,
} from '@/lib/file-validation';
import { extractHtmlFromImageClient } from '@/lib/client-ocr';
import { IconPickerPopover } from './IconPickerPopover';
import { RelativeTime } from './RelativeTime';

export interface DashboardDocItem {
  id: string;
  title: string;
  icon: string;
  starred: boolean;
  deletedAt: string | null;
  updatedAt: string;
  createdAt: string;
  collaboratorCount: number;
  role: 'OWNER' | 'EDITOR' | 'VIEWER';
  note?: string | null;
  owner: {
    id: string;
    name: string;
    email: string;
    avatarColor: string;
  };
  lastEditedBy: {
    id: string;
    name: string;
    email: string;
    avatarColor: string;
  } | null;
}

type SidebarView = 'all' | 'starred' | 'shared' | 'templates' | 'trash';

interface DashboardClientProps {
  initialOwned: DashboardDocItem[];
  initialShared: DashboardDocItem[];
  initialTrashed: DashboardDocItem[];
}

const ACCEPT_IMPORT_ATTR = '.txt,.md,.docx,.pdf,.png,.jpg,.jpeg,.webp';

export function DashboardClient({
  initialOwned,
  initialShared,
  initialTrashed,
}: DashboardClientProps) {
  const router = useRouter();
  const [ownedDocs, setOwnedDocs] = useState<DashboardDocItem[]>(initialOwned);
  const [sharedDocs, setSharedDocs] = useState<DashboardDocItem[]>(initialShared);
  const [trashedDocs, setTrashedDocs] = useState<DashboardDocItem[]>(initialTrashed);

  const [activeView, setActiveView] = useState<SidebarView>('all');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [importingLabel, setImportingLabel] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setTemplateMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const query = searchQuery.trim().toLowerCase();

  const filteredOwned = useMemo(() => {
    return ownedDocs.filter((doc) => {
      if (activeView === 'starred' && !doc.starred) return false;
      return !query || doc.title.toLowerCase().includes(query);
    });
  }, [ownedDocs, activeView, query]);

  const filteredShared = useMemo(() => {
    return sharedDocs.filter((doc) => {
      if (activeView === 'starred' && !doc.starred) return false;
      return !query || doc.title.toLowerCase().includes(query);
    });
  }, [sharedDocs, activeView, query]);

  const filteredTrashed = useMemo(() => {
    return trashedDocs.filter((doc) => !query || doc.title.toLowerCase().includes(query));
  }, [trashedDocs, query]);

  const starredCount = useMemo(
    () =>
      ownedDocs.filter((d) => d.starred).length + sharedDocs.filter((d) => d.starred).length,
    [ownedDocs, sharedDocs]
  );

  async function handleCreateFromTemplate(template: DocumentTemplateId) {
    setTemplateMenuOpen(false);
    setCreating(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ template }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Failed to create document.');
        return;
      }
      router.push(`/docs/${data.document.id}`);
    } catch {
      setErrorMsg('Network error while creating document.');
    } finally {
      setCreating(false);
    }
  }

  async function handleFileUpload(file: File) {
    setErrorMsg(null);
    const validation = validateImportFile(file.name, file.size);
    if (!validation.ok) {
      setErrorMsg(validation.error);
      return;
    }

    const ext = getFileExtension(file.name);
    const isImage = isImageExtension(ext);
    setImportingLabel(
      isImage ? 'Extracting text from image (OCR)...' : 'Importing document...'
    );
    try {
      if (isImage) {
        const html = await extractHtmlFromImageClient(file, (pct) => {
          setImportingLabel(`Extracting text from image (OCR ${pct}%)...`);
        });
        const res = await fetch('/api/documents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: deriveTitleFromFilename(file.name),
            content: html,
            icon: '🖼️',
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error ?? 'Failed to save OCR document.');
          return;
        }
        router.push(`/docs/${data.document.id}`);
        return;
      }

      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/documents/import', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Failed to import file.');
        return;
      }
      router.push(`/docs/${data.document.id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error while importing file.');
    } finally {
      setImportingLabel(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  async function handleToggleStar(doc: DashboardDocItem) {
    const nextStarred = !doc.starred;
    setOwnedDocs((prev) =>
      prev.map((d) => (d.id === doc.id ? { ...d, starred: nextStarred } : d))
    );
    setSharedDocs((prev) =>
      prev.map((d) => (d.id === doc.id ? { ...d, starred: nextStarred } : d))
    );

    const res = await fetch(`/api/documents/${doc.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ starred: nextStarred }),
    });
    if (!res.ok) {
      // Revert if user is VIEWER or request fails
      setOwnedDocs((prev) =>
        prev.map((d) => (d.id === doc.id ? { ...d, starred: doc.starred } : d))
      );
      setSharedDocs((prev) =>
        prev.map((d) => (d.id === doc.id ? { ...d, starred: doc.starred } : d))
      );
      const data = await res.json().catch(() => ({}));
      setErrorMsg(data.error ?? 'Only owners and editors can star this document.');
    }
  }

  async function handleIconChange(doc: DashboardDocItem, nextIcon: string) {
    setOwnedDocs((prev) => prev.map((d) => (d.id === doc.id ? { ...d, icon: nextIcon } : d)));
    setSharedDocs((prev) => prev.map((d) => (d.id === doc.id ? { ...d, icon: nextIcon } : d)));

    const res = await fetch(`/api/documents/${doc.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ icon: nextIcon }),
    });
    if (!res.ok) {
      setOwnedDocs((prev) => prev.map((d) => (d.id === doc.id ? { ...d, icon: doc.icon } : d)));
      setSharedDocs((prev) =>
        prev.map((d) => (d.id === doc.id ? { ...d, icon: doc.icon } : d))
      );
    }
  }

  async function handleMoveToTrash(doc: DashboardDocItem) {
    setBusyDocId(doc.id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/documents/${doc.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Failed to move document to trash.');
        return;
      }
      setOwnedDocs((prev) => prev.filter((d) => d.id !== doc.id));
      setTrashedDocs((prev) => [{ ...doc, deletedAt: new Date().toISOString() }, ...prev]);
    } catch {
      setErrorMsg('Network error while moving document to trash.');
    } finally {
      setBusyDocId(null);
    }
  }

  async function handleRestoreFromTrash(doc: DashboardDocItem) {
    setBusyDocId(doc.id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ restoreFromTrash: true }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error ?? 'Failed to restore document.');
        return;
      }
      setTrashedDocs((prev) => prev.filter((d) => d.id !== doc.id));
      setOwnedDocs((prev) => [{ ...doc, deletedAt: null }, ...prev]);
    } catch {
      setErrorMsg('Network error while restoring document.');
    } finally {
      setBusyDocId(null);
    }
  }

  async function handleDeleteForever(doc: DashboardDocItem) {
    if (!window.confirm(`Permanently delete "${doc.title}"? This cannot be undone.`)) {
      return;
    }
    setBusyDocId(doc.id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/documents/${doc.id}?permanent=true`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error ?? 'Failed to delete document.');
        return;
      }
      setTrashedDocs((prev) => prev.filter((d) => d.id !== doc.id));
    } catch {
      setErrorMsg('Network error while deleting document.');
    } finally {
      setBusyDocId(null);
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl gap-6 px-4 py-6 sm:px-6">
      {/* Left Collapsible Workspace Sidebar */}
      {sidebarOpen && (
        <aside className="hidden w-56 shrink-0 md:block">
          <div className="sticky top-20 space-y-1 rounded-xl border border-zinc-200 bg-white p-2">
            <div className="flex items-center justify-between px-2.5 py-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Navigation
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                title="Collapse sidebar"
                className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </button>
            </div>

            <SidebarNavItem
              active={activeView === 'all'}
              onClick={() => setActiveView('all')}
              icon={<FolderOpen className="h-3.5 w-3.5" />}
              label="All Documents"
              count={ownedDocs.length + sharedDocs.length}
            />
            <SidebarNavItem
              active={activeView === 'starred'}
              onClick={() => setActiveView('starred')}
              icon={<Star className="h-3.5 w-3.5" />}
              label="Starred"
              count={starredCount}
            />
            <SidebarNavItem
              active={activeView === 'shared'}
              onClick={() => setActiveView('shared')}
              icon={<Users className="h-3.5 w-3.5" />}
              label="Shared with Me"
              count={sharedDocs.length}
            />
            <SidebarNavItem
              active={activeView === 'templates'}
              onClick={() => setActiveView('templates')}
              icon={<LayoutTemplate className="h-3.5 w-3.5" />}
              label="Templates"
              count={3}
            />
            <SidebarNavItem
              active={activeView === 'trash'}
              onClick={() => setActiveView('trash')}
              icon={<Trash2 className="h-3.5 w-3.5" />}
              label="Trash"
              count={trashedDocs.length}
            />
          </div>
        </aside>
      )}

      {/* Main Content Area */}
      <div className="min-w-0 flex-1">
        {/* Action Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title="Expand sidebar"
                className="hidden rounded-lg border border-zinc-200 bg-white p-2 text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900 md:inline-flex"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-zinc-900">
                {activeView === 'all' && 'All Documents'}
                {activeView === 'starred' && 'Starred Documents'}
                {activeView === 'shared' && 'Shared with Me'}
                {activeView === 'templates' && 'Document Templates'}
                {activeView === 'trash' && 'Trash'}
              </h1>
              <p className="mt-0.5 text-sm text-zinc-500">
                Create, collaborate on, and organize your team&apos;s documents.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPT_IMPORT_ATTR}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(file);
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={Boolean(importingLabel)}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5 text-zinc-500" />
              {importingLabel ?? 'Import File'}
            </button>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setTemplateMenuOpen((prev) => !prev)}
                disabled={creating}
                className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 transition-colors disabled:opacity-60"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                {creating ? 'Creating...' : '+ New Document'}
                <ChevronDown className="h-3.5 w-3.5 opacity-80" />
              </button>

              {templateMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-72 rounded-lg border border-zinc-200 bg-white p-1.5 shadow-lg z-40">
                  <div className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    Choose a Template
                  </div>
                  {(Object.keys(DOCUMENT_TEMPLATES) as DocumentTemplateId[]).map((key) => {
                    const tpl = DOCUMENT_TEMPLATES[key];
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleCreateFromTemplate(tpl.id)}
                        className="flex w-full flex-col rounded-md px-2.5 py-2 text-left hover:bg-zinc-50 transition-colors"
                      >
                        <span className="text-xs font-medium text-zinc-900">{tpl.name}</span>
                        <span className="mt-0.5 text-[11px] text-zinc-500">{tpl.description}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile View Pills */}
        <div className="mt-4 flex flex-wrap gap-1.5 md:hidden">
          {(['all', 'starred', 'shared', 'templates', 'trash'] as SidebarView[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setActiveView(v)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize ${
                activeView === v
                  ? 'bg-zinc-900 text-white'
                  : 'border border-zinc-200 bg-white text-zinc-600'
              }`}
            >
              {v}
            </button>
          ))}
        </div>

        {/* Error Banner */}
        {errorMsg && (
          <div
            role="alert"
            className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-red-500 hover:text-red-700 font-medium"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Templates View */}
        {activeView === 'templates' ? (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {(Object.keys(DOCUMENT_TEMPLATES) as DocumentTemplateId[]).map((key) => {
              const tpl = DOCUMENT_TEMPLATES[key];
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleCreateFromTemplate(tpl.id)}
                  disabled={creating}
                  className="flex flex-col items-start rounded-xl border border-zinc-200 bg-white p-5 text-left hover:border-zinc-300 hover:shadow-xs transition-all"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-100 text-base">
                    {tpl.id === 'blank' ? '📄' : tpl.id === 'meeting-notes' ? '📝' : '📐'}
                  </span>
                  <h3 className="mt-3 text-sm font-semibold text-zinc-900">{tpl.name}</h3>
                  <p className="mt-1 text-xs text-zinc-500">{tpl.description}</p>
                  <span className="mt-4 text-xs font-medium text-zinc-900">
                    Use template &rarr;
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <>
            {/* Drag-and-Drop File Zone */}
            {activeView !== 'trash' && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleFileUpload(file);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`mt-5 flex cursor-pointer items-center justify-between rounded-lg border border-dashed px-4 py-3 text-xs transition-colors ${
                  isDragging
                    ? 'border-zinc-900 bg-zinc-100 text-zinc-900'
                    : 'border-zinc-300 bg-white text-zinc-500 hover:border-zinc-400 hover:bg-zinc-50/70'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Upload className="h-4 w-4 text-zinc-400" />
                  <span>
                    {importingLabel ? (
                      <strong className="font-medium text-zinc-900">{importingLabel}</strong>
                    ) : (
                      <>
                        <strong className="font-medium text-zinc-700">Drag &amp; drop</strong> a
                        file here or click to upload
                      </>
                    )}
                  </span>
                </div>
                <span className="text-[11px] text-zinc-400">
                  Supports .txt, .md, .docx, .pdf &amp; images with text (OCR) up to 5 MB
                </span>
              </div>
            )}

            {/* Search Bar */}
            <div className="mt-5 relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search documents by title..."
                className="w-full rounded-lg border border-zinc-200 bg-white py-2 pl-9 pr-4 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
              />
            </div>

            {activeView === 'trash' ? (
              <section className="mt-6">
                <div className="mb-3 flex items-center gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Deleted Documents
                  </h2>
                  <span className="rounded-full bg-zinc-200/80 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                    {filteredTrashed.length}
                  </span>
                </div>

                {filteredTrashed.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-lg border border-zinc-200 bg-white py-10 text-center">
                    <Trash2 className="h-6 w-6 text-zinc-300" />
                    <p className="mt-2 text-sm font-medium text-zinc-700">Trash is empty</p>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
                    {filteredTrashed.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-4 px-4 py-3.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-sm">
                            {doc.icon}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-zinc-700">
                              {doc.title}
                            </div>
                            <div className="mt-0.5 text-xs text-zinc-400">
                              {doc.deletedAt && (
                                <RelativeTime date={doc.deletedAt} prefix="Deleted" />
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRestoreFromTrash(doc)}
                            disabled={busyDocId === doc.id}
                            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Restore
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteForever(doc)}
                            disabled={busyDocId === doc.id}
                            className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            Delete Forever
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <>
                {/* Owned by Me */}
                {activeView !== 'shared' && (
                  <section className="mt-6">
                    <div className="mb-3 flex items-center gap-2">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        Owned by Me
                      </h2>
                      <span className="rounded-full bg-zinc-200/80 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                        {filteredOwned.length}
                      </span>
                    </div>

                    {filteredOwned.length === 0 ? (
                      <div className="flex flex-col items-center justify-center rounded-lg border border-zinc-200 bg-white py-10 text-center">
                        <FolderOpen className="h-6 w-6 text-zinc-300" />
                        <p className="mt-2 text-sm font-medium text-zinc-700">
                          No owned documents found
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
                        {filteredOwned.map((doc) => (
                          <div
                            key={doc.id}
                            className="flex items-center justify-between gap-4 px-4 py-3.5 hover:bg-zinc-50/70 transition-colors"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <IconPickerPopover
                                icon={doc.icon}
                                onSelect={(nextIcon) => handleIconChange(doc, nextIcon)}
                              />
                              <Link
                                href={`/docs/${doc.id}`}
                                className="min-w-0 flex-1"
                              >
                                <div className="flex items-center gap-2">
                                  <span className="truncate text-sm font-medium text-zinc-900">
                                    {doc.title}
                                  </span>
                                  <span className="inline-flex shrink-0 items-center rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700">
                                    Owner
                                  </span>
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                                  <span className="inline-flex items-center gap-1">
                                    <Users className="h-3 w-3" />
                                    {doc.collaboratorCount}{' '}
                                    {doc.collaboratorCount === 1
                                      ? 'collaborator'
                                      : 'collaborators'}
                                  </span>
                                  <RelativeTime
                                    date={doc.updatedAt}
                                    editorName={doc.lastEditedBy?.name ?? doc.owner.name}
                                  />
                                </div>
                              </Link>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleStar(doc)}
                                title={doc.starred ? 'Unstar document' : 'Star document'}
                                className={`rounded-md p-1.5 transition-colors ${
                                  doc.starred
                                    ? 'text-amber-500 hover:bg-amber-50'
                                    : 'text-zinc-300 hover:bg-zinc-100 hover:text-zinc-600'
                                }`}
                              >
                                <Star
                                  className="h-4 w-4"
                                  fill={doc.starred ? 'currentColor' : 'none'}
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveToTrash(doc)}
                                disabled={busyDocId === doc.id}
                                title="Move to Trash"
                                className="rounded-md p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 transition-colors disabled:opacity-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* Shared with Me */}
                <section className="mt-8">
                  <div className="mb-3 flex items-center gap-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      Shared with Me
                    </h2>
                    <span className="rounded-full bg-zinc-200/80 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                      {filteredShared.length}
                    </span>
                  </div>

                  {filteredShared.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-lg border border-zinc-200 bg-white py-10 text-center">
                      <Users className="h-6 w-6 text-zinc-300" />
                      <p className="mt-2 text-sm font-medium text-zinc-700">
                        No shared documents
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
                      {filteredShared.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center justify-between gap-4 px-4 py-3.5 hover:bg-zinc-50/70 transition-colors"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <IconPickerPopover
                              icon={doc.icon}
                              disabled={doc.role === 'VIEWER'}
                              onSelect={(nextIcon) => handleIconChange(doc, nextIcon)}
                            />
                            <Link href={`/docs/${doc.id}`} className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-sm font-medium text-zinc-900">
                                  {doc.title}
                                </span>
                                <span
                                  className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                                    doc.role === 'EDITOR'
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                      : 'border-amber-200 bg-amber-50 text-amber-700'
                                  }`}
                                >
                                  {doc.role === 'EDITOR' ? 'Editor' : 'Viewer'}
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                                <span>Shared by {doc.owner.name}</span>
                                <RelativeTime
                                  date={doc.updatedAt}
                                  editorName={doc.lastEditedBy?.name ?? doc.owner.name}
                                />
                              </div>
                            </Link>
                          </div>

                          {doc.role === 'EDITOR' && (
                            <button
                              type="button"
                              onClick={() => handleToggleStar(doc)}
                              title={doc.starred ? 'Unstar document' : 'Star document'}
                              className={`shrink-0 rounded-md p-1.5 transition-colors ${
                                doc.starred
                                  ? 'text-amber-500 hover:bg-amber-50'
                                  : 'text-zinc-300 hover:bg-zinc-100 hover:text-zinc-600'
                              }`}
                            >
                              <Star
                                className="h-4 w-4"
                                fill={doc.starred ? 'currentColor' : 'none'}
                              />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function SidebarNavItem({
  active,
  onClick,
  icon,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  count: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
        active ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
      }`}
    >
      <span className="flex items-center gap-2">
        {icon}
        <span>{label}</span>
      </span>
      <span
        className={`rounded-full px-1.5 py-0.2 text-[10px] ${
          active ? 'bg-white/20 text-white' : 'bg-zinc-100 text-zinc-500'
        }`}
      >
        {count}
      </span>
    </button>
  );
}
