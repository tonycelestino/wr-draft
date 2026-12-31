import { defineConfig } from '@playwright/test';

// Roda sobre o dist/ já gerado. CHROMIUM aponta para um navegador já instalado, quando houver.
export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1440, height: 860 },
    serviceWorkers: 'block',
    launchOptions: { executablePath: process.env.CHROMIUM },
  },
  webServer: { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI },
});
