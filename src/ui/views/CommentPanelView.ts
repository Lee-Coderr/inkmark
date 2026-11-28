import { ItemView, type WorkspaceLeaf } from 'obsidian';
import type { CommentRole, ThreadStatus, UiLanguage } from '../../core/contracts/types';
import type { PanelViewModel } from '../viewmodels/PanelViewModel';
import { colorName, messages } from '../i18n';
import { INK_COLORS } from '../components/CommentModal';
import { renderCommentCard } from '../components/CommentCard';

const STATUS_IDS: ThreadStatus[] = ['open', 'done', 'invalid'];
const ROLE_IDS: CommentRole[] = ['user', 'ai'];

export const COMMENT_VIEW_TYPE = 'inkmark-comments';

export class CommentPanelView extends ItemView {
  private unsubscribe: (() => void) | undefined;
  private listEl: HTMLElement | undefined;
  private searchEl: HTMLInputElement | undefined;
  private readonly statuses = new Set<ThreadStatus>(STATUS_IDS);
  private readonly roles = new Set<CommentRole>(ROLE_IDS);
  private readonly colors = new Set(INK_COLORS.map((ink) => ink.key));
  private includeEmpty = true;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly viewModel: PanelViewModel,
    private readonly language: () => UiLanguage,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return COMMENT_VIEW_TYPE;
  }

  getDisplayText(): string {
    return messages(this.language()).panelTitle;
  }

  getIcon(): string {
    return 'message-square';
  }

  async onOpen(): Promise<void> {
    this.renderChrome();
    this.unsubscribe = this.viewModel.subscribe(() => this.render());
    await this.viewModel.refresh();
  }

  applyLanguage(): void {
    const query = this.searchEl?.value ?? '';
    this.renderChrome();
    if (this.searchEl) this.searchEl.value = query;
    this.render();
    const header = (this.leaf as unknown as { tabHeaderInnerTitleEl?: HTMLElement }).tabHeaderInnerTitleEl;
    if (header) header.textContent = this.getDisplayText();
  }

  private renderChrome(): void {
    const copy = messages(this.language());
    const root = this.contentEl;
    root.empty();
    root.addClass('inkmark-panel');

    const filters = root.createDiv({ cls: 'inkmark-filters' });
    const search = filters.createEl('input', { type: 'search', placeholder: copy.search });
    search.oninput = () => void this.viewModel.setQuery({ q: search.value || undefined });
    this.searchEl = search;

    this.mountChips(
      filters,
      copy.statusLabel,
      STATUS_IDS.map((id) => ({ id, label: copy.status[id] })),
      this.statuses,
      (status) => void this.viewModel.setQuery({ status }),
    );
    this.mountChips(
      filters,
      copy.roleLabel,
      ROLE_IDS.map((id) => ({ id, label: copy.role[id] })),
      this.roles,
      (role) => void this.viewModel.setQuery({ role }),
    );

    const colorRow = filters.createDiv({ cls: 'inkmark-filter-group' });
    colorRow.createSpan({ cls: 'inkmark-filter-label', text: copy.colorLabel });
    for (const ink of INK_COLORS) {
      const on = this.colors.has(ink.key);
      const label = colorName(this.language(), ink.key);
      const chip = colorRow.createEl('button', {
        cls: `inkmark-chip inkmark-chip-swatch inkmark-color-${ink.key}${on ? ' is-on' : ''}`,
      });
      chip.type = 'button';
      chip.setAttribute('aria-label', label);
      chip.setAttribute('aria-pressed', String(on));
      chip.title = label;
      chip.onclick = () => {
        this.toggleSet(this.colors, ink.key);
        chip.classList.toggle('is-on', this.colors.has(ink.key));
        chip.setAttribute('aria-pressed', String(this.colors.has(ink.key)));
        void this.viewModel.setQuery({ colors: [...this.colors] });
      };
    }

    const markRow = filters.createDiv({ cls: 'inkmark-filter-group' });
    const markChip = markRow.createEl('button', {
      cls: `inkmark-chip${this.includeEmpty ? ' is-on' : ''}`,
      text: copy.marksOnly,
    });
    markChip.type = 'button';
    markChip.title = copy.marksOnlyTip;
    markChip.setAttribute('aria-pressed', String(this.includeEmpty));
    markChip.onclick = () => {
      this.includeEmpty = !this.includeEmpty;
      markChip.classList.toggle('is-on', this.includeEmpty);
      markChip.setAttribute('aria-pressed', String(this.includeEmpty));
      void this.viewModel.setQuery({ includeEmpty: this.includeEmpty });
    };

    this.listEl = root.createDiv({ cls: 'inkmark-card-list' });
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
      const on = selected.has(option.id);
      const chip = row.createEl('button', { cls: `inkmark-chip${on ? ' is-on' : ''}`, text: option.label });
      chip.type = 'button';
      chip.setAttribute('aria-pressed', String(on));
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
        renderCommentCard(
          item,
          item.id === selectedId,
          {
            select: (id) => void this.viewModel.select(id),
            status: (id, value) => void this.viewModel.setStatus(id, value),
            color: (id, value) => void this.viewModel.setColor(id, value),
            append: (id, text) => void this.viewModel.append(id, text, 'user'),
            remove: (id) => void this.viewModel.remove(id),
          },
          this.language(),
        ),
      );
    }
  }
}
