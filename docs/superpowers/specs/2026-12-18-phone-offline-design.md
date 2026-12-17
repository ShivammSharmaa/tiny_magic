# Phone play and offline play: design

## Why

The player wants to pick up a phone and play Tiny Magic anywhere, with their fingers, and keep playing with no internet once the game has loaded. Today a phone can't play at all, nothing is kept for offline use, and the game has no public address a phone can open.

## Goals

- On a phone or tablet the game plays fully with touch: move, aim, dodge, chant, draw a rune, release one or both spells, pause, spellbook.
- After one visit with internet the game opens and plays solo (practice and the golem fight) with no internet.
- The game has a free `https://` address on GitHub Pages, built from the user's fork whenever its `main` branch changes.

## Non-goals

- Playing together offline. It needs the internet by nature; the Play together menu says so when offline.
- An app-store app. It stays a web page; the browser's "Add to Home screen" works but is not promoted.
- Portrait play. Phones play sideways.

## Anti-goals

- Keyboard and mouse play changing in any way.
- A phone downloading 43 MB of voice over mobile data without being asked.
- An old copy that never updates: a new version must reach players the next time they open the game with internet.

## Approaches (my calls; the user handed over the how)

- **Touch controls:** a separate touch layer feeding the same game input the keyboard and mouse produce, chosen over making the existing controls handle both. It keeps mouse play untouched and the touch logic testable on its own.
- **Offline:** a small hand-written service worker plus a build step that lists the built files for it, chosen over adding a PWA plugin (one more dependency, and Workbox is far more than this needs). The voice parts are already kept by the game's own cache, so the worker leaves them alone and does not store 43 MB twice.
- **Hosting:** a GitHub Actions workflow that builds the game (including `npm run voice`) and deploys it to GitHub Pages. GitHub only lets Pages deploy from the default branch unless its settings are changed, so the workflow runs on pushes to `main`.

## Touch controls

Used when the device's main pointer is a finger (`pointer: coarse`). Playing needs no mouse capture in this mode.

| Action | Touch |
|---|---|
| Move | Joystick under the left thumb: touch anywhere on the left third of the screen, it appears there, drag to move |
| Aim | Drag anywhere on the rest of the screen |
| Release first spell | Release button |
| Release both | Both button |
| Dodge | Dodge button |
| Chant | Hold the Chant button and speak, let go to cast |
| Draw a rune | Tap Draw, then trace one line with a finger; it is scored when the finger lifts. Tap Draw again to give up |
| Pause, spellbook | Pause button at the top; the spellbook is in the pause menu |

- Buttons sit on the right, in thumb reach, large enough for a finger (at least 56 px).
- The rune is drawn in screen pixels as the finger moves and scored the same way a mouse rune is.
- Holding the phone upright shows "Turn your phone sideways" and pauses.
- Help text in the menus and HUD names touch controls on a phone, mouse and keys otherwise.
- The menus, HUD and spellbook fit a sideways phone screen (about 840 × 390).
- Settings: "Mouse speed" reads "Aim speed" on a phone.
- Voice on a phone downloads only when the player taps **Turn on voice** (it shows the 43 MB size). Once downloaded it is kept like on a computer. (My call: protects mobile data.)

## Offline

- The service worker stores every built file except the voice parts on first visit, and serves them when there is no connection.
- `voice/manifest.json` is fetched from the network first and from the stored copy when offline, so stored voice parts load offline.
- A new build has a new file list; the new worker replaces the old one and removes its files. A player with internet gets the new version on the next visit.
- Only registered on `https://` and `localhost` builds, never during `npm run dev`.
- Play together shows "Playing together needs an internet connection" when the browser is offline.

## Hosting

- `.github/workflows/pages.yml`: on push to `main` (and by hand), install, `npm run voice`, `npm run check`, upload `dist/` and deploy to Pages. The voice download is cached between runs.
- The user does two one-time steps on GitHub: enable Actions on the fork, and set Settings → Pages → Source to "GitHub Actions". Then `main` needs the two-player and phone work merged in, which the user approves before it is pushed.
- The address will be `https://shivammsharmaa.github.io/tiny_magic/`.

## Left to the builder

Button art and exact placement, joystick feel (dead zone, size), the turn-sideways screen's look, and how the HUD is rearranged to fit, as long as the rules above hold.
