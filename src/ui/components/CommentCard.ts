import { ButtonComponent } from 'obsidian';
import type { CommentRole, ThreadResult } from '../../core/contracts/types';
import { INK_COLORS } from './CommentModal';

export interface CardHandlers {
  select(id: string): void;
  status(id: string, status: 'open' | 'done' | 'invalid'): void;
  color(id: string, color: string): void;
  append(id: string, text: string, role: CommentRole): void;
  remove(id: string): void;
}

export function renderCommentCard(item: ThreadResult, selected: boolean, handlers: CardHandlers): HTMLElement {
  const card = document.createElement('div');
  card.className = `inkmark-card inkmark-color-${item.color}${selected ? ' is-selected' : ''}`;
  card.dataset.inkmarkId = item.id;

  const header = card.createDiv({ cls: 'inkmark-card-header' });
  const colorDot = header.createSpan({ cls: `inkmark-color-dot inkmark-color-${item.color}` });
  colorDot.setAttribute('role', 'button');
  colorDot.setAttribute('tabindex', '0');
  colorDot.setAttribute('aria-label', `切换颜色：${item.color}`);
  colorDot.title = '切换颜色';
  const cycleColor = (event: Event) => {
    event.stopPropagation();
    const index = INK_COLORS.findIndex((ink) => ink.key === item.color);
    const next = INK_COLORS[(index + 1) % INK_COLORS.length];
    handlers.color(item.id, next.key);
  };
  colorDot.addEventListener('click', cycleColor);
  colorDot.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') cycleColor(event);
  });

  header.createSpan({
    cls: 'inkmark-card-anchor',
    text: `L${item.line + 1}:C${item.column + 1} → L${item.endLine + 1}:C${item.endColumn + 1}`,
  });
  if (item.orphaned) header.createSpan({ cls: 'inkmark-card-invalid', text: '失效' });
  new ButtonComponent(header)
    .setIcon('trash')
    .setTooltip('删除评论')
    .setClass('inkmark-delete-button')
    .onClick(() => handlers.remove(item.id));

  const quote = card.createDiv({ cls: 'inkmark-card-quote' });
  quote.textContent = item.quote;

  const entries = card.createDiv({ cls: 'inkmark-card-entries' });
  for (const entry of item.entries) {
    const row = entries.createDiv({ cls: 'inkmark-entry' });
    row.createSpan({ cls: `inkmark-role inkmark-role-${entry.role}`, text: entry.role === 'ai' ? 'AI' : '我' });
    row.createSpan({ cls: 'inkmark-entry-text', text: entry.text || '（空评论 · 仅划线）' });
  }

  const reply = card.createDiv({ cls: 'inkmark-card-reply' });
  new ButtonComponent(reply)
    .setIcon(item.status === 'done' ? 'check-circle' : 'check')
    .setTooltip(item.status === 'done' ? '重新打开' : '标记完成')
    .setClass('inkmark-done-button')
    .onClick(() => handlers.status(item.id, item.status === 'done' ? 'open' : 'done'));
  const input = reply.createEl('input', { type: 'text', placeholder: '追评…' });
  new ButtonComponent(reply)
    .setIcon('corner-down-left')
    .setTooltip('追评')
    .onClick(() => {
      if (input.value.trim()) handlers.append(item.id, input.value.trim(), 'user');
    });

  card.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).closest('button, input')) return;
    handlers.select(item.id);
  });
  return card;
}
