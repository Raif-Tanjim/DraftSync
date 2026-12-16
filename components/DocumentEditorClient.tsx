'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useEditor, EditorContent } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Highlight from '@tiptap/extension-highlight';
import {
  AlertTriangle,
  ArrowLeft,
  Bold,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Clock,
  Code2,
  Download,
  FileUp,
  Heading1,
  Heading2,
  Info,
  Italic,
  List,
  ListOrdered,
  MessageSquare,
  RotateCcw,
  Save,
  Share2,
  Sparkles,
  Star,
  Trash2,
  Underline as UnderlineIcon,
  X,
} from 'lucide-react';
import type { DocumentRole } from '@/lib/permissions';
import type { DocumentBrief } from '@/lib/summarize';
import type { ActiveViewer } from '@/lib/presence';
import {
  getFileExtension,
  isImageExtension,
  validateImportFile,
} from '@/lib/file-validation';
import { extractHtmlFromImageClient } from '@/lib/client-ocr';
import {
  convertHtmlToMarkdown,
  generateDocxBlob,
  slugifyTitle,
  triggerBlobDownload,
} from '@/lib/export-doc';
import { AutoCorrectExtension } from '@/lib/tiptap-autocorrect';
import { HistoryDrawer } from './HistoryDrawer';
import { IconPickerPopover } from './IconPickerPopover';
import { RelativeTime } from './RelativeTime';
import { ShareModal, type DocumentShareItem, type ShareUser } from './ShareModal';
import { UserAvatar } from './UserAvatar';

export interface EditorDocumentData {
  id: string;
  title: string;
  content: string;
  icon: string;
  starred: boolean;
  updatedAt: string;
  createdAt: string;
  owner: ShareUser;
  lastEditedBy: ShareUser | null;
  shares: DocumentShareItem[];
}

interface DocumentEditorClientProps {
  initialDocument: EditorDocumentData;
  role: DocumentRole;
  shareNote: string | null;
  allUsers: ShareUser[];
  activeUserId: string;
}

interface DocumentCommentItem {
  id: string;
  documentId: string;
  authorId: string;
  body: string;
  selectedText: string | null;
  resolved: boolean;
  createdAt: string;
  author: ShareUser;
}

type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'conflict' | 'view-only' | 'error';

interface OutlineItem {
  index: number;
  level: 1 | 2;
  text: string;
}

const SLASH_COMMANDS = [
  { id: 'h1', label: 'Heading 1', description: 'Large section heading' },
  { id: 'h2', label: 'Heading 2', description: 'Medium subsection heading' },
  { id: 'bullet', label: 'Bullet List', description: 'Create a simple bulleted list' },
  { id: 'ordered', label: 'Numbered List', description: 'Create a numbered list' },
  { id: 'task', label: 'Task Checklist', description: 'Trackable [ ] to-do list' },
  { id: 'code', label: 'Code Block', description: 'Monospace code snippet' },
] as const;

