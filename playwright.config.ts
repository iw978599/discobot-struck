import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './test/browser',
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4210/discobot-struck/', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } } }, { name: 'phone', use: { ...devices['Pixel 7'], launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } } }, { name: 'firefox', use: { ...devices['Desktop Firefox'], launchOptions: { firefoxUserPrefs: { 'media.autoplay.default': 0, 'webgl.force-enabled': true } } } }],
  webServer: { command: 'npx vite build && npx vite preview --host 127.0.0.1 --port 4210 --strictPort', url: 'http://127.0.0.1:4210/discobot-struck/', timeout: 120_000 },
});
