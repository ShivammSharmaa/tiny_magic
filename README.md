# Tiny Magic (Ashen) 

A wizard game for the browser. Speak a chant or draw a rune to cast. The better you cast it, the likelier it is to work, and a chant with changed words can turn into a different spell.

It has five characters with spells of their own, a garden to practise in, six bosses (a stone golem, a fire dragon, a frost titan, a storm roc, an ancient tree and a tide kraken) that each have a level of their own, an arena for duels, seven elements with three spells each, and twenty-one changed spells. Choose who to fight from **Choose a boss** on the title or pause screen, alone or with up to three friends, or choose **Duel a shadow** to fight a wizard that the game plays.

## Characters

Before the first game you choose one of five characters and exactly three of the seven elements. You can change both from the title and pause screens, and in the lobby.

| Character | Role | Passive | Own spells (the last is an ultimate) |
|---|---|---|---|
| **Arlo**, the Rune Runner | Skirmisher | Hits 20% harder right after a dodge | Blade dash, Rune volley, Parry, Runestorm |
| **Sable**, the Veiled Oracle | Controller | Held spells grow up to 20% stronger | Still hour, Doom mark, Rewind, Eclipse |
| **Linden**, the Grove Warden | Guardian | Healing they don't need becomes a ward | Stag spirit, Bark skin, Life tether, Heart of the forest |
| **Wick**, the Lamplighter | Tinkerer | Used-up devices give back mana and a small ward | Lantern turret, Blinding flare, Clockwork mine, Great lighthouse |
| **Mora**, the Bone Listener | Summoner | An ancestor she has called takes half of a blow for her | Call ancestor, Bone wall, Grave whisper, Night procession |

### Weapons

Each character also has a weapon to fight with between spells. Click with no spell held to attack, and keep the button down to go on attacking. It costs no mana and works while your magic recharges. Every attack takes the next of your three elements, so a boss can be weak to it.

| Character | Weapon | Attack | Three hits | With your spells |
|---|---|---|---|---|
| **Arlo** | Grimoire and magic circles | A quick bolt out of a circle. Right after a dodge, a beam through three circles | Three circles hang in the air | The next spell flies through the circles, and each fires after it |
| **Sable** | Three orbs | The next orb flies to the boss and back. Closer is faster | The boss is slowed | A spell takes every orb at hand with it |
| **Linden** | A living staff | A wide swing, for which you have to be close | The third is a ground slam that heals you and friends close by, and crushes saplings | The swing after a spell is a slam at once |
| **Wick** | Three lanterns | A flame that finds the boss by itself | Three souls in the lanterns, which the next attack lets loose for damage and mana | A spell catches a soul too |
| **Mora** | A bronze hand bell | A wide ring of sound in front of you | The third is a deep toll, and every ancestor beside the boss strikes at once | A spell counts as a hit |

Weapons do a quarter to a third of the damage, and bosses have 30% more health to make up for it. Spells still win fights, and each accurate cast in a row makes the weapon 10% stronger. The rules are in `src/game/weapons.ts`.

### Mana and elements

With a character, spells cost **mana** and have a **cooldown**. A spell that isn't ready is refused, which costs nothing. The elements change more than which spells you have:

- Each gives one thing and takes another, and makes you resist two kinds of attack and fear two others.
- Some pairs help each other and some clash. Seven sets of three have a special effect when you let go spells of all three in a row.
- Each adds something to your character's own spells, and one element changes how each of those works.

All the numbers, formulas, balance results and speed measurements are in [docs/characters-and-elements.md](docs/characters-and-elements.md).

## Elements

There are seven elements, and a wizard brings three. Each has three spells, and every spell has its own chant and its own one-line rune.

| Element | Spell | Chant | What it does |
|---|---|---|---|
| Fire | Fireball | rise bright flame and burn | Flies straight, bursts and burns |
|  | Fire wisps | dance little ember and chase | Three sparks that find the boss by themselves |
|  | Phoenix | awaken golden phoenix and soar | Gets you back up if you fall within 15 seconds |
| Stone | Shield | stand strong stone and guard | Blocks what comes from the front and throws 5 back |
|  | Boulder | roll heavy boulder and crush | Smashes rocks, shoves the boss, cracks the golem's skin |
|  | Quake | shake ancient mountain and crumble | Hits all around you and stops a slam or charge |
| Wind | Wind | blow wild wind and push | Pushes the boss and turns rocks around |
|  | Tailwind | run nimble arrow and hurry | You and friends nearby run faster and dodge twice as often |
|  | Wind blade | spin silver feather and return | Cuts going out and coming back |
| Frost | Frost | fall cold frost and freeze | Slows, and stops a charge |
|  | Ice lance | throw crystal icicle and pierce | 1.9 times the damage to a slowed boss |
|  | Snowman | build jolly snowman and laugh | The boss attacks it instead of you |
| Lightning | Lightning | strike swift storm and break | Instant, and breaks off a slam |
|  | Ball lightning | float humming thunder and crackle | Drifts along, zapping a boss near it |
|  | Overcharge | gather restless power and unleash | The next spell hits 75% harder, for friends beside you too |
| Water | Surf | pour deep water and drown | A wide wave that soaks and shoves |
|  | Bubble | drift gentle bubble and protect | Takes one hit from any side |
|  | Water jet | spray mighty river and splash | A stream you aim for 2 seconds |
| Nature | Thorn vines | climb tangled ivy and grip | Holds the boss to the spot for 3 seconds |
|  | Healing bloom | open tender blossom and heal | Heals everyone near it for 6 seconds |
|  | Sprout | plant tiny acorn and flourish | Throws acorns; any Water spell grows it into a tree |

