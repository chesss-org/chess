import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import './Input';

const meta = {
  title: 'Components/Input',
} satisfies Meta;

export default meta;

type Story = StoryObj;

export const WithLabel: Story = {
  render: () =>
    html`<chess-input
      class="max-w-xs"
      label="Email or name"
      placeholder="Email or name"
    ></chess-input>`,
};

export const Password: Story = {
  render: () =>
    html`<chess-input
      class="max-w-xs"
      type="password"
      placeholder="Password"
    ></chess-input>`,
};

export const Small: Story = {
  render: () =>
    html`<chess-input
      class="max-w-xs"
      size="sm"
      placeholder="Code"
    ></chess-input>`,
};
