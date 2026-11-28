import { EditorView } from '@codemirror/view';
import type { CellAnchor, SelectionKind, TableAnchor } from '../../core/contracts/types';
import {
  cellsOverlapping,
  compactText,
  normalizeWithMap,
  sameCellText,
  sourceTableCompact,
  tableBlockAt,
  type SourceSpan,
  type TableCell,
} from '../../core/annotations/anchors/TableSelection';
import { getSection, lineToOffset } from './DomDecorator';

export interface OverlayRoot {
  element: HTMLElement;
  path: string;
  editor?: EditorView | null;
}

export interface OverlayItem {
  id: string;
  path?: string;
  kind?: SelectionKind;
  color: string;
  quote: string;
  sourceOffset?: number;
  sourceEnd?: number;
  sourceText?: string;
  fragments?: string[];
  cells?: CellAnchor[];
  table?: TableAnchor;
}

interface CharPosition {
  node: Text;
  offset: number;
}

interface TextCache {
  text: string;
  positions: CharPosition[];
  normalized: { text: string; map: number[] };
  skipTables: boolean;
}

let textCache = new WeakMap<HTMLElement, TextCache>();

function textCacheReset(): void {
  textCache = new WeakMap<HTMLElement, TextCache>();
}

function collectText(container: HTMLElement, skipTables = false): TextCache {
  const cached = textCache.get(container);
  if (cached && cached.skipTables === skipTables) return cached;
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const positions: CharPosition[] = [];
  let text = '';
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const parent = node.parentElement;
    if (!parent || parent.closest('mark.inkmark-mark')) continue;
    if (skipTables && parent.closest('table')) continue;
    const value = node.textContent ?? '';
    for (let i = 0; i < value.length; i += 1) {
      text += value[i];
      positions.push({ node, offset: i });
    }
  }
  const result: TextCache = { text, positions, normalized: normalizeWithMap(text), skipTables };
  textCache.set(container, result);
  return result;
}

function nearestMapIndex(map: number[], offset: number): number {
  let index = 0;
  while (index + 1 < map.length && map[index + 1] <= offset) index += 1;
  return index;
}

function rangeForOffsets(
  container: HTMLElement,
  sourceText: string | undefined,
  from: number | undefined,
  to: number | undefined,
  skipTables = false,
): Range | null {
  if (!sourceText || from === undefined || to === undefined) return null;
  const { positions, normalized } = collectText(container, skipTables);
  if (!positions.length) return null;
  const sourceNormalized = normalizeWithMap(sourceText);
  const startIndex = nearestMapIndex(sourceNormalized.map, from);
  const endIndex = nearestMapIndex(sourceNormalized.map, to);
  if (endIndex <= startIndex || startIndex >= sourceNormalized.map.length) return null;
  const expected = sourceNormalized.text.slice(startIndex, endIndex);
  let targetStart = startIndex;
  if (normalized.text.slice(targetStart, targetStart + expected.length) !== expected) {
    const found = normalized.text.indexOf(expected, Math.max(0, targetStart - 200));
    if (found < 0) return null;
    targetStart = found;
  }
  const startRaw = normalized.map[targetStart];
  const endRaw = normalized.map[targetStart + expected.length - 1] + 1;
  if (startRaw === undefined || endRaw === undefined || endRaw <= startRaw || endRaw > positions.length) return null;
  const range = document.createRange();
  range.setStart(positions[startRaw].node, positions[startRaw].offset);
  range.setEnd(positions[endRaw - 1].node, positions[endRaw - 1].offset + 1);
  return range;
}

function occurrenceBefore(source: string | undefined, target: string | undefined, offset: number | undefined): number {
  if (!source || !target || offset === undefined) return 0;
  let count = 0;
  let position = 0;
  while (position < offset) {
    const found = source.indexOf(target, position);
    if (found < 0 || found >= offset) break;
    count += 1;
    position = found + Math.max(1, target.length);
  }
  return count;
}

