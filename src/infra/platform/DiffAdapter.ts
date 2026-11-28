import DiffMatchPatch from 'diff-match-patch';
import type { DiffOp, DiffPort } from '../../core/contracts/ports';

export class DiffAdapter implements DiffPort {
  private readonly engine = new DiffMatchPatch();

  match(text: string, pattern: string, loc: number): number {
    if (!pattern) return -1;
    const usable = pattern.length > 256 ? pattern.slice(0, 256) : pattern;
    try {
      return this.engine.match_main(text, usable, Math.max(0, loc));
    } catch {
      return -1;
    }
  }

  diff(oldText: string, newText: string): DiffOp[] {
    const raw = this.engine.diff_main(oldText, newText);
    this.engine.diff_cleanupSemantic(raw);
    return raw.map(([type, text]) => ({
      type: type === 0 ? 'equal' : type === -1 ? 'delete' : 'insert',
      text,
    })) as DiffOp[];
  }
}
