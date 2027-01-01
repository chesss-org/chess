import { html } from 'lit';
import type { PromotionPiece, Side } from '@chess/contract';
import type { PlayableBoard } from '../../vm/game/board.vm.ts';
import { View } from '../base.view.ts';

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const PROMOTIONS: Record<PromotionPiece, string> = {
  Q: 'queen',
  R: 'rook',
  B: 'bishop',
  K: 'knight',
};
const RANKS = [0, 1, 2, 3, 4, 5, 6, 7];

const label = (text: string, position: string) =>
  html`<span
    class="pointer-events-none absolute text-xs text-black/60 ${position}"
    >${text}</span
  >`;

export class AppBoard extends View {
  static properties = {
    vm: { attribute: false },
    side: { attribute: false },
  };
  declare vm: PlayableBoard;
  declare side: Side;

  private promotionPicker() {
    return html`<div
      class="absolute inset-0 z-10 m-auto flex size-fit rounded-medium bg-board-light shadow-large"
    >
      ${Object.entries(PROMOTIONS).map(
        ([piece, name]) =>
          html`<button
            class="figure size-(--cell) cursor-pointer hover:bg-warning ${piece} ${this.side}"
            aria-label=${`Promote to ${name}`}
            @click=${() => this.vm.promote(piece as PromotionPiece)}
          ></button>`,
      )}
    </div>`;
  }

  render() {
    const board = this.vm.board.value;
    const { cell: selected, moves } = this.vm.selection.value;
    const shah = this.vm.shah.value;
    const isWhite = this.side === 'w';
    // Each player sees their own pieces at the bottom.
    const ranks = isWhite ? RANKS.toReversed() : RANKS;
    const files = isWhite ? LETTERS : LETTERS.toReversed();
    const rows = ranks.map(
      (i) =>
        html`<div class="flex">
          ${files.map((letter) => {
            const j = LETTERS.indexOf(letter);
            const cell = `${letter}${i + 1}`;
            const figure = board.w[cell] || board.b[cell];
            const side = board.w[cell] ? 'w' : board.b[cell] ? 'b' : null;
            const color =
              (i + j) % 2 === 0 ? 'bg-board-dark' : 'bg-board-light';
            const background =
              selected === cell
                ? 'bg-warning'
                : side === shah?.shachedSide && figure === 'Kn'
                  ? 'bg-danger'
                  : color;
            const piece = figure ? `${figure.replace(/\d+/, '')} ${side}` : '';
            return html`<div
              data-cell=${cell}
              class="figure relative flex size-(--cell) items-center justify-center ${background} ${piece}"
              @click=${() => this.vm.click(cell)}
            >
              ${
                moves.includes(cell)
                  ? html`<span
                      class="size-1/4 rounded-full bg-warning ring-2 ring-black/30"
                    ></span>`
                  : null
              }
              ${letter === files[0] ? label(String(i + 1), 'top-0.5 left-1') : null}
              ${i === ranks[7] ? label(letter, 'right-1 bottom-0') : null}
            </div>`;
          })}
        </div>`,
    );
    return html`<div
      class="relative flex flex-col overflow-hidden rounded-medium [--cell:min(5rem,calc((100vw-2rem)/8),calc((100vh-7rem)/8))]"
    >
      ${rows} ${this.vm.promotion.value ? this.promotionPicker() : null}
    </div>`;
  }
}

customElements.define('app-board', AppBoard);
