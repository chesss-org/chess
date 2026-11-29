import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import './User';

const meta = {
  title: 'Components/User',
} satisfies Meta;

export default meta;

type Story = StoryObj;

export const NameAndDescription: Story = {
  render: () => html`<chess-user name="You" description="magnus"></chess-user>`,
};

export const NameOnly: Story = {
  render: () => html`<chess-user name="hikaru"></chess-user>`,
};
