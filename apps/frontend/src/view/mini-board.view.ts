import { LitElement, html } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import type { ReplayPiece } from '../vm/replay.model.ts';

const place = ({ cell }: ReplayPiece) =>
  `left:${(cell.charCodeAt(0) - 97) * 12.5}%;top:${(8 - Number(cell[1])) * 12.5}%`;

// A picture of a position, not a board to play on. The squares are one background, so many boards stay cheap.
export class AppMiniBoard extends LitElement {
  static properties = {
    pieces: { attribute: false },
    highlight: { attribute: false },
  };
  declare pieces: ReplayPiece[];
  declare highlight: string | undefined;

  protected createRenderRoot() {
    return this;
  }

  render() {
    return html`<div class="squares relative aspect-square w-full rounded-sm">
      ${repeat(
        this.pieces,
        (p) => p.id,
        (p) =>
          html`<div
            class="figure absolute size-1/8 transition-[left,top] duration-500 motion-reduce:transition-none ${p.figure} ${p.side} ${
              p.cell === this.highlight ? 'bg-warning/60' : ''
            }"
            style=${place(p)}
          ></div>`,
      )}
    </div>`;
  }
}

customElements.define('app-mini-board', AppMiniBoard);
