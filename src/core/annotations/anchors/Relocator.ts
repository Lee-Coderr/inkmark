import type { CommentThread, RelocationResult } from '../../contracts/types';
import type { DiffPort, HashPort } from '../../contracts/ports';

const MAX_SIMILARITY_CHARS = 1200;

export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const left = a.slice(0, MAX_SIMILARITY_CHARS);
  const right = b.slice(0, MAX_SIMILARITY_CHARS);
  const rows = left.length + 1;
  const cols = right.length + 1;
  const table = new Uint16Array(rows * cols);
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      table[i * cols + j] =
        left[i - 1] === right[j - 1]
          ? table[(i - 1) * cols + (j - 1)] + 1
          : Math.max(table[(i - 1) * cols + j], table[i * cols + (j - 1)]);
    }
  }
  return (2 * table[rows * cols - 1]) / (left.length + right.length);
}

export interface RelocateParams {
  thread: CommentThread;
  oldContent: string;
  newContent: string;
  hash: HashPort;
  diff: DiffPort;
  matchDistance: number;
  adaptThreshold: number;
}

export function relocateAnchor(params: RelocateParams): RelocationResult {
  const { thread, oldContent, newContent, hash, diff, matchDistance, adaptThreshold } = params;
  const anchor = thread.anchor;

  if (
    hash.hash(newContent) === anchor.contentHash &&
    anchor.from >= 0 &&
    anchor.to <= newContent.length &&
    newContent.slice(anchor.from, anchor.to) === anchor.quote
  ) {
    return { from: anchor.from, to: anchor.to, score: 1, orphaned: false };
  }

  let from = -1;
  let to = -1;
  if (oldContent) {
    let oldPos = 0;
    let newPos = 0;
    for (const op of diff.diff(oldContent, newContent)) {
      const length = op.text.length;
      if (op.type === 'equal') {
        const start = Math.max(oldPos, anchor.from);
        const end = Math.min(oldPos + length, anchor.to);
        if (start < end) {
          const mappedStart = newPos + (start - oldPos);
          const mappedEnd = newPos + (end - oldPos);
          from = from < 0 ? mappedStart : Math.min(from, mappedStart);
          to = Math.max(to, mappedEnd);
        }
        oldPos += length;
        newPos += length;
      } else if (op.type === 'delete') {
        oldPos += length;
      } else {
        newPos += length;
      }
    }
  }

  const matched = diff.match(newContent, anchor.quote, anchor.from);
  if (from < 0 && matched >= 0) {
    from = matched;
    to = matched + anchor.quote.length;
  }
  if (from < 0) {
    return { from: anchor.from, to: anchor.to, score: 0, orphaned: true };
  }

  from = Math.max(0, Math.min(from, newContent.length));
  to = Math.max(from + 1, Math.min(to, newContent.length));
  const retained = similarity(newContent.slice(from, to), anchor.quote);
  const nearMatch = matched >= 0 && Math.abs(matched - from) <= Math.max(20, matchDistance) ? 0.15 : 0;
  const score = Math.min(1, retained + nearMatch);

  return {
    from,
    to,
    score,
    orphaned: score < adaptThreshold,
  };
}
