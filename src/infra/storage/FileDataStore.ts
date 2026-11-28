import type { DataAdapter } from 'obsidian';
import type { DataStorePort } from '../../core/contracts/ports';

const ALLOWED_KEYS = new Set(['settings', 'files', 'threads']);

export class FileDataStore implements DataStorePort {
  private chain: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly adapter: DataAdapter,
    private readonly dataDir: string,
  ) {}

  private target(key: string): string {
    if (!ALLOWED_KEYS.has(key)) throw new Error(`unknown data section: ${key}`);
    return `${this.dataDir}/${key}.json`;
  }

  async init(): Promise<void> {
    if (!(await this.adapter.exists(this.dataDir))) await this.adapter.mkdir(this.dataDir);
  }

  async readSection<T>(key: string): Promise<T | null> {
    try {
      const raw = await this.adapter.read(this.target(key));
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async writeSection(key: string, value: unknown): Promise<void> {
    const target = this.target(key);
    const run = this.chain.then(async () => {
      if (!(await this.adapter.exists(this.dataDir))) await this.adapter.mkdir(this.dataDir);
      const temporary = `${target}.tmp`;
      await this.adapter.write(temporary, JSON.stringify(value, null, 2));
      if (await this.adapter.exists(target)) await this.adapter.remove(target);
      await this.adapter.rename(temporary, target);
    });
    this.chain = run.catch(() => undefined);
    return run;
  }
}
