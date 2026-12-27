// Plays thousands of simulated fights to compare builds: npm run balance [solo|team|spells] [fights] [middling,new,quick,merging]
// Or duels between two shadows: npm run balance duels [duels] [gentle,fair,fierce]
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { availableParallelism, setPriority } from 'node:os';
import { bundle } from './bundle.mjs';

const [mode = 'solo', fights = mode === 'spells' ? '18' : '4', skills = mode === 'solo' ? 'middling,new,quick,merging' : 'middling'] = process.argv.slice(2);
if (mode === 'duels') {
  const run = await bundle('scripts/balance/duels.ts', 'duels'), [, , , many = '600', which = 'gentle,fair,fierce'] = process.argv;
  await Promise.all(which.split(',').map(skill => new Promise(done => spawn(process.execPath, [run, skill, many], { stdio: 'inherit' }).on('exit', done))));
  process.exit();
}
const atOnce = Number(process.env.PARTS) || Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2)));
const run = await bundle('scripts/balance/run.ts', 'balance');
/** One share of the fights, in a process of its own that makes way for other programs. */
const play = (skill, part) => new Promise((done, fail) => {
  const p = spawn(process.execPath, [run, mode, part, atOnce, fights, skill], { stdio: ['ignore', 'pipe', 'inherit'] });
  try { setPriority(p.pid, 10); } catch { /* then it doesn't */ }
  let text = '';
  p.stdout.on('data', d => { text += d; });
  p.on('exit', code => (code ? fail(new Error(`part ${part} stopped with ${code}`)) : done(text.trim().split('\n').map(l => ({ skill, ...JSON.parse(l) })))));
});
const jobs = skills.split(',').flatMap(skill => Array.from({ length: atOnce }, (_, part) => ({ skill, part }))), rows = [];
await Promise.all(Array.from({ length: atOnce }, async () => { for (let job; (job = jobs.shift());) rows.push(...await play(job.skill, job.part)); }));
writeFileSync(`node_modules/.cache/balance-${mode}.json`, JSON.stringify(rows));

const mean = list => list.reduce((s, v) => s + v, 0) / (list.length || 1), pc = v => `${Math.round(v * 100)}%`.padStart(5), s = v => `${Math.round(v)}s`.padStart(5);
const by = (list, key) => Map.groupBy(list, key);
const line = (name, list) => console.log(name.padEnd(44), 'won', pc(mean(list.map(r => r.won))), ' margin', mean(list.map(r => r.margin)).toFixed(2).padStart(5), ' time', s(mean(list.filter(r => r.won).map(r => r.time))), ' health left', pc(mean(list.filter(r => r.won).map(r => r.hp))));
if (mode === 'solo') {
  for (const [skill, some] of by(rows, r => r.skill)) {
    console.log(`\nCharacters with every choice of elements against every boss, for a player who is ${skill}`);
    for (const [who, list] of by(some, r => r.who)) line(who, list);
  }
  rows.splice(0, rows.length, ...rows.filter(r => r.who !== 'nobody')); // that one was only to compare with
  console.log('\nCharacters against each boss, share won and margin');
  for (const [who, list] of by(rows, r => r.who)) console.log(who.padEnd(8), [...by(list, r => r.boss)].map(([b, l]) => `${b} ${pc(mean(l.map(r => r.won)))} ${mean(l.map(r => r.margin)).toFixed(2)}`).join('  '));
  console.log('\nElements, over every build that has them');
  for (const e of ['fire', 'stone', 'wind', 'frost', 'storm', 'water', 'nature']) line(e, rows.filter(r => r.elements.includes(e)));
  const builds = [...by(rows, r => `${r.who} ${r.elements.join(' ')}`)].sort((a, b) => mean(b[1].map(r => r.margin)) - mean(a[1].map(r => r.margin)));
  console.log('\nBest builds'); for (const [name, list] of builds.slice(0, 8)) line(name, list);
  console.log('\nWorst builds'); for (const [name, list] of builds.slice(-8)) line(name, list);
  console.log('\nDamage dealt by each kind, per fight, and casts per fight, by character');
  for (const [who, list] of by(rows, r => r.who)) {
    const sum = key => { const t = {}; for (const r of list) for (const [k, v] of Object.entries(r[key])) t[k] = (t[k] ?? 0) + v / list.length; return Object.entries(t).sort((a, b) => b[1] - a[1]); };
    console.log(who, '\n  damage', sum('dealt').slice(0, 14).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', '), '\n  casts ', sum('casts').map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '));
  }
} else if (mode === 'spells') {
  console.log('What it changes to cast a spell whenever it is ready, instead of never');
  const change = ([, list]) => mean(list.filter(r => r.often).map(r => r.margin)) - mean(list.filter(r => !r.often).map(r => r.margin));
  for (const [id, list] of [...by(rows, r => r.spell)].sort((a, b) => change(b) - change(a))) {
    const often = list.filter(r => r.often), never = list.filter(r => !r.often), d = key => mean(often.map(r => r[key])) - mean(never.map(r => r[key]));
    console.log(id.padEnd(12), 'margin', change([id, list]).toFixed(2).padStart(5), ' won', pc(mean(never.map(r => r.won))), '→', pc(mean(often.map(r => r.won))), ' time', d('time').toFixed(0).padStart(4), ' casts', mean(often.map(r => r.casts[id] ?? 0)).toFixed(1));
  }
} else for (const [skill, all] of by(rows, r => r.skill)) {
  const some = all.filter(r => !r.party.includes('nobody'));
  console.log(`\nParties of players who are ${skill}`);
  for (const n of [2, 3, 4]) {
    line(`${n} wizards`, some.filter(r => r.party.length === n));
    line(`${n} without characters, to compare with`, all.filter(r => r.party.length === n && r.party[0] === 'nobody'));
  }
  for (const who of ['arlo', 'sable', 'linden', 'wick', 'mora']) line(`with ${who}`, some.filter(r => r.party.includes(who)));
  const parties = [...by(some, r => r.party.join(' '))].sort((a, b) => mean(b[1].map(r => r.margin)) - mean(a[1].map(r => r.margin)));
  console.log('Best'); for (const [name, list] of parties.slice(0, 5)) line(name, list);
  console.log('Worst'); for (const [name, list] of parties.slice(-5)) line(name, list);
}