Practice lists your 13 spells on two pages. Press Q to turn the page.

| Boss | Weak to (×1.5) | Resists (×0.65) |
|---|---|---|
| Stone golem | Fire, Lightning, Nature | Water, Wind |
| Fire dragon | Water, Frost | Fire, Stone, Nature |
| Frost titan | Fire, Stone | Frost, Water |
| Storm roc | Wind, Frost | Stone, Lightning |
| Ancient tree | Fire, Wind | Lightning, Nature |
| Tide kraken | Lightning, Nature | Fire, Water |

Every spell counts as its element, and a changed spell takes the average of its two. **Surf** is a wide wave that rolls forward from you, hits the boss once as it passes, shoves it back, and washes away rocks and fireballs in its path. It leaves a boss **soaked** for 5 seconds: Lightning hits it 1.5 times harder, Frost slows it 1.5 times longer, and fire can't burn it. The numbers are in `src/game/elements.ts`.

Each boss has its own place, look and attacks, and every one has a warning of at least 1.5 seconds. Every attack and its answer is listed under the Bosses tab of the spellbook, and the boss menu shows what each boss is weak to. All of it comes from one table in `src/game/bosses.ts`.

Each boss also has one mechanic of its own that changes how you fight it (all in `src/game/mechanics.ts`):

| Boss | Mechanic |
|---|---|
| Stone golem | **Stoneskin**: takes 40% less from every hit. Turn one of its rocks back at it with Wind to crack the skin for 10 seconds (25% extra damage), or with a Boulder for 5. |
| Fire dragon | **Scorching heat**: burns anyone close, wider when enraged. Soaking it with Water puts the fire out. |
| Frost titan | **Frostbite**: its blows chill you, and a second one while chilled freezes you for 2 seconds so you cannot cast. |
| Storm roc | **Thunder marks**: rings appear where each wizard stands, and a bolt lands there 1.6 seconds later. Step out or dodge. |
| Ancient tree | **Saplings**: it plants saplings that heal it. Walk over them, or hit them with a Fireball, Boulder, Wind blade, Quake or Linden's ground slam. While the tree burns, nothing heals it. |
| Tide kraken | **High tide**: the sea floods the arena for 7 seconds. You wade at 60% of your speed, and lightning hits 1.5 times harder. Any Frost spell freezes it away, and a Tailwind carries you over it. |

- **Stone golem** (mossy rock, carved stone and long banners): a slam, a thrown rock and a charge.
- **Fire dragon** (a long, coiled body with black horns and a gold tail): a cone of fire, fans of three fireballs (five when enraged), a tail sweep and a dive.
- **Frost titan** (a horned giant with a crown of ice): a ground slam, three ice shards, a wide frost blast and a slow, heavy charge.
- **Storm roc** (black and gold, and it burns to white as it is hurt): a long, narrow lightning beam, five feathers, a wing gust and a fast dive.
- **Ancient tree** (rooted in the middle, so nothing pushes or pulls it): roots that burst up along three lanes (five when enraged), a branch slam, five seeds and a wide pollen cloud. A Fire whirl gets caught in its branches and keeps burning.
- **Tide kraken** (a sea warrior with a trident and tentacles for hair): it dives and bursts up under a ring that follows you and then stops, a tentacle slam, three blobs of ink and a long torrent.

Lightning, wind or Surf stops any breath while it builds. A boss becomes enraged at half health.

How the bosses look and move is in `src/view/bosses/`, one file for each.

The damage of every spell is in the `DAMAGE` table in `src/game/effects.ts`. All of it is scaled by the boss's weakness.

**Merging.** Hold spells of two different elements and press Space to merge them into the changed spell of those elements, with 50% more power than their average. It costs both recharges. Left click still releases them one at a time.

