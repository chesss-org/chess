const KEY = 'settings';

export type Settings = { theme: string; sound: boolean };

export class SettingsStore {
  get(): Partial<Settings> {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? {};
    } catch {
      return {};
    }
  }

  save(settings: Settings) {
    localStorage.setItem(KEY, JSON.stringify(settings));
  }
}
