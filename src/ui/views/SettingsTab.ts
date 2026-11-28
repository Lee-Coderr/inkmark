import { PluginSettingTab, Setting, type App, type Plugin } from 'obsidian';
import type { InkMarkSettings, UiLanguage } from '../../core/contracts/types';
import { colorName, messages } from '../i18n';
import { INK_COLORS } from '../components/CommentModal';

export interface SettingsHost {
  settings: InkMarkSettings;
  saveSettings(): Promise<void>;
  restartServer(): Promise<void>;
  regenerateToken(): Promise<void>;
  copyApiUrl(): Promise<void>;
  onLanguageChange(): void;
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
    const copy = messages(this.host.settings.language);
    containerEl.empty();
    containerEl.createEl('h2', { text: copy.settingsTitle });
    const heading = (name: string) => new Setting(containerEl).setName(name).setHeading();

    heading(copy.sectionGeneral);
    new Setting(containerEl)
      .setName(copy.languageName)
      .setDesc(copy.languageDesc)
      .addDropdown((dropdown) => {
        dropdown.addOption('en', copy.languageEn);
        dropdown.addOption('zh', copy.languageZh);
        dropdown.setValue(this.host.settings.language === 'zh' ? 'zh' : 'en').onChange(async (value) => {
          this.host.settings.language = value as UiLanguage;
          await this.host.saveSettings();
          this.host.onLanguageChange();
          this.display();
        });
      });

    heading(copy.sectionService);
    new Setting(containerEl)
      .setName(copy.serverName)
      .setDesc(copy.serverDesc)
      .addToggle((toggle) =>
        toggle.setValue(this.host.settings.serverEnabled).onChange(async (value) => {
          this.host.settings.serverEnabled = value;
          await this.host.saveSettings();
          await this.host.restartServer();
        }),
      );

    new Setting(containerEl)
      .setName(copy.portName)
      .setDesc(copy.portDesc)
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
      .setName(copy.basePathName)
      .setDesc(copy.basePathDesc)
      .addText((text) =>
        text.setValue(this.host.settings.basePath).onChange(async (value) => {
          this.host.settings.basePath = value.startsWith('/') ? value : `/${value}`;
          await this.host.saveSettings();
          await this.host.restartServer();
        }),
      );

    const token = new Setting(containerEl)
      .setName(copy.tokenName)
      .setDesc(copy.tokenDesc);
    token.addButton((button) => button.setButtonText(copy.copyUrl).onClick(() => void this.host.copyApiUrl()));
    token.addButton((button) => button.setButtonText(copy.resetToken).onClick(() => void this.host.regenerateToken()));
    containerEl.createDiv({ cls: 'inkmark-token-value', text: this.host.settings.token });

    heading(copy.sectionStyle);
    new Setting(containerEl)
      .setName(copy.defaultColor)
      .addDropdown((dropdown) => {
        for (const ink of INK_COLORS) dropdown.addOption(ink.key, colorName(this.host.settings.language, ink.key));
        dropdown.setValue(this.host.settings.defaultColor).onChange(async (value) => {
          this.host.settings.defaultColor = value;
          await this.host.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName(copy.styleName)
      .addDropdown((dropdown) => {
        dropdown.addOption('background', copy.styleBackground);
        dropdown.addOption('underline', copy.styleUnderline);
        dropdown.setValue(this.host.settings.underlineStyle).onChange(async (value) => {
          this.host.settings.underlineStyle = value as 'background' | 'underline';
          await this.host.saveSettings();
        });
      });

    heading(copy.sectionRelocate);
    new Setting(containerEl)
      .setName(copy.matchDistance)
      .setDesc(copy.matchDistanceDesc)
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
      .setName(copy.threshold)
      .setDesc(copy.thresholdDesc)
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
