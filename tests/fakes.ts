import type { DiffOp, DataStorePort, DiffPort, FileContentPort, HashPort, LoggerPort } from '../src/core/contracts/ports';
import { AppError } from '../src/core/contracts/errors';

export class SimpleHash implements HashPort {
  hash(text: string): string {
    let value = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
      value ^= text.charCodeAt(i);
      value = Math.imul(value, 16777619);
    }
    return (value >>> 0).toString(16);
  }
}

export class SilentLogger implements LoggerPort {
  debug(): void {}
  info(): void {}
  warn(): void {}
  error(): void {}
}

export class MemoryDataStore implements DataStorePort {
  sections = new Map<string, unknown>();
  writes = 0;

  async readSection<T>(key: string): Promise<T | null> {
    return (this.sections.get(key) as T) ?? null;
  }

  async writeSection(key: string, value: unknown): Promise<void> {
    this.writes += 1;
    this.sections.set(key, value);
  }
}

export class MemoryFiles implements FileContentPort {
  constructor(public readonly files: Map<string, string>) {}

  async read(file: string): Promise<string | null> {
    return this.files.get(file) ?? null;
  }

  async listMarkdownFiles(): Promise<string[]> {
    return Array.from(this.files.keys()).filter((file) => file.endsWith('.md'));
  }

  async renameFile(oldPath: string, newPath: string): Promise<void> {
    const content = this.files.get(oldPath);
    if (content === undefined) throw new AppError('NOT_FOUND', 'file not found');
    this.files.delete(oldPath);
    this.files.set(newPath, content);
  }

  async deleteFile(file: string): Promise<void> {
    this.files.delete(file);
  }
}

export class FakeDiff implements DiffPort {
  match(text: string, pattern: string): number {
    return text.indexOf(pattern);
  }

  diff(oldText: string, newText: string): DiffOp[] {
    let prefix = 0;
    while (prefix < oldText.length && prefix < newText.length && oldText[prefix] === newText[prefix]) prefix += 1;
    let suffix = 0;
    while (
      suffix < oldText.length - prefix &&
      suffix < newText.length - prefix &&
      oldText[oldText.length - 1 - suffix] === newText[newText.length - 1 - suffix]
    ) suffix += 1;
    const ops: DiffOp[] = [];
    if (prefix > 0) ops.push({ type: 'equal', text: oldText.slice(0, prefix) });
    const oldMiddle = oldText.slice(prefix, oldText.length - suffix);
    const newMiddle = newText.slice(prefix, newText.length - suffix);
    if (oldMiddle) ops.push({ type: 'delete', text: oldMiddle });
    if (newMiddle) ops.push({ type: 'insert', text: newMiddle });
    if (suffix > 0) ops.push({ type: 'equal', text: oldText.slice(oldText.length - suffix) });
    return ops;
  }
}
