# Characters, weapons, elements and signature spells

How the five characters, their weapons, the three-element builds and the twenty signature spells work, how they were balanced, and what was measured. The tables marked *from the code* are made from the numbers the game uses. Why it was built this way is in [the design of the characters](superpowers/specs/2026-12-24-characters-and-elements-design.md) , [of the weapons](superpowers/specs/2026-12-24-weapons-design.md) and [of Mora](superpowers/specs/2026-12-27-mora-design.md).

**A build** is one character with exactly three different elements. There are 5 × 35 = 175. A build has 13 spells: the character's own four, and three for each element. Nothing else can be cast, and voice and drawing only look for those 13.

## Where things are

| What | Where |
|---|---|
| Characters and their passives | `src/game/characters.ts` |
| What each element gives, takes, resists and fears; harmonies, clashes and constellations | `src/game/attunement.ts` |
| Mana, cooldown, range, damage and text of all 41 spells | `src/game/spellbook.ts` |
| Works out a build once, and keeps it | `src/game/loadout.ts` |
| Boons, wards, bonuses and attunement | `src/game/boons.ts` |
| What the 20 signature spells do | `src/game/signatures.ts` |
| What the five weapons do | `src/game/weapons.ts` |
| Damage dealt and taken | `src/game/combat.ts` |
| The choosing screen | `src/ui/character-screen.ts`, `src/view/stage.ts` |
| How the characters, their weapons and their spells look | `src/view/outfits/`, `src/view/weapons/`, `src/view/signature-looks.ts` |
| How the bosses look and move | `src/view/bosses/` |
| Simulated fights and speed measurements | `scripts/balance.mjs`, `scripts/bench.mjs` |

## Characters

*From the code.*

|  | Arlo, the Rune Runner | Sable, the Veiled Oracle | Linden, the Grove Warden | Wick, the Lamplighter | Mora, the Bone Listener |
|---|---|---|---|---|---|
| Role | Skirmisher | Controller | Guardian | Tinkerer | Summoner |
| How to play | Hang circles in the air with your grimoire, dodge late, then cast through all of them. | Keep your three orbs moving, hold your spells and let them grow, then let everything go at once. | Step in close with your staff, keep everyone on their feet and wear the boss down. | Set up turrets and mines, and gather souls in your lanterns while they work. | Call your ancestors, ring the bell to spur them on, and let one take the blow you can’t dodge. |
| Strengths | The fastest feet; Hits hardest right after a dodge; Turns the boss’s blows back at it | Slows shots and bosses; Held spells grow stronger; Takes back a mistake | The most health; Heals and shields friends; Gets fallen friends up | Devices fight beside you; Mana to spare; Blunts the boss’s blows | Ancestors fight beside you; Softens blows; Spoils the boss’s plans |
| Weaknesses | The least health; Weak from far away; Cannot heal friends | Little health; Needs time to set up; Slow on their feet | Weakest spells; Slow on their feet; Fights take longer | Devices stay where they are put; Slow to get going; Weak without a plan | Little health; Weak while nobody is with you; Slow to start |
| Health | 90 | 95 | 110 | 100 | 95 |
| Speed | 110% | 95% | 93% | 100% | 97% |
| Spell strength | 100% | 110% | 90% | 95% | 95% |
| Mana | 100 | 120 | 110 | 100 | 110 |
| Mana each second | 6 | 6 | 6 | 7 | 6 |
| Passive | **Momentum**: After a dodge, your next spell within 2.5 seconds hits 20% harder. | **Patience**: A spell you hold grows 4% stronger each second, up to 20%. | **Overgrowth**: Healing you don’t need becomes a ward that takes up to 15 damage. | **Spare parts**: Whenever a lantern or mine of yours is used up, you get back 8 mana and a ward that takes 7 damage. | **Kinship**: When a blow would land on you, the nearest ancestor you have called takes half of it, and goes to rest. |
| Favours | Fire, Wind | Frost, Water | Nature, Stone | Lightning, Fire | Frost, Stone |
| Strained | Stone | Nature | Fire | Water | Lightning |
| Suggested elements | Fire + Wind + Lightning | Frost + Water + Stone | Nature + Stone + Water | Lightning + Fire + Stone | Frost + Stone + Water |

A favoured element's spells are 10% stronger. The strained one's are 10% weaker and cost 20% more mana.

## Weapons

*From the code.*

|  | Arlo | Sable | Linden | Wick | Mora |
|---|---|---|---|---|---|
| Weapon | **Grimoire of Lost Letters** | **Three Moons** | **Elderbough** | **Moth Lanterns** | **Evening Bell** |
| Attack | Opens a magic circle that fires a quick bolt for 1.2 damage. Right after a dodge it is a beam through three circles, for 3. | Sends the next orb to the boss and back, for 1.6 damage. The closer you are, the sooner it returns. | A wide swing for 2.4 damage. You have to be close. | The lanterns take turns to throw a flame that finds the boss by itself, for 1.2 damage. | A ring of sound in front of you for 1.5 damage. |
| Three hits | Each hit leaves a circle hanging in the air, up to three. | When all three have hit within 4 seconds, the boss is slowed for 1.5. | Every third hit in a row is a ground slam for 4 damage, 5 steps around, that heals you and friends close by for 1.5 and crushes saplings. | Each hit brings a soul back. With three, the next attack lets them all loose for 2.2 damage each, and gives you 6 mana. | Every third hit is a deep toll for 2.4 damage, and each ancestor beside the boss strikes at once for 1.6. |
| With spells | Your next spell flies through the circles, and each fires after it for 2.2 damage in that spell’s element. | Letting go of a spell sends every orb at hand after it. | The swing after a spell is a ground slam at once. | Every spell you let go catches a soul too. | Every spell you let go counts as a hit. |
| One attack every | 0.55 s | 0.4 s | 0.8 s | 0.75 s | 0.7 s |
| Reach | 9 steps | 14 steps | 3.6 steps | Finds the boss | 6 steps, wide |

A click attacks if no spell is held, and lets go the first spell if one is. Holding the button for a quarter of a second, or pressing F, attacks in either case. A click up to 0.25 seconds too early still counts.

**Damage of a weapon**: `the attack's damage × (1 + 0.1 for each accurate cast in a row, up to three)`, and then everything a boss does with a spell of that element, as under Formulas. The build's strength, bonuses and attunement don't change it. A weapon hit is no spell: it burns, slows and soaks nobody, uses up no bonus, takes no part in merging or chains, and costs no mana. A Doom mark does count it.

**How each character fights**

- **Arlo** dances at middle distance. Attack to hang up circles, dodge late for the beam (which leaves a circle too), and then cast through all of them. Circles are lost after 8 seconds without a hit, so waiting costs something.
- **Sable** chooses the distance. Close by, the orbs are back sooner and all three hit within 4 seconds, which slows the boss. Far away it is safer and slower. A spell sends every orb that is at hand, so it pays to have them home before letting go.
- **Linden** has to be within 3.6 steps, where the boss hits hardest. Two swings and a slam keep everyone close by on their feet, and casting gives a slam at once, so spells and swings take turns.
- **Wick** never has to aim, and can keep out of the way. The choice is when to let the souls loose: at once for damage, or when mana is short, since they bring 6 back.
- **Mora** has company. Call an ancestor early, stay within 6 steps and keep the bell going, since each toll makes everyone beside the boss strike at once. An ancestor who takes a blow is gone, so a dodge is worth more than it looks.

