import type { Anchor, LocatedPosition, Position } from '../../contracts/types';

export const CONTEXT_CHARS = 40;

export function findAll(content: string, quote: string): number[] {
  if (!quote) return [];
  const found: number[] = [];
  let index = content.indexOf(quote);
  while (index !== -1) {
    found.push(index);
    index = content.indexOf(quote, index + Math.max(1, quote.length));
  }
  return found;
}

export function toPosition(content: string, offset: number): Position {
  const clamped = Math.max(0, Math.min(offset, content.length));
  let line = 0;
  let lineStart = 0;
  for (let i = 0; i < clamped; i += 1) {
    if (content[i] === '\n') {
      line += 1;
      lineStart = i + 1;
    }
  }
  return { line, column: clamped - lineStart };
}

export function context(content: string, from: number, to: number, radius = CONTEXT_CHARS): string {
  const start = Math.max(0, from - radius);
  const end = Math.min(content.length, to + radius);
  return `${content.slice(start, from)}«${content.slice(from, to)}»${content.slice(to, end)}`;
}

export function makeAnchor(
  content: string,
  from: number,
  to: number,
  contentHash: string,
  snapshotHash = '',
): Anchor {
  return {
    from,
    to,
    quote: content.slice(from, to),
    prefix: content.slice(Math.max(0, from - CONTEXT_CHARS), from),
    suffix: content.slice(to, Math.min(content.length, to + CONTEXT_CHARS)),
    contentHash,
    snapshotHash,
  };
}

export function isInCodeBlock(content: string, offset: number): boolean {
  let fences = 0;
  const before = content.slice(0, Math.max(0, offset));
  for (const line of before.split('\n')) {
    if (/^\s*```/.test(line)) fences += 1;
  }
  return fences % 2 === 1;
}

export function toLocated(file: string, content: string, from: number, to: number): LocatedPosition {
  const start = toPosition(content, from);
  const end = toPosition(content, to);
  return {
    file,
    path: file,
    from,
    to,
    line: start.line,
    column: start.column,
    endLine: end.line,
    endColumn: end.column,
    context: context(content, from, to),
  };
}
