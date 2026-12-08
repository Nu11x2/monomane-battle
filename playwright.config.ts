import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.test.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // 専用の開発サーバーを起動する。既にポートを使用中なら停止してから実行する。
  webServer: [
    {
      command: 'npm run dev:server',
      port: 3000,
      reuseExistingServer: false,
      env: { PORT: '3000', CLIENT_ORIGIN: 'http://localhost:5173', NODE_ENV: 'test' },
    },
    {
      command: 'npm run dev:client',
      url: 'http://localhost:5173',
      reuseExistingServer: false,
      env: { VITE_SOCKET_URL: 'http://localhost:3000' },
    },
  ],
});
