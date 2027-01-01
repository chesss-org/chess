import { html } from 'lit';
import { coinsIcon } from '@chess/ui';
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
    const { balance, winningBalance } = this.profile;
    return html`<div class="rounded-medium bg-default-100 p-3">
      <div class="flex items-center gap-2 text-sm text-default-500">
        ${coinsIcon} Balance
      </div>
      <div class="font-display text-3xl text-warning">${money(balance)}</div>
      <div class="mb-3 text-sm text-default-500">
        Won in bets: ${money(winningBalance)}
      </div>
      <chess-button full-width color="primary" @click=${() => void this.topUp()}
        >Top up</chess-button
      >
    </div>`;
  }
}

customElements.define('app-balance', AppBalance);
