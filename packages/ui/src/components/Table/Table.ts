import { LitElement, css, html } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { define } from '../../define';

export type TableColumn = {
  key: string;
  label: string;
  align?: 'start' | 'center' | 'end';
};

export type TableRow = Record<string, any>;

export class ChessTable extends LitElement {
  static properties = {
    columns: { attribute: false },
    rows: { attribute: false },
    cell: { attribute: false },
    rowKey: { attribute: false },
    empty: {},
    striped: { type: Boolean, reflect: true },
  };

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      box-sizing: border-box;
      /* The page reset (* in Tailwind preflight) overrides :host. */
      padding: 1rem !important;
      overflow: auto;
      color: var(--color-foreground);
      background: var(--color-content1);
      border-radius: var(--radius-large);
      box-shadow: var(--shadow-small);
    }
    table {
      width: 100%;
      min-width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      table-layout: auto;
    }
    th {
      height: 2.5rem;
      padding: 0 0.75rem;
      text-align: start;
      white-space: nowrap;
      font-size: var(--text-tiny);
      font-weight: 600;
      color: var(--color-default-500);
      background: var(--color-default-100);
    }
    th:first-child {
      border-radius: var(--radius-small) 0 0 var(--radius-small);
    }
    th:last-child {
      border-radius: 0 var(--radius-small) var(--radius-small) 0;
    }
    td {
      padding: 0.5rem 0.75rem;
      font-size: var(--text-small);
    }
    tbody tr:first-child td {
      padding-top: 0.75rem;
    }
    :host([striped]) tbody tr:nth-child(even) td {
      background: var(--color-default-100);
    }
    :host([striped]) tbody tr:nth-child(even) td:first-child {
      border-radius: var(--radius-small) 0 0 var(--radius-small);
    }
    :host([striped]) tbody tr:nth-child(even) td:last-child {
      border-radius: 0 var(--radius-small) var(--radius-small) 0;
    }
    tbody tr {
      cursor: var(--chess-row-cursor, default);
    }
    tbody tr:hover td {
      background: var(--color-default-100);
    }
    .cell {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .center {
      justify-content: center;
      text-align: center;
    }
    .end {
      justify-content: flex-end;
      text-align: end;
    }
    .empty {
      height: 10rem;
      text-align: center;
      color: var(--color-default-400);
    }
  `;

  declare columns: TableColumn[];
  declare rows: TableRow[];
  // Rendered in this shadow root: only chess-* elements, text or inline SVG look right.
  declare cell: (row: TableRow, key: string) => unknown;
  declare rowKey: (row: TableRow) => unknown;
  declare empty: string;
  declare striped: boolean;

  constructor() {
    super();
    this.columns = [];
    this.rows = [];
    this.cell = (row, key) => row[key];
    this.rowKey = (row) => row.id;
    this.empty = 'No rows to display.';
    this.striped = false;
  }

  private rowClick(row: TableRow) {
    this.dispatchEvent(
      new CustomEvent('row-click', {
        detail: row,
        bubbles: true,
        composed: true,
      }),
    );
  }

  render() {
    return html`
      <slot name="top"></slot>
      <table>
        <thead>
          <tr>
            ${this.columns.map(
              (c) => html`<th class=${c.align ?? 'start'}>${c.label}</th>`,
            )}
          </tr>
        </thead>
        <tbody>
          ${
            this.rows.length === 0
              ? html`<tr>
                  <td class="empty" colspan=${this.columns.length}>
                    ${this.empty}
                  </td>
                </tr>`
              : repeat(
                  this.rows,
                  this.rowKey,
                  (row) =>
                    html`<tr @click=${() => this.rowClick(row)}>
                      ${this.columns.map(
                        (c) =>
                          html`<td>
                            <div class="cell ${c.align ?? 'start'}">
                              ${this.cell(row, c.key)}
                            </div>
                          </td>`,
                      )}
                    </tr>`,
                )
          }
        </tbody>
      </table>
    `;
  }
}

define('chess-table', ChessTable);
