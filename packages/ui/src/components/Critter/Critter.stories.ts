import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import './Critter';

const meta = {
  title: 'Components/Critter',
} satisfies Meta;

export default meta;

type Story = StoryObj;

const NAMES = ['magnus', 'hikaru', 'judit', 'bobby', 'garry', 'mikhail'];

export const Players: Story = {
  render: () =>
    html`<div class="flex gap-2">
      ${NAMES.map((n) => html`<chess-critter seed=${n}></chess-critter>`)}
    </div>`,
};
