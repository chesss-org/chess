import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import './Notification';
import type { NotificationData } from './Notification';

const notifications: NotificationData[] = [
  { id: 1, type: 'info', message: 'Game created' },
  { id: 2, type: 'error', message: 'Not enough balance' },
  { id: 3, type: 'info', message: 'Opponent joined' },
];

const meta = {
  title: 'Components/Notification',
} satisfies Meta;

export default meta;

type Story = StoryObj;

export const Empty: Story = {
  render: () =>
    html`<chess-notification-stack
      .notifications=${[]}
    ></chess-notification-stack>`,
};

export const Stack: Story = {
  render: () =>
    html`<chess-notification-stack
      .notifications=${notifications}
    ></chess-notification-stack>`,
};

export const InfoItem: Story = {
  render: () =>
    html`<chess-notification
      type="info"
      message="Game created"
    ></chess-notification>`,
};

export const ErrorItem: Story = {
  render: () =>
    html`<chess-notification
      type="error"
      message="Not enough balance"
    ></chess-notification>`,
};