## Spells

*From the code.* Damage is for one plain cast at 80% accuracy that lands in full, on a boss that neither fears nor resists it, before the build's strength. Every spell is ready as soon as it is cast, or after one second if it was said with "great" or drawn large. Mana and cooldown are paid when it is ready. A fizzle, a misfire or a refusal costs neither.

The time to take effect is counted from letting the spell go. It is flight or build-up that belongs to the spell, and not computing time.

#### Arlo

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Blade dash**<br>*leap fearless falcon and slash* | mobility | You rush the way you face, straight through the boss, and cut it on the way. Nothing can touch you. **With Lightning:** It breaks off the boss’s attack. | 15 | 6.5 steps | Untouchable on the way | 20 | 7 s | At once | Ribbons behind you and a crescent cut | A rush and a cut |
| **Rune volley**<br>*carve seven letters and scatter* | attack | Five blades of light fan out. Up close they all hit, and from afar only one or two. **With Wind:** The blades turn and come back, for half as much again. | 20 | 14 steps, a fan | – | 20 | 5 s | Flies 20 steps a second | Five spinning blades of light | Five quick falling notes |
| **Parry**<br>*lift clever mirror and answer* | defence | For 1.3 seconds the next blow goes back at the boss instead, and you have recharged at once. **With Nature:** Turning a blow aside also heals you for 10. | 15 | Yourself | Turns one blow back | 14 | 8 s | At once | A turning rune in front of you that shrinks as time runs out | A blade being drawn |
| **Runestorm**<br>*become endless shadow and vanish* | ultimate | You vanish into a storm of runes that cuts at a boss close by. Nothing can touch you while it lasts. **With Fire:** It ends in an explosion. | 40 | 7 around you | Untouchable for 2.4 seconds | 60 | 45 s | 8 cuts, 0.3 s apart | You vanish among circling runes | Eight rising cuts |

#### Sable

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Still hour**<br>*stop weary minute and linger* | area | Time almost stops in a circle for 6 seconds. The boss is slowed, its shots crawl, and wizards inside recharge 40% faster. **With Frost:** The boss freezes solid for a second as it closes around it. | – | 14 steps, 4.5 around | Slowed. You recharge faster | 22 | 12 s | At once | A clock face on the ground whose hands hardly move | A clock that runs down |
| **Doom mark**<br>*mark hidden enemy and remember* | control | Marks the boss. After 6 seconds, 40% of all the damage it took meanwhile strikes it again: at least 10, and at most 36. **With Fire:** The mark bursts into flames that burn for 5 seconds. | 10 | 14 steps | Marked for 6 seconds | 20 | 13 s | 6 s | An hourglass over the boss and a ring that closes in | A low, tense chord |
| **Rewind**<br>*borrow younger morning and repeat* | mobility | You are back where you stood 3 seconds ago, with up to 30 of the health you have lost since, and no chill. **With Water:** It gives back 25 mana too. | – | Yourself | Heals up to 30 | 24 | 15 s | At once | A pale shape stays behind while rings turn back | A sound played backwards |
| **Eclipse**<br>*swallow lonely sunlight and silence* | ultimate | The sky goes dark over the boss. It cannot act for 1.5 seconds, is worn down for 5, and takes 20% more damage from everyone. **With Lightning:** Three bolts of lightning strike in the dark. | 40 | 14 steps, 6 around | Held, then takes 20% more | 60 | 48 s | At once, then wears down for 5 s | A black moon with a bright rim | A long fall into the deep |

#### Linden

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Stag spirit**<br>*summon noble deer and charge* | control | A great stag charges ahead. It breaks off whatever the boss is doing and shoves it back. **With Stone:** Its antlers leave the boss open, so it takes 20% more damage for 4 seconds. | 14 | 18 steps, a line | Pushed, attack broken off | 20 | 10 s | Runs 13 steps a second | A glowing stag | Three hoofbeats and a call |
| **Bark skin**<br>*wear rugged bark and endure* | defence | Bark grows over you and friends close by. You all take 30% less damage for 6 seconds. **With Frost:** A boss that hits the bark is slowed for 3 seconds. | – | You and friends within 8 | 30% less damage for 6 seconds | 22 | 13 s | At once | Plates of bark and leaves around you | Creaking wood |
| **Life tether**<br>*join hungry roots and drink* | support | A root links you to the boss for 4 seconds. It drains the boss, and heals you and the friend who needs it most. **With Water:** It reaches 13 steps and lasts 6 seconds. | 14 | 9 steps | Heals you 4 and a friend 9 | 20 | 9 s | At once, for 4 s | A root to the boss with light running back | A slow, warm swell |
| **Heart of the forest**<br>*welcome sacred forest and embrace* | ultimate | A forest springs up for 7 seconds. It heals wizards inside, gets fallen friends back up, and roots and tears at the boss. **With Wind:** The forest moves with you. | 28 | 6 around you | Heals 21, roots, gets friends up | 60 | 50 s | At once, for 7 s | A ring of trees grows around you | A swell and five rising notes |

#### Wick

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Lantern turret**<br>*place faithful lantern and watch* | attack | A lantern that shoots at the boss by itself for 14 seconds. You can have two at once. **With Fire:** Its shots set the boss alight. | 22 | 11 steps from it | – | 24 | 8 s | First shot after 1.7 s | A brass lantern on a stand that swells before each shot | A click and a clear note, then a zap for each shot |
| **Blinding flare**<br>*snap sudden candle and blind* | control | A flash in the eyes. For 5 seconds the boss’s blows hurt 35% less. **With Lightning:** It stuns the boss for a second as well. | 10 | 16 steps | Blinded: deals 35% less for 5 seconds | 16 | 9 s | Flies 22 steps a second | A white star and a flash | A whistle and a ring |
| **Clockwork mine**<br>*hide copper engine and explode* | area | A ticking box that waits 15 seconds and goes off when the boss comes near. You can have two at once. **With Stone:** The blast leaves the boss open, so it takes 20% more damage for 4 seconds. | 19 | 8 steps, 3 around | – | 20 | 6 s | Armed after 0.8 s | A brass box with a light that blinks faster as the boss comes near | Three ticks, then a boom |
| **Great lighthouse**<br>*shine tallest beacon and reveal* | ultimate | A lighthouse stands for 10 seconds. Its beam sweeps across the boss, and wizards close to it cast harder and recharge faster. **With Wind:** The beam turns half as fast again. | 32 | 12 steps from it | Lit: spells 10% stronger, faster recharge | 60 | 48 s | First sweep after 1 s, then every 2 s | A striped lighthouse with a turning beam | A foghorn and a lamp being lit |

