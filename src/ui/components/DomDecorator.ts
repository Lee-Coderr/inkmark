import type { CellAnchor } from '../../core/contracts/types';
import { normalizeWithMap } from '../../core/annotations/anchors/TableSelection';

export interface DomItem {
  id: string;
  color: string;
  quote: string;
  fragments?: string[];
  cells?: CellAnchor[];
}

interface SectionInfo {
  lineStart: number;
  lineEnd: number;
}

interface CharPosition {
  node: Text;
  offset: number;
}

const sections = new WeakMap<HTMLElement, SectionInfo>();

export function lineToOffset(content: string, line: number): number {
  const lines = content.split('\n');
  let offset = 0;
  for (let i = 0; i < line && i < lines.length; i += 1) offset += lines[i].length + 1;
  return offset;
}

export function tableFingerprint(table: HTMLElement): string {
  return normalizeWithMap(table.textContent ?? '').text;
}

export function rememberSection(element: HTMLElement, info: SectionInfo): void {
  const tables = Array.from(element.querySelectorAll('table'));
  if (tables.length === 1) sections.set(tables[0], info);
}

export function getSection(table: HTMLElement): SectionInfo | undefined {
  return sections.get(table);
}

export function clearDomDecorations(root: HTMLElement): void {
  const marks = Array.from(root.querySelectorAll('mark.inkmark-mark'));
  for (const mark of marks) {
    const parent = mark.parentNode;
    if (!parent) continue;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    parent.normalize();
  }
}

function collectText(container: HTMLElement): { text: string; positions: CharPosition[] } {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const positions: CharPosition[] = [];
  let text = '';
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.parentElement?.closest('mark.inkmark-mark')) continue;
    if (node.parentElement?.closest('.cm-line') && !node.parentElement.closest('td, th')) continue;
    const value = node.textContent ?? '';
    for (let i = 0; i < value.length; i += 1) {
      text += value[i];
      positions.push({ node, offset: i });
    }
  }
  return { text, positions };
}

function createMark(item: DomItem): HTMLElement {
  const mark = document.createElement('mark');
  mark.className = `inkmark-mark inkmark-color-${item.color}`;
  mark.dataset.inkmarkId = item.id;
  mark.dataset.inkmarkColor = item.color;
  return mark;
}

function wrapInContainer(container: HTMLElement, fragment: string, item: DomItem): void {
  const needle = normalizeWithMap(fragment);
  if (!needle.text) return;
  const { text, positions } = collectText(container);
  if (!text) return;
  const normalized = normalizeWithMap(text);
  const index = normalized.text.indexOf(needle.text);
  if (index < 0) return;
  const start = normalized.map[index];
  const end = normalized.map[index + needle.text.length - 1] + 1;
  if (start === undefined || end === undefined || end <= start || end > positions.length) return;
  try {
    const range = document.createRange();
    range.setStart(positions[start].node, positions[start].offset);
    range.setEnd(positions[end - 1].node, positions[end - 1].offset + 1);
    const mark = createMark(item);
    mark.appendChild(range.extractContents());
    range.insertNode(mark);
  } catch {
    // DOM changed during decoration; skip
  }
}

function wrapInCell(cell: HTMLElement, fragment: string, anchor: CellAnchor, item: DomItem): void {
  const needle = normalizeWithMap(fragment);
  if (!needle.text) return;
  if (typeof anchor.text !== 'string' || typeof anchor.offset !== 'number') {
    wrapInContainer(cell, fragment, item);
    return;
  }
  const { text, positions } = collectText(cell);
  if (!text || positions.length === 0) return;
  const normalized = normalizeWithMap(text);
  const prefixLength = normalizeWithMap(anchor.text.slice(0, anchor.offset)).text.length;
  let index = normalized.text.indexOf(needle.text, prefixLength);
  if (index < 0) index = normalized.text.indexOf(needle.text);
  if (index < 0) return;
  const start = normalized.map[index];
  const end = normalized.map[index + needle.text.length - 1] + 1;
  if (start === undefined || end === undefined || end <= start || end > positions.length) return;
  try {
    const range = document.createRange();
    range.setStart(positions[start].node, positions[start].offset);
    range.setEnd(positions[end - 1].node, positions[end - 1].offset + 1);
    const mark = createMark(item);
    mark.appendChild(range.extractContents());
    range.insertNode(mark);
  } catch {
    // DOM changed during decoration; skip
  }
}

export function decorateDom(root: HTMLElement, items: DomItem[]): void {
  if (root.closest('.cm-editor')) return;
  clearDomDecorations(root);
  for (const item of items) {
    if (item.fragments?.length) {
      const table = root.querySelector('table');
      const rows = table ? Array.from(table.querySelectorAll('tr')) : [];
      for (let index = 0; index < item.fragments.length; index += 1) {
        const fragment = item.fragments[index];
        const anchor = item.cells?.[index];
        if (!fragment?.trim()) continue;
        if (anchor && rows[anchor.row] && rows[anchor.row].children[anchor.col]) {
          wrapInCell(rows[anchor.row].children[anchor.col] as HTMLElement, fragment, anchor, item);
          continue;
        }
        wrapInContainer(root, fragment, item);
      }
    } else {
      wrapInContainer(root, item.quote, item);
    }
  }
}
