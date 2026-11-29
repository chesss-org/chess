import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import './Chip';

const meta = {
  title: 'Components/Chip',
} satisfies Meta;

export default meta;

type Story = StoryObj;

export const Text: Story = {
  render: () => html`<chess-chip>Wins: 3</chess-chip>`,
};

export const WithStart: Story = {
  render: () =>
    html`<chess-chip
      ><span slot="start" class="size-4 rounded-full bg-blue-500"></span
      >Online</chess-chip
    >`,
};
