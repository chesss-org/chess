import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import './Card';
import '../Button/Button';

const meta = {
  title: 'Components/Card',
} satisfies Meta;

export default meta;

type Story = StoryObj;

export const Full: Story = {
  render: () =>
    html`<chess-card divided class="w-80">
      <h1 slot="header">Create game</h1>
      <p>Body content</p>
      <chess-button slot="footer" full-width>Action</chess-button>
    </chess-card>`,
};

export const BodyOnly: Story = {
  render: () => html`<chess-card class="w-80"><p>Only a body</p></chess-card>`,
};

export const LargeShadow: Story = {
  render: () =>
    html`<chess-card shadow="lg" class="w-80"
      ><h1 slot="header">Login</h1>
      <p>Body</p></chess-card
    >`,
};
