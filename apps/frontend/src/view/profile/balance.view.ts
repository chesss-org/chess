import { html } from 'lit';
import type { Profile } from '../../vm/profile.model.ts';
import type { ProfileVm } from '../../vm/profile.vm.ts';
import { money } from '../../vm/format.util.ts';
import { View } from '../base.view.ts';

export class AppBalance extends View {
  static properties = {
    vm: { attribute: false },
    profile: { attribute: false },
  };
  declare vm: ProfileVm;
  declare profile: Profile;

  private async topUp() {
    const url = await this.vm.checkoutUrl();
    if (url) window.location.href = url;
  }

  render() {
    return html`<div class="mb-4">
      <div class="mb-2 flex">
        <div class="mr-3 flex flex-col justify-between">
          <h1 class="text-green-500">Income:</h1>
          <h1 class="mb-1 text-yellow-500">Balance:</h1>
        </div>
        <div class="mr-3 flex flex-col justify-between">
          <chess-chip class="mb-1"
            >${money(this.profile.winningBalance)}</chess-chip
          >
          <chess-chip class="mt-1">${money(this.profile.balance)}</chess-chip>
        </div>
      </div>
      <chess-button size="sm" full-width @click=${() => void this.topUp()}
        >Top up</chess-button
      >
    </div>`;
  }
}

customElements.define('app-balance', AppBalance);
