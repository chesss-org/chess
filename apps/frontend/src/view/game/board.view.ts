import { html } from 'lit';
import type { Side } from '@chess/contract';
import type { BoardVm } from '../../vm/game/board.vm.ts';
import { View } from '../base.view.ts';

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = [0, 1, 2, 3, 4, 5, 6, 7];

export class AppBoard extends View {
  static properties = {
    vm: { attribute: false },
    side: { attribute: false },
  };
  declare vm: BoardVm;
  declare side: Side;

  render() {
    const board = this.vm.board.value;
    const { cell: selected, moves } = this.vm.selection.value;
    const shah = this.vm.shah.value;
    const rows = RANKS.map(
      (i) =>
        html`<div class="flex">
          ${LETTERS.map((letter, j) => {
            const cell = `${letter}${i + 1}`;
            const figure = board.w[cell] || board.b[cell];
            const side = board.w[cell] ? 'w' : board.b[cell] ? 'b' : null;
            const color = (i + j) % 2 === 0 ? 'bg-stone-500' : 'bg-stone-200';
            const background =
              selected === cell
                ? 'bg-slate-400'
                : side === shah?.shachedSide && figure === 'Kn'
                  ? 'bg-red-500 shadow-lg shadow-inner shadow-red-950'
                  : color;
            const piece = figure ? `${figure.replace(/\d/, '')} ${side}` : '';
            return html`<div
              class="figure flex size-20 items-center justify-center ${background} ${piece}"
              @click=${() => this.vm.click(cell)}
            >
              ${
                moves.includes(cell)
                  ? html`<span
                      class="h-5 w-5 rounded-full bg-slate-400"
                    ></span>`
                  : null
              }
            </div>`;
          })}
        </div>`,
    );
    return html`<div class="flex flex-col">
      ${this.side === 'w' ? rows.reverse() : rows}
    </div>`;
  }
}

customElements.define('app-board', AppBoard);
