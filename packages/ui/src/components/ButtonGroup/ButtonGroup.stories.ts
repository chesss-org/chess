import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import './ButtonGroup';
import '../Button/Button';

const meta = {
  title: 'Components/ButtonGroup',
} satisfies Meta;

export default meta;

type Story = StoryObj;

export const Sides: Story = {
  render: () =>
    html`<chess-button-group full-width>
      <chess-button variant="bordered">W</chess-button>
      <chess-button variant="bordered">B</chess-button>
      <chess-button variant="bordered">Rand</chess-button>
    </chess-button-group>`,
};

export const Small: Story = {
  render: () =>
    html`<chess-button-group>
      <chess-button size="sm">Surrender</chess-button>
      <chess-button size="sm">Draw</chess-button>
      <chess-button size="sm">Revert</chess-button>
    </chess-button-group>`,
};
