import { defineConfig } from 'vitest/config';

// The tests that run the Rust engine (../engine) and this one on the same plays.
// Separate from `npm test`, so working on the app doesn't need Rust installed.
export default defineConfig({
  test: {
    include: ['engine-tests/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
    // Hundreds of plays, each compared at dozens of moments, on what may be a slow machine.
    testTimeout: 60_000,
  },
});
