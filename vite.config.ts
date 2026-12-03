import { defineConfig } from 'vitest/config';
import { prerenderStatic } from './src/static/prerender-plugin.ts';

export default defineConfig({
  plugins: [prerenderStatic()],
  build: {
    target: 'es2022',
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
