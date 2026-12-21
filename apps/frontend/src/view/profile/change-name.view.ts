import { html } from 'lit';
import type { ChessInput } from '@chess/ui';
import type { ProfileVm } from '../../vm/profile.vm.ts';
import { View } from '../base.view.ts';

export class AppChangeName extends View {
  static properties = {
    vm: { attribute: false },
    name: { attribute: false },
    open: { state: true },
    draft: { state: true },
  };
  declare vm: ProfileVm;
  declare name: string;
  declare open: boolean;
  declare draft: string | null;

  constructor() {
    super();
    this.open = false;
    this.draft = null;
  }

  render() {
    const value = this.draft ?? this.name;
    return html`<div class="mb-2 w-full">
      <chess-button
        size="sm"
        full-width
        @click=${() => (this.open = !this.open)}
        >Change name</chess-button
      >
      ${
        this.open
          ? html`<div class="mt-1 flex items-center">
              <chess-input
                size="sm"
                class="[&::part(input)]:h-10"
                .value=${value}
                @input=${(e: Event) =>
                  (this.draft = (e.target as ChessInput).value)}
              ></chess-input>
              <chess-button
                class="ml-1 [&::part(base)]:h-10"
                size="sm"
                @click=${() => void this.vm.rename(value)}
                >Save</chess-button
              >
            </div>`
          : null
      }
    </div>`;
  }
}

customElements.define('app-change-name', AppChangeName);
