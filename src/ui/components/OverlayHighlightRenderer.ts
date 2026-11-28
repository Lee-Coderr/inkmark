import type { CellAnchor, TableAnchor } from '../../core/contracts/types';
import { normalizeWithMap } from '../../core/annotations/anchors/TableSelection';
import { getSection, lineToOffset, tableFingerprint } from './DomDecorator';

export interface OverlayItem {
  id: string;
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
}

let textCache = new WeakMap<HTMLElement, TextCache>();

function textCacheReset(): void {
  textCache = new WeakMap<HTMLElement, TextCache>();
}

function collectText(container: HTMLElement): TextCache {
  const cached = textCache.get(container);
  if (cached) return cached;
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const positions: CharPosition[] = [];
  let text = '';
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const parent = node.parentElement;
    if (!parent || parent.closest('mark.inkmark-mark')) continue;
    const value = node.textContent ?? '';
    for (let i = 0; i < value.length; i += 1) {
      text += value[i];
      positions.push({ node, offset: i });
    }
  }
  const result: TextCache = { text, positions, normalized: normalizeWithMap(text) };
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
): Range | null {
  if (!sourceText || from === undefined || to === undefined) return null;
  const { positions, normalized } = collectText(container);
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

function rangeForText(
  container: HTMLElement,
  fragment: string,
  anchor?: CellAnchor,
  occurrence = 0,
): Range | null {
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

function findTableForItem(
  roots: HTMLElement[],
  item: OverlayItem,
  fallback: HTMLElement | undefined,
): HTMLElement | undefined {
  if (!item.table) return fallback;
  const tables = roots.flatMap((root) => Array.from(root.querySelectorAll('table')) as HTMLElement[]);
  if (tables.length === 0) return undefined;
  let best: HTMLElement | undefined;
  let bestScore = -1;
  for (const table of tables) {
    const section = getSection(table);
    const offset = section && item.sourceText ? lineToOffset(item.sourceText, section.lineStart) : -1;
    const distance = offset >= 0 ? Math.abs(offset - item.table.from) : Number.MAX_SAFE_INTEGER;
    const sameFingerprint = tableFingerprint(table) === item.table.fingerprint;
    const score = (sameFingerprint ? 1000 : 0) - Math.min(distance, 1000);
    if (score > bestScore) {
      bestScore = score;
      best = table;
    }
  }
  return best ?? fallback;
}

export class OverlayHighlightRenderer {
  private layer: HTMLElement | null = null;
  private roots: HTMLElement[] = [];
  private items: OverlayItem[] = [];
  private frame = 0;
  private mutationObserver: MutationObserver;
  private resizeObserver: ResizeObserver;
  private observedRoots = new Set<HTMLElement>();
  private observedTables = new Set<HTMLElement>();
  private rendering = false;
  private pendingRefresh = false;
  private readonly onWindowResize = () => this.scheduleRefresh();
  private readonly onDocumentScroll = () => this.scheduleRefresh();

  constructor() {
    window.addEventListener('resize', this.onWindowResize);
    document.addEventListener('scroll', this.onDocumentScroll, true);
    this.mutationObserver = new MutationObserver(() => {
      if (this.rendering) this.pendingRefresh = true;
      else this.scheduleRefresh();
    });
    this.resizeObserver = new ResizeObserver(() => {
      if (this.rendering) this.pendingRefresh = true;
      else this.scheduleRefresh();
    });
  }

  private ensureLayer(): HTMLElement {
    if (!this.layer) {
      this.layer = document.createElement('div');
      this.layer.className = 'inkmark-overlay-layer';
      document.body.appendChild(this.layer);
    }
    return this.layer;
  }

  private scheduleRefresh(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (this.roots.length) this.render(this.roots, this.items);
    });
  }

  render(roots: HTMLElement[], items: OverlayItem[]): void {
    this.roots = roots.slice();
    this.items = items.slice();
    this.rendering = true;
    this.pendingRefresh = false;
    textCacheReset();
    const layer = this.ensureLayer();
    layer.empty();
    const fallbackTable = roots.map((root) => root.querySelector('table')).find((candidate) => !!candidate) as HTMLElement | undefined;

    for (const item of items) {
      if (item.fragments?.length) {
        const table = findTableForItem(roots, item, fallbackTable);
        const rows = table ? Array.from(table.querySelectorAll('tr')) : [];
        for (let index = 0; index < item.fragments.length; index += 1) {
          const fragment = item.fragments[index];
          const anchor = item.cells?.[index];
          if (!fragment?.trim()) continue;
          const cell = anchor && rows[anchor.row] ? (rows[anchor.row].children[anchor.col] as HTMLElement | undefined) : undefined;
          if (cell) {
            const isWholeCell = !!anchor && (anchor.offset ?? 0) === 0 && fragment.trim() === (anchor.text ?? '').trim();
            if (isWholeCell) {
              this.addRect(cell.getBoundingClientRect(), item);
            } else {
              const occurrence = anchor
                ? occurrenceBefore(anchor.text, fragment, anchor.offset)
                : occurrenceBefore(item.sourceText, fragment, item.sourceOffset);
              const range = rangeForText(cell, fragment, anchor, occurrence);
              if (range) this.addRects(range.getClientRects(), item);
            }
          } else {
            const occurrence = occurrenceBefore(item.sourceText, item.quote, item.sourceOffset);
            for (const root of roots) {
              const range = rangeForText(root, fragment, undefined, occurrence);
              if (range) this.addRects(range.getClientRects(), item);
            }
          }
        }
      } else {
        for (const root of roots) {
          const range = rangeForOffsets(root, item.sourceText, item.sourceOffset, item.sourceEnd);
          if (range) this.addRects(range.getClientRects(), item);
        }
      }
    }

    for (const root of roots) {
      if (!this.observedRoots.has(root)) {
        this.mutationObserver.observe(root, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['style', 'class'],
        });
        this.observedRoots.add(root);
      }
    }
    const tables = new Set<HTMLElement>();
    for (const root of roots) {
      const candidates = Array.from(root.querySelectorAll('table')) as HTMLElement[];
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

  private addRects(rects: DOMRectList | DOMRect[], item: OverlayItem): void {
    for (const rect of Array.from(rects)) this.addRect(rect, item);
  }

  private addRect(rect: DOMRect | ClientRect, item: OverlayItem): void {
    if (rect.width <= 0 || rect.height <= 0) return;
    const element = document.createElement('div');
    element.className = `inkmark-overlay-rect inkmark-color-${item.color}`;
    element.dataset.inkmarkId = item.id;
    element.style.left = `${rect.left}px`;
    element.style.top = `${rect.top}px`;
    element.style.width = `${rect.width}px`;
    element.style.height = `${rect.height}px`;
    this.layer?.appendChild(element);
  }

  hitTest(x: number, y: number): string | null {
    const elements = Array.from(this.layer?.children ?? []) as HTMLElement[];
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
    document.removeEventListener('scroll', this.onDocumentScroll, true);
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.roots = [];
    this.items = [];
    this.mutationObserver.disconnect();
    this.resizeObserver.disconnect();
    this.observedRoots.clear();
    this.observedTables.clear();
    this.layer?.remove();
    this.layer = null;
  }
}
