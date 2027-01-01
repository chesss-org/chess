import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const precompress = (): Plugin => ({
  name: 'precompress',
  apply: 'build',
  writeBundle: ({ dir = 'dist' }) => {
    const files = readdirSync(dir, { recursive: true, encoding: 'utf8' });
    for (const file of files.filter((f) =>
      /\.(js|css|html|svg|json|txt|wasm)$/.test(f),
    )) {
      const path = join(dir, file);
      const data = readFileSync(path);
      writeFileSync(`${path}.br`, brotliCompressSync(data));
      writeFileSync(`${path}.gz`, gzipSync(data, { level: 9 }));
    }
  },
});

export default defineConfig({
  plugins: [tailwindcss(), precompress()],
  build: {
    // An inlined font would load on every visit, also the Cyrillic one.
    assetsInlineLimit: (path) => (path.endsWith('.woff2') ? false : undefined),
  },
  optimizeDeps: {
    // CommonJS, so Vite has to pre-bundle it.
    include: ['@chess/contract'],
  },
});
