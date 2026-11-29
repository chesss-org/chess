import { html } from 'lit';
import type { Decorator, Preview } from '@storybook/web-components-vite';
import './preview.css';

const withTheme: Decorator = (story, context) => {
  const theme = context.globals.theme === 'light' ? 'light' : 'dark';
  document.documentElement.classList.remove('light', 'dark');
  document.documentElement.classList.add(theme);
  return html`<div class="bg-background text-foreground min-h-screen p-4">
    ${story()}
  </div>`;
};

const preview: Preview = {
  globalTypes: {
    theme: {
      description: 'Color theme',
      toolbar: {
        title: 'Theme',
        icon: 'mirror',
        items: [
          { value: 'dark', title: 'Dark' },
          { value: 'light', title: 'Light' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: 'dark',
  },
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [withTheme],
};

export default preview;
