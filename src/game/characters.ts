import type { CharacterId, ElementId } from '../spells';

export interface Character {
  id: CharacterId; name: string; title: string; role: string;
  /** Who they are, and how they fight. */
  story: string; style: string;
  strengths: string[]; weaknesses: string[];
  hp: number; /** 1 is normal. */ speed: number; /** Strength of every spell. */ power: number; mana: number; /** Mana returned each second. */ regen: number;
  passive: { name: string; text: string };
  favours: [ElementId, ElementId]; strained: ElementId;
  /** Three elements that suit them, for someone who has not chosen yet. */
  start: [ElementId, ElementId, ElementId];
  /** The colour of their cloth, for the menus. */
  color: string;
}

export const CHARACTERS: Record<CharacterId, Character> = {
  arlo: {
    id: 'arlo', name: 'Arlo', title: 'the Rune Runner', role: 'Skirmisher', color: '#e0742a',
    story: 'Carried letters between the islands until one of them turned out to be a spell. Has not stood still since.',
    style: 'Hang circles in the air with your grimoire, dodge late, then cast through all of them.',
    strengths: ['The fastest feet', 'Hits hardest right after a dodge', 'Turns the boss’s blows back at it'], weaknesses: ['The least health', 'Weak from far away', 'Cannot heal friends'],
    hp: 90, speed: 1.1, power: 1, mana: 100, regen: 6,
    passive: { name: 'Momentum', text: 'After a dodge, your next spell within 2.5 seconds hits 20% harder.' },
    favours: ['fire', 'wind'], strained: 'stone', start: ['fire', 'wind', 'storm'],
  },
  sable: {
    id: 'sable', name: 'Sable', title: 'the Veiled Oracle', role: 'Controller', color: '#3aa6a0',
    story: 'Keeps one eye on the present and the covered one on what comes next. Never in a hurry.',
    style: 'Keep your three orbs moving, hold your spells and let them grow, then let everything go at once.',
    strengths: ['Slows shots and bosses', 'Held spells grow stronger', 'Takes back a mistake'], weaknesses: ['Little health', 'Needs time to set up', 'Slow on their feet'],
    hp: 95, speed: 0.95, power: 1.1, mana: 120, regen: 6,
    passive: { name: 'Patience', text: 'A spell you hold grows 4% stronger each second, up to 20%.' },
    favours: ['frost', 'water'], strained: 'nature', start: ['frost', 'water', 'stone'],
  },
  linden: {
    id: 'linden', name: 'Linden', title: 'the Grove Warden', role: 'Guardian', color: '#6f9a3c',
    story: 'Raised by the oldest wood on the islands, and still wears a little of it.',
    style: 'Step in close with your staff, keep everyone on their feet and wear the boss down.',
    strengths: ['The most health', 'Heals and shields friends', 'Gets fallen friends up'], weaknesses: ['Weakest spells', 'Slow on their feet', 'Fights take longer'],
    hp: 110, speed: 0.93, power: 0.9, mana: 110, regen: 6,
    passive: { name: 'Overgrowth', text: 'Healing you don’t need becomes a ward that takes up to 15 damage.' },
    favours: ['nature', 'stone'], strained: 'fire', start: ['nature', 'stone', 'water'],
  },
  wick: {
    id: 'wick', name: 'Wick', title: 'the Lamplighter', role: 'Tinkerer', color: '#b07a35',
    story: 'Lights every lamp on the islands by hand, and has begun to build ones that light themselves.',
    style: 'Set up turrets and mines, and gather souls in your lanterns while they work.',
    strengths: ['Devices fight beside you', 'Mana to spare', 'Blunts the boss’s blows'], weaknesses: ['Devices stay where they are put', 'Slow to get going', 'Weak without a plan'],
    hp: 100, speed: 1, power: 0.95, mana: 100, regen: 7,
    passive: { name: 'Spare parts', text: 'Whenever a lantern or mine of yours is used up, you get back 8 mana and a ward that takes 7 damage.' },
    favours: ['storm', 'fire'], strained: 'water', start: ['storm', 'fire', 'stone'],
  },
  mora: {
    id: 'mora', name: 'Mora', title: 'the Bone Listener', role: 'Summoner', color: '#8a63a8',
    story: 'Keeps the lamps lit on the island where the old families rest. They like the company, and they like to help.',
    style: 'Call your ancestors, ring the bell to spur them on, and let one take the blow you can’t dodge.',
    strengths: ['Ancestors fight beside you', 'Softens blows', 'Spoils the boss’s plans'], weaknesses: ['Little health', 'Weak while nobody is with you', 'Slow to start'],
    hp: 95, speed: 0.97, power: 0.95, mana: 110, regen: 6,
    passive: { name: 'Kinship', text: 'When a blow would land on you, the nearest ancestor you have called takes half of it, and goes to rest.' },
    favours: ['frost', 'stone'], strained: 'storm', start: ['frost', 'stone', 'water'],
  },
};

/** The passives, in numbers. */
export const MOMENTUM = 0.2, MOMENTUM_SECONDS = 2.5, PATIENCE_EACH = 0.04, PATIENCE_MOST = 0.2, OVERGROWTH_WARD = 15, SPARE_PARTS = 8, SPARE_WARD = 7;
