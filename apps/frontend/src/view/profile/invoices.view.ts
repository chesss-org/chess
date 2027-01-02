import { html } from 'lit';
import '@chess/ui/table';
import type { TableColumn, TableRow } from '@chess/ui/table';
import type { InvoiceRow } from '../../vm/profile.model.ts';
import { dollars, longDateTime } from '../../vm/format.util.ts';
import { View } from '../base.view.ts';

const COLUMNS: TableColumn[] = [
  { key: 'topUpAmount', label: 'Amount' },
  { key: 'date', label: 'Date' },
];

const cell = (row: TableRow, key: string) => {
  const invoice = row as InvoiceRow;
  if (key === 'topUpAmount') {
    return html`<chess-chip>${dollars(invoice.topUpAmount)}</chess-chip>`;
  }
  if (key === 'date') return longDateTime(invoice.date);
  return row[key];
};

export class AppInvoices extends View {
  static properties = { invoices: { attribute: false } };
  declare invoices: InvoiceRow[];

  render() {
    return html`<chess-table
      empty="No top-ups yet."
      .columns=${COLUMNS}
      .rows=${this.invoices}
      .cell=${cell}
    >
      <h2 slot="top" class="text-2xl">Top-ups</h2>
    </chess-table>`;
  }
}

customElements.define('app-invoices', AppInvoices);
