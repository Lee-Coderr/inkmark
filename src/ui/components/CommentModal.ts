import { ButtonComponent, Modal, type App } from 'obsidian';

export interface InkColor {
  key: string;
  label: string;
  icon: string;
}

export const INK_COLORS: InkColor[] = [
  { key: 'yellow', label: '黄色', icon: 'highlighter' },
  { key: 'red', label: '红色', icon: 'flame' },
  { key: 'green', label: '绿色', icon: 'leaf' },
  { key: 'blue', label: '蓝色', icon: 'droplet' },
  { key: 'purple', label: '紫色', icon: 'flower-2' },
];

export interface CommentModalOptions {
  initialColor: string;
  onColor: (color: string) => void | Promise<void>;
  onConfirm: (text: string, color: string) => void | Promise<void>;
  onClose?: () => void;
}

export class CommentModal extends Modal {
  private color: string;

  constructor(
    app: App,
    private readonly options: CommentModalOptions,
  ) {
    super(app);
    this.color = options.initialColor;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('inkmark-modal-root');

    const header = contentEl.createDiv({ cls: 'inkmark-modal-header' });
    header.createSpan({ text: '墨评 · 添加划线评论' });

    const body = contentEl.createDiv({ cls: 'inkmark-modal-body' });
    const palette = body.createDiv({ cls: 'inkmark-color-bar' });
    for (const ink of INK_COLORS) {
      const button = new ButtonComponent(palette)
        .setIcon(ink.icon)
        .setTooltip(`立即高亮：${ink.label}`)
        .setClass('inkmark-color-button')
        .setClass(`inkmark-color-${ink.key}`)
        .onClick(() => {
          this.color = ink.key;
          void this.options.onColor(ink.key);
        });
      if (ink.key === this.color) button.setCta();
    }

    const editor = body.createDiv({ cls: 'inkmark-modal-editor' });
    const input = editor.createEl('textarea', { cls: 'inkmark-comment-input' });
    input.placeholder = '写下评论，或直接点击左侧颜色先划线…';
    input.rows = 5;

    const footer = editor.createDiv({ cls: 'inkmark-modal-footer' });
    new ButtonComponent(footer)
      .setButtonText('保存评论')
      .setCta()
      .onClick(() => {
        void this.options.onConfirm(input.value, this.color);
        this.close();
      });
    new ButtonComponent(footer).setButtonText('取消').onClick(() => this.close());
    input.focus();
  }

  onClose(): void {
    this.options.onClose?.();
    this.contentEl.empty();
  }
}
