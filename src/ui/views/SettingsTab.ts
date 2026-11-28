import { PluginSettingTab, Setting, type App, type Plugin } from 'obsidian';
import type { InkMarkSettings } from '../../core/contracts/types';
import { INK_COLORS } from '../components/CommentModal';

export interface SettingsHost {
  settings: InkMarkSettings;
  saveSettings(): Promise<void>;
  restartServer(): Promise<void>;
  regenerateToken(): Promise<void>;
  copyApiUrl(): Promise<void>;
}

export class SettingsTab extends PluginSettingTab {
  constructor(
    app: App,
    plugin: Plugin,
    private readonly host: SettingsHost,
  ) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl('h2', { text: '墨评 InkMark' });

    new Setting(containerEl)
      .setName('开启本机服务')
      .setDesc('仅监听 127.0.0.1，供 AI 读取评论与回写状态')
      .addToggle((toggle) =>
        toggle.setValue(this.host.settings.serverEnabled).onChange(async (value) => {
          this.host.settings.serverEnabled = value;
          await this.host.saveSettings();
          await this.host.restartServer();
        }),
      );

    new Setting(containerEl)
      .setName('端口')
      .setDesc('本机 HTTP 服务端口')
      .addText((text) =>
        text.setValue(String(this.host.settings.port)).onChange(async (value) => {
          const port = Number(value);
          if (Number.isInteger(port) && port >= 1024 && port <= 65535) {
            this.host.settings.port = port;
            await this.host.saveSettings();
            await this.host.restartServer();
          }
        }),
      );

    new Setting(containerEl)
      .setName('API 基础路径')
      .setDesc('例如 /inkmark/v1')
      .addText((text) =>
        text.setValue(this.host.settings.basePath).onChange(async (value) => {
          this.host.settings.basePath = value.startsWith('/') ? value : `/${value}`;
          await this.host.saveSettings();
          await this.host.restartServer();
        }),
      );

    const token = new Setting(containerEl)
      .setName('访问 Token')
      .setDesc('用于请求的 Bearer Token，不要泄露给网页或第三方');
    token.addButton((button) =>
      button.setButtonText('复制地址').onClick(() => void this.host.copyApiUrl()),
    );
    token.addButton((button) =>
      button.setButtonText('重置 Token').onClick(() => void this.host.regenerateToken()),
    );
    containerEl.createDiv({ cls: 'inkmark-token-value', text: this.host.settings.token });

    new Setting(containerEl)
      .setName('默认颜色')
      .addDropdown((dropdown) => {
        for (const ink of INK_COLORS) dropdown.addOption(ink.key, ink.label);
        dropdown.setValue(this.host.settings.defaultColor).onChange(async (value) => {
          this.host.settings.defaultColor = value;
          await this.host.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName('划线样式')
      .addDropdown((dropdown) => {
        dropdown.addOption('background', '背景高亮');
        dropdown.addOption('underline', '仅下划线');
        dropdown.setValue(this.host.settings.underlineStyle).onChange(async (value) => {
          this.host.settings.underlineStyle = value as 'background' | 'underline';
          await this.host.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName('模糊匹配半径')
      .setDesc('重定位时允许搜索的字符范围')
      .addText((text) =>
        text.setValue(String(this.host.settings.matchDistance)).onChange(async (value) => {
          const parsed = Number(value);
          if (Number.isInteger(parsed) && parsed > 0) {
            this.host.settings.matchDistance = parsed;
            await this.host.saveSettings();
          }
        }),
      );

    new Setting(containerEl)
      .setName('自适应阈值')
      .setDesc('0–1；低于该比例标记为失效')
      .addText((text) =>
        text.setValue(String(this.host.settings.adaptThreshold)).onChange(async (value) => {
          const parsed = Number(value);
          if (parsed > 0 && parsed <= 1) {
            this.host.settings.adaptThreshold = parsed;
            await this.host.saveSettings();
          }
        }),
      );
  }
}