function rangeForText(container: HTMLElement, fragment: string, occurrence = 0): Range | null {
  const needle = normalizeWithMap(fragment);
  if (!needle.text) return null;
  const { text, positions, normalized } = collectText(container);
  if (!text || positions.length === 0) return null;
  let searchFrom = 0;
  let index = -1;
  for (let count = 0; count <= occurrence; count += 1) {
    index = normalized.text.indexOf(needle.text, searchFrom);
    if (index < 0) return null;
    searchFrom = index + needle.text.length;
  }
  if (index < 0) return null;
  const start = normalized.map[index];
  const end = normalized.map[index + needle.text.length - 1] + 1;
  if (start === undefined || end === undefined || end <= start || end > positions.length) return null;
  const range = document.createRange();
  range.setStart(positions[start].node, positions[start].offset);
  range.setEnd(positions[end - 1].node, positions[end - 1].offset + 1);
  return range;
}

function isTableItem(item: OverlayItem): boolean {
  if (item.kind?.startsWith('table') || item.table || (item.cells && item.cells.length > 0)) return true;
  if (item.sourceText && item.sourceOffset !== undefined) return tableBlockAt(item.sourceText, item.sourceOffset) !== null;
  return false;
}

function spanFromEditor(table: HTMLElement, source: string, editor: EditorView | null): SourceSpan | null {
  if (!editor) return null;
  const widget = (table.closest('.cm-table-widget') as HTMLElement | null) ?? table;
  try {
    const pos = editor.posAtDOM(widget, 0);
    return tableBlockAt(source, pos) ?? tableBlockAt(source, Math.min(source.length, pos + 1));
  } catch {
    return null;
  }
}

function tablePlainText(table: HTMLElement): string {
  const cells = Array.from(table.querySelectorAll('td, th'));
  if (cells.length === 0) return table.textContent ?? '';
  return cells
    .map((cell) => {
      const nested = cell.querySelector('.cm-content');
      return (nested ?? cell).textContent ?? '';
    })
    .join('');
}

function spanFromSection(table: HTMLElement, source: string): SourceSpan | null {
  const section = getSection(table);
  if (!section) return null;
  return tableBlockAt(source, lineToOffset(source, section.lineStart));
}

function knownSpan(table: HTMLElement, source: string, editor: EditorView | null): SourceSpan | null {
  return spanFromEditor(table, source, editor) ?? spanFromSection(table, source);
}

/** 只用源码绝对区间认表。区间明确对不上的表直接排除，不再退回文档里的第一张表。 */
function tablesForPoint(tables: HTMLElement[], source: string, point: number, editor: EditorView | null): HTMLElement[] {
  const located = tables.map((table) => ({ table, span: knownSpan(table, source, editor) }));
  const inside = located.filter((item) => item.span && point >= item.span.from && point < item.span.to);
  const block = tableBlockAt(source, point);
  const expected = block ? sourceTableCompact(source, block) : '';
  const textMatches = (table: HTMLElement): boolean => expected.length > 0 && compactText(tablePlainText(table)) === expected;
  if (inside.length === 1) return [inside[0].table];
  if (inside.length > 1) {
    const matched = inside.filter((item) => textMatches(item.table));
    return matched.map((item) => item.table);
  }
  if (!expected) return [];
  return located
    .filter((item) => {
      if (item.span && (point < item.span.from || point >= item.span.to)) return false;
      return textMatches(item.table);
    })
    .map((item) => item.table);
}

function overlayHost(root: HTMLElement): HTMLElement {
  return (root.querySelector('.cm-sizer') ?? root.querySelector('.markdown-preview-sizer') ?? root) as HTMLElement;
}

function rangeOutsideTable(view: EditorView, from: number, to: number): Range | null {
  try {
    const start = view.domAtPos(from);
    const end = view.domAtPos(to);
    const startEl = start.node instanceof Element ? start.node : start.node.parentElement;
    const endEl = end.node instanceof Element ? end.node : end.node.parentElement;
    if (startEl?.closest('table') || endEl?.closest('table')) return null;
    const range = document.createRange();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
    return range.collapsed ? null : range;
  } catch {
    return null;
  }
}

