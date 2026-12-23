import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [tailwindcss()],
  optimizeDeps: {
    // CommonJS, so Vite has to pre-bundle it.
    include: ['@chess/contract'],
  },
});
