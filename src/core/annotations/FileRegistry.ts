import type { FileRef } from '../contracts/types';
import type { DataStorePort, FileContentPort, HashPort, LoggerPort } from '../contracts/ports';

interface FileData {
  version: number;
  items: FileRef[];
}

const VERSION = 1;

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export class FileRegistry {
  private items: FileRef[] = [];
  private chain: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly store: DataStorePort,
    private readonly files: FileContentPort,
    private readonly hasher: HashPort,
    private readonly logger: LoggerPort,
  ) {}

  async load(): Promise<void> {
    const data = await this.store.readSection<FileData>('files');
    if (data && data.version === 1 && Array.isArray(data.items)) this.items = data.items;
  }

  list(): FileRef[] {
    return this.items.slice();
  }

  getByPath(path: string): FileRef | undefined {
    return this.items.find((item) => item.path === path);
  }

  getById(id: string): FileRef | undefined {
    return this.items.find((item) => item.id === id);
  }

  private transact<T>(mutator: (items: FileRef[]) => T): Promise<T> {
    const run = this.chain.then(async () => {
      const items = this.items.map((item) => ({ ...item }));
      const result = mutator(items);
      await this.store.writeSection('files', { version: VERSION, items });
      this.items = items;
      return result;
    });
    this.chain = run.catch((error) => {
      this.logger.error('file registry write failed', error);
      return undefined;
    });
    return run;
  }

  async ensure(path: string, content: string): Promise<FileRef> {
    const hash = this.hasher.hash(content);
    return this.transact((items) => {
      let ref = items.find((item) => item.path === path);
      if (!ref) {
        ref = { id: newId(), path, hash, content, updatedAt: new Date().toISOString() };
        items.push(ref);
        return { ...ref };
      }
      if (ref.hash !== hash) {
        ref.hash = hash;
        ref.content = content;
        ref.updatedAt = new Date().toISOString();
      }
      return { ...ref };
    });
  }

  async rename(oldPath: string, newPath: string): Promise<void> {
    await this.transact((items) => {
      const ref = items.find((item) => item.path === oldPath);
      if (ref) {
        ref.path = newPath;
        ref.updatedAt = new Date().toISOString();
      }
    });
  }

  async remove(path: string): Promise<void> {
    await this.transact((items) => {
      const index = items.findIndex((item) => item.path === path);
      if (index >= 0) items.splice(index, 1);
    });
  }

  async syncFromVault(): Promise<void> {
    const paths = await this.files.listMarkdownFiles();
    for (const path of paths) {
      const content = await this.files.read(path);
      if (content !== null) await this.ensure(path, content);
    }
  }
}
