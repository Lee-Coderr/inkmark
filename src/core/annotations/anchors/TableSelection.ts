import type { CellAnchor, SelectionKind, SelectionMeta, SourceMode, TableAnchor } from '../../contracts/types';

export interface TableCell {
  row: number;
  col: number;
  text: string;
  from: number;
  to: number;
}

export interface CellFragment {
  row: number;
  col: number;
  text: string;
}

export interface SourceSelectionInfo {
  kind: SelectionKind;
  fragments: string[];
}

export function normalizeWithMap(text: string): { text: string; map: number[] } {
  let normalized = '';
  const map: number[] = [];
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    const link = /^!?\[([^\]]*)\]\([^)]*\)/.exec(rest);
    if (link) {
      for (let j = 0; j < link[1].length; j += 1) {
        normalized += link[1][j];
        map.push(i + 1 + j);
      }
      i += link[0].length;
      continue;
    }
    const char = text[i];
    if (/[*_~`]/.test(char)) {
      i += 1;
      continue;
    }
    if (/\s/.test(char)) {
      if (normalized && !/\s$/.test(normalized)) {
        normalized += ' ';
        map.push(i);
      }
      while (i < text.length && /\s/.test(text[i])) i += 1;
      continue;
    }
    normalized += char;
    map.push(i);
    i += 1;
  }
  const leading = normalized.length - normalized.trimStart().length;
  const trailing = normalized.length - normalized.trimEnd().length;
  return {
    text: normalized.trim(),
    map: map.slice(leading, map.length - trailing),
  };
}

export function normalizeFragment(text: string): string {
  return normalizeWithMap(text).text;
}

export function compactText(text: string): string {
  return normalizeFragment(text).replace(/\s+/g, '');
}

export function sameCellText(left: string, right: string): boolean {
  const a = compactText(left);
  const b = compactText(right);
  return a.length > 0 && a === b;
}

export interface SourceSpan {
  from: number;
  to: number;
}

/** 源码绝对偏移所在的整张表格。偏移不在表格行内时返回 null。 */
export function tableBlockAt(source: string, offset: number): SourceSpan | null {
  if (offset < 0 || offset > source.length || source.length === 0) return null;
  const lines = source.split('\n');
  let index = lines.length - 1;
  let cursor = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const lineEnd = cursor + lines[i].length;
    if (offset <= lineEnd) {
      index = i;
      break;
    }
    cursor = lineEnd + 1;
  }
  if (!lines[index]?.trimStart().startsWith('|')) return null;
  let start = index;
  let end = index;
  while (start > 0 && lines[start - 1].trimStart().startsWith('|')) start -= 1;
  while (end + 1 < lines.length && lines[end + 1].trimStart().startsWith('|')) end += 1;
  let from = 0;
  for (let i = 0; i < start; i += 1) from += lines[i].length + 1;
  if (end === lines.length - 1) return { from, to: source.length };
  let to = from;
  for (let i = start; i <= end; i += 1) to += lines[i].length + 1;
  return { from, to };
}

export function cellsOverlapping(source: string, from: number, to: number): TableCell[] {
  const block = tableBlockAt(source, from);
  if (!block) return [];
  return parseTableCells(source, block.from, block.to).filter((cell) => cell.from < to && cell.to > from);
}

export function sourceTableCompact(source: string, span: SourceSpan): string {
  return compactText(parseTableCells(source, span.from, span.to).map((cell) => cell.text).join(''));
}

export function parseTableCells(source: string, lineStart: number, lineEnd: number): TableCell[] {
  const cells: TableCell[] = [];
  let offset = lineStart;
  let dataRow = 0;

  for (const line of source.slice(lineStart).split('\n')) {
    const trimmed = line.trimStart();
    const leading = line.length - trimmed.length;
    if (trimmed.startsWith('|')) {
      const parts = trimmed.split('|');
      const inner = parts.slice(1, trimmed.endsWith('|') ? parts.length - 1 : parts.length);
      const isSeparator = inner.length > 0 && inner.every((part) => /^:?-{2,}:?$/.test(part.trim()));
      if (!isSeparator) {
        let cursor = offset + leading + parts[0].length + 1;
        for (let col = 0; col < inner.length; col += 1) {
          const raw = inner[col];
          const text = raw.trim();
          const from = cursor + (raw.length - raw.trimStart().length);
          cells.push({ row: dataRow, col, text, from, to: from + text.length });
          cursor += raw.length + 1;
        }
        dataRow += 1;
      }
    }
    offset += line.length + 1;
    if (offset > lineEnd) break;
  }
  return cells;
}

export function classifySourceSelection(selectedText: string, lineText: string): SourceSelectionInfo {
  const inTable = lineText.trimStart().startsWith('|');
  if (!inTable) return { kind: 'text', fragments: [] };
  const fragments = selectedText
    .split('|')
    .map((fragment) => fragment.trim())
    .filter((fragment) => fragment && !/^:?-{2,}:?$/.test(fragment));
  return { kind: fragments.length > 1 ? 'table-cross-cell' : 'table-cell', fragments };
}

export function mapCellFragments(
  cells: TableCell[],
  fragments: CellFragment[],
): { from: number; to: number; fragments: string[] } | null {
  if (fragments.length === 0) return null;
  const matched = fragments.map((fragment) => {
    const exact = cells.find((cell) => cell.row === fragment.row && cell.col === fragment.col);
    if (exact) return exact;
    const normalized = normalizeFragment(fragment.text);
    if (!normalized) return undefined;
    return cells.find(
      (cell) => normalizeFragment(cell.text) === normalized || cell.text.includes(normalized),
    );
  });
  if (matched.some((cell) => cell === undefined)) return null;
  const resolved = matched as TableCell[];
  return {
    from: Math.min(...resolved.map((cell) => cell.from)),
    to: Math.max(...resolved.map((cell) => cell.to)),
    fragments: fragments.map((fragment, index) => fragment.text.trim() || resolved[index].text),
  };
}

export function inferCellAnchors(content: string, from: number, to: number): CellAnchor[] | undefined {
  const lines = content.split('\n');
  let start = 0;
  let offset = 0;
  for (let i = 0; i < lines.length; i += 1) {
    if (offset <= from && from <= offset + lines[i].length) {
      start = i;
      break;
    }
    offset += lines[i].length + 1;
  }
  let end = start;
  offset = 0;
  for (let i = 0; i < lines.length; i += 1) {
    if (offset <= to && to <= offset + lines[i].length) {
      end = i;
      break;
    }
    offset += lines[i].length + 1;
  }
  while (start > 0 && lines[start - 1].trimStart().startsWith('|')) start -= 1;
  while (end + 1 < lines.length && lines[end + 1].trimStart().startsWith('|')) end += 1;

  let lineOffset = 0;
  for (let i = 0; i < start; i += 1) lineOffset += lines[i].length + 1;
  const cells = parseTableCells(content, lineOffset, lineOffset + lines.slice(start, end + 1).join('\n').length);
  const overlapping = cells.filter((cell) => cell.from < to && cell.to > from);
  if (overlapping.length === 0) return undefined;
  return overlapping.map((cell) => ({
    row: cell.row,
    col: cell.col,
    offset: Math.max(0, Math.min(cell.text.length, from - cell.from)),
    text: cell.text,
  }));
}

export function toSelectionMeta(
  kind: SelectionKind,
  sourceMode: SourceMode,
  fragments: string[] = [],
  cells: CellAnchor[] = [],
  table?: TableAnchor,
): SelectionMeta {
  if (fragments.length === 0) return { kind, sourceMode, table };
  const meta: SelectionMeta = { kind, sourceMode, fragments, ...(table ? { table } : {}) };
  if (cells.length > 0) meta.cells = cells;
  return meta;
}
