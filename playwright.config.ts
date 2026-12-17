import { defineConfig } from '@playwright/test';

/** Keeps Chrome from slowing a tab or window that isn't in front, for tests with two players. */
const BOTH_AWAKE = ['--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling', '--disable-features=CalculateNativeWinOcclusion,IntensiveWakeUpThrottling'];

/** A sideways phone with a touch screen. */
const PHONE = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true };

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  workers: 1,
  reporter: 'line',
  // The offline worker would answer requests that tests catch, so it only runs in the offline tests.
  use: { viewport: { width: 1280, height: 720 }, baseURL: 'http://localhost:5199', serviceWorkers: 'block' },
  projects: [
    // The voice tests run without clicks or key presses, so sound must be allowed to start by itself.
    { name: 'voice', testMatch: 'voice.spec.ts', use: { channel: 'chrome', launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } } },
    // Takes screenshots for a person to look at: npx playwright test --project=look
    { name: 'look', testMatch: 'look/{arena,menus,speed,staff}.ts', use: { channel: 'chrome' } },
    { name: 'mouse', testMatch: 'look/mouse.ts' },
    { name: 'game', testMatch: ['play.spec.ts', 'interface.spec.ts', 'spells.spec.ts'], use: { channel: 'chrome' } },
    // Two tabs playing together through a BroadcastChannel in place of the internet.
    // Both tabs must keep drawing frames, so Chrome must not slow the one that isn't in front.
    { name: 'online', testMatch: 'online.spec.ts', use: { channel: 'chrome', launchOptions: { args: BOTH_AWAKE } } },
    // The real free connection service, over the internet. Run by hand: npx playwright test --project=online-real
    { name: 'online-real', testMatch: 'online-real.manual.ts', use: { channel: 'chrome', launchOptions: { args: BOTH_AWAKE } } },
    { name: 'phone', testMatch: 'phone.spec.ts', use: { channel: 'chrome', ...PHONE } },
    { name: 'phone-look', testMatch: 'look/phone.ts', use: { channel: 'chrome', ...PHONE } },
    { name: 'offline', testMatch: 'offline.spec.ts', use: { channel: 'chrome', serviceWorkers: 'allow' } },
    { name: 'release', testMatch: 'release.spec.ts', use: { channel: 'chrome' } },
    { name: 'edge', testMatch: 'smoke.spec.ts', use: { channel: 'msedge' } },
    // Firefox needs a test copy first: npx playwright install firefox
    { name: 'firefox', testMatch: 'smoke.spec.ts', use: { browserName: 'firefox', launchOptions: { firefoxUserPrefs: { 'media.autoplay.default': 0 } } } },
  ],
  webServer: [
    { command: 'npx vite --port 5199 --strictPort --mode test', url: 'http://localhost:5199', reuseExistingServer: true },
    { command: 'npx vite build --mode test && npx vite preview --port 5198 --strictPort --outDir dist-test', url: 'http://localhost:5198', timeout: 120_000 },
  ],
});