#### Mora

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Call ancestor**<br>*invite patient grandmother and follow* | attack | An ancestor walks up to the boss and strikes it for 14 seconds. You can have two at once. **With Water:** They stay for 20 seconds. | 23 | Finds the boss | – | 24 | 8 s | Walks 5 steps a second, then strikes every 1.6 s | A soft, pale shape with a teapot, a fishing rod or a book | Someone hums two notes |
| **Bone wall**<br>*stack hollow bones and shelter* | defence | A wall of bones for 6 seconds. It shelters everyone behind it from rocks and breath, and throws a bone back for each, up to three. **With Nature:** Wizards behind it heal 2 a second. | – | 3 steps ahead, 6 wide | Stops rocks and breath | 20 | 12 s | At once | Big, smooth, creamy bones with moss at the foot | A wooden rattle |
| **Grave whisper**<br>*hush buried voices and listen* | control | A voice from long ago calls the boss’s name. Its next attack within 8 seconds breaks off by itself. **With Frost:** The boss also stands frozen for a second as it breaks off. | 10 | 14 steps | Next attack broken off | 20 | 14 s | At once, then 0.4 s into the next attack | Three pale rings round the boss’s head that close when the attack breaks off | A breath without words |
| **Night procession**<br>*guide midnight family and sing* | ultimate | Seven ancestors with lanterns walk through the boss, one after another. For 8 seconds they also take half of the next three blows on anyone in your team. **With Fire:** Their lanterns set the boss alight. | 38 | 16 steps | Halves three blows on the team | 60 | 48 s | Each walks for 1.4 s, 0.9 s apart | Seven pale shapes with paper lanterns, and petals behind them | A slow tune of five bells |

#### Fire

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Fireball**<br>*rise bright flame and burn* | attack | Explodes on impact, then burns. | 18 | 14 steps, 2.5 around | Burning | 16 | 3 s | Flies 16 steps a second | A burning ball, a burst and flames on the boss | A whoosh, then a boom |
| **Fire wisps**<br>*dance little ember and chase* | attack | Three sparks that find the boss by themselves and set it alight. | 17 | Finds the boss | Burning | 16 | 5 s | 0.3 s between sparks, 9 steps a second | Three sparks that curve to the boss | Three rising notes |
| **Phoenix**<br>*awaken golden phoenix and soar* | defence | For 15 seconds, if you would fall, you get back up in a burst of fire. | – | Yourself | Gets up again once | 30 | 24 s | At once | A small phoenix circles you | A rising cry |

#### Stone

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Shield**<br>*stand strong stone and guard* | defence | Blocks what comes from the front for 5 seconds. | – | In front of you | Blocking | 14 | 6 s | At once | A stone shield in front of you | A low bell of stone |
| **Boulder**<br>*roll heavy boulder and crush* | attack | Rolls ahead, breaks rocks in its way and shoves the boss. It cracks the golem’s stoneskin. | 15 | 17 steps | Cracked, pushed | 20 | 6 s | Rolls 8 steps a second | A rolling rock with dust | A long rumble |
| **Quake**<br>*shake ancient mountain and crumble* | area | Shakes the ground all around you. It trips a boss that is about to slam, charge or send up roots. | 16 | 6.5 around you | Attack broken off | 20 | 6 s | At once | Cracks and dust in a wide ring | A deep boom |

#### Wind

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Wind**<br>*blow wild wind and push* | control | Pushes the boss back, turns rocks around and stops a breath while it builds. | 13 | 8 steps, wide | Pushed | 14 | 3 s | At once | A wide gust of streaks | A gust |
| **Tailwind**<br>*run nimble arrow and hurry* | mobility | You and friends beside you run faster and dodge twice as often for 8 seconds. | – | You and friends within 6 | 40% faster | 16 | 12 s | At once | Streaks around your feet | A light gust and a rising note |
| **Wind blade**<br>*spin silver feather and return* | attack | A blade that flies out and comes back, cutting both ways. | 16 | 12 steps and back | – | 17 | 5 s | Flies 12 steps a second | A spinning blade that returns | Two swishes |

#### Frost

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Frost**<br>*fall cold frost and freeze* | control | Slows the boss for 4 seconds and stops a charge or a breach. | 13 | 9 steps, narrow | Slowed for 4 seconds | 16 | 4 s | At once | A cone of ice shards | A chime with a hiss |
| **Ice lance**<br>*throw crystal icicle and pierce* | attack | A fast spear of ice. If the boss is slowed, it shatters for nearly double damage. | 10 | 20 steps | Shatters a slow | 17 | 4 s | Flies 30 steps a second | A spear of ice, and splinters when it shatters | A falling chime |
| **Snowman**<br>*build jolly snowman and laugh* | support | The boss attacks the snowman instead of you, until it bursts. | – | Beside you | Draws attacks | 22 | 14 s | At once | A snowman with a hat | Three cheerful notes |

#### Lightning

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Lightning**<br>*strike swift storm and break* | attack | Hits at once and stops an attack being prepared. | 13 | 14 steps, a line | Attack broken off | 16 | 3 s | At once | A jagged bolt | A crack and a rumble |
| **Ball lightning**<br>*float humming thunder and crackle* | area | A slow ball of lightning that keeps zapping a boss near it. | 21 | 5 around the ball | – | 18 | 7 s | First zap after 0.8 s | A slow ball with arcs to the boss | A hum |
| **Overcharge**<br>*gather restless power and unleash* | support | The next spell from you, and from friends beside you, hits 75% harder. | – | You and friends within 6 | Next spell 75% stronger | 20 | 11 s | At once | Sparks that climb the staff | A rising charge |

#### Water

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Surf**<br>*pour deep water and drown* | control | A wide wave rolls forward, hurts, soaks and pushes the boss, and washes away rocks and fireballs. A soaked boss takes more from Lightning and Frost, and fire cannot burn it. | 13 | 14 steps, wide | Soaked, pushed | 16 | 4 s | Rolls 24 steps a second | A curling wall of water | A swelling wave |
| **Bubble**<br>*drift gentle bubble and protect* | defence | Takes one hit for you, from any side. | – | Yourself | Takes one hit | 18 | 12 s | At once | A bubble around you, which pops | Two soft pops |
| **Water jet**<br>*spray mighty river and splash* | attack | A stream of water for 2 seconds. Keep it aimed to soak the boss and push it back. | 15 | 10 steps, a line | Soaked, pushed | 18 | 6 s | At once, for 2 s | A stream with spray where it lands | Rushing water |

#### Nature

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Thorn vines**<br>*climb tangled ivy and grip* | control | Vines burst up and hold the boss to the spot for 3 seconds. They stop a charge or a breach. | 13 | 14 steps, 2.5 around | Rooted for 3 seconds | 17 | 5 s | 0.3 s | Vines burst up and wrap the boss | Tearing wood |
| **Healing bloom**<br>*open tender blossom and heal* | support | A flower that heals everyone standing near it for 6 seconds. | – | 3.5 around you | Heals 15 | 22 | 13 s | Heals over 6 s | A glowing flower and a ring of petals | Three warm notes |
| **Sprout**<br>*plant tiny acorn and flourish* | attack | A little plant that throws acorns at the boss. Cast any Water spell to grow it into a tree. | 21 | Finds the boss | – | 18 | 13 s | First acorn after 1.6 s | A little plant, or a tree with Water | A pop and a high note |

Signature spells count as no element, so no boss is weak to them or resists them, and they don't merge. Their elements come from the build instead: each of the three adds its extra once a cast (see the second table below), and one element changes how the spell works.

## Elements

*From the code.*