export class OverlayHighlightRenderer {
  private layers = new Map<HTMLElement, HTMLElement>();
  private activeLayer: HTMLElement | null = null;
  private origin: DOMRect | null = null;
  private roots: OverlayRoot[] = [];
  private items: OverlayItem[] = [];
  private frame = 0;
  private mutationObserver: MutationObserver;
  private resizeObserver: ResizeObserver;
  private observedRoots = new Set<HTMLElement>();
  private observedTables = new Set<HTMLElement>();
  private rendering = false;
  private pendingRefresh = false;
  private readonly onWindowResize = () => this.scheduleRefresh();

  constructor() {
    window.addEventListener('resize', this.onWindowResize);
    this.mutationObserver = new MutationObserver((records) => {
      const internal = records.every((record) => {
        const node = record.target instanceof Element ? record.target : record.target.parentElement;
        return !!node?.closest('.inkmark-overlay-layer');
      });
      if (internal) return;
      if (this.rendering) this.pendingRefresh = true;
      else this.scheduleRefresh();
    });
    this.resizeObserver = new ResizeObserver(() => {
      if (this.rendering) this.pendingRefresh = true;
      else this.scheduleRefresh();
    });
  }

  private ensureLayer(host: HTMLElement): HTMLElement {
    const existing = this.layers.get(host);
    if (existing?.isConnected) return existing;
    const layer = document.createElement('div');
    layer.className = 'inkmark-overlay-layer';
    if (getComputedStyle(host).position === 'static') host.dataset.inkmarkPosition = 'relative';
    host.appendChild(layer);
    this.layers.set(host, layer);
    return layer;
  }

