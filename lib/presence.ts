export interface ActiveViewer {
  userId: string;
  name: string;
  avatarColor: string;
  lastSeenAt: number;
}

const PRESENCE_TTL_MS = 10_000;

const globalForPresence = globalThis as unknown as {
  docPresence: Map<string, Map<string, ActiveViewer>> | undefined;
};

const presenceStore =
  globalForPresence.docPresence ?? new Map<string, Map<string, ActiveViewer>>();

if (process.env.NODE_ENV !== 'production') {
  globalForPresence.docPresence = presenceStore;
}

function pruneAndList(documentId: string): ActiveViewer[] {
  const docMap = presenceStore.get(documentId);
  if (!docMap) return [];

  const cutoff = Date.now() - PRESENCE_TTL_MS;
  const active: ActiveViewer[] = [];

  for (const [uid, viewer] of docMap.entries()) {
    if (viewer.lastSeenAt < cutoff) {
      docMap.delete(uid);
    } else {
      active.push(viewer);
    }
  }

  return active.sort((a, b) => b.lastSeenAt - a.lastSeenAt);
}

export function touchPresence(
  documentId: string,
  user: { id: string; name: string; avatarColor: string }
): ActiveViewer[] {
  let docMap = presenceStore.get(documentId);
  if (!docMap) {
    docMap = new Map<string, ActiveViewer>();
    presenceStore.set(documentId, docMap);
  }

  docMap.set(user.id, {
    userId: user.id,
    name: user.name,
    avatarColor: user.avatarColor,
    lastSeenAt: Date.now(),
  });

  return pruneAndList(documentId);
}

export function getActiveViewers(documentId: string): ActiveViewer[] {
  return pruneAndList(documentId);
}
