/* Playwright config for the P4 mobile smoke suite (plan §4 P4 item 2).
 *
 * .mjs on purpose: tsconfig.json includes tests/**\/*.ts into `npm run tc`,
 * and the smoke suite must not move the type-check baseline.
 *
 * Target server: MOBILE_SMOKE_BASE_URL, default the vite dev port (8080).
 * The sign-in specs stub /health so they run without a backend; the game
 * specs need a real one (see tests/mobile-smoke/README.md).
 */
import { defineConfig } from '@playwright/test'

const baseURL = process.env.MOBILE_SMOKE_BASE_URL || 'http://127.0.0.1:8080'

/* The plan §5 device matrix. Widths <= 800 take the mobile branch (isMobile.ts,
 * tokens.css, the sidebar drawer); 844x390 and 1440x900 must stay on the
 * desktop branch -- that is the zero-regression assertion. */
const viewports = [
  { name: 'phone-360x640', width: 360, height: 640, touch: true },
  { name: 'phone-390x844', width: 390, height: 844, touch: true },
  { name: 'phone-414x896', width: 414, height: 896, touch: true },
  { name: 'landscape-667x375', width: 667, height: 375, touch: true },
  { name: 'landscape-844x390', width: 844, height: 390, touch: true },
  { name: 'desktop-1440x900', width: 1440, height: 900, touch: false },
]

export default defineConfig({
  testDir: './tests/mobile-smoke',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL,
    headless: true,
    storageState: process.env.MOBILE_SMOKE_STORAGE_STATE || undefined,
  },
  projects: viewports.map(({ name, width, height, touch }) => ({
    name,
    use: {
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
    },
  })),
})