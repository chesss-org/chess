import { html } from 'lit';
import type { TournamentsVm } from '../../vm/tournaments.vm.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';
import { clockLabel } from './clock-label.util.ts';

const CLOCKS = [
  { time: 60_000, timeIncrement: 0 },
  { time: 180_000, timeIncrement: 2000 },
  { time: 600_000, timeIncrement: 5000 },
];
const STARTS = [1, 5, 15, 60];
const LENGTHS = [30, 60, 120];

const duration = (minutes: number) =>
  minutes < 60 ? `${minutes} min` : `${minutes / 60} h`;

export class AppCreateTournament extends View {
  static properties = {
    vm: { attribute: false },
    clock: { state: true },
    startsInMinutes: { state: true },
    minutes: { state: true },
    busy: { state: true },
  };
  declare vm: TournamentsVm;
  declare clock: (typeof CLOCKS)[number];
  declare startsInMinutes: number;
  declare minutes: number;
  declare busy: boolean;

  constructor() {
    super();
    this.clock = CLOCKS[1];
    this.startsInMinutes = 5;
    this.minutes = 60;
    this.busy = false;
  }

  private async create() {
    this.busy = true;
    const { clock, startsInMinutes, minutes } = this;
    const id = await this.vm
      .create({ ...clock, startsInMinutes, minutes })
      .finally(() => (this.busy = false));
    if (id) navigate(`/tournament?id=${id}`);
  }

  private choice<T>(
    name: string,
    options: T[],
    chosen: T,
    label: (option: T) => string,
    pick: (option: T) => void,
  ) {
    return html`<fieldset>
      <legend class="mb-2 text-sm text-default-500">${name}</legend>
      <div class="grid grid-flow-col auto-cols-fr gap-2">
        ${options.map(
          (option) =>
            html`<button
              class="cursor-pointer rounded-medium border-2 py-2 font-display text-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                option === chosen
                  ? 'border-warning text-warning'
                  : 'border-default-200 hover:border-default-400'
              }"
              aria-pressed=${option === chosen}
              @click=${() => pick(option)}
            >
              ${label(option)}
            </button>`,
        )}
      </div>
    </fieldset>`;
  }

  render() {
    return html`<chess-card>
      <h2 slot="header" class="text-2xl">New tournament</h2>
      <div class="flex flex-col gap-5">
        ${this.choice(
          'Clock: minutes + seconds per move',
          CLOCKS,
          this.clock,
          clockLabel,
          (clock) => (this.clock = clock),
        )}
        ${this.choice(
          'Starts in',
          STARTS,
          this.startsInMinutes,
          duration,
          (minutes) => (this.startsInMinutes = minutes),
        )}
        ${this.choice(
          'Lasts',
          LENGTHS,
          this.minutes,
          duration,
          (minutes) => (this.minutes = minutes),
        )}
      </div>
      <chess-button
        slot="footer"
        color="primary"
        full-width
        ?disabled=${this.busy}
        @click=${() => void this.create()}
        >Create</chess-button
      >
    </chess-card>`;
  }
}

customElements.define('app-create-tournament', AppCreateTournament);
