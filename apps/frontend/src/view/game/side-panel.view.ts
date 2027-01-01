import { html } from 'lit';
import { flagIcon, plusIcon } from '@chess/ui';
import type { Side } from '@chess/contract';
import type { GameVm } from '../../vm/game/game.vm.ts';
import { avatarSeed, type Profile } from '../../vm/profile.model.ts';
import { pliesOf } from '../../vm/game/history.model.ts';
import type { SettingsVm } from '../../vm/settings.vm.ts';
import { gameSounds } from '../../vm/sounds.model.ts';
import { playerSeed } from '../player.util.ts';
import { View } from '../base.view.ts';
import { player } from '../sound.util.ts';
import '../settings.view.ts';
import './chat.view.ts';
import './clock.view.ts';
import './move-list.view.ts';

export class AppSidePanel extends View {
  static properties = {
    vm: { attribute: false },
    profile: { attribute: false },
    settings: { attribute: false },
  };
  declare vm: GameVm;
  declare settings: SettingsVm;
  declare profile: Profile | null;

  #stopSounds?: () => void;

  firstUpdated() {
    this.#stopSounds = gameSounds(this.vm, player(this.settings));
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#stopSounds?.();
  }

  // The pieces that this player has taken belong to the other side.
  private taken(by: Side) {
    const side = by === 'w' ? 'b' : 'w';
    return html`<div
      class="flex h-6 w-fit max-w-full flex-wrap overflow-hidden rounded-small bg-board-dark"
    >
      ${this.vm.board.striked.value[side].map(
        (figure) =>
          html`<div
            class="figure -mr-1.5 size-6 last:mr-0 ${figure.replace(/\d+/, '')} ${side}"
          ></div>`,
      )}
    </div>`;
  }

  private draw() {
    const vm = this.vm;
    switch (vm.draw.value) {
      case 'waiting':
        return html`<chess-button size="sm" disabled
          >Draw offered</chess-button
        >`;
      case 'incoming':
        return html`<chess-button
            size="sm"
            color="success"
            @click=${() => vm.acceptDraw()}
            >Accept draw</chess-button
          ><chess-button size="sm" @click=${() => vm.rejectDraw()}
            >Reject</chess-button
          >`;
      default:
        return html`<chess-button size="sm" @click=${() => vm.proposeDraw()}
          >Offer draw</chess-button
        >`;
    }
  }

  private player(
    side: Side,
    name: string,
    seed: string | number,
    status: unknown,
  ) {
    return html`<div
      class="flex items-center gap-3 rounded-large bg-content1 p-3"
    >
      <chess-critter seed=${seed}></chess-critter>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2">
          <span class="truncate">${name}</span>${status}
        </div>
        ${this.taken(side)}
      </div>
      <app-clock .vm=${this.vm.clock} .side=${side}></app-clock>
    </div>`;
  }

  render() {
    const { vm, profile } = this;
    const side = vm.side.value;
    const plies = pliesOf(vm.moves.value);
    const opponent = vm.config.value?.opponent;
    const online = vm.opponentOnline.value;
    const status = html`<span
      class="text-xs ${online ? 'text-success' : 'text-danger'}"
      >${online ? 'online' : 'offline'}</span
    >`;
    return html`<div class="flex h-full flex-col gap-3">
      ${this.player(
        side === 'w' ? 'b' : 'w',
        opponent?.name ?? 'Opponent',
        opponent ? playerSeed(opponent) : `opponent ${vm.config.value?.gameId}`,
        status,
      )}
      <div class="h-36 shrink-0 rounded-large bg-content1">
        <app-move-list
          class="block h-full"
          .plies=${plies}
          .count=${plies.length}
        ></app-move-list>
      </div>
      <app-chat
        class="flex min-h-60 flex-1 lg:min-h-0"
        .vm=${vm.chat}
      ></app-chat>
      ${
        vm.result.value
          ? null
          : html`<div class="flex flex-wrap gap-2">
              <chess-button size="sm" @click=${() => vm.surrender()}
                ><span slot="start">${flagIcon}</span>Surrender</chess-button
              >
              ${this.draw()}
              <chess-button size="sm" @click=${() => vm.clock.addTime()}
                ><span slot="start">${plusIcon}</span>Give time</chess-button
              >
            </div>`
      }
      ${this.player(
        side,
        profile?.name ?? 'You',
        profile ? avatarSeed(profile) : '',
        html`<span class="text-xs text-default-500">you</span>`,
      )}
      <app-settings .vm=${this.settings}></app-settings>
    </div>`;
  }
}

customElements.define('app-side-panel', AppSidePanel);
