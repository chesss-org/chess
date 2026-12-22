import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import './Button';
import { googleIcon } from '../icons/icons';

type Args = {
  variant: string;
  color: string;
  size: string;
  disabled: boolean;
  label: string;
};

const meta = {
  title: 'Components/Button',
  args: {
    variant: 'solid',
    color: 'default',
    size: 'md',
    disabled: false,
    label: 'Button',
  },
  argTypes: {
    variant: {
      control: 'select',
      options: ['solid', 'bordered', 'ghost', 'light'],
    },
    color: {
      control: 'select',
      options: ['default', 'primary', 'success', 'warning', 'danger'],
    },
    size: { control: 'select', options: ['sm', 'md', 'lg'] },
  },
  render: (args) =>
    html`<chess-button
      variant=${args.variant}
      color=${args.color}
      size=${args.size}
      ?disabled=${args.disabled}
      >${args.label}</chess-button
    >`,
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<Args>;

export const Default: Story = {};

export const Primary: Story = { args: { color: 'primary' } };

export const Bordered: Story = { args: { variant: 'bordered' } };

export const Ghost: Story = { args: { variant: 'ghost', color: 'primary' } };

export const Disabled: Story = { args: { disabled: true } };

export const WithIcon: Story = {
  render: () =>
    html`<chess-button variant="bordered"
      ><span slot="start">${googleIcon}</span>Sign Up with Google</chess-button
    >`,
};
