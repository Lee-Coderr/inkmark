import { TFile, type App } from 'obsidian';
import type { FileContentPort } from '../../core/contracts/ports';

export class ObsidianPlatform implements FileContentPort {
  constructor(private readonly app: App) {}

  async read(file: string): Promise<string | null> {
    const abstract = this.app.vault.getAbstractFileByPath(file);
    if (!(abstract instanceof TFile)) return null;
    return this.app.vault.adapter.read(file);
  }

  async listMarkdownFiles(): Promise<string[]> {
    return this.app.vault.getMarkdownFiles().map((file) => file.path);
  }

  async renameFile(oldPath: string, newPath: string): Promise<void> {
    const abstract = this.app.vault.getAbstractFileByPath(oldPath);
    if (abstract instanceof TFile) await this.app.vault.rename(abstract, newPath);
  }

  async deleteFile(file: string): Promise<void> {
    const abstract = this.app.vault.getAbstractFileByPath(file);
    if (abstract instanceof TFile) await this.app.fileManager.trashFile(abstract);
  }
}
