import { html } from 'lit';
import type { SettingsVm } from '../vm/settings.vm.ts';
import { View } from './base.view.ts';
import { player } from './sound.util.ts';

// Colors: board-themes.css.
const THEMES = ['arcade', 'forest', 'ocean', 'wood'];

// Board theme and sound, in one row that fits beside a board.
export class AppSettings extends View {
  static properties = { vm: { attribute: false } };
  declare vm: SettingsVm;

  private toggleSound() {
    this.vm.toggleSound();
    player(this.vm)('move');
  }

  private theme(name: string) {
    const chosen = this.vm.theme.value === name;
    return html`<button
      data-board=${name}
      style="background-size:100%"
      class="squares size-8 cursor-pointer rounded-small ${
        chosen ? 'ring-2 ring-warning' : ''
      }"
      aria-label=${`Board theme ${name}`}
      aria-pressed=${chosen}
      title=${name}
      @click=${() => this.vm.setTheme(name)}
    ></button>`;
  }

  render() {
    return html`<div class="flex flex-wrap items-center gap-3">
      ${THEMES.map((name) => this.theme(name))}
      <chess-button size="sm" @click=${() => this.toggleSound()}
        >Sound: ${this.vm.sound.value ? 'on' : 'off'}</chess-button
      >
    </div>`;
  }
}

customElements.define('app-settings', AppSettings);