| Element | Gives | Takes | In attack | In defence | Leaves | Resists | Fears | Strong against | Weak against |
|---|---|---|---|---|---|---|---|---|---|
| **Fire** | Spells are 8% stronger | 8 less health | Burst damage that keeps burning | A phoenix that gets you back up | Burning: 2 damage a second. Water puts it out. | Frost, Nature | Water, Wind | golem, titan, tree | dragon, kraken |
| **Stone** | 15 more health | 6% slower on your feet | Heavy hits that crack and trip | Shields and walls | Cracked stoneskin, and attacks broken off | Fire, Lightning | Water, Nature | titan | dragon, roc |
| **Wind** | 10% faster on your feet, and cooldowns are 10% shorter | Spells are 3% weaker | Pushes, and turns rocks around | Speed and more dodges | Pushed back | Stone, Nature | Lightning, Frost | roc, tree | golem |
| **Frost** | Your slows last 25% longer | You recharge 6% slower | Slows, then shatters | A snowman that draws attacks | Slowed: moves and attacks at half speed | Frost, Wind | Fire, Stone | dragon, roc | titan |
| **Lightning** | You recharge 8% faster | Spells cost 10% more mana | Instant hits that break attacks off | Stops a blow before it lands | Attack broken off | Wind, Water | Stone, Nature | golem, kraken | roc, tree |
| **Water** | Mana returns 20% faster, and 6 more health | Spells are 4% weaker | Waves that wash shots away | Bubbles | Soaked: lightning hits harder, slows last longer, fire cannot burn | Fire, Stone | Lightning, Frost | dragon | golem, titan, kraken |
| **Nature** | You heal 0.2 health a second | Spells are 3% weaker, and cooldowns are 10% longer | Roots and thorns that hold | Healing | Rooted: cannot walk or charge | Lightning, Water | Fire, Wind | golem, kraken | dragon, tree |

| Element | On a character’s spell that strikes | On one that helps |
|---|---|---|
| **Fire** | burns the boss for 2 seconds | your next spell hits 15% harder |
| **Stone** | hits 12% harder | a ward that takes 8 damage for you |
| **Wind** | pushes the boss back | 20% more speed for 3 seconds |
| **Frost** | slows the boss for 1.5 seconds | slows a boss that is close for 1.5 seconds |
| **Lightning** | a spark of lightning for 2 damage | 0.8 seconds off your recharge |
| **Water** | soaks the boss for 2 seconds | gives back 8 mana |
| **Nature** | heals you for 2 | heals you for 3 |

| Harmony | Elements | What it does |
|---|---|---|
| **Fanned flames** | Fire + Wind | What you set alight burns half as long again. |
| **Deep cold** | Frost + Water | Your slows last another 20% longer. |
| **Conductor** | Lightning + Water | Your lightning hits a soaked boss another 15% harder. |
| **Old roots** | Nature + Stone | You take 8% less damage. |
| **Jet stream** | Lightning + Wind | You recharge another 8% faster. |
| **Spring tide** | Nature + Water | You receive 20% more healing. |
| **Last spark** | Fire + Lightning | You hit 15% harder once the boss is below half health. |
| **Rampart** | Frost + Stone | Your Shields and walls last 30% longer. |

Clashes: Fire + Water; Fire + Frost; Stone + Wind; Frost + Nature; Stone + Lightning

| Constellation | Elements | When attuned |
|---|---|---|
| **The Tempest** | Fire + Wind + Lightning | Lightning strikes the boss for 6, and you have recharged at once. |
| **The Forge** | Fire + Stone + Water | A ward of tempered steel takes the next 18 damage. |
| **The Four Seasons** | Fire + Frost + Nature | Heals you for 10, slows the boss for 3 seconds and sets it alight. |
| **The High Peak** | Stone + Wind + Frost | A rockslide hits the boss for 14 and breaks off its attack. |
| **The Standing Stones** | Stone + Lightning + Nature | Roots hold the boss for 2 seconds and tear at it for 10. |
| **The Spring Rain** | Wind + Water + Nature | Heals you and friends close by for 10, and thaws any chill. |
| **The Polar Storm** | Frost + Lightning + Water | Soaks and slows the boss for 3 seconds and strikes it for 6. |

Every pair of elements is in exactly one constellation. Clashing elements both cost 15% more mana, and merging the two is worth 25% more.

**Attunement.** Letting go spells of all three elements within 14 seconds attunes you: your spells hit 15% harder for 8 seconds, or for 5 with a constellation, which also does what the table says. Then the chain rests for 8 seconds.

## Formulas

**Strength of an element spell in a build**, between 0.75 and 1.35:

```
character power × (1 + the elements' power added up + 0.10 if favoured − 0.10 if strained)
```

**Strength of a signature spell**, with the same limits: `character power × (1 + the elements' power added up + 0.12 with Stone if it strikes)`.

**Strength of one cast**, fixed when it is ready:

```
accuracy (0.75 to 1.25) × 1.5 if great × 0.5 if it came out weak × strength in the build
```

**Letting it go** multiplies that by `1 + bonuses`. Bonuses add up and stop at 50%:

| Bonus | Size | Used up |
|---|---|---|
| Momentum (Arlo, after a dodge) | 20% for 2.5 s | by the next spell |
| Patience (Sable, for a held spell) | 4% a second, 20% at most | with that spell |
| Kindled (Fire on a helping spell) | 15% for 8 s | by the next spell |
| Attuned | 15% for 5 or 8 s | when it runs out |
| Beside a Great lighthouse | 10% | when you leave |

An Overcharge (× 1.75) and merging (× 1.5, or × 1.875 for a clash) are applied on their own, as they were before there were characters.

**Damage to the boss**: `cast strength × the spell's damage × the boss's weakness × 1.5 for lightning on a soaked boss (1.65 with Conductor) × its own defence × 1.2 if it is open × 1.15 with Last spark below half health`.

**Damage to a wizard**: `the blow × elements × 0.7 with Bark skin × 0.65 from a blinded boss × 0.5 if an ancestor or a Night procession takes the other half`, and never less than 40% of the blow. *Elements* is 1, less 0.12 for each of the build's elements that resists the blow, plus 0.12 for each that fears it, less 0.08 with Old roots, kept between 0.7 and 1.35. A ward takes what is left before health does.

**Mana cost**: `cost × (1 + 0.10 with Lightning + 0.20 if strained + 0.15 if it clashes)`, rounded. A signature spell only pays Lightning's part.
**Cooldown**: `cooldown × (1 + 0.10 with Nature − 0.10 with Wind)`.
**Recharge**: `(2.5 s − 0.4 s for each accurate cast in a row, up to three) × (1 − 0.08 with Lightning + 0.06 with Frost − 0.08 with Jet stream)`.

What attacks count as: the golem's are stone, the dragon's fire, the titan's frost, the roc's wind (its beam and bolts are lightning), the tree's nature and the kraken's water.

### Stacking

- The same boon again only makes it last until the later end. A bigger ward takes the place of a smaller one. They never add up.
- One Bark skin, one Doom mark, one Life tether and one Parry at a time for each wizard, and one Doom mark on the boss for the whole team. Two lanterns, two mines and two ancestors at most. A blow is only ever halved once: a Night procession takes it before an ancestor does, and a blow of less than 4 uses up neither.
- Two Hearts of the forest, or two Life tethers, do not heal the same friend twice as fast.
- What a Doom mark gives back doesn't count towards a Doom mark. Attunement effects don't count towards a chain.
- An ultimate can't be cast in the first 15 seconds of a fight.

## Which elements suit whom

*From the code.* ▲ favoured, ▼ strained. The spells named are the character's own that this set changes. **Bold** is a constellation.

