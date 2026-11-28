export interface DataStorePort {
  readSection<T>(key: string): Promise<T | null>;
  writeSection(key: string, value: unknown): Promise<void>;
}

export interface DiffOp {
  type: 'equal' | 'delete' | 'insert';
  text: string;
}

export interface DiffPort {
  match(text: string, pattern: string, loc: number): number;
  diff(oldText: string, newText: string): DiffOp[];
}

export interface FileContentPort {
  read(file: string): Promise<string | null>;
  listMarkdownFiles(): Promise<string[]>;
  renameFile(oldPath: string, newPath: string): Promise<void>;
  deleteFile(file: string): Promise<void>;
}

export interface HashPort {
  hash(text: string): string;
}

export interface LoggerPort {
  debug(message: string, context?: unknown): void;
  info(message: string, context?: unknown): void;
  warn(message: string, context?: unknown): void;
  error(message: string, context?: unknown): void;
}

export interface NavigationPort {
  openAt(file: string, from: number, to: number): Promise<void>;
}
