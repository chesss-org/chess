import { signal, type ReadonlySignal } from '@preact/signals-core';
import type { SettingsStore } from '../data/settings.store.ts';

// Kept in this browser, so they also work without an account.
export class SettingsVm {
  #store: Pick<SettingsStore, 'get' | 'save'>;
  #theme = signal('arcade');
  #sound = signal(true);
  // A name from board-themes.css.
  readonly theme: ReadonlySignal<string> = this.#theme;
  readonly sound: ReadonlySignal<boolean> = this.#sound;

  constructor(store: Pick<SettingsStore, 'get' | 'save'>) {
    this.#store = store;
    const { theme, sound } = store.get();
    if (theme) this.#theme.value = theme;
    this.#sound.value = sound !== false;
  }

  setTheme(theme: string) {
    this.#theme.value = theme;
    this.#save();
  }

  toggleSound() {
    this.#sound.value = !this.#sound.value;
    this.#save();
  }

  #save() {
    this.#store.save({ theme: this.#theme.value, sound: this.#sound.value });
  }
}
