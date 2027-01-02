import { html } from 'lit';
import type { CreateGame } from '@chess/contract';
import {
  boltIcon,
  clockIcon,
  hourglassIcon,
  type ChessSlider,
} from '@chess/ui';
import type { LobbyVm } from '../../vm/lobby.vm.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';
import { SIDE_NAMES, sideMark } from '../side.util.ts';

const sliderValue = (e: Event) => (e.target as ChessSlider).value;

const PRESETS = [
  { name: 'Bullet', minutes: 1, increment: 0, icon: boltIcon },
  { name: 'Blitz', minutes: 3, increment: 2, icon: clockIcon },
  { name: 'Rapid', minutes: 10, increment: 5, icon: hourglassIcon },
];
const SIDES = ['w', 'rand', 'b'] as const;

export class AppCreateGame extends View {
  static properties = {
    vm: { attribute: false },
    canBet: { attribute: false },
    minutes: { state: true },
    increment: { state: true },
    bet: { state: true },
    byInvite: { state: true },
  };
  declare vm: LobbyVm;
  declare canBet: boolean;
  declare minutes: number;
  declare increment: number;
  declare bet: number;
  declare byInvite: boolean;

  constructor() {
    super();
    this.canBet = false;
    this.minutes = 3;
    this.increment = 2;
    this.bet = 0;
    this.byInvite = false;
  }

  private create(side: CreateGame['side']) {
    const { minutes, increment, bet, byInvite } = this;
    this.vm.create(side, minutes, increment, bet, byInvite);
    navigate('/game');
  }

  private preset({ name, minutes, increment, icon }: (typeof PRESETS)[number]) {
    const active = this.minutes === minutes && this.increment === increment;
    return html`<button
      class="flex cursor-pointer flex-col items-center gap-1 rounded-medium border-2 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
        active
          ? 'border-warning text-warning'
          : 'border-default-200 hover:border-default-400'
      }"
      aria-pressed=${active}
      @click=${() => {
        this.minutes = minutes;
        this.increment = increment;
      }}
    >
      ${icon}
      <span class="font-display text-2xl">${minutes}+${increment}</span>
      <span class="text-xs text-default-500">${name}</span>
    </button>`;
  }

  render() {
    return html`<chess-card>
      <h2 slot="header" class="text-2xl">New game</h2>
      <div class="flex flex-col gap-5">
        <div class="grid grid-cols-3 gap-2">
          ${PRESETS.map((p) => this.preset(p))}
        </div>
        <chess-slider
          label="Minutes for each player"
          color="warning"
          step="0.5"
          min="0.5"
          max="15"
          .value=${this.minutes}
          @input=${(e: Event) => (this.minutes = sliderValue(e))}
        ></chess-slider>
        <chess-slider
          label="Seconds added after a move"
          color="warning"
          step="1"
          min="0"
          max="60"
          .value=${this.increment}
          @input=${(e: Event) => (this.increment = sliderValue(e))}
        ></chess-slider>
        <chess-slider
          label=${this.canBet ? 'Bet, $' : 'Bet, $ (log in first)'}
          color="warning"
          step="0.1"
          min="0"
          max="10"
          .value=${this.byInvite ? 0 : this.bet}
          ?disabled=${!this.canBet || this.byInvite}
          @input=${(e: Event) => (this.bet = sliderValue(e))}
        ></chess-slider>
        <label class="flex cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            class="size-5 accent-warning"
            .checked=${this.byInvite}
            @change=${() => (this.byInvite = !this.byInvite)}
          />
          Play a friend by link, no bet
        </label>
      </div>
      <div slot="footer" class="w-full">
        <p class="mb-2 text-sm text-default-500">Start playing as</p>
        <div class="grid grid-cols-3 gap-2">
          ${SIDES.map(
            (side) =>
              html`<chess-button
                color=${side === 'rand' ? 'primary' : 'default'}
                full-width
                @click=${() => this.create(side)}
                ><span slot="start" class="flex">${sideMark(side)}</span
                >${SIDE_NAMES[side]}</chess-button
              >`,
          )}
        </div>
      </div>
    </chess-card>`;
  }
}

customElements.define('app-create-game', AppCreateGame);
