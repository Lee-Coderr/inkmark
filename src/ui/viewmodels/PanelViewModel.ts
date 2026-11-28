import type { CommentRole, ThreadQuery, ThreadResult, ThreadStatus } from '../../core/contracts/types';
import type { NavigationPort } from '../../core/contracts/ports';
import type { InkMarkService } from '../../core/service/InkMarkService';

export interface PanelState {
  items: ThreadResult[];
  query: ThreadQuery;
  selectedId: string | null;
  currentFile: string | null;
}

export class PanelViewModel {
  private state: PanelState = {
    items: [],
    query: {},
    selectedId: null,
    currentFile: null,
  };
  private listeners = new Set<() => void>();

  constructor(
    private readonly service: InkMarkService,
    private readonly navigation: NavigationPort,
  ) {}

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getState(): PanelState {
    return this.state;
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  async refresh(): Promise<void> {
    const query: ThreadQuery = {
      ...this.state.query,
      status: this.state.query.status ?? ['open', 'done', 'invalid'],
      includeEmpty: this.state.query.includeEmpty ?? true,
    };
    const blocked =
      query.status?.length === 0 || query.role?.length === 0 || (query.colors !== undefined && query.colors.length === 0);
    const items = blocked ? [] : await this.service.list(query);
    this.state = { ...this.state, items };
    this.emit();
  }

  async setQuery(patch: Partial<ThreadQuery>): Promise<void> {
    this.state = { ...this.state, query: { ...this.state.query, ...patch } };
    await this.refresh();
  }

  setCurrentFile(file: string | null): void {
    this.state = { ...this.state, currentFile: file };
    this.emit();
  }

  async select(id: string): Promise<void> {
    this.state = { ...this.state, selectedId: id };
    this.emit();
    await this.jumpTo(id);
  }

  selectInPanel(id: string): void {
    this.state = { ...this.state, selectedId: id };
    this.emit();
  }

  async jumpTo(id: string): Promise<void> {
    const item = await this.service.get(id);
    if (item) await this.navigation.openAt(item.path, item.from, item.to);
  }

  async setStatus(id: string, status: ThreadStatus): Promise<void> {
    await this.service.updateStatus(id, status);
    await this.refresh();
  }

  async setColor(id: string, color: string): Promise<void> {
    await this.service.setColor(id, color);
    await this.refresh();
  }

  async append(id: string, text: string, role: CommentRole = 'user'): Promise<void> {
    await this.service.append(id, text, role);
    await this.refresh();
  }

  async remove(id: string): Promise<void> {
    await this.service.remove(id);
    if (this.state.selectedId === id) this.state = { ...this.state, selectedId: null };
    await this.refresh();
  }
}
