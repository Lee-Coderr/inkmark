import path from 'node:path';
import { EditorView } from '@codemirror/view';
import { FileSystemAdapter, MarkdownView, Menu, Notice, Plugin, TFile, type WorkspaceLeaf } from 'obsidian';

import { FileRegistry } from './core/annotations/FileRegistry';
import { ThreadService } from './core/annotations/ThreadService';
import { InkMarkService } from './core/service/InkMarkService';
import { toPosition } from './core/annotations/anchors/TextLocator';
import type { InkMarkSettings, SelectionMeta } from './core/contracts/types';
import type { NavigationPort } from './core/contracts/ports';
import { FileDataStore } from './infra/storage/FileDataStore';
import { SettingsRepository } from './infra/storage/SettingsRepository';
import { DiffAdapter } from './infra/platform/DiffAdapter';
import { Hasher } from './infra/platform/Hasher';
import { Logger } from './infra/platform/Logger';
import { ObsidianPlatform } from './infra/platform/ObsidianPlatform';
import { LocalHttpServer } from './infra/transport/LocalHttpServer';
import { SelectionToolbar } from './ui/components/SelectionToolbar';
import { cellRefFromElement, type CellPointer } from './ui/components/SelectionController';
import { SelectionController, type CapturedSelection } from './ui/components/SelectionController';
import { rememberSection } from './ui/components/DomDecorator';
import { OverlayHighlightRenderer, type OverlayItem } from './ui/components/OverlayHighlightRenderer';
import { createUnderlineExtension, inkmarkUpdateEffect, type DecorationItem } from './ui/components/UnderlineExtension';
import { messages } from './ui/i18n';
import { CommentPanelView, COMMENT_VIEW_TYPE } from './ui/views/CommentPanelView';
import { SettingsTab, type SettingsHost } from './ui/views/SettingsTab';
import { PanelViewModel } from './ui/viewmodels/PanelViewModel';

interface PendingSelection extends CapturedSelection {
  file: string;
}

export default class InkMarkPlugin extends Plugin implements SettingsHost {
  settings!: InkMarkSettings;
  private store!: FileDataStore;
  private settingsRepo!: SettingsRepository;
  private registry!: FileRegistry;
  private threads!: ThreadService;
  private service!: InkMarkService;
  private platform!: ObsidianPlatform;
  private logger!: Logger;
  private panel!: PanelViewModel;
  private server!: LocalHttpServer;
  private selectionController = new SelectionController();
  private pointerDownCell: CellPointer | null = null;
  private decorations = new Map<string, DecorationItem[]>();
  private overlayItems: OverlayItem[] = [];
  private overlay = new OverlayHighlightRenderer();
  private pending: PendingSelection | null = null;
  private createdId: string | null = null;
  private modalOpen = false;
  private ribbon: HTMLElement | null = null;
  private modifyTimers = new Map<string, ReturnType<typeof setTimeout>>();