**Team combos.** With friends, if two wizards release different single elements at the boss within about 1.2 seconds of each other, they merge into the changed spell of those two elements (fire and water make a geyser, storm and water a thunderstorm, and so on, all twenty-one pairs) with 50% more power than the two average. Healing and protecting spells are never used up this way. The game says who made it.

## Places

Each boss, practice and duels have a place of their own, with one thing in it that takes part in the fight. A place shows its rule when a fight begins, and the Spellbook lists them all.

| Place | For | What it does |
|---|---|---|
| The Rune Garden | Practice | Plates make the target stand, move or throw rocks. Star pools fill your mana. A meter shows your damage. Six lamps make a timed run |
| The Circle of Blades | Duels | Standing stones stop spells. Hold the star in the middle to recharge faster. A ring of fire closes in after 70 seconds |
| The Buried Hall | Stone golem | Columns stop rocks, and the golem can be led into one |
| The Elder's Bones | Fire dragon | A pool takes its breath for you once |
| The Last Hearth | Frost titan | Nobody freezes near a burning brazier |
| The Broken Stair | Storm roc | A rod takes the bolt meant for you, and ends your recharge |
| The Elder Roots | Ancient tree | Star wells give mana |
| The Drowned Rotunda | Tide kraken | Raised stones stay above the tide |

What is used up comes back after a while, or at once when a spell of the right element touches it: Water for the pools, Fire for the braziers, Lightning for the rods and Nature for the wells.

The whole game is drawn like a painted storybook: one warm sun, blue-violet shade, ink lines, leafy trees and great clouds. The places answer to what you do. Grass bends and burns, the ground keeps footprints, soot and frost for a while, and jars, crates and pumpkins can be shoved, blown away and smashed. None of it changes the fight. **Settings** has a slider for how much the screen shakes, which also calms the camera.

How the places and duels work, how they were built and what was measured is in [docs/environments.md](docs/environments.md). How the picture, the physics and the camera work is in [docs/graphics.md](docs/graphics.md).

### Music and background sounds

Every place has its own music and its own sounds around you, such as birds, lava or waves. The music is calm in practice, fuller in a fight, and fullest and faster when it gets dangerous. It almost stops while you chant, so the microphone hears you. **Settings** has a slider for each. All of it is made in code, and [docs/sound.md](docs/sound.md) says how to change a tune or write a new one.

## Accounts

You can play everything without an account. With one (**Sign in** on the title screen: a name and a password, no email address), your found spells, casts of each spell, character, best lantern run and settings follow you to any device. What you did before you signed in comes along.

You get a recovery code when you make the account. Write it down: it is the way back in if you forget the password. If you lose both, an admin can give you a new code.

**Admins** play like everyone else, and also have an admin page. There they can find players, block them, sign them out, give them a reset code, delete them or make them an admin, post a notice on the title screen, and see totals and a log of what admins did. Not every admin has every one of these rights. Everything can also be typed in the page's **Terminal**: type `help` there to begin. An admin can also have a character of their own that nobody else can play.