| Elements | Helps | Costs | Arlo | Sable | Linden | Wick | Mora |
|---|---|---|---|---|---|---|---|
| Fire + Stone + Wind | Fanned flames | Stone + Wind | ▲▲▼ Rune volley, Runestorm | Doom mark | ▲▼ Stag spirit, Heart of the forest | ▲ Lantern turret, Clockwork mine, Great lighthouse | ▲ Night procession |
| Fire + Stone + Frost | Rampart | Fire + Frost | ▲▼ Runestorm | ▲ Still hour, Doom mark | ▲▼ Stag spirit, Bark skin | ▲ Lantern turret, Clockwork mine | ▲▲ Grave whisper, Night procession |
| Fire + Stone + Lightning | Last spark | Stone + Lightning | ▲▼ Blade dash, Runestorm | Doom mark, Eclipse | ▲▼ Stag spirit | ▲▲ Lantern turret, Blinding flare, Clockwork mine | ▲▼ Night procession |
| Fire + Stone + Water | **The Forge** | Fire + Water | ▲▼ Runestorm | ▲ Doom mark, Rewind | ▲▼ Stag spirit, Life tether | ▲▼ Lantern turret, Clockwork mine | ▲ Call ancestor, Night procession |
| Fire + Stone + Nature | Old roots | – | ▲▼ Parry, Runestorm | ▼ Doom mark | ▲▲▼ Stag spirit | ▲ Lantern turret, Clockwork mine | ▲ Bone wall, Night procession |
| Fire + Wind + Frost | Fanned flames | Fire + Frost | ▲▲ Rune volley, Runestorm | ▲ Still hour, Doom mark | ▼ Bark skin, Heart of the forest | ▲ Lantern turret, Great lighthouse | ▲ Grave whisper, Night procession |
| Fire + Wind + Lightning | Fanned flames, Jet stream, Last spark, **The Tempest** | – | ▲▲ Blade dash, Rune volley, Runestorm | Doom mark, Eclipse | ▼ Heart of the forest | ▲▲ Lantern turret, Blinding flare, Great lighthouse | ▼ Night procession |
| Fire + Wind + Water | Fanned flames | Fire + Water | ▲▲ Rune volley, Runestorm | ▲ Doom mark, Rewind | ▼ Life tether, Heart of the forest | ▲▼ Lantern turret, Great lighthouse | Call ancestor, Night procession |
| Fire + Wind + Nature | Fanned flames | – | ▲▲ Rune volley, Parry, Runestorm | ▼ Doom mark | ▲▼ Heart of the forest | ▲ Lantern turret, Great lighthouse | Bone wall, Night procession |
| Fire + Frost + Lightning | Last spark | Fire + Frost | ▲ Blade dash, Runestorm | ▲ Still hour, Doom mark, Eclipse | ▼ Bark skin | ▲▲ Lantern turret, Blinding flare | ▲▼ Grave whisper, Night procession |
| Fire + Frost + Water | Deep cold | Fire + Water, Fire + Frost | ▲ Runestorm | ▲▲ Still hour, Doom mark, Rewind | ▼ Bark skin, Life tether | ▲▼ Lantern turret | ▲ Call ancestor, Grave whisper, Night procession |
| Fire + Frost + Nature | **The Four Seasons** | Fire + Frost, Frost + Nature | ▲ Parry, Runestorm | ▲▼ Still hour, Doom mark | ▲▼ Bark skin | ▲ Lantern turret | ▲ Bone wall, Grave whisper, Night procession |
| Fire + Lightning + Water | Conductor, Last spark | Fire + Water | ▲ Blade dash, Runestorm | ▲ Doom mark, Rewind, Eclipse | ▼ Life tether | ▲▲▼ Lantern turret, Blinding flare | ▼ Call ancestor, Night procession |
| Fire + Lightning + Nature | Last spark | – | ▲ Blade dash, Parry, Runestorm | ▼ Doom mark, Eclipse | ▲▼ | ▲▲ Lantern turret, Blinding flare | ▼ Bone wall, Night procession |
| Fire + Water + Nature | Spring tide | Fire + Water | ▲ Parry, Runestorm | ▲▼ Doom mark, Rewind | ▲▼ Life tether | ▲▼ Lantern turret | Call ancestor, Bone wall, Night procession |
| Stone + Wind + Frost | Rampart, **The High Peak** | Stone + Wind | ▲▼ Rune volley | ▲ Still hour | ▲ Stag spirit, Bark skin, Heart of the forest | Clockwork mine, Great lighthouse | ▲▲ Grave whisper |
| Stone + Wind + Lightning | Jet stream | Stone + Wind, Stone + Lightning | ▲▼ Blade dash, Rune volley | Eclipse | ▲ Stag spirit, Heart of the forest | ▲ Blinding flare, Clockwork mine, Great lighthouse | ▲▼ |
| Stone + Wind + Water | – | Stone + Wind | ▲▼ Rune volley | ▲ Rewind | ▲ Stag spirit, Life tether, Heart of the forest | ▼ Clockwork mine, Great lighthouse | ▲ Call ancestor |
| Stone + Wind + Nature | Old roots | Stone + Wind | ▲▼ Rune volley, Parry | ▼ | ▲▲ Stag spirit, Heart of the forest | Clockwork mine, Great lighthouse | ▲ Bone wall |
| Stone + Frost + Lightning | Rampart | Stone + Lightning | ▼ Blade dash | ▲ Still hour, Eclipse | ▲ Stag spirit, Bark skin | ▲ Blinding flare, Clockwork mine | ▲▲▼ Grave whisper |
| Stone + Frost + Water | Deep cold, Rampart | – | ▼ | ▲▲ Still hour, Rewind | ▲ Stag spirit, Bark skin, Life tether | ▼ Clockwork mine | ▲▲ Call ancestor, Grave whisper |
| Stone + Frost + Nature | Old roots, Rampart | Frost + Nature | ▼ Parry | ▲▼ Still hour | ▲▲ Stag spirit, Bark skin | Clockwork mine | ▲▲ Bone wall, Grave whisper |
| Stone + Lightning + Water | Conductor | Stone + Lightning | ▼ Blade dash | ▲ Rewind, Eclipse | ▲ Stag spirit, Life tether | ▲▼ Blinding flare, Clockwork mine | ▲▼ Call ancestor |
| Stone + Lightning + Nature | Old roots, **The Standing Stones** | Stone + Lightning | ▼ Blade dash, Parry | ▼ Eclipse | ▲▲ Stag spirit | ▲ Blinding flare, Clockwork mine | ▲▼ Bone wall |
| Stone + Water + Nature | Old roots, Spring tide | – | ▼ Parry | ▲▼ Rewind | ▲▲ Stag spirit, Life tether | ▼ Clockwork mine | ▲ Call ancestor, Bone wall |
| Wind + Frost + Lightning | Jet stream | – | ▲ Blade dash, Rune volley | ▲ Still hour, Eclipse | Bark skin, Heart of the forest | ▲ Blinding flare, Great lighthouse | ▲▼ Grave whisper |
| Wind + Frost + Water | Deep cold | – | ▲ Rune volley | ▲▲ Still hour, Rewind | Bark skin, Life tether, Heart of the forest | ▼ Great lighthouse | ▲ Call ancestor, Grave whisper |
| Wind + Frost + Nature | – | Frost + Nature | ▲ Rune volley, Parry | ▲▼ Still hour | ▲ Bark skin, Heart of the forest | Great lighthouse | ▲ Bone wall, Grave whisper |
| Wind + Lightning + Water | Conductor, Jet stream | – | ▲ Blade dash, Rune volley | ▲ Rewind, Eclipse | Life tether, Heart of the forest | ▲▼ Blinding flare, Great lighthouse | ▼ Call ancestor |
| Wind + Lightning + Nature | Jet stream | – | ▲ Blade dash, Rune volley, Parry | ▼ Eclipse | ▲ Heart of the forest | ▲ Blinding flare, Great lighthouse | ▼ Bone wall |
| Wind + Water + Nature | Spring tide, **The Spring Rain** | – | ▲ Rune volley, Parry | ▲▼ Rewind | ▲ Life tether, Heart of the forest | ▼ Great lighthouse | Call ancestor, Bone wall |
| Frost + Lightning + Water | Deep cold, Conductor, **The Polar Storm** | – | Blade dash | ▲▲ Still hour, Rewind, Eclipse | Bark skin, Life tether | ▲▼ Blinding flare | ▲▼ Call ancestor, Grave whisper |
| Frost + Lightning + Nature | – | Frost + Nature | Blade dash, Parry | ▲▼ Still hour, Eclipse | ▲ Bark skin | ▲ Blinding flare | ▲▼ Bone wall, Grave whisper |
| Frost + Water + Nature | Deep cold, Spring tide | Frost + Nature | Parry | ▲▲▼ Still hour, Rewind | ▲ Bark skin, Life tether | ▼ | ▲ Call ancestor, Bone wall, Grave whisper |
| Lightning + Water + Nature | Conductor, Spring tide | – | Blade dash, Parry | ▲▼ Rewind, Eclipse | ▲ Life tether | ▲▼ Blinding flare | ▼ Call ancestor, Bone wall |

