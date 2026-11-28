import { ButtonComponent, ItemView, type WorkspaceLeaf } from 'obsidian';
import type { CommentRole, ThreadStatus } from '../../core/contracts/types';
import type { PanelViewModel } from '../viewmodels/PanelViewModel';
import { INK_COLORS } from '../components/CommentModal';
import { renderCommentCard } from '../components/CommentCard';

export const COMMENT_VIEW_TYPE = 'inkmark-comments';

export class CommentPanelView extends ItemView {
  private unsubscribe: (() => void) | undefined;
  private listEl: HTMLElement | undefined;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly viewModel: PanelViewModel,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return COMMENT_VIEW_TYPE;
  }

  getDisplayText(): string {
    return '墨评评论';
  }

  getIcon(): string {
    return 'message-square';
  }

  async onOpen(): Promise<void> {
    const root = this.contentEl;
    root.empty();
    root.addClass('inkmark-panel');

    const filters = root.createDiv({ cls: 'inkmark-filters' });
    const search = filters.createEl('input', { type: 'search', placeholder: '搜索评论…' });
    search.oninput = () => void this.viewModel.setQuery({ q: search.value || undefined });

    const status = filters.createEl('select', { cls: 'inkmark-filter' });
    status.createEl('option', { value: '', text: '全部状态' });
    for (const value of ['open', 'done', 'invalid'] as ThreadStatus[]) {
      status.createEl('option', { value, text: value === 'open' ? '开放' : value === 'done' ? '完成' : '失效' });
    }
    status.onchange = () => {
      const value = status.value as ThreadStatus | '';
      void this.viewModel.setQuery({ status: value ? [value] : ['open', 'done', 'invalid'] });
    };

    const role = filters.createEl('select', { cls: 'inkmark-filter' });
    role.createEl('option', { value: '', text: '全部角色' });
    role.createEl('option', { value: 'user', text: '用户' });
    role.createEl('option', { value: 'ai', text: 'AI' });
    role.onchange = () => void this.viewModel.setQuery({ role: role.value ? [role.value as CommentRole] : undefined });

    const color = filters.createEl('select', { cls: 'inkmark-filter' });
    color.createEl('option', { value: '', text: '全部颜色' });
    for (const ink of INK_COLORS) color.createEl('option', { value: ink.key, text: ink.label });
    color.onchange = () => void this.viewModel.setQuery({ color: color.value || undefined });

    const emptyToggle = new ButtonComponent(filters)
      .setIcon('loader-circle')
      .setTooltip('显示空评论（仅划线）')
      .setClass('inkmark-filter-button')
      .onClick(() => void this.viewModel.setQuery({ includeEmpty: !this.viewModel.getState().query.includeEmpty }));
    emptyToggle.setDisabled(false);

    this.listEl = root.createDiv({ cls: 'inkmark-card-list' });
    this.unsubscribe = this.viewModel.subscribe(() => this.render());
    await this.viewModel.refresh();
  }

  async onClose(): Promise<void> {
    this.unsubscribe?.();
  }

  private render(): void {
    if (!this.listEl) return;
    const { items, selectedId } = this.viewModel.getState();
    this.listEl.empty();
    for (const item of items) {
      this.listEl.appendChild(
        renderCommentCard(item, item.id === selectedId, {
          select: (id) => void this.viewModel.select(id),
          status: (id, value) => void this.viewModel.setStatus(id, value),
          color: (id, value) => void this.viewModel.setColor(id, value),
          append: (id, text) => void this.viewModel.append(id, text, 'user'),
          remove: (id) => void this.viewModel.remove(id),
        }),
      );
    }
  }
}
