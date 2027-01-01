import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  use: { ...devices['Desktop Chrome'], channel: 'chrome', baseURL: 'http://127.0.0.1:4174' },
  webServer: { command: 'python3 -m http.server 4174 --bind 127.0.0.1', port: 4174 },
});
