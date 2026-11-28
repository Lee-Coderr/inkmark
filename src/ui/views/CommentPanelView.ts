import { ItemView, type WorkspaceLeaf } from 'obsidian';
import type { CommentRole, ThreadStatus } from '../../core/contracts/types';
import type { PanelViewModel } from '../viewmodels/PanelViewModel';
import { INK_COLORS } from '../components/CommentModal';
import { renderCommentCard } from '../components/CommentCard';

const STATUSES: Array<{ id: ThreadStatus; label: string }> = [
  { id: 'open', label: '开放' },
  { id: 'done', label: '完成' },
  { id: 'invalid', label: '失效' },
];
const ROLES: Array<{ id: CommentRole; label: string }> = [
  { id: 'user', label: '我' },
  { id: 'ai', label: 'AI' },
];

export const COMMENT_VIEW_TYPE = 'inkmark-comments';

export class CommentPanelView extends ItemView {
  private unsubscribe: (() => void) | undefined;
  private listEl: HTMLElement | undefined;
  private readonly statuses = new Set<ThreadStatus>(STATUSES.map((item) => item.id));
  private readonly roles = new Set<CommentRole>(ROLES.map((item) => item.id));
  private readonly colors = new Set(INK_COLORS.map((ink) => ink.key));
  private includeEmpty = true;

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

    this.mountChips(filters, '状态', STATUSES, this.statuses, (status) => void this.viewModel.setQuery({ status }));
    this.mountChips(filters, '角色', ROLES, this.roles, (role) => void this.viewModel.setQuery({ role }));

    const colorRow = filters.createDiv({ cls: 'inkmark-filter-group' });
    colorRow.createSpan({ cls: 'inkmark-filter-label', text: '颜色' });
    for (const ink of INK_COLORS) {
      const chip = colorRow.createEl('button', { cls: `inkmark-chip inkmark-chip-swatch inkmark-color-${ink.key} is-on` });
      chip.type = 'button';
      chip.setAttribute('aria-label', ink.label);
      chip.setAttribute('aria-pressed', 'true');
      chip.title = ink.label;
      chip.onclick = () => {
        this.toggleSet(this.colors, ink.key);
        chip.classList.toggle('is-on', this.colors.has(ink.key));
        chip.setAttribute('aria-pressed', String(this.colors.has(ink.key)));
        void this.viewModel.setQuery({ colors: [...this.colors] });
      };
    }

    const markRow = filters.createDiv({ cls: 'inkmark-filter-group' });
    const markChip = markRow.createEl('button', { cls: 'inkmark-chip is-on', text: '仅划线' });
    markChip.type = 'button';
    markChip.title = '包含只有划线、还没有评论文字的条目';
    markChip.setAttribute('aria-pressed', 'true');
    markChip.onclick = () => {
      this.includeEmpty = !this.includeEmpty;
      markChip.classList.toggle('is-on', this.includeEmpty);
      markChip.setAttribute('aria-pressed', String(this.includeEmpty));
      void this.viewModel.setQuery({ includeEmpty: this.includeEmpty });
    };

    this.listEl = root.createDiv({ cls: 'inkmark-card-list' });
    this.unsubscribe = this.viewModel.subscribe(() => this.render());
    await this.viewModel.refresh();
  }

  async onClose(): Promise<void> {
    this.unsubscribe?.();
  }

  private mountChips<T extends string>(
    parent: HTMLElement,
    label: string,
    options: Array<{ id: T; label: string }>,
    selected: Set<T>,
    apply: (values: T[]) => void,
  ): void {
    const row = parent.createDiv({ cls: 'inkmark-filter-group' });
    row.createSpan({ cls: 'inkmark-filter-label', text: label });
    for (const option of options) {
      const chip = row.createEl('button', { cls: 'inkmark-chip is-on', text: option.label });
      chip.type = 'button';
      chip.setAttribute('aria-pressed', 'true');
      chip.onclick = () => {
        this.toggleSet(selected, option.id);
        chip.classList.toggle('is-on', selected.has(option.id));
        chip.setAttribute('aria-pressed', String(selected.has(option.id)));
        apply([...selected]);
      };
    }
  }

  private toggleSet<T>(selected: Set<T>, value: T): void {
    if (selected.has(value)) selected.delete(value);
    else selected.add(value);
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