  async onload(): Promise<void> {
    this.logger = new Logger();
    const adapter = this.app.vault.adapter;
    const vaultRoot = adapter instanceof FileSystemAdapter ? adapter.getBasePath() : '';
    const relativeDir = this.manifest.dir ?? `${this.app.vault.configDir}/plugins/inkmark`;
    const pluginDir = vaultRoot ? path.join(vaultRoot, relativeDir) : relativeDir;
    this.store = new FileDataStore(pluginDir);
    await this.store.init();
    this.settingsRepo = new SettingsRepository(this.store);
    this.settings = await this.settingsRepo.load();

    const hasher = new Hasher();
    this.platform = new ObsidianPlatform(this.app);
    this.registry = new FileRegistry(this.store, this.platform, hasher, this.logger);
    this.threads = new ThreadService(
      this.store,
      this.registry,
      this.platform,
      hasher,
      new DiffAdapter(),
      this.logger,
      () => this.settings,
    );
    await this.registry.load();
    await this.threads.load();
    await this.registry.syncFromVault();

    this.service = new InkMarkService(this.threads, this.registry, this.platform);
    const navigation: NavigationPort = {
      openAt: async (file, from, to) => this.openAt(file, from, to),
    };
    this.panel = new PanelViewModel(this.service, navigation);
    this.server = new LocalHttpServer(this.service, () => this.settings, this.logger);

    this.registerView(COMMENT_VIEW_TYPE, (leaf) => new CommentPanelView(leaf, this.panel, () => this.settings.language));
    this.ribbon = this.addRibbonIcon('message-square', this.copy().ribbon, () => void this.activatePanel());
    this.addSettingTab(new SettingsTab(this.app, this, this));
    this.registerCommands();

    this.registerEditorExtension(
      createUnderlineExtension({
        getFile: () => this.app.workspace.getActiveFile()?.path ?? null,
        getItems: (file) => this.decorations.get(file) ?? [],
      }),
    );
    this.registerMarkdownPostProcessor((element, context) => {
      const info = context.getSectionInfo(element);
      if (info) rememberSection(element, { lineStart: info.lineStart, lineEnd: info.lineEnd });
    });

    this.registerDomEvent(document, 'mousedown', (event) => {
      this.pointerDownCell = cellRefFromElement(event.target);
    });
    this.registerDomEvent(document, 'mouseup', (event) => this.handleMouseUp(event));
    this.registerDomEvent(document, 'click', (event) => this.handleClick(event));
    this.registerDomEvent(document, 'contextmenu', (event) => this.handleContextMenu(event));

    this.registerEvent(
      this.app.vault.on('modify', (file) => {
        if (file instanceof TFile && file.path.endsWith('.md')) this.scheduleRelocate(file.path);
      }),
    );
    this.registerEvent(
      this.app.vault.on('rename', (file, oldPath) => {
        if (file instanceof TFile) void this.registry.rename(oldPath, file.path);
      }),
    );
    this.registerEvent(
      this.app.vault.on('delete', (file) => {
        if (!(file instanceof TFile)) return;
        const ref = this.registry.getByPath(file.path);
        void (async () => {
          if (ref) await this.threads.removeByFile(ref.id);
          await this.registry.remove(file.path);
          await this.refreshAll();
        })();
      }),
    );
    this.registerEvent(
      this.app.workspace.on('active-leaf-change', (leaf: WorkspaceLeaf | null) => {
        const view = leaf?.view;
        if (view instanceof MarkdownView) this.panel.setCurrentFile(view.file?.path ?? null);
      }),
    );

    this.register(
      this.threads.onChange(() => {
        void this.refreshAll();
      }),
    );

    document.body.dataset.inkmarkStyle = this.settings.underlineStyle;
    await this.refreshAll();
    if (this.settings.serverEnabled) await this.startServer();
  }

  async onunload(): Promise<void> {
    await this.server?.stop();
    this.overlay.destroy();
    for (const timer of this.modifyTimers.values()) clearTimeout(timer);
    this.modifyTimers.clear();
  }

  private copy() {
    return messages(this.settings.language);
  }

  private registerCommands(): void {
    const copy = this.copy();
    for (const id of ['add-comment', 'toggle-panel', 'toggle-server', 'copy-api-url']) this.removeCommand(id);
    this.addCommand({
      id: 'add-comment',
      name: copy.commandAdd,
      callback: () => {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (view) void this.openCommentModal(view);
      },
    });
    this.addCommand({
      id: 'toggle-panel',
      name: copy.commandPanel,
      callback: () => void this.activatePanel(),
    });
    this.addCommand({
      id: 'toggle-server',
      name: copy.commandServer,
      callback: () => {
        this.settings.serverEnabled = !this.settings.serverEnabled;
        void this.saveSettings().then(() => this.restartServer());
      },
    });
    this.addCommand({
      id: 'copy-api-url',
      name: copy.commandCopy,
      callback: () => void this.copyApiUrl(),
    });
  }

  async saveSettings(): Promise<void> {
    await this.settingsRepo.save(this.settings);
    document.body.dataset.inkmarkStyle = this.settings.underlineStyle;
  }

  async restartServer(): Promise<void> {
    await this.server.stop();
    if (this.settings.serverEnabled) await this.startServer();
  }

  async regenerateToken(): Promise<void> {
    this.settings = this.settingsRepo.regenerateToken(this.settings);
    await this.saveSettings();
    await this.restartServer();
  }

  onLanguageChange(): void {
    this.registerCommands();
    if (this.ribbon) {
      this.ribbon.setAttribute('aria-label', this.copy().ribbon);
      this.ribbon.setAttribute('title', this.copy().ribbon);
    }
    for (const leaf of this.app.workspace.getLeavesOfType(COMMENT_VIEW_TYPE)) {
      const view = leaf.view;
      if (view instanceof CommentPanelView) view.applyLanguage();
    }
  }

  async copyApiUrl(): Promise<void> {
    const base = this.settings.basePath.replace(/\/$/, '');
    await navigator.clipboard.writeText(`http://127.0.0.1:${this.settings.port}${base}`);
    new Notice(this.copy().noticeCopied);
  }

