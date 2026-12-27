# Mora, the Bone Listener: design

**Status:** approved on 27 December 2026, and built. The rules and numbers below are the ones in the game. What changed while building is listed at the end.

Asked for: new characters with new magic powers, based on a video about eight kinds of magic. Five new wizards came out of it, to be built one at a time. Mora is the first. She is necromancy: talking with the dead, who know hidden things.

## What makes her worth adding

No wizard has companions that move. Wick's lanterns stay where they are put. Mora's ancestors walk up to the boss, fight there, and step in front of a blow for her. The choice she keeps making is new too: **an ancestor can go on fighting or save her, but not both.**

She is warm, not grim. Her ancestors are family who come when they are called. There are no corpses, blood, skulls or graves being opened.

### Goals

- A fifth wizard for everyone, with a weapon, four spells, sounds and a look of her own, in every mode: practice, bosses, teams and duels.
- As strong as the other four, and no stronger.
- Every existing chant, rune and saved build keeps working.

### Not part of this

- The other four new wizards, and any change to the four there are.
- New elements, mixed spells, bosses or places.
- Commands for the ancestors. They find the boss by themselves.

## Who she is

| | |
|---|---|
| Name | Mora, the Bone Listener |
| Role | Summoner |
| Story | Keeps the lamps lit on the island where the old families rest. They like the company, and they like to help. |
| How to play | Call your ancestors, ring the bell to spur them on, and let one take the blow you can't dodge. |
| Strengths | Ancestors fight beside you. Softens blows. Spoils the boss's plans. |
| Weaknesses | Little health of her own. Weak while nobody is with her. Slow to start. |
| Health, speed, strength | 95, 0.97, 0.95 |
| Mana, and back each second | 110, 6 |
| Suits | **Frost and Stone** |
| Hard for her | Lightning |
| Elements to start with | Frost, Stone, Water |
| Menu colour | `#8a63a8`, a dusty plum. The others are orange, teal, green and tan. |

**Changed from the first idea:** she was going to suit Frost and Nature. Those two clash in this game, so both would cost 15% more in the very build that suits her. Frost and Stone are friends (Rampart: walls last 30% longer), which also helps her Bone wall. Frost, Stone and Water have no clash, and two pairs that help each other.

### Passive: Kinship

When a blow would land on Mora, the nearest ancestor she has called steps in front. She takes **half**, and that ancestor goes to rest.

- It counts after a dodge, Shield, Parry or Bubble, which stop the blow without using an ancestor.
- It adds to other things that soften a blow, but the game's own floor stays: at least 40% always gets through.
- Harm that comes a little at a time, such as fire on the ground, doesn't use one up, and neither does a blow of less than 4. A bolt of thunder is a blow.
- One blow is only ever halved once. While a Night procession walks, it takes the blow before an ancestor does. With two processions, the older one does.

## Her four spells

These are the numbers after the balance runs.

| | Call ancestor | Bone wall | Grave whisper | Night procession |
|---|---|---|---|---|
| Id | `ancestor` | `bonewall` | `whisper` | `procession` |
| Kind | Attack | Defence | Control | Ultimate |
| Chant | invite patient grandmother and follow | stack hollow bones and shelter | hush buried voices and listen | guide midnight family and sing |
| Rune | a ghost with a wavy hem | a bone | an ear | a winding road |
| Mana, wait | 24, 8 s | 20, 12 s | 20, 14 s | 60, 48 s |
| Lasts | 14 s | 6 s | up to 8 s | 8 s |
| Damage | about 23 | none | 10 | about 38 |

**Call ancestor.** An ancestor rises beside you and floats after the boss at 5 steps a second, going round columns and rocks. Close to it, they strike every 1.6 seconds for 2.9. You can have two at once, which stand apart beside the boss, and the oldest makes room for a third.
*With Water:* they stay for 20 seconds.

