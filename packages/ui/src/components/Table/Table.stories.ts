import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import './Table';
import '../Chip/Chip';
import type { TableColumn, TableRow } from './Table';

const columns: TableColumn[] = [
  { key: 'opponent', label: 'Player name' },
  { key: 'cnf', label: 'Max time - Time increment' },
  { key: 'sidepick', label: 'Side picking' },
];

const rows: TableRow[] = [
  { id: 1, opponent: 'magnus', cnf: '5-3', sidepick: 'w' },
  { id: 2, opponent: 'hikaru', cnf: '3-0', sidepick: 'rand' },
  { id: 3, opponent: 'Anonymous', cnf: '10-15', sidepick: 'b' },
];

const meta = {
  title: 'Components/Table',
} satisfies Meta;

export default meta;

type Story = StoryObj;

export const Striped: Story = {
  render: () =>
    html`<chess-table striped .columns=${columns} .rows=${rows}>
      <h1 slot="top">Lobby</h1>
    </chess-table>`,
};

export const CustomCells: Story = {
  render: () =>
    html`<chess-table
      .columns=${columns.map((c) => ({ ...c, align: 'center' }))}
      .rows=${rows}
      .cell=${(row: TableRow, key: string) =>
        key === 'cnf' ? html`<chess-chip>${row.cnf}</chess-chip>` : row[key]}
    ></chess-table>`,
};

export const Empty: Story = {
  render: () =>
    html`<chess-table
      .columns=${columns}
      .rows=${[]}
      empty="No games in lobby."
    ></chess-table>`,
};
