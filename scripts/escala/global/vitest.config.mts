import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { include: ['scripts/escala/global/preparar.test.ts'], environment: 'node' },
});