**Bone wall.** A curved wall, 6 steps wide, rises 3 steps ahead of you. It stops rocks, and it is the only wall that also shelters whoever stands behind it from **breath**. Each of the first three things it stops sends a bone back for 5. It doesn't stop a charge, a slam, roots or a breach.
*With Nature:* wizards behind it heal 2 a second.

**Grave whisper.** Someone the boss once knew calls its name. It takes 10 damage at once. Then, **the next attack it begins within 8 seconds is broken off** by itself, 0.4 seconds in. That includes one it is already preparing. Other spells break off an attack only if you cast in time. This one is laid beforehand. It reaches 14 steps and is as forgiving to aim as Doom mark.
*With Frost:* the boss also stands still for a second as the attack breaks off.

**Night procession.** Seven ancestors with paper lanterns come out from behind you, one after another, pass through the boss and fade, for 5.5 each. While they walk, they take the edge off the next **three blows** on anyone in the team: half gets through, as with Kinship, and no ancestor of yours is used up. An ancestor already with you walks along and stays.
*With Fire:* their lanterns set the boss alight.

Like every character's own spells, these also get what the three chosen elements add. The harmony Rampart makes the Bone wall last longer, as it does other walls.

**Changed from the first idea:** the whisper was going to give more warning of an attack. Slowing a boss does that already, so it would have been a weaker Frost.

## Her weapon: the Evening Bell

A bronze hand bell. *Rung every evening at the same time, so that nobody out there feels forgotten.*

| | |
|---|---|
| Attack | A ring of sound in front of you: 6 steps, 100° wide, for 1.5 damage, every 0.7 seconds |
| Three in a row | Every third hit is a deep toll for 2.4, and each ancestor you have called strikes at once for 1.6 |
| With spells | Letting go of a spell counts as a hit |
| On the screen | "Next, a deep toll" when the third is due |

Like the other weapons it costs no mana and takes the next of the three elements each time. It should do a quarter to a third of her damage.

## Look

Made in code in the game's painted storybook style. Nothing is taken from the video.

- **Mora:** a small, calm young woman with brown skin, round glasses, and a long dark braid with marigold petals tied into it. A deep plum shawl with a hood, worn down, over layered cream and slate skirts that move with her legs. A carved wooden owl mask hangs at her hip, next to a small lamp.
- **Ancestors:** soft rounded shapes like a sheet in the wind, pale mint with a warm light inside, and kind sleepy faces. Each carries something they loved: a teapot, a fishing rod, a book. They fade in and out, and never pop.
- **Bone wall:** big, smooth, cream-coloured bones, like toys, with moss at the foot.
- **Whisper:** three pale rings and a curl of mist around the boss's head, tightening when the attack breaks off.
- **Procession:** paper lanterns in marigold yellow, bobbing in a line, with petals falling behind.
- **Colours of the spells:** `ancestor` `#c9f2d8`, `bonewall` `#f3e6c8`, `whisper` `#c3b1ea`, `procession` `#ffd98a`.

Rules of the art that matter here: yellow and never red-orange, which means danger. The warnings of the boss are drawn over the ancestors. With motion switched off, nothing bobs. A frame stays under 140 draws, so an ancestor takes at most three and the whole procession at most eight.

## Sound

Made in code like the rest. The bell is short and soft, because it is heard all the time. An ancestor arrives with a low hum of two notes, and the wall with a wooden rattle. The whisper is breath with no words in it, and the procession a slow tune of five bells.

## In duels

- An ancestor goes for the nearest rival, the bell and the procession likewise.
- The whisper throws off a rival's chant at once, since a wizard has no attack to wait for. The usual limit on that still holds.
- The Bone wall stops shots from the other side, as an Ice wall does.
- Kinship works against rivals. The procession's three blows are for her own side.
- What finds a rival by itself hits softer. Bell 0.8, `ancestor` 0.72, `procession` 0.85.
- The shadow wizard can be Mora, and knows when each of her spells is any use.

## Approaches

