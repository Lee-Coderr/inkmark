export type ThreadStatus = 'open' | 'done' | 'invalid';
export type CommentRole = 'user' | 'ai';
export type UnderlineStyle = 'background' | 'underline';
export type UiLanguage = 'en' | 'zh';
export type SelectionKind = 'text' | 'table-cell' | 'table-cross-cell' | 'code-block' | 'unknown';
export type SourceMode = 'source' | 'live-preview' | 'reading';

export interface CellAnchor {
  row: number;
  col: number;
  offset: number;
  text: string;
}

export interface TableAnchor {
  from: number;
  to: number;
  fingerprint: string;
}

export interface SelectionMeta {
  kind: SelectionKind;
  sourceMode: SourceMode;
  fragments?: string[];
  cells?: CellAnchor[];
  table?: TableAnchor;
}

export interface FileRef {
  id: string;
  path: string;
  hash: string;
  content: string;
  updatedAt: string;
}

export interface Anchor {
  from: number;
  to: number;
  quote: string;
  prefix: string;
  suffix: string;
  contentHash: string;
  snapshotHash: string;
}

export interface CommentEntry {
  id: string;
  text: string;
  role: CommentRole;
  createdAt: string;
}

export interface CommentThread {
  id: string;
  fileId: string;
  anchor: Anchor;
  status: ThreadStatus;
  color: string;
  createdAt: string;
  updatedAt: string;
  entries: CommentEntry[];
  selection?: SelectionMeta;
}

export interface ThreadQuery {
  status?: ThreadStatus[];
  role?: CommentRole[];
  includeEmpty?: boolean;
  file?: string;
  q?: string;
  color?: string;
  colors?: string[];
  limit?: number;
}

export interface Position {
  line: number;
  column: number;
}

export interface LocatedPosition {
  file: string;
  path: string;
  from: number;
  to: number;
  line: number;
  column: number;
  endLine: number;
  endColumn: number;
  context: string;
}

export interface ThreadResult extends LocatedPosition {
  id: string;
  fileId: string;
  quote: string;
  status: ThreadStatus;
  color: string;
  role: CommentRole;
  entries: CommentEntry[];
  orphaned: boolean;
  selection?: SelectionMeta;
}

export interface CreateThreadInput {
  file: string;
  from: number;
  to: number;
  quote: string;
  comment?: string;
  color: string;
  role?: CommentRole;
  selection?: SelectionMeta;
}

export interface InkMarkSettings {
  serverEnabled: boolean;
  port: number;
  basePath: string;
  token: string;
  defaultColor: string;
  underlineStyle: UnderlineStyle;
  language: UiLanguage;
  matchDistance: number;
  adaptThreshold: number;
}

export interface RelocationResult {
  from: number;
  to: number;
  score: number;
  orphaned: boolean;
}