  private async startServer(): Promise<void> {
    try {
      await this.server.start();
    } catch (error) {
      this.logger.error('failed to start local service', error);
      new Notice(this.copy().noticeStartFailed(error instanceof Error ? error.message : String(error)));
    }
  }

  private async activatePanel(focus = true): Promise<void> {
    const leaves = this.app.workspace.getLeavesOfType(COMMENT_VIEW_TYPE);
    const leaf = leaves[0] ?? this.app.workspace.getRightLeaf(false) ?? this.app.workspace.getRightLeaf(true);
    if (!leaf) return;
    await leaf.setViewState({ type: COMMENT_VIEW_TYPE, active: focus });
    void this.app.workspace.revealLeaf(leaf);
    await this.panel.refresh();
  }

  private scheduleRelocate(file: string): void {
    const existing = this.modifyTimers.get(file);
    if (existing) clearTimeout(existing);
    this.modifyTimers.set(
      file,
      setTimeout(() => {
        void (async () => {
          this.modifyTimers.delete(file);
          const content = await this.platform.read(file);
          if (content === null) return;
          await this.threads.relocate(file, content);
          await this.registry.ensure(file, content);
          await this.refreshAll();
        })();
      }, 300),
    );
  }

  private async refreshAll(): Promise<void> {
    await this.refreshDecorations();
    await this.panel.refresh();
  }

