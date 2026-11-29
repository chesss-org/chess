import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import './Loader';

const meta = {
  title: 'Components/Loader',
} satisfies Meta;

export default meta;

type Story = StoryObj;

export const FullScreen: Story = {
  render: () => html`<chess-loader></chess-loader>`,
};

export const InContainer: Story = {
  render: () =>
    html`<div class="relative h-64 w-64 border border-default-300">
      <chess-loader></chess-loader>
    </div>`,
};
