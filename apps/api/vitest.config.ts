import { defineConfig } from 'vitest/config'

// Unit tests need nothing running. Integration tests share one Postgres database, so their files run one
// at a time, and the migrations are applied once before they start (`pnpm env:up` provides the services).
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['tests/unit/**/*.test.ts'] } },
      {
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.test.ts', 'tests/contract/**/*.test.ts'],
          fileParallelism: false,
          globalSetup: ['tests/global-setup.ts'],
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },
})