No set of three is forbidden. The drawbacks are a clash, a strained element, and the blows two of your elements both fear.

## Balance

### How it was measured

`npm run balance` plays complete fights with the real rules. A simulated player walks, dodges some of the blows they see coming, picks the spell that is worth most at that moment, and lets it go when it reaches. In between it attacks with its weapon, and Linden steps in to do so. There are four of them:

| Player | Accuracy | One cast every | Dodges |
|---|---|---|---|
| New | 70% | 5.5 s | 35% |
| Middling | 80% | 4.5 s | 60% |
| Quick (draws, and is limited by the recharge) | 88% | 2.7 s | 75% |
| Merging (always merges two spells) | 80% | 4.5 s | 60% |

Three numbers are compared: the share of fights **won**, the **time** a win takes, and the **margin**, which runs from −1 to 1. After a win it is the share of health left, and after a loss the share of health the boss had left, below zero.

The last run played all 175 builds against all six bosses, four times for each of the four players: 16,800 fights, and 3,360 more without a character to compare with.

### Results

Each cell is the share of fights won, and the time of a win.

| | New | Middling | Quick | Merging | All, won |
|---|---|---|---|---|---|
| Arlo | 52%, 103 s | 95%, 68 s | 100%, 47 s | 86%, 90 s | 83% |
| Sable | 55%, 114 s | 99%, 79 s | 100%, 49 s | 86%, 114 s | 85% |
| Linden | 52%, 151 s | 98%, 101 s | 100%, 64 s | 87%, 136 s | 84% |
| Wick | 51%, 116 s | 98%, 73 s | 100%, 46 s | 90%, 92 s | 85% |
| Mora | 47%, 134 s | 100%, 83 s | 100%, 56 s | 91%, 112 s | 85% |
| *Without a character* | 1%, 141 s | 69%, 103 s | 99%, 45 s | 49%, 103 s | 54% |

The goal was that no character is more than 15% from the average. They are within 1.1% of it. Of the 175 builds the weakest wins 69% of its fights and the strongest 98%, over all four players. None is hopeless and none always wins.

| Boss | Arlo | Sable | Linden | Wick | Mora |
|---|---|---|---|---|---|
| Stone golem | 72% | 83% | 89% | 72% | 86% |
| Fire dragon | 80% | 82% | 73% | 89% | 84% |
| Frost titan | 89% | 89% | 95% | 90% | 94% |
| Storm roc | 92% | 92% | 88% | 91% | 85% |
| Ancient tree | 88% | 88% | 69% | 90% | 77% |
| Tide kraken | 78% | 77% | 91% | 77% | 81% |

| Element | Won | Time of a win | Health left |
|---|---|---|---|
| Nature | 89% | 96 s | 73% |
| Stone | 86% | 90 s | 64% |
| Frost | 85% | 93 s | 64% |
| Fire | 84% | 79 s | 60% |
| Water | 83% | 94 s | 65% |
| Lightning | 82% | 83 s | 61% |
| Wind | 81% | 91 s | 61% |

What the elements are good for shows in the times. Fire and Lightning builds end fights soonest, with less health left. Nature and Water builds take longest, and Nature builds keep the most.

**What the weapons changed.** This was measured when the weapons came, before there was Mora. Each cell is the share of fights won and the time of a win, before the weapons and with them. Bosses have 30% more health against wizards with a weapon, so these are not simply easier fights.

| | New | Middling | Quick | Merging | Damage done by the weapon |
|---|---|---|---|---|---|
| Arlo | 30%, 121 s → 52%, 103 s | 91%, 89 s → 94%, 68 s | 100%, 54 s → 100%, 47 s | 80%, 106 s → 85%, 90 s | 34% |
| Sable | 29%, 113 s → 53%, 115 s | 90%, 89 s → 98%, 79 s | 100%, 50 s → 100%, 49 s | 69%, 116 s → 85%, 114 s | 24% |
| Linden | 37%, 168 s → 50%, 152 s | 96%, 115 s → 98%, 101 s | 99%, 64 s → 99%, 63 s | 77%, 145 s → 87%, 136 s | 24% |
| Wick | 28%, 128 s → 50%, 117 s | 94%, 88 s → 97%, 74 s | 100%, 49 s → 100%, 46 s | 82%, 108 s → 89%, 92 s | 31% |

New players gain most, because they wait longest between casts and now have something to do meanwhile. Middling players win a little more often and 10 to 21 seconds sooner. A wizard who only merges has fewer empty seconds too. For quick players nothing much changes.

**Teams.** All 120 parties of two to four characters, with elements drawn by lot, 12 fights each for new and for middling players. Each cell is the share won, the time of a win and the health left:

| | New players | Middling players |
|---|---|---|
| Two | 89%, 126 s, 39% left | 100%, 77 s, 64% left |
| *Two without characters* | 23%, 215 s, 38% left | 89%, 112 s, 43% left |
| Three | 97%, 119 s, 48% left | 100%, 74 s, 71% left |
| *Three without characters* | 51%, 200 s, 38% left | 93%, 105 s, 47% left |
| Four | 99%, 113 s, 55% left | 100%, 72 s, 76% left |
| *Four without characters* | 68%, 198 s, 42% left | 98%, 104 s, 50% left |
| Teams with Arlo | 97%, 113 s, 46% left | 100%, 71 s, 69% left |
| Teams with Sable | 98%, 109 s, 51% left | 100%, 70 s, 73% left |
| Teams with Linden | 99%, 121 s, 63% left | 100%, 76 s, 86% left |
| Teams with Wick | 98%, 113 s, 49% left | 100%, 71 s, 72% left |
| Teams with Mora | 98%, 120 s, 50% left | 100%, 74 s, 73% left |
| Four Lindens | 100%, 146 s, 81% left | 100%, 89 s, 94% left |

