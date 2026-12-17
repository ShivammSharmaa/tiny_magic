/**
 * The built files the offline store keeps: everything except the voice parts, which the game keeps itself, the worker
 * and source maps. `./` stands for the start page, however it is asked for.
 */
export function offlineFiles(names: string[]): string[] {
  const kept = names.map(n => n.replaceAll('\\', '/'))
    .filter(n => !/^voice\/.*\.bin$/.test(n) && n !== 'sw.js' && !n.endsWith('.map'));
  return ['./', ...kept.sort()];
}

/** A short name for this build, made from every file's name and content hash, so any change makes a new one. */
export function offlineVersion(files: { name: string; hash: string }[]): string {
  const text = [...files].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).map(f => `${f.name}:${f.hash}`).join('\n');
  // Two FNV-1a hashes with different starting values, for 48 bits.
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193);
    b = Math.imul(b ^ text.charCodeAt(i), 0x01000193 + 2);
  }
  return ((a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}
