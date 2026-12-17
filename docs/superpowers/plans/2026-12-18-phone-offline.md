# Phone and Offline Play Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tiny Magic plays fully with fingers on a sideways phone, plays solo with no internet after one visit, and is published to GitHub Pages from the fork's `main`.

**Architecture:** A pure `TouchPad` turns finger positions into movement, aim turns and rune strokes. `Controls` gains a touch mode that needs no mouse capture and takes button presses; a `TouchLayer` draws the joystick and buttons and feeds both. A small hand-written service worker, emitted at build time with the list of built files, serves the game offline; the voice parts stay in the game's own cache. A GitHub Actions workflow builds and deploys `dist/` to Pages.

**Tech Stack:** TypeScript, Vite 8 (plugin hook for the worker), Vitest 5, Playwright 1.66 (Chrome with touch emulation, offline), GitHub Actions (`actions/deploy-pages`).

**Spec:** `docs/superpowers/specs/2026-12-18-phone-offline-design.md`

## Global Constraints

- Keyboard and mouse play must not change: every existing unit and e2e test passes unchanged except where a test names the touch flag.
- Touch mode is chosen by `matchMedia('(pointer: coarse)').matches`, read once at start, stored as `controls.touch`.
- Phones play sideways; portrait shows "Turn your phone sideways" and pauses.
- Buttons at least 56 px; layout must fit 844 × 390 with nothing off screen.
- On touch devices voice downloads only after **Turn on voice (43 MB)** is tapped.
- The service worker never stores `voice/*.bin`; `voice/manifest.json` is network-first with a stored fallback.
- The worker is registered only in built games (`import.meta.env.PROD`), on `https:` or `localhost`.
- Offline, Play together shows: "Playing together needs an internet connection."
- First load stays under 8 MB (`npm run check`).
- Pages workflow deploys on push to `main` and by hand.

## Review Focus

1. A second finger landing while the first is on the joystick (move and aim at once) — both must work, each finger tracked by its pointer id.
2. A finger that starts on a button and slides onto the open screen must not turn into aiming or a rune.
3. The phone rotating to portrait mid-chant or mid-rune — everything held is let go, nothing cast, game paused.
4. An old service worker after a new deploy — the new one must take over and delete the old file store, never the voice store.
5. The page opened with a `?join=` code while offline — must still load from the store (match ignoring the query) and show the offline message for playing together.

---

### Task 1: TouchPad — fingers to movement, aim and strokes

**Files:**
- Create: `src/touch/pad.ts`
- Test: `tests/touch-pad.test.ts`

**Interfaces:**
- Produces: `interface Finger { id: number; x: number; y: number }` and `class TouchPad` with
  - `constructor(size: () => { width: number; height: number })`
  - `down(f: Finger): void`, `move(f: Finger): void`, `up(id: number): void`, `clear(): void`
  - `stick(): { x: number; z: number; centre: [number, number] | null; knob: [number, number] | null }` — x right, z forward, each -1..1, length ≤ 1; 0 inside the dead zone
  - `takeTurn(): [number, number]` — pixels dragged by the aim finger since the last call, then zeroed
  - `drawing: boolean` (set by the Draw button); `stroke(): Point[] | null` and `strokeOrigin(): [number, number]`
  - `onStroke: (points: Point[]) => void`
- Constants: `STICK_RADIUS = 60`, `DEAD_ZONE = 0.2`, `STICK_SHARE = 1 / 3` (left share of the screen).

- [ ] **Step 1: Write failing tests**, each with a 900 × 400 screen:
  - `a finger on the left third becomes the joystick`: down at (100,300), move to (160,300) → `stick().x` 1, `z` 0, `centre` [100,300].
  - `dragging up moves forward, beyond the radius stays at 1`: move to (100,100) → `z` 1, `x` 0.
  - `inside the dead zone there is no movement`: move by 10 px → x 0, z 0.
  - `lifting the joystick finger stops movement`: `up(id)` → x 0, z 0, centre null.
  - `a finger on the right is aim`: down (600,200), move (650,180) → `takeTurn()` [50,-20], then [0,0].
  - `two fingers move and aim at once`: ids 1 (left) and 2 (right) both moving → both reported.
  - `in drawing mode the next finger draws a rune, anywhere`: `drawing = true`, down (300,200), moves to (340,200),(340,240); `stroke()` [[0,0],[40,0],[40,40]], `strokeOrigin()` [300-450, 200-200]; `up` → `onStroke` called once with those points, `drawing` false, `stroke()` null.
  - `a second finger while drawing is ignored`.
  - `clear() forgets every finger and any stroke without calling onStroke`.
