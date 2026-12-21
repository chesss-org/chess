import { html } from 'lit';
import type { TableColumn, TableRow } from '@chess/ui';
import type { InvoiceRow } from '../../vm/profile.model.ts';
import { dollars, longDateTime } from '../../vm/format.util.ts';
import { View } from '../base.view.ts';

const COLUMNS: TableColumn[] = [
  { key: 'id', label: 'ID', align: 'center' },
  { key: 'topUpAmount', label: 'Top up amount', align: 'center' },
  { key: 'date', label: 'date', align: 'center' },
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
      empty="No invoices."
      .columns=${COLUMNS}
      .rows=${this.invoices}
      .cell=${cell}
    >
      <h1 slot="top">Invoices</h1>
    </chess-table>`;
  }
}

customElements.define('app-invoices', AppInvoices);