1. **Ancestors as spells that move (chosen).** They live in the same list as every other spell effect. That list already runs in the browser, on the match server and in the balance runs, and is already sent to friends and drawn smoothly. The least that is new, and the least that can break.
2. **Ancestors as real creatures**, with health, which the boss can attack. More lifelike, but it needs new rules for six bosses, new messages between players, and everything balanced again.
3. **Ancestors that are only a picture**, while the damage is dealt by itself. Cheapest, but Kinship would mean nothing, and that is the best part of her.

## What has been checked

Checked with the game's own rune and chant readers in a scratch copy, on 27 December 2026:

- Every word of her chants and spell names is in the speech model's word list. None is in another chant.
- All four runes are read perfectly when drawn cleanly, forwards and backwards, and 40 times out of 40 with a light wobble. With a heavy wobble: ghost 40, bone 39, ear 39, road 36. The tests ask for 30.
- With her runes beside them, all 21 element spells still pass the same check. Two shapes were thrown out for failing it: arches took casts from Quake, and a bell took them from Fireball.
- The numbers of existing builds don't change if she comes last in the list, so saved builds keep working. There will be 175 builds instead of 140.

**Not checked yet:** how her chants sound when they are spoken. "Hollow" and "follow" sound alike and are in different chants. If recordings mix them up, "hollow" becomes another word.

The runes, as points:

```
ghost  [-0.5,0.9] [-0.5,0], half circle over the top (radius 0.5) to [0.5,0], [0.5,0.9] [0.25,0.6] [0,0.9] [-0.25,0.6] [-0.5,0.9]   (closed)
bone   [0,0] [0.3,0.3] [0,0.6] [0.3,0.3] [1.5,0.3] [1.8,0] [1.5,0.3] [1.8,0.6]
ear    three quarters of a circle (radius 0.5) from [-0.5,0] over the top to [0,0.5], then [0,1.1]
road   [0,1] [0.5,1] [0.5,0.5] [1,0.5] [1,0] [0.5,0]
```

## How we know it works

- **Rules:** tests for each spell with and without its element, Kinship and what must not trigger it, two ancestors at most, the whisper on every kind of attack, the wall against breath, and all of it in a duel and with friends.
- **Words and runes:** the tests that every other spell passes, and recordings of her chants and names in the two computer voices.
- **Balance:** the full `npm run balance` for solo, teams and duels.
  - Over all bosses and players she wins within 5% of the average of the other four (now 83 to 84%).
  - None of her 35 builds wins less than 65% or more than 97%.
  - A new player wins about half of their fights, as with the others.
  - In duels she wins 45 to 55%.
- **Speed:** under 140 draws with two ancestors and a procession, and no pause when a spell is first cast.
- **To look at:** pictures of her in the picker, in all eight places, and with every spell.
- Everything that passes today still passes. The tests that count four characters, 16 spells and 140 builds change to five, 20 and 175.

## Order of work

1. Her name, numbers, chants and runes, with their tests.
2. The rules of her spells, Kinship and the bell, with a plain shape standing in for each look.
3. Balance runs, and the numbers settled.
4. Her figure, bell and ancestors, then the other looks and the sounds.
5. Menus, the shadow wizard, voice recordings, documents, and the whole test run.

She can be played, plainly drawn, after step 2.

## Things to know

- The website and the match server have to be updated together. On an old page a friend playing Mora would show up as the plain wizard.
- Left to the builder: exact shapes, particle counts, the notes of each sound, and the wording of the tips.

## What changed while building

- An ancestor strikes for 2.9, not 2.7, and duels use other numbers than the first guess. Both came out of the balance runs.
- Ancestors go round columns, but not round walls that a wizard has cast.
- Two ancestors keep 1.4 steps apart beside the boss. At first they stood in the same place, and looked like one.
- A blow of less than 4 no longer sends an ancestor to rest. It was a poor trade that the player had no say in.
- When an ancestor steps in, the note about it stays on the screen, and the one about the blow itself is left out. Otherwise the second covered the first at once.
- Bone wall counts as a spell that helps, so each chosen element adds its helping extra when it is cast.
