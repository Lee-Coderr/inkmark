import { ButtonComponent, type App } from 'obsidian';
import type { UiLanguage } from '../../core/contracts/types';
import { messages } from '../i18n';
import { INK_COLORS } from './CommentModal';

export interface SelectionToolbarOptions {
  initialColor: string;
  language?: UiLanguage;
  onColor: (color: string) => void | Promise<void>;
  onConfirm: (text: string, color: string) => void | Promise<void>;
  onClose?: () => void;
}

export class SelectionToolbar {
  private element: HTMLElement | null = null;
  private color: string;

  constructor(
    private readonly app: App,
    private readonly options: SelectionToolbarOptions,
  ) {
    this.color = options.initialColor;
  }

  show(range: Range): void {
    this.close();
    const rect = range.getBoundingClientRect();
    if (!rect.width && !rect.height) return;
    const copy = messages(this.options.language);
    const root = document.createElement('div');
    root.className = 'inkmark-toolbar';
    root.style.left = `${Math.max(4, Math.min(rect.left, window.innerWidth - 220))}px`;
    root.style.top = `${Math.max(4, rect.top - 36)}px`;

    const top = root.createDiv({ cls: 'inkmark-toolbar-top' });
    const palette = top.createDiv({ cls: 'inkmark-toolbar-colors' });
    const syncActive = () => {
      for (const dot of Array.from(palette.children) as HTMLElement[]) {
        dot.classList.toggle('is-active', dot.dataset.color === this.color);
      }
    };
    for (const ink of INK_COLORS) {
      const dot = document.createElement('span');
      dot.className = `inkmark-toolbar-dot inkmark-color-${ink.key}`;
      dot.dataset.color = ink.key;
      dot.title = copy.color[ink.key as keyof typeof copy.color] ?? ink.key;
      dot.setAttribute('role', 'button');
      dot.setAttribute('tabindex', '0');
      if (ink.key === this.color) dot.addClass('is-active');
      const apply = (event: Event) => {
        event.preventDefault();
        event.stopPropagation();
        this.color = ink.key;
        syncActive();
        if (!inputRow.hidden) return;
        void this.options.onColor(ink.key);
        this.close();
      };
      dot.addEventListener('click', apply);
      dot.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') apply(event);
      });
      palette.appendChild(dot);
    }

    new ButtonComponent(top)
      .setIcon('message-square')
      .setTooltip(copy.writeComment)
      .setClass('inkmark-toolbar-comment')
      .onClick(() => {
        inputRow.hidden = !inputRow.hidden;
        if (!inputRow.hidden) input.focus();
      });

    const inputRow = root.createDiv({ cls: 'inkmark-toolbar-input-row' });
    inputRow.hidden = true;
    const input = inputRow.createEl('input', { type: 'text', placeholder: copy.commentPlaceholder });
    const confirm = () => {
      void this.options.onConfirm(input.value, this.color);
      this.close();
    };
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      event.stopPropagation();
      confirm();
    });
    new ButtonComponent(inputRow)
      .setIcon('corner-down-left')
      .setTooltip(copy.saveComment)
      .setCta()
      .onClick(() => confirm());

    document.body.appendChild(root);
    this.element = root;

    setTimeout(() => {
      document.addEventListener('mousedown', this.onOutside, true);
      document.addEventListener('keydown', this.onKeyDown, true);
    }, 0);
  }

  private onOutside = (event: MouseEvent): void => {
    if (this.element?.contains(event.target as Node)) return;
    this.close();
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') this.close();
  };

  close(): void {
    if (!this.element) return;
    document.removeEventListener('mousedown', this.onOutside, true);
    document.removeEventListener('keydown', this.onKeyDown, true);
    this.element.remove();
    this.element = null;
    this.options.onClose?.();
  }
}