**Single spells.** The same fights with one spell cast whenever it is ready, against never. If repeating one spell were the best thing to do, it would stand out here. A spell's margin is what it gains or loses against the other things the wizard could have cast.

| Character’s spell | Margin | Won: never cast → always cast |
|---|---|---|
| Call ancestor | +0.31 | 95% → 100% |
| Blade dash | +0.16 | 94% → 98% |
| Life tether | +0.14 | 97% → 98% |
| Heart of the forest | +0.14 | 95% → 97% |
| Clockwork mine | +0.12 | 99% → 100% |
| Bone wall | +0.12 | 100% → 100% |
| Lantern turret | +0.12 | 99% → 100% |
| Still hour | +0.12 | 99% → 100% |
| Parry | +0.10 | 96% → 93% |
| Bark skin | +0.07 | 96% → 98% |
| Eclipse | +0.06 | 100% → 98% |
| Runestorm | +0.05 | 91% → 95% |
| Blinding flare | +0.04 | 97% → 98% |
| Rewind | +0.04 | 98% → 97% |
| Night procession | +0.04 | 100% → 100% |
| Grave whisper | +0.03 | 100% → 100% |
| Great lighthouse | 0.00 | 100% → 99% |
| Stag spirit | 0.00 | 97% → 98% |
| Doom mark | −0.06 | 100% → 99% |
| Rune volley | −0.09 | 98% → 95% |

Of the 21 spells of the elements, 17 lose from this, down to −0.69 for Ice lance. Only Bubble (+0.16), Healing bloom (+0.08) and Shield (+0.07) gain, and Snowman (+0.02) makes hardly any difference. They all protect or heal, and since the weapon goes on doing damage, a wizard who mostly protects can still win, 18 to 36 seconds later. Call ancestor gains most of all: Mora is meant to have someone beside her nearly all the time, and is weak without. Most of the characters’ own spells gain, which is what makes the characters different, but on their cooldowns they can’t be repeated for long.

### What was changed

| Found | Changed |
|---|---|
| The first weapons did up to 48% of all damage, which is too much for something that needs no casting. | Every weapon weaker and a little slower, until spells did two thirds or more: a bolt 1.2, an orb 1.6, a swing 2.4 and a flame 1.2 damage. |
| Even so, fights with weapons were shorter and safer than before. | A boss has 30% more health for each wizard with a weapon, as a share of the team. A wizard from an old page, without one, still meets the old health. |
| With the extra health the Ancient tree's saplings healed it 30% faster too. Linden won only 60% of fights against it, and 11% as a new player. | The saplings heal as before, and Linden's ground slam crushes those within 5 steps. Now it is 68% and 22%. |
| With one element for all its attacks, a weapon is worth little against a boss that resists it. | Every attack takes the next of the three elements in turn. |
| Linden won 81% of a new player's fights, and the others 13% to 48%. They ended a middling player's fights with 96% health left. | Health 120 → 110. Overgrowth's ward 20 → 15. Life tether 18 → 14 damage, and heals its caster 11 → 4. Heart of the forest heals 28 → 21. Stag spirit's cooldown 8 → 10 s. |
| Several Lindens healed the same friend at once. Four of them won 92% of a new team's fights with 85% health left. | Two of the same healing spell no longer add up. |
| Wick won 13% of a new player's fights. Spare parts did nothing at a chanting pace, where mana hardly ever runs out. | A used-up device also gives a ward of 7. Lantern 20 → 22 damage, Mine 17 → 19, Flare 8 → 10, and a blinded boss hurts 35% less, not 30%. |
| Sable won 21% of a new player's fights. A Doom mark was worth less than a Fireball unless a whole team hit the boss. | Health 85 → 95, strength 105% → 110%. Doom mark gives back 40%, not a third, and at least 10. Rewind heals 25 → 30. Eclipse 35 → 40 damage. Stone, not Lightning, is suggested as their third element. |
| Arlo's Blade dash was seldom worth a cast, and Runestorm did a third of all their damage. | Blade dash 13 → 15 damage, Rune volley 18 → 20, Runestorm 48 → 40. |
| Nature was the best element and Wind and Water the worst. | Nature: healing 0.35 → 0.2 a second, spells 3% weaker, and heals 3, not 4, on a helping spell. Wind: speed 8% → 10%, cooldowns 10% shorter, spells 3% weaker, not 5%. Water: 6 more health, spells 4% weaker, not 6%. Spring tide's healing 30% → 20%. |
| Mora, who came later, had to fit in beside the other four. | An ancestor strikes for 2.9, not 2.7. A blow of less than 4 no longer sends one to rest, which was a poor trade that the player had no say in. |

### Limits and exploits

`tests/build-chaos.test.ts` puts all 175 builds in teams of four and lets them cast at random, without recharge or cooldowns, about 27,600 times. No number leaves its limits, effects never pile up, and all of them end. The hardest single blow was 126, a great, merged spell with every bonus on a weak boss. That is less than half of the weakest boss’s 260 health, or 338 against a wizard with a weapon.

Tests also hold these down: bonuses stop at 50%; the same effect twice counts once; a Doom mark never feeds itself; a refused, fizzled or misfired cast costs no mana and no cooldown, and uses up no bonus; the server refuses spells from outside a build, early casts and casts without mana, whatever the browser says.

## Speed

The target was 3 to 4 ms for the work of casting: from the end of the input to the end of the game's rules. It was a target to check, not a promise. These are measurements from one home computer (8 processor threads, Windows 11), so another computer will give other numbers.

### What is counted

| Counted | Not counted, and about how long it takes |
|---|---|
| Reading the rune, or judging the words of the chant | Turning sound into words. This happens in a separate worker while you speak, and finishes just after you let go of E. |
| Checking mana, cooldown and recharge, and rolling the odds | The recharge, 1.3 to 2.5 s before elements change it, which is a rule of the game |
| Paying for the cast and holding the spell ready | Animations |
| Bonuses, elements, twists, wards, statuses, hits and what the weapon does, when it is let go | Flight and build-up, from nothing to about 1.7 s (see the spell tables) |
| One full step of the fight | Drawing the frame, the network, and the match server's answer |

### The rules alone

`npm run bench`, Node 24, milliseconds. 95% means that 95 of 100 were at least this fast.

| | Average | Middle | 95% | 99% | Slowest |
|---|---|---|---|---|---|
| Read a drawn rune | 0.100 | 0.096 | 0.146 | 0.231 | 0.785 |
| Read a spoken chant | 0.027 | 0.025 | 0.032 | 0.054 | 0.263 |
| Check the cast, roll its odds, pay for it | 0.001 | 0.001 | 0.002 | 0.003 | 0.723 |
| Let it go: bonuses, elements, hits and one step | 0.004 | 0.003 | 0.008 | 0.019 | 0.944 |
| **All of it, from a drawn rune to its effect** | **0.108** | **0.105** | **0.154** | **0.240** | **0.722** |
| **All of it, from the words of a chant to its effect** | **0.034** | **0.031** | **0.043** | **0.067** | **0.623** |
| Heavy battle: one step, nobody casting | 0.036 | 0.031 | 0.063 | 0.106 | 0.448 |
| Heavy battle: four wizards each cast and let go two spells at once | 0.067 | 0.060 | 0.103 | 0.203 | 0.626 |

### The rules in Chrome

`npx playwright test casting --project=look`. Chrome's clock only counts in steps of 0.1 ms. The slower computer is Chrome's own setting that slows the processor down four times.

