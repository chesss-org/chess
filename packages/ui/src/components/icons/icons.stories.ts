import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import '../Button/Button';
import { githubIcon, googleIcon } from './icons';

const meta = {
  title: 'Components/Icons',
} satisfies Meta;

export default meta;

type Story = StoryObj;

export const Github: Story = {
  render: () => githubIcon,
};

export const Google: Story = {
  render: () => googleIcon,
};

export const InButtons: Story = {
  render: () =>
    html`<div class="flex gap-2">
      <chess-button><span slot="start">${googleIcon}</span>Google</chess-button>
      <chess-button><span slot="start">${githubIcon}</span>Github</chess-button>
    </div>`,
};
