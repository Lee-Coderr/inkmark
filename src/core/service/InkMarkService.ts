import { AppError } from '../contracts/errors';
import type {
  CommentRole,
  CommentThread,
  CreateThreadInput,
  ThreadQuery,
  ThreadResult,
  ThreadStatus,
} from '../contracts/types';
import type { FileContentPort } from '../contracts/ports';
import { FileRegistry } from '../annotations/FileRegistry';
import { ThreadService } from '../annotations/ThreadService';
import { threadRole } from '../annotations/QueryService';
import { toLocated } from '../annotations/anchors/TextLocator';
import { inferCellAnchors } from '../annotations/anchors/TableSelection';

export class InkMarkService {
  constructor(
    private readonly threads: ThreadService,
    private readonly registry: FileRegistry,
    private readonly files: FileContentPort,
  ) {}

  async list(query: ThreadQuery = {}): Promise<ThreadResult[]> {
    const results: ThreadResult[] = [];
    for (const thread of this.threads.list(query)) {
      const result = await this.toResult(thread);
      if (result) results.push(result);
    }
    return results;
  }

  async listForApi(query: ThreadQuery): Promise<ThreadResult[]> {
    return this.list({
      ...query,
      status: query.status ?? ['open'],
      includeEmpty: query.includeEmpty ?? false,
    });
  }

  async get(id: string): Promise<ThreadResult | null> {
    const thread = this.threads.get(id);
    return thread ? await this.toResult(thread) : null;
  }

  async create(input: CreateThreadInput): Promise<ThreadResult> {
    const thread = await this.threads.create(input);
    const result = await this.toResult(thread);
    if (!result) throw new AppError('INTERNAL', 'thread could not be read back');
    return result;
  }

  async append(id: string, text: string, role: CommentRole = 'user'): Promise<ThreadResult> {
    await this.threads.append(id, text, role);
    const result = await this.get(id);
    if (!result) throw new AppError('INTERNAL', 'thread could not be read back');
    return result;
  }

  async updateStatus(id: string, status: ThreadStatus): Promise<ThreadResult> {
    await this.threads.updateStatus(id, status);
    const result = await this.get(id);
    if (!result) throw new AppError('INTERNAL', 'thread could not be read back');
    return result;
  }

  async setColor(id: string, color: string): Promise<ThreadResult> {
    await this.threads.setColor(id, color);
    const result = await this.get(id);
    if (!result) throw new AppError('INTERNAL', 'thread could not be read back');
    return result;
  }

  async remove(id: string): Promise<void> {
    await this.threads.remove(id);
  }

  listFiles(): Array<{ id: string; path: string }> {
    return this.registry
      .list()
      .map((ref) => ({ id: ref.id, path: ref.path }))
      .sort((a, b) => a.path.localeCompare(b.path, 'zh-CN'));
  }

  private async toResult(thread: CommentThread): Promise<ThreadResult | null> {
    const ref = this.registry.getById(thread.fileId);
    if (!ref) return null;
    const content = (await this.files.read(ref.path)) ?? ref.content;
    const from = Math.max(0, Math.min(thread.anchor.from, content.length));
    const to = Math.max(from + 1, Math.min(thread.anchor.to, content.length));
    const selection =
      thread.selection?.kind.startsWith('table') && !thread.selection.cells?.length
        ? {
            ...thread.selection,
            cells: inferCellAnchors(content, from, to),
          }
        : thread.selection;
    return {
      ...toLocated(ref.path, content, from, to),
      id: thread.id,
      fileId: thread.fileId,
      quote: thread.anchor.quote,
      status: thread.status,
      color: thread.color,
      role: threadRole(thread),
      entries: thread.entries,
      orphaned: thread.status === 'invalid',
      selection,
    };
  }
}
