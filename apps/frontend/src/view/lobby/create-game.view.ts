import { html } from 'lit';
import type { CreateGame } from '@chess/contract';
import type { ChessSlider } from '@chess/ui';
import type { LobbyVm } from '../../vm/lobby.vm.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';

const sliderValue = (e: Event) => (e.target as ChessSlider).value;

export class AppCreateGame extends View {
  static properties = {
    vm: { attribute: false },
    canBet: { attribute: false },
    minutes: { state: true },
    increment: { state: true },
    bet: { state: true },
  };
  declare vm: LobbyVm;
  declare canBet: boolean;
  declare minutes: number;
  declare increment: number;
  declare bet: number;

  constructor() {
    super();
    this.canBet = false;
    this.minutes = 6;
    this.increment = 15;
    this.bet = 0;
  }

  private create(side: CreateGame['side']) {
    this.vm.create(side, this.minutes, this.increment, this.bet);
    navigate('/game');
  }

  render() {
    return html`<chess-card divided>
      <h1 slot="header">Create game</h1>
      <div class="mt-2 flex flex-col gap-5">
        <chess-slider
          class="max-w-md"
          label="Max Time - minutes"
          color="warning"
          step="0.5"
          min="0.5"
          max="15"
          .value=${this.minutes}
          @input=${(e: Event) => (this.minutes = sliderValue(e))}
        ></chess-slider>
        <chess-slider
          class="max-w-md"
          label="Time increment - seconds"
          color="warning"
          step="1"
          min="0"
          max="60"
          .value=${this.increment}
          @input=${(e: Event) => (this.increment = sliderValue(e))}
        ></chess-slider>
        <chess-slider
          class="max-w-md"
          label="Bet"
          color="warning"
          step="0.1"
          min="0"
          max="10"
          .value=${this.bet}
          ?disabled=${!this.canBet}
          @input=${(e: Event) => (this.bet = sliderValue(e))}
        ></chess-slider>
      </div>
      <chess-button-group slot="footer" full-width class="mt-0.5 w-full">
        <chess-button variant="bordered" @click=${() => this.create('w')}
          >W</chess-button
        >
        <chess-button variant="bordered" @click=${() => this.create('b')}
          >B</chess-button
        >
        <chess-button variant="bordered" @click=${() => this.create('rand')}
          >Rand</chess-button
        >
      </chess-button-group>
    </chess-card>`;
  }
}

customElements.define('app-create-game', AppCreateGame);