| | This computer: middle, 95%, slowest | Four times slower: middle, 95%, slowest |
|---|---|---|
| From a drawn rune to its effect | 0.1, 0.3, 0.6 | 0.5, 1.4, 7.9 |
| From the words of a chant to its effect | 0.0, 0.1, 0.5 | 0.1, 0.3, 4.8 |
| Heavy battle: four wizards each cast and let go two spells at once | 0.1, 0.2, 0.7 | 0.4, 1.3, 8.5 |

### A cast in the real game

The same test then casts 96 spells in the finished game with the mouse. This also counts the sounds and the writing on the screen, which the rules alone don't have.

| | This computer: middle, 95%, slowest | Four times slower: middle, 95%, slowest |
|---|---|---|
| Letting go of the button: reading the rune and checking the cast | 0.3, 0.8, 4.0 | 1.1, 7.4, 8.4 |
| The frame that casts it, without drawing | 1.1, 2.6, 4.7 | 3.6, 10.0, 15.8 |
| The frame that casts it, with drawing | 4.7, 8.0, 8.8 | 15.6, 37.2, 48.7 |
| Any other frame, with drawing | 4.4, 8.3, 22.1 | 14.8, 38.1, 97.4 |

### With the weapons

The tables above are from before the weapons. When these were measured the computer ran at about half its usual speed, so the version before and the version with weapons were run in turns, and only the difference between them counts. Milliseconds, middle and 95%.

| The rules alone, in Node | Before | With weapons |
|---|---|---|
| From a drawn rune to its effect | 0.23, 0.38 | 0.25, 0.40 |
| From the words of a chant to its effect | 0.07, 0.11 | 0.08, 0.13 |
| Letting go a spell, with a full weapon that joins in | 0.007, 0.018 | 0.011, 0.030 |
| One attack with a weapon, and one step | – | 0.005, 0.010 |
| Heavy battle: four wizards each cast and let go two spells at once, all weapons busy | 0.14, 0.25 | 0.19, 0.27 |

| The real game in Chrome | Before | With weapons |
|---|---|---|
| Letting go of the button: reading the rune and checking the cast | 0.6, 2.4 | 0.8, 4.8 |
| The frame that casts it, without drawing | 1.6, 2.9 | 1.9, 5.2 |
| The frame that casts it, with drawing | 6.8, 16.3 | 7.0, 17.6 |
| Drawing one frame of a battle with eight lasting spells | 51, 83 | 17, 34 |

Frame rate in a visible Chrome window, measured later with the computer at its usual speed, while the wizard keeps attacking and a merged spell goes off every 4 seconds, and then every 0.7 seconds with half more power and size. The screen can show 60 pictures a second.

| Pictures a second: average, slowest second | Every 4 seconds | Every 0.7 seconds |
|---|---|---|
| Arlo | 60, 59 | 60, 60 |
| Sable | 60, 60 | 60, 60 |
| Linden | 60, 58 | 60, 60 |
| Wick | 60, 59 | 60, 60 |

Linden's first run had one pause of 0.7 seconds, which did not come back in five more. Chrome itself stops the picture for up to half a second about 15 seconds after it starts, so the test waits for that first.

### Verdict

- **The rules meet the target with room to spare**, also with four wizards casting at once. The slowest of all in Node was under 1 ms. On the slowed-down processor 95% took under 1.5 ms, but single casts reached 8.5 ms.
- **The whole cast in the real game**, with sounds and writing, usually takes about 1.4 ms on this computer (0.3 + 1.1). The two 95% figures add up to 3.4 ms. A few casts took longer than 4 ms.
- **On a computer four times slower** the whole cast usually takes about 5 ms, so the target is not met there once sounds and writing are counted.

### What was done for speed

| Done | Why |
|---|---|
| A build is worked out once and kept. A wizard only carries its number. | Bonuses are looked up, not worked out for each cast. |
| Boons and cooldowns hold the moment they end | Nothing has to be counted down each frame. |
| Only the 13 spells of the build are compared | Less to read, and fewer mix-ups. |
| The rune reader reuses its working memory | It makes no garbage for the browser to clear up in the middle of a fight. |
| Drawing a rune no longer asks the page how big it is | It forced the browser to lay out the whole page there and then, 74 times in one rune. |
| The list of spells is only made again when it changes | It was rebuilt at every cast. |
| See-through effects are drawn in one pass, not two | Both passes gave the same picture, and each made Three.js work out the surface again. A battle full of spells now takes a third of the time to draw. |
| The kinds of surface that spells and attacks have are made ready before the fight, and kept | Three.js threw them away with the last spell that used them. Six seconds of Arlo's attacks made the graphics card prepare them again 21 times, and one such pause was measured at 246 ms. Now it is none, for every spell and weapon, and a test keeps it so. |
| Shadows are hidden, not switched off, when the game lowers the graphics quality by itself | Switching them off made Three.js prepare every surface again, which froze the picture for 1.5 seconds in the middle of a fight. The picture is the same to the pixel, and it costs 0.2 ms a frame. |

The rune and the list of spells were found by measuring the real game. They brought the frame that casts, without drawing, from 2.9 to 1.1 ms (middle), from 6.2 to 2.6 ms (95%) and from 13.2 to 4.7 ms (slowest). Not all of that is saved: the browser still lays out the page later in the same frame. Counting that, a casting frame went from about 10.0 to 9.4 ms, which is within what differs from one run to the next.

## Tests

| What | How | Result |
|---|---|---|
| Rules, builds, stacking, limits, edge cases | `npm test` | 1057 passed, 1 skipped |
| The game in a browser: choosing, casting by voice and rune, all bosses, teams of up to four | `npm run e2e -- --workers=2` | All 106 pass. In the last full run, three at a time, 104 did. The other two tests depended on how fast the computer was; they were corrected and then passed eight times in a row. |
| All 175 builds casting at random, about 27,600 casts | `tests/build-chaos.test.ts` | No limit broken, nothing endless |
| Every character chant, spoken by two voices at three levels of noise | `tests/e2e/voice-characters.spec.ts` | All passed, one of them on a second run (18 ms over the one second allowed) |
| 16,800 solo fights, 120 kinds of team, each of the 41 spells | `npm run balance` | See Balance |
| Speed | `npm run bench` and the Chrome test above | See Speed |

## Known limits

- **Simulated players aren't people.** They choose by simple rules, never learn a boss and don't plan combinations. The numbers show large differences between builds well, and small ones badly. Real fights should decide further changes.
- **Characters make fights easier** than the wizard without one, most of all for new players: about half of their fights won instead of 1 of 100. With a weapon that is because there is something to do between casts. A quick player's fastest builds win in about 31 seconds.
- **Linden is the slowest**, and finds the Ancient tree hardest (69% of fights won, and 22% as a new player), since it goes on healing. Several Lindens together are the safest team.
- **Wind and Lightning builds win a little less** (81% and 82%) than Nature and Stone builds (89% and 86%).
- **The first frame of a released spell draws more**, because its shapes are made then, so a slow computer can miss a frame there.
- **Speed was measured on one computer**, with the slower one imitated by Chrome. No phone was measured.
- **The spoken chants were tested with computer voices**, not with people.
- **On a phone** the Cast button lets go a held spell first. To attack with a spell held, keep it down.
- **Playing with friends needs the new match server.** An old copy of the game that is still open in a tab keeps playing as the wizard without a character.
