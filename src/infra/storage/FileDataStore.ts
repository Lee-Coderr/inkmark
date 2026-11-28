import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { DataStorePort } from '../../core/contracts/ports';

const ALLOWED_KEYS = new Set(['settings', 'files', 'threads']);

export class FileDataStore implements DataStorePort {
  private chain: Promise<unknown> = Promise.resolve();

  constructor(private readonly pluginDir: string) {}

  private get dataDir(): string {
    return path.join(this.pluginDir, 'data');
  }

  private target(key: string): string {
    if (!ALLOWED_KEYS.has(key)) throw new Error(`unknown data section: ${key}`);
    return path.join(this.dataDir, `${key}.json`);
  }

  async init(): Promise<void> {
    await fs.mkdir(this.dataDir, { recursive: true });
  }

  async readSection<T>(key: string): Promise<T | null> {
    try {
      const raw = await fs.readFile(this.target(key), 'utf8');
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async writeSection(key: string, value: unknown): Promise<void> {
    const target = this.target(key);
    const run = this.chain.then(async () => {
      await fs.mkdir(this.dataDir, { recursive: true });
      const temporary = `${target}.tmp`;
      await fs.writeFile(temporary, JSON.stringify(value, null, 2), 'utf8');
      await fs.rename(temporary, target);
    });
    this.chain = run.catch(() => undefined);
    return run;
  }
}