- [ ] **Step 2: Run** `npx vitest run tests/touch-pad.test.ts` — Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `src/touch/pad.ts`. Fingers are kept by id with their role (`stick`, `aim`, `draw`) fixed at `down`; a stroke point is added only when the finger moved.
- [ ] **Step 4: Run** the same command — Expected: PASS. Then `npm test` — all pass.
- [ ] **Step 5: Commit** `git add src/touch/pad.ts tests/touch-pad.test.ts && git commit -m "Touch pad: joystick, aim drag and rune strokes"`

### Task 2: Controls touch mode and the touch layer

**Files:**
- Modify: `src/controls.ts`, `src/main.ts`, `src/ui/hud.ts` (stroke drawn at `strokeOrigin`), `src/ui/styles.css`
- Create: `src/ui/touch.ts`
- Modify: `playwright.config.ts` (project `phone`), `tests/e2e/game.ts` (touch helpers)
- Test: `tests/e2e/phone.spec.ts`

**Interfaces:**
- Consumes: `TouchPad` (Task 1).
- Produces on `Controls`:
  - `readonly touch: boolean` (constructor option `{ touch }`, from `matchMedia('(pointer: coarse)')` in main)
  - `active` is `playing` in touch mode; `capture()` in touch mode sets `playing = true`, tries `document.documentElement.requestFullscreen()` ignoring failure, and resolves true
  - `giveBack(): void` — exits pointer lock (mouse) or sets `playing = false` (touch); `main.stopFor` calls it in place of `document.exitPointerLock()`
  - `press(b: 'release' | 'releaseAll' | 'dodge' | 'pause'): void`, `chant(on: boolean): void`, `toggleDraw(): void`
  - `strokeOrigin(): [number, number]` — [0,0] for the mouse
  - `read()` adds the stick to moveX/moveZ (clamped to length 1) and turns aim/pitch by `takeTurn()` × `TOUCH_LOOK = 0.006` × `speed`
- `TouchLayer` (`src/ui/touch.ts`): `constructor(controls: Controls, pad: TouchPad)`, `root: HTMLElement`, `update(): void` (draws the stick and marks the Draw button on). Buttons: Release, Both, Dodge, Chant (hold), Draw (toggle), Pause (top). Buttons stop their pointer events from reaching the pad. Pointer events on the play area go to the pad with `setPointerCapture`. Shown only while `controls.touch && controls.active`.
- Portrait: `matchMedia('(orientation: portrait)')` change to true calls `controls.letGo()`; CSS shows a `.turn` notice "Turn your phone sideways" over everything in portrait on touch devices.

- [ ] **Step 1: Add the `phone` project**: `{ name: 'phone', testMatch: 'phone.spec.ts', use: { channel: 'chrome', viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } }`, add `--project=phone` to the `e2e` script. Add helpers in `tests/e2e/game.ts`: `touch(page, fingers: { id, x, y }[][])` that sends `Input.dispatchTouchEvent` through a CDP session (touchStart for the first frame, touchMove for each next, touchEnd at the end), and `drawRuneByTouch(page, rune, size)` built on it.
- [ ] **Step 2: Write failing tests** in `tests/e2e/phone.spec.ts` (with `open(page, { realMouse: true })`, voice blocked):
  - `a phone starts practice by tapping, with no mouse capture`: tap Start practice → world not paused, `__tiny.controls.touch` true, touch layer buttons visible.
  - `the left thumb moves the wizard`: hold the joystick up for 1 s → player position changed forward.
  - `dragging on the right turns the view`: aim changes.
  - `move and aim at once with two fingers`.
  - `a rune traced after tapping Draw is cast`: tap Draw, trace a triangle → staff holds one spell (or a cast result shows); Release button empties it.
  - `a finger that starts on a button never aims`: press Dodge and slide to the middle → aim unchanged.
  - `Pause opens the pause menu, Resume plays on`.
  - `turning to portrait pauses and asks to turn the phone`: `page.setViewportSize({ width: 390, height: 844 })` → world paused, "Turn your phone sideways" visible.
  - `everything fits the screen`: every visible button's bounding box is inside 844 × 390 on the title, pause and practice screens.
