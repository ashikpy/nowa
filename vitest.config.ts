import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // A fixed non-UTC zone catches dates that are read as UTC by mistake
    env: { TZ: 'Asia/Kolkata' }
  }
});
