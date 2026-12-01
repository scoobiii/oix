import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: [
        'src/gbs/**/*.ts',
        'src/vuc/**/*.ts',
        'src/kernel/**/*.ts',
        'src/chat/**/*.ts',
      ],
      reporter: ['text', 'json-summary'],
    },
  },
});
