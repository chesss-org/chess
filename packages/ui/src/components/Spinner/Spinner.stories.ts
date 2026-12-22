import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import './Spinner';

const meta = {
  title: 'Components/Spinner',
} satisfies Meta;

export default meta;

type Story = StoryObj;

export const Sizes: Story = {
  render: () =>
    html`<div class="flex items-center gap-4">
      <chess-spinner size="sm" color="warning"></chess-spinner>
      <chess-spinner></chess-spinner>
      <chess-spinner size="lg" label="Loading..."></chess-spinner>
    </div>`,
};