  private async refreshDecorations(): Promise<void> {
    const items = await this.service.list({
      status: ['open', 'done', 'invalid'],
      includeEmpty: true,
      limit: 1000,
    });
    this.decorations.clear();
    this.overlayItems = [];
    const contents = new Map<string, string>();
    for (const item of items) {
      if (!contents.has(item.path)) contents.set(item.path, (await this.platform.read(item.path)) ?? '');
      const decoration: DecorationItem = { id: item.id, from: item.from, to: item.to, color: item.color };
      const list = this.decorations.get(item.path) ?? [];
      list.push(decoration);
      this.decorations.set(item.path, list);
      this.overlayItems.push({
        id: item.id,
        path: item.path,
        kind: item.selection?.kind,
        color: item.color,
        quote: item.quote,
        sourceOffset: item.from,
        sourceEnd: item.to,
        sourceText: contents.get(item.path),
        fragments: item.selection?.fragments,
        cells: item.selection?.cells,
        table: item.selection?.table,
      });
    }

    const roots: { element: HTMLElement; path: string; editor: EditorView | null }[] = [];
    for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
      const view = leaf.view as MarkdownView;
      const editor = view.editor as unknown as { cm?: EditorView };
      editor.cm?.dispatch({ effects: inkmarkUpdateEffect.of(Date.now()) });
      if (view.file) roots.push({ element: view.containerEl, path: view.file.path, editor: editor.cm ?? null });
    }
    this.overlay.render(roots, this.overlayItems);
  }

  private handleMouseUp(event: MouseEvent): void {
    const downCell = this.pointerDownCell;
    this.pointerDownCell = null;
    if (this.modalOpen) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, select, .inkmark-card, .inkmark-toolbar')) return;
    const upCell = cellRefFromElement(event.target);
    const forced =
      downCell && upCell && downCell.table === upCell.table && (downCell.row !== upCell.row || downCell.col !== upCell.col)
        ? { table: downCell.table, start: { row: downCell.row, col: downCell.col }, end: { row: upCell.row, col: upCell.col } }
        : undefined;
    const selection = window.getSelection();
    if (!forced && (!selection || selection.isCollapsed)) return;
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (view?.file) void this.openCommentModal(view, forced);
  }

  private async handleClick(event: MouseEvent): Promise<void> {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.inkmark-panel, .inkmark-toolbar')) return;
    const element = target?.closest('[data-inkmark-id]') as HTMLElement | null;
    const id = element?.dataset.inkmarkId ?? this.overlay.hitTest(event.clientX, event.clientY);
    if (!id) return;
    this.panel.selectInPanel(id);
    await this.activatePanel(false);
    const card = document.querySelector(`.inkmark-card[data-inkmark-id="${CSS.escape(id)}"]`);
    card?.scrollIntoView({ block: 'nearest' });
  }

  private handleContextMenu(event: MouseEvent): void {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) return;
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view?.file || view.getMode() === 'source') return;
    const menu = new Menu();
    menu.addItem((item) =>
      item
        .setTitle(this.copy().menuAdd)
        .setIcon('message-square')
        .onClick(() => void this.openCommentModal(view)),
    );
    menu.showAtMouseEvent(event);
  }

  private async openCommentModal(
    view: MarkdownView,
    forced?: { table: HTMLElement; start: { row: number; col: number }; end: { row: number; col: number } },
  ): Promise<void> {
    if (!view.file) return;
    const sourceMode = view.getMode() === 'source';
    let captured: CapturedSelection | null = null;
    const content = (await this.platform.read(view.file.path)) ?? '';
    const domSelection = window.getSelection();
    const domRange = domSelection && domSelection.rangeCount > 0 ? domSelection.getRangeAt(0) : null;
    const anchor =
      domRange?.startContainer.nodeType === Node.ELEMENT_NODE
        ? (domRange.startContainer as HTMLElement)
        : domRange?.startContainer.parentElement;
    const inRenderedTable = !!anchor?.closest('table');

    if (forced) {
      captured = this.selectionController.captureDom(
        domSelection,
        content,
        sourceMode ? 'live-preview' : 'reading',
        forced,
      );
    } else if (inRenderedTable && domSelection) {
      captured = this.selectionController.captureDom(
        domSelection,
        content,
        sourceMode ? 'live-preview' : 'reading',
      );
    }
    if (!captured && sourceMode) {
      captured = this.selectionController.captureSource(view.editor);
    }
    if (!captured && domSelection) {
      captured = this.selectionController.captureDom(
        domSelection,
        content,
        sourceMode ? 'live-preview' : 'reading',
      );
    }
    if (!captured) {
      new Notice(this.copy().noticeSelectFirst);
      return;
    }
    this.pending = { ...captured, file: view.file.path };
    this.createdId = null;
    const toolbar = new SelectionToolbar(this.app, {
      initialColor: this.settings.defaultColor,
      language: this.settings.language,
      onColor: (color) => {
        if (this.createdId) {
          void this.service.setColor(this.createdId, color).then(() => this.refreshAll());
          return;
        }
        void this.createFromPending(undefined, color).then((id) => {
          this.createdId = id;
          this.panel.selectInPanel(id);
          return this.refreshAll();
        });
      },
      onConfirm: (text, color) => {
        void (async () => {
          if (this.createdId) {
            if (text.trim()) await this.service.append(this.createdId, text.trim(), 'user');
          } else {
            await this.createFromPending(text.trim() || undefined, color);
          }
          this.createdId = null;
          await this.refreshAll();
        })();
      },
      onClose: () => {
        this.modalOpen = false;
        this.pending = null;
        this.createdId = null;
      },
    });
    this.modalOpen = true;
    const activeSelection = window.getSelection();
    let range = activeSelection && activeSelection.rangeCount > 0 ? activeSelection.getRangeAt(0) : document.createRange();
    if (forced && range.collapsed) {
      const rows = Array.from(forced.table.querySelectorAll('tr'));
      const cell = rows[forced.end.row]?.children[forced.end.col];
      if (cell) {
        const cellRange = document.createRange();
        cellRange.selectNodeContents(cell);
        range = cellRange;
      }
    }
    toolbar.show(range);
  }

  private async createFromPending(comment: string | undefined, color: string): Promise<string> {
    const pending = this.pending;
    if (!pending) throw new Error('no pending selection');
    const selection: SelectionMeta = pending.selection;
    const thread = await this.service.create({
      file: pending.file,
      from: pending.from,
      to: pending.to,
      quote: pending.quote,
      comment,
      color,
      role: 'user',
      selection,
    });
    return thread.id;
  }

  private async openAt(file: string, from: number, to: number): Promise<void> {
    const abstract = this.app.vault.getAbstractFileByPath(file);
    if (!(abstract instanceof TFile)) return;
    const content = (await this.platform.read(file)) ?? '';
    const startPosition = toPosition(content, from);
    const endPosition = toPosition(content, to);
    const selection = {
      from: { line: startPosition.line, ch: startPosition.column },
      to: { line: endPosition.line, ch: endPosition.column },
    };
    await this.app.workspace.openLinkText(file, '', false, {
      active: true,
      eState: {
        line: startPosition.line,
        ch: startPosition.column,
        selections: [selection],
      },
    });
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (view?.getMode() === 'source') {
      const start = view.editor.offsetToPos(from);
      const end = view.editor.offsetToPos(to);
      view.editor.setSelection(start, end);
      view.editor.scrollIntoView({ from: start, to: end }, true);
      view.editor.focus();
    }
  }
}
