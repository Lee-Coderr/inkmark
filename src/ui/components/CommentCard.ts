import { ButtonComponent } from 'obsidian';
import type { CommentRole, ThreadResult, UiLanguage } from '../../core/contracts/types';
import { colorName, messages } from '../i18n';
import { INK_COLORS } from './CommentModal';

export interface CardHandlers {
  select(id: string): void;
  status(id: string, status: 'open' | 'done' | 'invalid'): void;
  color(id: string, color: string): void;
  append(id: string, text: string, role: CommentRole): void;
  remove(id: string): void;
}

export function renderCommentCard(
  item: ThreadResult,
  selected: boolean,
  handlers: CardHandlers,
  language: UiLanguage = 'en',
): HTMLElement {
  const copy = messages(language);
  const card = document.createElement('div');
  card.className = `inkmark-card inkmark-color-${item.color}${selected ? ' is-selected' : ''}`;
  card.dataset.inkmarkId = item.id;

  const header = card.createDiv({ cls: 'inkmark-card-header' });
  const colorPicker = header.createSpan({ cls: 'inkmark-color-picker' });
  const colorDot = colorPicker.createSpan({ cls: `inkmark-color-dot inkmark-color-${item.color}` });
  colorDot.setAttribute('role', 'button');
  colorDot.setAttribute('tabindex', '0');
  colorDot.setAttribute('aria-label', copy.chooseColor);
  colorDot.title = copy.chooseColor;
  let palette: HTMLElement | null = null;
  const onOutsidePalette = (event: MouseEvent) => {
    if (!palette?.isConnected || colorPicker.contains(event.target as Node)) return;
    closePalette();
  };
  const closePalette = () => {
    document.removeEventListener('mousedown', onOutsidePalette, true);
    palette?.remove();
    palette = null;
  };
  const openPalette = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
    if (palette) {
      closePalette();
      return;
    }
    palette = colorPicker.createDiv({ cls: 'inkmark-color-palette' });
    palette.addEventListener('click', (click) => click.stopPropagation());
    setTimeout(() => document.addEventListener('mousedown', onOutsidePalette, true), 0);
    for (const ink of INK_COLORS) {
      const dot = palette.createSpan({
        cls: `inkmark-toolbar-dot inkmark-color-${ink.key}${ink.key === item.color ? ' is-active' : ''}`,
      });
      dot.title = colorName(language, ink.key);
      dot.setAttribute('role', 'button');
      dot.setAttribute('tabindex', '0');
      const choose = (chooseEvent: Event) => {
        chooseEvent.preventDefault();
        chooseEvent.stopPropagation();
        handlers.color(item.id, ink.key);
      };
      dot.addEventListener('click', choose);
      dot.addEventListener('keydown', (keyEvent) => {
        if (keyEvent.key === 'Enter' || keyEvent.key === ' ') choose(keyEvent);
      });
    }
  };
  colorDot.addEventListener('click', openPalette);
  colorDot.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') openPalette(event);
  });

  header.createSpan({
    cls: 'inkmark-card-anchor',
    text: `L${item.line + 1}:C${item.column + 1} → L${item.endLine + 1}:C${item.endColumn + 1}`,
  });
  if (item.orphaned) header.createSpan({ cls: 'inkmark-card-invalid', text: '失效' });
  new ButtonComponent(header)
    .setIcon('trash')
    .setTooltip(copy.delete)
    .setClass('inkmark-delete-button')
    .onClick(() => handlers.remove(item.id));

  const quote = card.createDiv({ cls: 'inkmark-card-quote' });
  quote.textContent = item.quote;

  const visibleEntries = item.entries.filter((entry) => entry.text.trim());
  if (visibleEntries.length > 0) {
    const entries = card.createDiv({ cls: 'inkmark-card-entries' });
    for (const entry of visibleEntries) {
      const row = entries.createDiv({ cls: 'inkmark-entry' });
      row.createSpan({ cls: `inkmark-role inkmark-role-${entry.role}`, text: entry.role === 'ai' ? 'AI' : '我' });
      row.createSpan({ cls: 'inkmark-entry-text', text: entry.text });
    }
  }

  const reply = card.createDiv({ cls: 'inkmark-card-reply' });
  new ButtonComponent(reply)
    .setIcon(item.status === 'done' ? 'check-circle' : 'check')
    .setTooltip(item.status === 'done' ? copy.reopen : copy.markDone)
    .setClass('inkmark-done-button')
    .onClick(() => handlers.status(item.id, item.status === 'done' ? 'open' : 'done'));
  const input = reply.createEl('input', { type: 'text', placeholder: copy.replyPlaceholder });
  const keepFocus = (event: Event) => event.stopPropagation();
  input.addEventListener('pointerdown', keepFocus);
  input.addEventListener('mousedown', keepFocus);
  input.addEventListener('click', keepFocus);
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    if (input.value.trim()) handlers.append(item.id, input.value.trim(), 'user');
  });
  new ButtonComponent(reply)
    .setIcon('corner-down-left')
    .setTooltip(copy.reply)
    .onClick(() => {
      if (input.value.trim()) handlers.append(item.id, input.value.trim(), 'user');
    });

  card.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).closest('button, input')) return;
    handlers.select(item.id);
  });
  return card;
}
