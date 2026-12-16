import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { DocumentEditorClient } from '@/components/DocumentEditorClient';
import { getActiveUser, getAllUsers } from '@/lib/auth';
import { getDocumentWithAccess } from '@/lib/permissions';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function DocumentPage({ params }: PageProps) {
  const { id } = await params;
  const [activeUser, allUsers] = await Promise.all([getActiveUser(), getAllUsers()]);
  const access = await getDocumentWithAccess(prisma, id, activeUser.id);

  if (access.status === 'NOT_FOUND') {
    notFound();
  }

  if (access.status === 'FORBIDDEN' || !access.document || !access.role) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-zinc-900">403 — Access Denied</h1>
        <p className="mt-1.5 text-sm text-zinc-500">
          Signed in as <strong>{activeUser.name}</strong>, who does not have permission to view
          this document.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
        >
          Return to Dashboard
        </Link>
      </div>
    );
  }

  const doc = access.document;

  return (
    <DocumentEditorClient
      initialDocument={{
        id: doc.id,
        title: doc.title,
        content: doc.content,
        icon: doc.icon,
        starred: doc.starred,
        updatedAt: doc.updatedAt.toISOString(),
        createdAt: doc.createdAt.toISOString(),
        owner: doc.owner,
        lastEditedBy: doc.lastEditedBy,
        shares: doc.shares.map((s) => ({
          id: s.id,
          userId: s.userId,
          role: s.role,
          note: s.note,
          user: s.user,
        })),
      }}
      role={access.role}
      shareNote={access.shareNote}
      allUsers={allUsers}
      activeUserId={activeUser.id}
    />
  );
}
