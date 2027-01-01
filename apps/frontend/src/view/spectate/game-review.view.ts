import { html } from 'lit';
import { AnalysisVm, type AnalysisDeps } from '../../vm/engine/analysis.vm.ts';
import type { Ply } from '../../vm/game/history.model.ts';
import type { HistoryVm } from '../../vm/game/history.vm.ts';
import type { SettingsVm } from '../../vm/settings.vm.ts';
import { View } from '../base.view.ts';
import type { Seat } from './playback.view.ts';
import './playback.view.ts';

const VERDICTS = { mistake: 'A mistake', blunder: 'A blunder' };

const amount = (n: number, name: string) => `${n} ${name}${n === 1 ? '' : 's'}`;

// The replay of a finished game, which can also find the mistakes in it.
export class AppGameReview extends View {
  static properties = {
    history: { attribute: false },
    loadEngine: { attribute: false },
    settings: { attribute: false },
    white: { attribute: false },
    black: { attribute: false },
    title: { attribute: false },
    instead: { state: true },
  };
  declare history: HistoryVm;
  declare loadEngine: AnalysisDeps['loadEngine'];
  declare settings: SettingsVm;
  declare white: Seat;
  declare black: Seat;
  declare title: string;
  declare instead: Ply | null;
  #analysis?: AnalysisVm;

  willUpdate() {
    this.#analysis ??= new AnalysisVm(this);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#analysis?.dispose();
    this.#analysis = undefined;
  }

  private total(vm: AnalysisVm, side: 'w' | 'b') {
    const mistakes = amount(vm.count(side, 'mistake'), 'mistake');
    return `${mistakes}, ${amount(vm.count(side, 'blunder'), 'blunder')}`;
  }

  private start(vm: AnalysisVm, text: string) {
    return html`<chess-button
      color="primary"
      full-width
      @click=${() => void vm.start()}
      >${text}</chess-button
    >`;
  }

  private summary(vm: AnalysisVm) {
    const mark = vm.current.value;
    if (!mark) {
      return html`<p>White: ${this.total(vm, 'w')}</p>
        <p>Black: ${this.total(vm, 'b')}</p>`;
    }
    const shown = this.instead === mark.better;
    return html`<p class="mb-2">
        ${VERDICTS[mark.verdict]}. Better was
        <span class="text-success">${mark.better.notation}</span>.
      </p>
      <chess-button
        size="sm"
        @click=${() => (this.instead = shown ? null : mark.better)}
        >${shown ? 'Show the played move' : 'Show the better move'}</chess-button
      >`;
  }

  private note(vm: AnalysisVm) {
    const total = this.history.plies.value.length;
    if (total === 0) return null;
    switch (vm.status.value) {
      case 'idle':
        return this.start(vm, 'Find mistakes');
      case 'failed':
        return html`<p role="status" class="text-sm text-danger">
            This game could not be checked.
          </p>
          ${this.start(vm, 'Try again')}`;
      default:
        return html`<div
          role="status"
          class="rounded-large bg-content1 p-3 text-sm"
        >
          ${
            vm.status.value === 'running'
              ? html`<p class="text-default-500">
                  Checking move ${vm.marks.value.length + 1} of ${total}
                </p>`
              : null
          }
          ${this.summary(vm)}
        </div>`;
    }
  }

  render() {
    const vm = this.#analysis;
    if (!vm) return null;
    const better = vm.current.value?.better;
    return html`<app-playback
      .vm=${this.history}
      .settings=${this.settings}
      .title=${this.title}
      .white=${this.white}
      .black=${this.black}
      .marks=${vm.marks.value}
      .instead=${this.instead === better ? better : null}
      .note=${this.note(vm)}
    ></app-playback>`;
  }
}

customElements.define('app-game-review', AppGameReview);