export function DocumentEditorClient({
  initialDocument,
  role,
  shareNote,
  allUsers,
  activeUserId,
}: DocumentEditorClientProps) {
  const isViewer = role === 'VIEWER';
  const isOwner = role === 'OWNER';
  const canEdit = !isViewer;

  const [title, setTitle] = useState(initialDocument.title);
  const [icon, setIcon] = useState(initialDocument.icon);
  const [starred, setStarred] = useState(initialDocument.starred);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(initialDocument.updatedAt);
  const [lastEditedBy, setLastEditedBy] = useState<ShareUser | null>(
    initialDocument.lastEditedBy
  );
  const [shares, setShares] = useState<DocumentShareItem[]>(initialDocument.shares);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(isViewer ? 'view-only' : 'saved');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noteDismissed, setNoteDismissed] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [conflictDoc, setConflictDoc] = useState<EditorDocumentData | null>(null);

  const [outline, setOutline] = useState<OutlineItem[]>([]);
  const [wordCount, setWordCount] = useState(0);

  // Live Presence
  const [activeViewers, setActiveViewers] = useState<ActiveViewer[]>([]);

  // Right sidebar tabs: Outline & TL;DR vs Comments
  const [sidebarTab, setSidebarTab] = useState<'outline' | 'comments'>('outline');
  const [comments, setComments] = useState<DocumentCommentItem[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [newCommentBody, setNewCommentBody] = useState('');
  const [pendingSelectedText, setPendingSelectedText] = useState<string | null>(null);
  const [postingComment, setPostingComment] = useState(false);

  // TL;DR & Key Takeaways
  const [brief, setBrief] = useState<DocumentBrief | null>(null);
  const [generatingBrief, setGeneratingBrief] = useState(false);

  // Writing assistant & non-destructive Auto-Correct
  const [assistingText, setAssistingText] = useState(false);
  const [insertingLabel, setInsertingLabel] = useState<string | null>(null);
  const [autoCorrect, setAutoCorrect] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem('ajaia_autocorrect');
    return saved === null ? true : saved === 'true';
  });

  // Slash command popup state
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashCoords, setSlashCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  const expectedUpdatedAtRef = useRef<string>(initialDocument.updatedAt);
  const latestTitleRef = useRef<string>(initialDocument.title);
  const latestContentRef = useRef<string>(initialDocument.content);
  const lastLocalKeystrokeRef = useRef<number>(0);
  const isSavingRef = useRef<boolean>(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editorContainerRef = useRef<HTMLDivElement>(null);
  const insertFileInputRef = useRef<HTMLInputElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportOpen) return;
    function handleOutside(e: MouseEvent) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [exportOpen]);

  const computeStatsAndOutline = useCallback((html: string, plainText: string) => {
    const trimmed = plainText.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    setWordCount(words);

    if (typeof window !== 'undefined') {
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');
      const headings = Array.from(doc.querySelectorAll('h1, h2'));
      const items: OutlineItem[] = headings
        .map((el, index) => ({
          index,
          level: (el.tagName === 'H1' ? 1 : 2) as 1 | 2,
          text: el.textContent?.trim() || 'Untitled heading',
        }))
        .filter((item) => item.text.length > 0);
      setOutline(items);
    }
  }, []);

  const persistChanges = useCallback(
    async (options?: { forceOverwrite?: boolean; createVersion?: boolean }) => {
      if (isViewer) return;

      isSavingRef.current = true;
      setSaveStatus('saving');
      setErrorMsg(null);

      try {
        const res = await fetch(`/api/documents/${initialDocument.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: latestTitleRef.current.trim() || 'Untitled Document',
            content: latestContentRef.current,
            expectedUpdatedAt: expectedUpdatedAtRef.current,
            forceOverwrite: options?.forceOverwrite ?? false,
            createVersion: options?.createVersion ?? false,
          }),
        });

        const data = await res.json();

        if (res.status === 409) {
          setSaveStatus('conflict');
          if (data.serverDocument) {
            setConflictDoc(data.serverDocument);
          }
          return;
        }

        if (!res.ok) {
          setSaveStatus('error');
          setErrorMsg(data.error ?? 'Failed to save changes.');
          return;
        }

        expectedUpdatedAtRef.current = data.document.updatedAt;
        setLastUpdatedAt(data.document.updatedAt);
        if (data.document.lastEditedBy) {
          setLastEditedBy(data.document.lastEditedBy);
        }
        setConflictDoc(null);
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
        setErrorMsg('Network error while saving document.');
      } finally {
        isSavingRef.current = false;
      }
    },
    [initialDocument.id, isViewer]
  );

  const scheduleAutoSave = useCallback(() => {
    if (isViewer) return;
    lastLocalKeystrokeRef.current = Date.now();
    setSaveStatus('unsaved');
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      persistChanges();
    }, 900);
  }, [isViewer, persistChanges]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2] },
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
      Highlight.configure({
        multicolor: false,
      }),
      Placeholder.configure({
        placeholder: 'Start writing, or type "/" for commands...',
      }),
      AutoCorrectExtension,
    ],
    editorProps: {
      attributes: {
        spellcheck: 'true',
      },
    },
    content: initialDocument.content,
    editable: canEdit,
    immediatelyRender: false,
    onCreate({ editor: ed }) {
      computeStatsAndOutline(ed.getHTML(), ed.getText());
    },
    onUpdate({ editor: ed }) {
      const html = ed.getHTML();
      const text = ed.getText();
      latestContentRef.current = html;
      computeStatsAndOutline(html, text);

      if (canEdit) {
        const { selection } = ed.state;
        const { $from } = selection;
        const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc');

        // Detect "/" on a new line
        if (textBefore === '/') {
          const coords = ed.view.coordsAtPos(selection.from);
          const containerRect = editorContainerRef.current?.getBoundingClientRect();
          if (containerRect) {
            setSlashCoords({
              top: coords.bottom - containerRect.top + 6,
              left: Math.max(0, coords.left - containerRect.left),
            });
          }
          setSlashIndex(0);
          setSlashOpen(true);
        } else if (slashOpen) {
          setSlashOpen(false);
        }
      }

      scheduleAutoSave();
    },
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('ajaia_autocorrect', String(autoCorrect));
    }
  }, [autoCorrect]);

  // Load initial comments
  useEffect(() => {
    let cancelled = false;
    async function loadComments() {
      setCommentsLoading(true);
      try {
        const res = await fetch(`/api/documents/${initialDocument.id}/comments`);
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) setComments(data.comments ?? []);
        }
      } finally {
        if (!cancelled) setCommentsLoading(false);
      }
    }
    loadComments();
    return () => {
      cancelled = true;
    };
  }, [initialDocument.id]);

  // Presence heartbeat every 4s
  useEffect(() => {
    let cancelled = false;
    async function sendHeartbeat() {
      try {
        const res = await fetch(`/api/documents/${initialDocument.id}/presence`, {
          method: 'POST',
        });
        if (res.ok && !cancelled) {
          const data = await res.json();
          setActiveViewers(data.viewers ?? []);
        }
      } catch {
        // Ignore transient network errors for presence
      }
    }
    sendHeartbeat();
    const timer = setInterval(sendHeartbeat, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [initialDocument.id]);

  // Live sync polling every 2s
  useEffect(() => {
    let cancelled = false;
    async function pollLive() {
      if (isSavingRef.current) return;
      if (Date.now() - lastLocalKeystrokeRef.current < 1500) return;

      try {
        const res = await fetch(`/api/documents/${initialDocument.id}/live`);
        if (!res.ok || cancelled) return;
        const data = await res.json();

        if (data.viewers) {
          setActiveViewers(data.viewers);
        }

        if (
          data.updatedAt &&
          new Date(data.updatedAt).getTime() > new Date(expectedUpdatedAtRef.current).getTime()
        ) {
          // Double-check no keystroke occurred while polling
          if (Date.now() - lastLocalKeystrokeRef.current < 1500 || isSavingRef.current) {
            return;
          }
          expectedUpdatedAtRef.current = data.updatedAt;
          setLastUpdatedAt(data.updatedAt);
          if (data.lastEditedBy) setLastEditedBy(data.lastEditedBy);
          if (data.title && data.title !== latestTitleRef.current) {
            setTitle(data.title);
            latestTitleRef.current = data.title;
          }
          if (typeof data.icon === 'string') setIcon(data.icon);
          if (typeof data.starred === 'boolean') setStarred(data.starred);

          if (editor && data.content !== latestContentRef.current) {
            latestContentRef.current = data.content;
            editor.commands.setContent(data.content, { emitUpdate: false });
            computeStatsAndOutline(data.content, editor.getText());
          }
        }
      } catch {
        // Ignore transient polling errors
      }
    }

    const timer = setInterval(pollLive, 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [initialDocument.id, editor, computeStatsAndOutline]);

  function applySlashCommand(commandId: (typeof SLASH_COMMANDS)[number]['id']) {
    if (!editor || isViewer) return;
    const { from } = editor.state.selection;
    const chain = editor.chain().focus().deleteRange({ from: from - 1, to: from });

    if (commandId === 'h1') {
      chain.toggleHeading({ level: 1 }).run();
    } else if (commandId === 'h2') {
      chain.toggleHeading({ level: 2 }).run();
    } else if (commandId === 'bullet') {
      chain.toggleBulletList().run();
    } else if (commandId === 'ordered') {
      chain.toggleOrderedList().run();
    } else if (commandId === 'task') {
      chain.toggleTaskList().run();
    } else if (commandId === 'code') {
      chain.toggleCodeBlock().run();
    }
    setSlashOpen(false);
  }

  const applySlashCommandRef = useRef(applySlashCommand);
  useEffect(() => {
    applySlashCommandRef.current = applySlashCommand;
  });

  useEffect(() => {
    if (!slashOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((prev) => (prev + 1) % SLASH_COMMANDS.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((prev) => (prev - 1 + SLASH_COMMANDS.length) % SLASH_COMMANDS.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        applySlashCommandRef.current(SLASH_COMMANDS[slashIndex].id);
      } else if (e.key === 'Escape') {
        setSlashOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [slashOpen, slashIndex]);

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    latestTitleRef.current = nextTitle;
    scheduleAutoSave();
  }

  async function handleToggleStar() {
    if (isViewer) return;
    const next = !starred;
    setStarred(next);
    await fetch(`/api/documents/${initialDocument.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ starred: next }),
    });
  }

  async function handleIconChange(nextIcon: string) {
    if (isViewer) return;
    setIcon(nextIcon);
    await fetch(`/api/documents/${initialDocument.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ icon: nextIcon }),
    });
  }

  async function handleAiAssist(mode: 'grammar' | 'concise' | 'checklist') {
    if (!editor || isViewer) return;
    const { from, to, empty } = editor.state.selection;
    const targetText = empty
      ? editor.getText()
      : editor.state.doc.textBetween(from, to, '\n');

    if (!targetText.trim()) return;

    setAssistingText(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: targetText, mode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Writing assistant failed.');
        return;
      }

      if (empty) {
        const htmlResult = data.isHtml
          ? data.result
          : data.result
              .split('\n')
              .map((line: string) => `<p>${line}</p>`)
              .join('');
        editor.chain().focus().setContent(htmlResult).run();
      } else {
        editor.chain().focus().deleteRange({ from, to }).insertContent(data.result).run();
      }
    } catch {
      setErrorMsg('Network error while running writing assistant.');
    } finally {
      setAssistingText(false);
    }
  }

  function handleStartAnchoredComment() {
    if (!editor) return;
    const { from, to, empty } = editor.state.selection;
    if (!empty) {
      const snippet = editor.state.doc.textBetween(from, to, ' ').trim();
      if (snippet) {
        setPendingSelectedText(snippet.slice(0, 400));
        if (canEdit) {
          editor.chain().focus().setHighlight().run();
        }
      }
    }
    setSidebarTab('comments');
  }

  function handleScrollToCommentQuote(quote: string) {
    const container = editorContainerRef.current;
    if (!container || !quote) return;
    const marks = Array.from(container.querySelectorAll('.ProseMirror mark'));
    const lowerQuote = quote.toLowerCase();
    const matchedMark = marks.find((m) =>
      (m.textContent ?? '').toLowerCase().includes(lowerQuote.slice(0, 30))
    );
    if (matchedMark) {
      matchedMark.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const blocks = Array.from(
      container.querySelectorAll('.ProseMirror p, .ProseMirror h1, .ProseMirror h2, .ProseMirror li')
    );
    const matchedBlock = blocks.find((b) =>
      (b.textContent ?? '').toLowerCase().includes(lowerQuote.slice(0, 30))
    );
    if (matchedBlock) {
      matchedBlock.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  async function handlePostComment(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newCommentBody.trim();
    if (!trimmed) return;
    setPostingComment(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/documents/${initialDocument.id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          body: trimmed,
          selectedText: pendingSelectedText,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Failed to post comment.');
        return;
      }
      setComments((prev) => [...prev, data.comment]);
      setNewCommentBody('');
      setPendingSelectedText(null);
    } catch {
      setErrorMsg('Network error while posting comment.');
    } finally {
      setPostingComment(false);
    }
  }

  async function handleToggleCommentResolved(comment: DocumentCommentItem) {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/documents/${initialDocument.id}/comments/${comment.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resolved: !comment.resolved }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Failed to update comment.');
        return;
      }
      setComments((prev) => prev.map((c) => (c.id === comment.id ? data.comment : c)));
    } catch {
      setErrorMsg('Network error while updating comment.');
    }
  }

  async function handleDeleteComment(commentId: string) {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/documents/${initialDocument.id}/comments/${commentId}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error ?? 'Failed to delete comment.');
        return;
      }
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch {
      setErrorMsg('Network error while deleting comment.');
    }
  }

  async function handleGenerateBrief() {
    setGeneratingBrief(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/documents/${initialDocument.id}/summarize`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Failed to generate TL;DR.');
        return;
      }
      setBrief(data.brief);
    } catch {
      setErrorMsg('Network error while generating TL;DR.');
    } finally {
      setGeneratingBrief(false);
    }
  }

  function handleInsertTldrBanner() {
    if (!editor || isViewer || !brief) return;
    const tldrItems = brief.tldr.map((s) => `<li>${s}</li>`).join('');
    const actionItems =
      brief.actionItems.length > 0
        ? `<h2>Detected Action Items</h2><ul>${brief.actionItems.map((a) => `<li>${a}</li>`).join('')}</ul>`
        : '';
    const summaryHtml = `<h2>TL;DR &amp; Key Takeaways</h2><ul>${tldrItems}</ul>${actionItems}<p></p>`;
    editor.chain().focus().insertContentAt(0, summaryHtml).run();
  }

  async function handleInsertFile(file: File) {
    if (!editor || isViewer) return;
    setErrorMsg(null);
    const validation = validateImportFile(file.name, file.size);
    if (!validation.ok) {
      setErrorMsg(validation.error);
      return;
    }

    const ext = getFileExtension(file.name);
    const isImage = isImageExtension(ext);
    setInsertingLabel(
      isImage ? 'Extracting text from image (OCR)...' : 'Importing document...'
    );
    try {
      if (isImage) {
        const html = await extractHtmlFromImageClient(file, (pct) => {
          setInsertingLabel(`Extracting text from image (OCR ${pct}%)...`);
        });
        editor.chain().focus().insertContent(html).run();
        return;
      }

      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/documents/import?mode=extract', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Failed to extract file content.');
        return;
      }
      editor.chain().focus().insertContent(data.html).run();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error while importing file.');
    } finally {
      setInsertingLabel(null);
      if (insertFileInputRef.current) {
        insertFileInputRef.current.value = '';
      }
    }
  }

  function handleExportMarkdown() {
    setExportOpen(false);
    const markdown = convertHtmlToMarkdown(latestContentRef.current || '');
    const slug = slugifyTitle(latestTitleRef.current);
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    triggerBlobDownload(blob, `${slug}.md`);
  }

  async function handleExportDocx() {
    setExportOpen(false);
    setExportingDocx(true);
    setErrorMsg(null);
    try {
      const blob = await generateDocxBlob(
        latestTitleRef.current || 'Untitled Document',
        latestContentRef.current || ''
      );
      const slug = slugifyTitle(latestTitleRef.current);
      triggerBlobDownload(blob, `${slug}.docx`);
    } catch {
      setErrorMsg('Failed to export Word document (.docx).');
    } finally {
      setExportingDocx(false);
    }
  }

  function handleExportPdf() {
    setExportOpen(false);
    window.print();
  }

  function handleReloadLatest() {
    if (!conflictDoc || !editor) return;
    setTitle(conflictDoc.title);
    latestTitleRef.current = conflictDoc.title;
    latestContentRef.current = conflictDoc.content;
    expectedUpdatedAtRef.current = conflictDoc.updatedAt;
    setLastUpdatedAt(conflictDoc.updatedAt);
    editor.commands.setContent(conflictDoc.content);
    computeStatsAndOutline(conflictDoc.content, editor.getText());
    setConflictDoc(null);
    setSaveStatus('saved');
  }

  function handleScrollToHeading(headingIndex: number) {
    const container = editorContainerRef.current;
    if (!container) return;
    const headings = container.querySelectorAll('.ProseMirror h1, .ProseMirror h2');
    const target = headings[headingIndex];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  const readTimeMinutes = useMemo(() => Math.max(1, Math.ceil(wordCount / 200)), [wordCount]);

  const statusBadge = useMemo(() => {
    switch (saveStatus) {
      case 'view-only':
        return { text: 'View Only', cls: 'border-amber-200 bg-amber-50 text-amber-700' };
      case 'saving':
        return { text: 'Saving...', cls: 'border-zinc-200 bg-zinc-100 text-zinc-600' };
      case 'unsaved':
        return { text: 'Unsaved changes', cls: 'border-zinc-200 bg-zinc-100 text-zinc-700' };
      case 'conflict':
        return { text: 'Sync conflict', cls: 'border-red-200 bg-red-50 text-red-700' };
      case 'error':
        return { text: 'Save failed', cls: 'border-red-200 bg-red-50 text-red-700' };
      case 'saved':
      default:
        return { text: 'Saved', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' };
    }
  }, [saveStatus]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      {/* Top Document Header Bar */}
      <div className="no-print flex flex-col gap-3 border-b border-zinc-200 pb-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Dashboard
            </Link>

            <IconPickerPopover icon={icon} disabled={isViewer} onSelect={handleIconChange} />

            <input
              type="text"
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              readOnly={isViewer}
              aria-label="Document title"
              className={`min-w-0 flex-1 rounded-md px-2 py-1 text-base font-semibold tracking-tight text-zinc-900 focus:outline-none ${
                isViewer
                  ? 'cursor-default bg-transparent'
                  : 'bg-transparent hover:bg-zinc-100/70 focus:bg-white focus:ring-1 focus:ring-zinc-300'
              }`}
            />

            {canEdit && (
              <button
                type="button"
                onClick={handleToggleStar}
                title={starred ? 'Unstar document' : 'Star document'}
                className={`shrink-0 rounded-md p-1.5 transition-colors ${
                  starred
                    ? 'text-amber-500 hover:bg-amber-50'
                    : 'text-zinc-300 hover:bg-zinc-100 hover:text-zinc-600'
                }`}
              >
                <Star className="h-4 w-4" fill={starred ? 'currentColor' : 'none'} />
              </button>
            )}

            <span
              className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusBadge.cls}`}
            >
              {statusBadge.text}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Overlapping Live Collaborator Presence Pills */}
            {activeViewers.length > 0 && (
              <div className="flex items-center -space-x-1.5 pr-1" title="Active viewers">
                {activeViewers.map((viewer) => (
                  <div
                    key={viewer.userId}
                    title={`${viewer.name} is viewing`}
                    className="relative rounded-full ring-2 ring-white"
                  >
                    <UserAvatar
                      name={viewer.name}
                      color={viewer.avatarColor}
                      size="sm"
                    />
                    <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-1 ring-white" />
                  </div>
                ))}
              </div>
            )}

            {canEdit && (
              <button
                type="button"
                onClick={() => setAutoCorrect((prev) => !prev)}
                aria-pressed={autoCorrect}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  autoCorrect
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50'
                }`}
                title="Non-destructive as-you-type spelling, contraction, and capitalization correction"
              >
                Auto-Correct: {autoCorrect ? 'ON' : 'OFF'}
              </button>
            )}

            {canEdit && (
              <button
                type="button"
                onClick={() => persistChanges({ createVersion: true })}
                disabled={saveStatus === 'saving'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5 text-zinc-500" />
                Save Snapshot
              </button>
            )}

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <Clock className="h-3.5 w-3.5 text-zinc-500" />
              History
            </button>

            <div className="relative" ref={exportMenuRef}>
              <button
                type="button"
                onClick={() => setExportOpen((prev) => !prev)}
                disabled={exportingDocx}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-zinc-500" />
                {exportingDocx ? 'Exporting...' : 'Save As / Export'}
                <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
              </button>

              {exportOpen && (
                <div className="absolute right-0 mt-1.5 w-56 rounded-lg border border-zinc-200 bg-white p-1.5 shadow-lg z-40">
                  <button
                    type="button"
                    onClick={handleExportMarkdown}
                    className="flex w-full flex-col rounded-md px-2.5 py-2 text-left hover:bg-zinc-50"
                  >
                    <span className="text-xs font-medium text-zinc-900">
                      Save as Markdown (.md)
                    </span>
                    <span className="text-[11px] text-zinc-500">Clean GitHub-flavored Markdown</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportDocx}
                    className="flex w-full flex-col rounded-md px-2.5 py-2 text-left hover:bg-zinc-50"
                  >
                    <span className="text-xs font-medium text-zinc-900">
                      Save as Word (.docx)
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      Formatted Microsoft Word document
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPdf}
                    className="flex w-full flex-col rounded-md px-2.5 py-2 text-left hover:bg-zinc-50"
                  >
                    <span className="text-xs font-medium text-zinc-900">
                      Save as PDF (.pdf)
                    </span>
                    <span className="text-[11px] text-zinc-500">Print-ready clean layout</span>
                  </button>
                </div>
              )}
            </div>

            {isOwner && (
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share
              </button>
            )}
          </div>
        </div>

        {/* Live Relative Attribution Line */}
        <div className="flex items-center justify-between text-xs text-zinc-500">
          <RelativeTime
            date={lastUpdatedAt}
            editorName={lastEditedBy?.name ?? initialDocument.owner.name}
          />
          {activeViewers.length > 0 && (
            <span className="text-[11px] text-emerald-700">
              {activeViewers.length} {activeViewers.length === 1 ? 'person' : 'people'} viewing
              live
            </span>
          )}
        </div>
      </div>

      {/* Collaborator Note Banner */}
      {shareNote && !noteDismissed && (
        <div className="no-print mt-4 flex items-center justify-between gap-3 rounded-lg border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-xs text-indigo-900">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 shrink-0 text-indigo-600" />
            <span>
              <strong className="font-semibold">Note from {initialDocument.owner.name}:</strong>{' '}
              {shareNote}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setNoteDismissed(true)}
            className="rounded p-1 text-indigo-500 hover:bg-indigo-100 hover:text-indigo-800"
            aria-label="Dismiss note"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Optimistic Concurrency Conflict Banner */}
      {conflictDoc && (
        <div
          role="alert"
          className="mt-4 flex flex-col gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>Updated by another user while you were editing.</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReloadLatest}
              className="rounded-md border border-amber-300 bg-white px-3 py-1.5 font-medium text-amber-900 hover:bg-amber-100"
            >
              Reload Latest
            </button>
            <button
              type="button"
              onClick={() => persistChanges({ forceOverwrite: true })}
              className="rounded-md bg-amber-700 px-3 py-1.5 font-medium text-white hover:bg-amber-800"
            >
              Overwrite Anyway
            </button>
          </div>
        </div>
      )}

      {/* General Error Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="font-medium text-red-600 hover:text-red-800"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Editor + Right Sidebar */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_290px]">
        {/* Editor Surface */}
        <div className="print-surface rounded-xl border border-zinc-200 bg-white shadow-xs">
          {canEdit && editor && (
            <div className="no-print flex flex-wrap items-center gap-1 border-b border-zinc-200 px-3 py-2">
              <ToolbarButton
                active={editor.isActive('bold')}
                onClick={() => editor.chain().focus().toggleBold().run()}
                label="Bold"
              >
                <Bold className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                active={editor.isActive('italic')}
                onClick={() => editor.chain().focus().toggleItalic().run()}
                label="Italic"
              >
                <Italic className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                active={editor.isActive('underline')}
                onClick={() => editor.chain().focus().toggleUnderline().run()}
                label="Underline"
              >
                <UnderlineIcon className="h-3.5 w-3.5" />
              </ToolbarButton>

              <div className="mx-1 h-4 w-px bg-zinc-200" />

              <ToolbarButton
                active={editor.isActive('heading', { level: 1 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
                label="Heading 1"
              >
                <Heading1 className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                active={editor.isActive('heading', { level: 2 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                label="Heading 2"
              >
                <Heading2 className="h-3.5 w-3.5" />
              </ToolbarButton>

              <div className="mx-1 h-4 w-px bg-zinc-200" />

              <ToolbarButton
                active={editor.isActive('bulletList')}
                onClick={() => editor.chain().focus().toggleBulletList().run()}
                label="Bullet List"
              >
                <List className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                active={editor.isActive('orderedList')}
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
                label="Numbered List"
              >
                <ListOrdered className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                active={editor.isActive('taskList')}
                onClick={() => editor.chain().focus().toggleTaskList().run()}
                label="Task Checklist"
              >
                <CheckSquare className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                active={editor.isActive('codeBlock')}
                onClick={() => editor.chain().focus().toggleCodeBlock().run()}
                label="Code Block"
              >
                <Code2 className="h-3.5 w-3.5" />
              </ToolbarButton>

              <div className="mx-1 h-4 w-px bg-zinc-200" />

              <input
                ref={insertFileInputRef}
                type="file"
                accept=".txt,.md,.docx,.pdf,.png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleInsertFile(file);
                }}
              />
              <button
                type="button"
                onClick={() => insertFileInputRef.current?.click()}
                disabled={Boolean(insertingLabel)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50"
                title="Supports .txt, .md, .docx, .pdf & images with text (OCR) up to 5 MB"
              >
                <FileUp className="h-3.5 w-3.5" />
                {insertingLabel ?? 'Insert File'}
              </button>
            </div>
          )}

          {/* Editor Canvas + Floating BubbleMenu + Slash Command Popup */}
          <div ref={editorContainerRef} className="relative px-6 py-6 sm:px-10 sm:py-8">
            <h1 className="print-only-title hidden text-2xl font-bold text-black mb-4">
              {title}
            </h1>
            {editor && (
              <BubbleMenu
                editor={editor}
                className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1 shadow-lg"
              >
                {canEdit && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAiAssist('concise')}
                      disabled={assistingText}
                      className="rounded px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100"
                    >
                      Make Concise
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAiAssist('checklist')}
                      disabled={assistingText}
                      className="rounded px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100"
                    >
                      Convert to Checklist
                    </button>
                    <div className="h-3.5 w-px bg-zinc-200" />
                  </>
                )}
                <button
                  type="button"
                  onClick={handleStartAnchoredComment}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-zinc-800 hover:bg-zinc-100"
                >
                  <MessageSquare className="h-3 w-3" />
                  Comment
                </button>
              </BubbleMenu>
            )}

            <EditorContent editor={editor} />

            {slashOpen && canEdit && (
              <div
                className="absolute z-40 w-64 rounded-lg border border-zinc-200 bg-white p-1.5 shadow-lg"
                style={{ top: slashCoords.top, left: slashCoords.left }}
              >
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Insert Block
                </div>
                {SLASH_COMMANDS.map((cmd, idx) => (
                  <button
                    key={cmd.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applySlashCommand(cmd.id);
                    }}
                    className={`flex w-full flex-col rounded-md px-2.5 py-1.5 text-left transition-colors ${
                      idx === slashIndex
                        ? 'bg-zinc-100 text-zinc-900'
                        : 'text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    <span className="text-xs font-medium">{cmd.label}</span>
                    <span className="text-[11px] text-zinc-500">{cmd.description}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right-Hand Outline, TL;DR & Comments Sidebar */}
        <aside className="no-print space-y-4">
          <div className="flex rounded-xl border border-zinc-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setSidebarTab('outline')}
              className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                sidebarTab === 'outline'
                  ? 'bg-zinc-900 text-white'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Outline &amp; TL;DR
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('comments')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                sidebarTab === 'comments'
                  ? 'bg-zinc-900 text-white'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <MessageSquare className="h-3 w-3" />
              Comments
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                  sidebarTab === 'comments'
                    ? 'bg-white/20 text-white'
                    : 'bg-zinc-100 text-zinc-700'
                }`}
              >
                {comments.length}
              </span>
            </button>
          </div>

          {sidebarTab === 'outline' ? (
            <>
              <div className="rounded-xl border border-zinc-200 bg-white p-4">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Outline
                </h2>
                {outline.length === 0 ? (
                  <p className="mt-2.5 text-xs text-zinc-400">
                    Add H1 or H2 headings to generate a table of contents.
                  </p>
                ) : (
                  <nav className="mt-2.5 space-y-1" aria-label="Document outline">
                    {outline.map((item) => (
                      <button
                        key={`${item.index}-${item.text}`}
                        type="button"
                        onClick={() => handleScrollToHeading(item.index)}
                        className={`block w-full truncate rounded px-2 py-1 text-left text-xs transition-colors hover:bg-zinc-100 ${
                          item.level === 1
                            ? 'font-medium text-zinc-800'
                            : 'pl-4 text-zinc-500'
                        }`}
                      >
                        {item.text}
                      </button>
                    ))}
                  </nav>
                )}
              </div>

              {/* Crystal-Clear TL;DR & Key Takeaways Panel */}
              <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    TL;DR &amp; Key Takeaways
                  </h2>
                  <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                </div>

                <button
                  type="button"
                  onClick={handleGenerateBrief}
                  disabled={generatingBrief}
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 transition-colors disabled:opacity-50"
                >
                  {generatingBrief ? 'Summarizing...' : 'Generate TL;DR & Takeaways'}
                </button>

                {brief && (
                  <div className="space-y-3 pt-1 text-xs">
                    <div>
                      <div className="font-semibold text-zinc-700">Summary</div>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-zinc-600">
                        {brief.tldr.slice(0, 2).map((sentence, idx) => (
                          <li key={idx}>{sentence}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <div className="font-semibold text-zinc-700">Detected Action Items</div>
                      {brief.actionItems.length === 0 ? (
                        <p className="mt-1 text-zinc-400">No action items detected.</p>
                      ) : (
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-zinc-600">
                          {brief.actionItems.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {canEdit && (
                      <button
                        type="button"
                        onClick={handleInsertTldrBanner}
                        className="w-full rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 transition-colors"
                      >
                        Insert TL;DR Banner into Doc
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Document Stats
                </h2>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-zinc-400">Word Count</div>
                    <div className="mt-0.5 font-semibold text-zinc-900">{wordCount}</div>
                  </div>
                  <div>
                    <div className="text-zinc-400">Read Time</div>
                    <div className="mt-0.5 font-semibold text-zinc-900">
                      {readTimeMinutes} min
                    </div>
                  </div>
                </div>

                <div className="border-t border-zinc-100 pt-3">
                  <div className="text-[11px] text-zinc-400">Owner</div>
                  <div className="mt-1 flex items-center gap-2">
                    <UserAvatar
                      name={initialDocument.owner.name}
                      color={initialDocument.owner.avatarColor}
                      size="sm"
                    />
                    <span className="truncate text-xs font-medium text-zinc-800">
                      {initialDocument.owner.name}
                    </span>
                  </div>
                </div>

                <div className="border-t border-zinc-100 pt-3 flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Your Permission</span>
                  <span
                    className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                      role === 'OWNER'
                        ? 'border-zinc-200 bg-zinc-100 text-zinc-800'
                        : role === 'EDITOR'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-amber-200 bg-amber-50 text-amber-700'
                    }`}
                  >
                    {role === 'OWNER' ? 'Owner' : role === 'EDITOR' ? 'Editor' : 'Viewer'}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Review Comments
                </h2>
                <span className="text-[11px] text-zinc-400">
                  {comments.filter((c) => !c.resolved).length} open
                </span>
              </div>

              <form onSubmit={handlePostComment} className="space-y-2">
                {pendingSelectedText && (
                  <div className="flex items-start justify-between gap-2 rounded-md border-l-2 border-amber-400 bg-amber-50/70 px-2.5 py-1.5 text-[11px] text-zinc-700">
                    <span className="line-clamp-2 italic">
                      &ldquo;{pendingSelectedText}&rdquo;
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingSelectedText(null)}
                      className="shrink-0 text-zinc-400 hover:text-zinc-700"
                      aria-label="Clear quoted text"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}

                <textarea
                  value={newCommentBody}
                  onChange={(e) => setNewCommentBody(e.target.value)}
                  placeholder="Add a review comment..."
                  rows={2}
                  maxLength={2000}
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={postingComment || !newCommentBody.trim()}
                  className="w-full rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {postingComment ? 'Posting...' : 'Post Comment'}
                </button>
              </form>

              {commentsLoading ? (
                <div className="py-6 text-center text-xs text-zinc-400">Loading comments...</div>
              ) : comments.length === 0 ? (
                <div className="py-6 text-center text-xs text-zinc-400">
                  No comments yet. Select text or write a comment above.
                </div>
              ) : (
                <ul className="space-y-3">
                  {comments.map((comment) => {
                    const canDelete =
                      comment.authorId === activeUserId ||
                      initialDocument.owner.id === activeUserId;
                    return (
                      <li
                        key={comment.id}
                        className={`rounded-lg border p-3 text-xs ${
                          comment.resolved
                            ? 'border-zinc-200 bg-zinc-50/60 opacity-75'
                            : 'border-zinc-200 bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <UserAvatar
                              name={comment.author.name}
                              color={comment.author.avatarColor}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="truncate font-medium text-zinc-900">
                                {comment.author.name}
                              </div>
                              <div className="text-[10px] text-zinc-400">
                                <RelativeTime date={comment.createdAt} prefix="Posted" />
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleCommentResolved(comment)}
                              title={comment.resolved ? 'Reopen thread' : 'Resolve thread'}
                              className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                            >
                              {comment.resolved ? (
                                <RotateCcw className="h-3.5 w-3.5" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDeleteComment(comment.id)}
                                title="Delete comment"
                                className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {comment.selectedText && (
                          <button
                            type="button"
                            onClick={() => handleScrollToCommentQuote(comment.selectedText!)}
                            className="mt-2 block w-full rounded border-l-2 border-amber-400 bg-amber-50/60 px-2 py-1 text-left text-[11px] italic text-zinc-600 hover:bg-amber-100/60"
                            title="Scroll to quoted text"
                          >
                            &ldquo;{comment.selectedText}&rdquo;
                          </button>
                        )}

                        <p className="mt-2 whitespace-pre-wrap text-zinc-700">{comment.body}</p>

                        {comment.resolved && (
                          <span className="mt-2 inline-block rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                            Resolved
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* History Drawer */}
      {historyOpen && (
        <HistoryDrawer
          documentId={initialDocument.id}
          canRestore={canEdit}
          onClose={() => setHistoryOpen(false)}
          onRestored={(restored) => {
            if (!editor) return;
            setTitle(restored.title);
            latestTitleRef.current = restored.title;
            latestContentRef.current = restored.content;
            expectedUpdatedAtRef.current = restored.updatedAt;
            setLastUpdatedAt(restored.updatedAt);
            editor.commands.setContent(restored.content);
            computeStatsAndOutline(restored.content, editor.getText());
            setSaveStatus('saved');
          }}
        />
      )}

      {/* Share Modal */}
      {shareOpen && isOwner && (
        <ShareModal
          documentId={initialDocument.id}
          ownerId={initialDocument.owner.id}
          allUsers={allUsers}
          shares={shares}
          onClose={() => setShareOpen(false)}
          onSharesChanged={setShares}
        />
      )}
    </div>
  );
}

function ToolbarButton({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`rounded-md p-1.5 transition-colors ${
        active
          ? 'bg-zinc-900 text-white'
          : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
      }`}
    >
      {children}
    </button>
  );
}
