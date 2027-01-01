import { html, nothing } from 'lit';
import type { Ply } from '../../vm/game/history.model.ts';
import type { Mark } from '../../vm/engine/analysis.vm.ts';
import { View } from '../base.view.ts';

const MARKS = {
  mistake: { sign: '?', color: 'text-warning' },
  blunder: { sign: '??', color: 'text-danger' },
};

// Without `select` it only shows the moves.
export class AppMoveList extends View {
  static properties = {
    plies: { attribute: false },
    count: { attribute: false },
    select: { attribute: false },
    marks: { attribute: false },
  };
  declare plies: Ply[];
  declare count: number;
  declare select?: (count: number) => void;
  declare marks?: (Mark | null)[];

  updated() {
    // Not scrollIntoView: that would also scroll the page.
    const list = this.querySelector('ol');
    const current = this.querySelector<HTMLElement>('[aria-current]');
    if (!list || !current) return;
    list.scrollTop = current.offsetTop - list.clientHeight / 2;
  }

  private ply({ notation }: Ply, count: number) {
    const current = this.count === count;
    const mark = this.marks?.[count - 1];
    const { sign, color } = mark ? MARKS[mark.verdict] : {};
    const look = `rounded-small px-2 py-0.5 text-left ${current ? 'bg-warning text-warning-foreground' : ''}`;
    return this.select
      ? html`<button
          class="cursor-pointer hover:bg-default-200 hover:text-foreground ${look}"
          aria-current=${current ? 'true' : nothing}
          @click=${() => this.select?.(count)}
        >
          ${notation}<span class=${current ? '' : color}>${sign}</span>
        </button>`
      : html`<span class=${look} aria-current=${current ? 'true' : nothing}
          >${notation}</span
        >`;
  }

  render() {
    const { plies } = this;
    if (plies.length === 0) {
      return html`<p class="p-3 text-sm text-default-500">No moves yet.</p>`;
    }
    const rows = plies.flatMap((ply, i) =>
      i % 2 === 0 ? [[ply, plies[i + 1]]] : [],
    );
    return html`<ol class="relative h-full overflow-y-auto p-2">
      ${rows.map(
        ([white, black], i) =>
          html`<li class="grid grid-cols-[2.5rem_1fr_1fr] items-center">
            <span class="text-sm text-default-500">${i + 1}.</span>
            ${this.ply(white, i * 2 + 1)}
            ${black ? this.ply(black, i * 2 + 2) : null}
          </li>`,
      )}
    </ol>`;
  }
}

customElements.define('app-move-list', AppMoveList);
