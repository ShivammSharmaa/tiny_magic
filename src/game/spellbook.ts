import type { CastId, ElementId } from '../spells';

export type SpellKindOfUse = 'attack' | 'defence' | 'area' | 'control' | 'mobility' | 'support' | 'ultimate';
/** What a spell is for and what it costs. Every spell reaches the staff at once, or after a second if it was great. */
export interface Spec {
  kind: SpellKindOfUse; text: string;
  /** Mana, and seconds before it can be cast again. */
  cost: number; cooldown: number;
  range: string;
  /** Damage of one plain cast that lands in full, on a boss that is neither weak to it nor resists it. */
  damage?: number;
  /** What it leaves on the boss or the wizard. */
  status?: string;
  /** The one element that changes how a character's own spell works. */
  twist?: { element: ElementId; text: string };
}

export const SPECS: Record<CastId, Spec> = {
  fire: { kind: 'attack', cost: 16, cooldown: 3, range: '14 steps, 2.5 around', damage: 18, status: 'Burning', text: 'Explodes on impact, then burns.' },
  wisps: { kind: 'attack', cost: 16, cooldown: 5, range: 'Finds the boss', damage: 17, status: 'Burning', text: 'Three sparks that find the boss by themselves and set it alight.' },
  phoenix: { kind: 'defence', cost: 30, cooldown: 24, range: 'Yourself', status: 'Gets up again once', text: 'For 15 seconds, if you would fall, you get back up in a burst of fire.' },
  stone: { kind: 'defence', cost: 14, cooldown: 6, range: 'In front of you', status: 'Blocking', text: 'Blocks what comes from the front for 5 seconds.' },
  boulder: { kind: 'attack', cost: 20, cooldown: 6, range: '17 steps', damage: 15, status: 'Cracked, pushed', text: 'Rolls ahead, breaks rocks in its way and shoves the boss. It cracks the golem’s stoneskin.' },
  quake: { kind: 'area', cost: 20, cooldown: 6, range: '6.5 around you', damage: 16, status: 'Attack broken off', text: 'Shakes the ground all around you. It trips a boss that is about to slam, charge or send up roots.' },
  wind: { kind: 'control', cost: 14, cooldown: 3, range: '8 steps, wide', damage: 13, status: 'Pushed', text: 'Pushes the boss back, turns rocks around and stops a breath while it builds.' },
  tailwind: { kind: 'mobility', cost: 16, cooldown: 12, range: 'You and friends within 6', status: '40% faster', text: 'You and friends beside you run faster and dodge twice as often for 8 seconds.' },
  windblade: { kind: 'attack', cost: 17, cooldown: 5, range: '12 steps and back', damage: 16, text: 'A blade that flies out and comes back, cutting both ways.' },
  frost: { kind: 'control', cost: 16, cooldown: 4, range: '9 steps, narrow', damage: 13, status: 'Slowed for 4 seconds', text: 'Slows the boss for 4 seconds and stops a charge or a breach.' },
  icelance: { kind: 'attack', cost: 17, cooldown: 4, range: '20 steps', damage: 10, status: 'Shatters a slow', text: 'A fast spear of ice. If the boss is slowed, it shatters for nearly double damage.' },
  snowman: { kind: 'support', cost: 22, cooldown: 14, range: 'Beside you', status: 'Draws attacks', text: 'The boss attacks the snowman instead of you, until it bursts.' },
  storm: { kind: 'attack', cost: 16, cooldown: 3, range: '14 steps, a line', damage: 13, status: 'Attack broken off', text: 'Hits at once and stops an attack being prepared.' },
  orb: { kind: 'area', cost: 18, cooldown: 7, range: '5 around the ball', damage: 21, text: 'A slow ball of lightning that keeps zapping a boss near it.' },
  overcharge: { kind: 'support', cost: 20, cooldown: 11, range: 'You and friends within 6', status: 'Next spell 75% stronger', text: 'The next spell from you, and from friends beside you, hits 75% harder.' },
  water: { kind: 'control', cost: 16, cooldown: 4, range: '14 steps, wide', damage: 13, status: 'Soaked, pushed', text: 'A wide wave rolls forward, hurts, soaks and pushes the boss, and washes away rocks and fireballs. A soaked boss takes more from Lightning and Frost, and fire cannot burn it.' },
  bubble: { kind: 'defence', cost: 18, cooldown: 12, range: 'Yourself', status: 'Takes one hit', text: 'Takes one hit for you, from any side.' },
  jet: { kind: 'attack', cost: 18, cooldown: 6, range: '10 steps, a line', damage: 15, status: 'Soaked, pushed', text: 'A stream of water for 2 seconds. Keep it aimed to soak the boss and push it back.' },
  nature: { kind: 'control', cost: 17, cooldown: 5, range: '14 steps, 2.5 around', damage: 13, status: 'Rooted for 3 seconds', text: 'Vines burst up and hold the boss to the spot for 3 seconds. They stop a charge or a breach.' },
  bloom: { kind: 'support', cost: 22, cooldown: 13, range: '3.5 around you', status: 'Heals 15', text: 'A flower that heals everyone standing near it for 6 seconds.' },
  sprout: { kind: 'attack', cost: 18, cooldown: 13, range: 'Finds the boss', damage: 21, text: 'A little plant that throws acorns at the boss. Cast any Water spell to grow it into a tree.' },

  dash: {
    kind: 'mobility', cost: 20, cooldown: 7, range: '6.5 steps', damage: 15, status: 'Untouchable on the way', text: 'You rush the way you face, straight through the boss, and cut it on the way. Nothing can touch you.',
    twist: { element: 'storm', text: 'It breaks off the boss’s attack.' },
  },
  volley: {
    kind: 'attack', cost: 20, cooldown: 5, range: '14 steps, a fan', damage: 20, text: 'Five blades of light fan out. Up close they all hit, and from afar only one or two.',
    twist: { element: 'wind', text: 'The blades turn and come back, for half as much again.' },
  },
  parry: {
    kind: 'defence', cost: 14, cooldown: 8, range: 'Yourself', damage: 15, status: 'Turns one blow back', text: 'For 1.3 seconds the next blow goes back at the boss instead, and you have recharged at once.',
    twist: { element: 'nature', text: 'Turning a blow aside also heals you for 10.' },
  },
  runestorm: {
    kind: 'ultimate', cost: 60, cooldown: 45, range: '7 around you', damage: 40, status: 'Untouchable for 2.4 seconds', text: 'You vanish into a storm of runes that cuts at a boss close by. Nothing can touch you while it lasts.',
    twist: { element: 'fire', text: 'It ends in an explosion.' },
  },
  stillness: {
    kind: 'area', cost: 22, cooldown: 12, range: '14 steps, 4.5 around', status: 'Slowed. You recharge faster', text: 'Time almost stops in a circle for 6 seconds. The boss is slowed, its shots crawl, and wizards inside recharge 40% faster.',
    twist: { element: 'frost', text: 'The boss freezes solid for a second as it closes around it.' },
  },
  doom: {
    kind: 'control', cost: 20, cooldown: 13, range: '14 steps', damage: 10, status: 'Marked for 6 seconds', text: 'Marks the boss. After 6 seconds, 40% of all the damage it took meanwhile strikes it again: at least 10, and at most 36.',
    twist: { element: 'fire', text: 'The mark bursts into flames that burn for 5 seconds.' },
  },
  rewind: {
    kind: 'mobility', cost: 24, cooldown: 15, range: 'Yourself', status: 'Heals up to 30', text: 'You are back where you stood 3 seconds ago, with up to 30 of the health you have lost since, and no chill.',
    twist: { element: 'water', text: 'It gives back 25 mana too.' },
  },
  eclipse: {
    kind: 'ultimate', cost: 60, cooldown: 48, range: '14 steps, 6 around', damage: 40, status: 'Held, then takes 20% more', text: 'The sky goes dark over the boss. It cannot act for 1.5 seconds, is worn down for 5, and takes 20% more damage from everyone.',
    twist: { element: 'storm', text: 'Three bolts of lightning strike in the dark.' },
  },
  stag: {
    kind: 'control', cost: 20, cooldown: 10, range: '18 steps, a line', damage: 14, status: 'Pushed, attack broken off', text: 'A great stag charges ahead. It breaks off whatever the boss is doing and shoves it back.',
    twist: { element: 'stone', text: 'Its antlers leave the boss open, so it takes 20% more damage for 4 seconds.' },
  },
  barkskin: {
    kind: 'defence', cost: 22, cooldown: 13, range: 'You and friends within 8', status: '30% less damage for 6 seconds', text: 'Bark grows over you and friends close by. You all take 30% less damage for 6 seconds.',
    twist: { element: 'frost', text: 'A boss that hits the bark is slowed for 3 seconds.' },
  },
  tether: {
    kind: 'support', cost: 20, cooldown: 9, range: '9 steps', damage: 14, status: 'Heals you 4 and a friend 9', text: 'A root links you to the boss for 4 seconds. It drains the boss, and heals you and the friend who needs it most.',
    twist: { element: 'water', text: 'It reaches 13 steps and lasts 6 seconds.' },
  },
  heartwood: {
    kind: 'ultimate', cost: 60, cooldown: 50, range: '6 around you', damage: 28, status: 'Heals 21, roots, gets friends up', text: 'A forest springs up for 7 seconds. It heals wizards inside, gets fallen friends back up, and roots and tears at the boss.',
    twist: { element: 'wind', text: 'The forest moves with you.' },
  },
  lantern: {
    kind: 'attack', cost: 24, cooldown: 8, range: '11 steps from it', damage: 22, text: 'A lantern that shoots at the boss by itself for 14 seconds. You can have two at once.',
    twist: { element: 'fire', text: 'Its shots set the boss alight.' },
  },
  flare: {
    kind: 'control', cost: 16, cooldown: 9, range: '16 steps', damage: 10, status: 'Blinded: deals 35% less for 5 seconds', text: 'A flash in the eyes. For 5 seconds the boss’s blows hurt 35% less.',
    twist: { element: 'storm', text: 'It stuns the boss for a second as well.' },
  },
  mine: {
    kind: 'area', cost: 20, cooldown: 6, range: '8 steps, 3 around', damage: 19, text: 'A ticking box that waits 15 seconds and goes off when the boss comes near. You can have two at once.',
    twist: { element: 'stone', text: 'The blast leaves the boss open, so it takes 20% more damage for 4 seconds.' },
  },
  lighthouse: {
    kind: 'ultimate', cost: 60, cooldown: 48, range: '12 steps from it', damage: 32, status: 'Lit: spells 10% stronger, faster recharge', text: 'A lighthouse stands for 10 seconds. Its beam sweeps across the boss, and wizards close to it cast harder and recharge faster.',
    twist: { element: 'wind', text: 'The beam turns half as fast again.' },
  },
  ancestor: {
    kind: 'attack', cost: 24, cooldown: 8, range: 'Finds the boss', damage: 23, text: 'An ancestor walks up to the boss and strikes it for 14 seconds. You can have two at once.',
    twist: { element: 'water', text: 'They stay for 20 seconds.' },
  },
  bonewall: {
    kind: 'defence', cost: 20, cooldown: 12, range: '3 steps ahead, 6 wide', status: 'Stops rocks and breath', text: 'A wall of bones for 6 seconds. It shelters everyone behind it from rocks and breath, and throws a bone back for each, up to three.',
    twist: { element: 'nature', text: 'Wizards behind it heal 2 a second.' },
  },
  whisper: {
    kind: 'control', cost: 20, cooldown: 14, range: '14 steps', damage: 10, status: 'Next attack broken off', text: 'A voice from long ago calls the boss’s name. Its next attack within 8 seconds breaks off by itself.',
    twist: { element: 'frost', text: 'The boss also stands frozen for a second as it breaks off.' },
  },
  procession: {
    kind: 'ultimate', cost: 60, cooldown: 48, range: '16 steps', damage: 38, status: 'Halves three blows on the team', text: 'Seven ancestors with lanterns walk through the boss, one after another. For 8 seconds they also take half of the next three blows on anyone in your team.',
    twist: { element: 'fire', text: 'Their lanterns set the boss alight.' },
  },
};
/** Fights begin with the ultimate this many seconds away, so it can't open one. */
export const ULTIMATE_WAIT = 15;
