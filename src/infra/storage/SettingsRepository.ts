import { randomBytes } from 'node:crypto';
import type { DataStorePort } from '../../core/contracts/ports';
import type { InkMarkSettings } from '../../core/contracts/types';

export const DEFAULT_SETTINGS: InkMarkSettings = {
  serverEnabled: true,
  port: 8765,
  basePath: '/inkmark/v1',
  token: '',
  defaultColor: 'yellow',
  underlineStyle: 'background',
  language: 'en',
  matchDistance: 1000,
  adaptThreshold: 0.6,
};

export class SettingsRepository {
  constructor(private readonly store: DataStorePort) {}

  async load(): Promise<InkMarkSettings> {
    const raw = await this.store.readSection<Partial<InkMarkSettings>>('settings');
    const settings: InkMarkSettings = { ...DEFAULT_SETTINGS, ...(raw ?? {}) };
    if (!settings.token) {
      settings.token = randomBytes(24).toString('hex');
      await this.save(settings);
    }
    return settings;
  }

  async save(settings: InkMarkSettings): Promise<void> {
    await this.store.writeSection('settings', settings);
  }

  regenerateToken(settings: InkMarkSettings): InkMarkSettings {
    return { ...settings, token: randomBytes(24).toString('hex') };
  }
}