  private scheduleRefresh(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (this.roots.length) this.render(this.roots, this.items);
    });
  }

  render(roots: OverlayRoot[], items: OverlayItem[]): void {
    this.roots = roots.slice();
    this.items = items.slice();
    this.rendering = true;
    this.pendingRefresh = false;
    textCacheReset();
    const usedHosts = new Set<HTMLElement>();

    for (const root of this.roots) {
      const host = overlayHost(root.element);
      usedHosts.add(host);
      const layer = this.ensureLayer(host);
      layer.replaceChildren();
      this.activeLayer = layer;
      this.origin = host.getBoundingClientRect();
      const editor = root.editor ?? null;
      const tables = Array.from(root.element.querySelectorAll('table')) as HTMLElement[];
      for (const item of this.items) {
        if (item.path && item.path !== root.path) continue;
        if (isTableItem(item)) this.paintTable(tables, item, editor);
        else this.paintText(root.element, item, editor);
      }
    }
    for (const [host, layer] of this.layers) {
      if (usedHosts.has(host)) continue;
      layer.remove();
      this.layers.delete(host);
      delete host.dataset.inkmarkPosition;
    }

    for (const root of this.roots) {
      if (!this.observedRoots.has(root.element)) {
        this.mutationObserver.observe(root.element, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['style', 'class'],
        });
        this.observedRoots.add(root.element);
      }
    }
    const tables = new Set<HTMLElement>();
    for (const root of this.roots) {
      const candidates = Array.from(root.element.querySelectorAll('table')) as HTMLElement[];
      for (const candidate of candidates) tables.add(candidate);
    }
    for (const observed of this.observedTables) {
      if (!tables.has(observed)) {
        this.resizeObserver.unobserve(observed);
        this.observedTables.delete(observed);
      }
    }
    for (const candidate of tables) {
      if (!this.observedTables.has(candidate)) {
        this.resizeObserver.observe(candidate);
        this.observedTables.add(candidate);
      }
    }
    this.rendering = false;
    if (this.pendingRefresh) {
      this.pendingRefresh = false;
      this.scheduleRefresh();
    }
  }

  private paintTable(tables: HTMLElement[], item: OverlayItem, editor: EditorView | null): void {
    const source = item.sourceText;
    const from = item.sourceOffset;
    const to = item.sourceEnd;
    if (!source || from === undefined || to === undefined) return;
    const targets = tablesForPoint(tables, source, from, editor);
    if (targets.length === 0) return;
    const derived = cellsOverlapping(source, from, to);
    const anchors =
      item.cells && item.cells.length > 1
        ? item.cells
        : derived.map((cell) => ({
            row: cell.row,
            col: cell.col,
            offset: Math.max(0, from - cell.from),
            text: cell.text,
          }));
    for (const table of targets) {
      const rows = Array.from(table.querySelectorAll('tr'));
      anchors.forEach((anchor, index) => {
        const cell = rows[anchor.row]?.children[anchor.col] as HTMLElement | undefined;
        if (!cell) return;
        const sourceCell = derived.find((candidate) => candidate.row === anchor.row && candidate.col === anchor.col);
        this.paintCell(cell, item, anchor, sourceCell, source, from, to, index);
      });
    }
  }

  private paintCell(
    cell: HTMLElement,
    item: OverlayItem,
    anchor: CellAnchor,
    sourceCell: TableCell | undefined,
    source: string,
    from: number,
    to: number,
    index: number,
  ): void {
    const expected = sourceCell?.text || anchor.text;
    const whole = !!sourceCell && from <= sourceCell.from && to >= sourceCell.to;
    if (whole) {
      if (!sameCellText(cell.textContent ?? '', expected)) return;
      this.addRect(cell.getBoundingClientRect(), item);
      return;
    }
    const needle =
      (sourceCell ? source.slice(Math.max(from, sourceCell.from), Math.min(to, sourceCell.to)) : '') ||
      item.fragments?.[index] ||
      item.quote;
    if (!needle.trim()) return;
    const occurrence = occurrenceBefore(expected, needle, anchor.offset ?? 0);
    const range = rangeForText(cell, needle, occurrence);
    if (range) this.addRects(range.getClientRects(), item);
  }

  private paintText(root: HTMLElement, item: OverlayItem, editor: EditorView | null): void {
    if (item.sourceOffset === undefined || item.sourceEnd === undefined) return;
    const view = editor ?? EditorView.findFromDOM(root);
    if (view) {
      const positioned = rangeOutsideTable(view, item.sourceOffset, item.sourceEnd);
      if (positioned) {
        this.addRects(positioned.getClientRects(), item);
        return;
      }
    }
    const range = rangeForOffsets(root, item.sourceText, item.sourceOffset, item.sourceEnd, true);
    if (range) this.addRects(range.getClientRects(), item);
  }

  private addRects(rects: DOMRectList | DOMRect[], item: OverlayItem): void {
    for (const rect of Array.from(rects)) this.addRect(rect, item);
  }

  private addRect(rect: DOMRect | ClientRect, item: OverlayItem): void {
    if (rect.width <= 0 || rect.height <= 0) return;
    const element = document.createElement('div');
    element.className = `inkmark-overlay-rect inkmark-color-${item.color}`;
    element.dataset.inkmarkId = item.id;
    const origin = this.origin;
    element.style.left = `${rect.left - (origin?.left ?? 0)}px`;
    element.style.top = `${rect.top - (origin?.top ?? 0)}px`;
    element.style.width = `${rect.width}px`;
    element.style.height = `${rect.height}px`;
    this.activeLayer?.appendChild(element);
  }

  hitTest(x: number, y: number): string | null {
    const elements = Array.from(this.layers.values()).flatMap((layer) => Array.from(layer.children)) as HTMLElement[];
    for (const element of elements) {
      const rect = element.getBoundingClientRect();
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
        return element.dataset.inkmarkId ?? null;
      }
    }
    return null;
  }

  destroy(): void {
    window.removeEventListener('resize', this.onWindowResize);
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.roots = [];
    this.items = [];
    this.mutationObserver.disconnect();
    this.resizeObserver.disconnect();
    this.observedRoots.clear();
    this.observedTables.clear();
    for (const [host, layer] of this.layers) {
      layer.remove();
      delete host.dataset.inkmarkPosition;
    }
    this.layers.clear();
    this.activeLayer = null;
    this.origin = null;
  }
}
