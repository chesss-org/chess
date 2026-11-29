import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import './Dropdown';
import type { DropdownContent } from './Dropdown';

type Args = { label: string; contents: DropdownContent[] };

const meta = {
  title: 'Components/Dropdown',
  render: (args) =>
    html`<div class="flex justify-end">
      <chess-dropdown
        label=${args.label}
        .contents=${args.contents}
      ></chess-dropdown>
    </div>`,
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<Args>;

export const Anonymous: Story = {
  args: {
    label: 'Anonymous',
    contents: [
      { href: '#profile', name: 'Profile' },
      { href: '#login', name: 'Login' },
    ],
  },
};

export const Authorized: Story = {
  args: {
    label: 'magnus',
    contents: [
      { href: '#profile', name: 'Profile' },
      { href: '#logout', name: 'Logout', onclick: () => undefined },
    ],
  },
};

export const SingleItem: Story = {
  args: {
    label: 'Menu',
    contents: [{ href: '#only', name: 'Only item' }],
  },
};
