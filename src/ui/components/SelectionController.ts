import type { Editor } from 'obsidian';
import type { SelectionMeta } from '../../core/contracts/types';
import {
  classifySourceSelection,
  mapCellFragments,
  normalizeFragment,
  parseTableCells,
  tableBlockAt,
  toSelectionMeta,
} from '../../core/annotations/anchors/TableSelection';
import { isInCodeBlock } from '../../core/annotations/anchors/TextLocator';
import { getSection, lineToOffset, tableFingerprint } from './DomDecorator';

export interface CellPointer {
  row: number;
  col: number;
  table: HTMLElement;
}

export function cellRefFromElement(target: EventTarget | null): CellPointer | null {
  const element = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
  const cell = element?.closest('td, th') as HTMLElement | null;
  if (!cell || !cell.parentElement) return null;
  const table = cell.closest('table') as HTMLElement | null;
  if (!table) return null;
  const row = Array.from(table.querySelectorAll('tr')).indexOf(cell.parentElement as HTMLTableRowElement);
  const col = Array.from(cell.parentElement.children).indexOf(cell);
  if (row < 0 || col < 0) return null;
  return { row, col, table };
}

export interface CapturedSelection {
  from: number;
  to: number;
  quote: string;
  selection: SelectionMeta;
}

function findTableSection(content: string, fragments: string[]): { lineStart: number; lineEnd: number } | null {
  const lines = content.split('\n');
  const needles = fragments.map((fragment) => fragment.trim()).filter(Boolean);
  if (needles.length === 0) return null;
  const start = lines.findIndex((line) => line.trimStart().startsWith('|') && needles.some((needle) => line.includes(needle)));
  if (start < 0) return null;
  let end = start;
  while (end + 1 < lines.length && lines[end + 1].trimStart().startsWith('|')) end += 1;
  return { lineStart: start, lineEnd: end };
}

function selectedTextInCell(range: Range, cell: Element): string {
  const cellRange = document.createRange();
  cellRange.selectNodeContents(cell);
  const overlap = range.cloneRange();
  if (overlap.compareBoundaryPoints(Range.START_TO_START, cellRange) < 0) {
    overlap.setStart(cellRange.startContainer, cellRange.startOffset);
  }
  if (overlap.compareBoundaryPoints(Range.END_TO_END, cellRange) > 0) {
    overlap.setEnd(cellRange.endContainer, cellRange.endOffset);
  }
  return overlap.collapsed ? '' : overlap.toString().trim();
}

export class SelectionController {
  captureSource(editor: Editor, sourceMode: 'source' | 'live-preview' = 'live-preview'): CapturedSelection | null {
    const fromPosition = editor.getCursor('from');
    const toPosition = editor.getCursor('to');
    const quote = editor.getRange(fromPosition, toPosition);
    if (!quote) return null;
    const from = editor.posToOffset(fromPosition);
    const to = editor.posToOffset(toPosition);
    const content = editor.getValue();
    const line = editor.getLine(fromPosition.line);
    const info = classifySourceSelection(quote, line);
    const kind = isInCodeBlock(content, from) ? 'code-block' : info.kind;
    let selection = toSelectionMeta(kind, sourceMode, info.fragments);
    if (kind === 'table-cell' || kind === 'table-cross-cell') {
      const block = tableBlockAt(content, from);
      if (block) {
        const parsed = parseTableCells(content, block.from, block.to);
        const overlapping = parsed.filter((cell) => cell.from < to && cell.to > from);
        selection = toSelectionMeta(
          kind,
          sourceMode,
          info.fragments,
          overlapping.map((cell) => ({
            row: cell.row,
            col: cell.col,
            offset: Math.max(0, Math.min(cell.text.length, from - cell.from)),
            text: cell.text,
          })),
          {
            from: block.from,
            to: block.to,
            fingerprint: normalizeFragment(parsed.map((cell) => cell.text).join(' ')),
          },
        );
      }
    }
    return { from, to, quote, selection };
  }

  captureDom(
    selection: Selection | null,
    content: string,
    sourceMode: 'reading' | 'live-preview' = 'reading',
    forced?: {
      table: HTMLElement;
      start: { row: number; col: number };
      end: { row: number; col: number };
    },
  ): CapturedSelection | null {
    const range = forced ? document.createRange() : selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (!range) return null;
    const quote = forced ? '' : selection?.toString() ?? '';
    if (!forced && !quote.trim()) return null;
    const table = forced
      ? forced.table
      : (((range.startContainer.nodeType === Node.ELEMENT_NODE
          ? (range.startContainer as HTMLElement)
          : range.startContainer.parentElement)?.closest('table') as HTMLElement | null) ?? null);
    if (!table) return null;
    const rows = Array.from(table.querySelectorAll('tr'));
    let entries: Array<{ row: number; col: number; fullText: string; selected: string }>;
    let isCrossCell: boolean;

    if (forced) {
      const rowStart = Math.min(forced.start.row, forced.end.row);
      const rowEnd = Math.max(forced.start.row, forced.end.row);
      const colStart = Math.min(forced.start.col, forced.end.col);
      const colEnd = Math.max(forced.start.col, forced.end.col);
      entries = [];
      for (let row = rowStart; row <= rowEnd; row += 1) {
        for (let col = colStart; col <= colEnd; col += 1) {
          const cell = rows[row]?.children[col] as HTMLElement | undefined;
          if (!cell) continue;
          const fullText = (cell.textContent ?? '').trim();
          entries.push({ row, col, fullText, selected: fullText });
        }
      }
      isCrossCell = true;
    } else {
      entries = Array.from(table.querySelectorAll('td, th'))
        .filter((cell) => range.intersectsNode(cell))
        .map((cell) => {
          const row = cell.parentElement ? rows.indexOf(cell.parentElement as HTMLTableRowElement) : 0;
          const col = Array.from(cell.parentElement?.children ?? []).indexOf(cell);
          const fullText = (cell.textContent ?? '').trim();
          const selected = selectedTextInCell(range, cell) || fullText;
          return { row, col, fullText, selected };
        });
      isCrossCell = entries.length > 1;
    }
    if (entries.length === 0) return null;
    const fragments = entries.map((entry) => ({ row: entry.row, col: entry.col, text: isCrossCell ? entry.fullText : entry.selected }));
    const section =
      getSection(table) ?? findTableSection(content, entries.map((entry) => entry.fullText));
    if (!section) return null;

    const cells = parseTableCells(content, lineToOffset(content, section.lineStart), lineToOffset(content, section.lineEnd));
    const tableAnchor = {
      from: lineToOffset(content, section.lineStart),
      to: lineToOffset(content, section.lineEnd + 1),
      fingerprint: tableFingerprint(table),
    };
    const mapped = mapCellFragments(cells, fragments);
    if (!mapped) return null;
    const cellAnchors = entries.map((entry) => ({
      row: entry.row,
      col: entry.col,
      offset: isCrossCell ? 0 : Math.max(0, entry.fullText.indexOf(entry.selected)),
      text: entry.fullText,
    }));
    return {
      from: mapped.from,
      to: mapped.to,
      quote: forced ? entries.map((entry) => entry.fullText).join(' | ') : quote,
      selection: toSelectionMeta(
        isCrossCell ? 'table-cross-cell' : 'table-cell',
        sourceMode,
        mapped.fragments,
        cellAnchors,
        tableAnchor,
      ),
    };
  }
}
