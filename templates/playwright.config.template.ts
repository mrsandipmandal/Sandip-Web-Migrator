import { defineConfig, devices } from '@playwright/test';

/**
 * Sandip Web Migrator — Base Playwright E2E Configuration
 *
 * Switch between legacy and target apps using BASE_URL:
 *   BASE_URL=http://localhost:8000 npx playwright test   # Phase 2: Legacy baseline
 *   BASE_URL=http://localhost:8001 npx playwright test   # Phase 4: Target verification
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:8000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