- [ ] **Step 3: Run** `npx playwright test --project=phone` — Expected: FAIL (game stays paused without mouse capture).
- [ ] **Step 4: Implement** the Controls touch mode, `TouchLayer`, the HUD stroke origin, main wiring (`new Controls(canvas, { touch })`, layer appended to `#ui`, `stopFor` uses `giveBack`, layer `update()` each frame), and CSS (buttons ≥ 56 px, right-hand cluster, Pause top-right, `.turn` notice, HUD and menus fitting 844 × 390 under `body.touch`).
- [ ] **Step 5: Run** `npx playwright test --project=phone` — PASS; `npx playwright test --project=game` — PASS (mouse play unchanged); `npm test` — PASS.
- [ ] **Step 6: Commit** `git commit -m "Play with fingers on phones and tablets"` with the files above.

### Task 3: Touch words, aim speed and voice on request

**Files:**
- Modify: `src/ui/screens.ts`, `src/ui/hud.ts`, `src/ui/voice-status.ts`, `src/main.ts`
- Test: `tests/e2e/phone.spec.ts`

**Interfaces:**
- `Screens` and `Hud` take `touch: boolean` (constructor option); help text and hints use touch words when true. Exact copy:
  - Title help (touch): "Left thumb to move, drag on the right to look. Hold Chant and speak, or tap Draw and trace a rune. The staff holds two spells. Tap Release for the first, or Both to release both at once."
  - Hints (touch): "Tap Release for the top one, Both for both" / "Tap Release, or cast another to hold both" / "Hold Chant to speak, or tap Draw to trace a rune".
  - Lesson hint (touch) drops "Press Enter to skip to the fight." and the practice area gets a **Fight** button in the pause menu in its place ("Skip to the fight" already exists there as "Restart the fight"; reuse it).
  - Settings label "Aim speed" in touch mode.
- `VoiceStatus.offer(onStart: () => void)`: shows "Voice lets you chant spells. It is a one-time 43 MB download." with a **Turn on voice** button. On touch devices `main` calls `offer(loadVoice)` instead of `loadVoice()` at start. Ready text (touch): "Voice is ready. Hold Chant to speak."

