import type { CommunityItem } from '../types/app';

export type PendingCommunityAction =
  | {
      id: string;
      kind: 'join';
      itemId: string;
      leave: boolean;
      queuedAt: string;
    }
  | {
      id: string;
      kind: 'create';
      payload: Omit<CommunityItem, 'id' | 'createdAt' | 'count' | 'joined'>;
      queuedAt: string;
    };

export const COMMUNITY_QUEUE_KEY = 'gonullere_sifa_community_queue_v1';

export function loadCommunityQueue(): PendingCommunityAction[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COMMUNITY_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCommunityQueue(queue: PendingCommunityAction[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (queue.length === 0) {
      window.localStorage.removeItem(COMMUNITY_QUEUE_KEY);
    } else {
      window.localStorage.setItem(COMMUNITY_QUEUE_KEY, JSON.stringify(queue));
    }
  } catch {
    // ignore quota errors
  }
}

export function enqueueCommunityAction(
  queue: PendingCommunityAction[],
  action: PendingCommunityAction
): PendingCommunityAction[] {
  if (action.kind === 'join') {
    const existingIdx = queue.findIndex(
      (q) => q.kind === 'join' && q.itemId === action.itemId
    );
    if (existingIdx !== -1) {
      const existing = queue[existingIdx];
      // Toggling back to original server state cancels out the queued toggle
      if (existing.kind === 'join' && existing.leave !== action.leave) {
        return queue.filter((_, idx) => idx !== existingIdx);
      }
      return queue;
    }
  }
  return [...queue, action];
}

/**
 * Reconciles server community items with pending offline deltas using
 * non-destructive max-count / pending-delta conflict resolution.
 */
export function mergeCommunityWithQueue(
  serverItems: CommunityItem[],
  joinedIds: string[],
  queue: PendingCommunityAction[]
): CommunityItem[] {
  const joinMap = new Map<string, boolean>();
  for (const id of joinedIds) {
    joinMap.set(id, true);
  }
  const deltaMap = new Map<string, number>();

  for (const act of queue) {
    if (act.kind === 'join') {
      joinMap.set(act.itemId, !act.leave);
      deltaMap.set(act.itemId, (deltaMap.get(act.itemId) || 0) + (act.leave ? -1 : 1));
    }
  }

  const merged = serverItems.map((item) => ({
    ...item,
    count: Math.max(0, item.count + (deltaMap.get(item.id) || 0)),
    joined: joinMap.get(item.id) ?? Boolean(item.joined),
  }));

  const localCreates: CommunityItem[] = queue
    .filter((q): q is Extract<PendingCommunityAction, { kind: 'create' }> => q.kind === 'create')
    .map((q) => ({
      id: q.id,
      type: q.payload.type,
      author: q.payload.author,
      title: q.payload.title,
      description: q.payload.description,
      count: 1,
      ...(q.payload.target ? { target: q.payload.target } : {}),
      joined: true,
      createdAt: q.queuedAt,
    }));

  return [...localCreates, ...merged];
}
