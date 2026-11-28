import { AppError, validateVaultPath } from '../contracts/errors';
import type {
  CommentEntry,
  CommentRole,
  CommentThread,
  CreateThreadInput,
  InkMarkSettings,
  ThreadQuery,
  ThreadStatus,
} from '../contracts/types';
import type {
  DataStorePort,
  DiffPort,
  FileContentPort,
  HashPort,
  LoggerPort,
} from '../contracts/ports';
import { FileRegistry } from './FileRegistry';
import { makeAnchor } from './anchors/TextLocator';
import { relocateAnchor } from './anchors/Relocator';
import { isEmptyThread, queryThreads } from './QueryService';

interface ThreadData {
  version: number;
  items: CommentThread[];
}

const VERSION = 1;

export type ChangeKind = 'reset' | 'created' | 'updated' | 'deleted' | 'relocated';

export interface ChangeEvent {
  kind: ChangeKind;
  ids: string[];
  file?: string;
}

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export class ThreadService {
  private items: CommentThread[] = [];
  private chain: Promise<unknown> = Promise.resolve();
  private listeners = new Set<(event: ChangeEvent) => void>();

  constructor(
    private readonly store: DataStorePort,
    private readonly registry: FileRegistry,
    private readonly files: FileContentPort,
    private readonly hasher: HashPort,
    private readonly diff: DiffPort,
    private readonly logger: LoggerPort,
    private readonly settings: () => InkMarkSettings,
  ) {}

  async load(): Promise<void> {
    const data = await this.store.readSection<ThreadData>('threads');
    if (data && data.version !== VERSION) {
      throw new AppError('UNSUPPORTED_VERSION', 'unsupported thread data version');
    }
    this.items = data && Array.isArray(data.items) ? data.items : [];
    this.emit('reset');
  }

  snapshot(): CommentThread[] {
    return this.items.slice();
  }

  get(id: string): CommentThread | undefined {
    return this.items.find((thread) => thread.id === id);
  }

  list(query: ThreadQuery = {}): CommentThread[] {
    return queryThreads(this.items, query, (fileId) => this.registry.getById(fileId)?.path ?? fileId);
  }

  isEmpty(thread: CommentThread): boolean {
    return isEmptyThread(thread);
  }

  onChange(listener: (event: ChangeEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(kind: ChangeKind, ids: string[] = [], file?: string): void {
    for (const listener of this.listeners) {
      try {
        listener({ kind, ids, file });
      } catch (error) {
        this.logger.error('change listener failed', error);
      }
    }
  }

  private transact<T>(kind: ChangeKind, mutator: (items: CommentThread[], ids: string[]) => T): Promise<T> {
    const run = this.chain.then(async () => {
      const items = this.items.map((thread) => ({
        ...thread,
        anchor: { ...thread.anchor },
        entries: thread.entries.map((entry) => ({ ...entry })),
      }));
      const ids: string[] = [];
      const result = mutator(items, ids);
      await this.store.writeSection('threads', { version: VERSION, items });
      this.items = items;
      this.emit(kind, ids);
      return result;
    });
    this.chain = run.catch((error) => {
      this.logger.error('thread write failed', error);
      return undefined as T;
    });
    return run;
  }

  async create(input: CreateThreadInput): Promise<CommentThread> {
    validateVaultPath(input.file);
    const content = await this.files.read(input.file);
    if (content === null) throw new AppError('NOT_FOUND', 'file not found');
    if (!Number.isInteger(input.from) || !Number.isInteger(input.to) || input.from < 0 || input.to <= input.from || input.to > content.length) {
      throw new AppError('BAD_REQUEST', 'invalid selection range');
    }
    const fileRef = await this.registry.ensure(input.file, content);
    const now = new Date().toISOString();
    const entry: CommentEntry = {
      id: newId('e'),
      text: input.comment ?? '',
      role: input.role ?? 'user',
      createdAt: now,
    };
    const thread: CommentThread = {
      id: newId('t'),
      fileId: fileRef.id,
      anchor: {
        ...makeAnchor(content, input.from, input.to, this.hasher.hash(content)),
        snapshotHash: fileRef.hash,
      },
      status: 'open',
      color: input.color,
      createdAt: now,
      updatedAt: now,
      entries: [entry],
      selection: input.selection,
    };
    return this.transact('created', (items) => {
      items.push(thread);
      return thread;
    });
  }

  async append(id: string, text: string, role: CommentRole = 'user'): Promise<CommentThread> {
    if (!text.trim()) throw new AppError('BAD_REQUEST', 'comment text is required');
    return this.transact('updated', (items, ids) => {
      const thread = items.find((item) => item.id === id);
      if (!thread) throw new AppError('NOT_FOUND', 'thread not found');
      thread.entries.push({ id: newId('e'), text: text.trim(), role, createdAt: new Date().toISOString() });
      thread.updatedAt = new Date().toISOString();
      ids.push(id);
      return thread;
    });
  }

  async updateStatus(id: string, status: ThreadStatus): Promise<CommentThread> {
    return this.transact('updated', (items, ids) => {
      const thread = items.find((item) => item.id === id);
      if (!thread) throw new AppError('NOT_FOUND', 'thread not found');
      thread.status = status;
      thread.updatedAt = new Date().toISOString();
      ids.push(id);
      return thread;
    });
  }

  async setColor(id: string, color: string): Promise<CommentThread> {
    return this.transact('updated', (items, ids) => {
      const thread = items.find((item) => item.id === id);
      if (!thread) throw new AppError('NOT_FOUND', 'thread not found');
      thread.color = color;
      thread.updatedAt = new Date().toISOString();
      ids.push(id);
      return thread;
    });
  }

  async remove(id: string): Promise<void> {
    await this.transact('deleted', (items, ids) => {
      const index = items.findIndex((item) => item.id === id);
      if (index === -1) throw new AppError('NOT_FOUND', 'thread not found');
      ids.push(id);
      items.splice(index, 1);
    });
  }

  async removeByFile(fileId: string): Promise<void> {
    await this.transact('deleted', (items, ids) => {
      for (let i = items.length - 1; i >= 0; i -= 1) {
        if (items[i].fileId === fileId) {
          ids.push(items[i].id);
          items.splice(i, 1);
        }
      }
    });
  }

  async relocate(file: string, newContent: string): Promise<string[]> {
    const ref = this.registry.getByPath(file);
    if (!ref) return [];
    const settings = this.settings();
    const candidates = this.items.filter((thread) => thread.fileId === ref.id);
    const results = candidates.map((thread) =>
      relocateAnchor({
        thread,
        oldContent: ref.content,
        newContent,
        hash: this.hasher,
        diff: this.diff,
        matchDistance: settings.matchDistance,
        adaptThreshold: settings.adaptThreshold,
      }),
    );
    const changed = candidates.some((thread, index) => {
      const result = results[index];
      return (
        thread.anchor.from !== result.from ||
        thread.anchor.to !== result.to ||
        (result.orphaned && thread.status !== 'invalid') ||
        (!result.orphaned && thread.status === 'invalid')
      );
    });
    if (!changed) return [];
    await this.registry.ensure(file, newContent);
    return this.transact(
      'relocated',
      (items, ids) => {
        candidates.forEach((candidate, index) => {
          const thread = items.find((item) => item.id === candidate.id);
          const result = results[index];
          if (!thread || !result) return;
          thread.anchor.from = result.from;
          thread.anchor.to = result.to;
          thread.status = result.orphaned ? 'invalid' : 'open';
          thread.updatedAt = new Date().toISOString();
          ids.push(thread.id);
        });
        return ids;
      },
    );
  }
}
