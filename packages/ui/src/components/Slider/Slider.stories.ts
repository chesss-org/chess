import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import './Slider';

const meta = {
  title: 'Components/Slider',
} satisfies Meta;

export default meta;

type Story = StoryObj;

export const Minutes: Story = {
  render: () =>
    html`<chess-slider
      class="max-w-md"
      label="Max Time - minutes"
      color="warning"
      min="0.5"
      max="15"
      step="0.5"
      value="6"
    ></chess-slider>`,
};

export const Disabled: Story = {
  render: () =>
    html`<chess-slider
      class="max-w-md"
      label="Bet"
      color="warning"
      max="10"
      step="0.1"
      disabled
    ></chess-slider>`,
};
