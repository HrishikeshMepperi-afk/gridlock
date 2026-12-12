import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    include: ['tests/**/*.test.ts', 'src/modules/simulation/**/*.test.ts'],
    clearMocks: true,
  },
});