Setting it up, making the first admin and how it is kept safe is in [docs/accounts.md](docs/accounts.md).

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run voice
npm run dev
```

`npm run voice` downloads the 41 MB speech model once and prepares it. Without it the game still runs, with drawing only.

To try accounts too, run `npm run accounts` beside it. They are kept in a folder on your computer, so you need no database.

## Play with friends

Two to four wizards fight a boss together, or one another (pick who in the lobby; changing it clears everyone's ready). Choose **Play with friends**, start a game, and send the 4-letter code or the link. The fight starts when everyone is ready.

- The boss has 90% more health for each extra wizard, rests less between attacks, and goes for whoever hurt it last.
- A wizard at 0 health falls. Stand beside them for 3 seconds to help them up. The team loses when everyone is down.
- Time doesn't slow while you draw, and menus don't pause the fight.
- If someone loses their connection, their place is kept for 30 seconds.
- To fight one another instead, choose **Each other** in the lobby. Four can also fight two against two.

### PvP

**PvP** on the title screen is one against one, in the Circle of Blades.

- **Find an opponent** brings you together with anyone else who is looking for one. You can practise while you wait. The duel starts when both of you are ready.
- If one of you is ready and the other isn't for 45 seconds, the slower one leaves. **Find another opponent** looks again, though it may be the same one if nobody else is looking.
- **Invite a friend** starts a game with a code, set to **Each other**.

Whoever you meet sees the name you typed.

Both ways to play need the match server. To try it on one computer, run `npm run server` beside `npm run dev` and open two browser windows.

## Controls

| Action | Control |
|---|---|
| Move | W A S D |
| Aim | Mouse |
| Dodge | Shift |
| Chant | Hold E and speak, then let go |
| Draw a rune | Hold the right mouse button, draw one line, let go |
| Release the first held spell, or attack if none is held | Left click |
| Keep attacking, also while a spell is held | Hold the left mouse button, or F |
| Merge both held spells (or release both, if they can't merge) | Space |
| Show more spells | Q |
| Spellbook, pause | Tab, Esc |
| Full screen | The button on the title and pause screens, or **Settings** |

In Chrome and Edge, Esc opens the menu and full screen stays. Hold Esc to leave it. In other browsers Esc does both, and **Resume** goes back to full screen. An iPhone can't fill the screen from a web page: open the Share menu, choose **Add to Home Screen** and start the game from there.

## How casting works

| Accuracy | What happens |
|---|---|
| 90% or more | Always works |
| Below 90% | The odds drop. A miss can be weak, fizzle or misfire. |
| Words swapped from a spell of another element | The two elements may mix into a changed spell |
| Nothing clear was heard or drawn | Free retry |

You can hold two spells for 12 seconds each, and a third cast replaces the oldest. Every spell released adds 2.5 seconds of recharge, so two at once cost 5 seconds.

A cleaner cast also hits harder: 100% accuracy hits 25% harder than 80%, and 60% or less hits 25% softer. Each cast of 90% or more in a row takes 0.4 seconds off every recharge and makes your weapon 10% stronger, up to three casts. A weak cast, a fizzle or a misfire ends the streak, and a free retry doesn't.

### Rapid cast

Once one of your spells has worked 100 times, its name is enough: say “fireball” instead of “rise bright flame and burn”. Every cast counts, chanted or drawn, in practice, boss fights, games with friends and duels. A misfire, a fizzle or a changed spell doesn't. The spellbook shows how many casts are left.

- A rapid cast counts as 90% accurate, so it always works. The long chant still works too, hits harder when you say all of it, and is the way to swap words for a changed spell.
- “Great” in front makes it stronger, as with a chant.
- A name that wasn't heard clearly is a free retry.

The rules are in `src/casting/rapid.ts`. The odds and strength are in `src/casting/odds.ts`, the recharge is `BASE_RECHARGE` and the number of held spells is `STAFF_SLOTS` in `src/game/world.ts`, and the golem is in `src/game/golem.ts`.

## Privacy

Speech is recognised on the player's own computer. Audio is never saved or sent. Playing alone, the game contacts only its own site, from which it also gets the notice on the title screen. With friends or in PvP, the match server gets each player's chosen name, movements and the accuracy of each cast, passes the name and moves on to the others in that game, and keeps nothing after it.

Without an account, your progress stays in your browser. With an account, a [Neon](https://neon.tech) database keeps:

- your name, and your password and recovery code scrambled so that nobody can read them
- your progress: found spells, how often each spell has worked, character and elements, best lantern run and settings
- when you made the account and roughly when you last came, and where you are signed in, without saying which device it is
- how often someone tried to sign in, with the internet address scrambled. A count matters for at most an hour, and old ones are removed when someone signs in
- what admins did, with the names. These lines stay when an account is deleted

Admins can see names, dates and who is blocked, never passwords or progress. One cookie keeps you signed in, and nothing follows you around. **Delete account** on your account page removes the account and its progress at once.

## Publish it

```
npm run check
```

This builds the game into `dist/` and checks its size. The published game is on [Vercel](https://vercel.com), which also runs the accounts. On any other host, upload everything in `dist/`: the game then works without accounts.

- The address must start with `https://`. Browsers block the microphone otherwise.
- No file is over 25 MB, the limit on some free hosts. The whole game is about 43 MB, and the first load is about 1.2 MB.

### Turn on accounts

They need a Neon database and one setting on Vercel, `DATABASE_URL`. Until then the game leaves **Sign in** out. The steps are in [docs/accounts.md](docs/accounts.md#set-up-neon).

### Publish the match server

Without it, the published game leaves out **Play with friends** and **PvP**. It runs on a free [Cloudflare](https://dash.cloudflare.com/sign-up) account.

```
npx wrangler login
npx wrangler deploy --config server/wrangler.jsonc
```

When the server and the game both change, publish the server first. An older game works with a newer server.

Then put the address it prints, starting with `wss://`, in `.env.production`, and build the game again. The published game uses `wss://tiny-magic-server.tiny-magic-ashen.workers.dev`.

## Test it

```
npm test                 # rules: casting, spells, golem, teams, saving, accounts
npm run e2e              # the real game in Chrome and Edge, about 25 minutes
npm run balance          # thousands of simulated fights with all 175 builds, about a minute (also: team, spells, duels)
npm run bench            # how long the rules take for one cast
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
