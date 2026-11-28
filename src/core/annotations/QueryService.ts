import type { CommentThread, ThreadQuery } from '../contracts/types';

export function isEmptyThread(thread: CommentThread): boolean {
  return thread.entries.length === 0 || thread.entries.every((entry) => entry.text.trim() === '');
}

export function threadRole(thread: CommentThread): 'user' | 'ai' {
  return thread.entries[0]?.role ?? 'user';
}

export function queryThreads(
  threads: CommentThread[],
  query: ThreadQuery = {},
  resolvePath?: (fileId: string) => string,
): CommentThread[] {
  const q = query.q?.trim().toLowerCase() ?? '';
  const filtered = threads.filter((thread) => {
    if (query.status && query.status.length > 0 && !query.status.includes(thread.status)) return false;
    if (query.color && thread.color !== query.color) return false;
    if (query.colors && !query.colors.includes(thread.color)) return false;
    if (query.role && query.role.length > 0) {
      const roles = thread.entries.map((entry) => entry.role);
      if (!query.role.some((role) => roles.includes(role))) return false;
    }
    if (!query.includeEmpty && isEmptyThread(thread)) return false;
    if (query.file) {
      const path = resolvePath?.(thread.fileId) ?? thread.fileId;
      if (path !== query.file && thread.fileId !== query.file) return false;
    }
    if (q) {
      const path = resolvePath?.(thread.fileId) ?? '';
      const text = thread.entries.map((entry) => entry.text).join(' ').toLowerCase();
      if (!text.includes(q) && !thread.anchor.quote.toLowerCase().includes(q) && !path.toLowerCase().includes(q)) {
        return false;
      }
    }
    return true;
  });

  filtered.sort((a, b) => {
    const left = resolvePath?.(a.fileId) ?? a.fileId;
    const right = resolvePath?.(b.fileId) ?? b.fileId;
    return left.localeCompare(right, 'zh-CN') || a.anchor.from - b.anchor.from;
  });
  const limit = Math.min(Math.max(query.limit ?? 200, 0), 1000);
  return filtered.slice(0, limit);
}
