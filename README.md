# Tiny Magic

A wizard game for the browser. Speak a chant or draw a rune to cast. The better you cast it, the likelier it is to work, and a chant with changed words can turn into a different spell.

This first version has a practice area, one golem fight, five spells and ten changed spells. Two people can play together over the internet: fight the golem side by side, or duel each other.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run voice
npm run dev
```

`npm run voice` downloads the 41 MB speech model once and prepares it. Without it the game still runs, with drawing only.

## Controls

| Action | Control |
|---|---|
| Move | W A S D |
| Aim | Mouse |
| Dodge | Shift |
| Chant | Hold E and speak, then let go |
| Draw a rune | Hold the right mouse button, draw one line, let go |
| Release the first held spell | Left click |
| Release both held spells at once | Space |
| Spellbook, pause | Tab, Esc |

## Play on a phone

Open the game's `https://` address on a phone or tablet and hold it sideways. Fingers replace the keyboard and mouse:

| Action | Touch |
|---|---|
| Move | Put your left thumb anywhere on the left of the screen and drag |
| Aim | Drag anywhere else |
| Chant | Hold **Chant** and speak, then let go |
| Draw a rune | Tap **Draw**, then trace one line with a finger. Tap **Draw** again to give up |
| Release the first held spell | **Release** |
| Release both held spells at once | **Both** |
| Dodge | **Dodge** |
| Spellbook, pause | **Pause** |

- On a phone, voice downloads only when you tap **Turn on voice** (43 MB, once), to spare mobile data.
- Chanting may be slow on older phones, because speech is recognised on the phone itself. Drawing always works.

## Play offline

After one visit with the internet, the game opens and plays with no connection: practice and the golem fight. Voice works offline too once it has finished downloading. Playing together needs the internet.

A new version reaches players the next time they open the game with the internet.

## How casting works

| Accuracy | What happens |
|---|---|
| 90% or more | Always works |
| Below 90% | The odds drop. A miss can be weak, fizzle or misfire. |
| Words swapped from another spell | The two spells may mix into a different one |
| Nothing clear was heard or drawn | Free retry |

The staff holds two spells for 12 seconds each, and a third cast replaces the oldest. Every spell released adds 2.5 seconds of recharge, so two at once cost 5 seconds. The odds are in `src/casting/odds.ts`, the recharge is `RECHARGE` and the number of held spells is `STAFF_SLOTS` in `src/game/world.ts`, and the golem is in `src/game/golem.ts`.

## Play together

Choose **Play together** on the title screen.

- **Co-op:** fight the golem together. It is tougher with two of you. A wizard who falls is revived by the other standing next to them for 3 seconds. Spells you both release at the golem within a second can combine into a changed spell.
- **Duel:** wizard against wizard, first to win two rounds. Each spell marks where it will strike half a second before it hurts.

One player hosts and sends the code, or the link from **Copy link**. The other chooses **Join a friend** and types the code, or opens the link. Then both press **Start**.

- Both players need the game at an `https://` address, or each their own copy on `localhost`. A copy on someone else's `localhost` can't be reached.
- The two computers are introduced through free public relays, then talk directly. This usually takes a few seconds. If it takes more than 20, the game says it couldn't reach your friend; **Try again** often works.
- Some strict networks, such as some school and office networks, block direct connections. A phone hotspot usually works.
- Esc opens the menu without stopping the game, and your friend sees that you're in the menu.

## Privacy

Speech is recognised on the player's own computer. Audio and heard words are never saved and go to no one.

Playing alone, the game contacts no site except to download itself. It keeps its own files in the browser, so it can open with no internet.

Playing together:
- The free connection services (public Nostr relays, through Trystero) see a random room code and both players' network addresses. The code is also the password that encrypts the introduction.
- The other player receives your moves, your cast results and spells, and the settings that affect play.
- Nothing else leaves your computer.

## Publish it

```
npm run check
```

This builds the game into `dist/` and checks its size. Upload everything in `dist/` to any static host.

- The address must start with `https://`. Browsers block the microphone otherwise.
- No file is over 25 MB, the limit on some free hosts. The whole game is about 43 MB, and the first load is under 1 MB.

### On GitHub Pages

`.github/workflows/pages.yml` builds the game and publishes it whenever `main` changes.

1. On a fork, open the **Actions** tab and turn workflows on.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Push to `main`, or run the workflow by hand from the Actions tab.

The game is then at `https://<your name>.github.io/<repository name>/`.

## Test it

```
npm test                 # rules: casting, spells, golem, saving
npm run e2e              # the real game in Chrome and Edge, two tabs playing together, a phone, and offline, about 20 minutes
npx playwright test --project=online       # just the two-tab tests
npx playwright test --project=online-real  # two browsers through the real free service; needs the internet
npx playwright test --project=phone        # a sideways phone with a touch screen
npx playwright test --project=offline      # the built game opening and playing with no internet
npx playwright test --project=phone-look   # phone screenshots, for a person to judge
npm run e2e:firefox      # first: npx playwright install firefox
npx playwright test --project=look   # screenshots and frame rate, for a person to judge
npx playwright test --project=mouse  # real mouse capture, in visible windows
```

On Windows, Playwright's Firefox can't start from a very long folder path.

## Test it with five people

The automated voice tests use computer-made voices. Only real people can show whether the chants and odds feel right. Choose people with different accents, and at least one who never plays games. Allow 15 minutes each.

1. Open the game and say only: "Beat the golem. Think out loud." Don't explain the controls.
2. Watch practice. Note the time until the first spell works, and where they get stuck.
3. Ask them to say each chant three times. For each one, write down what they said and which words the game crossed out. Don't record audio.
4. Let them fight until they win or have lost three times.
5. Ask:
   - When a spell failed, whose fault did it feel like: yours, the game's or bad luck?
   - Did you know why it failed?
   - Did you prefer speaking or drawing? Why?
   - Did you try changing the words? What did you expect?

Copy this for each person:

| Chant | Try 1 | Try 2 | Try 3 | Words the game got wrong |
|---|---|---|---|---|
| rise bright flame and burn | | | | |
| stand strong stone and guard | | | | |
| blow wild wind and push | | | | |
| fall cold frost and freeze | | | | |
| strike swift storm and break | | | | |

What to change:

- **The same word is missed by two or more people:** swap that word in `src/spells.ts`.
- **Failures feel like bad luck:** raise the odds between 60% and 90% in `src/casting/odds.ts`.
- **Nobody tries changing words:** make the hint in the spellbook clearer.

See [CREDITS.md](CREDITS.md) for the licences of everything the game uses.
