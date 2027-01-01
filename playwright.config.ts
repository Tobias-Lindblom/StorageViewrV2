import { defineConfig, devices } from '@playwright/test';

const origin = 'http://127.0.0.1:3100';
const disabledOrigin = 'http://127.0.0.1:3101';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  workers: 3,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], baseURL: origin, trace: 'retain-on-failure' },
  webServer: [
    { command: 'npm run start:demo -- --port 3100', url: origin, reuseExistingServer: false },
    { command: 'npm run start -- --port 3101', url: disabledOrigin, reuseExistingServer: false, env: { STORAGEVIEWR_DEMO: '0' } },
  ],
});