- [ ] **Step 1: Write failing tests** in `phone.spec.ts`: `on a phone voice waits to be asked` — no request to `/voice/` during 3 s on the title, Turn on voice button visible, tapping it makes a request to `voice/manifest.json`; `phone menus speak of touch` — title help contains "Left thumb", settings shows "Aim speed".
- [ ] **Step 2: Run** `npx playwright test --project=phone` — Expected: the two new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx playwright test --project=phone --project=game --project=voice` — PASS; `npm test` — PASS.
- [ ] **Step 5: Commit** `git commit -m "Touch words, aim speed and voice on request on phones"`

### Task 4: Offline play

**Files:**
- Create: `src/offline/files.ts`, `src/offline/register.ts`, `scripts/offline-worker.js`
- Modify: `vite.config.ts` (plugin), `src/main.ts`, `src/ui/screens.ts` (offline message), `playwright.config.ts` (`serviceWorkers: 'block'` for every project but `offline`; project `offline` against 5198), `package.json` (`e2e` adds `--project=offline`)
- Test: `tests/offline-files.test.ts`, `tests/e2e/offline.spec.ts`

**Interfaces:**
- `offlineFiles(names: string[]): string[]` in `src/offline/files.ts` — every built file except `voice/*.bin`, `sw.js` and source maps, plus `./` for the start page; sorted.
- `offlineVersion(files: { name: string; hash: string }[]): string` — 12 hex chars of a SHA-256 over names and content hashes, so any changed file makes a new version.
- Vite plugin `offline()` in `vite.config.ts`: in `writeBundle`, lists `outDir`, computes the version, and writes `sw.js` from `scripts/offline-worker.js` with `self.FILES = [...]` and `self.VERSION = '...'` filled in.
- Worker (`scripts/offline-worker.js`): store name `tiny-magic-${VERSION}`; install stores `FILES` then `skipWaiting()`; activate deletes every store starting `tiny-magic-` except its own and `tiny-magic-voice`, then `clients.claim()`; fetch for same-origin GET: `voice/manifest.json` network-first, saving a copy, stored copy when offline; `voice/*.bin` not handled; everything else stored copy first (`ignoreSearch: true`), else network.
- `registerOffline(): void` in `src/offline/register.ts`: registers `./sw.js` when `import.meta.env.PROD`, `'serviceWorker' in navigator` and (`location.protocol === 'https:'` or hostname `localhost`). Called from `main`.
- Screens `together()` shows "Playing together needs an internet connection." with only Back when `!navigator.onLine`.

- [ ] **Step 1: Write failing unit tests**: `offlineFiles` keeps `index.html`, `assets/x.js`, `credits.txt`, `voice/manifest.json`; drops `voice/model-1.bin`, `voice/engine.bin`, `sw.js`, `assets/x.js.map`; adds `./`. `offlineVersion` changes when one hash changes and is 12 hex chars.
- [ ] **Step 2: Run** `npx vitest run tests/offline-files.test.ts` — FAIL.
- [ ] **Step 3: Implement** `files.ts`; run — PASS.
- [ ] **Step 4: Write failing e2e tests** in `tests/e2e/offline.spec.ts` (baseURL 5198, voice allowed):
  - `after one visit the game opens and plays with no internet`: open, wait for `navigator.serviceWorker.ready` and a controller, `context.setOffline(true)`, reload → title shown; Start practice; draw a triangle → a spell is held.
  - `stored voice loads with no internet`: wait for "Voice is ready" online, go offline, reload → "Voice is ready" again.
  - `a join link opens offline and says playing together needs internet`: offline `goto('/?join=ABCDE')` → the offline message.
  - `the worker never stores the voice parts`: no key in any `tiny-magic-` store other than `tiny-magic-voice` ends in `.bin`.
- [ ] **Step 5: Run** `npx playwright test --project=offline` — FAIL.
- [ ] **Step 6: Implement** the plugin, worker, registration and offline message.
- [ ] **Step 7: Run** `npx playwright test --project=offline` — PASS; `npm run check` — passes, `sw.js` in `dist`; `npm test` — PASS; `npx playwright test --project=release --project=online` — PASS (workers blocked there).
- [ ] **Step 8: Commit** `git commit -m "Play offline after one visit"`

### Task 5: GitHub Pages and the README

**Files:**
- Create: `.github/workflows/pages.yml`
- Modify: `README.md`

**Interfaces:** none.

- [ ] **Step 1: Write the workflow**: on `push` to `main` and `workflow_dispatch`; permissions `contents: read`, `pages: write`, `id-token: write`; concurrency group `pages`. Job `build` on `ubuntu-latest`: checkout, `actions/setup-node` Node 22 with npm cache, `npm ci`, `actions/cache` for `public/voice` keyed on `hashFiles('scripts/prepare-voice.mjs', 'package-lock.json')`, `npm run voice` when the cache missed, `npm run check`, `actions/upload-pages-artifact` with `path: dist`. Job `deploy` needs build, environment `github-pages` with the page URL, `actions/deploy-pages`.
- [ ] **Step 2: Check** the YAML parses: `node -e "require('node:fs').readFileSync('.github/workflows/pages.yml','utf8')"` plus `npx --yes yaml-lint .github/workflows/pages.yml` if available, else a careful read. Expected: no errors.
- [ ] **Step 3: README**: a "Play on a phone" section with the touch controls table and the turn-sideways note; "Play offline" (after one visit, solo only, voice once downloaded); "Publish it" gains the GitHub Pages steps (enable Actions on a fork, Pages source "GitHub Actions", push to `main`); test commands list `phone` and `offline`.
- [ ] **Step 4: Commit** `git commit -m "Publish to GitHub Pages; document phone and offline play"`

### Closing checks

- `npm test` — all pass.
- `npm run check` — passes, first load under 8 MB.
- `npm run e2e` — all projects pass, including `phone` and `offline`.
- Look at screenshots of the title, practice and pause screens at 844 × 390 with touch, and fix anything cramped.
