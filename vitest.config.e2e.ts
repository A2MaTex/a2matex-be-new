import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Clears the Redis throttle counters before each run — see test/e2e-global-setup.ts.
    globalSetup: ['./test/e2e-global-setup.ts'],
    // The e2e files share one real PostgreSQL. Run in parallel they see each other's
    // data: account counts pick up rows another file created, and the test that activates
    // a second organization makes other files' logins fail as ambiguous. Serialising is
    // the only correct option until each worker gets its own database.
    fileParallelism: false,
    sequence: { concurrent: false },
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
