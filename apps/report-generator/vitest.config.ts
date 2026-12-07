import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'node', // component specs opt in with `// @vitest-environment jsdom`
    globals: true,
    setupFiles: ['vitest-canvas-mock', './vitest.setup.ts'],
    css: false,
    coverage: {
      provider: 'v8',
      include: ['app/**', 'components/**', 'lib/**', 'proxy.ts'],
      exclude: ['**/__tests__/**', '**/*.d.ts', '**/*.types.ts', '**/types.ts'],
      thresholds: { statements: 80, branches: 70, functions: 80, lines: 80 },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './'),
      'server-only': path.resolve(__dirname, './test-utils/empty.ts'),
    },
  },
});
